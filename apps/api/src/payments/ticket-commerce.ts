import {BadRequestException,ConflictException,NotFoundException} from '@nestjs/common';
import type {Pool,PoolClient} from 'pg';
import {minor} from './finance-ledger.service';
import {requireBusinessSalesOpen} from '../business/business-sales-pause';

export type TicketSelection={ticketClassId?:string;promoCode?:string};
export type TicketQuoteInput=TicketSelection&{sourceId:string;quantity:number};
export type TicketClassInput={name:string;priceMinor:string;capacity:number;active?:boolean};
export type TicketPromoInput={code:string;discountKind:'percent'|'fixed';discountValue:string;expiresAt:string;usageLimit:number;perPersonLimit:number;eventIds:string[]};
type Source={catalogue_id:string;business_id:string;branch_id:string};
type ClassRow={id:string;name:string;price_minor:string;capacity:number;held:number;issued:number;active:boolean};
type PromoRow={id:string;code:string;discount_kind:'percent'|'fixed';discount_value:string;expires_at:Date;usage_limit:number;per_person_limit:number;active:boolean;event_ids:string[];used:number;held:number};
export type TicketPrice={ticketClassId:string|null;ticketClassName:string|null;promoId:string|null;promoCode:string|null;unitMinor:string;subtotalMinor:string;discountMinor:string;amountMinor:string};

