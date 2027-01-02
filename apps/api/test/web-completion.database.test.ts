import {LocationModule} from '../src/location/location.module';
import 'reflect-metadata';
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {randomUUID,createHmac,createHash,generateKeyPairSync} from 'node:crypto';
import {Pool} from 'pg';
import {Test} from '@nestjs/testing';
import request from 'supertest';
import type {NestExpressApplication} from '@nestjs/platform-express';
import {assertDisposable} from '../../../packages/database/scripts/disposable-target';
import {applyMigrations} from '../../../packages/database/scripts/migrate';
import {grantM7Runtime} from '../../../packages/database/scripts/grant-m7-runtime';
import {grantPlatformProviderRuntime} from '../../../packages/database/scripts/grant-platform-provider-runtime';
import {DatabaseModule} from '../src/database.module';
import {IdentityModule} from '../src/auth/identity.module';
import {BetterAuthService} from '../src/auth/better-auth.service';
import {AdminOperationsModule} from '../src/admin/admin.module';
import {BusinessModule} from '../src/business/business.module';
import {WebCompletionModule} from '../src/web-completion/module';
import {PaymentsModule} from '../src/payments/payments.module';
import {WebCompletionService} from '../src/web-completion/service';
import {OnboardingBankResolver} from '../src/web-completion/payout-account';
import {DATABASE_POOL} from '../src/tokens';
import {setupApi,installApiJsonParsers} from '../src/main';
import {PaystackGateway} from '../src/payments/paystack.gateway';
import {FinanceLedger} from '../src/payments/finance-ledger.service';
import {CommerceLifecycle} from '../src/payments/commerce-lifecycle.service';
import {FinancialOperations} from '../src/payments/financial-operations.service';
import {PaymentsService} from '../src/payments/payments.service';
import {CustomerService} from '../src/customer/customer.service';
import {BusinessApprovalService} from '../src/auth/business-approval.service';
import {applicationSnapshot} from '../src/web-completion/onboarding';
import {registrationSmtpFixture} from './registration-smtp-fixture';
let registrationMail:Awaited<ReturnType<typeof registrationSmtpFixture>>;
const bankLookupCalls:string[]=[];
const bankResolver=new OnboardingBankResolver(async(input,options)=>{
 const url=new URL(String(input));assert.equal(url.origin,'https://api.paystack.co');assert.equal(options?.method,'GET');
 bankLookupCalls.push(url.pathname);
 if(url.pathname==='/bank')return Response.json({status:true,data:[{name:'Synthetic bank',code:'058',country:'Nigeria',currency:'NGN',active:true}]});
 if(url.pathname==='/bank/resolve'){
  return Response.json({status:true,data:{account_name:'Synthetic account owner',account_number:url.searchParams.get('account_number')}});
 }
 throw Error('Unexpected bank provider route in fixture');
});
import {ADMIN_SCOPES} from '../src/admin/admin-scope.guard';
import {resolveSmsSettings} from '../src/admin/provider-settings';
const owner=new Pool({connectionString:process.env.FAJI_DATABASE_URL}),runtime=new Pool({connectionString:process.env.FAJI_RUNTIME_DATABASE_URL});
let app:NestExpressApplication,a:{id:string;token:string;email:string},b:{id:string;token:string;email:string},customer:typeof a,otherCustomer:typeof a,business:string,application:string;
const auth=(user:{token:string})=>({Authorization:`Bearer ${user.token}`});
const api=()=>request(app.getHttpServer());
before(async()=>{
 await assertDisposable(owner);await applyMigrations(owner);await grantM7Runtime(owner,process.env.FAJI_RUNTIME_DATABASE_URL!);await grantPlatformProviderRuntime(owner,process.env.FAJI_RUNTIME_DATABASE_URL!);
 process.env.NODE_ENV='test';process.env.FAJI_TRUSTED_PROXY_CIDRS='127.0.0.1/32';process.env.BETTER_AUTH_SECRET='disposable-web-continuation-secret-over-thirty-two-characters';process.env.BETTER_AUTH_URL='http://localhost:3041';process.env.FAJI_WEB_ORIGINS='http://localhost:3000';process.env.FAJI_VERIFICATION_ENCRYPTION_KEY='12'.repeat(32);
 delete process.env.FAJI_BUSINESS_FCM_SERVICE_ACCOUNT;
 registrationMail=await registrationSmtpFixture();process.env.FAJI_MANAGED_EMAIL_ENABLED='false';process.env.FAJI_EMAIL_DELIVERY_ENABLED='true';process.env.SMTP_URL=registrationMail.url;process.env.AUTH_EMAIL_FROM='Fajify <test@example.test>';
 const module=await Test.createTestingModule({imports:[DatabaseModule,IdentityModule,WebCompletionModule,AdminOperationsModule,BusinessModule,LocationModule,PaymentsModule]}).overrideProvider(DATABASE_POOL).useValue(runtime).overrideProvider(OnboardingBankResolver).useValue(bankResolver).compile(); app=module.createNestApplication<NestExpressApplication>({bodyParser:false});app.use('/api/auth',(req:import('node:http').IncomingMessage,res:import('node:http').ServerResponse,next:(error?:unknown)=>void)=>{if((req as import('node:http').IncomingMessage&{originalUrl:string}).originalUrl.split('?')[0].startsWith('/api/auth/faji/'))return next();module.get(BetterAuthService).handle(req,res).catch(next);});installApiJsonParsers(app);setupApi(app);await app.init();
 let signupIp=1;
 async function signup(accountType:'business'|'customer'='business'){const result=await api().post('/api/auth/sign-up/email').set('x-faji-client-ip',`198.51.100.${signupIp++}`).send({name:'Disposable Web Test',email:`web-${randomUUID()}@example.test`,password:'Disposable-web-test-password-2026!',termsAccepted:true,accountType});assert.equal(result.status,200);return {id:result.body.user.id as string,token:result.body.token as string,email:result.body.user.email as string};}
 a=await signup();b=await signup();customer=await signup('customer');otherCustomer=await signup('customer');
 const applied=await api().post('/api/v1/business/onboarding').set(auth(a)).send({displayName:'Disposable completion merchant'});
 assert.equal(applied.status,201);application=applied.body.id;business=application;
 const identityImage='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jF9sAAAAASUVORK5CYII=';
 const kyc=await api().post('/api/v1/business/onboarding/account/kyc/documents').set(auth(a)).send({name:'government-id.png',mime:'image/png',base64:identityImage});
 assert.equal(kyc.status,200,JSON.stringify(kyc.body));
 const verification=app.get(WebCompletionService);
 await verification.decideKyc('synthetic-admin',a.id,'verified');
});
after(async()=>{await app?.close();await registrationMail?.close();await owner.end();});
const cookies=(r:request.Response)=>(r.headers['set-cookie'] as unknown as string[]??[]).map(c=>c.split(';')[0]).join('; ');
function totp(uri:string){const secret=new URL(uri).searchParams.get('secret')!;let bits='';for(const c of secret.replace(/=+$/,''))bits+='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c.toUpperCase()).toString(2).padStart(5,'0');const key=Buffer.from(bits.match(/.{8}/g)!.map(b=>parseInt(b,2)));const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));const hash=createHmac('sha1',key).update(counter).digest();return String((hash.readUInt32BE(hash[19]&15)&0x7fffffff)%1000000).padStart(6,'0');}
let reviewerIp=50;
async function scopedReviewer(){
 const actorId=randomUUID(),email=`review-${actorId}@example.test`,password='Disposable-web-test-password-2026!';
 const passwordHash=(await owner.query("SELECT password FROM auth_account WHERE user_id=$1 AND provider_id='credential'",[a.id])).rows[0].password;
 await owner.query("INSERT INTO auth_user(id,name,email,account_type) VALUES($1,'Disposable scoped reviewer',$2,'admin')",[actorId,email]);
 await owner.query("INSERT INTO auth_account(id,account_id,provider_id,user_id,password) VALUES($1,$1,'credential',$1,$2)",[actorId,passwordHash]);
 await owner.query("INSERT INTO application_roles(identity_subject,role) VALUES($1,'platform-admin')",[actorId]);
 const reviewer=await api().post('/api/auth/sign-in/email').set('x-faji-client-ip',`198.51.100.${reviewerIp++}`).set('x-faji-auth-audience','admin').send({email,password});assert.equal(reviewer.status,200);
 // Exercise enrollment and session-bound MFA instead of writing a password-only timestamp.
 const post=(path:string)=>api().post('/api/auth/'+path).set('x-faji-client-ip',`198.51.100.${reviewerIp++}`);
 const setup=await post('two-factor/enable').set(auth(reviewer.body)).send({password}).expect(200);
 await post('two-factor/verify-totp').set(auth(reviewer.body)).send({code:totp(setup.body.totpURI)}).expect(200);
 const login=await post('sign-in/email').set('x-faji-auth-audience','admin').send({email,password}).expect(200);
 assert.equal(login.body.twoFactorRedirect,true);
 const completed=await post('two-factor/verify-backup-code').set('Cookie',cookies(login))
  .send({code:setup.body.backupCodes[0]}).expect(200);
 const actor={id:actorId,token:completed.body.token??completed.headers['set-auth-token']};
 assert.ok(actor.token);
 await app.get(BetterAuthService).stepUp(new Headers({...auth(actor),'x-faji-client-ip':'198.51.100.'+reviewerIp++}),password,undefined,setup.body.backupCodes[1]);
 return actor;
}
let headFixture:Awaited<ReturnType<typeof scopedReviewer>>|undefined;
async function settingsHead(){
 if(headFixture)return headFixture;
 const actor=await scopedReviewer();
 const email=(await owner.query('SELECT email FROM auth_user WHERE id=$1',[actor.id])).rows[0].email;
 process.env.FAJI_PLATFORM_ADMIN_OWNER_EMAIL=email;
 await owner.query("UPDATE auth_user SET email_verified=true WHERE id=$1",[actor.id]);
 await owner.query("INSERT INTO platform_admin_owner(identity_subject,configured_by) VALUES($1,'disposable-operator')",[actor.id]);
 for(const scope of ADMIN_SCOPES)await owner.query("INSERT INTO admin_scope_grants(identity_subject,scope,granted_by) VALUES($1,$2,'disposable-operator')",[actor.id,scope]);
 headFixture=actor;return actor;
}
test('onboarding drafts persist privately, reject stale revisions and credentials, recover only own applications',async()=>{
 const draft={revision:0,step:4,businessName:'Draft name',fields:JSON.stringify({category:'restaurant',fullName:'Test merchant'})};const saved=await api().put('/api/v1/business/onboarding/draft/current').set(auth(a)).send(draft);assert.equal(saved.status,200,JSON.stringify(saved.body));assert.equal(saved.body.data.revision,1);
 assert.equal((await api().get('/api/v1/business/onboarding/draft/current').set(auth(a))).body.data.data.step,4);assert.equal((await api().get('/api/v1/business/onboarding/draft/current').set(auth(b))).body.data.revision,0);
 const selected=await api().put('/api/v1/business/onboarding/draft/current').set(auth(a)).send({...draft,revision:1,fields:JSON.stringify({category:'restaurant',idType:'business_nin'})});assert.equal(selected.status,200);assert.equal(JSON.parse(selected.body.data.data.fields).idType,'business_nin');
 assert.equal((await api().put('/api/v1/business/onboarding/draft/current').set(auth(a)).send({...draft,revision:2,fields:JSON.stringify({idType:'unsupported'})})).status,400);
 const concurrent=await Promise.all([5,6].map(step=>api().put('/api/v1/business/onboarding/draft/current').set(auth(a)).send({...draft,revision:2,step})));assert.deepEqual(concurrent.map(row=>row.status).sort(),[200,409]);
 assert.equal((await api().put('/api/v1/business/onboarding/draft/current').set(auth(a)).send({...draft,revision:3,fields:JSON.stringify({password:'must-not-persist'})})).status,400);
 const own=await api().get('/api/v1/business/onboarding/applications/mine').set(auth(a));assert.equal(own.body.data.items[0].id,business);assert.equal((await api().get('/api/v1/business/onboarding/applications/mine').set(auth(b))).body.data.items.length,0);
});
test('business evidence uploads are encrypted, bounded and approval requires each evidence category',async()=>{
 const base64='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jF9sAAAAASUVORK5CYII=';
 const route=`/api/v1/business/onboarding/${application}/verification-documents`;const uploaded=await api().post(route).set(auth(a)).send({name:'test.png',mime:'image/png',base64});assert.equal(uploaded.status,200,JSON.stringify(uploaded.body));const id=uploaded.body.data.document.id;
 const repeat=await api().post(route).set(auth(a)).send({name:'retry.png',mime:'image/png',base64});
 assert.equal(repeat.body.data.document.id,id);
 assert.equal((await api().post(route).set(auth(a)).send({name:'photo.png',mime:'image/png',base64,documentType:'business_photo'})).status,409);
 const stored=(await owner.query('SELECT ciphertext FROM web_verification_documents WHERE id=$1',[id])).rows[0];assert.notDeepEqual(stored.ciphertext,Buffer.from(base64,'base64'));
 assert.equal((await api().get(`${route}/${id}`).set(auth(a))).body.data.base64,base64);assert.equal((await api().get(`${route}/${id}`).set(auth(b))).status,404);assert.equal((await api().post(route).set(auth(b)).send({name:'test.png',mime:'image/png',base64})).status,404);
 assert.equal((await api().post(route).set(auth(a)).send({name:'wrong.png',mime:'image/png',base64:Buffer.from('not-a-png-document').toString('base64')})).status,400);
 const registrationPdf=Buffer.from('%PDF-1.4\\nregistration').toString('base64');
 assert.equal((await api().post(route).set(auth(a)).send({name:"Ada's CAC.pdf",documentType:'business_registration',mime:'application/pdf',base64:registrationPdf})).status,400);
 assert.equal((await owner.query('SELECT status FROM business_onboarding WHERE id=$1',[application])).rows[0].status,'pending');
 const photo=Buffer.from('ffd8ff112233445566','hex').toString('base64');
 for(const [name,type,mime,evidence] of [
    ['Ada_s CAC.pdf','business_registration','application/pdf',registrationPdf],
  ['business.jpg','business_photo','image/jpeg',photo]
 ] as const){
  const uploaded=await api().post(route).set(auth(a)).send({name,documentType:type,mime,base64:evidence});
    assert.equal(uploaded.status,200,JSON.stringify(uploaded.body));assert.equal(uploaded.body.data.document.name,name);
 }
 await assert.doesNotReject(()=>new BusinessApprovalService(runtime).review('synthetic-admin',application,'approved'));
 assert.equal((await owner.query('SELECT status FROM business_onboarding WHERE id=$1',[application])).rows[0].status,'approved');
});
test('account KYC persists encrypted ID evidence, supports rejection and resubmission, and remains account-wide',async()=>{
 const route='/api/v1/business/onboarding/account/kyc/documents';
 const base64='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jF9sAAAAASUVORK5CYII=';
 const rejectedType=await api().post(route).set(auth(b)).send({name:'id.txt',mime:'text/plain',base64});
 assert.equal(rejectedType.status,400);
 const first=await api().post(route).set(auth(b)).send({name:'government-id.png',mime:'image/png',base64});
 assert.equal(first.status,200,JSON.stringify(first.body));assert.equal(first.body.data.status,'pending');
 const stored=(await owner.query('SELECT id,ciphertext FROM account_kyc_documents WHERE identity_subject=$1',[b.id])).rows[0];
 assert.notDeepEqual(stored.ciphertext,Buffer.from(base64,'base64'));
 const directStatus=await app.get(WebCompletionService).kyc(b.id);
 assert.equal(directStatus.status,'pending');
 const pendingStatus=await api().get('/api/v1/business/onboarding/account/kyc').set(auth(b));
 assert.equal(pendingStatus.status,200,JSON.stringify(pendingStatus.body));
 assert.equal(pendingStatus.body.data.status,'pending');
 const verification=app.get(WebCompletionService);
 const reviewer=await scopedReviewer();
 await owner.query("INSERT INTO admin_scope_grants(identity_subject,scope,granted_by) VALUES($1,'governance.write','disposable-operator')",[reviewer.id]);
 const historyPath='/api/v1/admin/governance/kyc/history';
 assert.equal((await api().get(historyPath).set(auth(b))).status,403);
 await owner.query("INSERT INTO admin_scope_grants(identity_subject,scope,granted_by) VALUES($1,'governance.read','disposable-operator')",[reviewer.id]);
 const reject=await api().post('/api/v1/admin/governance/kyc/'+b.id+'/review').set(auth(reviewer)).send({decision:'rejected',requestKey:randomUUID(),reason:'The ID image is not clear enough'});
 assert.equal(reject.status,200,JSON.stringify(reject.body));
 assert.ok(!(await verification.kycQueue({limit:30,offset:0})).items.some(row=>row.subject===b.id));
 const rejectionStatus=await api().get('/api/v1/business/onboarding/account/kyc').set(auth(b));
 assert.equal(rejectionStatus.status,200,JSON.stringify(rejectionStatus.body));
 assert.equal(rejectionStatus.body.data.rejection_reason,'The ID image is not clear enough');
 const resubmitted=await api().post(route).set(auth(b)).send({name:'government-id.png',mime:'image/png',base64});
 assert.equal(resubmitted.status,200,JSON.stringify(resubmitted.body));assert.equal(resubmitted.body.data.status,'pending');
 assert.equal(Number((await owner.query('SELECT count(*)::int AS n FROM account_kyc_documents WHERE identity_subject=$1',[b.id])).rows[0].n),1);
 const actor=await scopedReviewer();
 await owner.query("INSERT INTO admin_scope_grants(identity_subject,scope,granted_by) VALUES($1,'governance.write','disposable-operator')",[actor.id]);
 const requestKey=randomUUID(),reviewPath=`/api/v1/admin/governance/kyc/${b.id}/review`;
 const decision=await api().post(reviewPath).set(auth(actor)).send({decision:'verified',requestKey});
 assert.equal(decision.status,200,JSON.stringify(decision.body));assert.equal(decision.body.status,'verified');
 const replay=await api().post(reviewPath).set(auth(actor)).send({decision:'verified',requestKey});
 assert.equal(replay.status,200,JSON.stringify(replay.body));assert.deepEqual(replay.body,decision.body);
 const conflict=await api().post(reviewPath).set(auth(actor)).send({decision:'rejected',reason:'Changed decision after replay',requestKey});
 assert.equal(conflict.status,409);
 const verifiedStatus=await api().get('/api/v1/business/onboarding/account/kyc').set(auth(b));
 assert.equal(verifiedStatus.status,200,JSON.stringify(verifiedStatus.body));
 assert.equal(verifiedStatus.body.data.status,'verified');
 const history=await api().get(historyPath).set(auth(reviewer));
 assert.equal(history.status,200,JSON.stringify(history.body));
 const decisions=history.body.items.filter((row:{subject:string})=>row.subject===b.id);
 assert.deepEqual(decisions.map((row:{status:string})=>row.status),['verified','rejected']);
 assert.equal(decisions[1].rejection_reason,'The ID image is not clear enough');
 assert.equal(decisions[0].reviewer_name,'Disposable scoped reviewer');
});
test('merchant reports, support, offers and notifications enforce current approved business scope',async()=>{
 for(const path of ['reports','health','support','promotions','notifications']){assert.equal((await api().get(`/api/v1/businesses/${business}/${path}`).set(auth(a))).status,200,path);assert.equal((await api().get(`/api/v1/businesses/${business}/${path}`).set(auth(b))).status,403,path);}
 const support=await api().post(`/api/v1/businesses/${business}/support`).set(auth(a)).send({title:'Disposable support',message:'Local disposable integration test.'});assert.equal(support.status,200);assert.equal((await api().get(`/api/v1/businesses/${business}/support/${support.body.data.id}/messages`).set(auth(b))).status,403);
 const promo={title:'A real stored announcement',description:'Venue terms apply; no automatic discount.',expiresAt:new Date(Date.now()+86400000).toISOString()};assert.equal((await api().post(`/api/v1/businesses/${business}/promotions`).set(auth(b)).send(promo)).status,403);assert.equal((await api().post(`/api/v1/businesses/${business}/promotions`).set(auth(a)).send(promo)).status,200);
 await owner.query("UPDATE business_onboarding SET status='pending',reviewer_subject=NULL,reviewed_at=NULL WHERE id=$1",[business]);
 await new BusinessApprovalService(runtime).review('synthetic-admin',business,'rejected','Business evidence needs another review');
 assert.equal((await api().get(`/api/v1/businesses/${business}/reports`).set(auth(a))).status,200);
 await owner.query("UPDATE business_onboarding SET status='pending',reviewer_subject=NULL,reviewed_at=NULL,review_reason=NULL WHERE id=$1",[business]);
 await new BusinessApprovalService(runtime).review('synthetic-admin',business,'approved');
});
test('cart revisions and hosted invitations stay private, one-use and capacity bounded',async()=>{
 const save=await api().put('/api/v1/customer/cart').set(auth(customer)).send({revision:0,items:[]});assert.equal(save.status,200);assert.equal((await api().put('/api/v1/customer/cart').set(auth(customer)).send({revision:0,items:[]})).status,409);assert.equal((await api().get('/api/v1/customer/cart').set(auth(otherCustomer))).body.data.revision,0);
 const event=await api().post('/api/v1/customer/events').set(auth(customer)).send({name:'Private gathering',description:'Disposable test event',location:'Local test',startsAt:new Date(Date.now()+86400000).toISOString(),endsAt:new Date(Date.now()+90000000).toISOString(),capacity:1});assert.equal(event.status,200,JSON.stringify(event.body));const id=event.body.data.id;assert.equal((await api().get(`/api/v1/customer/events/${id}`).set(auth(customer))).status,200);assert.equal((await api().get(`/api/v1/customer/events/${id}`).set(auth(otherCustomer))).status,404);
 assert.equal((await api().post(`/api/v1/customer/events/${id}/invitations`).set(auth(otherCustomer)).send({})).status,404);
 const invitation=await api().post(`/api/v1/customer/events/${id}/invitations`).set(auth(customer)).send({});const token=invitation.body.data.token;assert.equal((await api().post('/api/v1/customer/invitations/acceptance').set(auth(otherCustomer)).send({token})).status,200);assert.equal((await api().post('/api/v1/customer/invitations/acceptance').set(auth(customer)).send({token})).status,409);
 assert.equal((await api().get('/api/v1/customer/events').set(auth(otherCustomer))).body.data.items[0].id,id);assert.equal((await api().get(`/api/v1/customer/events/${id}`).set(auth(otherCustomer))).body.data.is_owner,false);
});
test('provider-test receipts require owned verified capture and immutable receipt/journal evidence',async()=>{
 const key=randomUUID(),reference='faji_'+randomUUID();const intent=(await owner.query("INSERT INTO payment_intents(customer_subject,business_id,request_key,provider_reference,environment,amount_minor,currency) VALUES($1,$2,$3,$4,'test',12500,'NGN') RETURNING id",[customer.id,business,key,reference])).rows[0].id;
 const path=`/api/v1/customer/payments/${intent}/receipt`;assert.equal((await api().get(path).set(auth(customer))).status,404);
 process.env.PAYSTACK_SECRET_KEY='sk_test_disposablefixture';const gateway=new PaystackGateway();gateway.verify=async()=>({id:BigInt('0x'+randomUUID().replaceAll('-','').slice(0,12)).toString(),reference,amountMinor:12500,currency:'NGN',environment:'test'});const ledger=new FinanceLedger(runtime),commerce=new CommerceLifecycle(ledger,new CustomerService(runtime)),operations=new FinancialOperations(ledger,commerce,gateway),payments=new PaymentsService(runtime,gateway,commerce,operations);const raw=Buffer.from(JSON.stringify({event:'charge.success',data:{reference}}));await payments.webhook(raw,createHmac('sha512',process.env.PAYSTACK_SECRET_KEY).update(raw).digest('hex'));
 const receipt=await api().get(path).set(auth(customer));assert.equal(receipt.status,200,JSON.stringify(receipt.body));assert.match(receipt.body.data.content,/FAJIFY PAYMENT RECEIPT/);assert.equal(receipt.body.data.amount_minor,'12500');assert.equal(receipt.body.data.payment_mode,'test');assert.equal(receipt.body.data.environment,undefined);assert.equal(receipt.body.data.evidence_source,undefined);assert.equal(receipt.headers['cache-control'],'no-store');assert.equal((await api().get(path).set(auth(otherCustomer))).status,404);assert.equal((await api().get(path)).status,401);if(process.env.FAJI_WEB_TEST_FIXTURE_FILE)writeFileSync(process.env.FAJI_WEB_TEST_FIXTURE_FILE,JSON.stringify({owner:{email:customer.email,password:'Disposable-web-test-password-2026!',subject:customer.id},other:{email:otherCustomer.email,password:'Disposable-web-test-password-2026!',subject:otherCustomer.id},business,receipt:intent}));
});

test('new journey lists paginate, cap requests and do not expose foreign customer data',async()=>{await owner.query("INSERT INTO web_customer_events(subject,name,description,location,starts_at,ends_at,capacity) SELECT $1,'Paged event '||n,'Disposable pagination test','Local',now()+interval '2 days',now()+interval '3 days',10 FROM generate_series(1,21) AS n",[customer.id]);const first=await api().get('/api/v1/customer/events?limit=20&offset=0').set(auth(customer));assert.equal(first.status,200);assert.equal(first.body.data.items.length,20);assert.equal(first.body.data.nextOffset,20);const second=await api().get('/api/v1/customer/events?limit=20&offset=20').set(auth(customer));assert.ok(second.body.data.items.length>=2);assert.equal((await api().get('/api/v1/customer/events?limit=51').set(auth(customer))).status,400);assert.equal((await api().get('/api/v1/customer/events?offset=-1').set(auth(customer))).status,400);const other=await api().get('/api/v1/customer/events').set(auth(otherCustomer));assert.ok(other.body.data.items.every((item:{name:string})=>!item.name.startsWith('Paged event')));});

test('merchant support reuses the operations queue without a customer-route access backdoor after revocation',async()=>{const result=await api().post(`/api/v1/businesses/${business}/support`).set(auth(a)).send({title:'Scoped queue test',message:'Private business case.'});assert.equal(result.status,200);const row=(await owner.query('SELECT customer_case_id FROM web_merchant_support WHERE id=$1',[result.body.data.id])).rows[0];assert.ok(row.customer_case_id);await owner.query("UPDATE resource_memberships SET active=false WHERE identity_subject=$1 AND resource_type='business' AND resource_id=$2",[a.id,business]);assert.equal((await api().get(`/api/v1/customer/support/${row.customer_case_id}`).set(auth(a))).status,403);assert.equal((await api().get(`/api/v1/businesses/${business}/support/${result.body.data.id}/messages`).set(auth(a))).status,403);await owner.query("UPDATE resource_memberships SET active=true WHERE identity_subject=$1 AND resource_type='business' AND resource_id=$2",[a.id,business]);assert.equal((await api().get(`/api/v1/customer/support/${row.customer_case_id}`).set(auth(a))).status,403);});

test('complete merchant submissions are immutable, retry-safe and visible only to a fresh scoped Admin reviewer',async()=>{
 const fields={category:'restaurant',services:['reservations','ordering'],scale:'small',fullName:'Submitted Merchant',email:'merchant@example.test',phone:'+2348012345678',regNum:'RC-12345',bizAddr:'12 Submitted Street',city:'Lagos',lga:'Lekki',landmark:'Near the park',latitude:6.5244,longitude:3.3792};
 const current=(await api().get('/api/v1/business/onboarding/draft/current').set(auth(a))).body.data;
 const save=await api().put('/api/v1/business/onboarding/draft/current').set(auth(a)).send({revision:current.revision,step:8,businessName:'Full submitted business',fields:JSON.stringify(fields)});
 assert.equal(save.status,200,JSON.stringify(save.body));const draftRevision=save.body.data.revision;
 assert.equal((await api().post('/api/v1/business/onboarding').set(auth(a)).send({displayName:'Full submitted business',draftRevision:draftRevision-1})).status,409);
 const input={displayName:'Full submitted business',draftRevision};const results=await Promise.all([1,2].map(()=>api().post('/api/v1/business/onboarding').set(auth(a)).send(input)));
 assert.ok(results.every(result=>result.status===201),JSON.stringify(results.map(result=>({status:result.status,body:result.body}))));assert.equal(results[0].body.id,results[1].body.id);const id=results[0].body.id;
 assert.equal(results[0].body.status,'pending');assert.equal((await api().get(`/api/v1/business/onboarding/${id}/workspace`).set(auth(a))).status,200);
 assert.equal((await owner.query('SELECT count(*)::int AS n FROM resource_memberships WHERE resource_id=$1',[id])).rows[0].n,1);
 const path=`/api/v1/admin/governance/approvals/${id}`;assert.equal((await api().get(path)).status,401);assert.equal((await api().get(path).set(auth(a))).status,403);assert.equal((await api().get(path).set(auth(b))).status,403);
 const nextDraft=await api().get('/api/v1/business/onboarding/draft/current?newBusiness=true').set(auth(a));
 assert.deepEqual(nextDraft.body.data.data,{step:1,businessName:'',fields:'{}'});
 assert.equal(nextDraft.body.data.revision,draftRevision);
 assert.equal((await api().get('/api/v1/business/onboarding/draft/current').set(auth(a))).body.data.data.businessName,'Full submitted business');
 const actor=await scopedReviewer();
 assert.equal((await api().get(path).set(auth(actor))).status,403);
 await owner.query("INSERT INTO admin_scope_grants(identity_subject,scope,granted_by) VALUES($1,'governance.read','disposable-operator')",[actor.id]);
 const rights=await runtime.query("SELECT has_column_privilege('web_business_review_history','snapshot','SELECT') AS snapshot,has_table_privilege('web_business_review_history','UPDATE') AS editable");
 assert.deepEqual(rights.rows[0],{snapshot:false,editable:false});
 const detail=await api().get(path).set(auth(actor));assert.equal(detail.status,200,JSON.stringify(detail.body));assert.deepEqual(detail.body.application.contact,{fullName:fields.fullName,email:fields.email,phone:fields.phone});assert.equal(detail.body.application.business.registrationNumber,fields.regNum);assert.equal(detail.body.application.location.area,'Lekki');assert.equal(detail.body.application.location.latitude,fields.latitude);assert.equal(detail.body.application.verificationStatus,'not_reviewed');
 await api().put('/api/v1/business/onboarding/draft/current').set(auth(a)).send({revision:draftRevision,step:8,businessName:'Later private edits',fields:JSON.stringify({...fields,fullName:'Changed private draft'})});
 assert.equal((await api().get(path).set(auth(actor))).body.application.contact.fullName,fields.fullName);
 await assert.rejects(()=>runtime.query("UPDATE web_business_submissions SET subject='replacement' WHERE application_id=$1",[id]),/permission denied/);
 const review=`/api/v1/business/onboarding/${id}/review`;assert.equal((await api().post(review).set(auth(actor)).send({decision:'approved'})).status,403);
 await owner.query("INSERT INTO admin_scope_grants(identity_subject,scope,granted_by) VALUES($1,'governance.write','disposable-operator')",[actor.id]);
 assert.equal((await api().post(review).set(auth(actor)).send({decision:'approved'})).status,409,'approval requires per-business registration and photo evidence');
 const evidence=`/api/v1/business/onboarding/${id}/verification-documents`;
 const registration=await api().post(evidence).set(auth(a)).send({name:'registration.pdf',mime:'application/pdf',documentType:'business_registration',base64:Buffer.from('%PDF-1.4\\nregistration').toString('base64')});
 assert.equal(registration.status,200,JSON.stringify(registration.body));
 const photo=await api().post(evidence).set(auth(a)).send({name:'business.jpg',mime:'image/jpeg',documentType:'business_photo',base64:Buffer.from('ffd8ff998877665544','hex').toString('base64')});
 assert.equal(photo.status,200,JSON.stringify(photo.body));
 const file=registration.body.data.document;
 const documentPath=`${path}/documents/${file.id}`;
 assert.equal((await api().get(documentPath)).status,401);
 assert.equal((await api().get(documentPath).set(auth(a))).status,403);
 const retrieved=await api().get(documentPath).set(auth(actor));
 assert.equal(retrieved.status,200);assert.equal(retrieved.body.base64,Buffer.from('%PDF-1.4\\nregistration').toString('base64'));
 assert.equal((await api().get(`/api/v1/admin/governance/approvals/${business}/documents/${file.id}`).set(auth(actor))).status,404);
 assert.equal((await api().post(review).set(auth(actor)).send({decision:'rejected',reason:'Please correct the submitted contact details.'})).status,201);
 const correction=`/api/v1/business/onboarding/${id}/correction-draft`;
 assert.equal((await api().get(correction).set(auth(b))).status,404);
 const correctionDraft=(await api().get(correction).set(auth(a))).body.data;
 assert.equal(correctionDraft.data.businessName,'Full submitted business');
 assert.equal(JSON.parse(correctionDraft.data.fields).fullName,fields.fullName);
 const corrected=await api().put(correction).set(auth(a)).send({
  ...correctionDraft.data,revision:0,fields:JSON.stringify({...fields,fullName:'Corrected selected application',longitude:3.4}),
 });
 assert.equal(corrected.status,200);
 assert.equal((await api().get(correction).set(auth(a))).body.data.revision,1);
 assert.equal((await api().get('/api/v1/business/onboarding/draft/current').set(auth(a))).body.data.data.businessName,'Later private edits');
 const resubmit=`/api/v1/business/onboarding/${id}/resubmit`;
 assert.equal((await api().post(resubmit).set(auth(b)).send({})).status,404);
 assert.equal((await api().post(resubmit).set(auth(a)).send({draftRevision:draftRevision+1})).status,409);
 assert.equal((await api().post(resubmit).set(auth(a)).send({draftRevision:1})).status,201);
 assert.equal((await api().post(resubmit).set(auth(a)).send({})).status,409);
 assert.equal((await api().get(path).set(auth(actor))).body.application.contact.fullName,'Corrected selected application');
 assert.equal((await owner.query('SELECT snapshot FROM web_business_review_history WHERE application_id=$1',[id])).rows[0].snapshot.contact.fullName,fields.fullName);
 const listed=await api().get(`/api/v1/businesses/${id}/branches`).set(auth(a));
 assert.equal(listed.body.length,1);assert.equal(listed.body[0].is_default,true);
 const setup=listed.body[0];
 const other=await api().post(`/api/v1/businesses/${id}/branches`).set(auth(a)).send({name:'Independent branch',address:'Other premises'});
 assert.equal(other.status,201);
 await owner.query("INSERT INTO business_public_profiles(branch_id,business_id,city,latitude,longitude) VALUES($1,$2,'Abuja',9,7)",[other.body.id,id]);
 assert.equal((await api().post(review).set(auth(actor)).send({decision:'approved',reviewRevision:0})).status,409);
 assert.equal((await api().post(review).set(auth(actor)).send({decision:'approved',reviewRevision:1})).status,201);
 const provisioned=(await owner.query('SELECT b.id,b.name,b.address,p.latitude,p.longitude FROM business_branches b JOIN business_public_profiles p ON p.branch_id=b.id WHERE b.business_id=$1 ORDER BY b.name',[id])).rows;
 assert.deepEqual(provisioned,[
  {id:setup.id,name:'Full submitted business',address:fields.bizAddr,latitude:fields.latitude,longitude:3.4},
  {id:other.body.id,name:'Independent branch',address:'Other premises',latitude:9,longitude:7},
 ]);
 assert.equal((await owner.query("SELECT count(*)::int AS count FROM branch_location_reviews WHERE business_id=$1 AND status='approved'",[id])).rows[0].count,1);
 assert.equal((await api().post(review).set(auth(actor)).send({decision:'approved',reviewRevision:1})).status,409);
 assert.equal((await api().get(`/api/v1/business/onboarding/${id}/workspace`).set(auth(a))).status,200);assert.equal((await api().get(`/api/v1/business/onboarding/${id}/workspace`).set(auth(b))).status,403);
 assert.ok((await owner.query("SELECT 1 FROM admin_action_events WHERE actor_subject=$1 AND resource_id='AdminGovernanceController:application'",[actor.id])).rowCount);
 const latest=(await api().get('/api/v1/business/onboarding/draft/current').set(auth(a))).body.data;
 const invalid=await api().put('/api/v1/business/onboarding/draft/current').set(auth(a)).send({revision:latest.revision,step:8,businessName:'Invalid submitted business',fields:JSON.stringify({...fields,email:'invalid',services:[]})});assert.equal(invalid.status,200);
 assert.equal((await api().post('/api/v1/business/onboarding').set(auth(a)).send({displayName:'Invalid submitted business',draftRevision:invalid.body.data.revision})).status,400);
});

test('saved wishlist and cart return published media and branch names without exposing another customer cart',async()=>{
 const created=await api().post(`/api/v1/businesses/${business}/branches`).set(auth(a)).send({name:'Media contract branch',address:'12 Test Road',contactEmail:'branch@example.test',timezone:'Africa/Lagos'});assert.equal(created.status,201,JSON.stringify(created.body));const branch=created.body.id;
 const item=await api().post(`/api/v1/businesses/${business}/branches/${branch}/catalogue`).set(auth(a)).send({name:'Published media product',description:'Disposable product',kind:'product',priceMinor:1250,currency:'NGN',published:false});assert.equal(item.status,201,JSON.stringify(item.body));const id=item.body.id;
 await owner.query('INSERT INTO business_public_media(business_id,branch_id,catalogue_id,url,alt,position) VALUES($1,$2,$3,$4,$5,0)',[business,branch,id,'https://media.fixture.test/preserved.jpg','Original bundled test artwork']);
 assert.equal((await api().patch(`/api/v1/businesses/${business}/branches/${branch}/catalogue/${id}`).set(auth(a)).send({published:true})).status,200);
 assert.equal((await api().put(`/api/v1/customer/wishlist/${id}`).set(auth(customer)).send({})).status,200);
 const saved=await api().get('/api/v1/customer/wishlist').set(auth(customer));assert.equal(saved.status,200);assert.equal(saved.body.items.find((row:{id:string})=>row.id===id).media[0].url,'https://media.fixture.test/preserved.jpg');
 const current=(await api().get('/api/v1/customer/cart').set(auth(customer))).body.data;
 const cart=await api().put('/api/v1/customer/cart').set(auth(customer)).send({revision:current.revision,items:[{catalogueId:id,quantity:2}]});assert.equal(cart.status,200,JSON.stringify(cart.body));assert.equal(cart.body.data.quotes[0].branch_name,'Media contract branch');assert.equal(cart.body.data.quotes[0].media[0].alt,'Original bundled test artwork');assert.equal((await api().get('/api/v1/customer/cart').set(auth(otherCustomer))).body.data.items.length,0);
});


test('public event availability exposes only configured active approved inventory, with no customer identities',async()=>{
 const branch=randomUUID(),event=randomUUID();
 await owner.query("INSERT INTO business_branches(id,business_id,name,address,contact_email,timezone) VALUES($1,$2,'Inventory test branch','Disposable location','venue@example.test','Africa/Lagos')",[branch,business]);
 await owner.query("INSERT INTO business_catalogue(id,business_id,branch_id,name,kind,price_minor,currency,published) VALUES($1,$2,$3,'Inventory event','event',1250,'NGN',true)",[event,business,branch]);
 await owner.query("INSERT INTO business_event_config(catalogue_id,business_id,branch_id,starts_at,ends_at,max_guests) VALUES($1,$2,$3,now()+interval '2 days',now()+interval '3 days',20)",[event,business,branch]);
 const path=`/api/v1/discovery/events/${event}/availability`;assert.equal((await api().get(path)).status,404);
 await owner.query('INSERT INTO ticket_inventory(catalogue_id,capacity) VALUES($1,10)',[event]);
 const available=await api().get(path);assert.equal(available.status,200);assert.deepEqual(Object.keys(available.body.data).sort(),['capacity','endsAt','held','issued','remaining','startsAt']);assert.equal(available.body.data.remaining,10);assert.equal(available.body.data.issued,0);
 await owner.query('UPDATE business_catalogue SET published=false WHERE id=$1',[event]);assert.equal((await api().get(path)).status,404);
 await owner.query('UPDATE business_catalogue SET published=true WHERE id=$1',[event]);await owner.query("UPDATE business_onboarding SET status='rejected' WHERE id=$1",[business]);assert.equal((await api().get(path)).status,404);await owner.query("UPDATE business_onboarding SET status='approved' WHERE id=$1",[business]);
});

test('merchant event details retain scoped issued and held inventory after public sale closes',async()=>{
 const branch=randomUUID(),sibling=randomUUID(),event=randomUUID(),draftEvent=randomUUID(),mode=process.env.FAJI_PAYMENT_MODE;
 const previous=(await owner.query('SELECT status FROM business_onboarding WHERE id=$1',[business])).rows[0].status;
 process.env.FAJI_PAYMENT_MODE='simulated';
 try{
  await owner.query("UPDATE business_onboarding SET status='approved' WHERE id=$1",[business]);
  await owner.query("INSERT INTO business_branches(id,business_id,name,address) VALUES($1,$3,'Merchant ticket inventory','Disposable location'),($2,$3,'Other merchant branch','Disposable location')",[branch,sibling,business]);
  await owner.query("INSERT INTO business_catalogue(id,business_id,branch_id,name,kind,price_minor,currency,published) VALUES($1,$3,$4,'Merchant ticket stock','event',1250,'NGN',true),($2,$3,$4,'Draft without inventory','event',1250,'NGN',false)",[event,draftEvent,business,branch]);
  await owner.query("INSERT INTO business_event_config(catalogue_id,business_id,branch_id,starts_at,ends_at,max_guests) VALUES($1,$3,$4,now()+interval '2 days',now()+interval '3 days',100),($2,$3,$4,now()+interval '2 days',now()+interval '3 days',100)",[event,draftEvent,business,branch]);
  await owner.query('INSERT INTO ticket_inventory(catalogue_id,capacity,issued,held) VALUES($1,100,73,4)',[event]);
  const merchant=`/api/v1/businesses/${business}/branches/${branch}/events/${event}`,publicPath=`/api/v1/discovery/events/${event}/availability`;
  const details=await api().get(merchant).set(auth(a));assert.equal(details.status,200,JSON.stringify(details.body));
  assert.equal(details.headers['cache-control'],'no-store');assert.equal(details.body.catalogue_id,event);
  assert.deepEqual(Object.keys(details.body.inventory).sort(),['capacity','endsAt','held','issued','remaining','saleClosesAt','saleEligible','saleRemaining','startsAt']);
  assert.deepEqual([details.body.inventory.capacity,details.body.inventory.issued,details.body.inventory.held,details.body.inventory.remaining],[100,73,4,23]);
  const p=(await owner.query('SELECT hold_minutes FROM finance_policies WHERE business_id=$1 ORDER BY version DESC LIMIT 1',[business])).rows[0];
  assert.equal(Date.parse(details.body.inventory.startsAt)-Date.parse(details.body.inventory.saleClosesAt),(p?.hold_minutes??10)*60_000);
  assert.equal(details.body.inventory.saleEligible,true);
  assert.equal((await api().get(publicPath)).status,200);
  assert.equal((await api().get(merchant)).status,401);
  assert.equal((await api().get(merchant).set(auth(customer))).status,403);
  assert.equal((await api().get(merchant).set(auth(b))).status,403);
  assert.equal((await api().get(merchant.replace(branch,sibling)).set(auth(a))).status,404);
  assert.equal((await api().get(merchant.replace(event,draftEvent)).set(auth(a))).body.inventory,null);
  await owner.query('INSERT INTO ticket_inventory(catalogue_id,capacity,issued,held) VALUES($1,20,0,0)',[draftEvent]);
  const draftDetails=await api().get(merchant.replace(event,draftEvent)).set(auth(a));
  assert.equal(draftDetails.status,200);
  assert.deepEqual([draftDetails.body.inventory.capacity,draftDetails.body.inventory.issued,draftDetails.body.inventory.held,draftDetails.body.inventory.remaining],[20,0,0,20]);
  assert.equal(draftDetails.body.inventory.saleEligible,false);
  assert.equal((await api().get(publicPath.replace(event,draftEvent))).status,404);

  await owner.query("UPDATE business_branches SET paused_services=ARRAY['event'] WHERE id=$1",[branch]);
  const paused=await api().get(merchant).set(auth(a));assert.equal(paused.status,200);assert.equal(paused.body.inventory.issued,73);assert.equal(paused.body.inventory.saleEligible,false);
  assert.equal((await api().get(publicPath)).status,404);
  await owner.query("UPDATE business_branches SET paused_services='{}' WHERE id=$1",[branch]);
  await owner.query("UPDATE business_catalogue SET price_minor=0 WHERE id=$1",[event]);
  assert.equal((await api().get(merchant).set(auth(a))).body.inventory.saleEligible,false);
  await owner.query("UPDATE business_catalogue SET price_minor=1250 WHERE id=$1",[event]);
  await owner.query("UPDATE business_event_config SET starts_at=now()-interval '2 days',ends_at=now()-interval '1 day' WHERE catalogue_id=$1",[event]);
  const past=await api().get(merchant).set(auth(a));assert.equal(past.status,200);assert.equal(past.body.inventory.issued,73);assert.equal(past.body.inventory.held,4);assert.ok(Date.parse(past.body.inventory.endsAt)<Date.now());
  assert.equal((await api().get(publicPath)).status,404);
 }finally{
  if(mode===undefined)delete process.env.FAJI_PAYMENT_MODE;else process.env.FAJI_PAYMENT_MODE=mode;
  await owner.query('UPDATE business_onboarding SET status=$2 WHERE id=$1',[business,previous]);
 }
});

test('branch location remains published until scoped review approves the exact revision',async()=>{
 const branch=(await owner.query(
  "INSERT INTO business_branches(business_id,name,address) VALUES($1,'Location approval fixture','Old published address') RETURNING id",[business])).rows[0].id;
 await owner.query("INSERT INTO business_public_profiles(branch_id,business_id,city,latitude,longitude) VALUES($1,$2,'Lagos',6.52,3.37)",[branch,business]);
 await owner.query("INSERT INTO business_catalogue(business_id,branch_id,name,kind,price_minor,published) VALUES($1,$2,'Location fixture item','service',1000,true)",[business,branch]);
 const root=`/api/v1/businesses/${business}/branches/${branch}`;
 const path=root+'/location';
 const proposed={revision:0,address:'Updated premises',city:'Lagos',area:'Ikeja',landmark:'Fixture landmark',latitude:0,longitude:0};
 const visible=async(latitude:number,longitude:number)=>{
  const response=await api().get('/api/v1/discovery/venues').query({latitude,longitude,radiusKm:1});
  assert.equal(response.status,200);
  return response.body.items.some((item:{id:string})=>item.id===branch);
 };
 assert.equal(await visible(6.52,3.37),true);
 const nearbyBranch=(await owner.query(
  "INSERT INTO business_branches(business_id,name,address) VALUES($1,'Second location fixture','Second published address') RETURNING id",[business])).rows[0].id;
 await owner.query("INSERT INTO business_public_profiles(branch_id,business_id,city,latitude,longitude) VALUES($1,$2,'Lagos',6.522,3.37)",[nearbyBranch,business]);
 const nearby=async()=>{
  const response=await api().get('/api/v1/discovery/venues').query({latitude:6.52,longitude:3.37,radiusKm:1});
  assert.equal(response.status,200);
  return response.body.items.filter((row:{id:string})=>[branch,nearbyBranch].includes(row.id));
 };
 assert.deepEqual((await nearby()).map((row:{id:string})=>row.id),[branch],'an approved branch without published catalogue entries is excluded');
 await owner.query("INSERT INTO business_catalogue(business_id,branch_id,name,kind,price_minor,published) VALUES($1,$2,'Second location item','service',1000,true)",[business,nearbyBranch]);
 const matches=await nearby();
 assert.deepEqual(matches.map((row:{id:string})=>row.id),[branch,nearbyBranch]);
 assert.equal(matches[0].distanceKm,0);
 assert.ok(Math.abs(matches[1].distanceKm-0.221)<0.01);
 assert.equal((await api().put(path+'/draft').set(auth(b)).send(proposed)).status,404);
 assert.equal((await api().put(path+'/draft').set(auth(a)).send({...proposed,latitude:91})).status,400);
 assert.equal((await api().patch(root).set(auth(a)).send({address:'Unauthorized replacement'})).status,400);
 assert.equal((await api().put(root+'/public-profile').set(auth(a)).send({summary:'Bypass attempt',city:'Lagos',latitude:0,longitude:0})).status,400);
 assert.equal((await api().put(root+'/public-profile').set(auth(a)).send({summary:'Bypass attempt',city:null})).status,400);
 const saved=await api().put(path+'/draft').set(auth(a)).send(proposed);
 assert.equal(saved.status,200,JSON.stringify(saved.body));
 const draft=saved.body;
 assert.equal((await api().put(path+'/draft').set(auth(a)).send(proposed)).body.id,draft.id);
 const submit=path+'/'+draft.id+'/submit';
 assert.equal((await api().post(submit).set(auth(a)).send({revision:draft.revision})).status,201);
 assert.equal((await api().post(submit).set(auth(a)).send({revision:draft.revision})).status,201);
 assert.equal(await visible(6.52,3.37),true);
 assert.equal(await visible(0,0),false);
 const review='/api/v1/admin/governance/location-reviews/'+draft.id+'/decision';
 const actor=await scopedReviewer();
 const decision={decision:'approved',revision:draft.revision,reason:'Verified synthetic premises'};
 assert.equal((await api().post(review).set(auth(actor)).send(decision)).status,403);
 await owner.query("INSERT INTO admin_scope_grants(identity_subject,scope,granted_by) VALUES($1,'governance.write','disposable-operator')",[actor.id]);
 assert.equal((await api().post(review).set(auth(actor)).send({...decision,revision:draft.revision+1})).status,409);
 assert.equal((await api().post(review).set(auth(actor)).send(decision)).status,201);
 assert.equal((await api().post(review).set(auth(actor)).send(decision)).status,201);
 assert.equal(await visible(6.52,3.37),false);
 assert.equal(await visible(0,0),true);
 assert.equal((await api().get(path).set(auth(a))).body.approved.address,proposed.address);
 const rejectedDraft=(await api().put(path+'/draft').set(auth(a)).send({...proposed,address:'Unverified replacement',latitude:6.52,longitude:3.37})).body;
 assert.equal((await api().post(path+'/'+rejectedDraft.id+'/submit').set(auth(a)).send({revision:rejectedDraft.revision})).status,201);
 const rejectedDecision='/api/v1/admin/governance/location-reviews/'+rejectedDraft.id+'/decision';
 const reason='The new premises could not be verified';
 assert.equal((await api().post(rejectedDecision).set(auth(actor)).send({decision:'rejected',revision:rejectedDraft.revision,reason})).status,201);
 const view=(await api().get(path).set(auth(a))).body;
 assert.equal(view.approved.address,proposed.address);
 assert.equal(view.proposal,null);
 assert.equal(view.history.find((item:{id:string})=>item.id===rejectedDraft.id).reason,reason);
 const notices=(await api().get(`/api/v1/businesses/${business}/notifications`).set(auth(a))).body.data.items;
 assert.ok(notices.some((item:{id:string})=>item.id==='location-'+draft.id+'-submitted'));
 assert.ok(notices.some((item:{id:string})=>item.id==='location-'+draft.id+'-approved'));
 assert.ok(notices.some((item:{id:string;title:string})=>item.id==='location-'+rejectedDraft.id+'-rejected'&&item.title.includes(reason)));
 assert.equal(await visible(6.52,3.37),false);
 assert.equal(await visible(0,0),true);
 await owner.query('UPDATE business_branches SET active=false WHERE id=$1',[branch]);
 assert.equal(await visible(0,0),false);
});

test('merchant inbox has durable account-wide unread counts, scoped receipts, and verification/location history',async()=>{
 const inbox='/api/v1/business/onboarding/account/notifications';
 const count=async(user:typeof a)=>{const response=await api().get(inbox+'/unread-count').set(auth(user));assert.equal(response.status,200,JSON.stringify(response.body));assert.equal(response.headers['cache-control'],'no-store');return response.body.data.unread as number;};
 const list=async(user:typeof a,limit=50)=>{const response=await api().get(inbox+'?limit='+limit).set(auth(user));assert.equal(response.status,200,JSON.stringify(response.body));return response.body.data.items as {id:string;kind:string;title:string;read:boolean;businessId:string|null}[];};
 const before=await count(a),notices=await list(a);
 assert.ok(notices.some(row=>row.title==='Business verification submitted successfully'));
 assert.ok(notices.some(row=>row.title==='Business verification approved'));
 assert.ok(notices.some(row=>row.title==='Account identity: Under review'&&row.businessId===null));
 assert.ok(notices.some(row=>row.kind==='location'));
 assert.equal(before,notices.filter(row=>!row.read).length);
 assert.equal((await list(a,1)).length,1);
 assert.equal(await count(a),before,'Listing a page must not clear or undercount unread items');
 const selected=notices.find(row=>row.kind==='business_verification'&&!row.read)!;
 assert.ok(selected);
 assert.equal((await api().put(inbox+'/'+selected.id+'/read').set(auth(b)).send({})).status,404);
 assert.equal((await api().get(inbox).set(auth(customer))).status,403);
 assert.equal((await api().get(inbox+'/unread-count')).status,401);
 assert.equal(await count(a),before);
 const reads=await Promise.all([1,2].map(()=>api().put(inbox+'/'+selected.id+'/read').set(auth(a)).send({})));
 assert.deepEqual(reads.map(row=>row.status),[200,200]);
 assert.equal(await count(a),before-1);
 assert.equal((await list(a)).find(row=>row.id===selected.id)?.read,true);
 const legacy=(await api().get(`/api/v1/businesses/${selected.businessId}/notifications?limit=50`).set(auth(a))).body.data.items;
 assert.equal(legacy.find((row:{id:string})=>row.id===selected.id).read,true);
 const identity=notices.find(row=>row.kind==='account_verification'&&!row.read)!;
 assert.ok(identity);
 assert.equal((await api().put(inbox+'/'+identity.id+'/read').set(auth(b)).send({})).status,404);
 assert.equal((await api().put(inbox+'/'+identity.id+'/read').set(auth(a)).send({})).status,200);
 assert.equal(await count(a),before-2);
 assert.equal((await list(a)).find(row=>row.id===identity.id)?.read,true);
 const other=await list(b);
 assert.ok(other.every(row=>row.businessId!==business));
 assert.ok(other.some(row=>row.title==='Account identity verification rejected'));
 const scoped=await api().get(`/api/v1/businesses/${business}/notifications/unread-count`).set(auth(a));
 assert.equal(scoped.status,200);
 assert.equal(scoped.body.data.unread,(await list(a)).filter(row=>row.businessId===business&&!row.read).length);
 assert.equal((await api().get(`/api/v1/businesses/${business}/notifications/unread-count`).set(auth(b))).status,403);
 const otherUnread=await count(b);
 assert.equal((await api().put(inbox+'/read-all').set(auth(a)).send({})).status,200);
 assert.equal(await count(a),0);
 assert.equal(await count(b),otherUnread);
 assert.equal((await api().put(inbox+'/read-all').set(auth(a)).send({})).body.data.count,0);

});

test('mapping budgets default off and enforce a shared monthly cap under concurrent requests',async t=>{
 const variable='FAJI_MAPS_WEB_MONTHLY_LIMIT';
 const original=process.env[variable];
 t.after(()=>{if(original===undefined)delete process.env[variable];else process.env[variable]=original;});
 delete process.env[variable];
 const path='/api/v1/mapping/web-load';
 assert.equal((await api().post(path).send({})).status,401);
 assert.equal((await api().post(path).set(auth(customer)).send({})).status,503);
 process.env[variable]='9001';
 assert.equal((await api().post(path).set(auth(customer)).send({})).status,503);
 await owner.query(`INSERT INTO mapping_monthly_usage(month_start,operation,used)
  VALUES((date_trunc('month',statement_timestamp() AT TIME ZONE 'America/Los_Angeles')-interval '1 month')::date,'web_map',9000)`);
 process.env[variable]='2';
 const grants=await Promise.all([customer,otherCustomer,a,b].map(actor=>api().post(path).set(auth(actor)).send({})));
 assert.deepEqual(grants.map(grant=>grant.status).sort(),[201,201,429,429]);
 assert.ok(grants.filter(grant=>grant.status===201).every(grant=>grant.body.allowed===true));
 const usage=await runtime.query("SELECT used FROM mapping_monthly_usage WHERE operation='web_map' ORDER BY month_start DESC");
 assert.deepEqual(usage.rows.map(row=>row.used),[2,9000]);
 assert.equal((await api().get('/api/v1/discovery/venues')).status,200);
 assert.equal((await api().get('/api/v1/business/onboarding/draft/current').set(auth(a))).status,200);
});

test('Business authentication is independent of transaction and workspace authority',async()=>{
 const identity=await api().get('/api/v1/auth/me').set(auth(b));
 assert.equal(identity.status,200);
 assert.equal(identity.body.accountType,'business');
 assert.deepEqual(identity.body.memberships,[]);
 assert.equal((await api().get(`/api/v1/businesses/${business}/branches`).set(auth(b))).status,403);

 const pending=await api().post('/api/v1/business/onboarding').set(auth(b)).send({displayName:'Approval restriction test'});
 assert.equal(pending.status,201);
 const root=`/api/v1/businesses/${pending.body.id}`;
 const branch=await api().post(root+'/branches').set(auth(b)).send({name:'Pending workspace branch'});
 assert.equal(branch.status,201);
 const path=root+'/branches/'+branch.body.id;
 assert.equal((await api().get(path+'/orders').set(auth(b))).status,200);
 const emptyReservations=await api().get(path+'/reservations').set(auth(b));assert.equal(emptyReservations.status,200,JSON.stringify(emptyReservations.body));assert.deepEqual(emptyReservations.body,[]);
 assert.equal((await api().patch(path+'/orders/'+randomUUID()+'/status').set(auth(b)).send({status:'accepted'})).status,403);
 assert.equal((await api().patch(path+'/reservations/'+randomUUID()+'/status').set(auth(b)).send({status:'checked_in'})).status,403);
 const draft=await api().post(path+'/catalogue').set(auth(b)).send({name:'Draft product',kind:'product',priceMinor:1000,published:false});
 assert.equal(draft.status,201);
 assert.equal((await api().post(path+'/catalogue').set(auth(b)).send({name:'Publish attempt',kind:'product',priceMinor:1000,published:true})).status,409);
 // Full read-only financial layout is backed by the ledger, not fabricated figures.
 const finance=await api().get(root+'/finance').set(auth(b));assert.equal(finance.status,200,JSON.stringify(finance.body));assert.equal(finance.body.payableMinor,'0');assert.deepEqual(finance.body.payments,[]);
 const settlement=await api().get(root+'/settlement-summary').set(auth(b));assert.equal(settlement.status,200,JSON.stringify(settlement.body));assert.equal(settlement.body.eligibleMinor,'0');assert.equal(settlement.body.recipient,false);
 const foreign=await api().get(root+'/finance').set(auth(a));assert.equal(foreign.status,403);
 const priorMode=process.env.FAJI_PAYMENT_MODE;process.env.FAJI_PAYMENT_MODE='simulated';
 try{const withdrawal=await api().post(root+'/simulated-payouts').set(auth(b)).send({requestKey:randomUUID(),amountMinor:'100'});assert.equal(withdrawal.status,403,JSON.stringify(withdrawal.body));}
 finally{if(priorMode===undefined)delete process.env.FAJI_PAYMENT_MODE;else process.env.FAJI_PAYMENT_MODE=priorMode;}
 const calendar=await api().post(path+'/reservation-calendar').set(auth(b)).send({name:'Draft table',priceMinor:500000,capacity:20,opensMinute:600,closesMinute:1200,duration:60,minParty:1,maxParty:4,advanceDays:7});
 assert.equal(calendar.status,201,JSON.stringify(calendar.body));const table=calendar.body.id;
 const slots=await api().get(path+'/availability').set(auth(b));assert.equal(slots.status,200,JSON.stringify(slots.body));const slot=slots.body.find((v:{catalogue_id:string})=>v.catalogue_id===table);assert.ok(slot);
 assert.equal((await api().patch(path+'/availability/'+slot.id).set(auth(b)).send({active:false})).status,200);
 assert.equal((await api().patch(path+'/availability/'+slot.id).set(auth(b)).send({active:true})).status,200);
 assert.equal((await api().post(path+'/reservations').set(auth(b)).send({availabilityId:slot.id,customerSubject:customer.id,guests:1})).status,403);
 assert.equal((await api().patch(path+'/catalogue/'+table).set(auth(b)).send({published:true})).status,409);
 const service=await api().post(path+'/catalogue').set(auth(b)).send({name:'Draft service',kind:'service',priceMinor:5000,published:false});assert.equal(service.status,201);
 const planned=await api().post(path+'/availability').set(auth(b)).send({catalogueId:service.body.id,startsAt:new Date(Date.now()+86400000).toISOString(),endsAt:new Date(Date.now()+90000000).toISOString(),capacity:5});assert.equal(planned.status,201,JSON.stringify(planned.body));
 const event=await api().post(path+'/catalogue').set(auth(b)).send({name:'Draft event',kind:'event',priceMinor:100000,published:false});assert.equal(event.status,201);
 const eventPath=path+'/events/'+event.body.id;
 assert.equal((await api().patch(eventPath).set(auth(b)).send({startsAt:new Date(Date.now()+86400000*2).toISOString(),endsAt:new Date(Date.now()+86400000*3).toISOString(),maxGuests:100})).status,200);
 const inventory=await api().post(eventPath+'/inventory').set(auth(b)).send({capacity:60});assert.equal(inventory.status,200,JSON.stringify(inventory.body));
 const privateEvent=await api().get(eventPath).set(auth(b));assert.equal(privateEvent.status,200,JSON.stringify(privateEvent.body));assert.equal(privateEvent.body.inventory.capacity,60);assert.equal(privateEvent.body.inventory.issued,0);
 assert.equal((await api().post(eventPath+'/inventory').set(auth(a)).send({capacity:60})).status,403);
 assert.equal((await api().get('/api/v1/discovery/events/'+event.body.id+'/availability')).status,404);
 assert.equal((await api().patch(path+'/services').set(auth(b)).send({key:'event',enabled:false})).status,200);
 assert.equal((await api().patch(path+'/services').set(auth(b)).send({key:'event',enabled:true})).status,200);
 assert.equal((await api().patch(path+'/services').set(auth(b)).send({key:'delivery',enabled:true})).status,403);
 const pack=await api().post(path+'/catalogue').set(auth(b)).send({name:'Draft package',kind:'package',priceMinor:9000,published:false});assert.equal(pack.status,201);
 assert.equal((await api().patch(path+'/packages/'+pack.body.id).set(auth(b)).send({components:[{catalogueId:service.body.id,quantity:1}]})).status,200);
 const options=await api().put(path+'/packages/'+pack.body.id+'/public-options').set(auth(b)).send({pricingModel:'per_group',minGuests:1,maxGuests:5,addOns:[{catalogueId:draft.body.id,maxQuantity:2}]});
 assert.equal(options.status,200,JSON.stringify(options.body));const readOptions=await api().get(path+'/packages/'+pack.body.id+'/public-options').set(auth(b));assert.equal(readOptions.body.data.addOns[0].catalogueId,draft.body.id);
 assert.equal((await api().put(path+'/public-profile').set(auth(b)).send({summary:'Private business description',publicPhone:null})).status,200);
 assert.equal((await api().get(path+'/public-profile').set(auth(b))).body.data.summary,'Private business description');
 const privateMedia=await api().put(path+'/public-media').set(auth(b)).send({catalogueId:pack.body.id,items:[]});assert.equal(privateMedia.status,200,JSON.stringify(privateMedia.body));
 const persisted=await owner.query('SELECT id,published FROM business_catalogue WHERE business_id=$1',[pending.body.id]);assert.equal(persisted.rows.length,5);assert.ok(persisted.rows.every(row=>row.published===false));
 // Merely approving the business never automatically publishes saved drafts.
 await owner.query("UPDATE business_onboarding SET status='approved',reviewer_subject='synthetic-approval',reviewed_at=now() WHERE id=$1",[pending.body.id]);
 try{assert.equal((await api().get('/api/v1/discovery/events/'+event.body.id+'/availability')).status,404);assert.equal((await owner.query('SELECT count(*)::int AS n FROM business_catalogue WHERE business_id=$1 AND published',[pending.body.id])).rows[0].n,0);}
 finally{await owner.query("UPDATE business_onboarding SET status='pending',reviewer_subject=NULL,reviewed_at=NULL WHERE id=$1",[pending.body.id]);}
 assert.equal((await api().get(path+'/reservations').set(auth(a))).status,403);
 
});

test('verified email staff grants are owner-only, branch scoped and revocable',async()=>{
 const path='/api/v1/businesses/'+business+'/staff';
 const branchId=(await owner.query('SELECT id FROM business_branches WHERE business_id=$1 AND active LIMIT 1',[business])).rows[0].id;
 const email=(await owner.query('UPDATE auth_user SET email_verified=true WHERE id=$1 RETURNING email',[b.id])).rows[0].email;
 const input={email,branchId,role:'staff'};
 assert.equal((await api().post(path+'/email').set(auth(b)).send(input)).status,403);
 const result=await api().post(path+'/email').set(auth(a)).send(input);
 assert.equal(result.status,201,JSON.stringify(result.body));
 const list=await api().get(path).set(auth(a));
 assert.ok(list.body.some((r:{email:string;resource_id:string})=>r.email===email&&r.resource_id===branchId));
 assert.equal((await api().post(path+'/revocations').set(auth(a)).send({subject:b.id,role:'staff',branchId})).status,201);
 assert.equal((await api().get(path).set(auth(a))).body.some((r:{email:string})=>r.email===email),false);
});

test('maps settings are Head Administrator only, encrypt keys and only expose browser key on permitted loads',async()=>{
 const delegated=await scopedReviewer(),actor=await settingsHead(),path='/api/v1/admin/settings/maps';
 const browser='AIza'+'a'.repeat(35),server='AIza'+'b'.repeat(35);
 const input={enabled:true,browser,server};
 for(const scope of ADMIN_SCOPES)await owner.query("INSERT INTO admin_scope_grants(identity_subject,scope,granted_by) VALUES($1,$2,'disposable-operator')",[delegated.id,scope]);
 assert.equal((await api().get(path).set(auth(delegated))).status,403);
 assert.equal((await api().post(path).set(auth(delegated)).send(input)).status,403);
 await owner.query("UPDATE admin_scope_grants SET active=false WHERE identity_subject=$1 AND scope='reports.read'",[actor.id]);
 assert.equal((await api().get(path).set(auth(actor))).status,403);
 await owner.query("UPDATE admin_scope_grants SET active=true WHERE identity_subject=$1 AND scope='reports.read'",[actor.id]);
 await owner.query('UPDATE auth_session SET mfa_verified_at=NULL WHERE user_id=$1',[actor.id]);
 assert.equal((await api().post(path).set(auth(actor)).send(input)).status,403);
 await owner.query('UPDATE auth_session SET step_up_at=now(),mfa_verified_at=now() WHERE user_id=$1',[actor.id]);
 const save=await api().post(path).set(auth(actor)).send(input);
 assert.equal(save.status,201,JSON.stringify(save.body));
 assert.deepEqual((await api().get(path).set(auth(actor))).body,{configured:true,enabled:true});
 assert.ok(!(await owner.query('SELECT encrypted_keys FROM mapping_settings')).rows[0].encrypted_keys.includes(server));
 assert.deepEqual((await api().post('/api/v1/mapping/web-load').set(auth(a)).send({})).body,{allowed:true,browserKey:browser});
 assert.equal((await api().post(path).set(auth(actor)).send({enabled:false})).status,201);
 assert.equal((await api().post('/api/v1/mapping/web-load').set(auth(a)).send({})).status,503);
});
test('fee schedule routes require Head Admin step-up and let a verified pre-membership applicant read the exact live defaults',async()=>{
 const head=await settingsHead(),delegated=await scopedReviewer(),adminPath='/api/v1/admin/finance/default-fees',businessPath='/api/v1/business/onboarding/fees';
 for(const scope of ADMIN_SCOPES)await owner.query("INSERT INTO admin_scope_grants(identity_subject,scope,granted_by) VALUES($1,$2,'disposable-operator')",[delegated.id,scope]);
 const post=(actor:{token:string},kind:string,input:unknown)=>api().post(adminPath+'/'+kind).set(auth(actor)).send(input as object);
 const base={ticket:{commissionBps:800,version:1},reservation:{commissionBps:3000,version:1},order:{commissionBps:1000,version:1},package:{commissionBps:1000,version:1},other:{commissionBps:1000,version:1}};
 assert.equal((await api().get(adminPath)).status,401);
 assert.equal((await api().get(adminPath).set(auth(delegated))).status,403);
 assert.equal((await post(delegated,'ticket',{commissionBps:850,expectedVersion:1})).status,403);
 assert.equal((await api().get(businessPath).set(auth(customer))).status,403);
 const signup=await api().post('/api/auth/sign-up/email').set('x-faji-client-ip','198.51.100.230').send({name:'Fee applicant',email:`fee-${randomUUID()}@example.test`,password:'Disposable-web-test-password-2026!',termsAccepted:true,accountType:'business'}).expect(200);
 const applicant={id:signup.body.user.id,token:signup.body.token};
 assert.equal((await api().get(businessPath).set(auth(applicant))).status,403);
 await owner.query('UPDATE auth_user SET email_verified=true WHERE id=$1',[applicant.id]);
 assert.equal((await owner.query('SELECT 1 FROM resource_memberships WHERE identity_subject=$1',[applicant.id])).rowCount,0);
 const initial=await api().get(businessPath).set(auth(applicant));
 assert.deepEqual(initial.body,{data:base});assert.equal(initial.headers['cache-control'],'no-store');
 assert.deepEqual((await api().get(adminPath).set(auth(head))).body,{data:base});
 await owner.query('UPDATE auth_session SET mfa_verified_at=NULL WHERE user_id=$1',[head.id]);
 assert.equal((await post(head,'ticket',{commissionBps:850,expectedVersion:1})).status,403);
 await owner.query('UPDATE auth_session SET step_up_at=now(),mfa_verified_at=now() WHERE user_id=$1',[head.id]);
 assert.equal((await post(head,'ticket',{commissionBps:850,expectedVersion:1,owner:'forged'})).status,400);
 assert.equal((await post(head,'invalid',{commissionBps:850,expectedVersion:1})).status,400);
 const updated=await post(head,'ticket',{commissionBps:850,expectedVersion:1});
 assert.deepEqual(updated.body,{data:{kind:'ticket',commissionBps:850,version:2}});
 assert.equal((await post(head,'ticket',{commissionBps:700,expectedVersion:1})).status,409);
 const expected={...base,ticket:{commissionBps:850,version:2}};
 assert.deepEqual((await api().get(businessPath).set(auth(applicant))).body,{data:expected});
 assert.equal((await owner.query("SELECT count(*)::int AS n FROM finance_operation_events WHERE resource_type='fee_default' AND resource_id='ticket:2' AND actor=$1",[head.id])).rows[0].n,1);
});
test('shared API keeps web cookie and mobile bearer sessions in sync without enabling provider payments or push',async()=>{
 const signIn=()=>api().post('/api/auth/sign-in/email').set('x-faji-client-ip','198.51.100.220')
  .set('x-faji-auth-audience','business').send({email:a.email,password:'Disposable-web-test-password-2026!'});
 const phone=await signIn(),web=await signIn();
 assert.equal(phone.status,200);assert.equal(web.status,200);
 const cookie=(web.headers['set-cookie'] as unknown as string[]).find(value=>value.startsWith('better-auth.session_token='))?.split(';')[0];
 assert.ok(cookie,'Business browser auth returns an actual session cookie');
 const mobile=auth({token:phone.body.token});
 const browser={Cookie:cookie,Origin:'http://localhost:3000'};
 for(const headers of [mobile,browser]){
  const identity=await api().get('/api/v1/auth/me').set(headers);
  assert.equal(identity.status,200);assert.equal(identity.body.subject,a.id);
 }
 const root='/api/v1/businesses/'+business;
 const freshBranch=await api().post(root+'/branches').set(browser).send({name:'Cross-client QA branch'});
 assert.equal(freshBranch.status,201,JSON.stringify(freshBranch.body));
 const branch=root+'/branches/'+freshBranch.body.id;
 const product=await api().post(branch+'/catalogue').set(mobile).send({name:'Cross-client QA item',kind:'product',priceMinor:1250,published:true});
 const service=await api().post(branch+'/catalogue').set(browser).send({name:'Cross-client QA service',kind:'service',priceMinor:1000,published:true});
 assert.equal(product.status,201,JSON.stringify(product.body));
 assert.equal(service.status,201,JSON.stringify(service.body));
 const slot=await api().post(branch+'/availability').set(mobile).send({catalogueId:service.body.id,
  startsAt:new Date(Date.now()+86400000).toISOString(),endsAt:new Date(Date.now()+90000000).toISOString(),capacity:8});
 assert.equal(slot.status,201,JSON.stringify(slot.body));
 const order=await api().post(branch+'/orders').set(mobile).send({requestKey:randomUUID(),customerSubject:customer.id,items:[{catalogueId:product.body.id,quantity:1}]});
 assert.equal(order.status,201,JSON.stringify(order.body));
 const booking=await api().post(branch+'/reservations').set(browser).send({requestKey:randomUUID(),availabilityId:slot.body.id,customerSubject:customer.id,guests:2});
 assert.equal(booking.status,201,JSON.stringify(booking.body));
 for(const [path,id] of [[branch+'/orders',order.body.id],[branch+'/reservations',booking.body.id],[root+'/overview',null],[root+'/finance',null]] as const){
  const started=Date.now();
  const [left,right]=await Promise.all([api().get(path).set(mobile),api().get(path).set(browser)]);
  const finished=Date.now();
  assert.equal(left.status,200,JSON.stringify(left.body));
  assert.equal(right.status,200,JSON.stringify(right.body));
  if(path===root+'/finance'){
   for(const response of [left,right]){
    const stamp=Date.parse(response.body.eventLedger.asOf);
    assert.ok(stamp>=started&&stamp<=finished,'Each finance response carries its own fresh observation timestamp');
    delete response.body.eventLedger.asOf;
   }
  }
  assert.deepEqual(left.body,right.body,path);
  if(id)assert.ok(left.body.some((row:{id:string})=>row.id===id),path);
  assert.equal((await api().get(path).set(auth(b))).status,403);
 }
 const device='/api/v1/business/onboarding/account/notifications/device',installation=randomUUID(),token='synthetic-device-'+randomUUID();
 assert.equal((await api().get(device)).status,401);
 assert.equal((await api().get(device).set(auth(customer))).status,403);
 const configuration=await api().get(device).set(mobile);
 assert.equal(configuration.status,200);
 assert.equal(configuration.headers['cache-control'],'no-store');
 assert.deepEqual(configuration.body.data,{enabled:false,android:null});
 assert.equal((await api().put(device).set(mobile).send({installation,enabled:true})).status,400);
 assert.equal((await api().put(device).set(mobile).send({installation,enabled:true,token})).status,503);
 const disable=await api().put(device).set(mobile).send({installation,enabled:false});
 assert.equal(disable.status,200);assert.deepEqual(disable.body.data,{enabled:false});
 const [mobileInbox,webInbox]=await Promise.all([api().get('/api/v1/business/onboarding/account/notifications').set(mobile),api().get('/api/v1/business/onboarding/account/notifications').set(browser)]);
 assert.equal(mobileInbox.status,200);assert.equal(webInbox.status,200);assert.deepEqual(mobileInbox.body,webInbox.body);
});

test('legacy Firebase admin endpoints preserve the serving contract without enabling push',async()=>{
 const route='/api/v1/admin/settings/firebase';
 const initial={configured:false,androidConfigured:false,enabled:false,projectId:null,revision:'empty'};
 assert.equal((await api().get(route)).status,401);
 assert.equal((await api().get(route).set(auth(a))).status,403);
 const delegated=await scopedReviewer(),actor=await settingsHead();
 for(const scope of ['integrations.read','governance.write'])await owner.query("INSERT INTO admin_scope_grants(identity_subject,scope,granted_by) VALUES($1,$2,'disposable-operator')",[delegated.id,scope]);
 assert.equal((await api().get(route).set(auth(delegated))).status,403);
 assert.equal((await api().post(route).set(auth(delegated)).send({enabled:false,revision:'empty'})).status,403);
 const readable=await api().get(route).set(auth(actor));
 assert.equal(readable.status,200,JSON.stringify(readable.body));
 assert.equal(readable.headers['cache-control'],'no-store');
 assert.deepEqual(readable.body,initial);
 const project='fixture-business-firebase',senderId='123456789';
 const pair=generateKeyPairSync('rsa',{modulusLength:2048});
 const service=JSON.stringify({type:'service_account',project_id:project,client_email:'local@fixture.iam.gserviceaccount.com',
  private_key:pair.privateKey.export({type:'pkcs8',format:'pem'})});
 const android=JSON.stringify({project_info:{project_id:project,project_number:senderId},client:[{client_info:{mobilesdk_app_id:'1:'+senderId+':android:1234',
  android_client_info:{package_name:'dev.faji.faji_business'}},api_key:[{current_key:'AIza'+'L'.repeat(35)}]}]});
 const result=await api().post(route).set(auth(actor)).send({enabled:false,revision:'empty',service,android});
 assert.equal(result.status,201,JSON.stringify(result.body));
 const saved={configured:true,androidConfigured:true,enabled:false,projectId:project,revision:result.body.revision};
 assert.notEqual(saved.revision,'empty');
 assert.deepEqual(result.body,saved);
 assert.deepEqual((await api().get(route).set(auth(actor))).body,saved);
 const mobile=await api().get('/api/v1/business/onboarding/account/notifications/device').set(auth(a));
 assert.equal(mobile.status,200);assert.deepEqual(mobile.body.data,{enabled:false,android:null});
 assert.equal((await api().post(route+'/test').set(auth(actor)).send({installation:randomUUID()})).status,400);
 const state=(await owner.query('SELECT enabled,encrypted_config FROM business_firebase_settings')).rows[0];
 assert.equal(state.enabled,false);assert.ok(!state.encrypted_config.includes('BEGIN PRIVATE KEY'));
});

test('V2 registration verifies email without linking a phone, saves resumable draft, creates real branch hours and draft food, and retains approval gates',async()=>{
 const phone='+2348012345199',password='Disposable-v2-registration-password!',email=`v2-${randomUUID()}@example.test`;
 const headers={'x-faji-auth-audience':'business','x-faji-client-ip':'198.51.100.199'};
 const signup=await api().post('/api/auth/sign-up/email').set(headers).send({name:'V2 synthetic owner',email,password,phoneNumber:phone,accountType:'business',termsAccepted:true});
 assert.equal(signup.status,200,JSON.stringify(signup.body));
 const merchant={id:signup.body.user.id,token:signup.body.token};
 const authenticated={...headers,...auth(merchant)};
 const send=()=>api().post('/api/auth/faji/registration-email/send').set(authenticated).send({});
 const verify=(code:string)=>api().post('/api/auth/faji/registration-email/verify').set(authenticated).send({code});
 assert.equal((await api().post('/api/auth/faji/registration-email/send').send({})).status,401,'an authenticated Business session is required');
 assert.equal((await api().post('/api/auth/faji/registration-email/send').set(auth(customer)).send({})).status,403,'Customer cannot use Business registration OTP');

 assert.equal((await api().post('/api/auth/faji/registration-email/send').set(authenticated).send({email:'other@example.test'})).status,400,'no caller-supplied recipient');
 registrationMail.rejectNext(email);
 assert.equal((await send()).status,503,'provider rejection remains a failure');
 assert.equal(registrationMail.code(email),'');
 assert.equal((await owner.query("SELECT count(*)::int AS n FROM auth_verification WHERE identifier LIKE 'faji:business-registration-email:v1:%'")).rows[0].n,0,'rejected delivery invalidates the unsent challenge');
 assert.equal((await send()).status,201,'retry uses the existing account without another password proof');
 const code=registrationMail.code(email);assert.match(code,/^\d{6}$/);
 const stored=(await owner.query("SELECT value FROM auth_verification WHERE identifier LIKE 'faji:business-registration-email:v1:%'")).rows.at(-1)?.value;
 const parsedStored=JSON.parse(stored);assert.match(parsedStored.digest,/^[a-f0-9]{64}$/);assert.notEqual(parsedStored.digest,code);assert.equal(parsedStored.attempts,0);
 assert.equal((await send()).status,429,'resend cooldown is server enforced');
 assert.equal((await verify(code==='000000'?'111111':'000000')).status,400,'wrong code rejected');
 const otherSignup=await api().post('/api/auth/sign-up/email').set('x-faji-client-ip','198.51.100.212').send({name:'Other synthetic owner',email:`other-otp-${randomUUID()}@example.test`,password,accountType:'business',termsAccepted:true});
 assert.equal(otherSignup.status,200);const other={id:otherSignup.body.user.id,token:otherSignup.body.token};

 assert.equal((await api().post('/api/auth/faji/registration-email/verify').set(auth(other)).send({code})).status,400,'another freshly authenticated unverified account cannot use this proof');
 assert.equal((await api().get('/api/auth/get-session').set(auth(other))).body.user.emailVerified,false);
 const linked=await verify(code);assert.equal(linked.status,201,JSON.stringify(linked.body));
 const account=await api().get('/api/auth/get-session').set(authenticated);
 assert.equal(account.body.user.emailVerified,true);assert.equal((await owner.query('SELECT count(*)::int AS n FROM auth_session WHERE user_id=$1 AND step_up_at IS NOT NULL',[merchant.id])).rows[0].n,0,'email verification must not grant password or MFA step-up');assert.equal(account.body.user.phoneNumberVerified,false);
 assert.equal(account.body.user.phoneNumber,null);assert.equal(account.body.user.registrationPhone,phone);
 assert.equal((await owner.query("SELECT count(*)::int AS n FROM auth_verification WHERE identifier LIKE 'faji:business-registration-email:v1:%'")).rows[0].n,0);
 assert.equal((await owner.query("SELECT count(*)::int AS n FROM identity_security_events WHERE actor_subject=$1 AND event_type='business_registration_email_verified'",[merchant.id])).rows[0].n,1);
 assert.equal((await verify(code)).status,201,'idempotent confirmation does not issue a new session or proof');
 assert.equal((await owner.query("SELECT count(*)::int AS n FROM identity_security_events WHERE actor_subject=$1 AND event_type='business_registration_email_verified'",[merchant.id])).rows[0].n,1);
  const hours=Array.from({length:7},(_,i)=>({open:i===0,from:['10','00','PM'],to:['2','00','AM']}));
  const setup={stage:'location',kind:'restaurant',fixed:true,categoryLabel:'',hours,reservation:{tables:5,seats:4,duration:90,ahead:10,foodEnabled:true},menu:[{name:'Synthetic rice',priceMinor:650000}]};
  const fields={category:'other',services:['reservations','ordering'],scale:'',fullName:'V2 synthetic owner',email,phone,regNum:'RC1234',certificateName:'V2 Synthetic Legal Entity Ltd',bizAddr:'12 Synthetic Street',city:'Lagos',lga:'Ikeja',landmark:'',idType:'business_registration',v2:JSON.stringify(setup)};
  const draftRoute='/api/v1/business/onboarding/draft/current',bankRoute=draftRoute+'/payout-account';
  const payoutDraft={revision:0,step:6,businessName:'V2 synthetic restaurant',fields:JSON.stringify({...fields,v2:JSON.stringify({...setup,stage:'payout'})})};
  const initialPayout=await api().put(draftRoute).set(authenticated).send(payoutDraft);
  assert.equal(initialPayout.status,200);let bankRevision=initialPayout.body.data.revision;
  assert.equal((await api().get(bankRoute).set(authenticated)).body.data,null);
  assert.equal((await api().get(bankRoute).set(auth(customer))).status,403);
  assert.equal((await api().get(bankRoute).set(auth(other))).status,403,'an unverified business cannot read or enter bank details');
  assert.equal((await api().get(bankRoute)).status,401);
  const bank={bankName:'Synthetic bank',bankCode:'058',accountName:'Synthetic account owner',accountNumber:'0123456789'};
  const storeBank=(body:object)=>api().put(bankRoute).set(authenticated).send(body);
  assert.equal((await storeBank({...bank,draftRevision:bankRevision,verification:'verified'})).status,400);
  assert.equal((await storeBank({...bank,draftRevision:bankRevision,accountNumber:'bad'})).status,400);
  assert.equal((await api().get(bankRoute+'/banks').set(authenticated)).status,503,'no configured provider lookup');
  assert.equal((await api().post(bankRoute+'/resolve').set(authenticated).send({draftRevision:bankRevision,bankCode:bank.bankCode,accountNumber:bank.accountNumber})).status,503);
  assert.equal(bankLookupCalls.length,0);
  const previousFlags={enabled:process.env.FAJI_ONBOARDING_BANK_RESOLUTION,key:process.env.PAYSTACK_SECRET_KEY};
  process.env.FAJI_ONBOARDING_BANK_RESOLUTION='true';process.env.PAYSTACK_SECRET_KEY='sk_test_DisposableOnly';
  try{
   const banks=await api().get(bankRoute+'/banks').set(authenticated);
   assert.equal(banks.status,200);assert.deepEqual(banks.body.data,[{name:'Synthetic bank',code:'058'}]);
   const lookup=()=>api().post(bankRoute+'/resolve').set(authenticated).send({draftRevision:bankRevision,bankCode:bank.bankCode,accountNumber:bank.accountNumber});
   for(let i=0;i<10;i++){const resolved=await lookup();assert.equal(resolved.status,200);assert.deepEqual(resolved.body.data,{accountName:bank.accountName,bankCode:bank.bankCode,accountNumber:bank.accountNumber});}
   assert.equal((await lookup()).status,429);assert.equal(bankLookupCalls.length,11,'rate-limited attempt does not contact provider adapter');
   assert.equal((await api().get(bankRoute).set(authenticated)).body.data,null,'lookup grants neither ownership nor storage');
  }finally{
   if(previousFlags.enabled===undefined)delete process.env.FAJI_ONBOARDING_BANK_RESOLUTION;else process.env.FAJI_ONBOARDING_BANK_RESOLUTION=previousFlags.enabled;
   if(previousFlags.key===undefined)delete process.env.PAYSTACK_SECRET_KEY;else process.env.PAYSTACK_SECRET_KEY=previousFlags.key;
  }
  const parallelBank=await Promise.all([storeBank({...bank,draftRevision:bankRevision}),storeBank({...bank,draftRevision:bankRevision})]);
  assert.deepEqual(parallelBank.map(response=>response.status).sort(),[200,409],'only one competing bank edit can advance the draft');
  const savedBank=parallelBank.find(response=>response.status===200)!;
  assert.deepEqual(savedBank.body.data,{draftRevision:bankRevision+1,verification:'manual'});
  assert.equal((await storeBank({...bank,draftRevision:bankRevision})).status,409,'stale tab cannot overwrite bank details');
  bankRevision=savedBank.body.data.draftRevision;
  const resumedBank=await api().get(bankRoute).set(authenticated);
  assert.equal(resumedBank.headers['cache-control'],'no-store');
  assert.deepEqual(resumedBank.body.data,{...bank,draftRevision:bankRevision,verification:'manual',locked:false});
  const otherProofHeaders={...auth(other),'x-faji-auth-audience':'business','x-faji-client-ip':'198.51.100.212'};
  assert.equal((await api().post('/api/auth/faji/registration-email/send').set(otherProofHeaders).send({})).status,201);
  const otherCode=registrationMail.code(otherSignup.body.user.email);assert.match(otherCode,/^\d{6}$/);
  assert.equal((await api().post('/api/auth/faji/registration-email/verify').set(otherProofHeaders).send({code:otherCode})).status,201);
  assert.equal((await api().get(bankRoute).set(otherProofHeaders)).body.data,null,'a different verified owner cannot read the saved bank details');
  assert.equal((await api().put(bankRoute).set(otherProofHeaders).send({...bank,draftRevision:bankRevision})).status,409,'a different owner cannot write to this revision');
  const leaked=(await owner.query("SELECT count(*)::int AS n FROM identity_security_events WHERE details LIKE $1 OR details LIKE $2",['%'+bank.accountNumber+'%','%'+bank.accountName+'%'])).rows[0].n;
  assert.equal(leaked,0,'no bank details in identity audit events');
  const draftData=(await api().get(draftRoute).set(authenticated)).body.data;
  assert.equal(draftData.revision,bankRevision);assert.ok(!JSON.stringify(draftData).includes(bank.accountNumber));
  const encrypted=(await owner.query('SELECT ciphertext,draft_revision FROM web_onboarding_payout_accounts WHERE subject=$1',[merchant.id])).rows[0];
  assert.equal(encrypted.draft_revision,bankRevision);assert.ok(!encrypted.ciphertext.includes(bank.accountNumber));assert.ok(!encrypted.ciphertext.includes(bank.accountName));
  const clearedBank=await storeBank({draftRevision:bankRevision,clear:true});assert.equal(clearedBank.status,200);assert.equal(clearedBank.body.data.verification,null);bankRevision=clearedBank.body.data.draftRevision;
  assert.equal((await api().get(bankRoute).set(authenticated)).body.data,null);
  const manuallyEntered={bankName:'Another synthetic bank',accountName:'Another synthetic account',accountNumber:'0987654321'};
  const resaved=await storeBank({...manuallyEntered,draftRevision:bankRevision});assert.equal(resaved.status,200);bankRevision=resaved.body.data.draftRevision;
  const ninRoute='/api/v1/business/onboarding/account/kyc/nin',legacyRoute='/api/v1/business/onboarding/account/kyc/documents';
  const validPng='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jF9sAAAAASUVORK5CYII=';
  const pdfStart=Buffer.from('%PDF-1.4\nSynthetic NIN slip only\n%');
  const pdfEnd=Buffer.from('\n%%EOF');
  const maxFile=5*1024*1024;
  const slip=Buffer.concat([pdfStart,Buffer.alloc(maxFile-pdfStart.length-pdfEnd.length,32),pdfEnd]).toString('base64');
  const pngBytes=Buffer.from(validPng,'base64');
  const textChunk=Buffer.concat([Buffer.from('Comment\0'),Buffer.alloc(maxFile-pngBytes.length-12-8,65)]);
  const type=Buffer.from('tEXt'),length=Buffer.alloc(4);length.writeUInt32BE(textChunk.length);
  let crc=0xffffffff;for(const byte of Buffer.concat([type,textChunk])){crc^=byte;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  const checksum=Buffer.alloc(4);checksum.writeUInt32BE((crc^0xffffffff)>>>0);
  const maxPng=Buffer.concat([pngBytes.subarray(0,-12),length,type,textChunk,checksum,pngBytes.subarray(-12)]).toString('base64');
  assert.equal(Buffer.from(slip,'base64').length,maxFile);assert.equal(Buffer.from(maxPng,'base64').length,maxFile);

  const suppliedNin='01234567891',suppliedDOB='1990-02-28';
  const locationDraft={revision:bankRevision,step:8,businessName:'V2 synthetic restaurant',fields:JSON.stringify(fields)};
  const earlyLocation=await api().put(draftRoute).set(authenticated).send(locationDraft);
  assert.equal(earlyLocation.status,200,JSON.stringify(earlyLocation.body));
  const earlyRevision=earlyLocation.body.data.revision;
  const earlyApply=()=>api().post('/api/v1/business/onboarding').set(authenticated).send({displayName:locationDraft.businessName,draftRevision:earlyRevision});
  assert.equal((await earlyApply()).status,409,'cannot submit before owner NIN evidence');
  const ownerDoc=await api().post(legacyRoute).set(authenticated).send({name:'owner.png',mime:'image/png',base64:validPng});
  assert.equal(ownerDoc.status,200,'legacy shared clients retain their generic KYC upload workflow');
  assert.deepEqual((await api().get(ninRoute).set(authenticated)).body.data,{status:'pending',method:'legacy',acceptedForV2:false});
  assert.equal((await earlyApply()).status,409,'generic pending KYC cannot qualify for new V2 registration');
  const ownerDraft={...locationDraft,revision:earlyRevision,step:7,fields:JSON.stringify({...fields,v2:JSON.stringify({...setup,stage:'owner-id'})})};
  const ownerSaved=await api().put(draftRoute).set(authenticated).send(ownerDraft);
  assert.equal(ownerSaved.status,200,JSON.stringify(ownerSaved.body));const ownerRevision=ownerSaved.body.data.revision;
  const ninPayload={draftRevision:ownerRevision,nin:suppliedNin,dateOfBirth:suppliedDOB,ninSlip:{mime:'application/pdf',base64:slip},selfie:{mime:'image/png',base64:maxPng}};
  const sendNin=(payload:object)=>api().post(ninRoute).set(authenticated).send(payload);
  assert.equal((await api().get(ninRoute)).status,401);
  assert.equal((await api().get(ninRoute).set(auth(customer))).status,403);
  for(const bad of [{nin:'1234567890'},{dateOfBirth:'2000-02-30'},{dateOfBirth:'1899-12-31'},{dateOfBirth:'2999-12-31'},{selfie:{mime:'application/pdf',base64:slip}},{ninSlip:{mime:'image/png',base64:validPng}},{verified:true},{ninSlip:{mime:'application/pdf',base64:Buffer.alloc(5*1024*1024+1,7).toString('base64')}}]){
   const invalid=await sendNin({...ninPayload,ninSlip:{mime:'application/pdf',base64:Buffer.from('%PDF-1.4\nSynthetic slip\n%%EOF').toString('base64')},selfie:{mime:'image/png',base64:validPng},...bad});assert.equal(invalid.status,400,'malformed or oversized NIN evidence rejected');assert.ok(!JSON.stringify(invalid.body).includes(suppliedNin));
  }
  assert.equal((await sendNin({...ninPayload,draftRevision:earlyRevision})).status,409);
  assert.equal((await api().post(ninRoute).set(otherProofHeaders).send(ninPayload)).status,409,'another owner cannot submit to this draft');
  assert.equal((await api().put(draftRoute).set(authenticated).send({...ownerDraft,revision:ownerRevision,fields:JSON.stringify({...fields,nin:suppliedNin,dateOfBirth:suppliedDOB})})).status,400,'ordinary draft prohibits raw NIN and DOB');
  const ninSaved=await sendNin(ninPayload);assert.equal(ninSaved.status,200,JSON.stringify(ninSaved.body));
  assert.deepEqual(ninSaved.body.data,{status:'pending',method:'nin',acceptedForV2:true});
  assert.deepEqual((await sendNin(ninPayload)).body.data,ninSaved.body.data,'exact encrypted evidence retry is idempotent');
  assert.equal((await sendNin({...ninPayload,nin:'01234567892'})).status,409,'pending evidence cannot be replaced');
  assert.equal((await api().post(legacyRoute).set(authenticated).send({name:'owner.png',mime:'image/png',base64:validPng})).status,409,'legacy API cannot overwrite NIN evidence');
  const ninStatus=await api().get(ninRoute).set(authenticated);
  assert.equal(ninStatus.headers['cache-control'],'no-store');assert.deepEqual(ninStatus.body.data,ninSaved.body.data);
  assert.deepEqual((await api().get(ninRoute).set(otherProofHeaders)).body.data,{status:'unverified',method:null,acceptedForV2:false});
  const storedNinDocs=(await owner.query('SELECT id,name,evidence_kind,ciphertext,digest FROM account_kyc_documents WHERE identity_subject=$1 ORDER BY evidence_kind',[merchant.id])).rows;
  assert.deepEqual(storedNinDocs.map(row=>row.evidence_kind),['nin_details','nin_selfie','nin_slip']);
  for(const row of storedNinDocs){
   assert.ok(!row.ciphertext.includes(suppliedNin)&&!row.ciphertext.includes(suppliedDOB));
   assert.ok(!row.name.includes(suppliedNin)&&!row.name.includes(suppliedDOB));
   assert.equal((await api().get(legacyRoute+'/'+row.id).set(authenticated)).status,404,'NIN files are review-only, not downloadable by ordinary owner session');
   assert.equal((await api().get(legacyRoute+'/'+row.id).set(otherProofHeaders)).status,404);
  }
  const genericKyc=await api().get('/api/v1/business/onboarding/account/kyc').set(authenticated);
  assert.ok(!JSON.stringify(genericKyc.body).includes(suppliedNin)&&!JSON.stringify(genericKyc.body).includes(suppliedDOB)&&!JSON.stringify(genericKyc.body).includes(validPng));
  assert.equal((await owner.query("SELECT count(*)::int AS n FROM identity_security_events WHERE details LIKE $1 OR details LIKE $2",['%'+suppliedNin+'%','%'+suppliedDOB+'%'])).rows[0].n,0);
  const draft={...locationDraft,revision:ownerRevision};
  const save=await api().put(draftRoute).set(authenticated).send(draft);
  assert.equal(save.status,200,JSON.stringify(save.body));const revision=save.body.data.revision;
  assert.deepEqual((await api().get(bankRoute).set(authenticated)).body.data,{...manuallyEntered,draftRevision:revision,verification:'manual',locked:false});
  assert.equal((await storeBank({...bank,draftRevision:revision})).status,409,'mutations are allowed only at payout step');
  const apply=()=>api().post('/api/v1/business/onboarding').set(authenticated).send({displayName:draft.businessName,draftRevision:revision});
  const application=await apply();assert.equal(application.status,201,JSON.stringify(application.body));const id=application.body.id;
  const submitted=(await owner.query('SELECT snapshot FROM web_business_submissions WHERE application_id=$1',[id])).rows[0].snapshot;assert.equal(submitted.category,'other');assert.equal(submitted.scale,'');assert.equal(submitted.v2.categoryLabel,'');assert.equal(submitted.business.certificateName,'V2 Synthetic Legal Entity Ltd');
  assert.equal((await apply()).body.id,id,'same revision does not create duplicate business');
  assert.ok(!JSON.stringify(submitted).includes(manuallyEntered.accountNumber),'bank details are not in generic application snapshot');
  const submittedBank=(await owner.query('SELECT subject,draft_revision,ciphertext FROM web_business_payout_submissions WHERE application_id=$1',[id])).rows[0];
  assert.equal(submittedBank.subject,merchant.id);assert.equal(submittedBank.draft_revision,revision);assert.ok(!submittedBank.ciphertext.includes(manuallyEntered.accountNumber));
  assert.equal((await owner.query('SELECT count(*)::int AS n FROM web_onboarding_payout_accounts WHERE subject=$1',[merchant.id])).rows[0].n,0);
  assert.equal((await owner.query('SELECT count(*)::int AS n FROM merchant_recipients WHERE business_id=$1',[id])).rows[0].n,0,'no payout recipient or money movement');
  assert.deepEqual((await api().get(bankRoute).set(authenticated)).body.data,{...manuallyEntered,draftRevision:revision,verification:'manual',locked:true});
  assert.equal((await storeBank({draftRevision:revision,clear:true})).status,409,'submitted bank evidence cannot be changed or cleared');
  await assert.rejects(runtime.query('UPDATE web_business_payout_submissions SET ciphertext=$2 WHERE application_id=$1',[id,Buffer.from('tamper')]),/permission denied/);

  const resume=await api().get('/api/v1/business/onboarding/draft/current?newBusiness=true').set(authenticated);
  assert.equal(resume.body.data.resumeApplicationId,id);
  const reset=()=>api().put('/api/v1/business/onboarding/draft/current').set(authenticated).send({revision,step:1,businessName:'',fields:'{}'});
  assert.equal((await reset()).status,409,'incomplete evidence prevents losing the resumable draft');
  const branch=(await owner.query('SELECT id,hours_configured FROM business_branches WHERE business_id=$1',[id])).rows[0];assert.equal(branch.hours_configured,true);
  const savedHours=(await owner.query('SELECT weekday,opens_minute,closes_minute FROM business_branch_hours WHERE branch_id=$1 ORDER BY weekday,opens_minute',[branch.id])).rows;
  assert.deepEqual(savedHours,[{weekday:1,opens_minute:1320,closes_minute:1440},{weekday:2,opens_minute:0,closes_minute:120}]);
  const items=(await owner.query('SELECT name,published,price_minor FROM business_catalogue WHERE business_id=$1',[id])).rows;assert.equal(items.length,1);assert.equal(items[0].published,false);assert.equal(items[0].price_minor,'650000');
  assert.equal((await api().get('/api/v1/business/onboarding/'+id).set(auth(b))).status,404);
  const url='/api/v1/business/onboarding/'+id+'/verification-documents';
  const pdf=Buffer.from('%PDF-1.4\nSynthetic registration evidence\n%%EOF').toString('base64');
  assert.equal((await api().post(url).set(authenticated).send({name:'cac.pdf',mime:'application/pdf',base64:pdf,documentType:'business_registration'})).status,200);
  assert.equal((await api().post(url).set(authenticated).send({name:'front.png',mime:'image/png',base64:validPng,documentType:'business_photo'})).status,200);
  assert.equal((await reset()).status,200);
  const next=await api().get('/api/v1/business/onboarding/draft/current?newBusiness=true').set(authenticated);
  assert.equal(next.body.data.data.businessName,'');assert.equal(next.body.data.resumeApplicationId,undefined);
  assert.equal((await api().get(bankRoute).set(authenticated)).body.data,null,'cleared new draft does not reuse the previous business bank account');
  assert.equal((await api().get('/api/v1/business/onboarding/'+id).set(authenticated)).body.status,'pending');
  // Same verified owner can add a separate ticketing business, retaining its own registered location.
  let nextRevision=next.body.data.revision;
  for(const fixed of [true,false]){
   const ticket={...setup,kind:'tickets',fixed,categoryLabel:'',menu:[],reservation:undefined,venueCapacity:fixed?120:undefined};
   const name=fixed?'V2 synthetic fixed cinema':'V2 synthetic roaming promoter';
   const ticketDraft=await api().put('/api/v1/business/onboarding/draft/current').set(authenticated).send({revision:nextRevision,step:8,businessName:name,fields:JSON.stringify({...fields,category:'other',services:['tickets'],v2:JSON.stringify(ticket)})});
   assert.equal(ticketDraft.status,200,JSON.stringify(ticketDraft.body));nextRevision=ticketDraft.body.data.revision;
   const savedTicket=await api().post('/api/v1/business/onboarding').set(authenticated).send({displayName:name,draftRevision:nextRevision});
   assert.equal(savedTicket.status,201,JSON.stringify(savedTicket.body));assert.notEqual(savedTicket.body.id,id);
   const ticketId=savedTicket.body.id;
   assert.equal((await owner.query('SELECT count(*)::int AS n FROM business_branch_hours WHERE business_id=$1',[ticketId])).rows[0].n,0);
   assert.equal((await owner.query('SELECT count(*)::int AS n FROM business_catalogue WHERE business_id=$1',[ticketId])).rows[0].n,0);
   const ticketBranch=(await owner.query('SELECT id,ticket_venue_capacity FROM business_branches WHERE business_id=$1',[ticketId])).rows[0];
   assert.equal(ticketBranch.ticket_venue_capacity,fixed?120:null);
   if(fixed){
    const route='/api/v1/businesses/'+ticketId+'/branches/'+ticketBranch.id;
    assert.equal((await api().patch(route).set(auth(b)).send({ticketVenueCapacity:80})).status,403);
    assert.equal((await api().patch(route).set(authenticated).send({ticketVenueCapacity:0})).status,400);
    const event=await api().post(route+'/catalogue').set(authenticated).send({name:'Venue capacity synthetic event',kind:'event',priceMinor:10000,published:false});
    assert.equal(event.status,201,JSON.stringify(event.body));
    const eventId=event.body.id,schedule={startsAt:new Date(Date.now()+86400000).toISOString(),endsAt:new Date(Date.now()+90000000).toISOString()};
    const configure=(maxGuests:number)=>api().patch(route+'/events/'+eventId).set(authenticated).send({...schedule,maxGuests});
    assert.equal((await configure(121)).status,409);
    assert.equal((await configure(100)).status,200);
    const stock=await api().post(route+'/events/'+eventId+'/inventory').set(authenticated).send({capacity:100});
    assert.equal(stock.status,200,JSON.stringify(stock.body));
    assert.equal((await api().patch(route).set(authenticated).send({ticketVenueCapacity:99})).status,409);
    assert.equal((await api().patch(route).set(authenticated).send({ticketVenueCapacity:150})).status,200);
    assert.equal((await owner.query('SELECT ticket_venue_capacity FROM business_branches WHERE id=$1',[ticketBranch.id])).rows[0].ticket_venue_capacity,150);
    assert.equal((await owner.query('SELECT ticket_venue_capacity FROM business_branches WHERE id=$1',[branch.id])).rows[0].ticket_venue_capacity,null,'other workspace unchanged');
   }
   const ticketUrl='/api/v1/business/onboarding/'+ticketId+'/verification-documents';
   assert.equal((await api().post(ticketUrl).set(authenticated).send({name:'cac.pdf',mime:'application/pdf',base64:pdf,documentType:'business_registration'})).status,200);
   assert.equal((await api().post(ticketUrl).set(authenticated).send({name:'front.png',mime:'image/png',base64:validPng,documentType:'business_photo'})).status,200);
   const cleared=await api().put('/api/v1/business/onboarding/draft/current').set(authenticated).send({revision:nextRevision,step:1,businessName:'',fields:'{}'});
   assert.equal(cleared.status,200);nextRevision=cleared.body.data.revision;
  }
  // The existing MFA-protected governance review queue can inspect each NIN evidence
  // file, and only the reviewer who opened the three files can verify the account.
  const ninReviewer=await scopedReviewer();
  for(const scope of ['governance.read','governance.write'])await owner.query("INSERT INTO admin_scope_grants(identity_subject,scope,granted_by) VALUES($1,$2,'disposable-operator')",[ninReviewer.id,scope]);
  const reviewRoute='/api/v1/admin/governance/kyc/'+merchant.id;
  const review=()=>api().post(reviewRoute+'/review').set(auth(ninReviewer)).send({decision:'verified',requestKey:randomUUID()});
  assert.equal((await review()).status,409,'cannot verify NIN before opening all three current evidence files');
  const reviewFiles=await api().get(reviewRoute+'/documents').set(auth(ninReviewer));
  assert.equal(reviewFiles.status,200);assert.equal(reviewFiles.body.documents.length,3);assert.ok(!JSON.stringify(reviewFiles.body).includes(suppliedNin));
  for(const row of storedNinDocs){
   const file=await api().get(reviewRoute+'/documents/'+row.id).set(auth(ninReviewer));
   assert.equal(file.status,200,JSON.stringify({status:file.status,error:file.body.error}));
   const decoded=Buffer.from(file.body.base64,'base64');
   if(row.evidence_kind==='nin_details'){assert.ok(decoded.includes(suppliedNin)&&decoded.includes(suppliedDOB));assert.ok(decoded.includes('No automated NIMC verification'));}
   if(row.evidence_kind==='nin_selfie')assert.equal(file.body.base64,maxPng);
   if(row.evidence_kind==='nin_slip')assert.equal(file.body.base64,slip);
  }
  assert.equal((await review()).status,200);
  assert.deepEqual((await api().get(ninRoute).set(authenticated)).body.data,{status:'verified',method:'nin',acceptedForV2:true});
  assert.equal((await owner.query('SELECT nin_legacy_accepted FROM account_kyc_verifications WHERE identity_subject=$1',[merchant.id])).rows[0].nin_legacy_accepted,false);
  // A new restaurant can defer both location evidence and bank details but cannot
  // become public until its location and photo have been independently reviewed.
  for(const deferredKind of ['restaurant','fixed tickets','mobile tickets'] as const){
  // Each independent synthetic business starts a fresh request-budget window.
  await owner.query("UPDATE customer_request_buckets SET window_start=window_start-1 WHERE customer_subject=$1",[merchant.id]);
  const isRestaurant=deferredKind==='restaurant',fixed=deferredKind!=='mobile tickets';
  const deferredName='Deferred synthetic '+deferredKind;
  const deferredSetup=isRestaurant?{...setup,locationDeferred:true}:{...setup,kind:'tickets',fixed,categoryLabel:'',menu:[],reservation:undefined,locationDeferred:true};
  const deferredFields={...fields,...(!isRestaurant?{category:'other',services:['tickets']}:{}),...(!isRestaurant?{bizAddr:''}:{}),city:'',lga:'',v2:JSON.stringify(deferredSetup)};
  const deferredDraft=await api().put(draftRoute).set(authenticated).send({revision:nextRevision,step:8,businessName:deferredName,fields:JSON.stringify(deferredFields)});
  assert.equal(deferredDraft.status,200,JSON.stringify(deferredDraft.body));
  const deferredRevision=deferredDraft.body.data.revision;
  const deferredApplication=await api().post('/api/v1/business/onboarding').set(authenticated).send({displayName:deferredName,draftRevision:deferredRevision});
  assert.equal(deferredApplication.status,201,JSON.stringify(deferredApplication.body));const deferredId=deferredApplication.body.id;
  const deferredBase='/api/v1/business/onboarding/'+deferredId;
  const clearDeferred=()=>api().put(draftRoute).set(authenticated).send({revision:deferredRevision,step:1,businessName:'',fields:'{}'});
  assert.equal((await clearDeferred()).status,409,'defer does not bypass CAC or alternate business evidence');
  assert.equal((await api().post(deferredBase+'/verification-documents').set(authenticated).send({name:'cac.pdf',mime:'application/pdf',base64:pdf,documentType:'business_registration'})).status,200);
  const clearedDeferred=await clearDeferred();assert.equal(clearedDeferred.status,200,'location may be finished from settings later');nextRevision=clearedDeferred.body.data.revision;
  const deferredWorkspace=await api().get(deferredBase+'/workspace').set(authenticated);
  assert.equal(deferredWorkspace.status,200);assert.equal(deferredWorkspace.body.location_deferred,isRestaurant);assert.equal(deferredWorkspace.body.location_verified,false);assert.equal(deferredWorkspace.body.location_photo_added,false);
  assert.deepEqual(deferredWorkspace.body.reservation_setup,isRestaurant?{...setup.reservation,opensMinute:0,closesMinute:1440}:null);
  const dbCatalogue=await owner.query('SELECT published,kind FROM business_catalogue WHERE business_id=$1',[deferredId]);assert.ok(dbCatalogue.rows.every(row=>!row.published),'no reservation publication created');
  const deferredBank=deferredBase+'/payout-account';
  assert.equal((await api().get(deferredBank).set(authenticated)).body.data,null);
  assert.equal((await api().get(deferredBank).set(otherProofHeaders)).status,403);
  assert.equal((await api().put(deferredBank).set(otherProofHeaders).send(manuallyEntered)).status,403);
  const bankSavedLater=await api().put(deferredBank).set(authenticated).send(manuallyEntered);
  assert.equal(bankSavedLater.status,200,JSON.stringify(bankSavedLater.body));assert.deepEqual(bankSavedLater.body.data,{bankName:manuallyEntered.bankName,accountName:manuallyEntered.accountName,accountLast4:'4321',verification:'manual'});
  assert.equal((await api().put(deferredBank).set(authenticated).send(manuallyEntered)).status,200,'same bank retry idempotent');
  assert.equal((await api().put(deferredBank).set(authenticated).send({...manuallyEntered,accountNumber:'1111111111'})).status,409,'submitted evidence cannot be silently replaced');
  assert.equal((await owner.query('SELECT count(*)::int AS n FROM merchant_recipients WHERE business_id=$1',[deferredId])).rows[0].n,0);
  const service=new BusinessApprovalService(runtime);
  if(isRestaurant)await assert.rejects(service.review('synthetic-admin',deferredId,'approved'),{status:409});
  if(isRestaurant)assert.equal((await api().post(deferredBase+'/verification-documents').set(authenticated).send({name:'front.png',mime:'image/png',base64:validPng,documentType:'business_photo'})).status,200);
  if(isRestaurant)await assert.rejects(service.review('synthetic-admin',deferredId,'approved'),{status:409});
  let reviewRevision=0;
  if(deferredKind==='mobile tickets'){
   const original=(await owner.query('SELECT snapshot FROM web_business_submissions WHERE application_id=$1',[deferredId])).rows[0].snapshot;
   const branchBefore=(await owner.query('SELECT address FROM business_branches WHERE id=$1',[deferredWorkspace.body.registered_branch_id])).rows[0].address;
   await service.review('synthetic-admin',deferredId,'rejected','Please correct your submitted business evidence.');
   const legacyFields:Record<string,unknown>={...deferredFields,category:'restaurant',services:['tickets'],scale:'medium',bizAddr:'Unreviewed address',city:'Unreviewed city',lga:'Unreviewed area'};delete legacyFields.v2;
   await owner.query('INSERT INTO web_business_correction_drafts(application_id,revision,data) VALUES($1,20,$2)',[deferredId,JSON.stringify({step:8,businessName:'Corrected mobile venue',fields:JSON.stringify(legacyFields)})]);
   const correctionUrl=deferredBase+'/correction-draft';
   const read=await api().get(correctionUrl).set(authenticated);assert.equal(read.status,200);assert.equal(read.body.data.revision,20);
   const restoredFields=JSON.parse(read.body.data.data.fields);assert.equal(restoredFields.category,original.category);assert.deepEqual(restoredFields.services,original.services);
   assert.equal(restoredFields.scale,original.scale);assert.deepEqual(JSON.parse(restoredFields.v2),original.v2);assert.equal(restoredFields.bizAddr,original.business.address);
   assert.equal((await api().get(correctionUrl).set(otherProofHeaders)).status,404);
   assert.equal((await api().post(deferredBase+'/resubmit').set(authenticated).send({draftRevision:19})).status,409);
   const resubmit=await api().post(deferredBase+'/resubmit').set(authenticated).send({draftRevision:20});assert.equal(resubmit.status,201,JSON.stringify(resubmit.body));
   const state=(await owner.query('SELECT status,review_revision FROM business_onboarding WHERE id=$1',[deferredId])).rows[0];assert.equal(state.status,'pending');reviewRevision=state.review_revision;
   const after=(await owner.query('SELECT snapshot FROM web_business_submissions WHERE application_id=$1',[deferredId])).rows[0].snapshot;
   assert.equal(after.businessName,'Corrected mobile venue');assert.deepEqual(after.v2,original.v2);assert.equal(after.category,original.category);assert.deepEqual(after.services,original.services);assert.equal(after.scale,original.scale);assert.deepEqual(after.location,original.location);assert.equal(after.business.address,branchBefore);
   assert.equal((await owner.query('SELECT address FROM business_branches WHERE id=$1',[deferredWorkspace.body.registered_branch_id])).rows[0].address,branchBefore);
   assert.equal((await service.review('synthetic-admin',deferredId,'approved',undefined,reviewRevision)).status,'approved');
  }
  if(!isRestaurant){
   if(deferredKind!=='mobile tickets')assert.equal((await service.review('synthetic-admin',deferredId,'approved',undefined,reviewRevision)).status,'approved');
   const branchId=deferredWorkspace.body.registered_branch_id;
   const item=(await owner.query("INSERT INTO business_catalogue(business_id,branch_id,name,kind,price_minor,currency,published) VALUES($1,$2,'Venue required','event',10000,'NGN',false) RETURNING id",[deferredId,branchId])).rows[0].id;
   await owner.query("INSERT INTO business_event_config(catalogue_id,business_id,branch_id,starts_at,ends_at,max_guests) VALUES($1,$2,$3,now()+interval '2 days',now()+interval '3 days',10)",[item,deferredId,branchId]);
   await assert.rejects(owner.query("UPDATE business_catalogue SET published=true WHERE id=$1",[item]),{code:'23514',message:'Set the event venue before publishing'});
   await assert.rejects(owner.query("INSERT INTO business_catalogue(business_id,branch_id,name,kind,price_minor,currency,published) VALUES($1,$2,'Not a ticket','product',10000,'NGN',true)",[deferredId,branchId]),{code:'23514',message:'Ticketing businesses can only publish events'});
   await owner.query("UPDATE business_event_config SET venue_address='Manual event venue' WHERE catalogue_id=$1",[item]);
   await owner.query("UPDATE business_catalogue SET published=true WHERE id=$1",[item]);
   assert.equal((await owner.query("SELECT published FROM business_catalogue WHERE id=$1",[item])).rows[0].published,true);
   continue;
  }
  const deferredBranch=deferredWorkspace.body.registered_branch_id;
  const loc='/api/v1/businesses/'+deferredId+'/branches/'+deferredBranch+'/location';
  const locSaved=await api().put(loc+'/draft').set(authenticated).send({revision:0,address:'12 Synthetic Street',city:'Lagos',area:'Ikeja',landmark:'',latitude:6.6,longitude:3.35});
  assert.equal(locSaved.status,200,JSON.stringify(locSaved.body));
  assert.equal((await api().post(loc+'/'+locSaved.body.id+'/submit').set(authenticated).send({revision:locSaved.body.revision})).status,201);
  await assert.rejects(service.review('synthetic-admin',deferredId,'approved',undefined,reviewRevision),{status:409});
  assert.equal((await api().post('/api/v1/admin/governance/location-reviews/'+locSaved.body.id+'/decision').set(auth(ninReviewer)).send({decision:'approved',revision:locSaved.body.revision,reason:'Verified synthetic location'})).status,201);
  assert.equal((await service.review('synthetic-admin',deferredId,'approved',undefined,reviewRevision)).status,'approved');
  }
  // Simulate an already-submitted pre-migration V2 application for a different
  // verified-email owner. Its pending generic evidence may still resume; a fresh
  // V2 application cannot leverage generic verification approved after migration.
  assert.equal((await api().post(legacyRoute).set(otherProofHeaders).send({name:'legacy.png',mime:'image/png',base64:validPng})).status,200);
  const foreignFields={...fields,fullName:otherSignup.body.user.name,email:otherSignup.body.user.email};
  const foreignDraft={revision:0,step:8,businessName:'Historical synthetic application',fields:JSON.stringify(foreignFields)};
  const foreignSaved=await api().put(draftRoute).set(otherProofHeaders).send(foreignDraft);
  assert.equal(foreignSaved.status,200);const oldRevision=foreignSaved.body.data.revision;
  const foreignApply=(revision:number,name:string)=>api().post('/api/v1/business/onboarding').set(otherProofHeaders).send({displayName:name,draftRevision:revision});
  assert.equal((await foreignApply(oldRevision,foreignDraft.businessName)).status,409);
  const historicalSnapshot=applicationSnapshot(foreignDraft);
  const historicalApplication=(await owner.query("INSERT INTO business_onboarding(applicant_subject,display_name) VALUES($1,$2) RETURNING id",[other.id,foreignDraft.businessName])).rows[0].id;
  await owner.query("INSERT INTO web_business_submissions(application_id,subject,draft_revision,content_hash,snapshot) VALUES($1,$2,$3,$4,$5)",[historicalApplication,other.id,oldRevision,createHash('sha256').update(JSON.stringify(historicalSnapshot)).digest('hex'),JSON.stringify(historicalSnapshot)]);
  assert.deepEqual((await api().get(ninRoute).set(otherProofHeaders)).body.data,{status:'pending',method:'legacy',acceptedForV2:true});
  assert.equal((await foreignApply(oldRevision,foreignDraft.businessName)).body.id,historicalApplication,'historical submission retries remain compatible');
  await app.get(WebCompletionService).decideKyc('synthetic-admin',other.id,'verified');
  assert.equal((await owner.query('SELECT nin_legacy_accepted FROM account_kyc_verifications WHERE identity_subject=$1',[other.id])).rows[0].nin_legacy_accepted,false,'future generic approval must not be grandfathered');
  await owner.query("UPDATE business_onboarding SET status='rejected',reviewer_subject='synthetic-admin',reviewed_at=now(),review_reason='Historical test fixture closed' WHERE id=$1",[historicalApplication]);
  const newForeign={...foreignDraft,revision:oldRevision,businessName:'New synthetic application'};
  const newForeignSaved=await api().put(draftRoute).set(otherProofHeaders).send(newForeign);
  assert.equal(newForeignSaved.status,200);const newRevision=newForeignSaved.body.data.revision;
  assert.deepEqual((await api().get(ninRoute).set(otherProofHeaders)).body.data,{status:'verified',method:'legacy',acceptedForV2:false});
  assert.equal((await foreignApply(newRevision,newForeign.businessName)).status,409,'future generic verification cannot bypass NIN');
  const foreignOwnerStep=await api().put(draftRoute).set(otherProofHeaders).send({...newForeign,revision:newRevision,step:7,fields:JSON.stringify({...foreignFields,v2:JSON.stringify({...setup,stage:'owner-id'})})});
  assert.equal(foreignOwnerStep.status,200);
  const foreignNin=await api().post(ninRoute).set(otherProofHeaders).send({...ninPayload,draftRevision:foreignOwnerStep.body.data.revision,nin:'01234567893'});
  assert.equal(foreignNin.status,200,JSON.stringify(foreignNin.body));
  assert.deepEqual(foreignNin.body.data,{status:'pending',method:'nin',acceptedForV2:true});
  assert.equal((await owner.query("SELECT count(*)::int AS n FROM account_kyc_documents WHERE identity_subject=$1 AND evidence_kind='legacy'",[other.id])).rows[0].n,1,'approved legacy evidence is retained when explicitly upgrading');
  // Existing verified-at-migration owner does not have to re-verify the account.
  await owner.query('UPDATE auth_user SET email_verified=true WHERE id=$1',[a.id]);
  await owner.query("UPDATE account_kyc_verifications SET nin_legacy_accepted=true WHERE identity_subject=$1 AND status='verified'",[a.id]);
  assert.deepEqual((await api().get(ninRoute).set(auth(a))).body.data,{status:'verified',method:'legacy',acceptedForV2:true});

  // Start a fresh request-budget window for the independent correction scenario.
  // Disposable database only; production rate limiting is unchanged.
  await owner.query("UPDATE customer_request_buckets SET window_start=window_start-1 WHERE customer_subject=$1",[merchant.id]);
  await new BusinessApprovalService(runtime).review('synthetic-admin',id,'rejected','Correct the submitted business contact.');
  const correction='/api/v1/business/onboarding/'+id+'/correction-draft';
  const correctionResult=await api().get(correction).set(authenticated);
  assert.equal(correctionResult.status,200);
  const oldCorrection=correctionResult.body.data;
  const originalCorrection=(await owner.query('SELECT snapshot FROM web_business_submissions WHERE application_id=$1',[id])).rows[0].snapshot;
  assert.equal(JSON.parse(oldCorrection.data.fields).scale,'');
  const tamperedFields={...JSON.parse(oldCorrection.data.fields),category:'restaurant',services:['ordering'],scale:'small',bizAddr:'Unreviewed address'};delete tamperedFields.v2;
  const revised=await api().put(correction).set(authenticated).send({...oldCorrection.data,revision:oldCorrection.revision,businessName:'Corrected synthetic business',fields:JSON.stringify(tamperedFields)});
  assert.equal(revised.status,200,JSON.stringify(revised.body));
  const canonicalFields=JSON.parse(revised.body.data.data.fields);assert.deepEqual(JSON.parse(canonicalFields.v2),originalCorrection.v2);assert.equal(canonicalFields.category,originalCorrection.category);assert.deepEqual(canonicalFields.services,originalCorrection.services);assert.equal(canonicalFields.bizAddr,originalCorrection.business.address);
  const resubmitted=await api().post('/api/v1/business/onboarding/'+id+'/resubmit').set(authenticated).send({draftRevision:revised.body.data.revision});
  assert.equal(resubmitted.status,201,JSON.stringify(resubmitted.body));
  const corrected=(await owner.query('SELECT snapshot FROM web_business_submissions WHERE application_id=$1',[id])).rows[0].snapshot;
  assert.equal(corrected.scale,'');assert.equal(corrected.category,'other');assert.deepEqual(corrected.v2,originalCorrection.v2);assert.deepEqual(corrected.location,originalCorrection.location);assert.equal(corrected.business.certificateName,originalCorrection.business.certificateName);
});

test('Business email OTP is expiring, attempt-limited, and unavailable when delivery is disabled',async()=>{
 const email=`v2-limits-${randomUUID()}@example.test`,password='Disposable-v2-otp-limits-password!';
 const headers={'x-faji-auth-audience':'business','x-faji-client-ip':'198.51.100.211'};
 const signup=await api().post('/api/auth/sign-up/email').set(headers).send({name:'Synthetic OTP limit owner',email,password,phoneNumber:'+2348012345200',accountType:'business',termsAccepted:true});
 assert.equal(signup.status,200);const merchant={id:signup.body.user.id,token:signup.body.token};
 const authenticated={...headers,...auth(merchant)};

 const send=()=>api().post('/api/auth/faji/registration-email/send').set(authenticated).send({});
 const verify=(code:string)=>api().post('/api/auth/faji/registration-email/verify').set(authenticated).send({code});
 const prefix="identifier LIKE 'faji:business-registration-email:v1:%'";
 const previous=process.env.FAJI_EMAIL_DELIVERY_ENABLED;process.env.FAJI_EMAIL_DELIVERY_ENABLED='false';
 try{assert.equal((await send()).status,503);assert.equal(registrationMail.messages.filter(m=>m.recipient===email).length,0);}
 finally{if(previous===undefined)delete process.env.FAJI_EMAIL_DELIVERY_ENABLED;else process.env.FAJI_EMAIL_DELIVERY_ENABLED=previous;}
 assert.equal((await send()).status,201);const expired=registrationMail.code(email);assert.match(expired,/^\d{6}$/);
 await owner.query(`UPDATE auth_verification SET expires_at=now()-interval '1 second' WHERE ${prefix}`);
 assert.equal((await verify(expired)).status,400);
 assert.equal((await send()).status,201);const code=registrationMail.code(email),wrong=code==='000000'?'111111':'000000';
 for(let i=0;i<3;i++)assert.equal((await verify(wrong)).status,400);
 assert.equal((await verify(code)).status,400,'attempt exhaustion invalidates the correct code');
 assert.equal((await send()).status,201);
 await owner.query(`UPDATE auth_verification SET created_at=now()-interval '31 seconds' WHERE ${prefix}`);
 await owner.query("DELETE FROM auth_rate_limit WHERE key LIKE 'faji:business-registration-email:v1:budget:%'");
 assert.equal((await send()).status,429,'hourly quota survives challenge rotation and Better Auth rate table pruning');
 const account=await api().get('/api/auth/get-session').set(authenticated);
 assert.equal(account.body.user.emailVerified,false);assert.equal(account.body.user.phoneNumberVerified,false);
});
test('Head Administrator provider secrets are write-only, encrypted, revision-bound and preserve optional environment fallback',async()=>{
 const route='/api/v1/admin/settings/providers',actor=await settingsHead(),delegated=await scopedReviewer();
 const origin='https://mailbox-provider.example.test',url=origin+'/sms',secret='disposable-provider-token-123';
 const vars=['FAJI_SMS_WEBHOOK_URL','FAJI_SMS_WEBHOOK_SECRET','FAJI_SMS_ALLOWED_ORIGINS','FAJI_SMS_DELIVERY_ENABLED'] as const;
 const prior=Object.fromEntries(vars.map(name=>[name,process.env[name]]));
 process.env.FAJI_SMS_WEBHOOK_URL=url;process.env.FAJI_SMS_WEBHOOK_SECRET=secret;process.env.FAJI_SMS_ALLOWED_ORIGINS=origin;
 delete process.env.FAJI_SMS_DELIVERY_ENABLED;
 try{
  assert.deepEqual(await resolveSmsSettings(runtime),{url,secret,source:'environment'});
  assert.equal((await api().get(route).set(auth(delegated))).status,403);
  assert.equal((await api().get(route).set(auth(a))).status,403);
  assert.equal((await api().get('/api/v1/admin/settings/email').set(auth(delegated))).status,403);
  const initial=await api().get(route).set(auth(actor));
  assert.equal(initial.status,200,JSON.stringify(initial.body));assert.equal(initial.headers['cache-control'],'no-store');
  assert.equal(initial.body.storageKeyConfigured,true);assert.equal(initial.body.source,'environment');
  assert.ok(!JSON.stringify(initial.body).includes(secret));assert.ok(!JSON.stringify(initial.body).includes(url));
  const enabled={enabled:true,revision:initial.body.revision,url,secret};
  assert.equal((await api().post(route+'/sms').set(auth(delegated)).send(enabled)).status,403);
  assert.equal((await api().post(route+'/sms').set(auth(actor)).send({...enabled,url:'https://not-approved.example.test/sms'})).status,400);
  const fresh=await api().post(route+'/sms').set(auth(actor)).send(enabled);
  assert.equal(fresh.status,200,JSON.stringify(fresh.body));assert.equal(fresh.body.source,'dashboard');
  assert.ok(!JSON.stringify(fresh.body).includes(secret));assert.ok(!JSON.stringify(fresh.body).includes(url));
  const stored=(await owner.query('SELECT encrypted_config FROM platform_sms_settings')).rows[0].encrypted_config;
  assert.ok(!stored.includes(secret));assert.ok(!stored.includes(url));
  assert.deepEqual(await resolveSmsSettings(runtime),{url,secret,source:'dashboard'});
  assert.equal((await api().post(route+'/sms').set(auth(actor)).send(enabled)).status,409);
  const disabled=await api().post(route+'/sms').set(auth(actor)).send({enabled:false,revision:fresh.body.revision});
  assert.equal(disabled.status,200);assert.equal(disabled.body.enabled,false);assert.equal(await resolveSmsSettings(runtime),null);
  const audits=(await owner.query("SELECT operation,resource_type,resource_id FROM admin_action_events WHERE resource_id='platform_sms'")).rows;
  assert.ok(audits.some(row=>row.operation==='sms.settings_enabled'));assert.ok(!JSON.stringify(audits).includes(secret));
 }finally{
  await owner.query('DELETE FROM platform_sms_settings');
  for(const name of vars){if(prior[name]===undefined)delete process.env[name];else process.env[name]=prior[name];}
 }
});
