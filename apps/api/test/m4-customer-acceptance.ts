import {AdminGovernanceService} from '../src/admin/admin-governance.service';
import {AdminCommandService} from '../src/admin/admin-command.service';
import {BusinessApprovalService} from '../src/auth/business-approval.service';
import {AdminInsightsService} from '../src/admin/admin-insights.service';
import 'reflect-metadata';
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {ConflictException, ForbiddenException, NotFoundException} from '@nestjs/common';
import {CustomerService} from '../src/customer/customer.service';
import {BusinessService} from '../src/business/business.service';
import {AccessService} from '../src/auth/access.service';
import {assertDisposable} from '../../../packages/database/scripts/disposable-target';
import {applyMigrations} from '../../../packages/database/scripts/migrate';
import type {VerifiedIdentity} from '../src/auth/identity.types';

const admin=new Pool({connectionString:process.env.FAJI_DATABASE_URL,max:3,connectionTimeoutMillis:3000});
const runtime=new Pool({connectionString:process.env.FAJI_RUNTIME_DATABASE_URL,max:8,connectionTimeoutMillis:3000});
const service=new CustomerService(runtime);
const suffix=randomUUID();const owner='m4-owner-'+suffix,a='m4-A-'+suffix,b='m4-B-'+suffix;
const identity=(subject:string):VerifiedIdentity=>({subject,issuer:'https://fixture.invalid',audience:['faji-api'],roles:['customer'],issuedAt:Math.floor(Date.now()/1000)-1,expiresAt:Math.floor(Date.now()/1000)+3600,sessionId:subject+'-session'});
let business:string,branch:string,free:string,paid:string,product:string,foreign:string;
let merchant:BusinessService;
before(async()=>{
 assert.match(process.env.FAJI_DISPOSABLE_DATABASE??'',/^fajify_m[345]_test_[a-z0-9_]+$/);
 assert.ok(process.env.FAJI_RUNTIME_DATABASE_URL);assert.ok(process.env.FAJI_DATABASE_URL);
 await assertDisposable(admin);await assertDisposable(runtime);
 const migrationTarget=new URL(process.env.FAJI_DATABASE_URL!),runtimeTarget=new URL(process.env.FAJI_RUNTIME_DATABASE_URL!);
 assert.equal(migrationTarget.host,runtimeTarget.host);assert.equal(migrationTarget.pathname,runtimeTarget.pathname);
 assert.notEqual(migrationTarget.username,runtimeTarget.username);
 await assert.rejects(runtime.query('CREATE TABLE m4_privilege_escape(id int)'),{code:'42501'});
 await applyMigrations(admin); // Checksums and a second migration pass must be safe.
 for(const subject of [owner,a,b]){
  await admin.query('INSERT INTO user_profiles(identity_subject,suspended) VALUES($1,false)',[subject]);
  await admin.query('INSERT INTO account_access(identity_subject,suspended) VALUES($1,false)',[subject]);
 }
 business=(await admin.query("INSERT INTO business_onboarding(applicant_subject,display_name,status,reviewer_subject,reviewed_at) VALUES($1,'M4 Acceptance','approved','synthetic-reviewer',now()) RETURNING id",[owner])).rows[0].id;
 await admin.query("INSERT INTO resource_memberships(identity_subject,resource_type,resource_id,role,active) VALUES($1,'business',$2,'owner',true)",[owner,business]);
 merchant=new BusinessService(runtime,new AccessService(runtime));
 branch=(await merchant.createBranch(owner,business,{name:'M4 Lagos',address:'Lagos Nigeria'})).id;
 free=(await merchant.createItem(owner,business,branch,{name:'M4 Free Service',kind:'service',priceMinor:0,published:true})).id;
 paid=(await merchant.createItem(owner,business,branch,{name:'M4 Paid Service',kind:'service',priceMinor:5000,published:true})).id;
 product=(await merchant.createItem(owner,business,branch,{name:'M4 Product',kind:'product',priceMinor:2500,published:true})).id;
 const other=(await merchant.createBranch(owner,business,{name:'Other Branch'})).id;
 foreign=(await merchant.createItem(owner,business,other,{name:'Foreign Product',kind:'product',priceMinor:2500,published:true})).id;
});
after(async()=>{await Promise.all([admin.end(),runtime.end()]);});
// Each fixture needs a distinct seating under the overlap protection introduced by the reservation calendar.
let nextSlot=0;
async function slot(item=free,capacity=1){
 const start=Date.now()+86400000+nextSlot++*7200000;
 return (await merchant.createSlot(owner,business,branch,{catalogueId:item,startsAt:new Date(start).toISOString(),endsAt:new Date(start+3600000).toISOString(),capacity})).id as string;
}
const input=(availabilityId:string,key:string)=>({availabilityId,guests:1,guestName:'Synthetic guest',requestKey:key});

