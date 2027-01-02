import {optionalCoordinates} from '../location/coordinates';
import {recordMerchantActivity} from './merchant-activity';
import {BadRequestException,ConflictException,ForbiddenException,Inject,Injectable,NotFoundException} from '@nestjs/common';
import type {Pool,PoolClient} from 'pg';
import {DATABASE_POOL} from '../tokens';
import {AccessService} from '../auth/access.service';
@Injectable()
export class ManagementService {
 constructor(@Inject(DATABASE_POOL)private readonly pool:Pool,@Inject(AccessService)private readonly access:AccessService){}
 private async transaction<T>(run:(c:PoolClient)=>Promise<T>):Promise<T>{
  const c=await this.pool.connect();try{await c.query('BEGIN');const value=await run(c);await c.query('COMMIT');return value;}
  catch(e){await c.query('ROLLBACK');if((e as {code?:string}).code==='23P01')throw new ConflictException('This seating overlaps an existing time');if((e as {constraint?:string}).constraint==='ticket_venue_capacity_limit')throw new ConflictException('Venue capacity cannot be lower than an active event or its ticket inventory');throw e;}finally{c.release();}
 }
 private async audit(c:PoolClient,actor:string,type:string,id:string){await c.query('INSERT INTO identity_security_events(actor_subject,event_type,details) VALUES($1,$2,$3)',[actor,type,id]);}
 private async owner(c:PoolClient,actor:string,business:string,allowManager=false){
  const state=await this.access.state(actor,c);if(state.suspended)throw new ForbiddenException();
  const roles=allowManager?['owner','manager']:['owner'];
  const found=await c.query(`SELECT 1 FROM active_businesses b JOIN resource_memberships m ON m.resource_type='business' AND m.resource_id=b.id AND m.identity_subject=$2 AND m.active AND m.role=ANY($3::varchar[]) WHERE b.id=$1 AND (b.status='approved' OR (b.status IN ('pending','rejected') AND m.role='owner')) FOR SHARE OF b,m`,[business,actor,roles]);
  if(found.rowCount!==1)throw new ForbiddenException('Approved merchant authority required');
 }
 async grant(actor:string,business:string,subject:string,role:'manager'|'staff',branch?:string,email?:string){
  if(subject===actor)throw new BadRequestException('Cannot self-grant');
  if(role==='manager'&&branch)throw new BadRequestException('Manager grant must be business-wide');
  if(role==='staff'&&!branch)throw new BadRequestException('Staff must be branch-scoped');
  return this.transaction(async c=>{
   await this.owner(c,actor,business);
   const approved=await c.query("SELECT 1 FROM active_businesses WHERE id=$1 AND status='approved' FOR SHARE",[business]);
   if(!approved.rowCount)throw new ConflictException('Business verification required before granting staff access');
   if(email){
    const match=await c.query("SELECT id FROM auth_user WHERE lower(email)=lower($1) AND email_verified AND account_type='business' FOR SHARE",[email]);
    if(match.rowCount!==1)throw new ConflictException('Enter the verified email of an active Fajify Business account.');
    subject=match.rows[0].id;
    if(subject===actor)throw new BadRequestException('Cannot self-grant');
   }
   await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['merchant-custom-role:'+business]);
   if((await c.query('SELECT 1 FROM merchant_custom_grants WHERE identity_subject=$1 AND business_id=$2 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>clock_timestamp())',[subject,business])).rowCount)throw new ConflictException('Remove existing custom access before granting standard access');
   const active=await c.query('SELECT 1 FROM account_access a JOIN user_profiles p ON p.identity_subject=a.identity_subject WHERE a.identity_subject=$1 AND NOT a.suspended AND NOT p.suspended',[subject]);
   if(active.rowCount!==1)throw new ConflictException('Target identity not active');
   if(branch){const exists=await c.query('SELECT 1 FROM business_branches WHERE id=$1 AND business_id=$2 AND active',[branch,business]);if(exists.rowCount!==1)throw new NotFoundException('Branch unavailable');}
   const scopes:[string,string][] = role==='staff'?[['business',business],['branch',branch!]]:[['business',business]];
   for(const [type,id] of scopes)await c.query(`INSERT INTO resource_memberships(identity_subject,resource_type,resource_id,role,active) VALUES($1,$2,$3,$4,true) ON CONFLICT(identity_subject,resource_type,resource_id,role) DO UPDATE SET active=true`,[subject,type,id,role]);
   await c.query("INSERT INTO identity_security_events(actor_subject,event_type,details) VALUES($1,'merchant_membership_granted',$2)",[actor,business+':'+subject+':'+role]);await recordMerchantActivity(c,actor,business,branch??null,'staff.access.granted');
   return {subject,role,branchId:branch??null,active:true};
  });
 }
 async revoke(actor:string,business:string,subject:string,role:'manager'|'staff',branch?:string){
  if(subject===actor)throw new BadRequestException('Cannot self-revoke');
  if(role==='staff'&&!branch||role==='manager'&&branch)throw new BadRequestException('Invalid grant scope');
  return this.transaction(async c=>{
   await this.owner(c,actor,business);
   if(branch){
    const link=await c.query('SELECT 1 FROM business_branches WHERE id=$1 AND business_id=$2 AND archived_at IS NULL',[branch,business]);
    if(link.rowCount!==1)throw new NotFoundException('Branch unavailable');
    await c.query("UPDATE resource_memberships SET active=false WHERE identity_subject=$1 AND resource_type='branch' AND resource_id=$2 AND role='staff'",[subject,branch]);
    const remaining=await c.query("SELECT 1 FROM resource_memberships m JOIN business_branches b ON b.id=m.resource_id WHERE m.identity_subject=$1 AND m.resource_type='branch' AND m.role='staff' AND m.active AND b.business_id=$2 LIMIT 1",[subject,business]);
    if(remaining.rowCount===0)await c.query("UPDATE resource_memberships SET active=false WHERE identity_subject=$1 AND resource_type='business' AND resource_id=$2 AND role='staff'",[subject,business]);
   }else await c.query("UPDATE resource_memberships SET active=false WHERE identity_subject=$1 AND resource_type='business' AND resource_id=$2 AND role='manager'",[subject,business]);
   await c.query("INSERT INTO identity_security_events(actor_subject,event_type,details) VALUES($1,'merchant_membership_revoked',$2)",[actor,business+':'+subject+':'+role]);await recordMerchantActivity(c,actor,business,branch??null,'staff.access.revoked');
   return {subject,role,branchId:branch??null,active:false};
  });
 }
 async staff(actor:string,business:string){
  return this.transaction(async c=>{await this.owner(c,actor,business,true);
   return (await c.query(`SELECT m.identity_subject,m.resource_type,m.resource_id,m.role,m.active,u.email
    FROM resource_memberships m LEFT JOIN auth_user u ON u.id=m.identity_subject WHERE m.active AND (
    (m.resource_type='business' AND m.resource_id=$1 AND m.role IN ('owner','manager','staff'))
    OR (m.resource_type='branch' AND m.role='staff' AND EXISTS (SELECT 1 FROM business_branches b WHERE b.id=m.resource_id AND b.business_id=$1))
    ) ORDER BY m.identity_subject,m.resource_type,m.resource_id`,[business])).rows;
  });
 }
 async setBranch(actor:string,business:string,branch:string,input:{name?:string;active?:boolean;contactEmail?:string;ticketVenueCapacity?:number|null}){
  if(input.ticketVenueCapacity!==undefined&&input.ticketVenueCapacity!==null&&(!Number.isSafeInteger(input.ticketVenueCapacity)||input.ticketVenueCapacity<1||input.ticketVenueCapacity>1000000))throw new BadRequestException('Enter a venue capacity from 1 to 1000000');
  return this.transaction(async c=>{await this.owner(c,actor,business,true);
   const result=await c.query('UPDATE business_branches SET name=COALESCE($3,name),active=COALESCE($4,active),contact_email=COALESCE($5,contact_email),ticket_venue_capacity=CASE WHEN $6::boolean THEN $7::integer ELSE ticket_venue_capacity END WHERE id=$1 AND business_id=$2 AND archived_at IS NULL AND NOT (location_required AND $4 IS TRUE) RETURNING *',[branch,business,input.name??null,input.active??null,input.contactEmail??null,input.ticketVenueCapacity!==undefined,input.ticketVenueCapacity??null]);
   if(!result.rowCount)throw new NotFoundException('Branch unavailable');await this.audit(c,actor,'merchant_branch_updated',branch);await recordMerchantActivity(c,actor,business,branch,'branch.updated');return result.rows[0];});
 }
 async setCatalogue(actor:string,business:string,branch:string,item:string,input:{name?:string;priceMinor?:number;published?:boolean;active?:boolean}){
  return this.transaction(async c=>{await this.owner(c,actor,business,true);
   if(input.published===true&&!(await c.query("SELECT 1 FROM active_businesses WHERE id=$1 AND status='approved' FOR SHARE",[business])).rowCount)throw new ConflictException('Business verification required before publishing');
   const result=await c.query(`UPDATE business_catalogue SET name=COALESCE($4,name),price_minor=COALESCE($5,price_minor),published=COALESCE($6,published),active=COALESCE($7,active) WHERE id=$1 AND business_id=$2 AND branch_id=$3 RETURNING *`,[item,business,branch,input.name??null,input.priceMinor??null,input.published??null,input.active??null]);
   if(!result.rowCount)throw new NotFoundException('Catalogue item unavailable');await this.audit(c,actor,'merchant_catalogue_updated',item);await recordMerchantActivity(c,actor,business,branch,'catalogue.updated');return result.rows[0];});
 }
 async setSlot(actor:string,business:string,branch:string,slot:string,input:{active:boolean}){
  return this.transaction(async c=>{await this.owner(c,actor,business,true);
   if(input.active&&!(await c.query("SELECT 1 FROM active_businesses WHERE id=$1 AND status='approved' FOR SHARE",[business])).rowCount){
    // Activation is only a private schedule preference for an unpublished item.
    const draft=await c.query("SELECT 1 FROM business_availability a JOIN business_catalogue i ON i.id=a.catalogue_id AND i.business_id=a.business_id AND i.branch_id=a.branch_id WHERE a.id=$1 AND a.business_id=$2 AND a.branch_id=$3 AND i.active AND NOT i.published FOR SHARE OF i",[slot,business,branch]);
    if(!draft.rowCount)throw new ConflictException('Business verification required before activating published availability');
   }
   const result=await c.query('UPDATE business_availability SET active=$4,manually_closed=NOT $4 WHERE id=$1 AND business_id=$2 AND branch_id=$3 AND in_schedule RETURNING *',[slot,business,branch,input.active]);
   if(!result.rowCount)throw new NotFoundException('Slot unavailable');await this.audit(c,actor,'merchant_slot_updated',slot);await recordMerchantActivity(c,actor,business,branch,'availability.updated');return result.rows[0];});
 }
 async hours(actor:string,business:string,branch:string){
  return this.transaction(async c=>{await this.owner(c,actor,business,true);
   const valid=await c.query('SELECT 1 FROM business_branches WHERE id=$1 AND business_id=$2 AND archived_at IS NULL',[branch,business]);
   if(valid.rowCount!==1)throw new NotFoundException('Branch unavailable');
   return (await c.query('SELECT weekday,opens_minute,closes_minute FROM business_branch_hours WHERE business_id=$1 AND branch_id=$2 ORDER BY weekday,opens_minute',[business,branch])).rows;
  });
 }
 async replaceHours(actor:string,business:string,branch:string,slots:{weekday:number;opensMinute:number;closesMinute:number}[]){
  if(!Array.isArray(slots)||slots.length>70||slots.some(v=>!Number.isInteger(v.weekday)||v.weekday<0||v.weekday>6||!Number.isInteger(v.opensMinute)||!Number.isInteger(v.closesMinute)||v.opensMinute<0||v.closesMinute>1440||v.opensMinute>=v.closesMinute))throw new BadRequestException('Invalid operating hours');
  const sorted=[...slots].sort((a,b)=>a.weekday-b.weekday||a.opensMinute-b.opensMinute);
  for(let i=1;i<sorted.length;i++)if(sorted[i].weekday===sorted[i-1].weekday&&sorted[i].opensMinute<sorted[i-1].closesMinute)throw new ConflictException('Overlapping branch hours');
  return this.transaction(async c=>{
   await this.owner(c,actor,business,true);
   const valid=await c.query('SELECT id FROM business_branches WHERE id=$1 AND business_id=$2 AND archived_at IS NULL FOR UPDATE',[branch,business]);
   if(valid.rowCount!==1)throw new NotFoundException('Branch unavailable');
   await c.query('DELETE FROM business_branch_hours WHERE business_id=$1 AND branch_id=$2',[business,branch]);
   for(const slot of sorted)await c.query('INSERT INTO business_branch_hours(business_id,branch_id,weekday,opens_minute,closes_minute) VALUES($1,$2,$3,$4,$5)',[business,branch,slot.weekday,slot.opensMinute,slot.closesMinute]);
   await c.query('UPDATE business_branches SET hours_configured=true WHERE id=$1',[branch]);
   await c.query('SELECT refresh_table_calendar(id,true) FROM business_catalogue WHERE branch_id=$1 AND active AND reservation_capacity IS NOT NULL',[branch]);
   await this.audit(c,actor,'merchant_hours_updated',branch);await recordMerchantActivity(c,actor,business,branch,'branch.hours.updated');
   return {branchId:branch,slots:sorted};
  });
 }

 async configureEvent(actor:string,business:string,branch:string,item:string,input:{startsAt:string;endsAt:string;maxGuests:number;venueAddress?:string;venueLatitude?:number;venueLongitude?:number}){
  const start=Date.parse(input.startsAt),end=Date.parse(input.endsAt);
  const point=optionalCoordinates(input.venueLatitude,input.venueLongitude);
  const address=input.venueAddress?.trim();
  if(address!==undefined&&(address.length<2||address.length>1000))throw new BadRequestException('Enter a valid event venue');
  const venueSupplied=address!==undefined||point.latitude!==undefined;
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||!Number.isSafeInteger(input.maxGuests)||input.maxGuests<1)throw new BadRequestException('Invalid event configuration');
  return this.transaction(async c=>{await this.owner(c,actor,business,true);
   const matching=await c.query("SELECT 1 FROM business_catalogue WHERE id=$1 AND business_id=$2 AND branch_id=$3 AND kind='event' AND active FOR UPDATE",[item,business,branch]);
   if(matching.rowCount!==1)throw new NotFoundException('Event catalogue item unavailable');
   const updated=await c.query(`INSERT INTO business_event_config(catalogue_id,business_id,branch_id,starts_at,ends_at,max_guests,venue_address,venue_latitude,venue_longitude) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
    ON CONFLICT(catalogue_id) DO UPDATE SET starts_at=EXCLUDED.starts_at,ends_at=EXCLUDED.ends_at,max_guests=EXCLUDED.max_guests,venue_address=CASE WHEN $10 THEN EXCLUDED.venue_address ELSE business_event_config.venue_address END,venue_latitude=CASE WHEN $10 THEN EXCLUDED.venue_latitude ELSE business_event_config.venue_latitude END,venue_longitude=CASE WHEN $10 THEN EXCLUDED.venue_longitude ELSE business_event_config.venue_longitude END
    RETURNING *`,[item,business,branch,input.startsAt,input.endsAt,input.maxGuests,address??null,point.latitude??null,point.longitude??null,venueSupplied]);
   await this.audit(c,actor,'merchant_event_updated',item);await recordMerchantActivity(c,actor,business,branch,'event.updated');return updated.rows[0];
  });
 }
 async replacePackage(actor:string,business:string,branch:string,item:string,components:{catalogueId:string;quantity:number}[]){
  if(!Array.isArray(components)||!components.length||components.length>50||components.some(v=>!Number.isSafeInteger(v.quantity)||v.quantity<1||v.catalogueId===item)||new Set(components.map(v=>v.catalogueId)).size!==components.length)throw new BadRequestException('Invalid package components');
  return this.transaction(async c=>{await this.owner(c,actor,business,true);
   const pack=await c.query("SELECT 1 FROM business_catalogue WHERE id=$1 AND business_id=$2 AND branch_id=$3 AND kind='package' AND active FOR UPDATE",[item,business,branch]);
   if(pack.rowCount!==1)throw new NotFoundException('Package unavailable');
   const committed=await c.query(`
    SELECT 1 FROM paid_holds h
    LEFT JOIN business_reservations r ON r.id=h.reservation_id
    WHERE h.catalogue_id=$1 AND h.business_id=$2 AND h.branch_id=$3
    AND (h.status='held' OR (h.status='confirmed' AND r.status IN ('confirmed','checked_in')))
    LIMIT 1`,[item,business,branch]);
   if(committed.rowCount)throw new ConflictException('Package has active paid commitments; configuration changes are blocked');
   const products=await c.query("SELECT id FROM business_catalogue WHERE business_id=$1 AND branch_id=$2 AND id=ANY($3::uuid[]) AND kind<>'package' AND active FOR SHARE",[business,branch,components.map(v=>v.catalogueId)]);
   if(products.rowCount!==components.length)throw new ConflictException('Invalid or foreign package component');
   await c.query('DELETE FROM business_package_components WHERE business_id=$1 AND branch_id=$2 AND package_id=$3',[business,branch,item]);
   for(const line of components)await c.query('INSERT INTO business_package_components(business_id,branch_id,package_id,component_id,quantity) VALUES($1,$2,$3,$4,$5)',[business,branch,item,line.catalogueId,line.quantity]);
   await this.audit(c,actor,'merchant_package_updated',item);await recordMerchantActivity(c,actor,business,branch,'package.updated');return {packageId:item,components};
  });
 }

 async event(actor:string,business:string,branch:string,item:string){
  return this.transaction(async c=>{await this.owner(c,actor,business,true);
   // Merchant inventory remains readable for the exact event after its public sale ends,
   // while public discovery and checkout rules remain separate and unchanged.
   const result=await c.query(`SELECT e.*,
    CASE WHEN t.catalogue_id IS NOT NULL THEN json_build_object(
      'capacity',t.capacity,'issued',t.issued,'held',t.held,
      'remaining',t.capacity-t.held-t.issued,
      'saleRemaining',CASE WHEN EXISTS(SELECT 1 FROM ticket_classes tc WHERE tc.catalogue_id=e.catalogue_id)
        THEN COALESCE((SELECT sum(tc.capacity-tc.held-tc.issued)::int FROM ticket_classes tc WHERE tc.catalogue_id=e.catalogue_id AND tc.active),0)
        ELSE t.capacity-t.held-t.issued END,'startsAt',e.starts_at,'endsAt',e.ends_at,
      'saleClosesAt',e.starts_at-COALESCE(p.hold_minutes,CASE WHEN $4::boolean THEN 10 END)*interval '1 minute',
      'saleEligible',($4::boolean AND i.active AND i.published AND i.currency='NGN'
        AND b.active AND m.status='approved'
        AND (CASE WHEN EXISTS(SELECT 1 FROM ticket_classes tc WHERE tc.catalogue_id=e.catalogue_id)
          THEN EXISTS(SELECT 1 FROM ticket_classes tc WHERE tc.catalogue_id=e.catalogue_id AND tc.active)
          ELSE i.price_minor BETWEEN 1 AND 9007199254740991 END)
        AND EXISTS (SELECT 1 FROM customer_catalogue public_item WHERE public_item.id=i.id)
        AND NOT EXISTS (SELECT 1 FROM finance_environment WHERE environment<>'test'))
    ) ELSE NULL END AS inventory
    FROM business_event_config e
    JOIN business_catalogue i ON i.id=e.catalogue_id AND i.business_id=e.business_id AND i.branch_id=e.branch_id
    JOIN business_branches b ON b.id=e.branch_id AND b.business_id=e.business_id
    JOIN active_businesses m ON m.id=e.business_id
    LEFT JOIN ticket_inventory t ON t.catalogue_id=e.catalogue_id
    LEFT JOIN LATERAL (SELECT hold_minutes FROM finance_policies WHERE business_id=e.business_id ORDER BY version DESC LIMIT 1) p ON true
    WHERE e.catalogue_id=$1 AND e.business_id=$2 AND e.branch_id=$3 AND i.kind='event'`,
    [item,business,branch,process.env.FAJI_PAYMENT_MODE==='simulated']);
   if(result.rowCount!==1)throw new NotFoundException('Event configuration unavailable');return result.rows[0];});
 }
 async packageComponents(actor:string,business:string,branch:string,item:string){
  return this.transaction(async c=>{await this.owner(c,actor,business,true);
   const exists=await c.query("SELECT 1 FROM business_catalogue WHERE id=$1 AND business_id=$2 AND branch_id=$3 AND kind='package'",[item,business,branch]);
   if(exists.rowCount!==1)throw new NotFoundException('Package unavailable');
   return (await c.query('SELECT component_id,quantity FROM business_package_components WHERE package_id=$1 AND business_id=$2 AND branch_id=$3 ORDER BY component_id',[item,business,branch])).rows;
  });
 }

 async overview(actor:string,business:string){
  return this.transaction(async c=>{await this.owner(c,actor,business,true);
   const r=await c.query(`SELECT (SELECT COUNT(*)::int FROM business_branches WHERE business_id=$1 AND active) AS branches,
    (SELECT COUNT(*)::int FROM business_catalogue WHERE business_id=$1 AND active) AS catalogue_items,
    (SELECT COUNT(*)::int FROM business_reservations WHERE business_id=$1 AND status<>'cancelled') AS reservations,
    COUNT(*) FILTER (WHERE status<>'cancelled')::int AS orders,
    COALESCE(SUM(total_minor) FILTER (WHERE status='fulfilled'),0)::text AS fulfilled_order_total_minor
    FROM business_orders WHERE business_id=$1`,[business]);
   // Gross verified collections, not profit, settlement or withdrawable balance.
   // Use the database's pinned payment environment and Nigeria reporting dates.
   const metrics=await c.query(`WITH clock AS (
     SELECT (now() AT TIME ZONE 'Africa/Lagos')::date AS today
    ), days AS (
     SELECT today-i AS day FROM clock CROSS JOIN generate_series(0,6) AS i
    ), collections AS (
     SELECT (p.verified_at AT TIME ZONE 'Africa/Lagos')::date AS day,SUM(p.amount_minor) AS amount
     FROM payment_intents p JOIN finance_environment e ON e.environment=p.environment CROSS JOIN clock
     WHERE p.business_id=$1 AND p.status='succeeded' AND p.currency='NGN'
       AND p.verified_at >= ((today-6)::timestamp AT TIME ZONE 'Africa/Lagos')
       AND p.verified_at <= now() GROUP BY 1
    ), reviews AS (
     SELECT round(avg(rating),2)::float8 AS rating,count(*)::int AS count
     FROM customer_reviews WHERE business_id=$1 AND NOT withdrawn AND moderation_status='visible'
    ), recent_reviews AS (
     SELECT avg(rating)*20 AS score,count(*)::int AS count FROM customer_reviews
     WHERE business_id=$1 AND NOT withdrawn AND moderation_status='visible' AND created_at>=now()-interval '30 days'
    ), outcomes AS (
     SELECT count(*)::int AS count,count(*) FILTER (WHERE status='fulfilled')::int AS fulfilled
     FROM business_orders WHERE business_id=$1 AND status IN ('fulfilled','cancelled') AND updated_at>=now()-interval '30 days'
    ) SELECT reviews.rating AS customer_rating,reviews.count AS review_count,
     CASE WHEN recent_reviews.count>=5 AND outcomes.count>=5 THEN round((recent_reviews.score+100.0*outcomes.fulfilled/outcomes.count)/2)::int ELSE NULL END AS health_score,
     recent_reviews.count AS health_review_count,outcomes.count AS health_order_count,
     (SELECT json_agg(json_build_object('date',to_char(days.day,'YYYY-MM-DD'),'amount_minor',COALESCE(collections.amount,0)::text) ORDER BY days.day) FROM days LEFT JOIN collections USING(day)) AS daily_collections,
     EXISTS(SELECT 1 FROM finance_environment) AS collections_available
     FROM reviews CROSS JOIN recent_reviews CROSS JOIN outcomes`,[business]);
   return {...r.rows[0],...metrics.rows[0]};
  });
 }
}
