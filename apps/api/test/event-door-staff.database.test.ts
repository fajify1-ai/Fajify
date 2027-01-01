import 'reflect-metadata';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {VersioningType} from '@nestjs/common';
import {Test} from '@nestjs/testing';
import request from 'supertest';
import {assertDisposable} from '../../../packages/database/scripts/disposable-target';
import {applyMigrations} from '../../../packages/database/scripts/migrate';
import {grantM5Runtime} from '../../../packages/database/scripts/grant-m5-runtime';
import {grantEventDoorRuntime} from '../../../packages/database/scripts/grant-event-door-runtime';
import {IdentityGuard} from '../src/auth/identity.guard';
import {AccountGuard} from '../src/auth/account.guard';
import {IDENTITY_VERIFIER,type VerifiedIdentity} from '../src/auth/identity.types';
import {AccessService} from '../src/auth/access.service';
import {SessionController} from '../src/auth/session.controller';
import {PrivilegedGuard} from '../src/auth/privileged.guard';
import {CustomerService} from '../src/customer/customer.service';
import {CustomerWriteGuard} from '../src/customer/customer-write.guard';
import {BusinessService} from '../src/business/business.service';
import {FinanceLedger} from '../src/payments/finance-ledger.service';
import {CommerceLifecycle} from '../src/payments/commerce-lifecycle.service';
import {configureClass,createPromo} from '../src/payments/ticket-commerce';
import {FinancialOperations} from '../src/payments/financial-operations.service';
import {PaymentsService} from '../src/payments/payments.service';
import {PaystackGateway} from '../src/payments/paystack.gateway';
import {M5MerchantController} from '../src/payments/m5-lifecycle.controller';
import {DATABASE_POOL} from '../src/tokens';

