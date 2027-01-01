import 'reflect-metadata';
import {after, before, test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {VersioningType,type INestApplication} from '@nestjs/common';
import {Test} from '@nestjs/testing';
import request from 'supertest';
import {IdentityGuard} from '../src/auth/identity.guard';
import {AccountGuard} from '../src/auth/account.guard';
import {CustomerWriteGuard} from '../src/customer/customer-write.guard';
import {IDENTITY_VERIFIER} from '../src/auth/identity.types';
import {DATABASE_POOL} from '../src/tokens';
import {assertDisposable} from '../../../packages/database/scripts/disposable-target';
import {applyMigrations} from '../../../packages/database/scripts/migrate';
import {grantM5Runtime} from '../../../packages/database/scripts/grant-m5-runtime';
import {AccessService} from '../src/auth/access.service';
import type {VerifiedIdentity} from '../src/auth/identity.types';
import {BusinessService} from '../src/business/business.service';
import {CustomerService} from '../src/customer/customer.service';
import {FinanceLedger} from '../src/payments/finance-ledger.service';
import {PlatformFeeDefaults,purchaseFeeKind} from '../src/payments/fee-defaults';
import {CommerceLifecycle} from '../src/payments/commerce-lifecycle.service';
import {FinancialOperations} from '../src/payments/financial-operations.service';
import {OrderIntentsService} from '../src/payments/order-intents.service';
import {PaymentReadsService} from '../src/payments/payment-reads.service';
import {PaymentsService} from '../src/payments/payments.service';
import {PaystackGateway} from '../src/payments/paystack.gateway';

import {CheckoutProvider,SimulatedCheckoutProvider} from '../src/payments/checkout-provider';
import {M5CustomerController,M5MerchantController} from '../src/payments/m5-lifecycle.controller';
import {MerchantTicketCommerceController,CustomerTicketQuoteController,PublicTicketCommerceController} from '../src/payments/ticket-commerce.controller';
import {ManagementService} from '../src/business/management.service';
import {MarketplaceService} from '../src/customer/marketplace.service';
import {WebCompletionService} from '../src/web-completion/service';
import {PlanningService} from '../src/planning/planning.service';

const migrationUrl=process.env.FAJI_DATABASE_URL;
const runtimeUrl=process.env.FAJI_RUNTIME_DATABASE_URL;
assert.ok(migrationUrl,'FAJI_DATABASE_URL required');
assert.ok(runtimeUrl,'FAJI_RUNTIME_DATABASE_URL required');
assert.match(process.env.FAJI_DISPOSABLE_DATABASE??'',/^fajify_m[35]_test_[a-z0-9_]+$/);
const admin=new Pool({connectionString:migrationUrl,max:3,connectionTimeoutMillis:3000});
const runtime=new Pool({connectionString:runtimeUrl,max:16,connectionTimeoutMillis:3000});
const customers=new CustomerService(runtime);
const ledger=new FinanceLedger(runtime);
const commerce=new CommerceLifecycle(ledger,customers);
const gateway=new PaystackGateway();
const operations=new FinancialOperations(ledger,commerce,gateway);
const payments=new PaymentsService(runtime,gateway,commerce,operations);
const preparations=new OrderIntentsService(customers,ledger);
const reads=new PaymentReadsService(runtime);
const merchant=new BusinessService(runtime,new AccessService(runtime));
const suffix=randomUUID(),owner='sim-owner-'+suffix,customer='sim-customer-'+suffix,other='sim-other-'+suffix;
const identity=(subject:string):VerifiedIdentity=>({subject,issuer:'https://fixture.invalid',audience:['faji-api'],roles:['customer'],
 issuedAt:Math.floor(Date.now()/1000)-1,expiresAt:Math.floor(Date.now()/1000)+3600,sessionId:subject});
const policy={commissionBps:137,gatewayFeeBearer:'merchant' as const,payoutFeeBearer:'merchant' as const,
 settlementDelayHours:0,refundWindowHours:48,cancellationCutoffMinutes:30,holdMinutes:5};
let business:string,branch:string,product:string;
let app:INestApplication|undefined;
const priorMode=process.env.FAJI_PAYMENT_MODE,priorSecret=process.env.PAYSTACK_SECRET_KEY,priorFetch=globalThis.fetch;
const forbiddenFetch:typeof fetch=async()=>{throw new Error('Simulated payment attempted network access');};

before(async()=>{
 const database=new URL(migrationUrl!),runtimeDatabase=new URL(runtimeUrl!);
 assert.equal(runtimeDatabase.host,database.host);assert.equal(runtimeDatabase.pathname,database.pathname);
 assert.notEqual(runtimeDatabase.username,database.username);
 await assertDisposable(admin);await applyMigrations(admin);await grantM5Runtime(admin,runtimeDatabase.toString());
 process.env.FAJI_PAYMENT_MODE='simulated';delete process.env.PAYSTACK_SECRET_KEY;globalThis.fetch=forbiddenFetch;
 await admin.query("INSERT INTO auth_user(id,name,email,email_verified,account_type) VALUES($1,'Buyer',$2,false,'customer')",[customer,'buyer-'+suffix+'@example.invalid']);
 for(const subject of [owner,other]){
  await admin.query('INSERT INTO account_access(identity_subject) VALUES($1)',[subject]);
  await admin.query('INSERT INTO user_profiles(identity_subject) VALUES($1)',[subject]);
 }
 business=(await admin.query(`INSERT INTO business_onboarding(applicant_subject,display_name,status,reviewer_subject,reviewed_at)
  VALUES($1,'Simulation acceptance','approved','simulation-test-admin',now()) RETURNING id`,[owner])).rows[0].id;
 await admin.query("INSERT INTO resource_memberships(identity_subject,resource_type,resource_id,role,active) VALUES($1,'business',$2,'owner',true)",[owner,business]);
 branch=(await merchant.createBranch(owner,business,{name:'Simulation branch'})).id as string;
 product=(await merchant.createItem(owner,business,branch,{name:'Simulation item',kind:'product',priceMinor:12345,published:true})).id as string;

 const nest=await Test.createTestingModule({controllers:[M5CustomerController,M5MerchantController,MerchantTicketCommerceController,CustomerTicketQuoteController,PublicTicketCommerceController],providers:[
  IdentityGuard,AccountGuard,CustomerWriteGuard,
  {provide:IDENTITY_VERIFIER,useValue:{verifyAccessToken:async (subject:string)=>
   [customer,other,owner].includes(subject)?{...identity(subject),accountType:subject===owner?'business':'customer'}:null}},
  {provide:DATABASE_POOL,useValue:runtime},
  {provide:AccessService,useValue:new AccessService(runtime)},
  {provide:CommerceLifecycle,useValue:commerce},
  {provide:FinancialOperations,useValue:operations},
  {provide:CheckoutProvider,useValue:new SimulatedCheckoutProvider(runtime,payments)},
 ]}).compile();
 app=nest.createNestApplication();
 app.setGlobalPrefix('api');
 app.enableVersioning({type:VersioningType.URI});
 await app.init();

});

after(async()=>{
 await app?.close();
 globalThis.fetch=priorFetch;
 if(priorMode===undefined)delete process.env.FAJI_PAYMENT_MODE;else process.env.FAJI_PAYMENT_MODE=priorMode;
 if(priorSecret===undefined)delete process.env.PAYSTACK_SECRET_KEY;else process.env.PAYSTACK_SECRET_KEY=priorSecret;
 await Promise.all([admin.end(),runtime.end()]);
});

async function prepare(subject=customer,key=randomUUID()){
 const order=await customers.placeOrder(identity(subject),{branchId:branch,requestKey:randomUUID(),
  items:[{catalogueId:product,quantity:1,expectedPriceMinor:'12345'}]});
 const intent=await preparations.prepare(identity(subject),order.id,key);
 const replay=await preparations.prepare(identity(subject),order.id,key);
 assert.equal(replay.paymentIntentId,intent.paymentIntentId);
 await commerce.checkout(identity(subject),intent.paymentIntentId);
 return {order:intent.orderId,id:intent.paymentIntentId};
}

test('simulated payment outcomes persist atomically, are terminal/idempotent, and never call a provider',async()=>{
 const succeeded=await prepare(),failed=await prepare(),cancelled=await prepare(),pending=await prepare();
 const firstTerms=(await admin.query(`SELECT f.platform_default_kind AS kind,f.platform_default_version AS version,t.commission_minor::text,t.merchant_minor::text
 FROM payment_terms t JOIN finance_policies f ON f.id=t.policy_id WHERE t.intent_id=$1`,[succeeded.id])).rows[0];
 assert.deepEqual(firstTerms,{kind:'order',version:1,commission_minor:'1234',merchant_minor:'11111'});
 const capture=await Promise.all(Array.from({length:5},()=>payments.simulate('simulation-admin',succeeded.id,'succeeded')));
 assert.equal(capture.filter(result=>!result.replayed).length,1);
 assert.equal(capture.every(result=>result.status==='succeeded'&&result.mode==='simulated'),true);
 assert.deepEqual(await payments.simulate('simulation-admin',failed.id,'failed'),{
  paymentIntentId:failed.id,status:'failed',replayed:false,mode:'simulated'
 });
 assert.equal((await payments.simulate('simulation-admin',failed.id,'failed')).replayed,true);
 await assert.rejects(()=>payments.simulate('simulation-admin',failed.id,'succeeded'),{status:409});
 assert.deepEqual(await payments.simulate('simulation-admin',cancelled.id,'cancelled'),{
  paymentIntentId:cancelled.id,status:'cancelled',replayed:false,mode:'simulated'
 });
 assert.equal((await payments.simulate('simulation-admin',cancelled.id,'cancelled')).replayed,true);
 await assert.rejects(()=>payments.simulate('simulation-admin',cancelled.id,'succeeded'),{status:409});

 const rows=(await admin.query(`SELECT p.id,p.status,p.amount_minor::text,p.currency,p.execution_mode,
  (SELECT count(*)::int FROM payment_receipts r WHERE r.intent_id=p.id) AS receipts,
  (SELECT count(*)::int FROM ledger_entries j WHERE j.intent_id=p.id) AS journals,
  (SELECT count(*)::int FROM payment_lifecycle_events e WHERE e.intent_id=p.id) AS history
  FROM payment_intents p WHERE p.id=ANY($1::uuid[]) ORDER BY p.id`,[[succeeded.id,failed.id,cancelled.id,pending.id]])).rows;
 const byId=new Map(rows.map(row=>[row.id,row]));
 assert.equal(byId.get(succeeded.id)?.status,'succeeded');
 assert.equal(byId.get(succeeded.id)?.amount_minor,'12345');
 assert.equal(byId.get(succeeded.id)?.currency,'NGN');
 assert.equal(byId.get(succeeded.id)?.execution_mode,'simulated');
 assert.deepEqual([byId.get(succeeded.id)?.receipts,byId.get(succeeded.id)?.journals],[1,1]);
 assert.deepEqual([byId.get(failed.id)?.status,byId.get(failed.id)?.receipts,byId.get(failed.id)?.journals],['failed',0,0]);
 assert.deepEqual([byId.get(cancelled.id)?.status,byId.get(cancelled.id)?.receipts,byId.get(cancelled.id)?.journals],['cancelled',0,0]);
 assert.deepEqual([byId.get(pending.id)?.status,byId.get(pending.id)?.receipts,byId.get(pending.id)?.journals],['pending',0,0]);
 for(const id of [succeeded.id,failed.id,cancelled.id,pending.id]){
  const history=await runtime.query('SELECT event_type,previous_status,resulting_status,source FROM payment_lifecycle_events WHERE intent_id=$1 ORDER BY created_at,id',[id]);
  assert.equal(history.rows[0].event_type,'created');
  assert.equal(history.rows[0].source,'system');
 }
 const successHistory=(await runtime.query("SELECT event_type,source FROM payment_lifecycle_events WHERE intent_id=$1 AND event_type='simulated_success'",[succeeded.id])).rows;
 assert.deepEqual(successHistory,[{event_type:'simulated_success',source:'simulation'}]);
 assert.equal((await reads.customerPayment(customer,succeeded.id)).events.at(-1)?.type,'simulated_success');
 await assert.rejects(()=>reads.customerPayment(other,succeeded.id),{status:404});
 const receipts=new WebCompletionService(runtime,new AccessService(runtime));
 const simulatedReceipt=await receipts.receipt(customer,succeeded.id);
 assert.equal(simulatedReceipt.payment_mode,'simulated');
 assert.match(simulatedReceipt.content,/no money was moved/);
 await assert.rejects(()=>receipts.receipt(other,succeeded.id),{status:404});
 for(const id of [pending.id,failed.id,cancelled.id]){
  await assert.rejects(()=>receipts.receipt(customer,id),{status:404});
 }
 const unique=(await admin.query('SELECT count(DISTINCT provider_reference)::int AS references FROM payment_intents WHERE id=ANY($1::uuid[])',[[succeeded.id,failed.id,cancelled.id,pending.id]])).rows[0];
 assert.equal(unique.references,4);
 assert.equal((await runtime.query('SELECT count(*)::int AS n FROM finance_operation_events WHERE resource_type=$1 AND resource_id=ANY($2::text[])',['payment',[succeeded.id,failed.id,cancelled.id]])).rows[0].n,4);
});

test('simulation is opt-in and terminal payment states are protected by database constraints',async()=>{
 const payment=await prepare(),mode=process.env.FAJI_PAYMENT_MODE;
 delete process.env.FAJI_PAYMENT_MODE;
 await assert.rejects(()=>payments.simulate('simulation-admin',payment.id,'succeeded'),{status:503});
 process.env.FAJI_PAYMENT_MODE=mode;
 await payments.simulate('simulation-admin',payment.id,'failed');
 await assert.rejects(runtime.query("UPDATE payment_intents SET status='succeeded',verified_at=now() WHERE id=$1",[payment.id]));
 await assert.rejects(runtime.query("UPDATE payment_lifecycle_events SET actor_subject='forged' WHERE intent_id=$1",[payment.id]));
 await assert.rejects(()=>payments.simulate('simulation-admin',payment.id,'cancelled'),{status:409});
});

const controller=new M5CustomerController(commerce,operations,new SimulatedCheckoutProvider(runtime,payments));
async function pay(id:string,subject=customer){
 const request={identity:identity(subject)} as Parameters<typeof controller.checkout>[0];
 return controller.checkout(request,id);
}
async function verifyCheckout(id:string,viaHttp=false){
 if(viaHttp){
  const checkout=(subject:string)=>request(app!.getHttpServer()).post('/api/v1/customer/payments/'+id+'/checkout')
   .set('Authorization','Bearer '+subject).send({});
  assert.equal((await checkout(other)).status,404);
  const results=await Promise.all([checkout(customer),checkout(customer)]);
  for(const response of results){
   assert.equal(response.status,200,JSON.stringify(response.body));
   assert.equal(response.body.status,'succeeded');
  }
 }else{
  await assert.rejects(()=>pay(id,other),{status:404});
  const results=await Promise.all([pay(id),pay(id)]);
  assert.deepEqual(results.map(result=>result.status),['succeeded','succeeded']);
 }
 assert.equal((await reads.customerPayment(customer,id)).status,'succeeded');
 const receipt=await admin.query('SELECT verification_actor FROM payment_receipts WHERE intent_id=$1',[id]);
 assert.equal(receipt.rows[0].verification_actor,'system:checkout-simulator');
 for(const table of ['payment_receipts','ledger_entries']){
  assert.equal((await admin.query('SELECT 1 FROM '+table+' WHERE intent_id=$1',[id])).rowCount,1);
 }
}

test('new customer payment requirements do not alter legacy manual, zero-cost or staff sales',async()=>{
 const place=(catalogueId:string,expectedPriceMinor:string,key=randomUUID())=>customers.placeOrder(identity(customer),{
  branchId:branch,requestKey:key,items:[{catalogueId,quantity:1,expectedPriceMinor}]
 });
 const key=randomUUID(),online=await place(product,'12345',key);
 assert.equal((await place(product,'12345',key)).id,online.id);
 assert.equal((await customers.orderPayment(customer,online.id)).paymentIntentId,null);
 const listed=async(id:string)=>(await merchant.orders(owner,business,branch)).find(row=>row.id===id);
 assert.equal((await listed(online.id)).payment_state,'pending');
 await assert.rejects(()=>merchant.orderStatus(owner,business,branch,online.id,'accepted'),{status:409,message:/payment confirmation/});
 assert.equal((await customers.orderDetail(customer,online.id)).status,'placed');
 assert.equal((await customers.cancelOrder(identity(customer),online.id)).status,'cancelled');

 const counter=await merchant.placeOrder(owner,business,branch,{customerSubject:customer,customerName:'Counter customer',
  items:[{catalogueId:product,quantity:1}]});
 assert.equal((await listed(counter.id)).payment_state,null);
 for(const state of ['accepted','preparing','ready','fulfilled'] as const)
  await merchant.orderStatus(owner,business,branch,counter.id,state);

 const free=await merchant.createItem(owner,business,branch,{name:'Complimentary order',kind:'product',priceMinor:0,published:true});
 const gift=await place(free.id,'0');
 assert.equal((await listed(gift.id)).payment_state,null);
 for(const state of ['accepted','preparing','ready'] as const)
  await merchant.orderStatus(owner,business,branch,gift.id,state);
 const pickup=await customers.pickupCode(identity(customer),gift.id);
 await merchant.orderStatus(owner,business,branch,gift.id,'fulfilled',pickup.code);

 // A historical unlinked customer order was entered before the payment
 // requirement existed; its original collection workflow is retained.
 const historical=(await admin.query("INSERT INTO business_orders(business_id,branch_id,customer_subject,total_minor,currency) VALUES($1,$2,$3,12345,'NGN') RETURNING id",[business,branch,customer])).rows[0].id;
 await admin.query("INSERT INTO customer_request_keys(customer_subject,operation,request_key,fingerprint,resource_id) VALUES($1,'order',$2,$3,$4)",[customer,randomUUID(),'0'.repeat(64),historical]);
 assert.equal((await listed(historical)).payment_state,null);
 await merchant.orderStatus(owner,business,branch,historical,'accepted');
});

test('customer checkout settles pickup and merchant delivery without admin action',async()=>{
 await admin.query('UPDATE business_branches SET merchant_delivery=true WHERE id=$1',[branch]);
 for(const delivery of [false,true]){
  if(delivery)await admin.query('UPDATE auth_user SET email_verified=true WHERE id=$1',[customer]);
  const order=await customers.placeOrder(identity(customer),{branchId:branch,requestKey:randomUUID(),
   ...(delivery?{deliveryAddress:'123 Test Street, Lagos'}:{}),
   items:[{catalogueId:product,quantity:1,expectedPriceMinor:'12345'}]});
  const intent=await preparations.prepare(identity(customer),order.id,randomUUID());
  await assert.rejects(()=>merchant.orderStatus(owner,business,branch,order.id,'accepted'),{status:409,message:/payment confirmation/});
  await verifyCheckout(intent.paymentIntentId,true);
  for(const step of ['accepted','preparing','ready'] as const)await merchant.orderStatus(owner,business,branch,order.id,step);
  const pickup=await customers.pickupCode(identity(customer),order.id);
  await merchant.orderStatus(owner,business,branch,order.id,'fulfilled',pickup.code);
  const state=await customers.orderPayment(customer,order.id);
  assert.equal(state.delivery,delivery);
  const session=await admin.query('SELECT email FROM checkout_sessions WHERE intent_id=$1',[intent.paymentIntentId]);
  assert.equal(session.rows[0].email,delivery?'buyer-'+suffix+'@example.invalid':null);
  assert.equal(state.status,'succeeded');
 }
});

test('customer checkout confirms reservations and group packages and issues tickets once',async()=>{
 process.env.TICKET_SIGNING_KEYS=JSON.stringify({fixture:'4'.repeat(64)});
 process.env.TICKET_ACTIVE_KEY_ID='fixture';
 const item=async(kind:'service'|'package'|'event')=>(await merchant.createItem(owner,business,branch,{name:'Checkout '+kind,kind,priceMinor:20000,published:true})).id as string;
 const service=await item('service'),pack=await item('package'),event=await item('event');
 await new ManagementService(runtime,new AccessService(runtime)).replacePackage(owner,business,branch,pack,[{catalogueId:service,quantity:1}]);
 await new MarketplaceService(runtime,customers).configurePackage(identity(owner),business,branch,pack,{pricingModel:'per_group',minGuests:2,maxGuests:3,addOns:[]});
 const startsAt=new Date(Date.now()+86400000).toISOString(),endsAt=new Date(Date.now()+90000000).toISOString();
 const slot=async(catalogueId:string)=>(await merchant.createSlot(owner,business,branch,{catalogueId,startsAt,endsAt,capacity:6})).id as string;
 await admin.query('INSERT INTO business_event_config(catalogue_id,business_id,branch_id,starts_at,ends_at,max_guests) VALUES($1,$2,$3,$4,$5,10)',[event,business,branch,startsAt,endsAt]);
 await commerce.inventory(identity(owner),business,branch,event,4);
 const serviceSlot=await slot(service),packageSlot=await slot(pack);
 for(const sourceId of [serviceSlot,packageSlot,event]){
  const hold=await commerce.hold(identity(customer),{kind:sourceId===event?'ticket':'reservation',sourceId,quantity:2,guestName:'Guest',requestKey:randomUUID()});
  const expectedKind=sourceId===serviceSlot?'reservation':sourceId===packageSlot?'package':'ticket';
  const expectedBps=expectedKind==='reservation'?3000:expectedKind==='package'?1000:800;
  const terms=(await admin.query(`SELECT f.platform_default_kind AS kind,f.platform_default_version AS version,f.commission_bps,t.commission_minor::text,t.merchant_minor::text
   FROM payment_terms t JOIN finance_policies f ON f.id=t.policy_id WHERE t.intent_id=$1`,[hold.paymentIntentId])).rows[0];
  assert.deepEqual(terms,{kind:expectedKind,version:1,commission_bps:expectedBps,
   commission_minor:(BigInt(hold.amountMinor)*BigInt(expectedBps)/10000n).toString(),
   merchant_minor:(BigInt(hold.amountMinor)-BigInt(hold.amountMinor)*BigInt(expectedBps)/10000n).toString()});
  await verifyCheckout(hold.paymentIntentId,true);
  const row=(await admin.query('SELECT status,reservation_id FROM paid_holds WHERE id=$1',[hold.id])).rows[0];
  assert.equal(row.status,'confirmed');
  if(sourceId===event)assert.equal((await admin.query('SELECT 1 FROM issued_tickets WHERE hold_id=$1',[hold.id])).rowCount,2);
  else assert.ok(row.reservation_id);
  if(sourceId!==event&&sourceId!==(await admin.query('SELECT id FROM business_availability WHERE id=$1 AND catalogue_id=$2',[sourceId,service])).rows[0]?.id){
   const create=async(catalogueId:string)=>(await merchant.createSlot(owner,business,branch,{catalogueId,capacity:6,
    startsAt:new Date(Date.parse(startsAt)+86400000).toISOString(),endsAt:new Date(Date.parse(endsAt)+86400000).toISOString()})).id;
   await create(service);
   const dest=await create(pack);
   await commerce.reschedule(identity(customer),hold.id,dest);
   await commerce.reschedule(identity(customer),hold.id,sourceId);
  }
  if(sourceId===event){
   await commerce.cancel(identity(customer),hold.id);
   assert.equal((await admin.query('SELECT returned_minor FROM payment_terms WHERE intent_id=$1',[hold.paymentIntentId])).rows[0].returned_minor,'36000');
  }
 }
});

test('failed order retries create one replacement and settle only that attempt',async()=>{
 const original=await prepare();
 await payments.simulate('simulation-admin',original.id,'failed');
 await assert.rejects(()=>pay(original.id),{status:409});
 const retry=()=>commerce.retryOrder(identity(customer),original.order,original.id,'retry-'+original.id);
 const next=await retry();
 assert.equal((await retry()).paymentIntentId,next.paymentIntentId);
 await verifyCheckout(next.paymentIntentId);
 assert.equal((await customers.orderPayment(customer,original.order)).paymentIntentId,next.paymentIntentId);
});


test('platform default changes apply only to newly prepared sales, remain independent, and preserve order retry terms',async()=>{
 const defaults=new PlatformFeeDefaults(runtime);
 const starting=await defaults.list();
 assert.deepEqual(starting,{ticket:{commissionBps:800,version:1},reservation:{commissionBps:3000,version:1},order:{commissionBps:1000,version:1},package:{commissionBps:1000,version:1},other:{commissionBps:1000,version:1}});
 assert.equal(purchaseFeeKind(undefined),'other');
 assert.equal(purchaseFeeKind('order'),'order');
 assert.equal(purchaseFeeKind('reservation','package'),'package');
 const historical=(await admin.query(`SELECT t.intent_id,t.policy_id,t.commission_minor::text,t.merchant_minor::text,
    t.returned_minor::text,t.penalty_platform::text,t.penalty_business::text,t.resolution,t.allocated_at
    FROM payment_intents p JOIN payment_terms t ON t.intent_id=p.id
    WHERE p.business_id=$1 AND p.status='succeeded' ORDER BY t.intent_id`,[business])).rows;
 assert.ok(historical.length>=4&&historical.some(row=>row.returned_minor!==null),'fixture includes captured and returned purchases');
 const historicalIds=historical.map(row=>row.intent_id);
 const oldEvent=(await admin.query(`SELECT h.catalogue_id FROM paid_holds h JOIN payment_terms t ON t.intent_id=h.intent_id
    WHERE h.business_id=$1 AND h.kind='ticket' AND t.returned_minor IS NOT NULL LIMIT 1`,[business])).rows[0];
 assert.ok(oldEvent);
 const p=await prepare();
 const prior=(await admin.query('SELECT policy_id,commission_minor::text,merchant_minor::text FROM payment_terms WHERE intent_id=$1',[p.id])).rows[0];
 const race=await Promise.allSettled([defaults.update('fixture-head','order',{commissionBps:1250,expectedVersion:1}),defaults.update('fixture-head','order',{commissionBps:1250,expectedVersion:1})]);
 assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
 assert.equal((race.find(r=>r.status==='rejected') as PromiseRejectedResult).reason.status,409);
 const changed=await defaults.list();
 assert.deepEqual(changed,{...starting,order:{commissionBps:1250,version:2}});
 assert.deepEqual((await admin.query('SELECT policy_id,commission_minor::text,merchant_minor::text FROM payment_terms WHERE intent_id=$1',[p.id])).rows[0],prior);
 await payments.simulate('fixture-head',p.id,'failed');
 const attempt=await commerce.retryOrder(identity(customer),p.order,p.id,randomUUID());
 assert.deepEqual((await admin.query('SELECT policy_id,commission_minor::text,merchant_minor::text FROM payment_terms WHERE intent_id=$1',[attempt.paymentIntentId])).rows[0],prior);
 const order=await customers.placeOrder(identity(customer),{branchId:branch,requestKey:randomUUID(),items:[{catalogueId:product,quantity:1,expectedPriceMinor:'12345'}]});
 const next=await preparations.prepare(identity(customer),order.id,randomUUID());
 const nextTerms=(await admin.query(`SELECT f.platform_default_kind AS kind,f.platform_default_version AS version,t.commission_minor::text
 FROM payment_terms t JOIN finance_policies f ON f.id=t.policy_id WHERE t.intent_id=$1`,[next.paymentIntentId])).rows[0];
 assert.deepEqual(nextTerms,{kind:'order',version:2,commission_minor:'1543'});
 await defaults.update('fixture-head','order',{commissionBps:1000,expectedVersion:2});
 await defaults.update('fixture-head','ticket',{commissionBps:850,expectedVersion:1});
 const nextTicket=await commerce.hold(identity(customer),{kind:'ticket',sourceId:oldEvent.catalogue_id,quantity:1,guestName:'New ticket',requestKey:randomUUID()});
 const revisedTicket=(await admin.query(`SELECT f.platform_default_kind AS kind,f.platform_default_version AS version,t.commission_minor::text
 FROM payment_terms t JOIN finance_policies f ON f.id=t.policy_id WHERE t.intent_id=$1`,[nextTicket.paymentIntentId])).rows[0];
 assert.deepEqual(revisedTicket,{kind:'ticket',version:2,commission_minor:(BigInt(nextTicket.amountMinor)*850n/10000n).toString()});
 await commerce.checkout(identity(customer),nextTicket.paymentIntentId);
 await payments.simulate('fixture-head',nextTicket.paymentIntentId,'succeeded');
 await commerce.cancel(identity(customer),nextTicket.id);
 await defaults.update('fixture-head','ticket',{commissionBps:800,expectedVersion:2});
 assert.deepEqual((await admin.query(`SELECT intent_id,policy_id,commission_minor::text,merchant_minor::text,
    returned_minor::text,penalty_platform::text,penalty_business::text,resolution,allocated_at
    FROM payment_terms WHERE intent_id=ANY($1::uuid[]) ORDER BY intent_id`,[historicalIds])).rows,historical);
 await commerce.checkout(identity(customer),next.paymentIntentId);
 assert.deepEqual((await admin.query(`SELECT f.platform_default_kind AS kind,f.platform_default_version AS version,t.commission_minor::text
 FROM payment_terms t JOIN finance_policies f ON f.id=t.policy_id WHERE t.intent_id=$1`,[next.paymentIntentId])).rows[0],nextTerms);
 await assert.rejects(runtime.query("UPDATE platform_fee_defaults SET commission_bps=0 WHERE kind='order'"),{code:'42501'});
 await assert.rejects(admin.query("DELETE FROM platform_fee_defaults WHERE kind='order' AND version=1"));
 assert.equal((await admin.query("SELECT count(*)::int AS n FROM finance_operation_events WHERE resource_type='fee_default' AND actor='fixture-head'")).rows[0].n,4);
});

test('simulation defaults are isolated and never replace merchant terms',async()=>{
 const defaults=await operations.policies(business,10,0);
 assert.ok(defaults.length>=4);
 assert.deepEqual(new Set(defaults.map(p=>p.platformDefaultKind)),new Set(['order','reservation','ticket','package']));
 assert.ok(defaults.every(p=>p.refundWindowHours===0));
 await operations.policy('simulation-test-admin',business,policy);
 const next=await prepare();
 await payments.simulate('simulation-admin',next.id,'succeeded');
 const terms=(await admin.query('SELECT commission_minor::text FROM payment_terms WHERE intent_id=$1',[next.id])).rows[0];
 assert.equal(terms.commission_minor,'169');
 assert.equal((await operations.policies(business,10,0)).length,defaults.length+1);
});

test('table calendar publishes Lagos hours, shares seats, preserves closures and gates purchases',async()=>{
 const config={name:'Restaurant reservation',priceMinor:250000,capacity:4,opensMinute:600,closesMinute:840,duration:60};
 const management=new ManagementService(runtime,new AccessService(runtime));
 const publish=(capacity=4)=>merchant.calendar(owner,business,branch,{...config,capacity});
 const {id}=await publish();
 const available=async()=> (await customers.slots(id,{limit:50,offset:0})).items;
 assert.equal((await customers.detail(id)).category,'service');
 assert.ok((await available()).length>20);
 const tomorrow=new Date(Date.now()+25*3600000);
 const day=tomorrow.toISOString().slice(0,10);
 await management.replaceHours(owner,business,branch,[{weekday:tomorrow.getUTCDay(),opensMinute:660,closesMinute:780}]);
 const list=await available();
 assert.equal(new Date(list[0].startsAt).toISOString(),day+'T10:00:00.000Z');
 assert.equal(new Date(list[1].startsAt).toISOString(),day+'T11:00:00.000Z');
 await management.setSlot(owner,business,branch,list[1].id,{active:false});
 assert.equal((await publish()).id,id);
 assert.ok(!(await available()).some(row=>row.id===list[1].id));
 const book=()=>commerce.hold(identity(customer),{kind:'reservation',sourceId:list[0].id,quantity:3,guestName:'Test Guest',requestKey:randomUUID()});
 const hold=await book();
 await verifyCheckout(hold.paymentIntentId);
 assert.equal((await available())[0].remaining,1);
 await assert.rejects(book,{status:409});
 await assert.rejects(()=>publish(2),{status:409});
 await assert.rejects(()=>merchant.createSlot(owner,business,branch,{catalogueId:product,startsAt:new Date(list[0].startsAt).toISOString(),endsAt:new Date(list[0].endsAt).toISOString(),capacity:4}));
 const lookup=async()=> (await commerce.holds(customer,50,0)).find(h=>h.id===hold.id)!;
 const record=await lookup();
 const booking=(await merchant.reservations(owner,business,branch)).find(r=>r.id===record.reservationId);
 assert.equal(booking.guest_name,'Test Guest');
 assert.equal(booking.guests,3);
 assert.equal(booking.paid,true);
 assert.equal(booking.availability_id,record.availabilityId);
 assert.equal(new Date(record.startsAt).toISOString(),new Date(list[0].startsAt).toISOString());
 const scan=()=>commerce.admit(identity(owner),business,branch,{id:booking.id});
 await assert.rejects(scan,{status:409});
 const extra=await commerce.hold(identity(customer),{kind:'reservation',sourceId:list[0].id,quantity:1,guestName:'Second guest',requestKey:randomUUID()});
 await pay(extra.paymentIntentId);
 assert.ok(!(await available()).some(row=>row.id===list[0].id));
 await commerce.cancel(identity(customer),extra.id);
 await commerce.cancel(identity(customer),extra.id);
 assert.equal((await available())[0].remaining,1);
 assert.equal((await commerce.holds(customer,50,0)).find(h=>h.id===extra.id)?.reservationStatus,'cancelled');
 await management.replaceHours(owner,business,branch,[]);
 assert.equal((await available()).length,0);
 assert.ok((await merchant.slots(owner,business,branch)).some(row=>row.id===list[0].id&&row.reserved===3));
 // Exercise the real arrival window on a separate seating. Paid timestamps are immutable.
 const service=await merchant.createItem(owner,business,branch,{name:'Late lunch',kind:'service',priceMinor:250000,published:true});
 const slot=await merchant.createSlot(owner,business,branch,{catalogueId:service.id,capacity:4,
  startsAt:new Date(Date.now()+20*60000).toISOString(),endsAt:new Date(Date.now()+80*60000).toISOString()});
 const visit=await commerce.hold(identity(customer),{kind:'reservation',sourceId:slot.id,quantity:2,guestName:'Early arrival',requestKey:randomUUID()});
 await pay(visit.paymentIntentId);
 const current=async()=> (await commerce.holds(customer,50,0)).find(h=>h.id===visit.id)!;
 const arrivalId=(await current()).reservationId;
 const admit=()=>commerce.admit(identity(owner),business,branch,{id:arrivalId});
 assert.equal((await admit()).status,'checked_in');
 await assert.rejects(admit,{status:409});
 assert.equal((await current()).reservationStatus,'checked_in');
 await merchant.reservationStatus(owner,business,branch,arrivalId,'completed');
 assert.equal((await current()).reservationStatus,'completed');
 await operations.fulfilment();
 const result=await admin.query('SELECT eligible_at=fulfilled_at AS immediate FROM payment_terms WHERE intent_id=$1',[visit.paymentIntentId]);
 assert.equal(result.rows[0].immediate,true);
});

test('fixed fees are capped, existing terms stay immutable and stale policy edits fail',async()=>{
 const prior=(await operations.policies(business,1,0))[0];
 const fixed={...policy,commissionBps:0,fixedCommissionMinor:500,expectedVersion:prior.version};
 await operations.policy('finance-admin',business,fixed);
 await assert.rejects(()=>operations.policy('finance-admin',business,fixed),{status:409});
 const first=await prepare();
 await operations.policy('finance-admin',business,{...fixed,expectedVersion:prior.version+1,fixedCommissionMinor:20000});
 const second=await prepare();
 for(const [attempt,expected] of [[first,500],[second,12345]] as const){
  await payments.simulate('system:checkout-simulator',attempt.id,'succeeded');
  const terms=(await admin.query('SELECT commission_minor,merchant_minor FROM payment_terms WHERE intent_id=$1',[attempt.id])).rows[0];
  assert.equal(Number(terms.commission_minor),expected);
  assert.equal(Number(terms.merchant_minor),12345-expected);
 }
 await operations.policy('finance-admin',business,{...policy,commissionBps:1000,refundWindowHours:24,holdMinutes:10});
});

test('special dates, limits, move and cancellation use the correct seating and amount',async()=>{
 const venue=(await merchant.createBranch(owner,business,{name:'Policy branch'})).id;
 const date=(n:number)=>new Date(Date.now()+3600000+n*86400000).toISOString().slice(0,10);
 const config={name:'Dinner',priceMinor:200000,capacity:5,opensMinute:600,closesMinute:840,duration:60,
  minParty:2,maxParty:3,advanceDays:10,weekendMinor:250000,specialDates:[{date:date(1),closed:true},{date:date(2),closed:false,priceMinor:300000,open:660,close:780}]};
 const {id}=await merchant.calendar(owner,business,venue,config);
 const slots=async()=> (await customers.slots(id,{limit:50,offset:0})).items;
 const list=await slots();
 const day=(s:typeof list[number])=>new Date(s.startsAt).toISOString().slice(0,10);
 assert.ok(!list.some(s=>day(s)===date(1)||day(s)>=date(10)));
 const special=list.filter(s=>day(s)===date(2));
 assert.equal(special.length,2);
 assert.equal(special[0].priceMinor,'300000');
 assert.ok(list.some(s=>s.priceMinor==='250000'));
 const book=(quantity:number,expectedAmountMinor:string)=>commerce.hold(identity(customer),{kind:'reservation',sourceId:special[0].id,quantity,guestName:'Guest',requestKey:randomUUID(),expectedAmountMinor});
 await assert.rejects(()=>book(1,'300000'),{status:409});
 await assert.rejects(()=>book(4,'1200000'),{status:409});
 await assert.rejects(()=>book(2,'400000'),{status:409});
 const held=await book(2,'600000');
 await pay(held.paymentIntentId);
 const move=(target:string,who=customer)=>commerce.reschedule(identity(who),held.id,target);
 await assert.rejects(()=>move(special[1].id,other),{status:404});
 await assert.rejects(()=>move(list.find(s=>day(s)===date(3))!.id),{status:409});
 await move(special[1].id);
 await move(special[1].id);
 assert.deepEqual((await slots()).filter(s=>day(s)===date(2)).map(s=>s.remaining),[5,3]);
 const receipt=(await commerce.holds(customer,50,0)).find(h=>h.id===held.id)!;
 assert.equal(receipt.availabilityId,special[1].id);
 assert.equal((await merchant.reservations(owner,business,venue))[0].availability_id,special[1].id);
 await assert.rejects(()=>merchant.reservationStatus(owner,business,venue,receipt.reservationId,'missed_order'),{status:409});
 await commerce.cancel(identity(customer),held.id);
 assert.deepEqual((await slots()).filter(s=>day(s)===date(2)).map(s=>s.remaining),[5,5]);
});

test('attendance after the scheduled start distinguishes late arrivals from absences',async()=>{
 const service=await merchant.createItem(owner,business,branch,{name:'Attendance',kind:'service',priceMinor:250000,published:true});
 for(const minutes of [-120,-20]){
  const slot=await merchant.createSlot(owner,business,branch,{catalogueId:service.id,capacity:4,
   startsAt:new Date(Date.now()+minutes*60000).toISOString(),endsAt:new Date(Date.now()+(minutes+60)*60000).toISOString()});
  await admin.query('UPDATE business_availability SET reserved=1 WHERE id=$1',[slot.id]);
  const id=(await admin.query(`INSERT INTO business_reservations(business_id,branch_id,availability_id,customer_subject,guests,guest_name)
   VALUES($1,$2,$3,$4,1,'Guest') RETURNING id`,[business,branch,slot.id,customer])).rows[0].id;
  const status=minutes===-120?'missed_order':'checked_in';
  await merchant.reservationStatus(owner,business,branch,id,status);
  const record=(await merchant.reservations(owner,business,branch)).find(row=>row.id===id);
  assert.equal(record.status,status);
  assert.equal(!!record.checked_in_at,status==='checked_in');
 }
});

test('overlap is rejected and expiry releases held seats exactly once',async()=>{
 const service=await merchant.createItem(owner,business,branch,{name:'Expiry test',kind:'service',priceMinor:250000,published:true});
 const create=(minutes:number)=>merchant.createSlot(owner,business,branch,{catalogueId:service.id,capacity:4,
  startsAt:new Date(Date.now()+minutes*60000).toISOString(),endsAt:new Date(Date.now()+(minutes+60)*60000).toISOString()});
 const slot=await create(140);
 await assert.rejects(()=>create(155),{status:409});
 await operations.policy('finance-admin',business,{...policy,holdMinutes:1});
 const held=await commerce.hold(identity(customer),{kind:'reservation',sourceId:slot.id,quantity:2,guestName:'Pending',requestKey:randomUUID()});
 const remaining=async()=> (await customers.slots(service.id,{limit:50,offset:0})).items[0].remaining;
 assert.equal(await remaining(),2);
 await new Promise(resolve=>setTimeout(resolve,61000));
 await commerce.expire();
 await commerce.expire();
 assert.equal(await remaining(),4);
 assert.equal((await commerce.holds(customer,50,0)).find(h=>h.id===held.id)?.status,'expired');
});

test('Missed Order holds payment for a free move or a single split refund',async()=>{
 await operations.policy('finance-admin',business,{...policy,refundWindowHours:0,commissionBps:3500});
 const service=await merchant.createItem(owner,business,branch,{name:'Missed booking',kind:'service',priceMinor:2000000,published:true});
 const slot=async(hours:number)=>(await merchant.createSlot(owner,business,branch,{catalogueId:service.id,capacity:4,
  startsAt:new Date(Date.now()+hours*3600000).toISOString(),endsAt:new Date(Date.now()+(hours+1)*3600000).toISOString()})).id;
 const old=await slot(-3),first=await slot(3),next=await slot(8);
 for(const move of [true,false]){
  const h=await commerce.hold(identity(customer),{kind:'reservation',sourceId:first,quantity:1,guestName:'Guest',requestKey:randomUUID()});
  await pay(h.paymentIntentId);
  const current=async()=> (await commerce.holds(customer,50,0)).find(r=>r.id===h.id)!;
  const rid=(await current()).reservationId;
  // Represent elapsed time without altering an immutable paid slot.
  await admin.query('UPDATE business_availability SET reserved=reserved+CASE WHEN id=$1 THEN 1 ELSE -1 END WHERE id IN ($1,$2)',[old,first]);
  await admin.query('UPDATE business_reservations SET availability_id=$1 WHERE id=$2',[old,rid]);
  await merchant.reservationStatus(owner,business,branch,rid,'missed_order');
  assert.equal((await current()).refundMinor,'1800000');
  const merchantReservation=async()=> (await merchant.reservations(owner,business,branch)).find(row=>row.id===rid);
  assert.deepEqual((await merchantReservation())?.payment_breakdown,{
   amount_minor:'2000000',platform_penalty_minor:null,business_penalty_minor:null,
   cancellation_refund_minor:null,refunded_minor:'0'
  });

  const heldBalance=async()=> (await admin.query(`SELECT sum(CASE WHEN a.code='customer_funds' THEN j.amount_minor ELSE -j.amount_minor END)::text AS value
   FROM finance_all_postings j JOIN ledger_accounts a ON a.id=j.credit_account_id JOIN ledger_accounts b ON b.id=j.debit_account_id
   WHERE j.intent_id=$1 AND (a.code='customer_funds' OR b.code='customer_funds')`,[h.paymentIntentId])).rows[0].value;
  assert.equal(await heldBalance(),'2000000');
  assert.equal((await admin.query('SELECT eligible_at FROM payment_terms WHERE intent_id=$1',[h.paymentIntentId])).rows[0].eligible_at,null);
  await assert.rejects(()=>operations.requestRefund(identity(customer),h.paymentIntentId,{amountMinor:'2000000',reason:'Test refund',requestKey:randomUUID()}),{status:409});
  if(move){
   await commerce.reschedule(identity(customer),h.id,next);
   assert.equal((await current()).reservationStatus,'confirmed');
   assert.equal((await admin.query('SELECT FROM finance_refunds WHERE intent_id=$1',[h.paymentIntentId])).rowCount,0);
  }else{
   await Promise.all([commerce.cancel(identity(customer),h.id),commerce.cancel(identity(customer),h.id)]);
   await operations.cancelResource('reservation',rid);
   const split=await admin.query('SELECT penalty_platform,penalty_business,returned_minor FROM payment_terms WHERE intent_id=$1',[h.paymentIntentId]);
   assert.deepEqual(split.rows[0],{penalty_platform:'100000',penalty_business:'100000',returned_minor:'1800000'});
   assert.deepEqual((await admin.query('SELECT amount_minor,state FROM finance_refunds WHERE intent_id=$1',[h.paymentIntentId])).rows,[{amount_minor:'1800000',state:'processed'}]);
   assert.deepEqual((await merchantReservation())?.payment_breakdown,{
    amount_minor:'2000000',platform_penalty_minor:'100000',business_penalty_minor:'100000',
    cancellation_refund_minor:'1800000',refunded_minor:'1800000'
   });
   await admin.query(`INSERT INTO resource_memberships(identity_subject,resource_type,resource_id,role,active)
    VALUES($1,'business',$2,'staff',true),($1,'branch',$3,'staff',true)`,[other,business,branch]);
   const staffReservation=(await merchant.reservations(other,business,branch)).find(row=>row.id===rid);
   assert.equal(staffReservation?.paid,true);
   assert.equal(staffReservation?.payment_breakdown,null);
   const net=await ledger.tx(business,async c=>(await operations.candidates(c,business,100,true)).find(r=>r.id===h.paymentIntentId)?.net);
   assert.equal(net,100000n);
  }
  assert.equal(await heldBalance(),'0');
 }
});

test('order cancellation respects the original custom rate and cannot be refunded twice',async()=>{
 await assert.rejects(()=>operations.policy('finance-admin',business,{...policy,missedBusinessBps:8000,missedPlatformBps:3000}),{status:409});
 await operations.policy('finance-admin',business,{...policy,cancellationBps:2000,refundWindowHours:0});
 const order=await prepare();
 await pay(order.id);
 await operations.policy('finance-admin',business,{...policy,cancellationBps:1000});
 const quote=(await customers.orders(customer,{limit:50,offset:0})).items.find(o=>o.id===order.order);
 assert.equal(quote.cancellationPenaltyMinor,'2469');
 await customers.cancelOrder(identity(customer),order.order);
 await operations.cancelResource('order',order.order);
 assert.deepEqual((await admin.query('SELECT amount_minor FROM finance_refunds WHERE intent_id=$1',[order.id])).rows,[{amount_minor:'9876'}]);
});

test('merchant cancellation refunds the full simulated payment once without a gateway',async()=>{
 const order=await prepare();
 await pay(order.id);
 await Promise.all([operations.cancelResource('order',order.order),operations.cancelResource('order',order.order)]);
 const rows=(await admin.query('SELECT id,state,amount_minor,provider_id FROM finance_refunds WHERE intent_id=$1',[order.id])).rows;
 assert.equal(rows.length,1);
 assert.deepEqual(rows[0],{id:rows[0].id,state:'processed',amount_minor:'12345',provider_id:null});
 assert.equal(await operations.submitRefund(rows[0].id),true);
});

test('merchant history filters before applying the page limit',async()=>{
 const target=await prepare();
 await prepare();
 const who={...identity(owner),accountType:'business' as const};
 const payments=await operations.merchantFinance(who,business,1,0,{kind:'payments',search:target.id.toUpperCase()});
 assert.deepEqual(payments.payments.map(row=>row.id),[target.id]);
 assert.deepEqual(payments.batches,[]);
 const excluded=await operations.merchantFinance(who,business,1,0,{kind:'payments',search:target.id,from:'2200-01-01T00:00:00Z'});
 assert.deepEqual(excluded.payments,[]);
 const withdrawals=await operations.merchantFinance(who,business,1,0,{kind:'withdrawals',search:target.id});
 assert.deepEqual(withdrawals.payments,[]);
 const finance=(query:Record<string,string>,subject=owner)=>request(app!.getHttpServer())
  .get('/api/v1/businesses/'+business+'/finance')
  .set('Authorization','Bearer '+subject).query(query);
 const from=new Date(Date.now()-300000).toISOString(),before=new Date(Date.now()+300000).toISOString();
 const selected=await finance({limit:'1',kind:'payments',search:target.id.toUpperCase(),from,before});
 assert.equal(selected.status,200,JSON.stringify(selected.body));
 assert.deepEqual(selected.body.payments.map((row:{id:string})=>row.id),[target.id]);
 assert.deepEqual(selected.body.batches,[]);
 assert.equal(selected.body.payableMinor,payments.payableMinor);
 const tooEarly=await finance({kind:'payments',search:target.id,before:'2000-01-01T00:00:00Z'});
 assert.equal(tooEarly.status,200,JSON.stringify(tooEarly.body));assert.deepEqual(tooEarly.body.payments,[]);
 const tooLate=await finance({kind:'payments',search:target.id,from:'2200-01-01T00:00:00Z'});
 assert.equal(tooLate.status,200,JSON.stringify(tooLate.body));assert.deepEqual(tooLate.body.payments,[]);
 assert.equal((await finance({from:before,before:from})).status,400);
 assert.equal((await finance({kind:'payments'},customer)).status,403);
});

test('ticket categories and scoped promo checkout preserve immutable terms, atomically enforce stock and release holds',async()=>{
 process.env.TICKET_SIGNING_KEYS=JSON.stringify({fixture:'4'.repeat(64)});
 process.env.TICKET_ACTIVE_KEY_ID='fixture';
 const event=async(name:string,published=true)=>{
  const id=(await merchant.createItem(owner,business,branch,{name,kind:'event',priceMinor:20000,published})).id as string;
  await admin.query("INSERT INTO business_event_config(catalogue_id,business_id,branch_id,starts_at,ends_at,max_guests) VALUES($1,$2,$3,now()+interval '3 days',now()+interval '4 days',10)",[id,business,branch]);
  return id;
 };
 const main=await event('Tiered concert'),otherEvent=await event('Other concert'),draft=await event('Draft concert',false);
 const basePath='/api/v1/businesses/'+business+'/branches/'+branch;
 const classes=(id:string)=>basePath+'/events/'+id+'/ticket-classes';
 const web=app!.getHttpServer();
 const clearBudget=()=>admin.query('DELETE FROM customer_request_buckets WHERE customer_subject=ANY($1::varchar[])',[[owner,customer,other]]);
 await clearBudget();
 const post=(path:string,data:unknown,subject=owner)=>request(web).post(path).set('Authorization','Bearer '+subject).send(data as Record<string,unknown>);
 const get=(path:string,subject=owner)=>request(web).get(path).set('Authorization','Bearer '+subject);
 const patch=(path:string,data:unknown)=>request(web).patch(path).set('Authorization','Bearer '+owner).send(data as Record<string,unknown>);
 const mkClass=async(id:string,name:string,priceMinor:string,capacity:number)=>{
  const result=await post(classes(id),{name,priceMinor,capacity});assert.equal(result.status,200,JSON.stringify(result.body));return result.body;
 };
 const regular=await mkClass(main,'Regular','250000',4),vip=await mkClass(main,'VIP','500000',2);
 assert.equal((await post(classes(main),{name:'Extra',priceMinor:'100000',capacity:5})).status,409);
 assert.equal((await post(classes(main),{name:'regular',priceMinor:'100000',capacity:1})).status,409);
 assert.equal((await post(classes(main),{name:'Staff override',priceMinor:'100000',capacity:1},other)).status,403);
 assert.equal((await get(classes(main))).body.items.length,2);
 const pub=await request(web).get('/api/v1/discovery/events/'+main+'/ticket-classes');
 assert.equal(pub.status,200);assert.equal(pub.body.legacy,false);assert.equal(pub.body.items.length,2);
 await mkClass(draft,'Private VIP','100000',1);
 assert.equal((await request(web).get('/api/v1/discovery/events/'+draft+'/ticket-classes')).status,404);
 const single=await mkClass(main,'New','100000',1);
 // Legacy event planning slots may remain from the old event availability design.
 // Copy timestamps inside PostgreSQL to retain exact slot matching.
 await admin.query('INSERT INTO business_availability(business_id,branch_id,catalogue_id,starts_at,ends_at,capacity) SELECT business_id,branch_id,catalogue_id,starts_at,ends_at,10 FROM business_event_config WHERE catalogue_id=$1',[main]);
 await admin.query('UPDATE business_catalogue SET min_party=1,max_party=50 WHERE id=$1',[main]);
 const planner=new PlanningService(runtime,customers,commerce);
 const planInput={occasion:'Concert',budgetMinor:'10000000',currency:'NGN',guests:2,categories:['event'],startsAfter:new Date(Date.now()+2*86400000).toISOString(),startsBefore:new Date(Date.now()+5*86400000).toISOString()};
 const plan=await planner.create(identity(customer),planInput);
 assert.equal((await planner.recommend(customer,plan.id)).items.find(row=>row.id===main)?.totalMinor,'500000');
 const group=await planner.create(identity(customer),{...planInput,guests:5});
 assert.equal((await planner.recommend(customer,group.id)).items.some(row=>row.id===main),false);
 await commerce.inventory(identity(owner),business,branch,otherEvent,2);
 assert.equal((await request(web).get('/api/v1/discovery/events/'+otherEvent+'/ticket-classes')).body.legacy,true);
 await assert.rejects(()=>commerce.inventory(identity(owner),business,branch,main,10),{status:409});
 const promoData={code:'FIRST20',discountKind:'percent',discountValue:'20',expiresAt:new Date(Date.now()+3600000).toISOString(),usageLimit:2,perPersonLimit:1,eventIds:[main]};
 const promo=await post(basePath+'/promo-codes',promoData);assert.equal(promo.status,200,JSON.stringify(promo.body));assert.equal(promo.body.code,'FIRST20');
 assert.equal((await post(basePath+'/promo-codes',{...promoData,code:'first20'})).status,409);
 assert.equal((await post(basePath+'/promo-codes',{...promoData,code:'FULL',discountValue:'100'})).status,400);
 assert.equal((await post(basePath+'/promo-codes',{...promoData,code:'EXPIRED',expiresAt:new Date(Date.now()-10000).toISOString()})).status,400);
 assert.equal((await post(basePath+'/promo-codes',{...promoData,code:'SCOPE',eventIds:[randomUUID()]})).status,409);
 const quote=async(data:unknown,subject=customer)=>post('/api/v1/customer/paid-holds/ticket-quote',data,subject);
 const selected={sourceId:main,quantity:2,ticketClassId:vip.id,promoCode:'first20'};
 const q=await quote(selected);assert.equal(q.status,200,JSON.stringify(q.body));
 assert.deepEqual(q.body,{amountMinor:'800000',subtotalMinor:'1000000',discountMinor:'200000',currency:'NGN',ticketClassName:'VIP',promoCode:'FIRST20'});
 assert.equal((await quote({sourceId:main,quantity:1})).status,409);
 assert.equal((await quote({sourceId:otherEvent,quantity:1,promoCode:'FIRST20'})).status,409);
 assert.equal((await quote({...selected,sourceId:otherEvent})).status,409);
 const hold=(data:unknown,subject=customer)=>post('/api/v1/customer/paid-holds',data,subject);
 await clearBudget();
 const singleHold=(subject:string)=>hold({kind:'ticket',sourceId:main,quantity:1,ticketClassId:single.id,guestName:'Guest',requestKey:randomUUID(),expectedAmountMinor:'100000'},subject);
 const classRace=await Promise.all([singleHold(customer),singleHold(other)]);
 assert.deepEqual(classRace.map(r=>r.status).sort(),[200,409]);
 const first=classRace.find(r=>r.status===200)!.body;
 await commerce.cancel(identity(classRace[0].status===200?customer:other),first.id);
 assert.equal((await admin.query('SELECT held FROM ticket_classes WHERE id=$1',[single.id])).rows[0].held,0);

 const data={kind:'ticket',...selected,guestName:'Guest',requestKey:randomUUID(),expectedAmountMinor:q.body.amountMinor};
 await clearBudget();
 const [a,b]=await Promise.all([hold(data),hold(data)]);
 assert.equal(a.status,200,JSON.stringify(a.body));assert.equal(b.status,200,JSON.stringify(b.body));
 assert.equal(a.body.id,b.body.id);assert.equal(a.body.amountMinor,'800000');assert.equal(a.body.ticketClassName,'VIP');
 assert.equal((await hold({...data,ticketClassId:regular.id})).status,409);
 assert.equal((await hold({...data,promoCode:undefined})).status,409);
 assert.equal((await quote({sourceId:main,quantity:1,ticketClassId:regular.id,promoCode:'FIRST20'})).status,409);
 assert.equal((await quote({sourceId:main,quantity:1,ticketClassId:vip.id},other)).status,409);
 // A merchant may change a future price or disable a promotion without repricing existing holds.
 const edit=await patch(classes(main)+'/'+vip.id,{name:'Gold',priceMinor:'900000',capacity:2,active:false});
 assert.equal(edit.status,200,JSON.stringify(edit.body));
 const disabledStock=await new WebCompletionService(runtime,new AccessService(runtime)).eventAvailability(main);
 assert.equal(disabledStock.remaining,5);assert.equal(disabledStock.capacity,7); // 2 committed VIP + 5 active allocations
 const merchantStock=await new ManagementService(runtime,new AccessService(runtime)).event(owner,business,branch,main);assert.equal(merchantStock.inventory.capacity,7);assert.equal(merchantStock.inventory.remaining,5);assert.equal(merchantStock.inventory.saleRemaining,5);
 assert.equal((await patch(basePath+'/promo-codes/'+promo.body.id,{active:false})).status,200);
 assert.equal((await hold(data)).body.id,a.body.id);
 assert.equal((await quote({sourceId:main,quantity:1,ticketClassId:regular.id,promoCode:'FIRST20'})).status,409);
 await clearBudget();
 await verifyCheckout(a.body.paymentIntentId,true);
 const saved=(await admin.query('SELECT ticket_class_name,ticket_unit_price_minor::text,ticket_discount_minor::text,ticket_promo_consumed_at IS NOT NULL AS consumed FROM paid_holds WHERE id=$1',[a.body.id])).rows[0];
 assert.deepEqual(saved,{ticket_class_name:'VIP',ticket_unit_price_minor:'500000',ticket_discount_minor:'200000',consumed:true});
 const tickets=(await commerce.tickets(customer,200,0)).filter(t=>t.holdId===a.body.id);
 assert.equal(tickets.length,2);assert.ok(tickets.every(t=>t.ticketClassName==='VIP'));
 const receipt=await new WebCompletionService(runtime,new AccessService(runtime)).receipt(customer,a.body.paymentIntentId);
 assert.equal(receipt.ticketClassName,'VIP');assert.equal(receipt.discountMinor,'200000');assert.match(receipt.content,/Promo code: FIRST20/);
 await assert.rejects(()=>new WebCompletionService(runtime,new AccessService(runtime)).receipt(other,a.body.paymentIntentId),{status:404});
 const stock=(await admin.query('SELECT held,issued FROM ticket_classes WHERE id=$1',[vip.id])).rows[0];
 assert.deepEqual(stock,{held:0,issued:2});
 await commerce.cancel(identity(customer),a.body.id);
 assert.equal((await admin.query('SELECT issued FROM ticket_classes WHERE id=$1',[vip.id])).rows[0].issued,0);
 assert.equal((await new WebCompletionService(runtime,new AccessService(runtime)).eventAvailability(main)).remaining,5);
 const merchantRefundedStock=await new ManagementService(runtime,new AccessService(runtime)).event(owner,business,branch,main);assert.equal(merchantRefundedStock.inventory.capacity,7);assert.equal(merchantRefundedStock.inventory.remaining,7);assert.equal(merchantRefundedStock.inventory.saleRemaining,5);
 assert.equal((await patch(basePath+'/promo-codes/'+promo.body.id,{active:true})).status,200);
 assert.equal((await quote({sourceId:main,quantity:1,ticketClassId:regular.id,promoCode:'FIRST20'})).status,409); // successful use remains consumed even after refund
 const fixed=await post(basePath+'/promo-codes',{...promoData,code:'FLAT',discountKind:'fixed',discountValue:'10000',usageLimit:1,perPersonLimit:1,eventIds:[]});
 assert.equal(fixed.status,200,JSON.stringify(fixed.body));
 const holdRegular=(subject:string)=>hold({kind:'ticket',sourceId:main,ticketClassId:regular.id,promoCode:'FLAT',quantity:1,guestName:'Guest',requestKey:randomUUID(),expectedAmountMinor:'240000'},subject);
 await clearBudget();
 const attempts=await Promise.all([holdRegular(customer),holdRegular(other)]);assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409]);
 const winner=attempts[0].status===200?customer:other,loser=winner===customer?other:customer,used=attempts.find(r=>r.status===200)!.body;
 // Expiry makes an abandoned promo use available, and expiry worker releases ticket capacity.
 const db=await admin.connect();try{await db.query('BEGIN');await db.query('ALTER TABLE paid_holds DISABLE TRIGGER paid_holds_guard');
 await db.query("UPDATE paid_holds SET expires_at=now()-interval '1 second' WHERE id=$1",[used.id]);
 await db.query('ALTER TABLE paid_holds ENABLE TRIGGER paid_holds_guard');await db.query('COMMIT');}catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
 assert.ok(await commerce.expire()>0);
 const recycled=await holdRegular(loser);assert.equal(recycled.status,200,JSON.stringify(recycled.body));
 await commerce.cancel(identity(loser),recycled.body.id);
 assert.equal((await holdRegular(winner)).status,200);
 // Cross-class stock and parent pool agree after cancellation, expiry, capture and refund.
 const sums=(await admin.query(`SELECT i.capacity,i.held,i.issued,(SELECT sum(c.capacity)::int FROM ticket_classes c WHERE c.catalogue_id=i.catalogue_id) AS class_capacity,
 (SELECT sum(c.held)::int FROM ticket_classes c WHERE c.catalogue_id=i.catalogue_id) AS class_held,
 (SELECT sum(c.issued)::int FROM ticket_classes c WHERE c.catalogue_id=i.catalogue_id) AS class_issued FROM ticket_inventory i WHERE i.catalogue_id=$1`,[main])).rows[0];
 assert.equal(sums.capacity,sums.class_capacity);assert.equal(sums.held,sums.class_held);assert.equal(sums.issued,sums.class_issued);
});

