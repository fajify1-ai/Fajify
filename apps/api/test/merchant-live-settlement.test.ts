import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {PoolClient} from 'pg';
import {liveSettlementEnabled,liveSettlementTransport,requireLiveLedger} from '../src/payments/live-settlement-gate';
import {PaystackGateway} from '../src/payments/paystack.gateway';
import {recipientMatches} from '../src/payments/live-settlement-review';

test('live settlement transport is disabled by default and cannot use simulated funds or test credentials',async()=>{
 const env={...process.env},fetch=globalThis.fetch;let calls=0;
 globalThis.fetch=async()=>{calls++;throw Error('No network access from test');};
 try{
  delete process.env.FAJI_LIVE_SETTLEMENTS_ENABLED;
  process.env.FAJI_PAYMENT_MODE='simulated';process.env.PAYSTACK_SECRET_KEY='sk_live_syntheticneverreal';
  assert.equal(liveSettlementEnabled(),false);
  await assert.rejects(()=>new PaystackGateway().recipient('RCP_fixture',true),/unavailable/);
  process.env.FAJI_LIVE_SETTLEMENTS_ENABLED='true';assert.equal(liveSettlementEnabled(),false);
  process.env.FAJI_PAYMENT_MODE='live';process.env.PAYSTACK_SECRET_KEY='sk_test_syntheticneverreal';assert.equal(liveSettlementEnabled(),false);
  process.env.PAYSTACK_SECRET_KEY='sk_live_syntheticneverreal';assert.equal(liveSettlementEnabled(),true);
  const client=(environment:string,mixed:boolean)=>({query:async()=>({rows:[{environment,mixed}]})}) as unknown as PoolClient;
  await assert.rejects(()=>requireLiveLedger(client('test',false)),/separate live ledger/);
  await assert.rejects(()=>requireLiveLedger(client('live',true)),/separate live ledger/);
  await requireLiveLedger(client('live',false));
  await assert.rejects(()=>liveSettlementTransport('https://example.test/transfer',{method:'POST'}),/Invalid settlement route/);
  await assert.rejects(()=>liveSettlementTransport('https://api.paystack.co/transaction/initialize',{method:'POST'}),/Invalid settlement route/);
  assert.equal(calls,0);
 }finally{process.env=env;globalThis.fetch=fetch;}
});

test('recipient evidence is exact in bank code/account number/account name and never trusts provider readiness alone',()=>{
 const account={accountNumber:'0123456789',accountName:'Synthetic Owner',bankName:'Synthetic Bank',bankCode:'123'};
 const details={account_number:'0123456789',account_name:'SYNTHETIC OWNER',bank_code:'123',bank_name:'Synthetic Bank'};
 assert.equal(recipientMatches(account,details),true);
 for(const delta of [{account_number:'0123456780'},{account_name:'Other Owner'},{bank_code:'321'},{account_name:null}])assert.equal(recipientMatches(account,{...details,...delta}),false);
 const manual={accountNumber:account.accountNumber,accountName:account.accountName,bankName:account.bankName};assert.equal(recipientMatches(manual,details),true);
 assert.equal(recipientMatches(manual,{...details,bank_name:'Other Bank'}),false);
});

test('live gated adapter uses explicit injected provider, retains stable reference and does not send a second transfer on verification',async()=>{
 const env={...process.env},fetch=globalThis.fetch;globalThis.fetch=async()=>{throw Error('Network prohibited');};
 try{
  process.env.FAJI_LIVE_SETTLEMENTS_ENABLED='true';process.env.FAJI_PAYMENT_MODE='live';process.env.PAYSTACK_SECRET_KEY='sk_live_syntheticneverreal';
  const calls:string[]=[];
  const gateway=new PaystackGateway(async(input,init)=>{
   const url=new URL(String(input));assert.equal(url.origin,'https://api.paystack.co');calls.push(url.pathname);
   assert.equal(new Headers(init?.headers).get('authorization'),'Bearer sk_live_syntheticneverreal');
   if(url.pathname==='/transferrecipient/RCP_fixture')return Response.json({status:true,data:{recipient_code:'RCP_fixture',currency:'NGN',active:true,domain:'live'}});
   const data={reference:'faji-payout-fixture',transfer_code:'TRF_fixture',amount:12345,currency:'NGN',domain:'live',recipient:{recipient_code:'RCP_fixture'},status:'pending',fee_charged:0};
   if(init?.method==='POST'){assert.equal(JSON.parse(String(init.body)).reference,data.reference);assert.equal(JSON.parse(String(init.body)).amount,12345);throw Error('Simulated response loss');}
   return Response.json({status:true,data});
  });
  await gateway.recipient('RCP_fixture',true);
  await assert.rejects(()=>gateway.transfer('faji-payout-fixture','12345','RCP_fixture',true));
  assert.equal((await gateway.transferStatus('faji-payout-fixture',true)).status,'pending');
  assert.deepEqual(calls,['/transferrecipient/RCP_fixture','/transfer','/transfer/verify/faji-payout-fixture']);
 }finally{process.env=env;globalThis.fetch=fetch;}
});
