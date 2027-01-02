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
import {ADMIN_SCOPES} from '../src/admin/admin-scope.guard';
import {IdentityModule} from '../src/auth/identity.module';
import {BetterAuthService} from '../src/auth/better-auth.service';
import {EmailDeliveryService,SES_SENDER,type SesSettings} from '../src/email/email-delivery.service';
import {DatabaseModule} from '../src/database.module';
import {setupApi} from '../src/main';
import {DATABASE_POOL} from '../src/tokens';
import {assertDisposable} from '../../../packages/database/scripts/disposable-target';

const owner=new Pool({connectionString:process.env.FAJI_DATABASE_URL});
const runtime=new Pool({connectionString:process.env.FAJI_RUNTIME_DATABASE_URL});
const path='/api/v1/admin/settings/email';
const origin='http://127.0.0.1:3002',head='email-head',headEmail='head-email@fixture.test',password='synthetic-head-password-123';
const draft:SesSettings={region:'eu-north-1',port:2465,sender:'auth@fixture.test',username:'SYNTHETICUSERNAME123',password:'SyntheticPassword123+/='};
let app:NestExpressApplication,service:EmailDeliveryService,otherService:EmailDeliveryService,mail:URL;
let reject=false;
const delivered: {sender:string;recipient:string}[]=[];
type Mail=Parameters<ReturnType<typeof nodemailer.createTransport>['sendMail']>[0];
const loopbackSender=async(config:SesSettings,message:Mail)=>{
 if(reject)throw Object.assign(Error('synthetic provider failure containing '+config.password),{code:'EAUTH',command:'AUTH PLAIN',responseCode:535,response:'535 synthetic '+config.password});
 const smtp=new URL(process.env.SMTP_URL??'');
 assert.equal(smtp.protocol,'smtp:');assert.equal(smtp.hostname,'127.0.0.1');
 const transport=nodemailer.createTransport(smtp.href,{disableFileAccess:true,disableUrlAccess:true});
 try{const sent=await transport.sendMail(message);assert.equal(sent.accepted.length,1);delivered.push({sender:config.sender,recipient:String(message.to)});}
 finally{transport.close();}
};
async function inbox(email:string,subject:string){
 const result=await fetch(new URL('/api/v1/messages',mail)).then(r=>r.json()) as {messages:{ID:string;To:{Address:string}[];Subject:string}[]};
 const found=result.messages.find(m=>m.Subject===subject&&m.To.some(to=>to.Address===email));
 assert.ok(found,'synthetic inbox received '+subject);
 return await fetch(new URL('/api/v1/message/'+found.ID,mail)).then(r=>r.json()) as {Text:string;HTML:string;From:{Address:string}};
}
function authenticatorCode(uri:string){
 const secret=new URL(uri).searchParams.get('secret')!;
 const bits=[...secret.replace(/=+$/,'')].map(c=>'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5,'0')).join('');
 const key=Buffer.from(bits.match(/.{8}/g)!.map(byte=>parseInt(byte,2)));
 const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
 const hash=createHmac('sha1',key).update(counter).digest();return String((hash.readUInt32BE(hash[19]&15)&0x7fffffff)%1000000).padStart(6,'0');
}
before(async()=>{
 await assertDisposable(owner);await assertDisposable(runtime);
 mail=new URL(process.env.FAJI_TEST_MAILPIT_URL??'');assert.equal(mail.protocol,'http:');assert.equal(mail.hostname,'127.0.0.1');
 const smtp=new URL(process.env.SMTP_URL??'');assert.equal(smtp.hostname,'127.0.0.1');assert.equal(smtp.protocol,'smtp:');
 Object.assign(process.env,{NODE_ENV:'test',BETTER_AUTH_SECRET:'synthetic-phase2-authentication-secret',BETTER_AUTH_URL:'http://127.0.0.1:3001',
  FAJI_WEB_ORIGINS:origin,FAJI_PLATFORM_ADMIN_OWNER_EMAIL:headEmail,FAJI_EMAIL_DELIVERY_ENABLED:'true',FAJI_MANAGED_EMAIL_ENABLED:'true',
  FAJI_EMAIL_ENCRYPTION_KEY:'3'.repeat(64),FAJI_SES_SENDER_DOMAIN:'fixture.test',FAJI_REGISTRATION_ENABLED:'true'});
 const module=await Test.createTestingModule({imports:[DatabaseModule,IdentityModule,AdminOperationsModule]})
  .overrideProvider(DATABASE_POOL).useValue(runtime).overrideProvider(SES_SENDER).useValue(loopbackSender).compile();
 app=module.createNestApplication<NestExpressApplication>({bodyParser:false});
 app.use('/api/auth',(req:import('express').Request,res:import('express').Response,next:import('express').NextFunction)=>{
  if(req.originalUrl.startsWith('/api/auth/faji/'))return next();
  return module.get(BetterAuthService).handle(req,res).catch(next);
 });
 app.useBodyParser('json');setupApi(app);await app.init();
 service=module.get(EmailDeliveryService);
 otherService=new EmailDeliveryService(runtime,loopbackSender);await otherService.initialize();
 const hash=await module.get(BetterAuthService).hashStaffPassword(password);
 for(const [id,email,role] of [[head,headEmail,'platform-admin'],['email-staff','staff-email@fixture.test','platform-admin'],['email-buyer','buyer-email@fixture.test','customer']]){
  await owner.query('INSERT INTO auth_user(id,name,email,email_verified,account_type) VALUES($1,$1,$2,true,$3)',[id,email,role==='customer'?'customer':'admin']);
  await owner.query("INSERT INTO auth_account(id,account_id,provider_id,user_id,password) VALUES($1,$2,'credential',$2,$3)",[randomUUID(),id,hash]);
  if(role==='platform-admin')await owner.query("INSERT INTO application_roles(identity_subject,role) VALUES($1,'platform-admin')",[id]);
 }
 await owner.query("INSERT INTO platform_admin_owner(identity_subject,configured_by) VALUES($1,'disposable-test')",[head]);
 for(const scope of ADMIN_SCOPES)await owner.query("INSERT INTO admin_scope_grants(identity_subject,scope,granted_by) VALUES($1,$2,'disposable-test')",[head,scope]);
});
after(async()=>{if(app)await app.close();else await runtime.end();await owner.end();});

test('managed settings: Head MFA, encrypted draft/active, SMTP inbox, rotation and real auth workflows',async()=>{
 const http=request(app.getHttpServer());
 const sign=async(email:string,audience='admin',value=password)=>{
  const login=await http.post('/api/auth/sign-in/email').set('x-faji-auth-audience',audience).send({email,password:value});
  assert.equal(login.status,200);return 'Bearer '+login.body.token;
 };
 let auth=await sign(headEmail);
 const get=()=>http.get(path).set('Authorization',auth);
 const post=(suffix:string,body:object,bearer=auth)=>http.post(path+suffix).set('Origin',origin).set('Authorization',bearer).send(body);
 const step=async(bearer:string,backupCode?:string)=>http.post('/api/auth/faji/step-up').set('Authorization',bearer).send({password,backupCode});
 const staffAuth=await sign('staff-email@fixture.test');
 assert.equal((await step(staffAuth)).status,201);
 assert.equal((await http.get(path).set('Authorization',staffAuth)).status,403);
 assert.equal((await http.get(path)).status,401);
 assert.equal((await step(auth)).status,201);
 let status=(await get()).body;
 assert.equal(status.managed,true);assert.equal(status.active,null);
 assert.equal((await post('',{revision:status.revision,...draft})).status,403);
 const grant=()=>http.post('/api/v1/admin/access/grants').set('Authorization',auth).set('Origin',origin).send({email:'staff-email@fixture.test',platformAdmin:true,scopes:['finance.read'],reason:'Fixture scope grant',requestKey:randomUUID()});
 assert.equal((await grant()).status,403);
 const factor=await http.post('/api/auth/two-factor/enable').set('Authorization',auth).send({password});
 assert.equal(factor.status,200);
 const verify=await http.post('/api/auth/two-factor/verify-totp').set('Authorization',auth).send({code:authenticatorCode(factor.body.totpURI)});
 assert.equal(verify.status,200);auth='Bearer '+(verify.headers['set-auth-token']??verify.body.token);
 assert.equal((await step(auth,factor.body.backupCodes[0])).status,201);
 assert.equal((await grant()).status,201);
 assert.equal((await post('',{revision:status.revision,...draft,sender:'outside@other.test'})).status,400);
 const saved=await post('',{revision:status.revision,...draft});
 assert.equal(saved.status,200,JSON.stringify(saved.body));const oldRevision=status.revision;status=saved.body;
 assert.equal(status.active,null);assert.equal(await otherService.available(),false);assert.equal(status.canActivate,false);
 assert.doesNotMatch(JSON.stringify(status),new RegExp(draft.username));assert.ok(!JSON.stringify(status).includes(draft.password));
 const row=(await owner.query('SELECT draft_config,active_config FROM platform_email_settings')).rows[0];
 assert.equal(row.draft_config.includes(Buffer.from(draft.password)),false);assert.equal(row.active_config,null);
 assert.equal((await post('',{revision:oldRevision,...draft})).status,409);
 assert.equal((await post('/activation',{revision:status.revision,enabled:true})).status,400);
 assert.equal((await post('/test',{revision:status.revision,recipient:'unapproved@example.test'})).status,400);
 const tested=await post('/test',{revision:status.revision});assert.equal(tested.status,200,JSON.stringify(tested.body));status=tested.body;
 assert.equal(status.canActivate,true);
 assert.equal((await inbox(headEmail,'Fajify email configuration test')).From.Address,draft.sender);
 assert.equal((await post('/test',{revision:status.revision})).status,429);
 const enabled=await post('/activation',{revision:status.revision,enabled:true});assert.equal(enabled.status,200);status=enabled.body;
 assert.equal(status.active.sender,draft.sender);assert.equal(await otherService.available(),true);
 // Recovery for both existing account audiences uses the same settings without API restart.
 await owner.query('DELETE FROM auth_rate_limit');
 const email='customer-verification@fixture.test';
 const registered=await http.post('/api/auth/sign-up/email').set('Origin',origin).send({name:'Phase 2 test',email,password,accountType:'customer',termsAccepted:true});
 assert.equal(registered.status,200,JSON.stringify(registered.body));const prior='Bearer '+registered.body.token;
 const requested=await http.post('/api/auth/send-verification-email').set('Origin',origin).send({email,callbackURL:origin+'/login'});
 assert.equal(requested.status,200,JSON.stringify(requested.body));
 const verification=await inbox(email,'Verify your Fajify email address');assert.match(verification.HTML,/Fajify/);
 const link=verification.Text.split(/\s+/).find(x=>x.startsWith('http://127.0.0.1:3001/api/auth/verify-email'));assert.ok(link);
 const url=new URL(link);assert.ok((await http.get(url.pathname+url.search)).status<400);
 assert.equal((await owner.query('SELECT email_verified FROM auth_user WHERE email=$1',[email])).rows[0].email_verified,true);
 assert.equal((await http.post('/api/auth/request-password-reset').set('Origin',origin).send({email,redirectTo:origin+'/reset-password'})).status,200);
 const recovery=await inbox(email,'Reset your Fajify password');
 const token=recovery.Text.match(/Your password recovery token is: (\S+)/)?.[1];assert.ok(token);
 const reset=await http.post('/api/auth/reset-password').set('Origin',origin).send({token,newPassword:'synthetic-rotated-password-123'});
 assert.equal(reset.status,200,JSON.stringify(reset.body));
 assert.equal((await http.get('/api/v1/auth/me').set('Authorization',prior)).status,401);
 assert.notEqual((await http.post('/api/auth/reset-password').send({token,newPassword:password})).status,200);
 await owner.query("DELETE FROM identity_security_events WHERE actor_subject=$1 AND event_type='admin_request'",[head]);
 // New staff invitation and forced reset use managed email. Full legacy acceptance also runs separately.
 const inviteEmail='invited-managed@fixture.test';
 const invite=await http.post('/api/v1/admin/access/staff-invitations').set('Origin',origin).set('Authorization',auth)
  .send({email:inviteEmail,name:'Invited staff',scopes:['finance.read'],reason:'Synthetic acceptance test',requestKey:randomUUID()});
 assert.equal(invite.status,200,JSON.stringify(invite.body));assert.equal(invite.body.delivery,'sent');
 const invitation=await inbox(inviteEmail,'Your invitation to Fajify Admin');
 const inviteToken=new URL(invitation.Text.split(/\s+/).find(x=>x.startsWith(origin+'/staff-invitation#'))!).hash.slice(1);
 assert.equal((await http.post('/api/auth/faji/accept-staff-invitation').set('Origin',origin).send({token:inviteToken,password})).status,200);
 const subject=(await owner.query('SELECT id FROM auth_user WHERE email=$1',[inviteEmail])).rows[0].id;
 const forced=await http.post('/api/v1/admin/access/admins/'+subject+'/password-reset').set('Origin',origin).set('Authorization',auth)
  .send({reason:'Synthetic forced credential rotation',requestKey:randomUUID()});
 assert.equal(forced.status,200,JSON.stringify(forced.body));assert.equal(forced.body.delivery,'sent');
 const forcedMail=await inbox(inviteEmail,'Password reset required for Fajify Admin');
 const forcedToken=new URL(forcedMail.Text.split(/\s+/).find(x=>x.startsWith(origin+'/staff-password-reset#'))!).hash.slice(1);
 assert.equal((await http.post('/api/auth/faji/complete-staff-password-reset').set('Origin',origin).send({token:forcedToken,password:'synthetic-staff-recovery-123'})).status,200);
 // Stage replacement, then prove failure does not disable old successful sender.
 const replacement={...draft,sender:'new@fixture.test',password:'SyntheticReplacement123+/='};
 const changed=await post('',{revision:status.revision,...replacement});assert.equal(changed.status,200);status=changed.body;
 assert.equal(status.active.sender,draft.sender);assert.equal(status.draft.sender,replacement.sender);assert.equal(status.canActivate,false);
 await otherService.send('test','isolation@fixture.test');assert.equal((await inbox('isolation@fixture.test','Fajify email configuration test')).From.Address,draft.sender);
 await owner.query("UPDATE platform_email_settings SET last_test_at=now()-interval '61 seconds'");
 reject=true;const failed=await post('/test',{revision:status.revision});assert.equal(failed.status,503);assert.equal(failed.body.error.code,'SMTP_AUTH_REJECTED');assert.ok(!JSON.stringify(failed.body).includes(replacement.password));reject=false;
 status=(await get()).body;assert.equal(status.active.sender,draft.sender);assert.equal(status.canActivate,false);
 await owner.query("UPDATE platform_email_settings SET last_test_at=now()-interval '61 seconds'");
 const retest=await post('/test',{revision:status.revision});assert.equal(retest.status,200);status=retest.body;
 const rotated=await post('/activation',{revision:status.revision,enabled:true});assert.equal(rotated.status,200);status=rotated.body;
 assert.equal(status.active.sender,replacement.sender);
 await otherService.send('test','rotation@fixture.test');assert.equal((await inbox('rotation@fixture.test','Fajify email configuration test')).From.Address,replacement.sender);
 await owner.query("UPDATE auth_session SET mfa_verified_at=now()-interval '6 minutes' WHERE user_id=$1",[head]);
 assert.equal((await post('/activation',{revision:status.revision,enabled:false})).status,403);
 assert.equal((await step(auth,factor.body.backupCodes[1])).status,201);
 assert.equal((await post('/activation',{revision:status.revision,enabled:false})).status,200);
 assert.equal(await service.available(),false);assert.equal(await otherService.available(),false);
 await assert.rejects(()=>otherService.send('test','disabled@fixture.test'),{status:503});
 assert.ok(delivered.every(item=>item.recipient.endsWith('@fixture.test')));
 const audit=await owner.query("SELECT operation,reason FROM admin_action_events WHERE resource_id='platform_email' ORDER BY occurred_at");
 assert.deepEqual(audit.rows.map(r=>r.operation),['email.draft_saved','email.test_requested','email.test_accepted','email.activated','email.draft_saved','email.test_requested','email.test_failed','email.test_requested','email.test_accepted','email.activated','email.disabled']);
 assert.ok(!JSON.stringify(audit.rows).includes(draft.password));
});
