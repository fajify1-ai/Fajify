import type {Schema} from '@faji/web-ui/types';
import type {TicketStoreData,TicketStoreEvent} from '@faji/web-ui/ticket-storefront';
import {makeStore,mediaUrl,toStoreEvent,type SlugLookup,type TicketClasses} from './data';
import {validSlug,uuidPattern} from './paths';

export type PublicRead = <T>(path:string)=>Promise<T>;
type RelatedEvent=SlugLookup['relatedEvents'][number];
export type LoadedStore={
 store:TicketStoreData;
 eventImages:Record<string,string[]>;
 venueImages:string[];
 eventId:string;
 slug:string;
 branchId:string;
 businessId:string;
 related:RelatedEvent[];
};

/** Only publish the selected event after all its transaction-critical data is available. */
export async function loadPublicEvent(read:PublicRead,id:string,slug:string){
 if(!uuidPattern.test(id)||!validSlug(slug))throw Error('Event unavailable.');
 const [detail,availability,classes]=await Promise.all([
  read<Schema<'OfferingDetail'>>('discovery/offerings/'+id),
  read<{data:Schema<'WebEventAvailability'>}>('discovery/events/'+id+'/availability'),
  read<TicketClasses>('discovery/events/'+id+'/ticket-classes'),
 ]);
 if(detail.id!==id||!availability?.data||!uuidPattern.test(detail.branchId)||!uuidPattern.test(detail.businessId))throw Error('Event unavailable.');
 const event=toStoreEvent(detail,availability.data,classes,slug);
 return {detail,event,images:makeStore(detail,null,[event]).images??[]};
}

export async function loadPrimaryStore(read:PublicRead,slug:string):Promise<LoadedStore>{
 if(!validSlug(slug))throw Error('Event unavailable.');
 const result=await read<SlugLookup>('discovery/events/by-slug/'+slug);
 if(!result||!validSlug(result.slug)||!uuidPattern.test(result.eventId))throw Error('Event unavailable.');
 const primary=await loadPublicEvent(read,result.eventId,result.slug);
 const seen=new Set([result.eventId]),related:RelatedEvent[]=[];
 if(Array.isArray(result.relatedEvents))for(const row of result.relatedEvents.slice(0,12)){
  if(!row||typeof row.eventId!=='string'||!uuidPattern.test(row.eventId)||!validSlug(row.slug)||seen.has(row.eventId))continue;
  seen.add(row.eventId);related.push({eventId:row.eventId,slug:row.slug});
 }
 return {store:makeStore(primary.detail,null,[primary.event]),eventImages:{[primary.event.id]:primary.images},
  venueImages:[],eventId:primary.event.id,slug:result.slug,branchId:primary.detail.branchId,businessId:primary.detail.businessId,related};
}

/** Optional venue data never changes the selected event's identity or sale state. */
export function withStoreVenue(loaded:LoadedStore,venue:Schema<'VenueDetail'>):LoadedStore{
 if(!venue||venue.id!==loaded.branchId||venue.businessId!==loaded.businessId)return loaded;
 const rating=Number(venue.rating),count=venue.reviewCount;
 return {...loaded,store:{...loaded.store,subtitle:venue.summary||loaded.store.subtitle,
  review:count&&count>0&&Number.isFinite(rating)&&rating>=1&&rating<=5?{rating,count}:undefined},
  venueImages:Array.from(new Set((venue.media??[]).map(row=>mediaUrl(row.url)).filter((v):v is string=>typeof v==='string')))};
}

type StoreEventRecord={event:TicketStoreEvent;images:string[]};
export async function loadRelatedStoreEvents(read:PublicRead,loaded:LoadedStore):Promise<StoreEventRecord[]>{
 // Keep concurrency bounded for crowded stores and preserve input order. Optional
 // failures must not hide the selected, already visible listing.
 const records:StoreEventRecord[]=[];
 for(let i=0;i<loaded.related.length;i+=3){
  const batch=await Promise.all(loaded.related.slice(i,i+3).map(async row=>{
   try{
    const secondary=await loadPublicEvent(read,row.eventId,row.slug);
    if(secondary.detail.branchId!==loaded.branchId||secondary.detail.businessId!==loaded.businessId)return null;
    return {event:secondary.event,images:secondary.images};
   }catch{return null;}
  }));
  for(const record of batch)if(record)records.push(record);
 }
 return records;
}

export function withRelatedStoreEvents(loaded:LoadedStore,records:StoreEventRecord[]):LoadedStore{
 const seen=new Set(loaded.store.events.map(event=>event.id));
 const additional=records.filter(record=>{if(seen.has(record.event.id))return false;seen.add(record.event.id);return true;});
 return {...loaded,store:{...loaded.store,events:[...loaded.store.events,...additional.map(record=>record.event)]},
  eventImages:{...loaded.eventImages,...Object.fromEntries(additional.map(record=>[record.event.id,record.images]))}};
}
