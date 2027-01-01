import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import Overview from '../connected/Overview';

Object.assign(globalThis,{React});

test('business dashboard shows real operational values without invented trends or ratings',()=>{
 const resource=<T,>(data:T|null)=>({data,loading:false,error:'',reload(){}});
 const html=renderToStaticMarkup(React.createElement(Overview,{
  overview:resource({branches:1,catalogue_items:3,reservations:4,orders:5,fulfilled_order_total_minor:'14500000'}),
  finance:resource({payableMinor:'320000',recoveryDebtMinor:'0'}),
  businessStatus:'approved',businessStatusLoading:false,
  slots:resource([{id:'slot-1',active:true,starts_at:new Date().toISOString(),capacity:12,reserved:8,ends_at:new Date(Date.now()+3600000).toISOString()}]),
  reservations:resource([{id:'reservation-1',status:'confirmed',guests:4,created_at:'2026-11-22T09:00:00.000Z'}]),
  orders:resource([{id:'order-1',status:'preparing',total_minor:'25000',currency:'NGN'}]),
  onTab(){},
 }));
 assert.match(html,/Today’s revenue/);
 assert.doesNotMatch(html,/₦145,000/);
 assert.match(html,/₦3,200/);
 assert.match(html,/Today’s capacity/);
 assert.match(html,/8 \/ 12/);
 assert.match(html,/67% booked/);
 assert.match(html,/1 confirmed reservation/);
 assert.match(html,/1 active order/);
 assert.match(html,/Upcoming/);
 assert.doesNotMatch(html,/Orders in progress|Work through these/);
 assert.match(html,/Customer rating<\/p><strong>—<\/strong>/);
 assert.match(html,/Requires at least five recent reviews/);
 assert.match(html,/Daily collections unavailable/);
 assert.doesNotMatch(html,/last week|Revenue trends|₦140,000/);
});

test('business dashboard empty states do not present unavailable data as zeroed metrics',()=>{
 const resource=<T,>(data:T|null)=>({data,loading:false,error:'',reload(){}});
 const html=renderToStaticMarkup(React.createElement(Overview,{
  overview:resource({branches:1,catalogue_items:0,reservations:0,orders:0,fulfilled_order_total_minor:'0'}),
  finance:resource({payableMinor:'0',recoveryDebtMinor:'0'}),
  businessStatus:'approved',businessStatusLoading:false,
  slots:resource([]),
  reservations:resource([]),
  orders:resource([]),
  onTab(){},
 }));
 assert.match(html,/No seatings scheduled today/);
 assert.match(html,/You’re all caught up/);
 assert.match(html,/No upcoming bookings for this branch/);
 assert.doesNotMatch(html,/Orders in progress/);
});

test('recent reservations are sorted newest-first and capacity stays non-negative',()=>{
 const resource=<T,>(data:T|null)=>({data,loading:false,error:'',reload(){}});
 const html=renderToStaticMarkup(React.createElement(Overview,{
  overview:resource({branches:1,catalogue_items:0,reservations:2,orders:2,fulfilled_order_total_minor:'0'}),
  finance:resource({payableMinor:'0',recoveryDebtMinor:'0'}),
  businessStatus:'approved',businessStatusLoading:false,
  slots:resource([{id:'slot-1',active:true,starts_at:new Date().toISOString(),capacity:4,reserved:6,ends_at:new Date(Date.now()+3600000).toISOString()}]),
  reservations:resource([
   {id:'older-reservation',status:'confirmed',created_at:'2026-11-20T09:00:00.000Z'},
   {id:'newer-reservation',status:'confirmed',created_at:'2026-11-27T09:00:00.000Z'},
  ]),
  orders:resource([
   {id:'older-order',status:'preparing',created_at:'2026-11-20T09:00:00.000Z'},
   {id:'newer-order',status:'preparing',created_at:'2026-11-27T09:00:00.000Z'},
  ]),
  onTab(){},
 }));
 assert.ok(html.indexOf('Received 27 Nov')<html.indexOf('Received 20 Nov'));
 assert.match(html,/2 active orders/);
 assert.match(html,/0 places available/);
});

