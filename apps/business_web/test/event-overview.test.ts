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