test('Event door grants authorize only one event; expiry, revoke and races are enforced by the API',async()=>{
 assert.match(process.env.FAJI_DISPOSABLE_DATABASE??'',/^fajify_m[35]_test_[a-z0-9_]+$/);
 assert.ok(process.env.FAJI_DATABASE_URL);assert.ok(process.env.FAJI_RUNTIME_DATABASE_URL);
 const adminUrl=new URL(process.env.FAJI_DATABASE_URL),runtimeUrl=new URL(process.env.FAJI_RUNTIME_DATABASE_URL);
 assert.equal(runtimeUrl.host,adminUrl.host);assert.equal(runtimeUrl.pathname,adminUrl.pathname);assert.notEqual(runtimeUrl.username,adminUrl.username);
 const admin=new Pool({connectionString:adminUrl.toString(),max:3}),runtime=new Pool({connectionString:runtimeUrl.toString(),max:8});
 const fetchBefore=globalThis.fetch,oldMode=process.env.FAJI_PAYMENT_MODE,oldKeys=process.env.TICKET_SIGNING_KEYS,oldActive=process.env.TICKET_ACTIVE_KEY_ID;
 const suffix=randomUUID(),owner='door-owner-'+suffix,door='door-only-'+suffix,outsider='door-other-'+suffix,customer='door-buyer-'+suffix;
 const email=(subject:string)=>subject+'@example.invalid';
 const identity=(subject:string):VerifiedIdentity=>({subject,issuer:'https://fixture.invalid',audience:['faji-api'],roles:[],accountType:subject===customer?'customer':'business',
  issuedAt:Math.floor(Date.now()/1000)-1,expiresAt:Math.floor(Date.now()/1000)+3600,sessionId:subject});
 const access=new AccessService(runtime),customers=new CustomerService(runtime),ledger=new FinanceLedger(runtime),commerce=new CommerceLifecycle(ledger,customers);
 const gateway=new PaystackGateway(),finance=new FinancialOperations(ledger,commerce,gateway),payments=new PaymentsService(runtime,gateway,commerce,finance),merchant=new BusinessService(runtime,access);
 try{
  await assertDisposable(admin);await assertDisposable(runtime);await applyMigrations(admin);await grantM5Runtime(admin,runtimeUrl.toString());await grantEventDoorRuntime(admin,runtimeUrl.toString());
  globalThis.fetch=async()=>{throw new Error('Unexpected provider network access');};process.env.FAJI_PAYMENT_MODE='simulated';
  process.env.TICKET_SIGNING_KEYS=JSON.stringify({fixture:'4'.repeat(64)});process.env.TICKET_ACTIVE_KEY_ID='fixture';
  for(const subject of [owner,door,outsider,customer]){
   const type=subject===customer?'customer':'business';
   await admin.query("INSERT INTO auth_user(id,name,email,email_verified,account_type) VALUES($1,'Fixture',$2,true,$3)",[subject,email(subject),type]);
   await admin.query('INSERT INTO account_access(identity_subject,account_type,suspended) VALUES($1,$2,false) ON CONFLICT(identity_subject) DO UPDATE SET account_type=EXCLUDED.account_type,suspended=false',[subject,type]);
   await admin.query('INSERT INTO user_profiles(identity_subject,suspended) VALUES($1,false) ON CONFLICT(identity_subject) DO UPDATE SET suspended=false',[subject]);
  }
  const business=(await admin.query("INSERT INTO business_onboarding(applicant_subject,display_name,status,reviewer_subject,reviewed_at) VALUES($1,'Door test business','approved','fixture-admin',now()) RETURNING id",[owner])).rows[0].id;
  await admin.query("INSERT INTO resource_memberships(identity_subject,resource_type,resource_id,role,active) VALUES($1,'business',$2,'owner',true)",[owner,business]);
  const branch=(await merchant.createBranch(owner,business,{name:'Lagos event branch'})).id as string;
  await admin.query('UPDATE business_branches SET ticket_venue_capacity=10 WHERE id=$1',[branch]);
  const event=async(name:string,tiered=false)=>{
   const id=(await merchant.createItem(owner,business,branch,{kind:'event',name,priceMinor:30000,published:true})).id as string;
   await admin.query("INSERT INTO business_event_config(catalogue_id,business_id,branch_id,starts_at,ends_at,max_guests) VALUES($1,$2,$3,now()+interval '1 day',now()+interval '2 days',10)",[id,business,branch]);
   await commerce.inventory(identity(owner),business,branch,id,6);
   const selection=tiered?await ledger.tx(business,async c=>{
    const tier=await configureClass(c,id,10,{name:'VIP',priceMinor:'50000',capacity:6});
    await createPromo(c,business,branch,{code:'DOORPG10',discountKind:'percent',discountValue:'10',expiresAt:new Date(Date.now()+600000).toISOString(),usageLimit:2,perPersonLimit:1,eventIds:[id]});
    return {ticketClassId:tier.id,promoCode:'DOORPG10',expectedAmountMinor:'135000'};
   }):{};
   const hold=await commerce.hold(identity(customer),{kind:'ticket',sourceId:id,quantity:3,guestName:'Synthetic guest',requestKey:randomUUID(),...selection});
   if(tiered){assert.equal(hold.amountMinor,'135000');assert.equal(hold.ticketClassName,'VIP');}
   await commerce.checkout(identity(customer),hold.paymentIntentId);await payments.simulate('fixture-admin',hold.paymentIntentId,'succeeded');
   const tickets=(await commerce.tickets(customer,50,0)).filter(t=>t.holdId===hold.id);
   assert.equal(tickets.length,3);if(tiered)assert.ok(tickets.every(ticket=>ticket.ticketClassName==='VIP'));
   return {id,tickets};
  };
  const first=await event('First event',true),second=await event('Second event');
  // Disposable fixture only; no production clock bypass. Restore trigger before commit.
  const fixtureDb=await admin.connect();
  try{await fixtureDb.query('BEGIN');await fixtureDb.query('ALTER TABLE business_event_config DISABLE TRIGGER business_event_inventory_guard');
   await fixtureDb.query("UPDATE business_event_config SET starts_at=now()-interval '1 hour',ends_at=now()+interval '1 hour' WHERE catalogue_id=ANY($1::uuid[])",[[first.id,second.id]]);
   await fixtureDb.query('ALTER TABLE business_event_config ENABLE TRIGGER business_event_inventory_guard');await fixtureDb.query('COMMIT');
  }catch(e){await fixtureDb.query('ROLLBACK');throw e;}finally{fixtureDb.release();}
  const service=(await merchant.createItem(owner,business,branch,{kind:'service',name:'Restaurant table',priceMinor:30000,published:true})).id as string;
  const slot=(await merchant.createSlot(owner,business,branch,{catalogueId:service,capacity:2,startsAt:new Date(Date.now()+1200000).toISOString(),endsAt:new Date(Date.now()+3600000).toISOString()})).id;
  const reservation=await commerce.hold(identity(customer),{kind:'reservation',sourceId:String(slot),quantity:1,guestName:'Synthetic guest',requestKey:randomUUID()});
  await commerce.checkout(identity(customer),reservation.paymentIntentId);await payments.simulate('fixture-admin',reservation.paymentIntentId,'succeeded');
  const reservationId=(await admin.query('SELECT reservation_id FROM paid_holds WHERE id=$1',[reservation.id])).rows[0].reservation_id;
  const app=await Test.createTestingModule({controllers:[M5MerchantController,SessionController],providers:[
   IdentityGuard,AccountGuard,CustomerWriteGuard,PrivilegedGuard,
   {provide:IDENTITY_VERIFIER,useValue:{verifyAccessToken:async(subject:string)=>[owner,door,outsider,customer].includes(subject)?identity(subject):null}},
   {provide:DATABASE_POOL,useValue:runtime},{provide:AccessService,useValue:access},
   {provide:CommerceLifecycle,useValue:commerce},{provide:FinancialOperations,useValue:finance},
  ]}).compile();
  const nest=app.createNestApplication();nest.setGlobalPrefix('api');nest.enableVersioning({type:VersioningType.URI});await nest.init();
  try{
   const http=request(nest.getHttpServer()),path='/api/v1/businesses/'+business+'/branches/'+branch,grantPath=path+'/events/'+first.id+'/door-staff';
   const grantInput={email:email(door),startsAt:new Date(Date.now()-1000).toISOString(),endsAt:new Date(Date.now()+600000).toISOString()};
   const grant=await http.post(grantPath).set('Authorization','Bearer '+owner).send(grantInput).expect(200);
   assert.ok(grant.body.id);
   await http.post(grantPath).set('Authorization','Bearer '+owner).send(grantInput).expect(409);
   await http.post(grantPath).set('Authorization','Bearer '+outsider).send(grantInput).expect(403);
   await http.get(grantPath).set('Authorization','Bearer '+door).expect(403);
   await http.get('/api/v1/businesses/'+business+'/finance').set('Authorization','Bearer '+door).expect(403);
   const me=await http.get('/api/v1/auth/me').set('Authorization','Bearer '+door).expect(200);
   assert.deepEqual(me.body.memberships,[]);assert.equal(me.body.doorEvents.length,1);assert.equal(me.body.doorEvents[0].eventId,first.id);
   const scan=(subject:string,id:string,eventId?:string)=>http.post(path+'/tickets/check-in').set('Authorization','Bearer '+subject).send({id,...(eventId?{eventId}:{})});
   await scan(door,first.tickets[0].id).expect(403);
   await scan(door,second.tickets[0].id,second.id).expect(403);
   await scan(door,second.tickets[0].id,first.id).expect(404);
   await scan(door,reservationId,first.id).expect(404);
   await scan(owner,second.tickets[0].id,first.id).expect(404);
   await http.post(path+'/tickets/redemption').set('Authorization','Bearer '+door).send({token:second.tickets[0].qrToken,eventId:first.id}).expect(404);
   const same=await Promise.all([scan(door,first.tickets[0].id,first.id),http.post(path+'/tickets/redemption').set('Authorization','Bearer '+door).send({token:first.tickets[0].qrToken,eventId:first.id})]);
   assert.deepEqual(same.map(v=>v.status).sort(),[200,409]);
   assert.equal((await admin.query('SELECT redeemed_by FROM issued_tickets WHERE id=$1',[first.tickets[0].id])).rows[0].redeemed_by,door);
   // Owner retains legacy general admission and confirmed reservation handling.
   await scan(owner,second.tickets[0].id).expect(200);
   await scan(owner,reservationId).expect(200);
   await http.post(grantPath+'/revoke').set('Authorization','Bearer '+door).send({grantId:grant.body.id}).expect(403);
   await http.post(grantPath+'/revoke').set('Authorization','Bearer '+owner).send({grantId:grant.body.id}).expect(200);
   await scan(door,first.tickets[1].id,first.id).expect(403);
   const meAfter=await http.get('/api/v1/auth/me').set('Authorization','Bearer '+door).expect(200);assert.equal(meAfter.body.doorEvents.length,0);
   await http.post(grantPath).set('Authorization','Bearer '+owner).send({...grantInput,startsAt:new Date(Date.now()+600000).toISOString()}).expect(400);
   const scheduled=await http.post(grantPath).set('Authorization','Bearer '+owner).send({...grantInput,startsAt:new Date(Date.now()+60000).toISOString()}).expect(200);
   await scan(door,first.tickets[1].id,first.id).expect(403);
   await http.post(grantPath+'/revoke').set('Authorization','Bearer '+owner).send({grantId:scheduled.body.id}).expect(200);
   const expiry=new Date(Date.now()+2200).toISOString();
   await http.post(grantPath).set('Authorization','Bearer '+owner).send({...grantInput,endsAt:expiry}).expect(200);
   // Hold the same business lock across the expiry boundary. The admission must
   // use real wall-clock expiry after obtaining the lock, not BEGIN's timestamp.
   const lock=await admin.connect();try{
    await lock.query('BEGIN');await ledger.lock(lock,business);
    const pending=scan(door,first.tickets[2].id,first.id).then(r=>r);
    await new Promise(resolve=>setTimeout(resolve,Math.max(0,Date.parse(expiry)-Date.now()+100)));
    await lock.query('COMMIT');assert.equal((await pending).status,403);
   }finally{lock.release();}
   const untouched=await admin.query('SELECT state FROM issued_tickets WHERE id=$1',[first.tickets[2].id]);assert.equal(untouched.rows[0].state,'issued');
   await assert.rejects(runtime.query('UPDATE event_door_staff SET ends_at=now()'),{code:'42501'});
   await assert.rejects(runtime.query('DELETE FROM event_door_staff'),{code:'42501'});
  }finally{await nest.close();}
 }finally{
  globalThis.fetch=fetchBefore;
  for(const [key,value] of Object.entries({FAJI_PAYMENT_MODE:oldMode,TICKET_SIGNING_KEYS:oldKeys,TICKET_ACTIVE_KEY_ID:oldActive})){if(value===undefined)delete process.env[key];else process.env[key]=value;}
  await Promise.all([admin.end(),runtime.end()]);
 }
});