test('public discovery excludes unpublished, disabled and unapproved data',async()=>{
 const results=await service.discover({limit:50,offset:0,q:'M4',location:'Lagos'});
 assert.ok(results.items.some(v=>v.id===product));
 assert.ok(results.items.every(v=>!('applicant_subject' in v)&&!('contact_email' in v)));
 await admin.query('UPDATE business_catalogue SET published=false WHERE id=$1',[product]);
 await assert.rejects(()=>service.detail(product),NotFoundException);
 await admin.query('UPDATE business_catalogue SET published=true WHERE id=$1',[product]);
 await admin.query('UPDATE business_branches SET active=false WHERE id=$1',[branch]);
 await assert.rejects(()=>service.detail(product),NotFoundException);
 await admin.query('UPDATE business_branches SET active=true WHERE id=$1',[branch]);
 await admin.query("UPDATE business_onboarding SET status='rejected' WHERE id=$1",[business]);
 await assert.rejects(()=>service.detail(product),NotFoundException);
 await admin.query("UPDATE business_onboarding SET status='approved' WHERE id=$1",[business]);
});
test('concurrent customer reservations share merchant capacity; repeated cancellation releases it once',async()=>{
 const availabilityId=await slot();
 const contenders=await Promise.allSettled([service.reserve(identity(a),input(availabilityId,'capacity-A')),service.reserve(identity(b),input(availabilityId,'capacity-B'))]);
 assert.equal(contenders.filter(r=>r.status==='fulfilled').length,1);
 const winner=contenders.find(r=>r.status==='fulfilled');assert.ok(winner&&winner.status==='fulfilled');
 const customer=contenders[0].status==='fulfilled'?a:b;
 assert.ok((await merchant.reservations(owner,business,branch)).some(v=>v.id===winner.value.id));
 await assert.rejects(()=>service.reservationDetail(customer===a?b:a,winner.value.id),NotFoundException);
 await Promise.all([service.cancelReservation(identity(customer),winner.value.id),service.cancelReservation(identity(customer),winner.value.id)]);
 assert.equal((await admin.query('SELECT reserved FROM business_availability WHERE id=$1',[availabilityId])).rows[0].reserved,0);
 await service.reserve(identity(customer),input(availabilityId,'after-cancel'));
});
test('simultaneous identical retries create one reservation and one outbox event',async()=>{
 const availabilityId=await slot(free,3),request=input(availabilityId,'same-key-retry');
 const [first,second]=await Promise.all([service.reserve(identity(a),request),service.reserve(identity(a),request)]);
 assert.equal(first.id,second.id);
 assert.equal((await admin.query('SELECT reserved FROM business_availability WHERE id=$1',[availabilityId])).rows[0].reserved,1);
 assert.equal((await admin.query("SELECT count(*)::int AS count FROM outbox_events WHERE event_type='business.reservation.confirmed' AND payload::jsonb->>'resourceId'=$1",[first.id])).rows[0].count,1);
 await assert.rejects(()=>service.reserve(identity(a),{...request,guests:2}),ConflictException);
 const otherSlot=await slot();
 await assert.rejects(()=>service.reserve(identity(a),{...request,availabilityId:otherSlot}),ConflictException);
});
test('paid service confirmation, past slot and revoked session fail without consuming capacity',async()=>{
 const paidSlot=await slot(paid);
 await assert.rejects(()=>service.reserve(identity(a),input(paidSlot,'paid-blocked')),ConflictException);
 assert.equal((await admin.query('SELECT reserved FROM business_availability WHERE id=$1',[paidSlot])).rows[0].reserved,0);
 const past=await slot();await admin.query("UPDATE business_availability SET starts_at=now()-interval '2 hours',ends_at=now()-interval '1 hour' WHERE id=$1",[past]);
 await assert.rejects(()=>service.reserve(identity(a),input(past,'past-blocked')),ConflictException);
 const target=await slot();await new AccessService(runtime).revokeSession(b,identity(b).sessionId!);
 await assert.rejects(()=>service.reserve(identity(b),input(target,'revoked-blocked')),ForbiddenException);
});
test('orders snapshot exact server totals, reject foreign products and stale pricing, and enter merchant inbox',async()=>{
 const request={branchId:branch,requestKey:'order-success',items:[{catalogueId:product,quantity:2,expectedPriceMinor:'2500'}]};
 const [first,second]=await Promise.all([service.placeOrder(identity(a),request),service.placeOrder(identity(a),request)]);
 assert.equal(first.id,second.id);assert.equal(first.totalMinor,'5000');assert.equal(first.items[0].unitPriceMinor,'2500');
 assert.ok((await merchant.orders(owner,business,branch)).some(v=>v.id===first.id));
 await assert.rejects(()=>service.orderDetail(b,first.id),NotFoundException);
 await assert.rejects(()=>service.placeOrder(identity(a),{...request,items:[{...request.items[0],quantity:3}]}),ConflictException);
 await assert.rejects(()=>service.placeOrder(identity(a),{...request,requestKey:'foreign-order',items:[{catalogueId:foreign,quantity:1,expectedPriceMinor:'2500'}]}),ConflictException);
 await admin.query('UPDATE business_catalogue SET price_minor=3000 WHERE id=$1',[product]);
 await assert.rejects(()=>service.placeOrder(identity(a),{...request,requestKey:'stale-order'}),ConflictException);
 assert.equal((await service.orderDetail(a,first.id)).totalMinor,'5000');
 await merchant.orderStatus(owner,business,branch,first.id,'accepted');
 await assert.rejects(()=>service.cancelOrder(identity(a),first.id),ConflictException);
 await admin.query('UPDATE business_catalogue SET price_minor=2500 WHERE id=$1',[product]);
 const cancellable=await service.placeOrder(identity(a),{...request,requestKey:'cancel-order'});
 await Promise.all([service.cancelOrder(identity(a),cancellable.id),service.cancelOrder(identity(a),cancellable.id)]);
 assert.equal((await service.orderDetail(a,cancellable.id)).status,'cancelled');
});

