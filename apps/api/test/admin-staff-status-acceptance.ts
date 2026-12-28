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
const origin='http://127.0.0.1:3002';
const head='staff-status-head-fixture',headEmail='head-status@fixture.test';
const password='disposable-status-fixture-password';
const staff='staff-status-fixture',staffEmail='staff-status@fixture.test';
let app:NestExpressApplication;

before(async()=>{
 await assertDisposable(database);
 await assertDisposable(runtime);
 // Fixture isolation: prior disposable acceptance cases can share the loopback IP.
 // Do not relax production rate limits; use a fresh limiter baseline for this scenario.
 await database.query('DELETE FROM auth_rate_limit');
 Object.assign(process.env,{
  NODE_ENV:'test',BETTER_AUTH_SECRET:'disposable-admin-status-test-secret',BETTER_AUTH_URL:'http://127.0.0.1:3001',
  FAJI_WEB_ORIGINS:origin,FAJI_PLATFORM_ADMIN_OWNER_EMAIL:headEmail,FAJI_EMAIL_DELIVERY_ENABLED:'false',FAJI_REGISTRATION_ENABLED:'true'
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
 await database.query("INSERT INTO auth_user(id,name,email,email_verified,account_type) VALUES($1,'Staff',$2,true,'admin')",[staff,staffEmail]);
 await database.query("INSERT INTO auth_account(id,account_id,provider_id,user_id,password) VALUES($1,$2,'credential',$2,$3)",[randomUUID(),staff,hash]);
 await database.query("INSERT INTO application_roles(identity_subject,role) VALUES($1,'platform-admin')",[staff]);
 await database.query("INSERT INTO admin_scope_grants(identity_subject,scope,granted_by) VALUES($1,'finance.read',$2)",[staff,head]);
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


test('only MFA Head Admin can suspend and restore staff, with an audit reason and permanent old-session denial',async()=>{
 const http=request(app.getHttpServer());
 const login=(email:string)=>http.post('/api/auth/sign-in/email').set('x-faji-auth-audience','admin').send({email,password}).expect(200);
 const headLogin=await login(headEmail),staffLogin=await login(staffEmail);
 let headAuth='Bearer '+headLogin.body.token;
 const staffAuth='Bearer '+staffLogin.body.token;
 const step=(bearer:string,backupCode?:string)=>http.post('/api/auth/faji/step-up').set('Authorization',bearer).send({password,backupCode}).expect(201);
 await step(headAuth);await step(staffAuth);
 const path='/api/v1/admin/access/admins/'+staff+'/status',reason='Disposable staff access lifecycle';
 const change=(suspended:boolean,bearer=headAuth,target=path,why:string|undefined=reason)=>http.post(target).set('Origin',origin)
  .set('Authorization',bearer).send({suspended,reason:why,requestKey:randomUUID()});
 assert.equal((await change(true)).status,403);
 assert.equal((await change(true,staffAuth)).status,403);
 const factor=await http.post('/api/auth/two-factor/enable').set('Authorization',headAuth).send({password}).expect(200);
 const verified=await http.post('/api/auth/two-factor/verify-totp').set('Authorization',headAuth).send({code:authenticatorCode(factor.body.totpURI)}).expect(200);
 headAuth='Bearer '+(verified.headers['set-auth-token']??verified.body.token);
 await step(headAuth,factor.body.backupCodes[0]);
 assert.equal((await change(true,headAuth,path,'')).status,400);
 assert.equal((await change(true,headAuth,'/api/v1/admin/access/admins/'+head+'/status')).status,409);
 const suspended=await change(true);
 assert.equal(suspended.status,200,JSON.stringify(suspended.body));
 assert.deepEqual(suspended.body,{changed:true,previousSuspended:false,suspended:true});
 assert.equal((await http.get('/api/v1/auth/admin-session').set('Authorization',staffAuth)).status,401);
 assert.equal((await database.query('SELECT 1 FROM auth_session WHERE user_id=$1',[staff])).rowCount,0);
 const restored=await change(false);
 assert.equal(restored.status,200,JSON.stringify(restored.body));
 assert.deepEqual(restored.body,{changed:true,previousSuspended:true,suspended:false});
 assert.equal((await http.get('/api/v1/auth/admin-session').set('Authorization',staffAuth)).status,401);
 assert.deepEqual((await database.query('SELECT scope FROM admin_scope_grants WHERE identity_subject=$1 AND active',[staff])).rows,[{scope:'finance.read'}]);
 const cutoff=await database.query<{revoked_after:Date}>('SELECT revoked_after FROM account_access WHERE identity_subject=$1',[staff]);
 await new Promise(resolve=>setTimeout(resolve,Math.max(0,(Math.floor(cutoff.rows[0].revoked_after.getTime()/1000)+1)*1000-Date.now()+25)));
 const renewed='Bearer '+(await login(staffEmail)).body.token;
 await step(renewed);
 assert.equal((await http.get('/api/v1/auth/admin-session').set('Authorization',renewed)).status,200);
 const statusHistory=await database.query(`SELECT operation,reason FROM admin_action_events
  WHERE resource_id=$1 AND operation IN ('admin.staff.suspend','admin.staff.restore') ORDER BY occurred_at`,[staff]);
 assert.deepEqual(statusHistory.rows,[
  {operation:'admin.staff.suspend',reason},{operation:'admin.staff.restore',reason}
 ]);
});
