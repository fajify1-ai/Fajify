import 'reflect-metadata';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {emailTemplate} from '../src/email/email-templates';
import {openSes,sealSes,validateSes,sesOptions,EmailDeliveryService,type SesSettings} from '../src/email/email-delivery.service';
import type {Pool} from 'pg';
const fixture:SesSettings={region:'eu-west-1',port:587,sender:'auth@example.test',username:'SYNTHETICUSERNAME123',password:'SyntheticPassword123+/='};
process.env.FAJI_EMAIL_ENCRYPTION_KEY='1'.repeat(64);
process.env.FAJI_SES_SENDER_DOMAIN='example.test';
test('SES SMTP config restricts host, TLS, sender and credential format',()=>{
 const c=validateSes(fixture);assert.deepEqual(c,fixture);
 const options=sesOptions(c);
 assert.equal(options.host,'email-smtp.eu-west-1.amazonaws.com');assert.equal(options.secure,false);assert.equal(options.requireTLS,true);assert.equal(options.tls.rejectUnauthorized,true);
 for(const port of [465,587,2465,2587] as const){const config=validateSes({...fixture,port});const opts=sesOptions(config);assert.equal(opts.port,port);assert.equal(opts.secure,port===465||port===2465);assert.equal(opts.requireTLS,true);assert.equal(opts.tls.rejectUnauthorized,true);assert.equal(opts.tls.minVersion,'TLSv1.2');}
 for(const invalid of [{...fixture,region:'127.0.0.1'},{...fixture,region:'eu-west-1.attacker.test'},{...fixture,sender:'auth@elsewhere.test'},{...fixture,sender:'auth@example.test\r\nBcc:x@elsewhere.test'},{...fixture,password:'bad'},{...fixture,port:25}]){
  assert.throws(()=>validateSes(invalid as SesSettings),{status:400});
 }
});
test('SMTP credentials are authenticated ciphertext and tampering fails closed',()=>{
 const first=sealSes(fixture),second=sealSes(fixture);
 assert.notDeepEqual(first,second);
 assert.equal(first.includes(Buffer.from(fixture.password)),false);
 assert.deepEqual(openSes(first),fixture);
 first[30]^=1;assert.throws(()=>openSes(first),{status:503});
 const previous=process.env.FAJI_EMAIL_ENCRYPTION_KEY;process.env.FAJI_EMAIL_ENCRYPTION_KEY='2'.repeat(64);
 try{assert.throws(()=>openSes(second),{status:503});}finally{process.env.FAJI_EMAIL_ENCRYPTION_KEY=previous;}
});
test('branded transactional templates preserve native token and exact links without active HTML injection',()=>{
 const url='https://admin.example.test/reset#token&x=<tag>';
 for(const kind of ['verification','recovery','invitation','staff-reset'] as const){
  const mail=emailTemplate(kind,url,kind==='recovery'?'test-native-token':undefined);
  assert.ok(mail.text.includes(url));
  assert.ok(mail.html.includes('Fajify'));assert.match(mail.html,/cid:fajify-brand-logo@fajify.com/);assert.equal(mail.attachments[0].contentType,'image/png');assert.equal(mail.attachments[0].cid,'fajify-brand-logo@fajify.com');assert.equal(mail.attachments[0].content.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.ok(mail.html.includes('&amp;x=&lt;tag&gt;'));
  assert.doesNotMatch(mail.html,/<tag>/);
  if(kind==='recovery')assert.match(mail.text,/Your password recovery token is: test-native-token/);
 }
 assert.throws(()=>emailTemplate('recovery','javascript:alert(1)'));
 assert.doesNotMatch(emailTemplate('test').html,/<a /);
});
test('disabled delivery does not read the settings table or use a transport',async()=>{
 const old=process.env.FAJI_EMAIL_DELIVERY_ENABLED;
 process.env.FAJI_EMAIL_DELIVERY_ENABLED='false';
 const pool={query:async()=>{throw Error('unexpected database access');}} as unknown as Pool;
 const service=new EmailDeliveryService(pool,async()=>{assert.fail('unexpected SMTP send');});
 try{
  await service.initialize();assert.equal(await service.available(),false);
  assert.equal((await service.status()).managed,false);
  await assert.rejects(()=>service.send('test','nobody@example.test'),{status:503});
 }finally{if(old===undefined)delete process.env.FAJI_EMAIL_DELIVERY_ENABLED;else process.env.FAJI_EMAIL_DELIVERY_ENABLED=old;}
});
test('registration email is client-compatible, copyable and brand-visible in dark mode',()=>{
 const sample='012345',mail=emailTemplate('registration-otp',sample);
 assert.match(mail.html,/<table role="presentation"/);
 assert.match(mail.html,/<meta name="color-scheme" content="light dark"/);
 assert.match(mail.html,/@media\(prefers-color-scheme:dark\)/);
 assert.match(mail.html,/class="code-number"[^>]*>012345<\/p>/);
 assert.equal(mail.html.match(/012345/g)?.length,1);
 assert.equal(mail.subject.includes(sample),false);
 assert.doesNotMatch(mail.html,/<a\s|<script\b|<iframe\b|<img[^>]+src="https?:/i);
 assert.match(mail.text,/five minutes/);
 assert.match(mail.text,/Do not share this code/);
 assert.deepEqual(mail.attachments.map(a=>a.cid),['fajify-brand-logo@fajify.com']);
 // Keep the square red app icon and independently readable wordmark.
 assert.equal(mail.attachments[0].content.readUInt32BE(16),144);
 assert.equal(mail.attachments[0].content.readUInt32BE(20),144);
 assert.match(mail.html,/class="brand-wordmark"[^>]*>fajify<\/td>/);
});
