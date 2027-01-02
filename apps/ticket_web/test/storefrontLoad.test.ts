import test from 'node:test';
import assert from 'node:assert/strict';
import type {Schema} from '@faji/web-ui/types';
import {loadPrimaryStore,loadRelatedStoreEvents,withRelatedStoreEvents,withStoreVenue,type PublicRead} from '../lib/storefrontLoad';

const ev='11111111-1111-4111-8111-111111111111',second='22222222-2222-4222-8222-222222222222',
 branch='33333333-3333-4333-8333-333333333333',biz='44444444-4444-4444-8444-444444444444',
 foreign='55555555-5555-4555-8555-555555555555';
const primaryImage='https://example.invalid/event.jpg',secondImage='https://example.invalid/second.jpg',venueImage='https://example.invalid/venue.jpg';
const offering=(id:string,branchId=branch,businessId=biz)=>({
 id,branchId,businessId,name:id===ev?'Primary event':'Another event',businessName:'The business',branchName:'The branch',
 category:'event',priceMinor:'150000',currency:'NGN',event:{startsAt:'2099-01-01T10:00:00Z',endsAt:'2099-01-01T12:00:00Z'},
 media:[{id,url:id===ev?primaryImage:secondImage,alt:'',position:0}]
});
const fixture:Record<string,unknown>={
 'discovery/events/by-slug/event-slug':{slug:'event-slug',eventId:ev,relatedEvents:[
  {eventId:ev,slug:'duplicate-primary'},{eventId:second,slug:'second-event'},{eventId:second,slug:'duplicate-secondary'},
  {eventId:foreign,slug:'foreign-event'},{eventId:'../unsafe',slug:'bad-event'}
 ]},
 ['discovery/offerings/'+ev]:offering(ev),['discovery/offerings/'+second]:offering(second),['discovery/offerings/'+foreign]:offering(foreign,foreign),
};
for(const id of [ev,second,foreign]){
 fixture['discovery/events/'+id+'/availability']={data:{remaining:10}};
 fixture['discovery/events/'+id+'/ticket-classes']={legacy:true,items:[]};
}
function deferred<T>(){let resolve!:(value:T)=>void;const promise=new Promise<T>(done=>resolve=done);return {promise,resolve};}
const venue={id:branch,businessId:biz,summary:'Venue information',rating:'4.8',reviewCount:12,media:[{id:branch,url:venueImage,alt:'',position:0}]} as Schema<'VenueDetail'>;

test('critical store is available without venue and related reads; its three critical reads start concurrently',async()=>{
 const pending=deferred<void>(),calls:string[]=[];
 const read:PublicRead=async <T,>(path:string)=>{
  calls.push(path);
  if(!path.includes('/by-slug/'))await pending.promise;
  return fixture[path] as T;
 };
 const resultPromise=loadPrimaryStore(read,'event-slug');
 // The slug is the only prerequisite; all three critical loads can now run.
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(calls,[
  'discovery/events/by-slug/event-slug','discovery/offerings/'+ev,
  'discovery/events/'+ev+'/availability','discovery/events/'+ev+'/ticket-classes'
 ]);
 pending.resolve();
 const result=await resultPromise;
 assert.equal(result.store.name,'The business');
 assert.equal(result.store.events[0].classes[0].remaining,10);
 assert.equal(result.eventImages[ev][0],primaryImage);
 assert.deepEqual(result.related.map(r=>r.eventId),[second,foreign]);
 assert.equal(calls.length,4);
});

