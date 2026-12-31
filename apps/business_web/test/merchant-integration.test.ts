import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eventDisplayRows,readEvent,readInventory} from '../connected/merchantEventData';
import {currentPromotion,storeHours,storeReviewStats} from '../connected/merchantStoreData';
import type {Schema} from '@faji/web-ui/types';
const start='2026-12-31T19:00:00Z',end='2026-12-31T21:00:00Z';
test('merchant event inventory separates issued and held and rejects impossible snapshots',()=>{
 const stock={capacity:1000,issued:620,held:9,remaining:371,startsAt:start,endsAt:end};
 assert.deepEqual(readInventory(stock),stock);
 assert.equal(readInventory({...stock,remaining:372}),null);
 assert.equal(readInventory({...stock,issued:-1}),null);
 assert.equal(readInventory({...stock,startsAt:'invalid'}),null);
 assert.deepEqual(eventDisplayRows({e:readEvent('e',null,stock)}),[{id:'display:e',catalogue_id:'e',starts_at:start,ends_at:end,active:true,capacity:1000,reserved:629}]);
 assert.deepEqual(eventDisplayRows({e:readEvent('e',{starts_at:start,ends_at:end},null)}),[{id:'display:e',catalogue_id:'e',starts_at:start,ends_at:end,active:true}]);
});
test('store uses scoped public review summaries, real opening window and current authorized offers',()=>{
 const venue={id:'branch',rating:'4.70',reviewCount:88,timezone:'Africa/Lagos',hours:[{weekday:4,opensMinute:720,closesMinute:1320}]} as Schema<'VenueDetail'>;
 assert.deepEqual(storeReviewStats(venue,'branch'),{rating:4.7,count:88});
 assert.equal(storeReviewStats(venue,'foreign'),null);
 assert.equal(storeReviewStats({...venue,rating:'9.00'},'branch')?.rating,null);
 assert.equal(storeReviewStats({...venue,reviewCount:0},'branch')?.rating,null);
 assert.deepEqual(storeHours(venue,'branch',new Date('2026-12-31T19:00Z'),'en-NG'),{open:true,until:'10:00 pm'});
 assert.deepEqual(storeHours(venue,'branch',new Date('2026-12-31T22:00Z'),'en-NG'),{open:false,until:null});
 const item={id:'offer',business_id:'biz',title:'Lunch offer',description:'Lunch',expires_at:'2027-01-01T12:00Z'};
 assert.equal(currentPromotion([item],'biz',Date.parse(start))?.id,'offer');
 assert.equal(currentPromotion([item],'another',Date.parse(start)),null);
});
