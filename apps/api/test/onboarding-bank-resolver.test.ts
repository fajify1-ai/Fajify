import 'reflect-metadata';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {OnboardingBankResolver} from '../src/web-completion/payout-account';

test('optional account resolver fails closed, never calls a live provider, validates echoed account number and filters bank list',async()=>{
 const flags={enabled:process.env.FAJI_ONBOARDING_BANK_RESOLUTION,key:process.env.PAYSTACK_SECRET_KEY};
 const input={draftRevision:1,bankCode:'058',accountNumber:'0123456789'};
 let calls=0,mismatch=false;
 const transport:typeof fetch=async(url,options)=>{
  calls++;
  assert.match(String(url),/^https:\/\/api\.paystack\.co\/bank/);
  assert.equal(options?.method,'GET');
  const path=new URL(String(url)).pathname;
  if(path==='/bank')return Response.json({status:true,data:[{name:'Synthetic bank',code:'058',country:'Nigeria',currency:'NGN',active:true},{name:'Inactive synthetic bank',code:'057',active:false},{name:'Wrong currency',code:'111',currency:'GHS'}]});
  return Response.json({status:true,data:{account_name:'Synthetic owner',account_number:mismatch?'9999999999':input.accountNumber}});
 };
 const resolver=new OnboardingBankResolver(transport);
 try{
  process.env.FAJI_ONBOARDING_BANK_RESOLUTION='false';process.env.PAYSTACK_SECRET_KEY='sk_test_DisposableOnly';
  assert.equal(resolver.available(),false);await assert.rejects(resolver.banks());assert.equal(calls,0);
  process.env.FAJI_ONBOARDING_BANK_RESOLUTION='true';
  assert.equal(new OnboardingBankResolver().available(),false);assert.equal(new OnboardingBankResolver(globalThis.fetch).available(),false);
  assert.equal(resolver.available(),true);
  assert.deepEqual(await resolver.banks(),[{name:'Synthetic bank',code:'058'}]);
  assert.deepEqual(await resolver.resolve(input),{bankCode:'058',accountNumber:'0123456789',accountName:'Synthetic owner'});
  mismatch=true;await assert.rejects(resolver.resolve(input),/Bank lookup is unavailable/);
 }finally{
  if(flags.enabled===undefined)delete process.env.FAJI_ONBOARDING_BANK_RESOLUTION;else process.env.FAJI_ONBOARDING_BANK_RESOLUTION=flags.enabled;
  if(flags.key===undefined)delete process.env.PAYSTACK_SECRET_KEY;else process.env.PAYSTACK_SECRET_KEY=flags.key;
 }
});
