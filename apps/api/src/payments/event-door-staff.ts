import {recordMerchantActivity} from '../business/merchant-activity';
import {BadRequestException,ConflictException,ForbiddenException,NotFoundException} from '@nestjs/common';
import type {PoolClient} from 'pg';

export interface DoorEventScope {businessId:string;branchId:string;eventId:string}
export interface DoorStaffInput {email:string;startsAt:string;endsAt:string}

/** Caller holds the same finance-business advisory transaction lock used for
 * ticket admission. The owner may administer door access, not grant a wider role. */
async function ownerEvent(c:PoolClient,actor:string,s:DoorEventScope){
 const owner=await c.query(`SELECT 1 FROM active_businesses b JOIN resource_memberships m
  ON m.resource_type='business' AND m.resource_id=b.id
  WHERE b.id=$1 AND b.status='approved' AND m.identity_subject=$2 AND m.role='owner' AND m.active FOR SHARE OF b,m`,[s.businessId,actor]);
 if(!owner.rowCount)throw new ForbiddenException('Only an approved business owner may manage door staff');
 const event=await c.query(`SELECT e.starts_at,e.ends_at FROM business_event_config e
  JOIN business_branches b ON b.id=e.branch_id AND b.business_id=e.business_id
  JOIN business_catalogue i ON i.id=e.catalogue_id AND i.business_id=e.business_id AND i.branch_id=e.branch_id
  WHERE e.business_id=$1 AND e.branch_id=$2 AND e.catalogue_id=$3 AND b.active AND b.archived_at IS NULL AND i.active AND i.kind='event'
  FOR SHARE OF e,b,i`,[s.businessId,s.branchId,s.eventId]);
 if(event.rowCount!==1)throw new NotFoundException('Event unavailable');
 return event.rows[0] as {starts_at:Date;ends_at:Date};
}
function date(value:string){
 if(!/T.*(?:Z|[+-]\d\d:\d\d)$/.test(value)||!Number.isFinite(Date.parse(value)))throw new BadRequestException('Choose a date and time');
 return new Date(value);
}
export async function listEventDoorStaff(c:PoolClient,actor:string,s:DoorEventScope){
 await ownerEvent(c,actor,s);
 const rows=await c.query(`SELECT g.id,u.email,g.starts_at AS "startsAt",g.ends_at AS "endsAt",g.revoked_at AS "revokedAt",
 CASE WHEN g.revoked_at IS NOT NULL THEN 'revoked' WHEN least(g.ends_at,e.ends_at)<=clock_timestamp() THEN 'expired'
 WHEN g.starts_at>clock_timestamp() THEN 'scheduled' ELSE 'active' END AS status
 FROM event_door_staff g JOIN business_event_config e ON e.catalogue_id=g.event_id
 LEFT JOIN auth_user u ON u.id=g.identity_subject
 WHERE g.business_id=$1 AND g.branch_id=$2 AND g.event_id=$3 ORDER BY g.granted_at DESC LIMIT 250`,[s.businessId,s.branchId,s.eventId]);
 return rows.rows;
}
export async function grantEventDoorStaff(c:PoolClient,actor:string,s:DoorEventScope,input:DoorStaffInput){
 const event=await ownerEvent(c,actor,s);const start=date(input.startsAt),end=date(input.endsAt);
 // The grant is never indefinite, and cannot survive the configured event end.
 if(end<=start||+end-+start>7*24*60*60*1000||end>event.ends_at||end<=new Date())
  throw new BadRequestException('Choose an access window of up to seven days ending no later than this event');
 const match=await c.query(`SELECT u.id,u.email FROM auth_user u JOIN account_access a ON a.identity_subject=u.id
 JOIN user_profiles p ON p.identity_subject=u.id WHERE lower(u.email)=lower($1) AND u.email_verified AND
 u.account_type='business' AND a.account_type='business' AND NOT a.suspended AND NOT p.suspended FOR SHARE OF u,a,p`,[input.email.trim()]);
 if(match.rowCount!==1)throw new ConflictException('Enter the verified email of an active Fajify Business account.');
 const subject=match.rows[0].id as string;
 if(subject===actor)throw new BadRequestException('Cannot grant yourself door access.');
 const present=await c.query(`SELECT 1 FROM event_door_staff WHERE business_id=$1 AND branch_id=$2 AND event_id=$3
 AND identity_subject=$4 AND revoked_at IS NULL AND ends_at>clock_timestamp()`,[s.businessId,s.branchId,s.eventId,subject]);
 if(present.rowCount)throw new ConflictException('This person already has door access. Revoke the existing grant first.');
 const result=await c.query(`INSERT INTO event_door_staff(business_id,branch_id,event_id,identity_subject,starts_at,ends_at,granted_by)
 VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id,starts_at AS "startsAt",ends_at AS "endsAt"`,[s.businessId,s.branchId,s.eventId,subject,start,end,actor]);
 await c.query("INSERT INTO identity_security_events(actor_subject,event_type,details) VALUES($1,'event_door_staff_granted',$2)",[actor,JSON.stringify({...s,grantId:result.rows[0].id})]);await recordMerchantActivity(c,actor,s.businessId,s.branchId,'staff.door.granted');
 return {...result.rows[0],email:match.rows[0].email};
}
export async function revokeEventDoorStaff(c:PoolClient,actor:string,s:DoorEventScope,grantId:string){
 await ownerEvent(c,actor,s);
 const result=await c.query(`UPDATE event_door_staff SET revoked_at=clock_timestamp(),revoked_by=$5
 WHERE id=$1 AND business_id=$2 AND branch_id=$3 AND event_id=$4 AND revoked_at IS NULL
 RETURNING id,revoked_at AS "revokedAt"`,[grantId,s.businessId,s.branchId,s.eventId,actor]);
 if(!result.rowCount){
  const previous=await c.query(`SELECT id,revoked_at AS "revokedAt" FROM event_door_staff
    WHERE id=$1 AND business_id=$2 AND branch_id=$3 AND event_id=$4 AND revoked_at IS NOT NULL`,[grantId,s.businessId,s.branchId,s.eventId]);
  if(previous.rowCount)return previous.rows[0];
  throw new NotFoundException('Door grant unavailable');
 }
 await c.query("INSERT INTO identity_security_events(actor_subject,event_type,details) VALUES($1,'event_door_staff_revoked',$2)",[actor,JSON.stringify({...s,grantId})]);await recordMerchantActivity(c,actor,s.businessId,s.branchId,'staff.door.revoked');
 return result.rows[0];
}
/** Revalidated in the same transaction immediately before ticket mutation.
 * clock_timestamp is deliberately not the potentially stale BEGIN timestamp. */