export function normalPromo(code:string|undefined):string|null{
 if(code===undefined)return null;
 if(typeof code!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$/.test(code.trim()))throw new BadRequestException('Enter a valid promo code');
 return code.trim().toUpperCase();
}
export function ticketDiscount(subtotal:bigint,kind:'percent'|'fixed',value:string):bigint{
 const amount=minor(value);
 const discount=kind==='percent'?subtotal*amount/100n:amount;
 if((kind==='percent'&&amount>=100n)||discount<=0n||discount>=subtotal)throw new ConflictException('Promo code must leave a positive payable amount');
 return discount;
}
export function classView(row:ClassRow){
 return {id:row.id,name:row.name,priceMinor:row.price_minor,capacity:row.capacity,held:row.held,issued:row.issued,remaining:row.capacity-row.held-row.issued,active:row.active};
}
export function promoView(row:PromoRow){
 return {id:row.id,code:row.code,discountKind:row.discount_kind,discountValue:row.discount_value,expiresAt:row.expires_at,usageLimit:row.usage_limit,perPersonLimit:row.per_person_limit,eventIds:row.event_ids,active:row.active,used:row.used,held:row.held};
}
const classSelect='SELECT id,name,price_minor::text,capacity,held,issued,active FROM ticket_classes';
export async function merchantEvent(c:PoolClient,business:string,branch:string,event:string,approved:boolean,write=false){
 const row=(await c.query<{max_guests:number}>(`SELECT e.max_guests FROM business_event_config e
 JOIN business_catalogue i ON i.id=e.catalogue_id AND i.business_id=e.business_id AND i.branch_id=e.branch_id
 JOIN business_branches b ON b.id=e.branch_id AND b.business_id=e.business_id
 WHERE e.catalogue_id=$1 AND e.business_id=$2 AND e.branch_id=$3 AND i.kind='event' AND i.active AND b.active
 AND ($4::boolean OR NOT i.published) ${write?'FOR UPDATE OF e,i':'FOR SHARE OF e,i'}`,[event,business,branch,approved])).rows[0];
 if(!row)throw new NotFoundException('Event unavailable');
 return row;
}
export async function merchantBranch(c:PoolClient,business:string,branch:string){
 if(!(await c.query('SELECT 1 FROM business_branches WHERE id=$1 AND business_id=$2 AND active FOR SHARE',[branch,business])).rowCount)throw new NotFoundException('Branch unavailable');
}
export async function listClasses(c:Pool|PoolClient,event:string){
 const rows=(await c.query<ClassRow>(classSelect+' WHERE catalogue_id=$1 ORDER BY created_at,id',[event])).rows;
 return {items:rows.map(classView)};
}
export async function configureClass(c:PoolClient,event:string,eventMax:number,input:TicketClassInput,classId?:string){
 const name=input.name.trim();
 if(!name||name.length>80||!Number.isSafeInteger(input.capacity)||input.capacity<1||input.capacity>1000000||
  (classId&&typeof input.active!=='boolean'))throw new BadRequestException('Invalid ticket category');
 const price=minor(input.priceMinor).toString();
 const existing=(await c.query<ClassRow>(classSelect+' WHERE catalogue_id=$1 ORDER BY id FOR UPDATE',[event])).rows;
 const previous=classId?existing.find(row=>row.id===classId.toLowerCase()):undefined;
 if(classId&&!previous)throw new NotFoundException('Ticket category unavailable');
 if(!classId&&existing.length>=50)throw new ConflictException('Ticket category limit reached');
 if(existing.some(row=>row.id!==previous?.id&&row.name.toLowerCase()===name.toLowerCase()))throw new ConflictException('Ticket category name already exists');
 const stock=(await c.query<{capacity:number;held:number;issued:number}>('SELECT capacity,held,issued FROM ticket_inventory WHERE catalogue_id=$1 FOR UPDATE',[event])).rows[0];
 if(!existing.length&&stock&&(stock.held||stock.issued))throw new ConflictException('Resolve existing ticket commitments before switching to ticket categories');
 const total=existing.filter(row=>row.id!==previous?.id).reduce((n,row)=>n+row.capacity,0)+input.capacity;
 if(total>eventMax)throw new ConflictException('Ticket categories exceed event capacity');
 if(previous&&input.capacity<previous.held+previous.issued)throw new ConflictException('Capacity below reserved category inventory');
 const row=(previous?await c.query<ClassRow>(`UPDATE ticket_classes SET name=$3,price_minor=$4,capacity=$5,active=$6
 WHERE id=$1 AND catalogue_id=$2 RETURNING id,name,price_minor::text,capacity,held,issued,active`,[classId,event,name,price,input.capacity,input.active]):
 await c.query<ClassRow>(`INSERT INTO ticket_classes(catalogue_id,name,price_minor,capacity) VALUES($1,$2,$3,$4)
 RETURNING id,name,price_minor::text,capacity,held,issued,active`,[event,name,price,input.capacity])).rows[0];
 const updated=await c.query(`INSERT INTO ticket_inventory(catalogue_id,capacity) VALUES($1,$2)
 ON CONFLICT(catalogue_id) DO UPDATE SET capacity=excluded.capacity WHERE ticket_inventory.held+ticket_inventory.issued<=excluded.capacity RETURNING catalogue_id`,[event,total]);
 if(updated.rowCount!==1)throw new ConflictException('Capacity below reserved inventory');
 return classView(row);
}
const promoProjection=`SELECT p.id,p.code,p.discount_kind,p.discount_value::text,p.expires_at,p.usage_limit,p.per_person_limit,p.active,
 ARRAY(SELECT s.catalogue_id FROM ticket_promo_events s WHERE s.promo_id=p.id ORDER BY s.catalogue_id) AS event_ids,
 (SELECT count(*)::int FROM paid_holds h WHERE h.ticket_promo_id=p.id AND h.ticket_promo_consumed_at IS NOT NULL) AS used,
 (SELECT count(*)::int FROM paid_holds h WHERE h.ticket_promo_id=p.id AND h.status='held' AND h.expires_at>clock_timestamp()) AS held
 FROM ticket_promo_codes p`;
