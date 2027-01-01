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
import {FinancialOperations} from '../src/payments/financial-operations.service';
import {PaystackGateway} from '../src/payments/paystack.gateway';
import {CustomRolesController} from '../src/business/custom-roles.controller';
import {CustomRolesService} from '../src/business/custom-roles.service';
import {requireCustomPermission} from '../src/business/custom-role-policy';
import {M5MerchantController} from '../src/payments/m5-lifecycle.controller';
import {DATABASE_POOL} from '../src/tokens';

test('Custom merchant grants enforce granular tenant-scoped access and transaction-time revocation',async()=>{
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
 const gateway=new PaystackGateway(),finance=new FinancialOperations(ledger,commerce,gateway),merchant=new BusinessService(runtime,access);
 try{
  await assertDisposable(admin);await assertDisposable(runtime);await applyMigrations(admin);await grantM5Runtime(admin,runtimeUrl.toString());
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
  const second=(await merchant.createBranch(owner,business,{name:'Other branch'})).id as string;
  const roles=new CustomRolesService(runtime);
  const draft=(await merchant.createItem(owner,business,branch,{kind:'service',name:'Draft item',priceMinor:100,published:false})).id as string;
  const live=(await merchant.createItem(owner,business,branch,{kind:'service',name:'Published item',priceMinor:100,published:true})).id as string;
  const slot=(await merchant.createSlot(owner,business,branch,{catalogueId:live,capacity:3,startsAt:new Date(Date.now()+1200000).toISOString(),endsAt:new Date(Date.now()+3600000).toISOString()})).id as string;
  const reservation=(await merchant.reserve(owner,business,branch,{availabilityId:slot,customerSubject:customer,guests:2})).id as string;
  const order=(await merchant.placeOrder(owner,business,branch,{customerSubject:customer,customerName:'Synthetic walk-in',items:[{catalogueId:live,quantity:2}]})).id as string;
  const app=await Test.createTestingModule({controllers:[M5MerchantController,SessionController,CustomRolesController],providers:[
   IdentityGuard,AccountGuard,CustomerWriteGuard,PrivilegedGuard,
   {provide:IDENTITY_VERIFIER,useValue:{verifyAccessToken:async(subject:string)=>[owner,door,outsider,customer].includes(subject)?identity(subject):null}},
   {provide:DATABASE_POOL,useValue:runtime},{provide:AccessService,useValue:access},{provide:BusinessService,useValue:merchant},{provide:CustomRolesService,useValue:roles},
   {provide:CommerceLifecycle,useValue:commerce},{provide:FinancialOperations,useValue:finance},
  ]}).compile();
  const nest=app.createNestApplication();nest.setGlobalPrefix('api');nest.enableVersioning({type:VersioningType.URI});await nest.init();
  try{
   const http=request(nest.getHttpServer()),root='/api/v1/businesses/'+business,work=root+'/branches/'+branch+'/custom-work',auth=(subject:string)=>'Bearer '+subject;
   const create={name:'Catalogue editor',permissions:['catalogue.manage','events.read']};
   await http.post(root+'/custom-roles').set('Authorization',auth(door)).send(create).expect(403);
   await http.post(root+'/custom-roles').set('Authorization',auth(owner)).send({...create,permissions:['finance.withdraw']}).expect(400);
   const role=(await http.post(root+'/custom-roles').set('Authorization',auth(owner)).send(create).expect(200)).body;
   await http.post(root+'/custom-roles').set('Authorization',auth(owner)).send(create).expect(409);
   const grantInput={roleId:role.id,branchId:branch,email:email(door)};
   await http.post(root+'/custom-grants').set('Authorization',auth(owner)).send({...grantInput,email:email(owner)}).expect(400);
   const grant=(await http.post(root+'/custom-grants').set('Authorization',auth(owner)).send(grantInput).expect(200)).body;
   await http.post(root+'/custom-grants').set('Authorization',auth(owner)).send(grantInput).expect(409);
   const me=(await http.get('/api/v1/auth/me').set('Authorization',auth(door)).expect(200)).body;
   assert.deepEqual(me.memberships,[]);assert.deepEqual(me.doorEvents,[]);assert.equal(me.merchantAssignments[0].grantId,grant.id);
   await http.get(root+'/finance').set('Authorization',auth(door)).expect(403);
   await http.get(work+'/orders').set('Authorization',auth(door)).expect(403);
   await http.get(root+'/branches/'+second+'/custom-work/catalogue').set('Authorization',auth(door)).expect(403);
   await http.get(work+'/catalogue').set('Authorization',auth(outsider)).expect(403);
   assert.equal((await http.get(work+'/catalogue').set('Authorization',auth(door)).expect(200)).body.items.length,2);
   await http.get(work+'/events').set('Authorization',auth(door)).expect(200);
   await http.patch(work+'/catalogue/'+draft+'/name').set('Authorization',auth(door)).send({name:'Renamed draft'}).expect(200);
   await http.patch(work+'/catalogue/'+live+'/name').set('Authorization',auth(door)).send({name:'No bypass'}).expect(409);
   await http.patch(work+'/catalogue/'+draft+'/name').set('Authorization',auth(door)).send({name:'No bypass',published:true}).expect(400);
   const operations={name:role.name,permissions:['bookings.manage','orders.manage'],version:role.version};
   const operationRole=(await http.patch(root+'/custom-roles/'+role.id).set('Authorization',auth(owner)).send(operations).expect(200)).body;
   assert.ok((await http.get(work+'/bookings').set('Authorization',auth(door)).expect(200)).body.items.some((r:{id:string})=>r.id===reservation));
   assert.ok((await http.get(work+'/orders').set('Authorization',auth(door)).expect(200)).body.items.some((r:{id:string})=>r.id===order));
   await http.patch(work+'/bookings/'+reservation+'/status').set('Authorization',auth(door)).send({status:'cancelled'}).expect(400);
   await http.patch(work+'/bookings/'+reservation+'/status').set('Authorization',auth(door)).send({status:'completed'}).expect(409);
   await http.patch(work+'/bookings/'+reservation+'/status').set('Authorization',auth(door)).send({status:'checked_in'}).expect(200);
   await http.patch(work+'/bookings/'+reservation+'/status').set('Authorization',auth(door)).send({status:'completed'}).expect(200);
   await http.patch(work+'/orders/'+order+'/status').set('Authorization',auth(door)).send({status:'cancelled'}).expect(400);
   await http.patch(work+'/orders/'+order+'/status').set('Authorization',auth(door)).send({status:'fulfilled'}).expect(409);
   for(const status of ['accepted','preparing','ready','fulfilled'])await http.patch(work+'/orders/'+order+'/status').set('Authorization',auth(door)).send({status}).expect(200);
   const update={name:role.name,permissions:['bookings.read','orders.read'],version:operationRole.version};
   await http.patch(root+'/custom-roles/'+role.id).set('Authorization',auth(owner)).send(update).expect(200);
   await http.patch(root+'/custom-roles/'+role.id).set('Authorization',auth(owner)).send(update).expect(409);
   await http.get(work+'/catalogue').set('Authorization',auth(door)).expect(403);
   await http.get(work+'/bookings').set('Authorization',auth(door)).expect(200);
   await http.get(work+'/orders').set('Authorization',auth(door)).expect(200);
   await http.patch(work+'/bookings/'+randomUUID()+'/status').set('Authorization',auth(door)).send({status:'checked_in'}).expect(403);
   const locked=await runtime.connect();
   try{
    await locked.query('BEGIN');await requireCustomPermission(locked,door,business,branch,'orders.read');
    let finished=false;const revocation=roles.revoke(owner,business,grant.id).then(()=>{finished=true;});
    await new Promise(resolve=>setTimeout(resolve,100));assert.equal(finished,false);
    await locked.query('COMMIT');await revocation;
   }finally{await locked.query('ROLLBACK');locked.release();}
   await http.get(work+'/orders').set('Authorization',auth(door)).expect(403);
   const expiry=new Date(Date.now()+1500).toISOString();
   await http.post(root+'/custom-grants').set('Authorization',auth(owner)).send({...grantInput,expiresAt:expiry}).expect(200);
   await new Promise(resolve=>setTimeout(resolve,1700));
   await http.get(work+'/orders').set('Authorization',auth(door)).expect(403);
   await http.post(root+'/custom-roles/'+role.id+'/archive').set('Authorization',auth(owner)).send({version:role.version+2}).expect(200);
   await http.get(work+'/orders').set('Authorization',auth(door)).expect(403);
   assert.deepEqual((await http.get('/api/v1/auth/me').set('Authorization',auth(door)).expect(200)).body.merchantAssignments,[]);
   assert.equal((await http.get('/api/v1/auth/me').set('Authorization',auth(owner)).expect(200)).body.memberships[0].role,'owner');
  }finally{await nest.close();}
 }finally{
  globalThis.fetch=fetchBefore;
  if(oldMode===undefined)delete process.env.FAJI_PAYMENT_MODE;else process.env.FAJI_PAYMENT_MODE=oldMode;
  if(oldKeys===undefined)delete process.env.TICKET_SIGNING_KEYS;else process.env.TICKET_SIGNING_KEYS=oldKeys;
  if(oldActive===undefined)delete process.env.TICKET_ACTIVE_KEY_ID;else process.env.TICKET_ACTIVE_KEY_ID=oldActive;
  await runtime.end();await admin.end();
 }
});