test('late optional enrichment keeps the selected event and excludes foreign listings/venues',async()=>{
 const read:PublicRead=async <T,>(path:string)=>fixture[path] as T;
 const primary=await loadPrimaryStore(read,'event-slug');
 const records=await loadRelatedStoreEvents(read,primary);
 assert.equal(records.length,1);
 assert.equal(records[0].event.id,second);
 const enriched=withRelatedStoreEvents(withStoreVenue(primary,venue),records);
 assert.equal(enriched.eventId,ev);
 assert.equal(enriched.store.review?.count,12);
 assert.deepEqual(enriched.eventImages[ev],[primaryImage]);
 assert.deepEqual(enriched.eventImages[second],[secondImage]);
 assert.deepEqual(enriched.venueImages,[venueImage]);
 assert.equal(enriched.store.events.length,2);
 assert.equal(withStoreVenue(primary,{...venue,businessId:foreign}),primary);
 assert.deepEqual(withRelatedStoreEvents(enriched,records).store.events,enriched.store.events);
});

test('invalid stock and expired/deleted primary event fail closed rather than display a cached sale',async()=>{
 const read:PublicRead=async <T,>(path:string)=>(path.endsWith('/availability')?{data:{remaining:-1}}:fixture[path]) as T;
 await assert.rejects(loadPrimaryStore(read,'event-slug'),/Event unavailable/);
 const deleted:PublicRead=async <T,>(path:string)=>{
  if(path==='discovery/offerings/'+ev)throw Error('Deleted');
  return fixture[path] as T;
 };
 await assert.rejects(loadPrimaryStore(deleted,'event-slug'),/Deleted/);
});

test('published links remain informational before the event when sales close and after the event ends',async()=>{
 for(const ended of [false,true]){
  const calls:string[]=[];
  const read:PublicRead=async <T,>(path:string)=>{
   calls.push(path);
   if(path.endsWith('/ticket-classes')||ended&&path.endsWith('/availability'))throw Object.assign(Error('Not found'),{status:404});
   if(path==='discovery/offerings/'+ev){
    const fresh=offering(ev);
    if(ended)fresh.event={startsAt:'2001-01-01T10:00:00Z',endsAt:'2001-01-01T12:00:00Z'};
    return fresh as T;
   }
   return fixture[path] as T;
  };
  const result=await loadPrimaryStore(read,'event-slug');
  assert.equal(result.store.events[0].name,'Primary event');
  assert.deepEqual(result.store.events[0].classes,[]);
  assert.equal(result.store.events[0].aggregateRemaining,undefined);
  assert.equal(calls.filter(path=>path==='discovery/events/by-slug/event-slug').length,2);
  assert.equal(calls.filter(path=>path==='discovery/offerings/'+ev).length,2);
 }
});

test('read-only sale denial does not reveal data if the event was unpublished during the request',async()=>{
 for(const missing of ['slug','offering','differentScope','differentEvent'] as const){
  let slugReads=0,offeringReads=0;
  const read:PublicRead=async <T,>(path:string)=>{
   if(path.endsWith('/ticket-classes'))throw Object.assign(Error('Sale denied'),{status:404});
   if(path==='discovery/events/by-slug/event-slug'&&++slugReads===2){
    if(missing==='slug')throw Object.assign(Error('Unpublished'),{status:404});
    if(missing==='differentEvent')return {slug:'event-slug',eventId:foreign,relatedEvents:[]} as T;
   }
   if(path==='discovery/offerings/'+ev&&++offeringReads===2){
    if(missing==='offering')throw Object.assign(Error('Unpublished'),{status:404});
    if(missing==='differentScope')return offering(ev,foreign) as T;
   }
   return fixture[path] as T;
  };
  await assert.rejects(loadPrimaryStore(read,'event-slug'),/Unpublished|Event unavailable/);
 }
});

test('unrelated sale service failures and malformed successful payloads are never treated as closed sales',async()=>{
 for(const invalid of [Object.assign(Error('Upstream failed'),{status:503}),{data:{remaining:-1}},null]){
  const read:PublicRead=async <T,>(path:string)=>{
   if(path.endsWith('/ticket-classes'))throw Object.assign(Error('Sale denied'),{status:404});
   if(path.endsWith('/availability')){
    if(invalid instanceof Error)throw invalid;
    return invalid as T;
   }
   return fixture[path] as T;
  };
  await assert.rejects(loadPrimaryStore(read,'event-slug'),/Event unavailable|Upstream failed/);
 }
});
