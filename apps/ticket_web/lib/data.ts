import type {Schema} from '@faji/web-ui/types';
import type {TicketStoreClass,TicketStoreEvent,TicketStoreData} from '@faji/web-ui/ticket-storefront';
import {uuidPattern,validSlug} from './paths';
export type TicketClass={id:string;name:string;priceMinor:string;capacity:number;held:number;issued:number;remaining:number;active:boolean};
export type TicketClasses={items:TicketClass[];legacy:boolean};
export type TicketQuote={amountMinor:string;subtotalMinor:string;discountMinor:string;currency:'NGN';ticketClassName?:string;promoCode?:string};
export type SlugLookup={slug:string;eventId:string;relatedEvents:{slug:string;eventId:string}[]};
export type Hold=Schema<'M5HoldResponse'>;
export type Ticket=Schema<'M5TicketResponse'>;
export const validMinor=(v:unknown):v is string=>typeof v==='string'&&/^\d{1,16}$/.test(v)&&Number.isSafeInteger(Number(v));
export function validQuote(value:unknown):value is TicketQuote{
 if(!value||typeof value!=='object')return false;const q=value as TicketQuote;
 return q.currency==='NGN'&&validMinor(q.amountMinor)&&validMinor(q.subtotalMinor)&&validMinor(q.discountMinor)&&BigInt(q.amountMinor)>BigInt(0)&&BigInt(q.subtotalMinor)-BigInt(q.discountMinor)===BigInt(q.amountMinor);
}
export function validClasses(value:unknown):value is TicketClasses{
 if(!value||typeof value!=='object')return false;const v=value as TicketClasses;
 return typeof v.legacy==='boolean'&&Array.isArray(v.items)&&(!v.legacy||v.items.length===0)&&v.items.every(row=>row&&typeof row.id==='string'&&uuidPattern.test(row.id)&&typeof row.name==='string'&&validMinor(row.priceMinor)&&Number(row.priceMinor)>0&&typeof row.active==='boolean'&&[row.capacity,row.held,row.issued,row.remaining].every(n=>Number.isSafeInteger(n)&&n>=0)&&row.held+row.issued+row.remaining<=row.capacity);
}
export function mediaUrl(value:unknown):string|undefined{
 if(typeof value!=='string')return;
 // Merchant event uploads are compressed JPEG data URLs (SaveMenuDto permits 56,000 characters).
 // Accept only bounded raster JPEGs with valid base64 and JPEG boundary bytes, never SVG/HTML.
 if(value.startsWith('data:')){
  const prefix='data:image/jpeg;base64,';
  if(value.length>56000||!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(value))return;
  try{const encoded=value.slice(prefix.length);if(encoded.length%4!==0)return;const bytes=atob(encoded);
   if(bytes.length>4&&bytes.charCodeAt(0)===255&&bytes.charCodeAt(1)===216&&bytes.charCodeAt(2)===255&&bytes.charCodeAt(bytes.length-2)===255&&bytes.charCodeAt(bytes.length-1)===217)return value;
  }catch{}return;
 }
 try{if(value.startsWith('/api/platform/discovery/venues/')&&/^\/api\/platform\/discovery\/venues\/[a-f0-9-]{36}\/cover$/i.test(value))return value;
 const url=new URL(value);if(url.protocol==='https:'&&!url.username&&!url.password)return url.href;}catch{}return;
}
/** A published event can remain informative when its sale endpoints are closed.
 * Never infer ticket inventory, pricing or eligibility from an offering alone. */
export function toUnavailableStoreEvent(detail:Schema<'OfferingDetail'>,slug:string):TicketStoreEvent{
 if(!detail||detail.category!=='event'||!detail.event||!uuidPattern.test(detail.id)||!validSlug(slug)||!validMinor(detail.priceMinor)||detail.currency!=='NGN')throw Error('Event unavailable.');
 return {id:detail.id,slug,name:detail.name,startsAt:detail.event.startsAt,endsAt:detail.event.endsAt,location:detail.address||undefined,venueLatitude:detail.event.venueLatitude,venueLongitude:detail.event.venueLongitude,description:detail.description??undefined,imageUrl:offeringImages(detail)[0],classes:[]};
}
export function toStoreEvent(detail:Schema<'OfferingDetail'>,inventory:Schema<'WebEventAvailability'>,classes:TicketClasses,slug:string):TicketStoreEvent{
 const base=toUnavailableStoreEvent(detail,slug);
 if(!validClasses(classes)||!Number.isSafeInteger(inventory.remaining)||inventory.remaining<0)throw Error('Event unavailable.');
 const sold=inventory.remaining===0,closed=Date.parse(base.startsAt??'')<=Date.now()||Date.parse(base.endsAt??'')<=Date.now();
 const out:TicketStoreClass[]=classes.legacy?[{id:'legacy',name:'General admission',priceMinor:Number(detail.priceMinor),currency:detail.currency,remaining:inventory.remaining,unavailable:closed||Number(detail.priceMinor)===0}]:classes.items.filter(row=>row.active).map(row=>({id:row.id,name:row.name,priceMinor:Number(row.priceMinor),currency:'NGN',remaining:Math.min(row.remaining,inventory.remaining),unavailable:closed}));
 return {...base,aggregateRemaining:inventory.remaining,classes:out.map(c=>({...c,remaining:sold?0:c.remaining}))};
}
function offeringImages(detail:Schema<'OfferingDetail'>):string[]{
 return Array.from(new Set((detail.media??[]).map(row=>{
  const url=mediaUrl(row.url);
  // The first-party menu thumbnail identifies uploaded event artwork. Fetch
  // display-quality bytes separately (API falls back to the original thumbnail).
  return url?.startsWith('data:image/jpeg;base64,')&&detail.category==='event'&&row.id===detail.id&&uuidPattern.test(detail.id)
   ?'/api/platform/discovery/events/'+detail.id+'/artwork':url;
 }).filter((v):v is string=>typeof v==='string')));
}
export function makeStore(detail:Schema<'OfferingDetail'>,venue:Schema<'VenueDetail'>|null,events:TicketStoreEvent[]):TicketStoreData{
 const sameVenue=venue?.id===detail.branchId&&venue.businessId===detail.businessId?venue:null;
 const rating=Number(sameVenue?.rating),count=sameVenue?.reviewCount;
 return {name:detail.businessName,verified:true,subtitle:sameVenue?.summary||detail.branchName,images:Array.from(new Set([...offeringImages(detail),...(sameVenue?.media??[]).map(row=>mediaUrl(row.url))].filter((v):v is string=>typeof v==='string'))),review:count&&count>0&&Number.isFinite(rating)&&rating>=1&&rating<=5?{rating,count}:undefined,events};
}
export function parsePromo(raw:string){const code=raw.trim().toUpperCase();return /^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(code)?code:null;}
