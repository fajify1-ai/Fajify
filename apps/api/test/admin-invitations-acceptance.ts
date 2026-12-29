import 'reflect-metadata';
import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {Test} from '@nestjs/testing';
import request from 'supertest';
import type {NestExpressApplication} from '@nestjs/platform-express';
import {AdminOperationsModule} from '../src/admin/admin.module';
import {IdentityModule} from '../src/auth/identity.module';
import {BetterAuthService} from '../src/auth/better-auth.service';
import {DatabaseModule} from '../src/database.module';
import {setupApi} from '../src/main';
import {DATABASE_POOL} from '../src/tokens';
import {assertDisposable} from '../../../packages/database/scripts/disposable-target';

const database=new Pool({connectionString:process.env.FAJI_DATABASE_URL});
const runtime=new Pool({connectionString:process.env.FAJI_RUNTIME_DATABASE_URL});
const origin='http://127.0.0.1:3002',anotherOrigin='http://127.0.0.1:3003';
const head='staff-invite-head-fixture',headEmail='head-staff@fixture.test';
const password='disposable-invite-fixture-password';
const invite='/api/v1/admin/access/staff-invitations';
const accept='/api/auth/faji/accept-staff-invitation';
let app:NestExpressApplication;
let mail:URL;

before(async()=>{
 await assertDisposable(database);
 await assertDisposable(runtime);
 // Fixture isolation: prior disposable acceptance cases can share the loopback IP.
 // Do not relax production rate limits; use a fresh limiter baseline for this scenario.
 await database.query('DELETE FROM auth_rate_limit');
 mail=new URL(process.env.FAJI_TEST_MAILPIT_URL??'');
 assert.equal(mail.protocol,'http:');
 assert.equal(mail.hostname,'127.0.0.1');
 Object.assign(process.env,{
  NODE_ENV:'test',BETTER_AUTH_SECRET:'disposable-admin-invitations-test-secret',BETTER_AUTH_URL:'http://127.0.0.1:3001',
  FAJI_WEB_ORIGINS:origin+','+anotherOrigin,FAJI_PLATFORM_ADMIN_OWNER_EMAIL:headEmail,FAJI_EMAIL_DELIVERY_ENABLED:'true',FAJI_REGISTRATION_ENABLED:'true'
 });
 const module=await Test.createTestingModule({imports:[DatabaseModule,IdentityModule,AdminOperationsModule]})
  .overrideProvider(DATABASE_POOL).useValue(runtime).compile();
 app=module.createNestApplication<NestExpressApplication>({bodyParser:false});
 app.use('/api/auth',(req:import('express').Request,res:import('express').Response,next:import('express').NextFunction)=>{
  if(req.originalUrl.startsWith('/api/auth/faji/'))return next();
  return module.get(BetterAuthService).handle(req,res).catch(next);
 });
 app.useBodyParser('json');
 setupApi(app);
 await app.init();
 const hash=await module.get(BetterAuthService).hashStaffPassword(password);
 await database.query("INSERT INTO auth_user(id,name,email,email_verified,account_type) VALUES($1,'Head Admin',$2,true,'admin')",[head,headEmail]);
 await database.query("INSERT INTO auth_account(id,account_id,provider_id,user_id,password) VALUES($1,$2,'credential',$2,$3)",[randomUUID(),head,hash]);
 await database.query("INSERT INTO application_roles(identity_subject,role) VALUES($1,'platform-admin')",[head]);
 await database.query("INSERT INTO platform_admin_owner(identity_subject,configured_by) VALUES($1,'disposable-test')",[head]);
});

after(async()=>{if(app)await app.close();else await runtime.end();await database.end();});

function authenticatorCode(uri:string){
 const secret=new URL(uri).searchParams.get('secret')!;
 const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
 const bits=[...secret.replace(/=+$/,'')].map(character=>alphabet.indexOf(character).toString(2).padStart(5,'0')).join('');
 const key=Buffer.from(bits.match(/.{8}/g)!.map(byte=>parseInt(byte,2)));
 const counter=Buffer.alloc(8);
 counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
 const hmac=createHmac('sha1',key).update(counter).digest();
 return String((hmac.readUInt32BE(hmac[19]&15)&0x7fffffff)%1_000_000).padStart(6,'0');
}