test('customer booking reaches the branch calendar, customer history and admin reports',async()=>{
 const insights=new AdminInsightsService(admin);
 const beforeReport=await insights.businessReport(business);
 const availabilityId=await slot(free,4);
 const booking=await service.reserve(identity(a),{...input(availabilityId,'calendar-flow'),guests:3});
 const entry=(await merchant.reservations(owner,business,branch)).find(row=>row.id===booking.id);
 assert.equal(entry?.guest_name,'Synthetic guest');
 assert.equal(entry?.availability_id,availabilityId);
 const capacity=async()=> (await merchant.slots(owner,business,branch)).find(row=>row.id===availabilityId)?.reserved;
 assert.equal(await capacity(),3);
 await assert.rejects(()=>merchant.reservationStatus(owner,business,branch,booking.id,'completed'),ConflictException);
 await assert.rejects(()=>merchant.reservationStatus(owner,business,branch,booking.id,'checked_in'),ConflictException);
 await admin.query("UPDATE business_availability SET starts_at=now()-interval '4 hours',ends_at=now()-interval '3 hours' WHERE id=$1",[availabilityId]);
 await assert.rejects(()=>merchant.reservationStatus(owner,business,branch,booking.id,'checked_in'),ConflictException);
 await admin.query("UPDATE business_availability SET starts_at=now()+interval '20 minutes',ends_at=now()+interval '80 minutes' WHERE id=$1",[availabilityId]);
 for(const state of ['checked_in','completed'] as const){
  await merchant.reservationStatus(owner,business,branch,booking.id,state);
  assert.equal((await service.reservationDetail(a,booking.id)).status,state);
  const activity=await insights.activity('fixture-admin',a,{limit:50,offset:0});
  assert.equal(activity.items.find(row=>row.id===booking.id&&row.kind==='reservation')?.status,state);
 }
 assert.equal((await insights.businessReport(business)).completedReservations,beforeReport.completedReservations+1);
 const extra=await service.reserve(identity(a),input(availabilityId,'calendar-release'));
 assert.equal(await capacity(),4);
 await merchant.reservationStatus(owner,business,branch,extra.id,'cancelled');
 assert.equal((await service.reservationDetail(a,extra.id)).status,'cancelled');
 assert.equal(await capacity(),3);
});

