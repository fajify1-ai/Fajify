import 'reflect-metadata';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createServer} from 'node:net';
import {Pool} from 'pg';
import {Test} from '@nestjs/testing';
import request from 'supertest';
import {IdentityModule} from '../src/auth/identity.module';
import {DatabaseModule} from '../src/database.module';
import {BetterAuthService} from '../src/auth/better-auth.service';
import {DATABASE_POOL} from '../src/tokens';
import {setupApi} from '../src/main';
import type {NestExpressApplication} from '@nestjs/platform-express';

function startSmtpSink(){
 const messages:string[]=[];
 const server=createServer(socket=>{
  socket.write('220 localhost ESMTP test sink\r\n');
  let input='';let collecting=false;let lines:string[]=[];
  socket.on('data',chunk=>{
   input+=chunk.toString();
   let end=input.indexOf('\r\n');
   while(end>=0){
    const line=input.slice(0,end);input=input.slice(end+2);
    if(collecting){
     if(line==='.'){
      collecting=false;messages.push(lines.join('\r\n'));lines=[];
      socket.write('250 Message accepted\r\n');
     }else lines.push(line.startsWith('..')?line.slice(1):line);
    }else if(/^EHLO|^HELO/i.test(line))socket.write('250-localhost\r\n250 SIZE 52428800\r\n');
    else if(/^DATA$/i.test(line)){collecting=true;socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');}
    else if(/^QUIT$/i.test(line))socket.write('221 Bye\r\n');
    else socket.write('250 OK\r\n');
    end=input.indexOf('\r\n');
   }
  });
 });
 return new Promise<{messages:string[];port:number;close:()=>Promise<void>}>((resolve,reject)=>{
  server.once('error',reject);
  server.listen(0,'127.0.0.1',()=>{
   const address=server.address();
   if(!address||typeof address==='string'){reject(new Error('SMTP test sink did not bind to a TCP port'));return;}
   resolve({messages,port:address.port,close:()=>new Promise<void>((done,fail)=>server.close(error=>error?fail(error):done()))});
  });
 });
}

test('Better Auth: native bearer and web cookie lifecycle, recovery and authorization',async()=>{
 const url=process.env.FAJI_AUTH_TEST_DATABASE_URL;
 assert.ok(url,'Set FAJI_AUTH_TEST_DATABASE_URL to a fresh disposable database');
 assert.match(new URL(url).pathname,/^\/fajify_auth_test/);
 const pool=new Pool({connectionString:url});
 const smtp=await startSmtpSink();
 process.env.NODE_ENV='test';
 process.env.BETTER_AUTH_SECRET='disposable-auth-test-secret-over-thirty-two-characters';
 process.env.BETTER_AUTH_URL='http://localhost:3001';
 process.env.FAJI_WEB_ORIGINS='http://localhost:3000/,https://preview.fajify.com';
 process.env.FAJI_REGISTRATION_ENABLED='true';
 process.env.FAJI_MANAGED_EMAIL_ENABLED='false';
 process.env.FAJI_EMAIL_DELIVERY_ENABLED='true';
 process.env.FAJI_TRUSTED_PROXY_CIDRS='127.0.0.1/32';
 process.env.SMTP_URL=`smtp://127.0.0.1:${smtp.port}`;
 process.env.AUTH_EMAIL_FROM='Fajify Test <auth@example.test>';
 // Authentication fixture intentionally does not install unrelated PostGIS domain tables.
 await pool.query(`CREATE TABLE user_profiles(id uuid DEFAULT gen_random_uuid(),identity_subject varchar(255) UNIQUE, display_name varchar(120),phone_number varchar(32),date_of_birth date,home_address varchar(500),terms_accepted_at timestamptz, suspended boolean DEFAULT false);
 CREATE TABLE business_onboarding(id uuid,status text,applicant_subject varchar(255),display_name text);
 CREATE TABLE account_kyc_verifications(identity_subject varchar(255),status text,rejection_reason text,submitted_at timestamptz,reviewed_at timestamptz);
 `);
 await pool.query(readFileSync(resolve(__dirname,'../../../packages/database/migrations/0002_identity_authorization.sql'),'utf8'));
 await pool.query(`CREATE TABLE revoked_identity_sessions(identity_subject varchar(255),session_id varchar(255),PRIMARY KEY(identity_subject,session_id));`);
 await pool.query(readFileSync(resolve(__dirname,'../../../packages/database/migrations/0104_better_auth.sql'),'utf8'));
 await pool.query(readFileSync(resolve(__dirname,'../../../packages/database/migrations/0105_auth_claims_and_factors.sql'),'utf8'));
 await pool.query(readFileSync(resolve(__dirname,'../../../packages/database/migrations/0107_password_session_revocation.sql'),'utf8'));
 await pool.query(readFileSync(resolve(__dirname,'../../../packages/database/migrations/0108_retire_prelaunch_identity_claims.sql'),'utf8'));
 await pool.query(`CREATE TABLE business_orders(customer_subject varchar(255));
 CREATE TABLE business_reservations(customer_subject varchar(255));
 CREATE TABLE customer_wishlist(customer_subject varchar(255));
 CREATE TABLE customer_reviews(customer_subject varchar(255));
 CREATE TABLE customer_notifications(customer_subject varchar(255));
 CREATE TABLE customer_support_cases(customer_subject varchar(255));
 CREATE TABLE customer_plans(customer_subject varchar(255));
 CREATE TABLE customer_plan_evaluations(customer_subject varchar(255));
 CREATE TABLE customer_plan_feedback(customer_subject varchar(255));
 CREATE TABLE ride_requests(customer_subject varchar(255));
 CREATE TABLE ride_fare_quotes(customer_subject varchar(255));
 CREATE TABLE web_carts(subject varchar(255));
 CREATE TABLE web_customer_events(subject varchar(255));
 CREATE TABLE customer_support_notifications(customer_subject varchar(255));
 CREATE TABLE customer_booking_ride_links(customer_subject varchar(255));
 CREATE TABLE paid_holds(customer_subject varchar(255));`);
 await pool.query(`INSERT INTO auth_user(id,name,email) VALUES
  ('legacy-business','Legacy Business','legacy-business@example.test'),
  ('legacy-customer','Legacy Customer','legacy-customer@example.test'),
  ('legacy-ambiguous','Legacy Ambiguous','legacy-ambiguous@example.test'),
  ('legacy-admin','Legacy Admin','legacy-admin@example.test');
 INSERT INTO business_onboarding(id,status,applicant_subject) VALUES(gen_random_uuid(),'pending','legacy-business'),(gen_random_uuid(),'pending','legacy-ambiguous');
 INSERT INTO customer_wishlist(customer_subject) VALUES('legacy-customer'),('legacy-ambiguous');
 INSERT INTO application_roles(identity_subject,role) VALUES('legacy-admin','platform-admin');`);
 await pool.query(readFileSync(resolve(__dirname,'../../../packages/database/migrations/0117_exclusive_account_types.sql'),'utf8'));
 await pool.query(readFileSync(resolve(__dirname,'../../../packages/database/migrations/0127_business_retirement.sql'),'utf8'));
 // Keep the narrow disposable fixture aligned with the live Admin password-reset guard.
 await pool.query(readFileSync(resolve(__dirname,'../../../packages/database/migrations/0141_admin_staff_password_resets.sql'),'utf8'));
 // Identity projection requires the new scoped Door assignments read, without installing unrelated domains.
 await pool.query(`CREATE TABLE business_branches(id uuid,business_id uuid,name text,active bool,archived_at timestamptz);
 CREATE TABLE business_catalogue(id uuid,business_id uuid,branch_id uuid,name text,active bool,kind text,UNIQUE(id,business_id,branch_id));
 CREATE TABLE business_event_config(catalogue_id uuid PRIMARY KEY,business_id uuid,branch_id uuid,starts_at timestamptz,ends_at timestamptz);`);
 await pool.query(readFileSync(resolve(__dirname,'../../../packages/database/migrations/0151_event_door_staff.sql'),'utf8'));
 await pool.query('ALTER TABLE business_onboarding ADD PRIMARY KEY(id); ALTER TABLE business_branches ADD UNIQUE(id,business_id)');
 await pool.query(readFileSync(resolve(__dirname,'../../../packages/database/migrations/0155_merchant_custom_roles.sql'),'utf8'));

 const legacyTypes=await pool.query<{id:string;account_type:string|null;roles:string[]}>('SELECT u.id,u.account_type,coalesce(array_agg(r.role) FILTER(WHERE r.role IS NOT NULL),ARRAY[]::text[]) AS roles FROM auth_user u LEFT JOIN application_roles r ON r.identity_subject=u.id WHERE u.id LIKE $1 GROUP BY u.id ORDER BY u.id',['legacy-%']);
 assert.deepEqual(legacyTypes.rows.map(row=>[row.id,row.account_type,row.roles.sort()]),[
  ['legacy-admin','admin',['platform-admin']],
  ['legacy-ambiguous',null,[]],
  ['legacy-business','business',['merchant']],
  ['legacy-customer','customer',['customer']],
 ]);
 const module=await Test.createTestingModule({imports:[DatabaseModule,IdentityModule]}).overrideProvider(DATABASE_POOL).useValue(pool).compile();
 const app=module.createNestApplication<NestExpressApplication>({bodyParser:false});
 app.use('/api/auth',(req:import('node:http').IncomingMessage,res:import('node:http').ServerResponse,next:(error?:unknown)=>void)=>{module.get(BetterAuthService).handle(req,res).catch(next);});
 app.useBodyParser('json');setupApi(app);await app.init();
 const http=app.getHttpServer();const password='correct-horse-disposable-123';const email='auth-test@example.test';
 const auth=(token:string)=>({'Authorization':`Bearer ${token}`});
 try{
  const registration={name:'Auth Test',email,password,accountType:'customer',username:'auth_test',phoneNumber:'+2348012345678',dateOfBirth:'1998-02-01',homeAddress:'Test address',termsAccepted:true};
  const created=await request(http).post('/api/auth/sign-up/email').set('Origin','http://localhost:3000').set('x-faji-client-ip','198.51.100.1').send(registration);
  assert.equal(created.status,200,JSON.stringify(created.body));
  assert.equal(created.body.user.emailVerified,false);
  assert.equal(smtp.messages.length,0,'registration must not attempt email delivery');
  const unverifiedLogin=await request(http).post('/api/auth/sign-in/email').set('Origin','http://localhost:3000').set('x-faji-client-ip','198.51.100.10').set('x-faji-auth-audience','customer').send({email,password});
  assert.equal(unverifiedLogin.status,200,'email verification is not a global login prerequisite');
  assert.equal((await request(http).post('/api/auth/sign-in/email').set('Origin','http://localhost:3000').set('x-faji-client-ip','198.51.100.11').set('x-faji-auth-audience','business').send({email,password})).status,401,'Customer credentials cannot sign in to Business');
  assert.equal((await request(http).post('/api/auth/sign-in/email').set('Origin','http://localhost:3000').set('x-faji-client-ip','198.51.100.12').send({email,password})).status,401,'sign-in without a selected experience is rejected');
  const resend=await request(http).post('/api/auth/send-verification-email').set('Origin','https://preview.fajify.com').send({email,callbackURL:'https://preview.fajify.com/login'});
  assert.equal(resend.status,200,`trusted staging origin can request verification delivery: ${JSON.stringify(resend.body)}`);
  const verificationMail=smtp.messages.filter(message=>message.includes('Verify your email address')).at(-1);
  assert.ok(verificationMail,'explicit resend must deliver a verification email');
  const decodedVerificationMail=verificationMail.replace(/=\r?\n/g,'').replace(/=3D/gi,'=');
  const verificationLink=decodedVerificationMail.match(/http:\/\/localhost:3001\/api\/auth\/verify-email\?[^\s]+/)?.[0];
  assert.ok(verificationLink,'verification email must contain the Better Auth verification URL');
  const verificationURL=new URL(verificationLink);
  const verificationResponse=await request(http).get(verificationURL.pathname+verificationURL.search);
  assert.ok(verificationResponse.status<400,`verification link must complete (HTTP ${verificationResponse.status}: ${verificationResponse.text})`);
  assert.equal((await pool.query('SELECT email_verified FROM auth_user WHERE email=$1',[email])).rows[0].email_verified,true);
  const duplicate=await request(http).post('/api/auth/sign-up/email').set('Origin','http://localhost:3000').set('x-faji-client-ip','198.51.100.2').send(registration);
  assert.ok(duplicate.status>=400,'duplicate email must not create another account');
  const missingTerms=await request(http).post('/api/auth/sign-up/email').set('Origin','http://localhost:3000').set('x-faji-client-ip','198.51.100.3').send({...registration,email:'no-terms@example.test',termsAccepted:false});
  assert.equal(missingTerms.status,400,'terms acceptance must be validated by the API');
  const invalid=await request(http).post('/api/auth/sign-up/email').set('Origin','http://localhost:3000').set('x-faji-client-ip','198.51.100.4').send({...registration,email:'invalid'});
  assert.ok(invalid.status>=400,'invalid registration data must be rejected');
  assert.equal((await pool.query('SELECT count(*)::int AS count FROM auth_user WHERE email=$1',[email])).rows[0].count,1);
  const token=created.body.token;assert.equal(typeof token,'string');
  const cookies=created.headers['set-cookie'];assert.ok(cookies);
  assert.match(String(cookies),/HttpOnly/i);assert.match(String(cookies),/SameSite=Lax/i);
  const me=await request(http).get('/api/v1/auth/me').set(auth(token));
  assert.equal(me.status,200,JSON.stringify(me.body));assert.deepEqual(me.body.roles,['customer']);assert.equal(me.body.accountType,'customer');
  const subject=me.body.subject;
  await assert.rejects(pool.query("UPDATE auth_user SET account_type='business' WHERE id=$1",[subject]),/Account type is immutable/);
  const businessEmail='business-auth-test@example.test';
  const businessCreated=await request(http).post('/api/auth/sign-up/email').set('Origin','http://localhost:3000').set('x-faji-client-ip','198.51.100.5').send({...registration,name:'Business Auth Test',email:businessEmail,accountType:'business'});
  assert.equal(businessCreated.status,200,JSON.stringify(businessCreated.body));
  const businessIdentity=await request(http).get('/api/v1/auth/me').set(auth(businessCreated.body.token));
  assert.equal(businessIdentity.status,200,JSON.stringify(businessIdentity.body));assert.equal(businessIdentity.body.accountType,'business');assert.deepEqual(businessIdentity.body.roles,['merchant']);assert.deepEqual(businessIdentity.body.doorEvents,[]);assert.deepEqual(businessIdentity.body.merchantAssignments,[]);
  assert.equal((await request(http).post('/api/auth/sign-in/email').set('Origin','http://localhost:3000').set('x-faji-client-ip','198.51.100.13').set('x-faji-auth-audience','business').send({email:businessEmail,password})).status,200,'Business credentials authenticate in Business');
  assert.equal((await request(http).post('/api/auth/sign-in/email').set('Origin','http://localhost:3000').set('x-faji-client-ip','198.51.100.14').set('x-faji-auth-audience','customer').send({email:businessEmail,password})).status,401,'Business credentials cannot sign in to Customer');
  const getSession=(audience:string)=>request(http).get('/api/auth/get-session').set(auth(token)).set('x-faji-auth-audience',audience);
  assert.equal((await getSession('customer')).body.user.id,subject);
  assert.equal((await getSession('business')).status,401,'raw session lookup must enforce the requested account audience');
  assert.equal((await getSession('admin')).status,401);
  await pool.query(`INSERT INTO auth_account(id,account_id,provider_id,user_id,password)
   SELECT 'legacy-credential','legacy-ambiguous','credential','legacy-ambiguous',password
   FROM auth_account WHERE user_id=$1 AND provider_id='credential'`,[subject]);
  for(const [audience,ip] of [['customer','198.51.100.24'],['business','198.51.100.25']]){
   const legacyLogin=await request(http).post('/api/auth/sign-in/email')
    .set('x-faji-client-ip',ip).set('x-faji-auth-audience',audience)
    .send({email:'legacy-ambiguous@example.test',password});
   assert.equal(legacyLogin.status,401,'unclassified credentials remain restricted');
  }
  const adminSignup=await request(http).post('/api/auth/sign-up/email').set('x-faji-client-ip','198.51.100.18').send({...registration,email:'public-admin@example.test',accountType:'admin'});
  assert.equal(adminSignup.status,400);
  const mismatchedSignup=await request(http).post('/api/auth/sign-up/email').set('x-faji-client-ip','198.51.100.19').set('x-faji-auth-audience','business').send({...registration,email:'mismatched@example.test'});
  assert.equal(mismatchedSignup.status,400);
  const elevatedSignup=await request(http).post('/api/auth/sign-up/email').set('x-faji-client-ip','198.51.100.21').send({...registration,email:'elevated@example.test',roles:['platform-admin']});
  assert.equal(elevatedSignup.status,400);
  assert.equal((await pool.query("SELECT 1 FROM auth_user WHERE email IN ('public-admin@example.test','mismatched@example.test','elevated@example.test')")).rowCount,0);
  await pool.query(`CREATE FUNCTION test_reject_signup_credential() RETURNS trigger LANGUAGE plpgsql AS $$
   BEGIN
    IF EXISTS(SELECT 1 FROM auth_user WHERE id=NEW.user_id AND email='rollback-test@example.test') THEN
     RAISE EXCEPTION 'Test credential write failure';
    END IF;
    RETURN NEW;
   END $$;
   CREATE TRIGGER test_reject_signup_credential BEFORE INSERT ON auth_account
    FOR EACH ROW EXECUTE FUNCTION test_reject_signup_credential();`);
  const rollbackRegistration={...registration,email:'rollback-test@example.test'};
  const failedSignup=await request(http).post('/api/auth/sign-up/email').set('x-faji-client-ip','198.51.100.22').send(rollbackRegistration);
  assert.ok(failedSignup.status>=400);
  assert.equal((await pool.query('SELECT 1 FROM auth_user WHERE email=$1',[rollbackRegistration.email])).rowCount,0);
  await pool.query('DROP TRIGGER test_reject_signup_credential ON auth_account');
  assert.equal((await request(http).post('/api/auth/sign-up/email').set('x-faji-client-ip','198.51.100.23').send(rollbackRegistration)).status,200);
  const profile=await pool.query('SELECT display_name,phone_number,terms_accepted_at FROM user_profiles WHERE identity_subject=$1',[subject]);
  assert.equal(profile.rows[0].display_name,'Auth Test');assert.equal(profile.rows[0].phone_number,'+2348012345678');assert.ok(profile.rows[0].terms_accepted_at);
  const cookie=(cookies as unknown as string[]).map(c=>c.split(';')[0]).join('; ');
  assert.equal((await request(http).get('/api/v1/auth/me').set('Cookie',cookie)).status,200);
  assert.equal((await request(http).get('/api/v1/auth/me').set(auth('forged-session'))).status,401);
  assert.equal((await request(http).post('/api/auth/sign-in/email').set('x-faji-client-ip','198.51.100.15').set('x-faji-auth-audience','customer').send({email,password:'incorrect-password'})).status,401);
  assert.equal((await request(http).post('/api/auth/sign-in/email').set('Origin','https://evil.example').send({email,password})).status,403);
  await pool.query('UPDATE account_access SET suspended=true WHERE identity_subject=$1',[subject]);
  assert.equal((await request(http).get('/api/v1/auth/me').set(auth(token))).status,403);
  assert.equal((await getSession('customer')).status,401);
  assert.equal((await request(http).post('/api/auth/sign-in/email').set('x-faji-client-ip','198.51.100.20').set('x-faji-auth-audience','customer').send({email,password})).status,401);
  await pool.query('UPDATE account_access SET suspended=false WHERE identity_subject=$1',[subject]);
  const recoveryMailCount=smtp.messages.length;
  const recoveryUrl='http://localhost:3000/business/recover';
  const recoveryRequest=(address:string,ip:string)=>request(http).post('/api/auth/request-password-reset').set('Origin','http://localhost:3000').set('x-faji-client-ip',ip).set('x-faji-auth-audience','business').send({email:address,redirectTo:recoveryUrl});
  const unknownBusinessRecovery=await recoveryRequest('unknown-business@example.test','198.51.100.50');
  const customerAsBusinessRecovery=await recoveryRequest(email,'198.51.100.51');
  assert.equal(unknownBusinessRecovery.status,200);
  assert.equal(customerAsBusinessRecovery.status,200);
  assert.deepEqual(customerAsBusinessRecovery.body,unknownBusinessRecovery.body,'wrong-audience and unknown-email responses are indistinguishable');
  for(let i=0;i<3;i++)assert.equal((await recoveryRequest('unknown-business@example.test','198.51.100.57')).status,200);
  assert.equal((await recoveryRequest('unknown-business@example.test','198.51.100.57')).status,429,'Better Auth preserves its recovery request rate limit');
  assert.equal(smtp.messages.length,recoveryMailCount);
  assert.equal((await pool.query("SELECT 1 FROM auth_verification WHERE identifier LIKE 'reset-password:%'")).rowCount,0,'no token issued for another audience');

  assert.equal((await request(http).post('/api/auth/request-password-reset').send({email,redirectTo:'http://localhost:3000/reset-password'})).status,200);
  const verification=await pool.query("SELECT value FROM auth_verification WHERE identifier LIKE 'reset-password:%'");
  assert.equal(verification.rowCount,1);
  // Better Auth stores the recovery token in the identifier, user ID as value.
  const records=await pool.query("SELECT identifier FROM auth_verification WHERE identifier LIKE 'reset-password:%'");
  const resetToken=records.rows[0].identifier.slice('reset-password:'.length);
  const nextPassword=password+'-new';
  const crossAudienceReset=await request(http).post('/api/auth/reset-password').set('x-faji-client-ip','198.51.100.52').set('x-faji-auth-audience','business').send({token:resetToken,newPassword:nextPassword});
  assert.equal(crossAudienceReset.status,400,'Business cannot consume an existing Customer recovery token');
  const reset=await request(http).post('/api/auth/reset-password').send({token:resetToken,newPassword:nextPassword});
  assert.equal(reset.status,200,JSON.stringify(reset.body));
  assert.equal((await request(http).get('/api/v1/auth/me').set(auth(token))).status,401,'reset revokes prior sessions');
  assert.notEqual((await request(http).post('/api/auth/reset-password').send({token:resetToken,newPassword:password})).status,200,'reset token is single use');
  const login=await request(http).post('/api/auth/sign-in/email').set('Origin','http://localhost:3000').set('x-faji-client-ip','198.51.100.16').set('x-faji-auth-audience','customer').send({email,password:nextPassword});
  assert.equal(login.status,200,JSON.stringify(login.body));
  const loginCookies=login.headers['set-cookie'];
  assert.ok(loginCookies,'successful login must establish a browser session cookie');
  const browserCookie=(Array.isArray(loginCookies)?loginCookies:[loginCookies]).map(cookie=>cookie.split(';')[0]).join('; ');
  assert.equal((await request(http).get('/api/v1/auth/me').set('Cookie',browserCookie)).status,200,'browser session persists across requests');
  const nextToken=login.body.token;
  assert.equal((await request(http).post('/api/auth/sign-out').set('Origin','http://localhost:3000').set('Cookie',browserCookie).send({})).status,200);
  assert.equal((await request(http).get('/api/v1/auth/me').set('Cookie',browserCookie)).status,401,'logout revokes browser session');
  assert.equal((await request(http).get('/api/v1/auth/me').set(auth(nextToken))).status,401,'logout revokes native token');
  const beforeBusinessMail=smtp.messages.length;
  const businessRequest=await recoveryRequest(businessEmail,'198.51.100.53');
  assert.equal(businessRequest.status,200);
  assert.deepEqual(businessRequest.body,unknownBusinessRecovery.body);
  for(let i=0;i<100&&smtp.messages.length===beforeBusinessMail;i++)await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(smtp.messages.length,beforeBusinessMail+1,'only the matched Business account receives a recovery email');
  const businessRecovery=(await pool.query("SELECT identifier FROM auth_verification WHERE identifier LIKE 'reset-password:%' AND value=(SELECT id FROM auth_user WHERE email=$1)",[businessEmail])).rows[0];
  assert.ok(businessRecovery);
  const businessToken=businessRecovery.identifier.slice('reset-password:'.length);
  assert.match(businessToken,/^[A-Za-z0-9_-]{24}$/);
  const businessMail=smtp.messages.at(-1)!;
  assert.ok(businessMail.includes(businessEmail),'recovery mail uses account-owned email');
  // The URL may be quoted-printable encoded; the opaque token is included
  // in the plaintext MIME part and in the callback, and the reset UI accepts it.
  const businessLink=await request(http).get('/api/auth/reset-password/'+businessToken).query({callbackURL:recoveryUrl});
  assert.equal(businessLink.status,302);
  assert.equal(new URL(businessLink.headers.location).searchParams.get('token'),businessToken);
  assert.equal(new URL(businessLink.headers.location).pathname,'/business/recover');
  const businessReset=(token:string,ip:string)=>request(http).post('/api/auth/reset-password').set('Origin','http://localhost:3000').set('x-faji-client-ip',ip).set('x-faji-auth-audience','business').send({token,newPassword:nextPassword});
  assert.equal((await businessReset(businessToken,'198.51.100.54')).status,200);
  assert.equal((await request(http).get('/api/v1/auth/me').set(auth(businessCreated.body.token))).status,401,'Business reset revokes prior session');
  assert.equal((await businessReset(businessToken,'198.51.100.55')).status,400,'Business reset token cannot be replayed');
  assert.equal((await request(http).post('/api/auth/sign-in/email').set('x-faji-client-ip','198.51.100.56').set('x-faji-auth-audience','business').send({email:businessEmail,password:nextPassword})).status,200);
  const another=await request(http).post('/api/auth/sign-in/email').set('x-faji-client-ip','198.51.100.17').set('x-faji-auth-audience','customer').send({email,password:nextPassword});
  await pool.query("UPDATE auth_session SET expires_at=now()-interval '1 second'");
  assert.equal((await request(http).get('/api/v1/auth/me').set(auth(another.body.token))).status,401,'expired session rejected');
 }finally{await app.close();await smtp.close();}
});