export async function requireDoorAdmission(c:PoolClient,subject:string,s:DoorEventScope){
 const grant=await c.query(`SELECT g.id FROM event_door_staff g
 JOIN business_event_config e ON e.catalogue_id=g.event_id AND e.business_id=g.business_id AND e.branch_id=g.branch_id
 JOIN active_businesses b ON b.id=g.business_id AND b.status='approved'
 JOIN business_branches br ON br.id=g.branch_id AND br.business_id=g.business_id AND br.active AND br.archived_at IS NULL
 JOIN business_catalogue i ON i.id=g.event_id AND i.business_id=g.business_id AND i.branch_id=g.branch_id AND i.kind='event' AND i.active
 JOIN auth_user u ON u.id=g.identity_subject AND u.email_verified AND u.account_type='business'
 JOIN account_access a ON a.identity_subject=g.identity_subject AND a.account_type='business' AND NOT a.suspended
 JOIN user_profiles p ON p.identity_subject=g.identity_subject AND NOT p.suspended
 WHERE g.business_id=$1 AND g.branch_id=$2 AND g.event_id=$3 AND g.identity_subject=$4
 AND g.revoked_at IS NULL AND g.starts_at<=clock_timestamp() AND least(g.ends_at,e.ends_at)>clock_timestamp()
 FOR SHARE OF g,e,b,br,i,u,a,p`,[s.businessId,s.branchId,s.eventId,subject]);
 if(!grant.rowCount)throw new ForbiddenException('No active door access for this event');
 return grant.rows[0].id as string;
}
