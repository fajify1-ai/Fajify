import 'reflect-metadata';
import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {Test} from '@nestjs/testing';
import request from 'supertest';
import nodemailer from 'nodemailer';
import type {NestExpressApplication} from '@nestjs/platform-express';
import {AdminOperationsModule} from '../src/admin/admin.module';
import {IdentityModule} from '../src/auth/identity.module';
import {BetterAuthService} from '../src/auth/better-auth.service';
import {HEAD_BOOTSTRAP_SENDER,type BootstrapSmtp} from '../src/admin/head-bootstrap.controller';
import {DatabaseModule} from '../src/database.module';
import {setupApi} from '../src/main';
import {DATABASE_POOL} from '../src/tokens';
import {assertDisposable} from '../../../packages/database/scripts/disposable-target';

const owner=new Pool({connectionString:process.env.FAJI_DATABASE_URL}),runtime=new Pool({connectionString:process.env.FAJI_RUNTIME_DATABASE_URL});
const path='/api/v1/admin/head-bootstrap',origin='http://127.0.0.1:3002',head='pending-head-fixture',email='head@fixture.test',password='synthetic-setup-password-123';
const smtp={region:'eu-north-1',port:2465,sender:'auth@fixture.test',username:'SYNTHETICUSERNAME123',password:'SyntheticPassword123+/='};
let app:NestExpressApplication,mail:URL,deliveries=0;
async function loopback(config:BootstrapSmtp,recipient:string,code:string){
 assert.equal(config.sender,smtp.sender);assert.equal(config.password,smtp.password);
 if(config.username==='SYNTHETICREJECTEDUSER')throw Object.assign(Error('Synthetic secret MUST_NOT_LEAK'),{code:'EAUTH',command:'AUTH PLAIN',responseCode:535,response:'535 MUST_NOT_LEAK '+config.password});
 assert.equal(recipient,email);
 const url=new URL(process.env.SMTP_URL??'');assert.equal(url.protocol,'smtp:');assert.equal(url.hostname,'127.0.0.1');
 const transport=nodemailer.createTransport(url.href,{disableFileAccess:true,disableUrlAccess:true});
 try{const result=await transport.sendMail({from:config.sender,to:recipient,subject:'Head verification fixture',text:'Verification code: '+code});assert.equal(result.accepted.length,1);deliveries++;}
 finally{transport.close();}
}
function totp(uri:string){
 const secret=new URL(uri).searchParams.get('secret')!;
 const bits=[...secret.replace(/=+$/,'')].map(c=>'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5,'0')).join('');
 const key=Buffer.from(bits.match(/.{8}/g)!.map(b=>parseInt(b,2))),counter=Buffer.alloc(8);
 counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
 const h=createHmac('sha1',key).update(counter).digest();return String((h.readUInt32BE(h[19]&15)&0x7fffffff)%1000000).padStart(6,'0');
}
before(async()=>{
 await assertDisposable(owner);await assertDisposable(runtime);
 mail=new URL(process.env.FAJI_TEST_MAILPIT_URL??'');assert.equal(mail.hostname,'127.0.0.1');assert.equal(mail.protocol,'http:');
 await owner.query('DELETE FROM auth_rate_limit');
 Object.assign(process.env,{NODE_ENV:'test',BETTER_AUTH_SECRET:'synthetic-head-setup-authentication-secret',BETTER_AUTH_URL:'http://127.0.0.1:3001',FAJI_WEB_ORIGINS:origin,FAJI_PLATFORM_ADMIN_OWNER_EMAIL:email,FAJI_EMAIL_DELIVERY_ENABLED:'false',FAJI_HEAD_BOOTSTRAP_ENABLED:'true',FAJI_HEAD_BOOTSTRAP_SUBJECT:head,FAJI_SES_SENDER_DOMAIN:'fixture.test'});
 const module=await Test.createTestingModule({imports:[DatabaseModule,IdentityModule,AdminOperationsModule]}).overrideProvider(DATABASE_POOL).useValue(runtime).overrideProvider(HEAD_BOOTSTRAP_SENDER).useValue(loopback).compile();
 app=module.createNestApplication<NestExpressApplication>({bodyParser:false});
 app.use('/api/auth',(req:import('express').Request,res:import('express').Response,next:import('express').NextFunction)=>{if(req.originalUrl.startsWith('/api/auth/faji/'))return next();return module.get(BetterAuthService).handle(req,res).catch(next);});
 app.useBodyParser('json');setupApi(app);await app.init();
 const {hashPassword}=await import('better-auth/crypto');const hash=await hashPassword(password);
 for(const [id,address,accountType] of [[head,email,'admin'],['different-admin-fixture','other-admin@fixture.test','admin'],['buyer-fixture','other-buyer@fixture.test','customer']]){
  await owner.query('INSERT INTO auth_user(id,name,email,email_verified,account_type) VALUES($1,$1,$2,false,$3)',[id,address,accountType]);
  await owner.query("INSERT INTO auth_account(id,account_id,provider_id,user_id,password) VALUES($1,$2,'credential',$2,$3)",[randomUUID(),id,hash]);
 }
});
after(async()=>{if(app)await app.close();else await runtime.end();await owner.end();});
test('pending Head can prove password, MFA and actual mailbox receipt without privileges or schema changes',async()=>{
 const http=request(app.getHttpServer());
 const login=async(address:string,audience='admin')=>{const r=await http.post('/api/auth/sign-in/email').set('x-faji-auth-audience',audience).send({email:address,password});assert.equal(r.status,200);return 'Bearer '+r.body.token;};
 let auth=await login(email);
 const get=(bearer=auth)=>http.get(path).set('Authorization',bearer);
 const post=(suffix:string,body:unknown,bearer=auth)=>http.post(path+suffix).set('Origin',origin).set('Authorization',bearer).send(body);
 assert.equal((await http.get(path)).status,401);
 assert.equal((await get(await login('other-admin@fixture.test'))).status,403);
 assert.equal((await get(await login('other-buyer@fixture.test','customer'))).status,403);
 assert.deepEqual((await get()).body,{email,emailVerified:false,mfaEnrolled:false});
 assert.equal((await http.get('/api/v1/auth/admin-session').set('Authorization',auth)).status,403);
 assert.equal((await post('/request',smtp)).status,403);
 assert.equal((await http.post('/api/auth/faji/step-up').set('Authorization',auth).send({password})).status,201);
 assert.equal((await post('/request',smtp)).status,403);
 const factor=await http.post('/api/auth/two-factor/enable').set('Authorization',auth).send({password});assert.equal(factor.status,200);
 const verified=await http.post('/api/auth/two-factor/verify-totp').set('Authorization',auth).send({code:totp(factor.body.totpURI)});assert.equal(verified.status,200);auth='Bearer '+(verified.headers['set-auth-token']??verified.body.token);
 assert.equal((await get()).body.mfaEnrolled,true);
 assert.equal((await post('/request',smtp)).status,403,'MFA enrollment alone is not fresh proof');
 assert.equal((await http.post('/api/auth/faji/step-up').set('Authorization',auth).send({password,backupCode:factor.body.backupCodes[0]})).status,201);
 assert.equal((await post('/request',{...smtp,sender:'outside@other.test'})).status,400);
 assert.equal((await post('/request',{...smtp,recipient:'outside@other.test'})).status,400);
 const started=await post('/request',smtp);assert.equal(started.status,200,JSON.stringify(started.body));assert.deepEqual(started.body,{accepted:true});
 assert.equal(deliveries,1);assert.equal((await post('/request',smtp)).status,429);
 const list=await fetch(new URL('/api/v1/messages',mail)).then(r=>r.json()) as {messages:{ID:string;To:{Address:string}[];Subject:string}[]};
 const found=list.messages.find(m=>m.Subject==='Head verification fixture'&&m.To.some(to=>to.Address===email));assert.ok(found);
 const message=await fetch(new URL('/api/v1/message/'+found.ID,mail)).then(r=>r.json()) as {Text:string};
 const code=message.Text.match(/Verification code: (\d{8})/)?.[1];assert.ok(code);
 const row=await owner.query('SELECT value FROM auth_verification WHERE identifier=$1',['fajify-head-email-bootstrap:'+head]);
 assert.equal(row.rowCount,1);assert.ok(!row.rows[0].value.includes(code));assert.ok(!row.rows[0].value.includes(smtp.password));
 const wrong=code==='00000000'?'11111111':'00000000';assert.equal((await post('/verify',{code:wrong})).status,400);
 await owner.query("UPDATE auth_session SET mfa_verified_at=now()-interval '6 minutes' WHERE user_id=$1",[head]);
 assert.equal((await post('/verify',{code})).status,403);
 await owner.query('DELETE FROM auth_rate_limit');
 assert.equal((await http.post('/api/auth/faji/step-up').set('Authorization',auth).send({password,backupCode:factor.body.backupCodes[1]})).status,201);
 assert.deepEqual((await post('/verify',{code})).body,{verified:true});
 assert.deepEqual((await get()).body,{email,emailVerified:true,mfaEnrolled:true});
 assert.equal((await post('/verify',{code})).status,409);
 assert.equal((await owner.query('SELECT 1 FROM auth_verification WHERE identifier=$1',['fajify-head-email-bootstrap:'+head])).rowCount,0);
 assert.equal((await owner.query('SELECT 1 FROM application_roles WHERE identity_subject=$1',[head])).rowCount,0);
 assert.equal((await owner.query('SELECT 1 FROM platform_admin_owner')).rowCount,0);
 assert.equal((await owner.query('SELECT 1 FROM admin_scope_grants WHERE identity_subject=$1',[head])).rowCount,0);
 assert.equal((await http.get('/api/v1/auth/admin-session').set('Authorization',auth)).status,403);
 assert.equal((await post('/request',smtp)).status,409);
 process.env.FAJI_HEAD_BOOTSTRAP_ENABLED='false';assert.equal((await get()).status,503);
});

test('actual guarded controller returns only the safe SMTP category and removes rejected code without granting privileges',async()=>{
 const id='different-admin-fixture',address='other-admin@fixture.test';
 Object.assign(process.env,{FAJI_HEAD_BOOTSTRAP_ENABLED:'true',FAJI_HEAD_BOOTSTRAP_SUBJECT:id,FAJI_PLATFORM_ADMIN_OWNER_EMAIL:address});
 const http=request(app.getHttpServer());
 const login=await http.post('/api/auth/sign-in/email').set('x-faji-auth-audience','admin').send({email:address,password});assert.equal(login.status,200);
 let auth='Bearer '+login.body.token;
 const factor=await http.post('/api/auth/two-factor/enable').set('Authorization',auth).send({password});assert.equal(factor.status,200);
 const verified=await http.post('/api/auth/two-factor/verify-totp').set('Authorization',auth).send({code:totp(factor.body.totpURI)});assert.equal(verified.status,200);auth='Bearer '+(verified.headers['set-auth-token']??verified.body.token);
 await owner.query('DELETE FROM auth_rate_limit');
 assert.equal((await http.post('/api/auth/faji/step-up').set('Authorization',auth).send({password,backupCode:factor.body.backupCodes[0]})).status,201);
 const rejected=await http.post(path+'/request').set('Authorization',auth).set('Origin',origin).send({...smtp,username:'SYNTHETICREJECTEDUSER'});
 assert.equal(rejected.status,503);assert.equal(rejected.body.error.code,'SMTP_AUTH_REJECTED');assert.equal(rejected.body.error.message,'Service unavailable');
 assert.ok(!JSON.stringify(rejected.body).includes('MUST_NOT_LEAK')&&!JSON.stringify(rejected.body).includes(smtp.password));
 assert.equal((await owner.query('SELECT 1 FROM auth_verification WHERE identifier=$1',['fajify-head-email-bootstrap:'+id])).rowCount,0);
 const status=await http.get(path).set('Authorization',auth);
 assert.deepEqual(status.body,{email:address,emailVerified:false,mfaEnrolled:true});
 assert.equal((await owner.query('SELECT 1 FROM application_roles WHERE identity_subject=$1',[id])).rowCount,0);
 assert.equal((await owner.query('SELECT 1 FROM platform_admin_owner')).rowCount,0);
 assert.equal(deliveries,1);
 // Existing rate limits continue to apply to failed SMTP attempts.
 assert.equal((await http.post(path+'/request').set('Authorization',auth).set('Origin',origin).send({...smtp,username:'SYNTHETICREJECTEDUSER'})).status,429);
});
