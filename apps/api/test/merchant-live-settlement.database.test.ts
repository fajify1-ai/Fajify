import 'reflect-metadata';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCipheriv,createHmac,randomBytes,randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {assertDisposable} from '../../../packages/database/scripts/disposable-target';
import {applyMigrations} from '../../../packages/database/scripts/migrate';
import {grantM5Runtime} from '../../../packages/database/scripts/grant-m5-runtime';
import {CustomerService} from '../src/customer/customer.service';
import {FinanceLedger} from '../src/payments/finance-ledger.service';
import {CommerceLifecycle} from '../src/payments/commerce-lifecycle.service';
import {FinancialOperations} from '../src/payments/financial-operations.service';
import {PaymentsService} from '../src/payments/payments.service';
import {PaystackGateway} from '../src/payments/paystack.gateway';
import {AdminLiveRecipientController,MerchantLiveSettlementController} from '../src/payments/live-settlement.controller';
import {ADMIN_SCOPES} from '../src/admin/admin-scope.guard';
import type {VerifiedIdentity} from '../src/auth/identity.types';

test('live merchant settlement on disposable PostgreSQL, simulated provider transport only',async()=>{
 assert.match(process.env.FAJI_DISPOSABLE_DATABASE??'',/^fajify_m[358]_test_[a-z0-9_]+$/);
 assert.ok(process.env.FAJI_DATABASE_URL&&process.env.FAJI_RUNTIME_DATABASE_URL);
 const owner=new Pool({connectionString:process.env.FAJI_DATABASE_URL}),runtime=new Pool({connectionString:process.env.FAJI_RUNTIME_DATABASE_URL});
 const prior={...process.env},globalFetch=globalThis.fetch;
 globalThis.fetch=async()=>{throw Error('Network forbidden in disposable live-settlement test');};
 const calls:string[]=[];let mismatch=false,lose=true,status='success';const transfers=new Map<string,any>();
 const gateway=new PaystackGateway(async(input,init)=>{
  const u=new URL(String(input));assert.equal(u.origin,'https://api.paystack.co');
  assert.equal(new Headers(init?.headers).get('authorization'),'Bearer sk_live_syntheticdisposable');
  calls.push(u.pathname);
  if(u.pathname==='/transferrecipient/RCP_fixture')return Response.json({status:true,data:{recipient_code:'RCP_fixture',currency:'NGN',domain:'live',active:true,details:{bank_code:'123',account_number:mismatch?'0000000000':'0123456789',account_name:'Synthetic Owner'}}});
  if(u.pathname.startsWith('/transaction/verify/'))return Response.json({status:true,data:{id:'12345',reference:u.pathname.split('/').at(-1),amount:10000,currency:'NGN',domain:'live',status:'success',fees:0}});
  if(u.pathname==='/transfer'&&init?.method==='POST'){
   const b=JSON.parse(String(init.body));assert.equal(b.recipient,'RCP_fixture');assert.equal(b.amount,9000);
   transfers.set(b.reference,{reference:b.reference,transfer_code:'TRF_fixture',currency:'NGN',domain:'live',amount:b.amount,recipient:{recipient_code:b.recipient},fee_charged:0,status});
   if(lose){lose=false;throw Error('Lost provider response after acceptance');}
   return Response.json({status:true,data:transfers.get(b.reference)});
  }
  if(u.pathname.startsWith('/transfer/verify/')){
   const d=transfers.get(u.pathname.split('/').at(-1)!);
   return d?Response.json({status:true,data:{...d,status}}):Response.json({status:false},{status:404});
  }
  throw Error('Unexpected provider operation');
 });
 const ledger=new FinanceLedger(runtime),commerce=new CommerceLifecycle(ledger,new CustomerService(runtime)),operations=new FinancialOperations(ledger,commerce,gateway);
 const merchant=new MerchantLiveSettlementController(operations),admin=new AdminLiveRecipientController(operations);
 async function identity(accountType:'business'|'admin',name:string):Promise<VerifiedIdentity>{
  const subject=randomUUID(),sessionId=randomUUID(),email=subject+'@example.test';
  await owner.query('INSERT INTO auth_user(id,name,email,email_verified,account_type,two_factor_enabled) VALUES($1,$2,$3,true,$4,true)',[subject,name,email,accountType]);
  await owner.query('UPDATE account_access SET account_type=$2 WHERE identity_subject=$1',[subject,accountType]);
  await owner.query("INSERT INTO auth_session(id,token,user_id,expires_at,step_up_at,mfa_verified_at) VALUES($1,$1,$2,now()+interval '1 hour',now(),now())",[sessionId,subject]);
  return {subject,sessionId,accountType,issuer:'https://fixture.invalid',audience:['fixture'],roles:[accountType==='admin'?'platform-admin':'merchant'],issuedAt:Math.floor(Date.now()/1000)-1,expiresAt:Math.floor(Date.now()/1000)+3500};
 }
 try{
  await assertDisposable(owner);await applyMigrations(owner);await grantM5Runtime(owner,process.env.FAJI_RUNTIME_DATABASE_URL);
  const businessOwner=await identity('business','Synthetic Owner'),other=await identity('business','Synthetic Other'),head=await identity('admin','Synthetic Head');
  process.env.FAJI_PLATFORM_ADMIN_OWNER_EMAIL=head.subject+'@example.test';
  await owner.query("INSERT INTO application_roles(identity_subject,role) VALUES($1,'platform-admin') ON CONFLICT DO NOTHING",[head.subject]);
  await owner.query("INSERT INTO platform_admin_owner(identity_subject,configured_by) VALUES($1,'disposable-operator')",[head.subject]);
  for(const scope of ADMIN_SCOPES)await owner.query("INSERT INTO admin_scope_grants(identity_subject,scope,granted_by) VALUES($1,$2,'disposable-operator')",[head.subject,scope]);
  const business=(await owner.query("INSERT INTO business_onboarding(applicant_subject,display_name,status,reviewer_subject,reviewed_at) VALUES($1,'Synthetic business','approved','disposable-reviewer',now()) RETURNING id",[businessOwner.subject])).rows[0].id;
  await owner.query("INSERT INTO resource_memberships(identity_subject,resource_type,resource_id,role,active) VALUES($1,'business',$2,'owner',true)",[businessOwner.subject,business]);
  await owner.query("INSERT INTO account_kyc_verifications(identity_subject,status,reviewer_subject,reviewed_at) VALUES($1,'verified','disposable-reviewer',now()) ON CONFLICT(identity_subject) DO UPDATE SET status='verified',reviewer_subject='disposable-reviewer',reviewed_at=now()",[businessOwner.subject]);
  await owner.query("INSERT INTO web_business_submissions(application_id,subject,draft_revision,content_hash,snapshot) VALUES($1,$2,1,$3,$4)",[business,businessOwner.subject,'a'.repeat(64),JSON.stringify({v2:{kind:'restaurant'}})]);
  process.env.FAJI_VERIFICATION_ENCRYPTION_KEY='12'.repeat(32);
  const prefix='fajify:registration-payout:v1',iv=randomBytes(12),key=createHmac('sha256',Buffer.from(process.env.FAJI_VERIFICATION_ENCRYPTION_KEY,'hex')).update(prefix).digest();
  const cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(Buffer.from(JSON.stringify([prefix,businessOwner.subject,business,1])));
  const ciphertext=Buffer.concat([cipher.update(JSON.stringify({bankName:'Synthetic Bank',bankCode:'123',accountNumber:'0123456789',accountName:'Synthetic Owner'})),cipher.final()]);
  await owner.query('INSERT INTO web_business_payout_submissions(application_id,subject,draft_revision,ciphertext,iv,tag) VALUES($1,$2,1,$3,$4,$5)',[business,businessOwner.subject,ciphertext,iv,cipher.getAuthTag()]);
  const m={identity:businessOwner},h={identity:head};
  const reviewBody={recipientCode:'RCP_fixture',confirmOwnership:true};
  process.env.FAJI_PAYMENT_MODE='simulated';delete process.env.FAJI_LIVE_SETTLEMENTS_ENABLED;
  assert.deepEqual(await merchant.status(m,business),{available:false});
  await assert.rejects(()=>admin.review(h,business,reviewBody),/unavailable/);assert.equal(calls.length,0);
  process.env.FAJI_PAYMENT_MODE='live';process.env.FAJI_LIVE_SETTLEMENTS_ENABLED='true';process.env.PAYSTACK_SECRET_KEY='sk_live_syntheticdisposable';
  await assert.rejects(()=>admin.review(h,business,reviewBody),/separate live ledger/);assert.equal(calls.length,0);
  await owner.query("INSERT INTO finance_environment(environment) VALUES('live')");
  await assert.rejects(()=>admin.review({identity:other},business,reviewBody),/Head Administrator/);
  await owner.query('UPDATE auth_session SET mfa_verified_at=NULL WHERE id=$1',[head.sessionId]);
  await assert.rejects(()=>admin.review(h,business,reviewBody),/Head Administrator/);
  await owner.query('UPDATE auth_session SET mfa_verified_at=now() WHERE id=$1',[head.sessionId]);
  mismatch=true;await assert.rejects(()=>admin.review(h,business,reviewBody),/does not match/);mismatch=false;
  const reviewed=await admin.review(h,business,reviewBody);assert.equal(reviewed.status,'reviewed');
  assert.ok(reviewed.reviewId);const reviewId=reviewed.reviewId!;
  assert.equal((await owner.query('SELECT active FROM merchant_recipients WHERE business_id=$1',[business])).rows[0].active,false);
  await assert.rejects(()=>runtime.query('UPDATE merchant_live_recipient_reviews SET reviewed_by=$1 WHERE id=$2',[other.subject,reviewId]),/permission denied/);
  await assert.rejects(()=>runtime.query('DELETE FROM merchant_live_recipient_reviews WHERE id=$1',[reviewId]),/permission denied/);
  await assert.rejects(()=>merchant.activate({identity:other},business,{reviewId}),/Owner/);
  await owner.query('UPDATE auth_session SET mfa_verified_at=NULL WHERE id=$1',[businessOwner.sessionId]);
  await assert.rejects(()=>merchant.activate(m,business,{reviewId}),/authenticator proof/);
  await owner.query('UPDATE auth_session SET mfa_verified_at=now() WHERE id=$1',[businessOwner.sessionId]);
  mismatch=true;await assert.rejects(()=>merchant.activate(m,business,{reviewId}),/changed/);mismatch=false;
  const active=await merchant.activate(m,business,{reviewId});assert.equal(active.status,'active');assert.equal(active.accountLast4,'6789');assert.ok(!JSON.stringify(active).includes('0123456789'));
  const policy=await operations.policy('disposable-reviewer',business,{commissionBps:1000,gatewayFeeBearer:'platform',payoutFeeBearer:'platform',settlementDelayHours:0,refundWindowHours:24,cancellationCutoffMinutes:30,holdMinutes:5});
  const id=randomUUID(),intent={id,business_id:business,customer_subject:other.subject,currency:'NGN',amount_minor:'10000',environment:'live' as const,provider_reference:'faji_'+id,status:'succeeded'};
  await owner.query("INSERT INTO payment_intents(id,business_id,customer_subject,request_key,provider_reference,environment,amount_minor,currency) VALUES($1,$2,$3,$4,$5,'live',10000,'NGN')",[id,business,other.subject,randomUUID(),intent.provider_reference]);
  const payments=new PaymentsService(runtime,gateway,commerce,operations);
  assert.equal((await payments.recheck(head.subject,id)).status,'succeeded');
  await ledger.tx(business,async c=>{await ledger.terms(c,intent,policy!.id);await ledger.allocate(c,intent);await c.query("UPDATE payment_terms SET resolution='confirmed',eligible_at=now(),fulfilled_at=now() WHERE intent_id=$1",[id]);});
  assert.equal((await merchant.status(m,business)).eligibleMinor,'9000');
  const input={reviewId,requestKey:randomUUID(),expectedAmountMinor:'9000'};
  await assert.rejects(()=>merchant.withdraw(m,business,{...input,expectedAmountMinor:'8000'}),/balance changed/);
  const [first,replay]=await Promise.all([merchant.withdraw(m,business,input),merchant.withdraw(m,business,input)]);assert.equal(first.id,replay.id);assert.equal(first.amountMinor,'9000');
  await assert.rejects(()=>merchant.withdraw(m,business,{...input,requestKey:randomUUID()}),/balance changed/);
  assert.equal((await owner.query('SELECT count(*)::int AS n FROM merchant_live_withdrawals')).rows[0].n,1);
  assert.equal(await operations.submitPayout(first.id),false);
  assert.equal((await owner.query('SELECT state FROM settlement_batches WHERE id=$1',[first.id])).rows[0].state,'uncertain');
  assert.equal(await operations.submitPayout(first.id),true);assert.equal(calls.filter(x=>x==='/transfer').length,1);
  assert.equal((await owner.query('SELECT state FROM settlement_batches WHERE id=$1',[first.id])).rows[0].state,'succeeded');
  status='reversed';assert.equal(await operations.reconcilePayout(first.id),true);
  assert.equal((await merchant.status(m,business)).eligibleMinor,'9000');
  const recipientId=(await owner.query('SELECT recipient_id FROM merchant_live_recipient_reviews WHERE id=$1',[reviewId])).rows[0].recipient_id;
  await operations.disableRecipient(head.subject,recipientId);
  await assert.rejects(()=>operations.registerRecipient(head.subject,business,'RCP_fixture'),/separate activation workflow/);
  await assert.rejects(()=>merchant.activate(m,business,{reviewId}),/new review/);
  assert.equal((await owner.query('SELECT active FROM merchant_recipients WHERE id=$1',[recipientId])).rows[0].active,false);
  await assert.rejects(()=>runtime.query('DELETE FROM merchant_live_withdrawals WHERE batch_id=$1',[first.id]),/permission denied/);
 } finally {globalThis.fetch=globalFetch;process.env=prior;await runtime.end();await owner.end();}
});