test('unapproved owners see real balances and rating cards, without a withdrawal action',()=>{
 const resource=<T,>(data:T|null,error='')=>({data,loading:false,error,reload(){}});
 const html=renderToStaticMarkup(React.createElement(Overview,{
  overview:resource({branches:1,catalogue_items:0,reservations:0,orders:0,fulfilled_order_total_minor:'0'}),
  finance:resource({payableMinor:'0',recoveryDebtMinor:'0',payments:[],batches:[]}),
  businessStatus:'pending',businessStatusLoading:false,
  slots:resource([]),reservations:resource([]),orders:resource([]),onTab(){},
 }));
 assert.match(html,/Available balance/);assert.match(html,/₦0/);assert.match(html,/View finances/);assert.doesNotMatch(html,/Withdraw/);
 assert.doesNotMatch(html,/Financial balances become available after your business is approved/);
 assert.doesNotMatch(html,/Your account does not have permission|Try again/);
});

test('dashboard uses Lagos collections and orders bookings by arrival, excluding future capacity',()=>{
 const resource=<T,>(data:T)=>({data,loading:false,error:'',reload(){}});
 const now=Date.now();
 const date=new Date(now+3600000).toISOString().slice(0,10);
 const slots=[26,25].map(hours=>({id:String(hours),active:true,capacity:12,reserved:2,starts_at:new Date(now+hours*3600000).toISOString(),ends_at:new Date(now+(hours+1)*3600000).toISOString()}));
 const html=renderToStaticMarkup(React.createElement(Overview,{
  owner:true,overview:resource({branches:1,catalogue_items:0,reservations:2,orders:0,fulfilled_order_total_minor:'0',collections_available:true,daily_collections:[{date,amount_minor:'1234500'}]}),
  finance:resource({payableMinor:'0',recoveryDebtMinor:'0'}),
  businessStatus:'approved',businessStatusLoading:false,slots:resource(slots),
  reservations:resource(slots.map(slot=>({id:slot.id,availability_id:slot.id,guest_name:'Guest '+slot.id,status:'confirmed'}))),
  orders:resource([]),onTab(){},
 }));
 assert.match(html,/₦12,345/);
 assert.match(html,/Withdraw/);
 assert.match(html,/No seatings scheduled today/);
 assert.match(html,/Guest 25[\s\S]*Guest 26/);
});

test('front desk dashboard presents branch operations without exposing unavailable privileged shortcuts',()=>{
 const resource=<T,>(data:T|null)=>({data,loading:false,error:'',reload(){}});
 const html=renderToStaticMarkup(React.createElement(Overview,{
  overview:resource(null),finance:resource(null),businessStatus:'approved',businessStatusLoading:false,
  canManage:false,branchSelected:true,slots:resource([]),reservations:resource([{id:'r',status:'confirmed'}]),orders:resource([{id:'o',status:'ready'}]),onTab(){},
 }));
 assert.match(html,/Scan QR/);assert.match(html,/Selected branch/);
 assert.doesNotMatch(html,/Today’s revenue|View balance|View finances|Withdraw|Add item|Business health|Revenue this week/);
});
test('malformed collection data does not crash the dashboard, and ledger display stays exact',()=>{
 const resource=<T,>(data:T)=>({data,loading:false,error:'',reload(){}});
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const html=renderToStaticMarkup(React.createElement(Overview,{
  overview:resource({branches:1,catalogue_items:1,reservations:0,orders:0,fulfilled_order_total_minor:'0',collections_available:true,daily_collections:[{date,amount_minor:'not-a-number'}],customer_rating:NaN,health_score:103}),
  finance:resource({payableMinor:'900719925474099399',recoveryDebtMinor:'0'}),businessStatus:'approved',businessStatusLoading:false,
  slots:resource([{id:'slot',active:true,starts_at:new Date().toISOString(),capacity:8}]),reservations:resource([]),orders:resource([]),onTab(){},
 }));
 assert.match(html,/Daily collections unavailable/);assert.match(html,/₦9,007,199,254,740,993\.99/);assert.match(html,/Capacity unavailable/);
 assert.doesNotMatch(html,/NaN|103 out of 100/);
});
