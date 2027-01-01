import {BadRequestException,ConflictException,NotFoundException} from '@nestjs/common';
import type {Pool,PoolClient} from 'pg';

const RESERVED = new Set([
 'account','admin','api','apple','assets','auth','availability','business','by-slug','callback','cancel','checkout','confirmation',
 'contact','customer','error','events','favicon','forgot-password','google','health','help','home','index',
 'login','logout','manifest','my-tickets','not-found','notfound','oauth','offline','offerings','pay','payment','payments','privacy',
 'public','receipt','receipts','register','register-business','reset-password','robots','scan','scanner',
 'search','sign-in','sign-up','signin','signup','sitemap','static','status','success','support','terms',
 'ticket','ticket-classes','tickets','venues','verify','welcome',
]);
export function normalizeEventSlug(value:unknown,publicLookup=false):string{
 const invalid=()=>{if(publicLookup)throw new NotFoundException('Event unavailable');throw new BadRequestException('Use 3–64 letters, numbers and single hyphens for the event link');};
 if(typeof value!=='string')return invalid();
 const input=publicLookup?value:value.trim();
 if(input.length<3||input.length>64||!(/^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/.test(input))||input.trim()!==input)return invalid();
 const slug=input.toLowerCase();
 if(RESERVED.has(slug)){
  if(publicLookup)throw new NotFoundException('Event unavailable');
  throw new BadRequestException('This event link name is reserved');
 }
 return slug;
}

type Reader=Pool|PoolClient;
export type EventLinkRef={slug:string;eventId:string};
export type PublicEventLink=EventLinkRef&{relatedEvents:EventLinkRef[]};
export type MerchantEventLink={slug:string|null;url:string|null;published:boolean};
type SlugRow={slug:string;catalogue_id:string};
// The same catalogue projection, active approved business and branch used by discovery.
// No alias can leak a draft; even administrators pausing sales make the link unavailable.
// Inventory timing remains authoritative at the existing ticket classes, quote, and hold APIs.
const visibleEvent=`
 JOIN customer_catalogue i ON i.id=canonical.catalogue_id
 JOIN business_event_config e ON e.catalogue_id=i.id AND e.business_id=i.business_id AND e.branch_id=i.branch_id
 JOIN business_branches b ON b.id=i.branch_id AND b.business_id=i.business_id
 JOIN active_businesses m ON m.id=i.business_id
 JOIN business_onboarding owner_record ON owner_record.id=i.business_id
 WHERE i.kind='event' AND i.currency='NGN' AND i.active AND i.published
 AND b.active AND m.status='approved' AND NOT owner_record.admin_suspended`;

export async function resolvePublicEventLink(c:Reader,raw:string):Promise<PublicEventLink>{
 const slug=normalizeEventSlug(raw,true);
 const resolved=(await c.query<PublicEventLink>(`WITH lookup AS (
 SELECT canonical.slug,canonical.catalogue_id AS "eventId",i.business_id,i.branch_id
 FROM ticket_event_slugs matched JOIN ticket_event_slugs canonical ON canonical.catalogue_id=matched.catalogue_id AND canonical.is_current
 ${visibleEvent} AND matched.slug=$1
 )
 SELECT lookup.slug,lookup."eventId",ARRAY(
  SELECT json_build_object('slug',canonical.slug,'eventId',canonical.catalogue_id)
  FROM ticket_event_slugs canonical ${visibleEvent}
  AND canonical.is_current AND i.business_id=lookup.business_id AND i.branch_id=lookup.branch_id
  AND canonical.catalogue_id<>lookup."eventId"
  ORDER BY (e.ends_at>clock_timestamp()) DESC,e.starts_at,canonical.catalogue_id LIMIT 12
 ) AS "relatedEvents"
 FROM lookup`,[slug])).rows[0];
 if(!resolved)throw new NotFoundException('Event unavailable');
 return resolved;
}

export async function merchantEventLink(c:Reader,event:string):Promise<MerchantEventLink>{
 const row=(await c.query<{slug:string}>('SELECT slug FROM ticket_event_slugs WHERE catalogue_id=$1 AND is_current',[event])).rows[0];
 if(!row)return {slug:null,url:null,published:false};
 const published=!!(await c.query(`SELECT 1 FROM ticket_event_slugs canonical ${visibleEvent} AND canonical.catalogue_id=$1 AND canonical.is_current`,[event])).rowCount;
 return {slug:row.slug,url:'https://ticket.fajify.com/'+row.slug,published};
}

/** Caller owns the event/merchant transaction lock. The slug primary key is the
 * global concurrency boundary, including historical aliases from other merchants. */
export async function saveEventLink(c:PoolClient,event:string,raw:string){
 const slug=normalizeEventSlug(raw);
 const existing=(await c.query<SlugRow>('SELECT slug,catalogue_id FROM ticket_event_slugs WHERE slug=$1',[slug])).rows[0];
 if(existing&&existing.catalogue_id!==event.toLowerCase())throw new ConflictException('This event link is already taken');
 const current=await merchantEventLink(c,event);
 if(current.slug===slug)return {changed:false,link:current};
 if(!existing){
  const n=(await c.query<{n:number}>('SELECT count(*)::int AS n FROM ticket_event_slugs WHERE catalogue_id=$1',[event])).rows[0].n;
  if(n>=20)throw new ConflictException('Event link change limit reached');
  const reserved=await c.query('INSERT INTO ticket_event_slugs(slug,catalogue_id,is_current) VALUES($1,$2,false) ON CONFLICT(slug) DO NOTHING RETURNING slug',[slug,event]);
  if(reserved.rowCount!==1)throw new ConflictException('This event link is already taken');
 }
 await c.query('UPDATE ticket_event_slugs SET is_current=false WHERE catalogue_id=$1 AND is_current',[event]);
 const promoted=await c.query('UPDATE ticket_event_slugs SET is_current=true WHERE slug=$1 AND catalogue_id=$2 RETURNING slug',[slug,event]);
 if(promoted.rowCount!==1)throw new ConflictException('Event link changed; retry');
 return {changed:true,link:await merchantEventLink(c,event)};
}
