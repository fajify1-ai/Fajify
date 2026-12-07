import 'reflect-metadata';
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {Pool} from 'pg';
import {randomUUID,generateKeyPairSync,createPublicKey,sign} from 'node:crypto';
import {DATABASE_POOL} from '../src/tokens';
import {AccessService} from '../src/auth/access.service';
import {BusinessApprovalService} from '../src/auth/business-approval.service';
import {Test} from '@nestjs/testing';
import {VersioningType} from '@nestjs/common';
import {Reflector} from '@nestjs/core';
import {ResourceGuard} from '../src/auth/resource.guard';
import {BusinessApprovalController} from '../src/auth/business-approval.controller';
import request from 'supertest';
import {SessionController} from '../src/auth/session.controller';
import {IdentityGuard} from '../src/auth/identity.guard';
import {AccountGuard} from '../src/auth/account.guard';
import {IDENTITY_VERIFIER,type IdentityVerifier} from '../src/auth/identity.types';

const url=process.env.FAJI_RUNTIME_DATABASE_URL;
const migrationUrl=process.env.FAJI_DATABASE_URL;
const enabled=Boolean(url&&migrationUrl&&process.env.FAJI_DISPOSABLE_DATABASE);
const runtime=enabled?new Pool({connectionString:url,max:2}):undefined;
const admin=enabled?new Pool({connectionString:migrationUrl,max:2}):undefined;
async function seedReviewRequirements(subjectId:string,applications:string[]){
 await admin!.query("INSERT INTO account_kyc_verifications(identity_subject,status,reviewer_subject,reviewed_at) VALUES($1,'verified',$2,now()) ON CONFLICT(identity_subject) DO UPDATE SET status='verified',reviewer_subject=$2,reviewed_at=now(),rejection_reason=NULL",[subjectId,actor]);
 for(const [index,applicationId] of applications.entries()){
  for(const [type,name,mime,digest] of [
   ['business_registration','registration.pdf','application/pdf','a'.repeat(64)],
   ['business_photo','business.jpg','image/jpeg','b'.repeat(64)]
  ] as const){
   await admin!.query('INSERT INTO web_verification_documents(application_id,subject,name,mime,ciphertext,iv,tag,digest,document_type) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[applicationId,subjectId,`${index}-${name}`,mime,Buffer.from('encrypted-test'),Buffer.alloc(12),Buffer.alloc(16),digest,type]);
  }
 }
}
const subject='m2_'+randomUUID(),actor='admin_'+randomUUID(),liveSubject='m2_'+randomUUID(),signedSubject='m2_'+randomUUID(),applicationIds:string[]=[];
before(async()=>{
 if(!enabled||!admin||!runtime)throw Error('M2 database integration requires explicitly disposable migration/runtime URLs');
 const {assertDisposable}=await import('../../../packages/database/scripts/disposable-target');
 await assertDisposable(admin);await assertDisposable(runtime);
 assert.notEqual(new URL(url!).username,new URL(migrationUrl!).username);
});
after(async()=>{
 if(admin){
  await admin.query('DELETE FROM web_verification_documents WHERE subject=ANY($1::varchar[])',[[subject,actor,liveSubject,signedSubject]]);
  await admin.query('DELETE FROM merchant_notification_events WHERE business_id IN (SELECT id FROM business_onboarding WHERE applicant_subject=ANY($1::varchar[]))',[[subject,actor,liveSubject,signedSubject]]);
  await admin.query('DELETE FROM account_kyc_documents WHERE identity_subject=ANY($1::varchar[])',[[subject,actor,liveSubject,signedSubject]]);
  await admin.query('DELETE FROM account_kyc_verifications WHERE identity_subject=ANY($1::varchar[])',[[subject,actor,liveSubject,signedSubject]]);
  await admin.query('DELETE FROM merchant_notification_events WHERE account_subject=ANY($1::varchar[])',[[subject,actor,liveSubject,signedSubject]]);
  await admin.query('DELETE FROM identity_security_events WHERE actor_subject=ANY($1::varchar[])',[[subject,actor,liveSubject,signedSubject]]);
  await admin.query('DELETE FROM resource_memberships WHERE identity_subject=$1',[subject]);
  await admin.query('DELETE FROM merchant_notification_events WHERE business_id=ANY($1::uuid[])',[applicationIds]);
  await admin.query('DELETE FROM business_onboarding WHERE id=ANY($1::uuid[])',[applicationIds]);
  await admin.query('DELETE FROM account_access WHERE identity_subject=ANY($1::varchar[])',[[subject,liveSubject,signedSubject]]);
  await admin.query('DELETE FROM user_profiles WHERE identity_subject=ANY($1::varchar[])',[[subject,liveSubject]]);
 }
 await Promise.all([runtime?.end(),admin?.end()]);
});
test('unapproved identity denied then privileges remain scoped to verified resource',async()=>{
 const access=new AccessService(runtime!);
 await access.provisionSubject(subject);
 const business=new BusinessApprovalService(runtime!);
 const registration=await business.apply(subject,'Fajify Scoped Fixture');
 const resource=registration.id;
 applicationIds.push(resource);
 await seedReviewRequirements(subject,[resource]);
 assert.equal((await access.state(subject)).suspended,true);
 await assert.rejects(runtime!.query('CREATE TABLE m2_privilege_escape(id integer)'),{code:'42501'});
 await assert.rejects(runtime!.query('UPDATE _faji_migrations SET checksum=$1',['tamper']),{code:'42501'});
 await assert.rejects(access.setMembership(actor,subject,'business',resource,'manager',true),/approved/);
 await business.review(actor,resource,'approved');
 await access.setMembership(actor,subject,'business',resource,'manager',true);
 assert.equal(await access.member(subject,'business',resource,['manager']),false,'pending account cannot use membership');
 await access.setSuspended(actor,subject,false);
 assert.equal(await access.member(subject,'business',resource,['manager']),true);
 assert.equal(await access.member('other-user','business',resource,['manager']),false);
 assert.equal(await access.member(subject,'branch',resource,['manager']),false);
 assert.equal(await access.member(subject,'business',randomUUID(),['manager']),false);
 await access.setMembership(actor,subject,'business',resource,'manager',false);
 assert.equal(await access.member(subject,'business',resource,['manager']),false);
 await access.setSuspended(actor,subject,true);
 assert.equal(await access.member(subject,'business',resource,['manager']),false,'suspended account cannot use membership');
});
test('suspension sets revocation cutoff and audit trail exists',async()=>{
 const access=new AccessService(runtime!);
 await access.setSuspended(actor,subject,true);
 const state=await access.state(subject);
 assert.equal(state.suspended,true);
 assert.ok(state.revokedAfter instanceof Date);
 const events=await admin!.query<{event_type:string}>(
  'SELECT event_type FROM identity_security_events WHERE actor_subject=ANY($1::varchar[]) ORDER BY occurred_at,id',[[subject,actor]]);
 for(const name of ['account_provisioned','membership_enabled','membership_disabled','account_suspended'])
  assert.ok(events.rows.some(e=>e.event_type===name),name);
});

test('real PostgreSQL suspension immediately denies an already-verified bearer at the HTTP API boundary',async()=>{
 const access=new AccessService(runtime!);
 await access.provisionSubject(liveSubject);
 await access.setSuspended(actor,liveSubject,false);
 // Authentication signature verification is substituted here; the separately
 // accepted Better Auth lifecycle gate covers actual signed-session exchange.
 const issuedAt=Math.floor(Date.now()/1000)-120;
 const identity={subject:liveSubject,issuer:'https://test.example/realms/faji',
  audience:['faji-api'],issuedAt,expiresAt:issuedAt+300,roles:['customer']};
 let signatureVerifications=0;
 const verifier:IdentityVerifier={verifyAccessToken:async(token)=>{
  assert.equal(token,'issued.access.token');
  signatureVerifications++;
  return identity;
 }};
 const module=await Test.createTestingModule({controllers:[SessionController],providers:[
  IdentityGuard,AccountGuard,
  {provide:IDENTITY_VERIFIER,useValue:verifier},
  {provide:AccessService,useValue:access}
 ]}).compile();
 const app=module.createNestApplication();
 app.setGlobalPrefix('api');
 app.enableVersioning({type:VersioningType.URI,defaultVersion:'1'});
 await app.init();
 try{
  const endpoint=()=>request(app.getHttpServer()).get('/api/v1/auth/me').set('Authorization','Bearer issued.access.token');
  let response=await endpoint();
  assert.equal(response.status,200,'approved account should be accessible');
  assert.equal(response.body.subject,liveSubject);

  await access.setSuspended(actor,liveSubject,true);
  response=await endpoint();
  assert.equal(response.status,403,'same bearer must be blocked immediately after database suspension');

  await access.setSuspended(actor,liveSubject,false);
  response=await endpoint();
  assert.equal(response.status,403,'reinstatement must not revive bearer issued before suspension');

  assert.equal(signatureVerifications,3,'all requests pass identity verification before account-state enforcement');
  const events=await admin!.query<{event_type:string}>(
   'SELECT event_type FROM identity_security_events WHERE actor_subject=$1 ORDER BY occurred_at,id',[actor]);
  assert.ok(events.rows.some(e=>e.event_type==='account_suspended'));
  assert.ok(events.rows.some(e=>e.event_type==='account_reinstated'));
 }finally{await app.close();}
});

test('revoked signed session stays denied across independent service instances',async()=>{
 const subjectId='m2_'+randomUUID(),sessionId=randomUUID();
 const first=new AccessService(runtime!);
 const second=new AccessService(runtime!);
 await first.provisionSubject(subjectId);
 await first.setSuspended(actor,subjectId,false);
 assert.equal(await second.sessionRevoked(subjectId,sessionId),false);
 await first.revokeSession(subjectId,sessionId);
 assert.equal(await second.sessionRevoked(subjectId,sessionId),true);
 assert.equal(await second.sessionRevoked(subjectId,randomUUID()),false);
 await admin!.query('DELETE FROM revoked_identity_sessions WHERE identity_subject=$1',[subjectId]);
 await admin!.query('DELETE FROM identity_security_events WHERE actor_subject=$1',[subjectId]);
 await admin!.query('DELETE FROM account_access WHERE identity_subject=$1',[subjectId]);
 await admin!.query('DELETE FROM user_profiles WHERE identity_subject=$1',[subjectId]);
});

test('privileged request budget is enforced across concurrent service instances',async()=>{
 const quotaActor='m2_rate_'+randomUUID();
 const a=new AccessService(runtime!);
 const b=new AccessService(runtime!);
 try{
  const results=await Promise.all(Array.from({length:30},(_,i)=>
   (i%2===0?a:b).allowPrivilegedRequest(quotaActor)));
  assert.equal(results.filter(Boolean).length,20,'shared PostgreSQL advisory lock must bound accepted requests');
  assert.equal(results.filter(value=>!value).length,10);
  const count=await admin!.query<{total:string}>(
   "SELECT COUNT(*)::text AS total FROM identity_security_events WHERE actor_subject=$1 AND event_type='admin_request'",[quotaActor]);
  assert.equal(Number(count.rows[0]?.total),20,'exactly 20 accepted requests audited');
 }finally{
  await admin!.query('DELETE FROM identity_security_events WHERE actor_subject=$1',[quotaActor]);
 }
});

test('business application stays pending, approval creates only its own scoped ownership',async()=>{
 const applicant='m2_business_'+randomUUID(),second='m2_business_'+randomUUID();
 const access=new AccessService(runtime!),business=new BusinessApprovalService(runtime!);
 await access.provisionSubject(applicant);
 await access.provisionSubject(second);
 await access.setSuspended(actor,applicant,false);
 await access.setSuspended(actor,second,false);
 const first=await business.apply(applicant,'Fajify Synthetic Vendor');
 const other=await business.apply(second,'Fajify Separate Vendor');
 applicationIds.push(first.id,other.id);
 try{
  assert.equal(first.status,'pending');
  assert.equal(await business.approvedMember(applicant,first.id,['owner']),false);
  assert.equal(await business.approvedMember(second,first.id,['owner']),false);
  await seedReviewRequirements(applicant,[first.id]);
  await business.review(actor,first.id,'approved');
  assert.equal(await business.approvedMember(applicant,first.id,['owner']),true);
  assert.equal(await business.approvedMember(applicant,other.id,['owner']),false);
  assert.equal(await business.approvedMember(second,first.id,['owner']),false);
  await assert.rejects(business.review(actor,first.id,'approved'),{status:409});
  await business.review(actor,other.id,'rejected','Required identity documents were not submitted');
  assert.equal(await business.approvedMember(second,other.id,['owner']),false);
  await access.setSuspended(actor,applicant,true);
  assert.equal(await business.approvedMember(applicant,first.id,['owner']),false);
  const events=await admin!.query<{event_type:string}>(
   "SELECT event_type FROM identity_security_events WHERE actor_subject=$1 AND event_type LIKE 'business_%'",[actor]);
  assert.ok(events.rows.some(x=>x.event_type==='business_approved'));
  assert.ok(events.rows.some(x=>x.event_type==='business_rejected'));
 }finally{
  await admin!.query('DELETE FROM web_verification_documents WHERE application_id=ANY($1::uuid[])',[[first.id,other.id]]);
  await admin!.query('DELETE FROM resource_memberships WHERE resource_id=ANY($1::uuid[])',[[first.id,other.id]]);
  await admin!.query('DELETE FROM merchant_notification_events WHERE business_id=ANY($1::uuid[])',[[first.id,other.id]]);
  await admin!.query('DELETE FROM merchant_notification_events WHERE account_subject=ANY($1::varchar[])',[[applicant,second]]);
  await admin!.query('DELETE FROM business_onboarding WHERE id=ANY($1::uuid[])',[[first.id,other.id]]);
  await admin!.query('DELETE FROM account_kyc_documents WHERE identity_subject=$1',[applicant]);
  await admin!.query('DELETE FROM account_kyc_verifications WHERE identity_subject=$1',[applicant]);
  await admin!.query('DELETE FROM identity_security_events WHERE actor_subject=ANY($1::varchar[])',[[applicant,second]]);
  await admin!.query('DELETE FROM account_access WHERE identity_subject=ANY($1::varchar[])',[[applicant,second]]);
  await admin!.query('DELETE FROM user_profiles WHERE identity_subject=ANY($1::varchar[])',[[applicant,second]]);
 }
});

test('actual Business workspace HTTP route allows pending and rejected owners but rejects foreign and suspended identities',async()=>{
 const access=new AccessService(runtime!),business=new BusinessApprovalService(runtime!);
 const first='m2_workspace_'+randomUUID(),foreign='m2_workspace_'+randomUUID();
 await access.provisionSubject(first);await access.provisionSubject(foreign);
 await access.setSuspended(actor,first,false);await access.setSuspended(actor,foreign,false);
 const pending=await business.apply(first,'Pending Workspace');
 const approved=await business.apply(first,'Approved Workspace');
 const rejected=await business.apply(first,'Rejected Workspace');
 const foreignWorkspace=await business.apply(foreign,'Foreign Workspace');
 applicationIds.push(pending.id,approved.id,rejected.id,foreignWorkspace.id);
 await seedReviewRequirements(first,[approved.id]);
 await seedReviewRequirements(foreign,[foreignWorkspace.id]);
 await business.review(actor,approved.id,'approved');
 await business.review(actor,rejected.id,'rejected','Please provide clearer registration evidence');
 await business.review(actor,foreignWorkspace.id,'approved');
 let active=first;
 const verifier:IdentityVerifier={verifyAccessToken:async()=>({
  subject:active,issuer:'https://api.example.test',audience:['faji-api'],
  issuedAt:Math.floor(Date.now()/1000)+1,expiresAt:Math.floor(Date.now()/1000)+300,
  roles:['merchant'],accountType:'business',sessionId:'workspace-session'
 })};
 const module=await Test.createTestingModule({controllers:[BusinessApprovalController],providers:[
  Reflector,IdentityGuard,AccountGuard,{provide:DATABASE_POOL,useValue:runtime},
  {provide:ResourceGuard,useFactory:()=>new ResourceGuard(new Reflector(),access)},
  {provide:IDENTITY_VERIFIER,useValue:verifier},
  {provide:AccessService,useValue:access},
  {provide:BusinessApprovalService,useValue:business}
 ]}).compile();
 const app=module.createNestApplication();
 app.setGlobalPrefix('api');app.enableVersioning({type:VersioningType.URI,defaultVersion:'1'});
 await app.init();
 try{
  const get=(id:string)=>request(app.getHttpServer()).get('/api/v1/business/onboarding/'+id+'/workspace')
   .set('Authorization','Bearer signed.workspace.token');
  assert.equal((await get(pending.id)).status,200,'pending owner can access workspace');
  assert.equal((await get(rejected.id)).status,200,'rejected owner can access workspace');
  assert.equal((await get(approved.id)).status,200,'approved owner accesses own workspace');
  assert.equal((await get(foreignWorkspace.id)).status,403,'owner cannot access foreign workspace');
  active=foreign;
  assert.equal((await get(approved.id)).status,403,'other owner cannot cross tenant boundary');
  active=first;
  assert.equal((await get('not-a-uuid')).status,400,'active account receives malformed business ID validation');
  await access.setSuspended(actor,first,true);
  assert.equal((await get(approved.id)).status,403,'suspension denies workspace');
 }finally{
  await app.close();
   await admin!.query('DELETE FROM web_verification_documents WHERE application_id=ANY($1::uuid[])',[[pending.id,approved.id,rejected.id,foreignWorkspace.id]]);
   await admin!.query('DELETE FROM resource_memberships WHERE resource_id=ANY($1::uuid[])',[[pending.id,approved.id,rejected.id,foreignWorkspace.id]]);
  await admin!.query('DELETE FROM merchant_notification_events WHERE business_id=ANY($1::uuid[])',[[pending.id,approved.id,rejected.id,foreignWorkspace.id]]);
  await admin!.query('DELETE FROM merchant_notification_events WHERE account_subject=ANY($1::varchar[])',[[first,foreign]]);
   await admin!.query('DELETE FROM business_onboarding WHERE id=ANY($1::uuid[])',[[pending.id,approved.id,rejected.id,foreignWorkspace.id]]);
   await admin!.query('DELETE FROM account_kyc_documents WHERE identity_subject=ANY($1::varchar[])',[[first,foreign]]);
   await admin!.query('DELETE FROM account_kyc_verifications WHERE identity_subject=ANY($1::varchar[])',[[first,foreign]]);
  await admin!.query('DELETE FROM identity_security_events WHERE actor_subject=ANY($1::varchar[])',[[first,foreign]]);
  await admin!.query('DELETE FROM account_access WHERE identity_subject=ANY($1::varchar[])',[[first,foreign]]);
  await admin!.query('DELETE FROM user_profiles WHERE identity_subject=ANY($1::varchar[])',[[first,foreign]]);
 }
});