test('merchant delivery requires opt-in and hides the address after verified handoff',async()=>{
 const place=()=>service.placeOrder(identity(a),{branchId:branch,requestKey:'branch-delivery',deliveryAddress:'23 Fixture Street, Lagos',items:[{catalogueId:product,quantity:1,expectedPriceMinor:'2500'}]});
 await assert.rejects(place,ConflictException);
 const enable=(enabled:boolean)=>merchant.services(owner,business,branch,{key:'merchant_delivery',enabled});
 await enable(true);
 const order=await place();
 assert.equal((await service.orderPayment(a,order.id)).delivery,true);
 await enable(false);
 const row=async()=>(await merchant.orders(owner,business,branch)).find(o=>o.id===order.id);
 assert.equal((await row()).delivery_address,'23 Fixture Street, Lagos');
 for(const status of ['accepted','preparing','ready'] as const)await merchant.orderStatus(owner,business,branch,order.id,status);
 const {code}=await service.pickupCode(identity(a),order.id);
 await merchant.orderStatus(owner,business,branch,order.id,'fulfilled',code);
 assert.equal((await row()).delivery_address,null);
});
test('pickup is owner-only, branch-bound, expiring and one-time even under concurrent scans',async()=>{
 const order=await service.placeOrder(identity(a),{branchId:branch,requestKey:'pickup-test',items:[{catalogueId:product,quantity:2,expectedPriceMinor:'2500'}]});
 const issue=()=>service.pickupCode(identity(a),order.id);
 const finish=(code?:string)=>merchant.orderStatus(owner,business,branch,order.id,'fulfilled',code);
 await assert.rejects(issue,NotFoundException);
 for(const status of ['accepted','preparing','ready'] as const)await merchant.orderStatus(owner,business,branch,order.id,status);
 await assert.rejects(()=>service.pickupCode(identity(owner),order.id),NotFoundException);
 await assert.rejects(()=>finish(),ConflictException);
 const first=await issue();
 const replacement=await issue();
 await assert.rejects(()=>finish(first.code),ConflictException);
 const row=(await merchant.orders(owner,business,branch)).find(o=>o.id===order.id);
 assert.equal(row.pickup_required,true);
 assert.equal(row.items[0].unit_price_minor,'2500');
 assert.equal(row.items[0].quantity,2);
 assert.ok(!('pickup_digest' in row));
 assert.ok(!JSON.stringify(row).includes(replacement.code));
 await assert.rejects(()=>merchant.orderStatus(owner,business,randomUUID(),order.id,'fulfilled',replacement.code));
 await admin.query("UPDATE business_orders SET pickup_expires_at=now()-interval '1 minute' WHERE id=$1",[order.id]);
 await assert.rejects(()=>finish(replacement.code),ConflictException);
 const {code}=await issue();
 const results=await Promise.allSettled([finish(code),finish(code)]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 await assert.rejects(issue,NotFoundException);
 assert.equal((await service.orderDetail(a,order.id)).status,'fulfilled');
 const proof=(await admin.query('SELECT pickup_verified_by,pickup_digest FROM business_orders WHERE id=$1',[order.id])).rows[0];
 assert.deepEqual(proof,{pickup_verified_by:owner,pickup_digest:null});
 assert.equal((await admin.query("SELECT count(*)::int AS n FROM outbox_events WHERE event_type='business.order.fulfilled' AND payload::jsonb->>'resourceId'=$1",[order.id])).rows[0].n,1);
});

test('menu drafts, pricing, cart checkout, withdrawal and walk-in orders share branch inventory',async()=>{
 const input={name:'Jollof rice',category:'Mains',kind:'product',priceMinor:700000,description:'Rice',photo:'',published:false,requestKey:randomUUID()};
 const item=await merchant.saveMenu(owner,business,branch,input);
 assert.equal((await merchant.saveMenu(owner,business,branch,input)).id,item.id);
 await assert.rejects(()=>merchant.saveMenu(a,business,branch,input),ForbiddenException);
 await assert.rejects(()=>service.detail(item.id),NotFoundException);
 const publish={...input,id:item.id,published:true};
 await merchant.saveMenu(owner,business,branch,publish);
 assert.equal((await service.detail(item.id)).menuCategory,'Mains');
 const lines=[{catalogueId:item.id,quantity:2},{catalogueId:foreign,quantity:1}];
 await admin.query('INSERT INTO web_carts(subject,items) VALUES($1,$2)',[a,JSON.stringify(lines)]);
 const request={branchId:branch,requestKey:randomUUID(),items:[{...lines[0],expectedPriceMinor:'700000'}]};
 await merchant.saveMenu(owner,business,branch,{...publish,priceMinor:710000});
 await assert.rejects(()=>service.placeOrder(identity(a),request,1),ConflictException);
 assert.equal((await admin.query('SELECT revision FROM web_carts WHERE subject=$1',[a])).rows[0].revision,1);
 request.items[0].expectedPriceMinor='710000';
 const order=await service.placeOrder(identity(a),request,1);
 assert.equal(order.totalMinor,'1420000');
 assert.equal((await service.placeOrder(identity(a),request,1)).id,order.id);
 assert.deepEqual((await admin.query('SELECT items FROM web_carts WHERE subject=$1',[a])).rows[0].items,[lines[1]]);
 const counter={customerSubject:'walk-in:'+randomUUID(),requestKey:randomUUID(),items:[lines[0]]};
 const walk=await merchant.placeOrder(owner,business,branch,counter);
 assert.equal((await merchant.placeOrder(owner,business,branch,counter)).id,walk.id);
 await merchant.saveMenu(owner,business,branch,{...publish,published:false});
 await assert.rejects(()=>service.detail(item.id),NotFoundException);
 await assert.rejects(()=>service.placeOrder(identity(a),{...request,requestKey:randomUUID()}),ConflictException);
 assert.equal((await service.orderDetail(a,order.id)).totalMinor,'1420000');
});

test('branch services gate customer discovery and transactions, preserve drafts and report requests',async()=>{
 const setting=(key:string,enabled:boolean)=>merchant.services(owner,business,branch,{key,enabled});
 await assert.rejects(()=>merchant.services(a,business,branch,{key:'product',enabled:false}),ForbiddenException);
 await assert.rejects(()=>merchant.services(owner,business,randomUUID(),{key:'product',enabled:false}),NotFoundException);
 const draft=await merchant.createItem(owner,business,branch,{kind:'product',name:'Unlisted draft',priceMinor:500,published:false});
 const slotId=await slot(free,4);
 await setting('product',false);
 await setting('product',false);
 await setting('service',false);
 const state=await merchant.services(owner,business,branch);
 assert.deepEqual(state.paused.sort(),['product','service']);
 assert.ok(state.orders>0);
 await assert.rejects(()=>service.detail(product),NotFoundException);
 await assert.rejects(()=>service.reserve(identity(a),input(slotId,'paused-booking')),ConflictException);
 await assert.rejects(()=>service.placeOrder(identity(a),{branchId:branch,requestKey:'paused-order',items:[{catalogueId:product,quantity:1,expectedPriceMinor:'2500'}]}),ConflictException);
 await setting('delivery',true);
 const report=await new AdminInsightsService(admin).businessReport(business);
 assert.match(report.serviceRequests,/delivery/);
 assert.match(report.pausedServices,/product/);
 await setting('delivery',false);
 await setting('product',true);
 await service.detail(product);
 await assert.rejects(()=>service.detail(draft.id),NotFoundException);
 await setting('service',true);
 await service.reserve(identity(a),input(slotId,'paused-booking'));
});

test('business deletion requires ownership and confirmation and expires at the database deadline',async()=>{
 const lifecycle=new BusinessApprovalService(runtime);
 const access=new AccessService(runtime);
 const change=(action:'delete'|'restore')=>lifecycle.changeDeletion(owner,business,action,true);
 await assert.rejects(()=>lifecycle.changeDeletion(a,business,'delete',true),NotFoundException);
 await assert.rejects(()=>lifecycle.changeDeletion(owner,business,'delete',false),{status:400});
 const results=await Promise.allSettled([change('delete'),change('delete')]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 const entry=(await lifecycle.recoverable(owner)).find(row=>row.id===business);
 assert.ok(Math.abs(entry.dueAt-entry.serverTime-2592000000)<60000);
 assert.equal((await lifecycle.recoverable(a)).length,0);
 assert.equal(await access.member(owner,'business',business,['owner']),false);
 await assert.rejects(()=>service.detail(product),NotFoundException);
 await assert.rejects(()=>merchant.branches(owner,business),ForbiddenException);
 await assert.rejects(()=>lifecycle.changeDeletion(a,business,'restore',true),NotFoundException);
 await change('restore');
 await service.detail(product);
 assert.equal(await access.member(owner,'business',business,['owner']),true);
 await change('delete');
 await admin.query('UPDATE business_onboarding SET deletion_due_at=now() WHERE id=$1',[business]);
 assert.equal((await lifecycle.recoverable(owner)).length,0);
 await assert.rejects(()=>change('restore'),ConflictException);
 await assert.rejects(()=>change('delete'),ConflictException);
 assert.ok(!(await access.approvedBusinessMemberships(owner)).some(m=>m.resourceId===business));
 assert.equal((await new AdminInsightsService(runtime).businessReport(business)).status,'deleted');
 const governance=new AdminGovernanceService(runtime,new AdminCommandService(runtime));
 const history=await governance.applicationHistory({offset:0,limit:100});
 assert.equal(history.items.find(row=>row.id===business)?.status,'deleted');
});
