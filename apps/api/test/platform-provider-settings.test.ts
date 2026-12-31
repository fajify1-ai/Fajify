import 'reflect-metadata';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ForbiddenException,Logger} from '@nestjs/common';
import type {ExecutionContext} from '@nestjs/common';
import type {Pool} from 'pg';
import {ADMIN_SCOPES} from '../src/admin/admin-scope.guard';
import {PlatformSettingsOwnerGuard} from '../src/admin/platform-settings-owner.guard';
import {emailTemplate} from '../src/email/email-templates';
import {EmailDeliveryService,sealSes} from '../src/email/email-delivery.service';
import {providerStatus,resolveSmsSettings,saveSmsSettings} from '../src/admin/provider-settings';

function setEnv(values:Record<string,string|undefined>){
 const prior=Object.fromEntries(Object.keys(values).map(key=>[key,process.env[key]]));
 for(const [key,value] of Object.entries(values)){if(value===undefined)delete process.env[key];else process.env[key]=value;}
 return ()=>{for(const [key,value] of Object.entries(prior)){if(value===undefined)delete process.env[key];else process.env[key]=value;}};
}
test('settings guard requires authoritative owner, all scopes and session-bound authenticator proof for writes',async()=>{
 const restore=setEnv({FAJI_PLATFORM_ADMIN_OWNER_EMAIL:'head@example.test'});
 const calls:Array<{sql:string;params:unknown[]}>=[];let rowCount=1;
 const pool={query:async(sql:string,params:unknown[])=>{calls.push({sql,params});return {rowCount};}} as unknown as Pool;
 const guard=new PlatformSettingsOwnerGuard(pool);
 const identity={subject:'head-fixture',accountType:'admin',roles:['platform-admin'],sessionId:'session'};
 const context=(method:string,actor:object=identity)=>({switchToHttp:()=>({getRequest:()=>({identity:actor,method})})} as unknown as ExecutionContext);
 try{
  assert.equal(await guard.canActivate(context('GET')),true);
  assert.deepEqual(calls[0].params,[identity.subject,'head@example.test',identity.sessionId,[...ADMIN_SCOPES],false]);
  assert.match(calls[0].sql,/platform_admin_owner/);assert.match(calls[0].sql,/NOT EXISTS\(SELECT 1 FROM unnest/);
  assert.equal(await guard.canActivate(context('POST')),true);assert.equal(calls[1].params[4],true);
  assert.match(calls[1].sql,/mfa_verified_at>now\(\)-interval '5 minutes'/);
  await assert.rejects(guard.canActivate(context('GET',{...identity,accountType:'customer'})),ForbiddenException);
  await assert.rejects(guard.canActivate(context('POST',{...identity,sessionId:undefined})),ForbiddenException);
  rowCount=0;await assert.rejects(guard.canActivate(context('GET')),ForbiddenException);
 }finally{restore();}
});
test('SMS resolver does not require the encryption root for environment mode and fails closed on disabled or corrupt managed settings',async()=>{
 const restore=setEnv({NODE_ENV:'test',FAJI_SMS_WEBHOOK_URL:'https://sms.example.test/hook',FAJI_SMS_WEBHOOK_SECRET:'fixture-webhook-secret',FAJI_VERIFICATION_ENCRYPTION_KEY:undefined,FAJI_SMS_DELIVERY_ENABLED:undefined});
 let row:{encrypted_config:Buffer|null;enabled:boolean;revision:string}|null=null;
 const query=async(sql:string,params:unknown[]=[])=>{
  if(sql.startsWith('SELECT encrypted_config'))return {rows:row?[row]:[]};
  if(sql.includes('INSERT INTO platform_sms_settings')){row={encrypted_config:params[0] as Buffer|null,enabled:params[1] as boolean,revision:'saved'};return {rows:[row]};}
  return {rows:[]};
 };
 const pool={query,connect:async()=>({query,release(){}})} as unknown as Pool;
 try{
  assert.deepEqual(await resolveSmsSettings(pool),{url:'https://sms.example.test/hook',secret:'fixture-webhook-secret',source:'environment'});
  assert.equal((await providerStatus(pool)).storageKeyConfigured,false);
  await assert.rejects(saveSmsSettings(pool,'head',{enabled:true,revision:'environment'}),/SMS provider configuration is unavailable/);
  process.env.FAJI_VERIFICATION_ENCRYPTION_KEY='12'.repeat(32);
  await assert.rejects(saveSmsSettings(pool,'head',{enabled:true,revision:'environment',url:'https://unapproved.example.test/hook',secret:'new-fixture-secret'}));
  const saved=await saveSmsSettings(pool,'head',{enabled:true,revision:'environment'});
  assert.equal(saved.configured,true);assert.ok(!JSON.stringify(saved).includes('fixture-webhook-secret'));
  assert.deepEqual(await resolveSmsSettings(pool),{url:'https://sms.example.test/hook',secret:'fixture-webhook-secret',source:'dashboard'});
  process.env.FAJI_SMS_DELIVERY_ENABLED='false';assert.equal(await resolveSmsSettings(pool),null);delete process.env.FAJI_SMS_DELIVERY_ENABLED;
  process.env.FAJI_VERIFICATION_ENCRYPTION_KEY='34'.repeat(32);assert.equal((await providerStatus(pool)).unreadable,true);
  await assert.rejects(resolveSmsSettings(pool));await assert.rejects(saveSmsSettings(pool,'head',{enabled:true,revision:'saved',url:'https://sms.example.test/hook',secret:'replacement-fixture-secret'}));
  await saveSmsSettings(pool,'head',{enabled:false,revision:'saved'});assert.equal(await resolveSmsSettings(pool),null);
 }finally{restore();}
});
test('registration OTP uses the active managed SES configuration, brand, validity copy and no URL',async()=>{
 const restore=setEnv({FAJI_MANAGED_EMAIL_ENABLED:'true',FAJI_EMAIL_DELIVERY_ENABLED:'true',FAJI_EMAIL_ENCRYPTION_KEY:'34'.repeat(32),FAJI_SES_SENDER_DOMAIN:'example.test'});
 try{
  const config={region:'eu-west-1',port:465 as const,sender:'auth@example.test',username:'A'.repeat(20),password:'B'.repeat(40)};
  let active:Buffer|null=sealSes(config);const pool={query:async()=>({rows:[{revision:'revision',active_config:active,draft_config:null,tested_at:null,last_test_at:null}]})} as unknown as Pool;
  let accepted=0;
  const service=new EmailDeliveryService(pool,async(provider,message)=>{
   assert.deepEqual(provider,config);assert.equal(message.to,'merchant@example.test');assert.match(message.text,/012345/);assert.match(message.html,/012345/);
   assert.match(message.text,/five minutes/);assert.ok(!message.subject.includes('012345'));assert.ok(!message.html.includes('href='));
   accepted++;
  });
  await service.initialize();
  await service.send('registration-otp','merchant@example.test','012345');
  assert.equal(accepted,1);
  assert.throws(()=>emailTemplate('registration-otp','https://example.test/secret'));
  assert.throws(()=>emailTemplate('registration-otp','12345'));
  active=null;await assert.rejects(service.send('registration-otp','merchant@example.test','012345'));
  assert.equal(accepted,1);
 }finally{restore();}
});

test('Admin navigation restricts direct settings links to the owner with every scope',async()=>{
 const {availableAdminViews}=await import('../../admin_web/components/admin/view-access');
 const {ADMIN_SCOPES}=await import('../src/admin/admin-scope.guard');
 assert.equal(availableAdminViews(['integrations.read'],false).has('settings'),false);
 assert.equal(availableAdminViews(ADMIN_SCOPES,false).has('settings'),false);
 assert.equal(availableAdminViews(ADMIN_SCOPES.filter(s=>s!=='governance.write'),true).has('settings'),false);
 assert.equal(availableAdminViews(ADMIN_SCOPES,true).has('settings'),true);
});

test('registration email provider rejection logs only a bounded diagnostic and leaves delivery unconfirmed',async()=>{
 const restore=setEnv({FAJI_MANAGED_EMAIL_ENABLED:'true',FAJI_EMAIL_DELIVERY_ENABLED:'true',FAJI_EMAIL_ENCRYPTION_KEY:'34'.repeat(32),FAJI_SES_SENDER_DOMAIN:'example.test'});
 const prior=Logger.warn,logs:unknown[]=[];Logger.warn=(message:unknown)=>{logs.push(message);};
 try{
  const active=sealSes({region:'eu-north-1',port:465,sender:'auth@example.test',username:'A'.repeat(20),password:'B'.repeat(40)});
  const pool={query:async()=>({rows:[{active_config:active}]})} as unknown as Pool;
  const service=new EmailDeliveryService(pool,async()=>{throw Object.assign(Error('private message contains 012345 merchant@example.test'),{command:'DATA',responseCode:554,response:'554 Email address is not verified. merchant@example.test'});});
  await assert.rejects(service.send('registration-otp','merchant@example.test','012345'),/Email configuration or delivery is unavailable/);
  assert.deepEqual(logs.map(x=>JSON.parse(String(x))),[{event:'registration_email_delivery_failed',phase:'delivery',code:'SMTP_IDENTITY_UNVERIFIED',stage:'message',smtpStatus:554}]);
  assert.ok(!JSON.stringify(logs).includes('merchant@example.test'));assert.ok(!JSON.stringify(logs).includes('012345'));
 }finally{Logger.warn=prior;restore();}
});