test('merchant finance reports capture-month ticket sales, immutable net, actual settlement allocations and scoped owner access',async()=>{
 // Isolated merchant: no unrelated payments or historical finance exceptions.
 process.env.TICKET_SIGNING_KEYS=JSON.stringify({fixture:'4'.repeat(64)});
 process.env.TICKET_ACTIVE_KEY_ID='fixture';
 await admin.query('DELETE FROM customer_request_buckets WHERE customer_subject=ANY($1::varchar[])',[[owner,customer,other]]);
 const newBusiness=(await admin.query("INSERT INTO business_onboarding(applicant_subject,display_name,status,reviewer_subject,reviewed_at) VALUES($1,'Reporting fixture','approved','simulation-test-admin',now()) RETURNING id",[owner])).rows[0].id;
 await admin.query("INSERT INTO resource_memberships(identity_subject,resource_type,resource_id,role,active) VALUES($1,'business',$2,'owner',true),($3,'business',$2,'staff',true)",[owner,newBusiness,other]);
 const newBranch=(await merchant.createBranch(owner,newBusiness,{name:'Reporting branch'})).id as string;
 const event=(await merchant.createItem(owner,newBusiness,newBranch,{name:'Report tickets',kind:'event',priceMinor:100000,published:true})).id as string;
 const draft=(await merchant.createItem(owner,newBusiness,newBranch,{name:'Report draft',kind:'event',priceMinor:100000,published:false})).id as string;
 const orderProduct=(await merchant.createItem(owner,newBusiness,newBranch,{name:'Report order',kind:'product',priceMinor:50000,published:true})).id as string;
 const service=(await merchant.createItem(owner,newBusiness,newBranch,{name:'Report service',kind:'service',priceMinor:60000,published:true})).id as string;
 const start=new Date(Date.now()+86400000).toISOString(),end=new Date(Date.now()+90000000).toISOString();
 await admin.query('INSERT INTO business_event_config(catalogue_id,business_id,branch_id,starts_at,ends_at,max_guests) VALUES($1,$2,$3,$4,$5,10)',[event,newBusiness,newBranch,start,end]);
 await commerce.inventory(identity(owner),newBusiness,newBranch,event,5);
 const slot=(await merchant.createSlot(owner,newBusiness,newBranch,{catalogueId:service,startsAt:start,endsAt:end,capacity:6})).id as string;
 const ticket=await commerce.hold(identity(customer),{kind:'ticket',sourceId:event,quantity:1,guestName:'Private guest',requestKey:randomUUID()});
 const reservation=await commerce.hold(identity(customer),{kind:'reservation',sourceId:slot,quantity:1,guestName:'Private guest',requestKey:randomUUID()});
 const order=await customers.placeOrder(identity(customer),{branchId:newBranch,requestKey:randomUUID(),items:[{catalogueId:orderProduct,quantity:1,expectedPriceMinor:'50000'}]});
 const payment=await preparations.prepare(identity(customer),order.id,randomUUID());
 await commerce.checkout(identity(customer),payment.paymentIntentId);
 for(const id of [ticket.paymentIntentId,reservation.paymentIntentId,payment.paymentIntentId])await verifyCheckout(id,true);
 const url='/api/v1/businesses/'+newBusiness+'/finance';
 const get=async(subject=owner)=>request(app!.getHttpServer()).get(url).set('Authorization','Bearer '+subject).query({limit:'1',kind:'withdrawals'});
 const first=await get();assert.equal(first.status,200,JSON.stringify(first.body));
 const r=first.body.eventLedger;
 assert.equal(r.monthly.grossMinor,'100000');
 const own=r.events.find((e:{id:string})=>e.id===event),empty=r.events.find((e:{id:string})=>e.id===draft);
 assert.equal(own.grossMinor,'100000');assert.equal(empty.netMinor,'0');
 assert.equal(r.monthly.netMinor,own.netMinor);assert.equal(own.paidMinor,'0');assert.equal(own.eligibleMinor,'0');
 const timing=(await admin.query("SELECT t.eligible_at,t.fulfilled_at,f.settlement_delay_hours FROM payment_terms t JOIN finance_policies f ON f.id=t.policy_id WHERE t.intent_id=$1",[ticket.paymentIntentId])).rows[0];
 assert.equal(timing.fulfilled_at,null);assert.equal(own.nextEligibleAt,null);
 assert.equal(own.estimatedEligibleAt,new Date(Date.parse(end)+timing.settlement_delay_hours*3600000).toISOString());
 assert.equal(first.body.accountMonth.currency,'NGN');
 const actual=(await admin.query(`SELECT coalesce(sum(CASE WHEN j.credit_account_id=a.account_id THEN j.amount_minor ELSE -j.amount_minor END),0)::text AS net
 FROM finance_postings j JOIN finance_account_owners a ON a.account_id IN (j.debit_account_id,j.credit_account_id)
 WHERE a.business_id=$1 AND a.category IN ('merchant_payable','merchant_recoverable')`,[newBusiness])).rows[0].net;
 assert.equal(first.body.accountMonth.netMinor,actual);
 assert.ok(BigInt(actual)>BigInt(own.netMinor));
 assert.ok(!JSON.stringify(r).includes('Private guest'));
 assert.equal((await get(customer)).status,403);assert.equal((await get(other)).status,403);
 await assert.rejects(()=>operations.merchantFinance({...identity(other),accountType:'business'},newBusiness,1,0),{status:403});
 const pending=(await admin.query("INSERT INTO business_onboarding(applicant_subject,display_name,status) VALUES($1,'Reporting pending','pending') RETURNING id",[owner])).rows[0].id;
 await admin.query("INSERT INTO resource_memberships(identity_subject,resource_type,resource_id,role,active) VALUES($1,'business',$2,'owner',true)",[owner,pending]);
 const pendingView=await request(app!.getHttpServer()).get('/api/v1/businesses/'+pending+'/finance').set('Authorization','Bearer '+owner);
 assert.equal(pendingView.status,200,JSON.stringify(pendingView.body));assert.equal(pendingView.body.accountMonth.netMinor,'0');
 assert.equal(pendingView.body.eventLedger.monthly.grossMinor,'0');
 const otherMerchant=await operations.merchantFinance({...identity(owner),accountType:'business'},business,1,0);
 assert.ok(!otherMerchant.eventLedger.events.some(e=>e.id===event));
 // Simulate an exact successful settlement allocation, deliberately containing one event and one service payment.
 // This does not initiate a transfer, and its journal belongs to this disposable merchant only.
 const recipient=(await admin.query("INSERT INTO merchant_recipients(business_id,recipient_code,environment,verified_by,active) VALUES($1,'report-fixture','test',$2,false) RETURNING id",[newBusiness,owner])).rows[0].id;
 const batch=(await admin.query("INSERT INTO settlement_batches(business_id,request_key,recipient_id,recipient_code,environment,payout_fee_bearer,provider_reference,amount_minor,state,created_by) VALUES($1,$2,$3,'report-fixture','test','platform',$4,3000,'succeeded',$5) RETURNING id",[newBusiness,randomUUID(),recipient,randomUUID(),owner])).rows[0].id;
 await ledger.tx(newBusiness,async c=>{
  for(const [id,amount] of [[ticket.paymentIntentId,1000n],[reservation.paymentIntentId,2000n]] as const){
   await c.query('INSERT INTO settlement_items(batch_id,intent_id,amount_minor) VALUES($1,$2,$3)',[batch,id,amount.toString()]);
   await ledger.post(c,batch+':paid:'+id,id,'merchant_payable:'+newBusiness,'gateway_clearing',amount);
  }
 });
 const settled=await get();assert.equal(settled.status,200,JSON.stringify(settled.body));
 assert.equal(settled.body.eventLedger.events.find((e:{id:string})=>e.id===event).paidMinor,'1000');
 assert.equal(settled.body.eventLedger.payouts[0].amountMinor,'1000');
 assert.equal(settled.body.accountMonth.netMinor,actual);
 // A recognized prior-cohort adjustment changes this month's journal income only;
 // its capture date and event gross remain unchanged. Verify Lagos boundary precisely.
 const old=(await admin.query("SELECT (date_trunc('month',now() AT TIME ZONE 'Africa/Lagos') AT TIME ZONE 'Africa/Lagos') - interval '1 second' as dt")).rows[0].dt;
 await ledger.tx(newBusiness,async c=>{
  const debit=await ledger.account(c,'merchant_payable:'+newBusiness),credit=await ledger.account(c,'platform_revenue');
  await c.query('INSERT INTO finance_postings(posting_key,intent_id,debit_account_id,credit_account_id,amount_minor,created_at) VALUES($1,$2,$3,$4,17,$5)',[randomUUID(),ticket.paymentIntentId,debit,credit,old]);
 });
 const boundary=await get();assert.equal(boundary.status,200);
 assert.equal(boundary.body.accountMonth.netMinor,actual);
 assert.equal(boundary.body.eventLedger.events.find((e:{id:string})=>e.id===event).allNetMinor,(BigInt(own.allNetMinor)-17n).toString());
 const second=await commerce.hold(identity(customer),{kind:'ticket',sourceId:event,quantity:1,guestName:'Another guest',requestKey:randomUUID()});
 await verifyCheckout(second.paymentIntentId,true);
 const beforeRefund=await get();assert.equal(beforeRefund.status,200);
 await commerce.cancel(identity(customer),second.id);
 const refunded=await get();assert.equal(refunded.status,200);
 assert.equal(refunded.body.eventLedger.monthly.grossMinor,'200000');
 assert.ok(BigInt(refunded.body.eventLedger.monthly.netMinor)<BigInt(beforeRefund.body.eventLedger.monthly.netMinor));
 assert.equal(refunded.body.eventLedger.events.find((e:{id:string})=>e.id===event).paidMinor,'1000');
});
