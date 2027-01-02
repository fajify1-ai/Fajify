import {ForbiddenException,Inject,Injectable} from '@nestjs/common';
import {Pool} from 'pg';
import {DATABASE_POOL} from '../tokens';
export type ResourceType='business'|'branch'|'dispatch_area';
export type ResourceRole='owner'|'manager'|'staff'|'driver'|'dispatcher';
export type AccountType='customer'|'business'|'admin';
export interface AccessState {suspended:boolean;revokedAfter:Date|null;}
export interface ApprovedBusinessMembership {resourceType:'business';resourceId:string;role:ResourceRole;status:'pending'|'approved'|'rejected';}
const validTypes=new Set<ResourceType>(['business','branch','dispatch_area']);
const validRoles=new Set<ResourceRole>(['owner','manager','staff','driver','dispatcher']);
@Injectable()
export class AccessService {
 constructor(@Inject(DATABASE_POOL)private readonly pool:Pool){}
 async accountType(subject:string):Promise<AccountType|null>{
  const result=await this.pool.query<{account_type:AccountType|null}>('SELECT account_type FROM account_access WHERE identity_subject=$1',[subject]);
  return result.rows[0]?.account_type??null;
 }
 async state(subject:string,connection:Pick<Pool,'query'>=this.pool):Promise<AccessState>{
  const result=await connection.query<{suspended:boolean;revoked_after:Date|null}>(
   'SELECT suspended,revoked_after FROM account_access WHERE identity_subject=$1',[subject]);
  if(result.rows.length){
   const profile=await connection.query<{suspended:boolean}>('SELECT suspended FROM user_profiles WHERE identity_subject=$1',[subject]);
   return {suspended:result.rows[0].suspended||profile.rows.length!==1||profile.rows[0].suspended,revokedAfter:result.rows[0].revoked_after};
  }
  // No implicitly active account via the legacy profile fallback.
  return {suspended:true,revokedAfter:null};
 }
 /** Database-backed revocation works across every API instance, independent of token cache. */
 async sessionRevoked(subject:string,sessionId:string):Promise<boolean>{
  if(!subject||!sessionId)return true;
  const result=await this.pool.query('SELECT 1 FROM revoked_identity_sessions WHERE identity_subject=$1 AND session_id=$2 LIMIT 1',[subject,sessionId]);
  return result.rowCount===1;
 }
 /** Revoke the Better Auth session and audit the decision atomically. */
 async revokeSession(subject:string,sessionId:string):Promise<void>{
  if(!subject||!sessionId||sessionId.length>255)throw Error('Invalid session');
  const client=await this.pool.connect();
  try{
   await client.query('BEGIN');
   await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['session:'+subject+':'+sessionId]);
   await client.query('INSERT INTO revoked_identity_sessions(identity_subject,session_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[subject,sessionId]);
   await client.query("INSERT INTO identity_security_events(actor_subject,event_type) VALUES($1,'session_revoked')",[subject]);
   await client.query('DELETE FROM auth_session WHERE id=$1 AND user_id=$2',[sessionId,subject]);
   await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
 }
 /** Expose owner setup workspaces before business verification; other memberships
  * remain unavailable until the business is approved. */
 async approvedBusinessMemberships(subject:string):Promise<ApprovedBusinessMembership[]>{
  const result=await this.pool.query<{resource_id:string;role:ResourceRole;status:'pending'|'approved'|'rejected'}>(`
   SELECT DISTINCT m.resource_id,m.role,b.status FROM resource_memberships m
   JOIN active_businesses b ON b.id=m.resource_id
   JOIN account_access a ON a.identity_subject=m.identity_subject AND a.suspended=false
   JOIN user_profiles p ON p.identity_subject=m.identity_subject AND p.suspended=false
   WHERE m.identity_subject=$1 AND m.resource_type='business' AND m.active=true
    AND (b.status='approved' OR (m.role='owner' AND b.status IN ('pending','rejected')))
   ORDER BY m.resource_id,m.role`,[subject]);
  return result.rows.map(m=>({resourceType:'business',resourceId:m.resource_id,role:m.role,status:m.status}));
 }
 /** Only active/future scoped door grants, never additional resource memberships.
  * Session metadata is a navigation hint; every admission revalidates the grant. */
 async doorEvents(subject:string){
  const result=await this.pool.query(`SELECT g.id AS "grantId",g.business_id AS "businessId",g.branch_id AS "branchId",
   g.event_id AS "eventId",b.display_name AS "businessName",br.name AS "branchName",i.name AS "eventName",
   g.starts_at AS "startsAt",least(g.ends_at,e.ends_at) AS "endsAt"
   FROM event_door_staff g
   JOIN business_event_config e ON e.catalogue_id=g.event_id AND e.business_id=g.business_id AND e.branch_id=g.branch_id
   JOIN active_businesses b ON b.id=g.business_id AND b.status='approved'
   JOIN business_branches br ON br.id=g.branch_id AND br.business_id=g.business_id AND br.active AND br.archived_at IS NULL
   JOIN business_catalogue i ON i.id=g.event_id AND i.business_id=g.business_id AND i.branch_id=g.branch_id AND i.active AND i.kind='event'
   JOIN auth_user u ON u.id=g.identity_subject AND u.email_verified AND u.account_type='business'
   JOIN account_access a ON a.identity_subject=g.identity_subject AND a.account_type='business' AND NOT a.suspended
   JOIN user_profiles p ON p.identity_subject=g.identity_subject AND NOT p.suspended
   WHERE g.identity_subject=$1 AND g.revoked_at IS NULL AND least(g.ends_at,e.ends_at)>clock_timestamp()
     AND g.starts_at<least(g.ends_at,e.ends_at)
   ORDER BY g.starts_at,g.id LIMIT 250`,[subject]);
  return result.rows;
 }
 async customAssignments(subject:string){
  const result=await this.pool.query(`SELECT g.id AS "grantId",g.business_id AS "businessId",g.branch_id AS "branchId",b.display_name AS "businessName",br.name AS "branchName",
   r.name AS "roleName",r.permissions,g.expires_at AS "expiresAt"
   FROM merchant_custom_grants g JOIN merchant_custom_roles r ON r.id=g.role_id AND r.business_id=g.business_id
   JOIN active_businesses b ON b.id=g.business_id AND b.status='approved' JOIN business_branches br ON br.id=g.branch_id AND br.business_id=g.business_id AND br.active AND br.archived_at IS NULL
   JOIN auth_user u ON u.id=g.identity_subject AND u.email_verified AND u.account_type='business'
   JOIN account_access a ON a.identity_subject=g.identity_subject AND a.account_type='business' AND NOT a.suspended
   JOIN user_profiles p ON p.identity_subject=g.identity_subject AND NOT p.suspended
   WHERE g.identity_subject=$1 AND r.archived_at IS NULL AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>clock_timestamp())
   ORDER BY g.business_id,g.branch_id,g.id LIMIT 250`,[subject]);return result.rows;
 }
 async accountKycStatus(subject:string){
  const result=await this.pool.query<{status:string;rejection_reason:string|null;submitted_at:Date|null;reviewed_at:Date|null}>(
   "SELECT status,rejection_reason,submitted_at,reviewed_at FROM account_kyc_verifications WHERE identity_subject=$1",[subject]);
  return result.rows[0]??{status:'unverified',rejection_reason:null,submitted_at:null,reviewed_at:null};
 }
 async member(subject:string,type:ResourceType,id:string,roles:readonly string[]):Promise<boolean>{
  if(!validTypes.has(type)||!roles.length||roles.some(r=>!validRoles.has(r as ResourceRole)))return false;
  const result=await this.pool.query(`SELECT 1 FROM resource_memberships m JOIN account_access a ON a.identity_subject=m.identity_subject JOIN user_profiles p ON p.identity_subject=m.identity_subject WHERE m.identity_subject=$1 AND m.resource_type=$2 AND m.resource_id=$3::uuid AND m.role=ANY($4::varchar[]) AND m.active=true AND a.suspended=false AND p.suspended=false AND (m.resource_type<>'business' OR EXISTS (SELECT 1 FROM active_businesses b WHERE b.id=m.resource_id AND (b.status='approved' OR (m.role='owner' AND b.status IN ('pending','rejected'))))) LIMIT 1`,[subject,type,id,roles]);
  return result.rowCount===1;
 }
 /** Trusted identity event handler. Default is suspended until an authorized onboarding decision. */
 async provisionSubject(subject:string):Promise<void>{
  if(!subject||subject.length>255)throw Error('Invalid identity subject');
  const client=await this.pool.connect();
  try{
   await client.query('BEGIN');
   await client.query('INSERT INTO user_profiles(identity_subject,suspended) VALUES($1,true) ON CONFLICT(identity_subject) DO NOTHING',[subject]);
   const inserted=await client.query('INSERT INTO account_access(identity_subject,suspended) VALUES($1,true) ON CONFLICT(identity_subject) DO NOTHING RETURNING identity_subject',[subject]);
   if(inserted.rowCount===1)
    await client.query('INSERT INTO identity_security_events(actor_subject,event_type) VALUES($1,$2)',[subject,'account_provisioned']);
   await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
 }
 /** Privileged internal command. Caller authorization must happen before invocation. */
 async setSuspended(actor:string,subject:string,suspended:boolean):Promise<void>{
  if(!actor||!subject||actor===subject)throw Error('Invalid administrative action');
  const client=await this.pool.connect();
  try{
   await client.query('BEGIN');
   const updated=await client.query(`UPDATE account_access SET suspended=$2,
    revoked_after=CASE WHEN $2 THEN now() ELSE revoked_after END,updated_at=now()
    WHERE identity_subject=$1 AND account_type IS DISTINCT FROM 'admin'
      AND NOT EXISTS (SELECT 1 FROM auth_user WHERE id=$1 AND account_type='admin')
      AND NOT EXISTS (SELECT 1 FROM platform_admin_owner WHERE identity_subject=$1)`,[subject,suspended]);
   if(updated.rowCount!==1)throw new ForbiddenException('Account unavailable for suspension through this workspace');
   await client.query('UPDATE user_profiles SET suspended=$2,updated_at=now() WHERE identity_subject=$1',[subject,suspended]);
   await client.query('INSERT INTO identity_security_events(actor_subject,event_type,details) VALUES($1,$2,$3)',[actor,suspended?'account_suspended':'account_reinstated',subject]);
   await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
 }
 /** Database-serialized privileged mutation budget: shared across API instances.
  * Records each accepted attempt in the same transaction as its quota decision.
  */
 async allowPrivilegedRequest(actor:string):Promise<boolean>{
  if(!actor||actor.length>255)return false;
  const client=await this.pool.connect();
  try{
   await client.query('BEGIN');
   await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[actor]);
   const count=await client.query<{total:string}>(
    "SELECT COUNT(*)::text AS total FROM identity_security_events WHERE actor_subject=$1 AND event_type='admin_request' AND occurred_at>now()-interval '60 seconds'",[actor]);
   const allowed=Number(count.rows[0]?.total??'0')<20;
   if(allowed)await client.query(
    "INSERT INTO identity_security_events(actor_subject,event_type) VALUES($1,'admin_request')",[actor]);
   await client.query('COMMIT');
   return allowed;
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
 }
 async setMembership(actor:string,subject:string,type:ResourceType,id:string,role:ResourceRole,active:boolean):Promise<void>{
  if(!actor||!subject||!validTypes.has(type)||!validRoles.has(role)||!/^[0-9a-f-]{36}$/i.test(id))throw Error('Invalid membership command');
  const client=await this.pool.connect();
  try{
   await client.query('BEGIN');
   if(type==='business'&&active){
    const verified=await client.query("SELECT 1 FROM active_businesses WHERE id=$1::uuid AND status='approved' FOR SHARE",[id]);
    if(verified.rowCount!==1)throw new Error('Business must be approved before membership activation');
   }
   const updated=await client.query(`INSERT INTO resource_memberships(identity_subject,resource_type,resource_id,role,active)
    VALUES($1,$2,$3::uuid,$4,$5) ON CONFLICT(identity_subject,resource_type,resource_id,role)
    DO UPDATE SET active=EXCLUDED.active RETURNING id`,[subject,type,id,role,active]);
   if(updated.rowCount!==1)throw Error('Membership update failed');
   await client.query('INSERT INTO identity_security_events(actor_subject,event_type,details) VALUES($1,$2,$3)',[actor,active?'membership_enabled':'membership_disabled',type+':'+id+':'+role]);
   await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
 }
}
