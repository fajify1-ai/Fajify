import 'reflect-metadata';
import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {Test} from '@nestjs/testing';
import request from 'supertest';
import type {NestExpressApplication} from '@nestjs/platform-express';
import {DatabaseModule} from '../src/database.module';
import {IdentityModule} from '../src/auth/identity.module';
import {BetterAuthService} from '../src/auth/better-auth.service';
import {AdminOperationsModule} from '../src/admin/admin.module';
import {BusinessModule} from '../src/business/business.module';
import {WebCompletionModule} from '../src/web-completion/module';
import {LocationModule} from '../src/location/location.module';
import {PaymentsModule} from '../src/payments/payments.module';
import {BusinessService} from '../src/business/business.service';
import {FinancialOperations} from '../src/payments/financial-operations.service';
import {CommerceLifecycle} from '../src/payments/commerce-lifecycle.service';
import {PaymentsService} from '../src/payments/payments.service';
import {OrderIntentsService} from '../src/payments/order-intents.service';
import {DATABASE_POOL} from '../src/tokens';
import {setupApi} from '../src/main';
import {assertDisposable} from '../../../packages/database/scripts/disposable-target';

const db=new Pool({connectionString:process.env.FAJI_DATABASE_URL});
const runtime=new Pool({connectionString:process.env.FAJI_RUNTIME_DATABASE_URL});
const password='Synthetic-sales-pause-password-2026!';
type Actor={id:string;token:string};
let app:NestExpressApplication,merchant:Actor,customer:Actor;
const auth=(actor:Actor)=>({Authorization:'Bearer '+actor.token});
const api=()=>request(app.getHttpServer());
let n=1;
const ip=()=>`198.51.100.${n++}`;
const priorFetch=globalThis.fetch;
before(async()=>{
 await assertDisposable(db);await assertDisposable(runtime);
 assert.notEqual(new URL(process.env.FAJI_DATABASE_URL!).username,new URL(process.env.FAJI_RUNTIME_DATABASE_URL!).username);
 Object.assign(process.env,{NODE_ENV:'test',BETTER_AUTH_SECRET:'disposable-business-pause-secret-over-thirty-two',BETTER_AUTH_URL:'http://localhost:3041',FAJI_WEB_ORIGINS:'http://localhost:3000',FAJI_EMAIL_DELIVERY_ENABLED:'false',FAJI_REGISTRATION_ENABLED:'true',FAJI_TRUSTED_PROXY_CIDRS:'127.0.0.1/32',FAJI_PAYMENT_MODE:'simulated',FAJI_VERIFICATION_ENCRYPTION_KEY:'12'.repeat(32),TICKET_SIGNING_KEYS:JSON.stringify({fixture:'4'.repeat(64)}),TICKET_ACTIVE_KEY_ID:'fixture'});
 delete process.env.PAYSTACK_SECRET_KEY;delete process.env.FAJI_BUSINESS_FCM_SERVICE_ACCOUNT;
 globalThis.fetch=async()=>{throw new Error('Unexpected external provider in disposable fixture');};
 const module=await Test.createTestingModule({imports:[DatabaseModule,IdentityModule,WebCompletionModule,AdminOperationsModule,BusinessModule,LocationModule,PaymentsModule]}).overrideProvider(DATABASE_POOL).useValue(runtime).compile();
 app=module.createNestApplication<NestExpressApplication>({bodyParser:false});
 app.use('/api/auth',(req:import('express').Request,res:import('express').Response,next:import('express').NextFunction)=>{
  if(req.originalUrl.startsWith('/api/auth/faji/'))return next();
  return module.get(BetterAuthService).handle(req,res).catch(next);
 });
 app.useBodyParser('json');setupApi(app);await app.init();
 async function signup(accountType:'business'|'customer'){
  const result=await api().post('/api/auth/sign-up/email').set('x-faji-client-ip',ip()).send({name:'Synthetic fixture',email:`${randomUUID()}@example.test`,password,termsAccepted:true,accountType}).expect(200);
  return {id:result.body.user.id,token:result.body.token};
 }
 merchant=await signup('business');customer=await signup('customer');
});
after(async()=>{globalThis.fetch=priorFetch;if(app)await app.close();else await runtime.end();await db.end();});
function totp(uri:string){
 const secret=new URL(uri).searchParams.get('secret')!;
 const bits=[...secret.replace(/=+$/,'')].map(c=>'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5,'0')).join('');
 const key=Buffer.from(bits.match(/.{8}/g)!.map(b=>parseInt(b,2))),counter=Buffer.alloc(8);
 counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
 const h=createHmac('sha1',key).update(counter).digest();
 return String((h.readUInt32BE(h[19]&15)&0x7fffffff)%1000000).padStart(6,'0');
}
async function admin(scopes:string[],mfa:boolean){
 const id=randomUUID(),email=id+'@example.test',hash=await app.get(BetterAuthService).hashStaffPassword(password);
 await db.query("INSERT INTO auth_user(id,name,email,email_verified,account_type) VALUES($1,'Synthetic staff',$2,true,'admin')",[id,email]);
 await db.query("INSERT INTO auth_account(id,account_id,provider_id,user_id,password) VALUES($1,$2,'credential',$2,$3)",[randomUUID(),id,hash]);
 await db.query("INSERT INTO application_roles(identity_subject,role) VALUES($1,'platform-admin')",[id]);
 for(const scope of scopes)await db.query('INSERT INTO admin_scope_grants(identity_subject,scope,granted_by) VALUES($1,$2,$3)',[id,scope,'disposable-operator']);
 const post=(path:string)=>api().post('/api/auth/'+path).set('x-faji-client-ip',ip());
 const login=await post('sign-in/email').set('x-faji-auth-audience','admin').send({email,password}).expect(200);
 let actor={id,token:login.body.token};
 if(mfa){
  const factor=await post('two-factor/enable').set(auth(actor)).send({password}).expect(200);
  const verified=await post('two-factor/verify-totp').set(auth(actor)).send({code:totp(factor.body.totpURI)}).expect(200);
  actor={id,token:verified.headers['set-auth-token']??verified.body.token};
  await post('faji/step-up').set(auth(actor)).send({password,backupCode:factor.body.backupCodes[0]}).expect(201);
 }else await post('faji/step-up').set(auth(actor)).send({password}).expect(201);
 return actor;
}

test('business pause blocks new sales and unpaid checkout but honors issued tickets, paid orders and moves; restoration preserves branch restrictions',async()=>{
 const service=app.get(BusinessService),payments=app.get(PaymentsService);
 const member=async(name:string)=>{
  const id=(await db.query("INSERT INTO business_onboarding(applicant_subject,display_name,status,reviewer_subject,reviewed_at) VALUES($1,$2,'approved','synthetic-reviewer',now()) RETURNING id",[merchant.id,name])).rows[0].id;
  await db.query("INSERT INTO resource_memberships(identity_subject,resource_type,resource_id,role,active) VALUES($1,'business',$2,'owner',true)",[merchant.id,id]);
  const branch=(await service.createBranch(merchant.id,id,{name:name+' branch'})).id as string;
  const product=(await service.createItem(merchant.id,id,branch,{name:name+' product',kind:'product',priceMinor:12345,published:true})).id as string;
  return {id,branch,product};
 };
 const business=await member('Pause fixture'),control=await member('Control fixture');
 const restricted=(await service.createBranch(merchant.id,business.id,{name:'Earlier restricted branch'})).id as string;
 const reviewer=await admin(['governance.read','governance.write'],true),readOnly=await admin(['governance.read'],false),passwordOnly=await admin(['governance.read','governance.write'],false);
 const root='/api/v1',path=root+'/admin/directory/businesses/'+business.id+'/suspension';
 const preview=()=>api().get(path).set(auth(reviewer)).expect(200);
 const decide=(body:unknown,actor=reviewer)=>api().post(path).set(auth(actor)).send(body);
 const command=(p:string,suspended:boolean)=>({suspended,preview:p,reason:'Synthetic sales pause impact reviewed',requestKey:randomUUID()});
 await api().post(root+'/admin/governance/branches/'+restricted+'/restriction').set(auth(reviewer)).send({restricted:true,reason:'Synthetic earlier restriction',requestKey:randomUUID()}).expect(200);

 const starts=new Date(Date.now()+86400000).toISOString(),ends=new Date(Date.now()+90000000).toISOString();
 const sku=async(kind:'event'|'service',name:string)=>(await service.createItem(merchant.id,business.id,business.branch,{name,kind,priceMinor:20000,published:true})).id as string;
 const event=await sku('event','Existing ticket event'),table=await sku('service','Confirmed seating');
 const finance=app.get(FinancialOperations);
 const policy={commissionBps:1000,gatewayFeeBearer:'platform' as const,payoutFeeBearer:'platform' as const,settlementDelayHours:0,refundWindowHours:0,cancellationCutoffMinutes:0,holdMinutes:1};
 await finance.policy('synthetic-finance',business.id,policy);
 const eventStart=Date.now()+70000;
 await db.query('INSERT INTO business_event_config(catalogue_id,business_id,branch_id,starts_at,ends_at,max_guests) VALUES($1,$2,$3,$4,$5,10)',[event,business.id,business.branch,new Date(eventStart),new Date(eventStart+3600000)]);
 const businessPath=root+'/businesses/'+business.id+'/branches/'+business.branch;
 await api().post(businessPath+'/events/'+event+'/inventory').set(auth(merchant)).send({capacity:6}).expect(200);
 const slot=async(days:number)=>(await service.createSlot(merchant.id,business.id,business.branch,{catalogueId:table,capacity:6,startsAt:new Date(Date.parse(starts)+days*86400000).toISOString(),endsAt:new Date(Date.parse(ends)+days*86400000).toISOString()})).id as string;
 const firstSlot=await slot(0),secondSlot=await slot(1);
 const hold=async(kind:'ticket'|'reservation',sourceId:string)=>(await api().post(root+'/customer/paid-holds').set(auth(customer)).send({kind,sourceId,quantity:1,guestName:'Fixture guest',requestKey:randomUUID()}).expect(200)).body;
 const checkout=(id:string)=>api().post(root+'/customer/payments/'+id+'/checkout').set(auth(customer)).send({});
 async function pay(id:string){await checkout(id).expect(200);await payments.simulate('simulation-admin',id,'succeeded');}
 const ticket=await hold('ticket',event);await pay(ticket.paymentIntentId);
 // Keep the other test commitments unexpired during the real admission window.
 await finance.policy('synthetic-finance',business.id,{...policy,holdMinutes:10});
 const booking=await hold('reservation',firstSlot);await pay(booking.paymentIntentId);
 const identity=await app.get(BetterAuthService).verifyHeaders(new Headers(auth(customer)));
 const pending=await hold('reservation',secondSlot);
 // Prepare a synthetic checkout but do not run auto-capture, simulating a pending payment.
 await app.get(CommerceLifecycle).checkout(identity,pending.paymentIntentId);
 // Keep an existing paid order for an actual merchant status transition.
 const order=(await api().post(root+'/customer/orders').set(auth(customer)).send({branchId:business.branch,requestKey:randomUUID(),items:[{catalogueId:business.product,quantity:1,expectedPriceMinor:'12345'}]}).expect(201)).body;
 const prepared=await app.get(OrderIntentsService).prepare(identity,order.id,randomUUID());await pay(prepared.paymentIntentId);
 await api().get(root+'/discovery/offerings/'+business.product).expect(200);
 const initial=(await preview()).body;
 assert.equal(initial.branches,2);assert.equal(initial.activeBranches,1);assert.equal(initial.issuedTickets,1);assert.equal(initial.openOrders,1);assert.equal(initial.unpaidHolds,1);
 await api().get(path).set(auth(readOnly)).expect(403);
 await decide(command(initial.preview,true),readOnly).expect(403);
 await decide(command(initial.preview,true),passwordOnly).expect(403);
 await decide({...command(initial.preview,true),reason:'short'}).expect(400);
 const another=(await api().post(root+'/customer/orders').set(auth(customer)).send({branchId:business.branch,requestKey:randomUUID(),items:[{catalogueId:business.product,quantity:1,expectedPriceMinor:'12345'}]}).expect(201)).body;
 await decide(command(initial.preview,true)).expect(409);
 const pause=command((await preview()).body.preview,true);
 assert.deepEqual((await decide(pause).expect(200)).body,{changed:true,suspended:true});
 assert.deepEqual((await decide(pause).expect(200)).body,{changed:true,suspended:true});
 assert.equal((await db.query("SELECT status,admin_suspended FROM business_onboarding WHERE id=$1",[business.id])).rows[0].status,'approved');
 const directory=await api().get(root+'/admin/directory/businesses').set(auth(readOnly)).query({status:'suspended'}).expect(200);
 assert.deepEqual(directory.body.items.map((row:{id:string})=>row.id),[business.id]);assert.equal(directory.body.totals.suspended,1);
 await api().get(root+'/discovery/offerings/'+business.product).expect(404);
 await api().get(root+'/discovery/venues/'+business.branch).expect(404);
 await api().get(root+'/discovery/offerings/'+control.product).expect(200);
 const refused=await api().post(root+'/customer/paid-holds').set(auth(customer)).send({kind:'reservation',sourceId:secondSlot,quantity:1,guestName:'New guest',requestKey:randomUUID()});
 assert.equal(refused.status,409);
 const newOrder=await api().post(root+'/customer/orders').set(auth(customer)).send({branchId:business.branch,requestKey:randomUUID(),items:[{catalogueId:business.product,quantity:1,expectedPriceMinor:'12345'}]});
 assert.equal(newOrder.status,409);
 await assert.rejects(app.get(OrderIntentsService).prepare(identity,another.id,randomUUID()),{status:409});
 await checkout(pending.paymentIntentId).expect(409);
 await assert.rejects(payments.simulate('simulation-admin',pending.paymentIntentId,'succeeded'),{status:409});
 assert.equal((await db.query('SELECT 1 FROM payment_receipts WHERE intent_id=$1',[pending.paymentIntentId])).rowCount,0);
 assert.equal((await db.query('SELECT status FROM paid_holds WHERE id=$1',[pending.id])).rows[0].status,'held');
 // The retained schema also denies direct simulated receipt insertion (e.g. an
 // old API image that lacks the newer eligibility check).
 await assert.rejects(runtime.query(`INSERT INTO payment_receipts(intent_id,provider_transaction_id,payload_sha256,evidence_source,verification_actor)
  VALUES($1,$2,repeat('a',64),'simulation','synthetic-rollback')`,[pending.paymentIntentId,'fixture-'+randomUUID()]),{message:'BUSINESS_SALES_PAUSED'});
 // Direct runtime DB writers and the manual merchant order path cannot create new commitments.
 await assert.rejects(runtime.query("INSERT INTO business_orders(business_id,branch_id,customer_subject,total_minor,currency) VALUES($1,$2,$3,0,'NGN')",[business.id,business.branch,customer.id]),{message:'BUSINESS_SALES_PAUSED'});
 await api().post(businessPath+'/orders').set(auth(merchant)).send({customerSubject:'synthetic-walk-in',requestKey:randomUUID(),items:[{catalogueId:business.product,quantity:1}]}).expect(409);
 // Another business still accepts new orders, even for the same merchant.
 await api().post(root+'/customer/orders').set(auth(customer)).send({branchId:control.branch,requestKey:randomUUID(),items:[{catalogueId:control.product,quantity:1,expectedPriceMinor:'12345'}]}).expect(201);
 // The real merchant API advances a paid order; the actual customer API can move an existing confirmed seat.
 await api().patch(businessPath+'/orders/'+order.id+'/status').set(auth(merchant)).send({status:'accepted'}).expect(200);
 await api().post(root+'/customer/paid-holds/'+booking.id+'/reschedule').set(auth(customer)).send({availabilityId:secondSlot}).expect(200);
 // Wait for the real event window; don't bypass immutable committed schedules.
 await new Promise(resolve=>setTimeout(resolve,Math.max(0,eventStart-Date.now()+100)));
 const ticketId=(await db.query('SELECT id FROM issued_tickets WHERE hold_id=$1',[ticket.id])).rows[0].id;
 assert.deepEqual((await api().post(businessPath+'/tickets/check-in').set(auth(merchant)).send({id:ticketId}).expect(200)).body,{id:ticketId,status:'redeemed'});
 await api().post(businessPath+'/tickets/check-in').set(auth(merchant)).send({id:ticketId}).expect(409);
 const restored=command((await preview()).body.preview,false);
 assert.deepEqual((await decide(restored).expect(200)).body,{changed:true,suspended:false});
 await api().get(root+'/discovery/offerings/'+business.product).expect(200);
 assert.equal((await db.query('SELECT active FROM business_branches WHERE id=$1',[restricted])).rows[0].active,false);
 assert.equal((await db.query("SELECT restricted FROM admin_marketplace_restrictions WHERE resource_type='branch' AND resource_id=$1",[restricted])).rows[0].restricted,true);
 await payments.simulate('simulation-admin',pending.paymentIntentId,'succeeded');
 await payments.simulate('simulation-admin',pending.paymentIntentId,'succeeded');
 assert.equal((await db.query('SELECT 1 FROM payment_receipts WHERE intent_id=$1',[pending.paymentIntentId])).rowCount,1);
 assert.equal((await db.query('SELECT status FROM paid_holds WHERE id=$1',[pending.id])).rows[0].status,'confirmed');
 const audits=(await db.query("SELECT operation,reason FROM admin_action_events WHERE resource_id=$1 AND operation IN ('business.sales_suspend','business.sales_restore') ORDER BY occurred_at",[business.id])).rows;
 assert.deepEqual(audits,[{operation:'business.sales_suspend',reason:pause.reason},{operation:'business.sales_restore',reason:restored.reason}]);
});
