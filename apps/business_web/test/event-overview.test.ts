import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eventOverviewEntries} from '../connected/EventOverview';
test('event dashboard only counts available event-specific capacity, never another event or an expired slot',()=>{
 const now=Date.parse('2026-12-29T12:00:00Z');
 const items=[{id:'early',kind:'event',published:true},{id:'late',kind:'event',published:true},{id:'draft',kind:'event',published:false},{id:'meal',kind:'product'},{id:'archived',kind:'event',active:false}];
 const slot=(id:string,catalogue_id:string,starts_at:string,ends_at:string,capacity:number,reserved:number)=>({id,catalogue_id,starts_at,ends_at,capacity,reserved,active:true});
 const slots=[slot('old','early','2026-12-28T12:00Z','2026-12-28T14:00Z',30,30),slot('near','early','2026-12-29T13:00Z','2026-12-29T15:00Z',20,12),slot('far','late','2026-12-30T13:00Z','2026-12-30T15:00Z',50,33),slot('foreign','meal','2026-12-29T13:00Z','2026-12-29T15:00Z',90,90)];
 const entries=eventOverviewEntries(items,slots,now);
 assert.deepEqual(entries.map(e=>e.item.id),['early','late','draft']);
 assert.equal(entries[0].capacity,20);assert.equal(entries[0].reserved,12);assert.equal(entries[1].reserved,33);
 assert.equal(entries[2].reserved,undefined);assert.equal(entries[2].slot,undefined);
});
test('event dashboard retains zero but does not fabricate missing ticket capacity',()=>{
 const now=Date.parse('2026-12-29T12:00:00Z');
 const items=[{id:'event',kind:'event'}];
 const base={id:'slot',catalogue_id:'event',starts_at:'2026-12-29T13:00Z',ends_at:'2026-12-29T14:00Z',capacity:10};
 assert.equal(eventOverviewEntries(items,[base],now)[0].reserved,undefined);
 assert.equal(eventOverviewEntries(items,[{...base,reserved:0}],now)[0].reserved,0);
});
test('current session is distinct from upcoming while remaining-session capacity stays explicit',()=>{
 const now=Date.parse('2026-12-29T12:00:00Z');
 const [entry]=eventOverviewEntries([{id:'event',kind:'event',published:true}],[
  {id:'current',catalogue_id:'event',starts_at:'2026-12-29T11:00Z',ends_at:'2026-12-29T13:00Z',capacity:20,reserved:12},
  {id:'next',catalogue_id:'event',starts_at:'2026-12-30T11:00Z',ends_at:'2026-12-30T13:00Z',capacity:30,reserved:20},
  {id:'invalid',catalogue_id:'event',starts_at:'2026-12-31T11:00Z',ends_at:'2026-12-30T13:00Z',capacity:99,reserved:99}
 ],now);
 assert.equal(entry.phase,'current');assert.equal(entry.sessions,2);assert.equal(entry.slot?.id,'current');assert.equal(entry.capacity,50);assert.equal(entry.reserved,32);
});

import {eventListPhase,eventListSlot,pastEventCapacity,compactNaira,eventDateLabel} from '../connected/eventPresentation';
test('ticketing filters distinguish drafts, scheduled and truly ended events without fabricating capacity',()=>{
 const now=Date.parse('2026-12-31T12:00Z'),item={id:'a',kind:'event',published:true};
 const ended={id:'s',catalogue_id:'a',starts_at:'2026-12-30T18:00Z',ends_at:'2026-12-30T20:00Z',capacity:100,reserved:30};
 const future={...ended,id:'f',starts_at:'2026-12-31T18:00Z',ends_at:'2026-12-31T20:00Z'};
 assert.equal(eventListPhase(item,[ended],now),'past');
 assert.equal(eventListPhase(item,[ended,future],now),'upcoming');
 assert.equal(eventListPhase(item,[],now),'upcoming');
 assert.equal(eventListPhase(item,[{...ended,ends_at:'invalid'}],now),'upcoming');
 assert.equal(eventListPhase({...item,published:false},[ended],now),'drafts');
 assert.equal(eventListSlot(item,[ended,future],now)?.id,'f');
 assert.deepEqual(pastEventCapacity(item,[ended],now),{capacity:100,reserved:30});
 assert.equal(pastEventCapacity(item,[ended,future],now),null);
 assert.equal(compactNaira(BigInt(1347800000)),'₦13.48M');
 assert.equal(eventDateLabel('2026-12-31T19:00Z','en-NG',now),'Today, 8 PM');
});

import {featuredTicketSales,soldPercent} from '../connected/featuredTicketSales';
import type {EventInventory} from '../connected/merchantEventData';

test('featured sales count paid/issued tickets rather than held or generic reservations',()=>{
 const stock:EventInventory={capacity:1000,issued:620,held:9,remaining:371,startsAt:'2026-12-29T13:00Z',endsAt:'2026-12-29T14:00Z'};
 const tier=(id:string,name:string,capacity:number,issued:number,held:number,active=true)=>({id,name,capacity,issued,held,remaining:capacity-issued-held,active,priceMinor:'1000000'});
 const items=[tier('r','Regular',800,500,9),tier('v','VIP',140,120,0),tier('x','Balcony',60,0,0,false)];
 const sales=featuredTicketSales(stock,{items})!;
 assert.equal(sales.issued,620);assert.equal(sales.capacity,1000);assert.equal(soldPercent(sales),62);
 assert.deepEqual(sales.categories,[{id:'r',name:'Regular',issued:500},{id:'v',name:'VIP',issued:120},{id:'x',name:'Balcony',issued:0}]);
 // An omitted/paused class, duplicate row, inconsistent response, or concurrent sale
 // never fabricates the category names or changes the authoritative sold total.
 for(const malformed of [null,{items:[]},{items:items.slice(0,2)},{items:[items[0],items[0]]},{items:[tier('r','Regular',800,501,8),items[1],items[2]]}]){
  assert.deepEqual(featuredTicketSales(stock,malformed),{capacity:1000,issued:620,categories:[]});
 }
 assert.equal(featuredTicketSales(null,{items}),null);
 assert.equal(soldPercent({capacity:0,issued:0,categories:[]}),0);
 assert.equal(soldPercent({capacity:1000,issued:0,categories:[]}),0);
 assert.equal(soldPercent({capacity:1000,issued:1000,categories:[]}),100);
});
