import assert from 'node:assert/strict';
import test from 'node:test';
import {readEventPublicLink,shareableEventUrl,suggestEventSlug,validEventSlug,TICKET_LINK_ORIGIN} from '../connected/eventPublicLinkModel';
import {previewEvent,visiblePreviewEvents,ticketStoreItems,changePreviewQuantity} from '../connected/merchantTicketStoreData';
import translations from '../connected/businessTicketLinkTranslations';
const id='event-id';
const valid={slug:'lagospoolparty',url:TICKET_LINK_ORIGIN+'lagospoolparty',published:true};
test('merchant links validate canonical HTTPS origin and slug; draft and malformed links never share',()=>{
 assert.equal(suggestEventSlug('Lagos Pool Party 2027'),'lagos-pool-party-2027');
 assert.equal(suggestEventSlug('Àbẹ́òkúta — Show!'),'abeokuta-show');
 assert.equal(validEventSlug('A-B'),false);assert.equal(validEventSlug('a--b'),false);assert.equal(validEventSlug('../ticket'),false);
 assert.equal(validEventSlug('lagospoolparty'),true);
 assert.deepEqual(readEventPublicLink(valid),valid);
 assert.equal(readEventPublicLink({...valid,url:'https://attacker.invalid/lagospoolparty'}),null);
 assert.equal(shareableEventUrl(readEventPublicLink(valid),true),valid.url);
 assert.equal(shareableEventUrl(readEventPublicLink({...valid,published:false}),true),null);
 assert.equal(shareableEventUrl(readEventPublicLink(valid),false),null);
 assert.equal(shareableEventUrl(readEventPublicLink({slug:null,url:null,published:false}),true),null);
});
const now=Date.now(),start=new Date(now+3600000).toISOString(),end=new Date(now+7200000).toISOString();
const item={id,kind:'event',name:'Real event',currency:'NGN',price_minor:'400000',active:true,published:true};
const config={id,start,end,inventory:{capacity:10,issued:1,held:2,remaining:7,startsAt:start,endsAt:end,saleEligible:true,saleRemaining:3}};
const tier={id:'regular',name:'Regular',priceMinor:'800000',capacity:10,issued:1,held:2,remaining:7,active:true};
test('merchant preview uses authoritative event/classes and never substitutes a legacy price for malformed/unavailable explicit classes',()=>{
 const result=previewEvent(item,config,{items:[tier]},valid,undefined,'Lagos',false,now);
 assert.equal(result.event.classes[0].priceMinor,800000);assert.equal(result.event.classes[0].remaining,3);
 assert.equal(result.event.location,'Lagos');assert.equal(result.event.slug,valid.slug);
 assert.equal(previewEvent(item,config,{},valid).event.classes.length,0);
 assert.equal(previewEvent(item,config,{items:[{...tier,active:false}]},valid).event.classes.length,0);
 assert.equal(previewEvent(item,config,{items:[]},valid).event.classes[0].priceMinor,400000);
 const closed=previewEvent(item,{...config,inventory:{...config.inventory,saleEligible:false}},{items:[tier]},valid);
 assert.equal(closed.event.classes[0].unavailable,true);
 const draft=previewEvent({...item,published:false},{...config,inventory:{...config.inventory,saleEligible:false}},{items:[tier]},{...valid,published:false},undefined,'Lagos',true);
 assert.equal(draft.event.classes[0].remaining,7);assert.equal(draft.event.classes[0].unavailable,false);
 assert.deepEqual(ticketStoreItems([item,{...item,id:'draft',published:false},{...item,id:'paused',service_paused:true}],false).map(i=>i.id),[id]);
 assert.deepEqual(ticketStoreItems([item,{...item,id:'draft',published:false}],true).map(i=>i.id),[id,'draft']);
 assert.deepEqual(visiblePreviewEvents([{...result,end:new Date(now-1000).toISOString()}],false,now),[]);
 assert.deepEqual(changePreviewQuantity({},result,'regular',4),{});
 assert.deepEqual(changePreviewQuantity({},result,'regular',3),{regular:3});
 assert.deepEqual(changePreviewQuantity({},result,'alien',1),{});
});
test('ticket link locale messages have four nonempty, placeholder-safe translations',()=>{
 const fields=(s:string)=>Array.from(new Set(s.match(/\{[A-Za-z][A-Za-z0-9_]*\}/g)??[])).sort();
 for(const [key,locales] of Object.entries(translations)){assert.equal(locales.length,4,key);for(const locale of locales){assert.ok(locale.trim());assert.deepEqual(fields(locale),fields(key),key);}}
});
