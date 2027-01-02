import type {VerifiedIdentity} from '../auth/identity.types';
import {historySource,type HistoryPage} from './history';
import {recordMerchantActivity} from './merchant-activity';
import {holdMissedPayment,settleCancellation} from '../payments/cancellation';
import {FinanceLedger,type FinanceIntent} from '../payments/finance-ledger.service';
import {currentOrderPayment,customerOrderOrigin,orderPaymentConfirmed,orderRequiresPayment} from '../payments/order-fulfilment';
import {requireArrival} from '../business/arrival';
import {createHash} from 'node:crypto';
import {BadRequestException,ConflictException,ForbiddenException,Inject,Injectable,NotFoundException} from '@nestjs/common';
import {Pool,PoolClient} from 'pg';
import {DATABASE_POOL} from '../tokens';
import {AccessService} from '../auth/access.service';
import {requireCustomPermission} from './custom-role-policy';
type OrderState='placed'|'accepted'|'preparing'|'ready'|'fulfilled'|'cancelled';
type ReservationState='missed_order'|'confirmed'|'checked_in'|'completed'|'cancelled';
const orderNext:Record<OrderState,readonly OrderState[]>={placed:['accepted','cancelled'],accepted:['preparing','cancelled'],preparing:['ready','cancelled'],ready:['fulfilled','cancelled'],fulfilled:[],cancelled:[]};
const reservationNext:Record<ReservationState,readonly ReservationState[]>={missed_order:[],confirmed:['checked_in','cancelled','missed_order'],checked_in:['completed'],completed:[],cancelled:[]};
@Injectable()
export class BusinessService {
 constructor(@Inject(DATABASE_POOL)private readonly pool:Pool,@Inject(AccessService)private readonly access:AccessService){}
 private async tx<T>(fn:(client:PoolClient)=>Promise<T>):Promise<T>{
  const client=await this.pool.connect();try{await client.query('BEGIN');const value=await fn(client);await client.query('COMMIT');return value;}
  catch(error){await client.query('ROLLBACK');if((error as {code?:string}).code==='23P01')throw new ConflictException('This seating overlaps an existing time');throw error;}finally{client.release();}
 }
 private async emit(client:PoolClient,eventType:string,businessId:string,resourceId:string){
  await client.query('INSERT INTO outbox_events(event_type,payload) VALUES($1,$2)',[eventType,JSON.stringify({businessId,resourceId})]);
 }
 private async authorized(client:PoolClient,subject:string,businessId:string,roles:readonly string[],branchId?:string,allowOwnerSetup=false){
  const state=await this.access.state(subject,client);
  if(state.suspended)throw new ForbiddenException();
  const approval=await client.query("SELECT status FROM active_businesses WHERE id=$1::uuid FOR SHARE",[businessId]);
  if(approval.rowCount!==1)throw new ForbiddenException();
  // Lock granted membership rows until the transaction commits; revocation cannot overtake a write.
  const membership=await client.query(`SELECT role FROM resource_memberships WHERE identity_subject=$1 AND resource_type='business' AND resource_id=$2::uuid AND role=ANY($3::varchar[]) AND active=true ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'manager' THEN 1 ELSE 2 END LIMIT 1 FOR SHARE`,[subject,businessId,roles]);
  if(branchId){const found=await client.query('SELECT 1 FROM business_branches WHERE id=$1 AND business_id=$2 AND active',[branchId,businessId]);if(found.rowCount!==1)throw new NotFoundException('Branch unavailable');}
  const branch=branchId?await client.query("SELECT 1 FROM resource_memberships WHERE identity_subject=$1 AND resource_type='branch' AND resource_id=$2::uuid AND role=ANY($3::varchar[]) AND active=true LIMIT 1 FOR SHARE",[subject,branchId,['staff']]):null;
  // An owner/manager has business-wide authority. Staff require both a business membership and branch grant.
  const role=membership.rows[0]?.role as string|undefined;
  const canUseUnverified=allowOwnerSetup&&role==='owner'&&['pending','rejected'].includes(approval.rows[0].status);
  if(membership.rowCount!==1 || (approval.rows[0].status!=='approved'&&!canUseUnverified) || (branchId&&!['owner','manager'].includes(role??'')&&branch?.rowCount!==1))throw new ForbiddenException('Business verification required for this operation');
  return role;
 }
 async presentation(subject:string,business:string,branch:string,input?:{section:string;value:string;email?:string;instagram?:string;year?:number}){
  return this.tx(async c=>{
   await this.authorized(c,subject,business,['owner','manager'],branch,true);
   if(input){
    const {section,value}=input;
    await c.query('INSERT INTO business_public_profiles(business_id,branch_id) VALUES($1,$2) ON CONFLICT(branch_id) DO NOTHING',[business,branch]);
    if(section==='profile'){
     if(value.length>2000||(input.year!=null&&input.year>new Date().getUTCFullYear()))throw new BadRequestException('Invalid description or year');
     await c.query('UPDATE business_public_profiles SET summary=$2,established_year=$3 WHERE branch_id=$1',[branch,value.trim(),input.year??null]);
    }else if(section==='contact'){
     if((value&&!/^[+()0-9 -]{7,40}$/.test(value))||(input.email&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.email)))throw new BadRequestException('Check public phone and email');
     await c.query('UPDATE business_public_profiles SET public_phone=$2,public_email=$3,instagram=$4 WHERE branch_id=$1',[branch,value||null,input.email||null,input.instagram||null]);
    }else{
     if(!/^(cover|logo|photo[1-6])$/.test(section)||value.length>44000||(value&&!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(value)))throw new BadRequestException('Invalid venue image');
     await c.query(`UPDATE business_public_profiles SET brand_images=CASE WHEN $3::text='' THEN brand_images-$2::text ELSE brand_images||jsonb_build_object($2::text,$3::text) END WHERE branch_id=$1`,[branch,section,value]);
    }
    await c.query("INSERT INTO identity_security_events(actor_subject,event_type,details) VALUES($1,'business.presentation.updated',$2)",[subject,JSON.stringify({business,branch,section})]);await recordMerchantActivity(c,subject,business,branch,section==='cover'||section==='logo'||section.startsWith('photo')?'branch.media.updated':'branch.profile.updated');
   }
   const result=await c.query(`SELECT b.name,b.address,b.timezone,m.display_name,m.status,p.summary,p.public_phone,p.public_email,p.instagram,p.established_year,p.brand_images,
     s.snapshot->>'category' AS category,s.snapshot#>>'{business,registrationNumber}' AS registration,
     s.snapshot#>>'{contact,fullName}' AS contact_name,
     (m.status='approved' AND p.latitude IS NOT NULL AND p.longitude IS NOT NULL AND EXISTS(SELECT 1 FROM branch_location_reviews r WHERE r.branch_id=b.id AND r.status='approved')) AS verified
     FROM business_branches b JOIN active_businesses m ON m.id=b.business_id
     LEFT JOIN business_public_profiles p ON p.branch_id=b.id LEFT JOIN web_business_submissions s ON s.application_id=m.id
     WHERE b.id=$1 AND b.business_id=$2 AND b.active`,[branch,business]);
   if(!result.rowCount)throw new NotFoundException();
   return result.rows[0];
  });
 }
 async services(subject:string,business:string,branch:string,change?:{key:string;enabled:boolean}){
  return this.tx(async c=>{
   await this.authorized(c,subject,business,change?['owner','manager']:['owner','manager','staff'],branch,!change||!['delivery','loyalty'].includes(change.key));
   if(change){
    if(change.key==='merchant_delivery'){
     const updated=await c.query('UPDATE business_branches SET merchant_delivery=$3 WHERE id=$1 AND business_id=$2 AND active',[branch,business,change.enabled]);
     if(!updated.rowCount)throw new NotFoundException();
    }else{
    const request=['delivery','loyalty'].includes(change.key);
    const field=request?'requested_services':'paused_services';
    const add=request?change.enabled:!change.enabled;
    const updated=await c.query(`UPDATE business_branches SET ${field}=CASE WHEN $4 THEN array_append(array_remove(${field},$3),$3) ELSE array_remove(${field},$3) END
      WHERE id=$1 AND business_id=$2 AND active`,[branch,business,change.key,add]);
    if(!updated.rowCount)throw new NotFoundException();
    }
    await c.query("INSERT INTO identity_security_events(actor_subject,event_type,details) VALUES($1,'business.services.changed',$2)",[subject,JSON.stringify({business,branch,...change})]);await recordMerchantActivity(c,subject,business,branch,'branch.services.updated');
   }
   const result=await c.query(`SELECT b.name,b.merchant_delivery,b.paused_services AS paused,b.requested_services AS requested,
    (SELECT count(*)::int FROM business_orders WHERE branch_id=b.id AND status<>'cancelled' AND created_at>=now()-interval '7 days') AS orders,
    (SELECT count(*)::int FROM business_reservations r JOIN business_availability a ON a.id=r.availability_id
      JOIN business_catalogue i ON i.id=a.catalogue_id WHERE r.branch_id=b.id AND i.kind='service' AND r.status<>'cancelled' AND r.created_at>=now()-interval '30 days') AS bookings,
    (SELECT count(*)::int FROM issued_tickets t JOIN paid_holds h ON h.id=t.hold_id WHERE h.branch_id=b.id) AS tickets,
    (SELECT count(*)::int FROM customer_booking_ride_links l JOIN business_reservations r ON r.id=l.reservation_id WHERE r.branch_id=b.id AND l.status='active') AS rides,
    (SELECT count(*)::int FROM business_package_addons WHERE branch_id=b.id) AS extras,
    (SELECT count(*)::int FROM business_reservations r JOIN paid_holds h ON h.reservation_id=r.id JOIN business_catalogue i ON i.id=h.catalogue_id WHERE r.branch_id=b.id AND i.kind='package' AND r.status<>'cancelled') AS packages,
    (SELECT json_object_agg(kind,n) FROM (SELECT kind,count(*) AS n FROM business_catalogue WHERE branch_id=$1 AND active AND published GROUP BY kind) counts) AS listings
    FROM business_branches b WHERE b.id=$1 AND b.business_id=$2 AND b.active`,[branch,business]);
   if(!result.rowCount)throw new NotFoundException();
   return result.rows[0];
  });
 }
 async createBranch(subject:string,businessId:string,input:{name:string;contactEmail?:string;address?:string;timezone?:string;latitude?:number;longitude?:number;city?:string;area?:string;landmark?:string}){
  return this.tx(async c=>{
   await this.authorized(c,subject,businessId,['owner','manager'],undefined,true);
   await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1::uuid::text,91))',[businessId]);
   const located=input.latitude!==undefined;
   if(located&&(!input.address?.trim()||!input.city?.trim()||!input.area?.trim()))throw new BadRequestException('Complete the branch address');
   const r=await c.query(`INSERT INTO business_branches(business_id,name,contact_email,address,timezone,is_default,active,location_required)
    VALUES($1,$2,$3,$4,$5,NOT EXISTS(SELECT FROM business_branches WHERE business_id=$1 AND archived_at IS NULL),NOT $6::boolean,$6) RETURNING *`,
    [businessId,input.name.trim(),input.contactEmail??null,located?null:input.address??null,input.timezone??'Africa/Lagos',located]);
   if(located){
    const {latitude,longitude,address,city,area,landmark}=input;
    await c.query(`INSERT INTO branch_location_reviews(business_id,branch_id,proposed,previous,status,author,submitted_at)
      VALUES($1,$2,$3,'{}','pending',$4,now())`,[businessId,r.rows[0].id,JSON.stringify({latitude,longitude,address,city,area,landmark}),subject]);
   }
   await recordMerchantActivity(c,subject,businessId,r.rows[0].id,'branch.created');return r.rows[0];
  });
 }
 async archiveBranch(subject:string,business:string,branch:string,confirmed:boolean){
  if(confirmed!==true)throw new BadRequestException('Confirm branch deletion');
  return this.tx(async c=>{
   await this.authorized(c,subject,business,['owner'],undefined,true);
   await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1::uuid::text,91))',[business]);
   const current=await c.query('SELECT is_default FROM business_branches WHERE business_id=$1 AND id=$2 AND archived_at IS NULL FOR UPDATE',[business,branch]);
   if(!current.rowCount)throw new NotFoundException('Branch unavailable');
   if(current.rows[0].is_default||!(await c.query('SELECT 1 FROM business_branches WHERE business_id=$1 AND id<>$2 AND archived_at IS NULL LIMIT 1',[business,branch])).rowCount)throw new ConflictException('The default or only branch must be kept.');
   const open=await c.query(`SELECT 1 FROM business_orders WHERE branch_id=$1 AND status NOT IN ('fulfilled','cancelled')
     UNION ALL SELECT 1 FROM business_reservations WHERE branch_id=$1 AND status NOT IN ('completed','cancelled')
     UNION ALL SELECT 1 FROM paid_holds WHERE branch_id=$1 AND status='held'
     UNION ALL SELECT 1 FROM business_event_config WHERE branch_id=$1 AND ends_at>now() LIMIT 1`,[branch]);
   if(open.rowCount)throw new ConflictException('Resolve outstanding orders, reservations, holds or events before deleting this branch.');
   await c.query('UPDATE business_branches SET active_before_archive=active,archived_at=clock_timestamp(),active=false WHERE id=$1',[branch]);
   const revoked=await c.query(`UPDATE resource_memberships SET active=false WHERE resource_type='branch'
    AND resource_id=$1 AND active RETURNING identity_subject`,[branch]);
   if(revoked.rowCount)await c.query(`UPDATE resource_memberships m SET active=false WHERE m.resource_type='business'
    AND m.resource_id=$1 AND m.role='staff' AND m.active AND m.identity_subject=ANY($2::text[])
    AND NOT EXISTS (SELECT FROM resource_memberships a JOIN business_branches b ON b.id=a.resource_id
      WHERE a.resource_type='branch' AND a.identity_subject=m.identity_subject AND a.role='staff'
       AND a.active AND b.business_id=$1 AND b.archived_at IS NULL)`,[business,revoked.rows.map(r=>r.identity_subject)]);
   await c.query("INSERT INTO identity_security_events(actor_subject,event_type,details) VALUES($1,'business.branch_archived',$2)",[subject,JSON.stringify({business,branch})]);await recordMerchantActivity(c,subject,business,branch,'branch.archived');
   return {archived:true};
  });
 }
 async deletedBranches(subject:string,business:string){
  return this.tx(async c=>{
   await this.authorized(c,subject,business,['owner'],undefined,true);
   return (await c.query(`SELECT id,name,archived_at + interval '720 hours' AS restore_until,clock_timestamp() AS server_time
    FROM business_branches WHERE business_id=$1 AND archived_at > clock_timestamp()-interval '720 hours'
    ORDER BY archived_at DESC,id`,[business])).rows;
  });
 }
 async restoreBranch(subject:string,business:string,branch:string){
  return this.tx(async c=>{
   await this.authorized(c,subject,business,['owner'],undefined,true);
   await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1::uuid::text,91))',[business]);
   const result=await c.query(`UPDATE business_branches SET archived_at=NULL,
    active=coalesce(active_before_archive,false) AND NOT location_required,active_before_archive=NULL
    WHERE business_id=$1 AND id=$2 AND archived_at > clock_timestamp()-interval '720 hours'
    RETURNING id,active`,[business,branch]);
   if(!result.rowCount)throw new NotFoundException('Branch unavailable or recovery period has ended.');
   await c.query("INSERT INTO identity_security_events(actor_subject,event_type,details) VALUES($1,'business.branch_restored',$2)",[subject,JSON.stringify({business,branch})]);await recordMerchantActivity(c,subject,business,branch,'branch.restored');
   return result.rows[0];
  });
 }
 async branches(subject:string,businessId:string){
  return this.tx(async c=>{await this.authorized(c,subject,businessId,['owner','manager','staff'],undefined,true);const permissions=await c.query("SELECT role FROM resource_memberships WHERE identity_subject=$1 AND resource_type='business' AND resource_id=$2 AND active AND role IN ('owner','manager') LIMIT 1",[subject,businessId]);
   return (await c.query(permissions.rowCount?'SELECT * FROM business_branches WHERE business_id=$1 AND archived_at IS NULL ORDER BY is_default DESC,created_at,id':"SELECT b.* FROM business_branches b JOIN resource_memberships m ON m.resource_type='branch' AND m.resource_id=b.id AND m.identity_subject=$2 AND m.active AND m.role='staff' WHERE b.business_id=$1 AND b.archived_at IS NULL ORDER BY b.is_default DESC,b.created_at,b.id",permissions.rowCount?[businessId]:[businessId,subject])).rows;});
 }
 async saveMenu(subject:string,business:string,branch:string,input:{requestKey:string;id?:string;name:string;description:string;category:string;photo:string;priceMinor:number;published:boolean;kind:string}){
  return this.tx(async c=>{
   await this.authorized(c,subject,business,['owner','manager'],branch,!input.published);
   if(input.name.trim().length<2||!input.category.trim())throw new BadRequestException('Name and category required');
   const values=[business,branch,input.name.trim(),input.description.trim()||null,input.kind,input.priceMinor,input.published,input.category.trim(),input.photo||null];
   if(input.id){
    const result=await c.query(`UPDATE business_catalogue SET name=$3,description=$4,price_minor=$6,published=$7,menu_category=$8,menu_photo=$9
     WHERE business_id=$1 AND branch_id=$2 AND kind=$5 AND id=$10 AND active RETURNING id,published`,[...values,input.id]);
    if(!result.rowCount)throw new NotFoundException('Item unavailable');await recordMerchantActivity(c,subject,business,branch,'catalogue.updated');
    return result.rows[0];
   }
   const result=await c.query(`INSERT INTO business_catalogue(business_id,branch_id,name,description,kind,price_minor,published,menu_category,menu_photo,menu_request,currency)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'NGN')
    ON CONFLICT(branch_id,menu_request) WHERE menu_request IS NOT NULL DO NOTHING RETURNING id,published`,[...values,input.requestKey]);
   if(result.rowCount){await recordMerchantActivity(c,subject,business,branch,'catalogue.created');return result.rows[0];}
   const prior=await c.query(`SELECT id,published FROM business_catalogue WHERE business_id=$1 AND branch_id=$2 AND menu_request=$10
    AND name=$3 AND description IS NOT DISTINCT FROM $4 AND kind=$5 AND price_minor=$6 AND published=$7 AND menu_category=$8 AND menu_photo IS NOT DISTINCT FROM $9`,[...values,input.requestKey]);
   if(!prior.rowCount)throw new ConflictException('Menu submission changed');
   return prior.rows[0];
  });
 }
 async createItem(subject:string,businessId:string,branchId:string,input:{name:string;description?:string;kind:string;priceMinor:number;currency?:string;published?:boolean}){
  return this.tx(async c=>{await this.authorized(c,subject,businessId,['owner','manager'],branchId,true);
   if(input.published===true&&!(await c.query("SELECT 1 FROM active_businesses WHERE id=$1 AND status='approved' FOR SHARE",[businessId])).rowCount)throw new ConflictException('Business verification required before publishing');
   const r=await c.query("INSERT INTO business_catalogue(business_id,branch_id,name,description,kind,price_minor,currency,published) SELECT $1,$2,$3,$4,$5,$6,$7,$8 WHERE EXISTS(SELECT 1 FROM business_branches WHERE id=$2 AND business_id=$1 AND active) RETURNING *",[businessId,branchId,input.name.trim(),input.description??null,input.kind,input.priceMinor,input.currency??'NGN',input.published??false]);
   if(!r.rowCount)throw new NotFoundException('Branch unavailable');await recordMerchantActivity(c,subject,businessId,branchId,'catalogue.created');return r.rows[0];});
 }
 async items(subject:string,businessId:string,branchId:string){
  return this.tx(async c=>{await this.authorized(c,subject,businessId,['owner','manager','staff'],branchId,true);
   return (await c.query('SELECT i.*,i.kind=ANY(b.paused_services) AS service_paused,e.venue_address,e.venue_latitude,e.venue_longitude FROM business_catalogue i JOIN business_branches b ON b.id=i.branch_id LEFT JOIN business_event_config e ON e.catalogue_id=i.id AND e.business_id=i.business_id AND e.branch_id=i.branch_id WHERE i.business_id=$1 AND i.branch_id=$2 AND i.active ORDER BY i.created_at,i.id',[businessId,branchId])).rows;});
 }
 async calendar(subject:string,business:string,branch:string,input:{name:string;priceMinor:number;capacity:number;opensMinute:number;closesMinute:number;duration:number;minParty?:number;maxParty?:number;advanceDays?:number;weekendMinor?:number;specialDates?:Array<{date:string;closed:boolean;priceMinor?:number;open?:number;close?:number}>}){
  const min=input.minParty??1,max=input.maxParty??Math.min(50,input.capacity);
  if(min>max||max>input.capacity)throw new BadRequestException('Guest limits must fit the seating capacity');
  const specials=input.specialDates??[];
  if(new Set(specials.map(d=>d.date)).size!==specials.length||specials.some(d=>!d.closed&&((d.open??input.opensMinute)+input.duration>(d.close??input.closesMinute))))
   throw new BadRequestException('Each date must be unique and fit a complete seating');
  if(input.name.trim().length<2||input.opensMinute+input.duration>input.closesMinute)
   throw new BadRequestException('Enter a reservation name and hours that fit at least one seating');
  return this.tx(async c=>{
   await this.authorized(c,subject,business,['owner','manager'],branch,true);
   const venue=await c.query(`SELECT b.id,m.status FROM business_branches b JOIN active_businesses m ON m.id=b.business_id
    WHERE b.id=$1 AND b.business_id=$2 AND b.active FOR UPDATE OF b`,[branch,business]);
   if(!venue.rowCount)throw new ConflictException('Choose an active branch');
   // Pending owners can prepare the same calendar but cannot publish it.
   const published=venue.rows[0].status==='approved';
   const item=(await c.query(`INSERT INTO business_catalogue
    (business_id,branch_id,name,kind,price_minor,published,reservation_capacity,reservation_open,reservation_close,reservation_minutes)
    VALUES($1,$2,$3,'service',$4,$9,$5,$6,$7,$8)
    ON CONFLICT(branch_id) WHERE reservation_capacity IS NOT NULL AND active DO UPDATE SET
     name=excluded.name,price_minor=excluded.price_minor,published=excluded.published,reservation_capacity=excluded.reservation_capacity,
     reservation_open=excluded.reservation_open,reservation_close=excluded.reservation_close,reservation_minutes=excluded.reservation_minutes
    RETURNING id`,[business,branch,input.name.trim(),input.priceMinor,input.capacity,input.opensMinute,input.closesMinute,input.duration,published])).rows[0];
   await c.query(`UPDATE business_catalogue SET min_party=$2,max_party=$3,advance_days=$4,weekend_minor=$5,special_dates=$6 WHERE id=$1`,
    [item.id,min,max,input.advanceDays??31,input.weekendMinor??null,JSON.stringify(Object.fromEntries(specials.map(d=>[d.date,d])))]);
   const future=await c.query('SELECT reserved FROM business_availability WHERE catalogue_id=$1 AND starts_at>now() FOR UPDATE',[item.id]);
   if(future.rows.some(row=>row.reserved>input.capacity))throw new ConflictException('Capacity is below seats already booked or held');
   await c.query('SELECT refresh_table_calendar($1,true)',[item.id]);
   await c.query("INSERT INTO audit_events(actor_subject,action,resource_type,resource_id) VALUES($1,'reservation.calendar.saved','catalogue',$2)",[subject,item.id]);await recordMerchantActivity(c,subject,business,branch,'reservation.calendar.updated');
   return item;
  });
 }
 async createSlot(subject:string,businessId:string,branchId:string,input:{catalogueId:string;startsAt:string;endsAt:string;capacity:number}){
  if(!Number.isFinite(Date.parse(input.startsAt))||!Number.isFinite(Date.parse(input.endsAt))||Date.parse(input.endsAt)<=Date.parse(input.startsAt))throw new BadRequestException('Invalid slot time');
  return this.tx(async c=>{await this.authorized(c,subject,businessId,['owner','manager'],branchId,true);
   const r=await c.query("INSERT INTO business_availability(business_id,branch_id,catalogue_id,starts_at,ends_at,capacity) SELECT $1,$2,$3,$4::timestamptz,$5::timestamptz,$6 WHERE EXISTS(SELECT 1 FROM business_catalogue WHERE id=$3 AND business_id=$1 AND branch_id=$2 AND active AND kind IN ('service','package') AND reservation_capacity IS NULL) RETURNING *",[businessId,branchId,input.catalogueId,input.startsAt,input.endsAt,input.capacity]);
   if(!r.rowCount)throw new NotFoundException('Catalogue item unavailable');await recordMerchantActivity(c,subject,businessId,branchId,'availability.created');return r.rows[0];});
 }
 async slots(subject:string,businessId:string,branchId:string){
  return this.tx(async c=>{await this.authorized(c,subject,businessId,['owner','manager','staff'],branchId,true);
   await c.query("SELECT refresh_table_calendar(id) FROM business_catalogue WHERE branch_id=$1 AND active AND reservation_capacity IS NOT NULL",[branchId]);
   return (await c.query("SELECT * FROM business_availability WHERE business_id=$1 AND branch_id=$2 AND (in_schedule OR reserved>0) AND catalogue_id IN (SELECT id FROM business_catalogue WHERE kind IN ('service','package')) ORDER BY starts_at",[businessId,branchId])).rows;});
 }
 async reserve(subject:string,businessId:string,branchId:string,input:{availabilityId:string;customerSubject:string;guests:number;requestKey?:string}){
  if(input.requestKey!==undefined&&!/^[A-Za-z0-9_-]{8,100}$/.test(input.requestKey))throw new BadRequestException('Invalid request key');
  if(typeof input.customerSubject!=='string'||!input.customerSubject.trim()||input.customerSubject.length>255||!Number.isSafeInteger(input.guests)||input.guests<1||input.guests>10000)throw new BadRequestException('Invalid guest count');
  return this.tx(async c=>{await this.authorized(c,subject,businessId,['owner','manager','staff'],branchId);
   if(input.requestKey){
    await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[businessId+':reservation:'+input.customerSubject+':'+input.requestKey]);
    const prior=await c.query<{id:string;availability_id:string;guests:number}>('SELECT id,availability_id,guests FROM business_reservations WHERE business_id=$1 AND branch_id=$2 AND customer_subject=$3 AND request_key=$4',[businessId,branchId,input.customerSubject,input.requestKey]);
    if(prior.rowCount){if(prior.rows[0].availability_id!==input.availabilityId||prior.rows[0].guests!==input.guests)throw new ConflictException('Idempotency key reused with different reservation');return (await c.query('SELECT * FROM business_reservations WHERE id=$1 AND business_id=$2 AND branch_id=$3',[prior.rows[0].id,businessId,branchId])).rows[0];}
   }
   const updated=await c.query("UPDATE business_availability a SET reserved=a.reserved+$4 WHERE a.id=$1 AND a.business_id=$2 AND a.branch_id=$3 AND a.active AND a.starts_at>now() AND a.reserved+$4<=a.capacity AND EXISTS(SELECT 1 FROM business_catalogue i WHERE i.id=a.catalogue_id AND i.business_id=a.business_id AND i.branch_id=a.branch_id AND i.active AND i.published AND (i.reservation_capacity IS NULL OR $4 BETWEEN i.min_party AND i.max_party)) RETURNING a.id",[input.availabilityId,businessId,branchId,input.guests]);
   if(!updated.rowCount)throw new ConflictException('Slot unavailable or capacity exhausted');
   const r=await c.query("INSERT INTO business_reservations(business_id,branch_id,availability_id,customer_subject,guests,request_key) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",[businessId,branchId,input.availabilityId,input.customerSubject,input.guests,input.requestKey??null]);await this.emit(c,'business.reservation.confirmed',businessId,r.rows[0].id);await recordMerchantActivity(c,subject,businessId,branchId,'reservation.confirmed');return r.rows[0];});
 }
 async authorizeStream(identity:VerifiedIdentity,business:string,branch:string){
  return this.tx(async c=>{
   await this.authorized(c,identity.subject,business,['owner','manager','staff'],branch,true);
   const valid=await c.query(`SELECT 1 FROM auth_session s JOIN account_access a ON a.identity_subject=s.user_id
    WHERE s.id=$1 AND s.user_id=$2 AND s.expires_at>now() AND a.account_type='business'
    AND (a.revoked_after IS NULL OR a.revoked_after<to_timestamp($3))
    AND NOT EXISTS(SELECT 1 FROM revoked_identity_sessions WHERE session_id=s.id AND identity_subject=s.user_id)`,
    [identity.sessionId,identity.subject,identity.issuedAt]);
   if(!valid.rowCount)throw new ForbiddenException();
  });
 }
 // One statement gives the dashboard consistent, branch-wide counts and the
 // next three arrivals. Only those three rows need a payment lookup.
 async tasks(subject:string,businessId:string,branchId:string){
  return this.tx(async c=>{
   await this.authorized(c,subject,businessId,['owner','manager','staff'],branchId,true);
   const result=await c.query(`WITH upcoming AS (
    SELECT r.id,r.guest_name,r.guests,r.created_at,a.starts_at
    FROM business_reservations r
    LEFT JOIN business_availability a ON a.id=r.availability_id AND a.business_id=r.business_id AND a.branch_id=r.branch_id
    WHERE r.business_id=$1 AND r.branch_id=$2 AND r.status='confirmed' AND (a.ends_at IS NULL OR a.ends_at>now())
   ), arrivals AS (
    SELECT * FROM upcoming ORDER BY starts_at ASC NULLS LAST,created_at DESC,id DESC LIMIT 3
   )
   SELECT count(*)::int AS "orderCount",
    json_build_object('placed',count(*) FILTER(WHERE status='placed'),'accepted',count(*) FILTER(WHERE status='accepted'),
     'preparing',count(*) FILTER(WHERE status='preparing'),'ready',count(*) FILTER(WHERE status='ready')) AS active,
    (SELECT count(*)::int FROM business_reservations WHERE business_id=$1 AND branch_id=$2) AS "reservationCount",
    (SELECT count(*)::int FROM upcoming) AS "confirmedCount",
    (SELECT coalesce(json_agg(json_build_object('id',r.id,'guest_name',r.guest_name,'guests',r.guests,
      'created_at',r.created_at,'starts_at',r.starts_at,'paid',p.id IS NOT NULL)
      ORDER BY r.starts_at ASC NULLS LAST,r.created_at DESC,r.id DESC),'[]')
     FROM arrivals r LEFT JOIN paid_holds h ON h.reservation_id=r.id AND h.business_id=$1 AND h.branch_id=$2
     LEFT JOIN payment_intents p ON p.id=h.intent_id AND p.business_id=$1 AND p.status='succeeded') AS recent
   FROM business_orders WHERE business_id=$1 AND branch_id=$2`,[businessId,branchId]);
   return result.rows[0];
  });
 }
 // Calendar and filter counts need the complete booking index, never the
 // payment, customer subject, refund or seating history of every guest.
 async bookingIndex(subject:string,businessId:string,branchId:string,page:HistoryPage){
  return this.tx(async c=>{
   await this.authorized(c,subject,businessId,['owner','manager','staff'],branchId,true);
   const args:unknown[]=[businessId,branchId];
   const source=historySource('business_reservations',page,args);
   return (await c.query(`SELECT id,status,availability_id,guests,guest_name FROM ${source} r
    ORDER BY created_at DESC,id DESC`,args)).rows;
  });
 }
 async reservations(subject:string,businessId:string,branchId:string,page?:HistoryPage){
  return this.tx(async c=>{const role=await this.authorized(c,subject,businessId,['owner','manager','staff'],branchId,true);
   const values:unknown[]=[businessId,branchId,role==='owner'||role==='manager',process.env.FAJI_PAYMENT_MODE==='simulated'];
   const source=historySource('business_reservations',page,values);
   return (await c.query(`SELECT r.*,
      (SELECT json_agg(m ORDER BY m.changed_at DESC) FROM (SELECT previous_start,next_start,changed_at FROM business_seating_moves WHERE reservation_id=r.id ORDER BY changed_at DESC LIMIT 30) m) AS seating_moves,
      p.id IS NOT NULL AS paid,
      coalesce($3::boolean AND $4::boolean AND p.environment='test' AND p.execution_mode='simulated'
       AND h.status='confirmed' AND r.status='confirmed', false) AS can_cancel_with_simulated_refund,
      CASE WHEN $3::boolean AND p.id IS NOT NULL THEN json_build_object(
       'amount_minor',p.amount_minor::text,
       'platform_penalty_minor',t.penalty_platform::text,
       'business_penalty_minor',t.penalty_business::text,
       'cancellation_refund_minor',t.returned_minor::text,
       'refunded_minor',(SELECT coalesce(sum(amount_minor),0)::text FROM finance_refunds WHERE intent_id=p.id AND state='processed')
      ) END AS payment_breakdown
     FROM ${source} r
     LEFT JOIN paid_holds h ON h.reservation_id=r.id AND h.business_id=r.business_id AND h.branch_id=r.branch_id
     LEFT JOIN payment_intents p ON p.id=h.intent_id AND p.business_id=r.business_id AND p.status='succeeded'
     LEFT JOIN payment_terms t ON t.intent_id=p.id
     WHERE r.business_id=$1 AND r.branch_id=$2 ORDER BY r.created_at DESC,r.id DESC`,values)).rows;});
 }
 async reservationStatus(subject:string,businessId:string,branchId:string,id:string,to:ReservationState,fullSimulatedRefund=false,customRole=false){
  if(customRole&&(fullSimulatedRefund||!['checked_in','completed'].includes(to)))throw new ForbiddenException('Custom role permission required');
  if(fullSimulatedRefund&&to!=='cancelled')throw new BadRequestException('Refund confirmation applies only to cancellation');
  return this.tx(async c=>{
   const ledger=new FinanceLedger(this.pool);
   if(to==='missed_order'||to==='cancelled')await ledger.lock(c,businessId);
   if(customRole)await requireCustomPermission(c,subject,businessId,branchId,'bookings.manage');
   else await this.authorized(c,subject,businessId,fullSimulatedRefund?['owner','manager']:['owner','manager','staff'],branchId);
   const previous=await c.query<{status:ReservationState;guests:number;availability_id:string}>('SELECT * FROM business_reservations WHERE id=$1 AND business_id=$2 AND branch_id=$3 FOR UPDATE',[id,businessId,branchId]);
   if(!previous.rowCount)throw new NotFoundException('Reservation not found');
   const from=previous.rows[0];
   if(fullSimulatedRefund&&from.status==='cancelled'){
    const prior=await c.query(`SELECT 1 FROM paid_holds h JOIN payment_terms t ON t.intent_id=h.intent_id
      WHERE h.reservation_id=$1 AND h.business_id=$2 AND h.branch_id=$3 AND t.cancellation_kind='business'`,[id,businessId,branchId]);
    if(prior.rowCount)return from;
   }
   if(!reservationNext[from.status].includes(to))throw new ConflictException('Illegal reservation transition');
   if(to==='missed_order'&&!(await c.query('SELECT 1 FROM business_availability WHERE id=$1 AND ends_at<=clock_timestamp() FOR SHARE',[from.availability_id])).rowCount)
    throw new ConflictException('Mark a Missed Order only after the seating ends');
   if(to==='missed_order')await holdMissedPayment(c,ledger,id,subject);
   if(to==='checked_in')await requireArrival(c,from.availability_id);
   if(to==='cancelled'){
    const paid=(await c.query<FinanceIntent>(`
     SELECT p.*,p.amount_minor::text FROM paid_holds h JOIN payment_intents p ON p.id=h.intent_id
     WHERE h.reservation_id=$1 AND h.business_id=$2 AND h.branch_id=$3 AND p.business_id=$2
      AND p.status='succeeded' AND h.status='confirmed' FOR UPDATE OF p,h`,[id,businessId,branchId])).rows[0];
    if(paid&&!fullSimulatedRefund)throw new ConflictException('Paid reservation cancellation requires the verified finance refund workflow');
    if(fullSimulatedRefund&&!paid)throw new ConflictException('No confirmed payment is available to refund');
    if(paid){
     if(!(await c.query('SELECT 1 FROM business_availability WHERE id=$1 AND ends_at>clock_timestamp() FOR SHARE',[from.availability_id])).rowCount)
      throw new ConflictException('The seating has already ended');
     await settleCancellation(c,ledger,paid,false,subject,true);
    }
    const released=await c.query('UPDATE business_availability SET reserved=reserved-$4 WHERE id=$1 AND business_id=$2 AND branch_id=$3 AND reserved>=$4 RETURNING id',[from.availability_id,businessId,branchId,from.guests]);
    if(!released.rowCount)throw new ConflictException('Insufficient reserved capacity for cancellation');
    const components=await c.query<{availability_id:string;quantity:number}>(`
     SELECT pc.availability_id,pc.quantity FROM package_component_holds pc
     JOIN paid_holds h ON h.id=pc.hold_id
     WHERE h.reservation_id=$1 AND pc.released_at IS NULL ORDER BY pc.availability_id FOR UPDATE OF pc`,[id]);
    for(const component of components.rows){
     const freed=await c.query('UPDATE business_availability SET reserved=reserved-$2 WHERE id=$1 AND reserved>=$2 RETURNING id',[component.availability_id,component.quantity]);
     if(!freed.rowCount)throw new ConflictException('Package component release failed');
    }
    await c.query(`UPDATE package_component_holds pc SET released_at=now() FROM paid_holds h
     WHERE pc.hold_id=h.id AND h.reservation_id=$1 AND pc.released_at IS NULL`,[id]);
    if(paid)await c.query("UPDATE paid_holds SET status='cancelled' WHERE intent_id=$1 AND reservation_id=$2",[paid.id,id]);
   }
   if(customRole)await requireCustomPermission(c,subject,businessId,branchId,'bookings.manage');
   const r=await c.query('UPDATE business_reservations SET status=$2,updated_at=now() WHERE id=$1 RETURNING *',[id,to]);await this.emit(c,'business.reservation.'+to,businessId,id);await recordMerchantActivity(c,subject,businessId,branchId,`reservation.${to}`);return r.rows[0];});
 }
 async placeOrder(subject:string,businessId:string,branchId:string,input:{customerSubject:string;customerName?:string;items:{catalogueId:string;quantity:number}[];requestKey?:string}){
  if(input.requestKey!==undefined&&!/^[A-Za-z0-9_-]{8,100}$/.test(input.requestKey))throw new BadRequestException('Invalid request key');
  if(typeof input.customerSubject!=='string'||!input.customerSubject.trim()||input.customerSubject.length>255||!Array.isArray(input.items)||!input.items.length||input.items.length>100||input.items.some(i=>!i||typeof i.catalogueId!=='string')||new Set(input.items.map(i=>i.catalogueId)).size!==input.items.length)throw new BadRequestException('Invalid order items');
  return this.tx(async c=>{await this.authorized(c,subject,businessId,['owner','manager','staff'],branchId);
   if(input.items.some(i=>!i||!Number.isSafeInteger(i.quantity)||i.quantity<1||i.quantity>10000))throw new BadRequestException('Invalid quantity');
   if(input.requestKey){
    await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[businessId+':order:'+input.customerSubject+':'+input.requestKey]);
    const prior=await c.query<{id:string;walk_in_name?:string}>('SELECT id,walk_in_name FROM business_orders WHERE business_id=$1 AND branch_id=$2 AND customer_subject=$3 AND request_key=$4',[businessId,branchId,input.customerSubject,input.requestKey]);
    if(prior.rowCount){
     const previous=await c.query<{catalogue_id:string;quantity:number}>('SELECT catalogue_id,quantity FROM business_order_items WHERE order_id=$1 AND business_id=$2 AND branch_id=$3',[prior.rows[0].id,businessId,branchId]);
     const expected=new Map(input.items.map(i=>[i.catalogueId,i.quantity]));
     if((prior.rows[0].walk_in_name||null)!==(input.customerName?.trim()||null)||previous.rows.length!==expected.size||previous.rows.some(i=>expected.get(i.catalogue_id)!==i.quantity))throw new ConflictException('Idempotency key reused with different order');
     return (await c.query('SELECT * FROM business_orders WHERE id=$1',[prior.rows[0].id])).rows[0];
    }
   }
   const ids=input.items.map(i=>i.catalogueId);
   const products=await c.query<{id:string;price_minor:string;currency:string}>("SELECT id,price_minor::text,currency FROM business_catalogue WHERE business_id=$1 AND branch_id=$2 AND id=ANY($3::uuid[]) AND active AND published FOR SHARE",[businessId,branchId,ids]);
   if(products.rowCount!==ids.length)throw new ConflictException('Catalogue item unavailable');
   if(new Set(products.rows.map(p=>p.currency)).size!==1)throw new ConflictException('Mixed currencies');
   const byId=new Map(products.rows.map(p=>[p.id,p]));
   const total=input.items.reduce((sum,i)=>sum+BigInt(byId.get(i.catalogueId)!.price_minor)*BigInt(i.quantity),0n);
   if(total>9223372036854775807n)throw new BadRequestException('Order total overflow');
   const order=await c.query("INSERT INTO business_orders(business_id,branch_id,customer_subject,total_minor,currency,request_key,walk_in_name) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *",[businessId,branchId,input.customerSubject,total.toString(),products.rows[0].currency,input.requestKey??null,input.customerName?.trim()||null]);
   for(const item of input.items)await c.query("INSERT INTO business_order_items(business_id,branch_id,order_id,catalogue_id,quantity,unit_price_minor) VALUES($1,$2,$3,$4,$5,$6)",[businessId,branchId,order.rows[0].id,item.catalogueId,item.quantity,byId.get(item.catalogueId)!.price_minor]);
   await this.emit(c,'business.order.placed',businessId,order.rows[0].id);await recordMerchantActivity(c,subject,businessId,branchId,'order.placed');return order.rows[0];});
 }
 async orderCounts(subject:string,businessId:string,branchId:string){
  return this.tx(async c=>{
   await this.authorized(c,subject,businessId,['owner','manager','staff'],branchId,true);
   return (await c.query(`SELECT count(*) FILTER(WHERE status='fulfilled')::int AS fulfilled,
    count(*) FILTER(WHERE status='cancelled')::int AS cancelled
    FROM business_orders WHERE business_id=$1 AND branch_id=$2`,[businessId,branchId])).rows[0];
  });
 }
 async orders(subject:string,businessId:string,branchId:string,page?:HistoryPage){
  return this.tx(async c=>{const role=await this.authorized(c,subject,businessId,['owner','manager','staff'],branchId,true);
   await c.query('SET LOCAL jit = off');
   const values:unknown[]=[businessId,branchId,role==='owner'||role==='manager'];
   const source=historySource('business_orders',page,values);
   return (await c.query(`SELECT o.id,o.business_id,o.branch_id,o.customer_subject,o.walk_in_name,o.status,o.total_minor,o.currency,
     o.created_at,o.updated_at,o.cancellation_reason,o.pickup_verified_at,o.delivery_address IS NOT NULL AS delivery,
     CASE WHEN o.status NOT IN ('fulfilled','cancelled') THEN o.delivery_address END AS delivery_address,
     CASE WHEN ${orderPaymentConfirmed} AND payment.execution_mode='simulated' THEN 'simulated_paid'
       WHEN ${orderPaymentConfirmed} THEN 'paid'
       WHEN payment.status IN ('failed','cancelled') THEN payment.status::text
       WHEN ${orderRequiresPayment} THEN 'pending' END AS payment_state,
     CASE WHEN $3::boolean AND payment.status='succeeded' THEN json_build_object(
       'id',payment.id,'amount_minor',payment.amount_minor::text,
       'platform_minor',coalesce(terms.penalty_platform,terms.commission_minor)::text,
       'business_minor',coalesce(terms.penalty_business,terms.merchant_minor)::text,
       'resolution',terms.resolution,
       'refunded_minor',(SELECT coalesce(sum(amount_minor),0)::text FROM finance_refunds WHERE intent_id=payment.id AND state='processed')
     ) END AS payment_breakdown,
     ${customerOrderOrigin} AS pickup_required,
     (SELECT json_agg(json_build_object('name',p.name,'quantity',i.quantity,'unit_price_minor',i.unit_price_minor::text)
       ORDER BY i.catalogue_id) FROM business_order_items i
       JOIN business_catalogue p ON p.id=i.catalogue_id AND p.branch_id=i.branch_id AND p.business_id=i.business_id
       WHERE i.order_id=o.id AND i.branch_id=o.branch_id AND i.business_id=o.business_id) AS items
     FROM ${source} o ${currentOrderPayment} WHERE o.business_id=$1 AND o.branch_id=$2 ORDER BY o.created_at DESC,o.id DESC`,values)).rows;});
 }
 async orderStatus(subject:string,businessId:string,branchId:string,id:string,to:OrderState,code?:string,cancellationReason?:string,customRole=false){
  if(customRole&&(cancellationReason!==undefined||!['accepted','preparing','ready','fulfilled'].includes(to)))throw new ForbiddenException('Custom role permission required');
  if(cancellationReason!=null&&to!=='cancelled')throw new BadRequestException('Cancellation reason applies only to cancellation');
  return this.tx(async c=>{if(customRole)await requireCustomPermission(c,subject,businessId,branchId,'orders.manage');else await this.authorized(c,subject,businessId,['owner','manager','staff'],branchId);
   // Match capture/refund lock order; then the order lock serializes intent preparation.
   await new FinanceLedger(this.pool).lock(c,businessId);
   // Return the existing order on an idempotent cancellation replay.
   const current=await c.query<{status:OrderState}>('SELECT * FROM business_orders WHERE id=$1 AND business_id=$2 AND branch_id=$3 FOR UPDATE',[id,businessId,branchId]);
   if(!current.rowCount)throw new NotFoundException('Order not found');
   if(to==='cancelled'&&cancellationReason!=null&&current.rows[0].status==='cancelled')return current.rows[0];
   if(!orderNext[current.rows[0].status].includes(to))throw new ConflictException('Illegal order transition');
   if(to!=='cancelled'){
    const state=(await c.query<{payment_required:boolean;payment_confirmed:boolean;pickup_required:boolean}>(`
     SELECT ${orderRequiresPayment} AS payment_required,${orderPaymentConfirmed} AS payment_confirmed,
      ${customerOrderOrigin} AS pickup_required
     FROM business_orders o ${currentOrderPayment} WHERE o.id=$1`,[id])).rows[0];
    if(!state||state.payment_required&&!state.payment_confirmed)
     throw new ConflictException('Wait for payment confirmation before advancing this order');
    // Pickup proof establishes handoff, not payment.
    if(to==='fulfilled'&&(state.pickup_required||code!==undefined)){
     if(!code||!state.pickup_required)throw new ConflictException('A customer pickup code is required');
     const proof=await c.query(`UPDATE business_orders SET pickup_verified_at=clock_timestamp(),pickup_verified_by=$2
       WHERE id=$1 AND pickup_digest=$3 AND pickup_expires_at>clock_timestamp() RETURNING id`,
       [id,subject,createHash('sha256').update(code).digest()]);
     if(!proof.rowCount)throw new ConflictException('Code invalid or expired. Ask the customer for a new code.');
    }
   }
   if(customRole)await requireCustomPermission(c,subject,businessId,branchId,'orders.manage');
   const updated=await c.query('UPDATE business_orders SET status=$2,updated_at=now(),pickup_digest=NULL,pickup_expires_at=NULL,cancellation_reason=$3 WHERE id=$1 RETURNING *',[id,to,cancellationReason??null]);await this.emit(c,'business.order.'+to,businessId,id);await recordMerchantActivity(c,subject,businessId,branchId,`order.${to}`);return updated.rows[0];});
 }
}