async function tokenFor(email:string,path='staff-invitation'){
 const list=await fetch(new URL('/api/v1/messages',mail)).then(r=>r.json()) as {messages:{ID:string;To:{Address:string}[]}[]};
 const message=list.messages.find(item=>item.To.some(to=>to.Address===email));
 assert.ok(message,'The configured SMTP transport delivered an invitation to the work email');
 const content=await fetch(new URL('/api/v1/message/'+message.ID,mail)).then(r=>r.json()) as {Text:string};
 const link=content.Text.split(/\s+/).find(part=>part.startsWith(origin+'/'+path+'#'));
 assert.ok(link,'The email includes a signed staff link for the Admin origin');
 const token=new URL(link).hash.slice(1);
 assert.match(token,/^[a-f0-9-]{36}\.[A-Za-z0-9_-]{43}$/);
 return token;
}

test('staff invitations use Head Admin MFA, real SMTP, single-use acceptance, dedicated identities and audited scopes',async t=>{
 const http=request(app.getHttpServer());
 const signedIn=await http.post('/api/auth/sign-in/email').set('x-faji-auth-audience','admin').send({email:headEmail,password});
 assert.equal(signedIn.status,200);
 const ownerToken=signedIn.body.token as string;
 let ownerAuth='Bearer '+ownerToken;
 const draft={email:'new-staff@fixture.test',name:'Finance Staff',scopes:['finance.read'],reason:'Finance team staff access',requestKey:randomUUID()};
 const issue=(payload:typeof draft,bearer=ownerAuth)=>http.post(invite).set('Origin',origin).set('Authorization',bearer).send(payload);
 const acceptLink=(token:string,from=origin)=>http.post(accept).set('Origin',from).send({token,password});
 assert.equal((await issue(draft,'')).status,401);
 assert.equal((await http.post('/api/auth/faji/step-up').set('Authorization',ownerAuth).send({password})).status,201);
 assert.equal((await issue(draft)).status,403,'Password-only step-up cannot issue a staff invite');
 const factor=await http.post('/api/auth/two-factor/enable').set('Authorization',ownerAuth).send({password});
 assert.equal(factor.status,200);
 const verified=await http.post('/api/auth/two-factor/verify-totp').set('Authorization',ownerAuth).send({code:authenticatorCode(factor.body.totpURI)});
 assert.equal(verified.status,200);
 ownerAuth='Bearer '+(verified.headers['set-auth-token']??verified.body.token);
 assert.equal((await http.post('/api/auth/faji/step-up').set('Authorization',ownerAuth)
  .send({password,backupCode:factor.body.backupCodes[0]})).status,201);

 const first=await issue(draft);
 assert.equal(first.status,200,JSON.stringify(first.body));
 assert.equal(first.body.delivery,'sent');
 const same=await issue(draft);
 assert.equal(same.body.id,first.body.id);
 const link=await tokenFor(draft.email);
 assert.equal((await database.query('SELECT 1 FROM auth_user WHERE email=$1',[draft.email])).rowCount,0);
 assert.equal((await acceptLink(link,anotherOrigin)).status,409);
 const tampered=link.slice(0,37)+(link[37]==='Z'?'X':'Z')+link.slice(38);
 assert.equal((await acceptLink(tampered)).status,409);
 assert.equal((await http.post(accept).set('Origin',origin).send({token:link,password:'short'})).status,400);
 const accepted=await Promise.all([acceptLink(link),acceptLink(link)]);
 assert.deepEqual(accepted.map(response=>response.status).sort(),[200,409]);
 assert.deepEqual(accepted.find(response=>response.status===200)?.body,{accepted:true});

 const staffLogin=await http.post('/api/auth/sign-in/email').set('x-faji-auth-audience','admin').send({email:draft.email,password});
 assert.equal(staffLogin.status,200,JSON.stringify(staffLogin.body));
 const staffAuth='Bearer '+staffLogin.body.token;
 assert.equal((await http.post('/api/auth/faji/step-up').set('Authorization',staffAuth).send({password})).status,201);
 assert.equal((await http.get('/api/v1/auth/admin-session').set('Authorization',staffAuth)).status,200);
 assert.equal((await issue({...draft,requestKey:randomUUID(),email:'unauthorized@fixture.test'},staffAuth)).status,403);
 const staff=await database.query(`SELECT u.id,u.account_type,u.email_verified,g.scope
  FROM auth_user u JOIN admin_scope_grants g ON g.identity_subject=u.id AND g.active WHERE u.email=$1`,[draft.email]);
 assert.equal(staff.rowCount,1);
 assert.equal(staff.rows[0].scope,'finance.read');
 assert.equal(staff.rows[0].account_type,'admin');
 assert.equal(staff.rows[0].email_verified,true);

 await database.query("INSERT INTO auth_user(id,name,email,account_type) VALUES($1,'Buyer',$2,'customer')",[randomUUID(),'buyer@fixture.test']);
 assert.equal((await issue({...draft,requestKey:randomUUID(),email:'buyer@fixture.test'})).status,409);
 assert.equal((await database.query("SELECT account_type FROM auth_user WHERE email='buyer@fixture.test'")).rows[0].account_type,'customer');
 assert.equal((await http.post('/api/auth/sign-up/email').set('Origin',origin)
  .send({name:'Public signup',email:'public-admin@fixture.test',password,accountType:'admin',termsAccepted:true})).status,400);

 const second=await issue({...draft,requestKey:randomUUID(),email:'revoked-staff@fixture.test'});
 assert.equal(second.status,200,JSON.stringify(second.body));
 const supersededToken=await tokenFor('revoked-staff@fixture.test');
 const replacement=await issue({...draft,requestKey:randomUUID(),email:'revoked-staff@fixture.test'});
 assert.equal(replacement.status,200,JSON.stringify(replacement.body));
 assert.notEqual(replacement.body.id,second.body.id);
 assert.equal((await acceptLink(supersededToken)).status,409);
 const revokedToken=await tokenFor('revoked-staff@fixture.test');
 assert.ok(revokedToken.startsWith(replacement.body.id+'.'));
 assert.equal((await http.post(invite+'/'+replacement.body.id+'/revoke').set('Origin',origin).set('Authorization',ownerAuth)
  .send({reason:'Staff no longer joining',requestKey:randomUUID()})).body.changed,true);
 assert.equal((await acceptLink(revokedToken)).status,409);

 const expired=await issue({...draft,requestKey:randomUUID(),email:'expired-staff@fixture.test'});
 assert.equal(expired.status,200,JSON.stringify(expired.body));
 await database.query("UPDATE admin_staff_invitations SET expires_at=now()-interval '1 second' WHERE id=$1",[expired.body.id]);
 assert.equal((await acceptLink(await tokenFor('expired-staff@fixture.test'))).status,409);

 const firstHistory=await database.query("SELECT actor_subject,operation FROM admin_action_events WHERE resource_type='admin_invitation' AND resource_id IN ($1,$2)",[draft.email,first.body.id]);
 assert.deepEqual(firstHistory.rows.sort((a,b)=>a.operation.localeCompare(b.operation)),[
  {actor_subject:head,operation:'admin.staff.invite'},
  {actor_subject:staff.rows[0].id,operation:'admin.staff.invite_accept'}
 ]);
 const revokedHistory=await database.query("SELECT reason FROM admin_action_events WHERE resource_id=$1 AND operation='admin.staff.invite_revoke'",[replacement.body.id]);
 assert.deepEqual(revokedHistory.rows,[{reason:'Staff no longer joining'}]);
 const listed=await http.get(invite).set('Authorization',ownerAuth);
 assert.equal(listed.status,200);
 assert.deepEqual(new Set(listed.body.map((item:{status:string})=>item.status)),new Set(['accepted','revoked','expired']));
 assert.equal(JSON.stringify(listed.body).includes(link),false);

 await t.test('forced reset revokes access and replaces only the password after single-use email proof',async()=>{
  const subject=staff.rows[0].id as string;
  const login=(value:string)=>http.post('/api/auth/sign-in/email').set('x-faji-auth-audience','admin').send({email:draft.email,password:value});
  const resetPath=(target=subject)=>'/api/v1/admin/access/admins/'+target+'/password-reset';
  const resetRequest={reason:'Rotate staff credentials after disclosure',requestKey:randomUUID()};
  const reset=(payload=resetRequest,bearer=ownerAuth,target=subject)=>http.post(resetPath(target)).set('Origin',origin).set('Authorization',bearer).send(payload);
  const nextPassword='disposable-next-staff-password';
  const complete=(token:string,value=nextPassword,from=origin)=>http.post('/api/auth/faji/complete-staff-password-reset').set('Origin',from).send({token,password:value});

  assert.equal((await reset(resetRequest,staffAuth)).status,403);
  assert.equal((await reset(resetRequest,ownerAuth,head)).status,409);
  const buyer=await database.query("SELECT id FROM auth_user WHERE email='buyer@fixture.test'");
  assert.equal((await reset(resetRequest,ownerAuth,buyer.rows[0].id)).status,404);
  await database.query("UPDATE auth_session SET mfa_verified_at=now()-interval '6 minutes' WHERE user_id=$1",[head]);
  assert.equal((await reset()).status,403);
  assert.equal((await http.post('/api/auth/faji/step-up').set('Authorization',ownerAuth)
   .send({password,backupCode:factor.body.backupCodes[1]})).status,201);

  const staffFactor=await http.post('/api/auth/two-factor/enable').set('Authorization',staffAuth).send({password});
  assert.equal(staffFactor.status,200);
  const staffVerified=await http.post('/api/auth/two-factor/verify-totp').set('Authorization',staffAuth).send({code:authenticatorCode(staffFactor.body.totpURI)});
  assert.equal(staffVerified.status,200);
  const staffBearer='Bearer '+(staffVerified.headers['set-auth-token']??staffVerified.body.token);
  assert.equal((await http.post('/api/auth/faji/step-up').set('Authorization',staffBearer)
   .send({password,backupCode:staffFactor.body.backupCodes[0]})).status,201);
  assert.equal((await http.get('/api/v1/auth/admin-session').set('Authorization',staffBearer)).status,200);
  await database.query(`INSERT INTO auth_verification(id,identifier,value,expires_at)
   SELECT key,key,$1,now()+interval '1 hour' FROM unnest($2::text[]) AS identifiers(key)`,
   [subject,['reset-password:previous-fixture-token','trust-device-previous-fixture','2fa-previous-fixture']]);

  const requested=await reset();
  assert.deepEqual(requested.body,{delivery:'sent'});
  assert.equal(requested.status,200);
  const staleLink=await tokenFor(draft.email,'staff-password-reset');
  assert.equal((await reset()).status,200,'The same request key can retry delivery');
  assert.equal((await database.query('SELECT 1 FROM admin_staff_password_resets WHERE staff_subject=$1',[subject])).rowCount,1);
  assert.equal((await http.get('/api/v1/auth/admin-session').set('Authorization',staffBearer)).status,401);
  assert.equal((await database.query('SELECT 1 FROM auth_session WHERE user_id=$1',[subject])).rowCount,0);
  assert.equal((await database.query('SELECT 1 FROM auth_verification WHERE value=$1',[subject])).rowCount,0);
  assert.equal((await login(password)).status,401);
  await assert.rejects(runtime.query("INSERT INTO auth_session(id,token,user_id,expires_at) VALUES($1,$2,$3,now()+interval '1 hour')",
   [randomUUID(),randomUUID(),subject]),{message:'Staff password replacement is required'});
  const ordinaryReset=await http.post('/api/auth/reset-password').send({newPassword:nextPassword,token:'previous-fixture-token'});
  assert.equal(ordinaryReset.status,400);

  const staffList='/api/v1/admin/access/admins';
  const pending=await http.get(staffList).set('Authorization',ownerAuth);
  assert.equal(pending.body.find((row:{subject:string})=>row.subject===subject).passwordResetRequired,true);
  await database.query("UPDATE admin_staff_password_resets SET expires_at=now()-interval '1 minute' WHERE staff_subject=$1",[subject]);
  assert.equal((await complete(staleLink)).status,409);
  await database.query('DELETE FROM auth_rate_limit');
  assert.equal((await login(password)).status,401,'Expiring the link does not permit the old password');
  assert.equal((await reset({...resetRequest,requestKey:randomUUID()})).status,200);
  const liveLink=await tokenFor(draft.email,'staff-password-reset');
  assert.notEqual(liveLink,staleLink);
  assert.equal((await complete(staleLink)).status,409);
  assert.equal((await complete(liveLink,nextPassword,anotherOrigin)).status,409);
  assert.equal((await complete(link)).status,409,'An invitation token cannot reset a credential');
  assert.equal((await complete(liveLink,password)).status,400);
  const completed=await Promise.all([complete(liveLink),complete(liveLink)]);
  assert.deepEqual(completed.map(response=>response.status).sort(),[200,409]);
  assert.deepEqual(completed.find(response=>response.status===200)?.body,{completed:true});
  assert.equal((await login(password)).status,401);
  await database.query('DELETE FROM auth_rate_limit');
  // AccountGuard intentionally denies any session issued in the revocation second.
  // The synthetic reset can complete faster than one second; don't weaken that boundary.
  const cutoff=await database.query<{revoked_after:Date}>('SELECT revoked_after FROM account_access WHERE identity_subject=$1',[subject]);
  const nextSecond=(Math.floor(cutoff.rows[0].revoked_after.getTime()/1000)+1)*1000;
  await new Promise(resolve=>setTimeout(resolve,Math.max(0,nextSecond-Date.now()+25)));
  const staffRelogin=await login(nextPassword);
  assert.equal(staffRelogin.status,200);
  assert.equal(staffRelogin.body.twoFactorRedirect,true);
  assert.equal(staffRelogin.body.token,undefined);
  const cookies=(staffRelogin.headers['set-cookie'] as unknown as string[]).map(cookie=>cookie.split(';')[0]).join('; ');
  const approved=await http.post('/api/auth/two-factor/verify-backup-code').set('Cookie',cookies).send({code:staffFactor.body.backupCodes[1]});
  assert.equal(approved.status,200);
  const approvedBearer='Bearer '+(approved.headers['set-auth-token']??approved.body.token);
  assert.equal((await http.post('/api/auth/faji/step-up').set('Authorization',approvedBearer)
   .send({password:nextPassword,backupCode:staffFactor.body.backupCodes[2]})).status,201);
  assert.equal((await http.get('/api/v1/auth/admin-session').set('Authorization',approvedBearer)).status,200);
  const scope=await database.query('SELECT scope FROM admin_scope_grants WHERE identity_subject=$1 AND active',[subject]);
  assert.deepEqual(scope.rows,[{scope:'finance.read'}]);
  const updated=await http.get(staffList).set('Authorization',ownerAuth);
  assert.equal(updated.body.find((row:{subject:string})=>row.subject===subject).passwordResetRequired,false);
  const history=await database.query(`SELECT operation,actor_subject,reason FROM admin_action_events
   WHERE resource_id=$1 AND operation LIKE 'admin.staff.password_reset_%' ORDER BY occurred_at`,[subject]);
  assert.deepEqual(history.rows,[
   {operation:'admin.staff.password_reset_required',actor_subject:head,reason:resetRequest.reason},
   {operation:'admin.staff.password_reset_required',actor_subject:head,reason:resetRequest.reason},
   {operation:'admin.staff.password_reset_completed',actor_subject:subject,reason:null}
  ]);

 });

});