export async function listPromos(c:PoolClient,business:string,branch:string){
 return {items:(await c.query<PromoRow>(promoProjection+' WHERE p.business_id=$1 AND p.branch_id=$2 ORDER BY p.created_at DESC,p.id',[business,branch])).rows.map(promoView)};
}
export async function createPromo(c:PoolClient,business:string,branch:string,input:TicketPromoInput){
 const code=normalPromo(input.code);
 const value=minor(input.discountValue);
 if(!code||!['percent','fixed'].includes(input.discountKind)||(input.discountKind==='percent'&&value>=100n)||
 !Number.isFinite(Date.parse(input.expiresAt))||Date.parse(input.expiresAt)<=Date.now()||
 !Number.isSafeInteger(input.usageLimit)||input.usageLimit<1||input.usageLimit>1000000||
 !Number.isSafeInteger(input.perPersonLimit)||input.perPersonLimit<1||input.perPersonLimit>input.usageLimit||
 !Array.isArray(input.eventIds)||input.eventIds.length>100)
 throw new BadRequestException('Invalid promo code settings');
 const ids=input.eventIds.map(id=>id.toLowerCase());
 if(new Set(ids).size!==ids.length)throw new BadRequestException('Duplicate event');
 if(ids.length&&(await c.query(`SELECT id FROM business_catalogue WHERE id=ANY($1::uuid[]) AND business_id=$2 AND branch_id=$3 AND kind='event' AND active FOR SHARE`,[ids,business,branch])).rowCount!==ids.length)throw new ConflictException('Selected events unavailable');
 if((await c.query('SELECT 1 FROM ticket_promo_codes WHERE business_id=$1 AND branch_id=$2 AND code=$3',[business,branch,code])).rowCount)throw new ConflictException('Promo code already exists');
 const count=(await c.query<{n:number}>('SELECT count(*)::int AS n FROM ticket_promo_codes WHERE business_id=$1 AND branch_id=$2',[business,branch])).rows[0].n;
 if(count>=500)throw new ConflictException('Promo code limit reached');
 const id=(await c.query<{id:string}>(`INSERT INTO ticket_promo_codes(business_id,branch_id,code,discount_kind,discount_value,expires_at,usage_limit,per_person_limit)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,[business,branch,code,input.discountKind,input.discountValue,input.expiresAt,input.usageLimit,input.perPersonLimit])).rows[0].id;
 for(const event of ids)await c.query('INSERT INTO ticket_promo_events(promo_id,business_id,branch_id,catalogue_id) VALUES($1,$2,$3,$4)',[id,business,branch,event]);
 return promoView((await c.query<PromoRow>(promoProjection+' WHERE p.id=$1',[id])).rows[0]);
}
export async function togglePromo(c:PoolClient,business:string,branch:string,id:string,active:boolean){
 if(typeof active!=='boolean')throw new BadRequestException('Invalid promo status');
 if(!(await c.query('UPDATE ticket_promo_codes SET active=$4 WHERE id=$1 AND business_id=$2 AND branch_id=$3 AND (NOT $4::boolean OR expires_at>clock_timestamp()) RETURNING id',[id,business,branch,active])).rowCount)
 throw new ConflictException('Promo code unavailable or expired');
 return promoView((await c.query<PromoRow>(promoProjection+' WHERE p.id=$1',[id])).rows[0]);
}

/** Quote and hold pricing share this authoritative calculation. Call only under the merchant finance lock. */
export async function ticketPrice(c:PoolClient,source:Source,subject:string,baseUnit:string,input:TicketSelection&{quantity:number}):Promise<TicketPrice>{
 const classes=(await c.query<ClassRow>(classSelect+' WHERE catalogue_id=$1 ORDER BY id FOR SHARE',[source.catalogue_id])).rows;
 const selected=input.ticketClassId?classes.find(row=>row.id===input.ticketClassId!.toLowerCase()):undefined;
 if((classes.length||input.ticketClassId)&&(!selected||!selected.active))throw new ConflictException('Choose an available ticket category');
 if(selected&&selected.held+selected.issued+input.quantity>selected.capacity)throw new ConflictException('Ticket category sold out');
 const stock=(await c.query<{capacity:number;held:number;issued:number}>('SELECT capacity,held,issued FROM ticket_inventory WHERE catalogue_id=$1 FOR SHARE',[source.catalogue_id])).rows[0];
 if(!stock||stock.held+stock.issued+input.quantity>stock.capacity)throw new ConflictException('Tickets exhausted');
 const unit=minor(selected?.price_minor??baseUnit);
 const subtotal=minor((unit*BigInt(input.quantity)).toString());
 let discount=0n,promoId:string|null=null;
 const code=normalPromo(input.promoCode);
 if(code){
  const promo=(await c.query<{id:string;discount_kind:'percent'|'fixed';discount_value:string;usage_limit:number;per_person_limit:number}>(`SELECT p.id,p.discount_kind,p.discount_value::text,p.usage_limit,p.per_person_limit
   FROM ticket_promo_codes p WHERE p.business_id=$1 AND p.branch_id=$2 AND p.code=$3 AND p.active AND p.expires_at>clock_timestamp()
   AND (NOT EXISTS(SELECT 1 FROM ticket_promo_events pe WHERE pe.promo_id=p.id) OR EXISTS(SELECT 1 FROM ticket_promo_events pe WHERE pe.promo_id=p.id AND pe.catalogue_id=$4))
   FOR SHARE`,[source.business_id,source.branch_id,code,source.catalogue_id])).rows[0];
  if(!promo)throw new ConflictException('Promo code unavailable for this event');
  const counts=(await c.query<{total:number;personal:number}>(`SELECT count(*)::int AS total,count(*) FILTER(WHERE customer_subject=$2)::int AS personal
   FROM paid_holds WHERE ticket_promo_id=$1 AND (ticket_promo_consumed_at IS NOT NULL OR (status='held' AND expires_at>clock_timestamp()))`,[promo.id,subject])).rows[0];
  if(counts.total>=promo.usage_limit||counts.personal>=promo.per_person_limit)throw new ConflictException('Promo code usage limit reached');
  discount=ticketDiscount(subtotal,promo.discount_kind,promo.discount_value);promoId=promo.id;
 }
 return {ticketClassId:selected?.id??null,ticketClassName:selected?.name??null,promoId,promoCode:code,unitMinor:unit.toString(),subtotalMinor:subtotal.toString(),discountMinor:discount.toString(),amountMinor:(subtotal-discount).toString()};
}
export function ticketQuoteView(price:TicketPrice){
 return {amountMinor:price.amountMinor,subtotalMinor:price.subtotalMinor,discountMinor:price.discountMinor,currency:'NGN' as const,ticketClassName:price.ticketClassName??undefined,promoCode:price.promoCode??undefined};
}
export async function customerTicketEvent(c:PoolClient,id:string){
 const event=(await c.query<Source&{price_minor:string}>(`SELECT i.id AS catalogue_id,i.business_id,i.branch_id,i.price_minor::text
 FROM business_catalogue i JOIN customer_catalogue v ON v.id=i.id JOIN business_event_config e ON e.catalogue_id=i.id
 JOIN business_branches b ON b.id=i.branch_id AND b.business_id=i.business_id JOIN active_businesses m ON m.id=i.business_id
 WHERE i.id=$1 AND i.kind='event' AND i.currency='NGN' AND i.active AND i.published AND b.active AND m.status='approved'
 AND e.starts_at>clock_timestamp()+COALESCE((SELECT hold_minutes FROM finance_policies WHERE business_id=i.business_id AND approved_by<>'system:simulated-checkout' ORDER BY version DESC LIMIT 1),10)*interval '1 minute'
 FOR SHARE OF i,e,b,m`,[id])).rows[0];
 if(!event)throw new NotFoundException('Event unavailable');
 await requireBusinessSalesOpen(c,event.business_id);return event;
}
export async function publicClasses(c:PoolClient,event:string){
 await customerTicketEvent(c,event);
 const {items}=await listClasses(c,event);
 return {legacy:items.length===0,items:items.filter(row=>row.active)};
}

/** All counters change in the same locked transaction as hold/ticket status. */
export async function changeClassStock(c:PoolClient,classId:string|null|undefined,event:string,quantity:number,action:'hold'|'release'|'capture'|'revoke'){
 if(!classId)return;
 const sql=action==='hold'?'held=held+$3':action==='release'?'held=held-$3':action==='capture'?'held=held-$3,issued=issued+$3':'issued=issued-$3';
 const predicate=action==='hold'?'active AND held+issued+$3<=capacity':action==='revoke'?'issued>=$3':'held>=$3';
 if(quantity===0)return;
 if((await c.query(`UPDATE ticket_classes SET ${sql} WHERE id=$1 AND catalogue_id=$2 AND ${predicate} RETURNING id`,[classId,event,quantity])).rowCount!==1)
 throw new ConflictException('Ticket category inventory changed');
}
export function holdTicketFields(row:{ticket_class_id?:string|null;ticket_class_name?:string|null;ticket_promo_code?:string|null;ticket_subtotal_minor?:string|null;ticket_discount_minor?:string|null}){
 return row.ticket_class_id||row.ticket_promo_code?{
  ticketClassId:row.ticket_class_id??undefined,ticketClassName:row.ticket_class_name??undefined,promoCode:row.ticket_promo_code??undefined,
  subtotalMinor:row.ticket_subtotal_minor??undefined,discountMinor:row.ticket_discount_minor??undefined,
 }:{};
}
