import 'reflect-metadata';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {VersioningType,type INestApplication} from '@nestjs/common';
import {Test} from '@nestjs/testing';
import request from 'supertest';
import {assertDisposable} from '../../../packages/database/scripts/disposable-target';
import {applyMigrations} from '../../../packages/database/scripts/migrate';
import {grantM5Runtime} from '../../../packages/database/scripts/grant-m5-runtime';
import {BusinessService} from '../src/business/business.service';
import {MerchantActivityService,validActivityDay,activityFilter,activityWindow} from '../src/business/merchant-activity.service';
import {MerchantActivityController} from '../src/business/merchant-activity.controller';
import {recordMerchantActivity} from '../src/business/merchant-activity';
import {AccessService} from '../src/auth/access.service';
import {IdentityGuard} from '../src/auth/identity.guard';
import {AccountGuard} from '../src/auth/account.guard';
import {IDENTITY_VERIFIER,type VerifiedIdentity} from '../src/auth/identity.types';
import {DATABASE_POOL} from '../src/tokens';

test('Business activity has authoritative scoped actors, complete dates, keyset ordering and append-only storage',async()=>{
 assert.match(process.env.FAJI_DISPOSABLE_DATABASE??'',/^fajify_m[35]_test_[a-z0-9_]+$/);
 assert.ok(process.env.FAJI_DATABASE_URL);assert.ok(process.env.FAJI_RUNTIME_DATABASE_URL);
 const au=new URL(process.env.FAJI_DATABASE_URL),ru=new URL(process.env.FAJI_RUNTIME_DATABASE_URL);
 assert.equal(au.host,ru.host);assert.equal(au.pathname,ru.pathname);assert.notEqual(au.username,ru.username);
 const admin=new Pool({connectionString:au.toString(),max:2}),runtime=new Pool({connectionString:ru.toString(),max:4});
 const prefix='activity-'+randomUUID();
 const subjects={owner:prefix+'-owner',manager:prefix+'-manager',staff:prefix+'-staff',custom:prefix+'-custom',foreign:prefix+'-foreign'};
 const names=['Activity Owner','Activity Manager','Branch Staff','Read Activity','Foreign Owner'];
 const access=new AccessService(runtime),merchant=new BusinessService(runtime,access),activity=new MerchantActivityService(runtime);
 let app:INestApplication|undefined;
 try{
  await assertDisposable(admin);await assertDisposable(runtime);await applyMigrations(admin);await grantM5Runtime(admin,ru.toString());
  for(const [index,subject] of Object.values(subjects).entries()){
   await admin.query("INSERT INTO auth_user(id,name,email,email_verified,account_type) VALUES($1,$2,$3,true,'business')",[subject,names[index],subject+'@example.invalid']);
   await admin.query("INSERT INTO account_access(identity_subject,account_type,suspended) VALUES($1,'business',false) ON CONFLICT(identity_subject) DO UPDATE SET account_type=EXCLUDED.account_type,suspended=false",[subject]);
   await admin.query("INSERT INTO user_profiles(identity_subject,suspended) VALUES($1,false) ON CONFLICT(identity_subject) DO UPDATE SET suspended=false",[subject]);
  }
  const createBusiness=async(subject:string,name:string)=>{
   const {id}= (await admin.query("INSERT INTO business_onboarding(applicant_subject,display_name,status,reviewer_subject,reviewed_at) VALUES($1,$2,'approved','fixture-admin',now()) RETURNING id",[subject,name])).rows[0];
   await admin.query("INSERT INTO resource_memberships(identity_subject,resource_type,resource_id,role,active) VALUES($1,'business',$2,'owner',true)",[subject,id]);return id as string;
  };
  const business=await createBusiness(subjects.owner,'Activity merchant'),other=await createBusiness(subjects.foreign,'Foreign merchant');
  await admin.query("INSERT INTO resource_memberships(identity_subject,resource_type,resource_id,role) VALUES($1,'business',$2,'manager'),($3,'business',$2,'staff')",[subjects.manager,business,subjects.staff]);
  const a=(await merchant.createBranch(subjects.owner,business,{name:'Branch A'})).id as string;
  const b=(await merchant.createBranch(subjects.owner,business,{name:'Branch B'})).id as string;
  const foreign=(await merchant.createBranch(subjects.foreign,other,{name:'Foreign branch'})).id as string;
  await admin.query("INSERT INTO resource_memberships(identity_subject,resource_type,resource_id,role) VALUES($1,'branch',$2,'staff')",[subjects.staff,a]);
  const role=(await admin.query("INSERT INTO merchant_custom_roles(business_id,name,permissions) VALUES($1,'Read history',ARRAY['activity.read']) RETURNING id",[business])).rows[0].id;
  await admin.query("INSERT INTO merchant_custom_grants(business_id,branch_id,role_id,identity_subject,granted_by) VALUES($1,$2,$3,$4,$5)",[business,a,role,subjects.custom,subjects.owner]);
  const menuInput={name:'Test item',description:'',kind:'product',priceMinor:100,currency:'NGN',published:false};
  await merchant.createItem(subjects.manager,business,a,menuInput);await merchant.createItem(subjects.owner,business,b,menuInput);await merchant.createItem(subjects.foreign,other,foreign,menuInput);
  const menu={requestKey:randomUUID(),name:'Test menu',description:'',category:'Fixture',photo:'',priceMinor:100,published:false,kind:'product'};
  await merchant.saveMenu(subjects.owner,business,a,menu);await merchant.saveMenu(subjects.owner,business,a,menu);
  const c=await runtime.connect();try{
   await c.query('BEGIN');await recordMerchantActivity(c,subjects.owner,business,null,'staff.role.created');await c.query('COMMIT');
   await assert.rejects(recordMerchantActivity(c,subjects.owner,business,foreign,'catalogue.updated'),(e:unknown)=>['23503','23514'].includes((e as {code:string}).code));
  }finally{c.release();}
  const today=await activity.list(subjects.owner,business,{range:'today'});
  assert.equal(today.total,6);assert.equal(today.people,2);
  assert.deepEqual(new Set(today.entries.map(x=>x.actorName)),new Set(['Activity Owner','Activity Manager']));
  assert.ok(today.entries.some(x=>x.actorName==='Activity Manager'&&x.branchName==='Branch A'&&x.action==='catalogue.created'));
  assert.ok(today.entries.some(x=>x.branchName===null&&x.action==='staff.role.created'));
  assert.ok(!JSON.stringify(today).includes(prefix),'No raw subject or email');
  const aOnly=await activity.list(subjects.custom,business,{branchId:a,range:'today'});
  assert.equal(aOnly.total,3);assert.deepEqual(aOnly.branches,[{id:a,name:'Branch A'}]);assert.ok(aOnly.entries.every(e=>e.branchName==='Branch A'));
  await assert.rejects(activity.list(subjects.custom,business,{}),{status:403});
  await assert.rejects(activity.list(subjects.custom,business,{branchId:b}),{status:403});
  await assert.rejects(activity.list(subjects.staff,business,{branchId:a}),{status:403});
  await assert.rejects(activity.list(subjects.foreign,business,{}),{status:403});
  await assert.rejects(activity.list(subjects.owner,business,{branchId:foreign}),{status:404});
  assert.equal((await activity.list(subjects.manager,business,{branchId:a})).total,3);
  await admin.query("UPDATE merchant_custom_grants SET revoked_at=clock_timestamp(),revoked_by=$2 WHERE identity_subject=$1",[subjects.custom,subjects.owner]);
  await assert.rejects(activity.list(subjects.custom,business,{branchId:a}),{status:403});
  // Lagos midnight is 23:00 UTC on the previous date. Exact sub-ms timestamps must paginate without omissions.
  const stamps=['2026-01-05T22:59:59.999999Z','2026-01-05T23:00:00.123455Z','2026-01-05T23:00:00.123456Z','2026-01-06T22:59:59.999999Z','2026-01-06T23:00:00.000000Z'];
  for(const time of stamps)await admin.query("INSERT INTO merchant_activity(business_id,branch_id,branch_name,actor_subject,actor_name,action,occurred_at) VALUES($1,$2,'Branch A',$3,'Activity Owner','branch.updated',$4)",[business,a,subjects.owner,time]);
  const filter={range:'day',date:'2026-01-06',branchId:a,limit:'1'};
  const pages=[];let cursor:string|null=null;
  do{const page=await activity.list(subjects.owner,business,{...filter,...(cursor?{cursor}:{})});assert.equal(page.total,3);assert.equal(page.people,1);pages.push(page.entries[0].id);cursor=page.nextCursor;}while(cursor);
  assert.equal(new Set(pages).size,3);
  assert.equal(validActivityDay('2026-02-30'),false);assert.equal(validActivityDay('0000-01-01'),false);assert.throws(()=>activityFilter({range:'day',date:'2026-02-30'}));
  assert.throws(()=>activityFilter({range:'week',cursor:'bad!'}));assert.throws(()=>activityFilter({range:'day',date:'2026-01-05',limit:'101'}));
  assert.deepEqual(activityWindow('2026-01-10',activityFilter({range:'week'})),{startDate:'2026-01-04',endDate:'2026-01-11'});
  await assert.rejects(runtime.query("UPDATE merchant_activity SET action='branch.updated' WHERE business_id=$1",[business]),{code:'42501'});
  await assert.rejects(runtime.query("DELETE FROM merchant_activity WHERE business_id=$1",[business]),{code:'42501'});
  await assert.rejects(runtime.query("INSERT INTO merchant_activity(business_id,actor_subject,action,occurred_at) VALUES($1,$2,'branch.updated',now())",[business,subjects.owner]),{code:'42501'});
  // A failed audit write in a real merchant action must roll back the catalogue record as well.
  const marker='activity_fail_'+randomUUID().replaceAll('-','');
  await admin.query(`CREATE FUNCTION ${marker}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.business_id='${business}'::uuid AND NEW.action='catalogue.created' THEN RAISE EXCEPTION 'fixture audit rejected'; END IF; RETURN NEW; END $$`);
  await admin.query(`CREATE TRIGGER ${marker} BEFORE INSERT ON merchant_activity FOR EACH ROW EXECUTE FUNCTION ${marker}()`);
  try{
   await assert.rejects(merchant.createItem(subjects.owner,business,a,{...menuInput,name:'Rollback fixture'}),/fixture audit rejected/);
   assert.equal((await admin.query("SELECT count(*)::int AS count FROM business_catalogue WHERE business_id=$1 AND name='Rollback fixture'",[business])).rows[0].count,0);
  }finally{await admin.query(`DROP TRIGGER ${marker} ON merchant_activity; DROP FUNCTION ${marker}()`);}
  const verifier={verifyAccessToken:async(token:string):Promise<VerifiedIdentity>=>({subject:token,issuer:'https://fixture.invalid',audience:['faji-api'],roles:[],accountType:'business',issuedAt:Math.floor(Date.now()/1000)-1,expiresAt:Math.floor(Date.now()/1000)+3600,sessionId:token})};
  const mod=await Test.createTestingModule({controllers:[MerchantActivityController],providers:[MerchantActivityService,IdentityGuard,AccountGuard,AccessService,{provide:DATABASE_POOL,useValue:runtime},{provide:IDENTITY_VERIFIER,useValue:verifier}]}).compile();
  const application=mod.createNestApplication();app=application;
  application.setGlobalPrefix('api');application.enableVersioning({type:VersioningType.URI});await application.init();
  await request(application.getHttpServer()).get('/api/v1/businesses/'+business+'/activity').expect(401);
  const result=await request(application.getHttpServer()).get('/api/v1/businesses/'+business+'/activity?range=today').set('Authorization','Bearer '+subjects.owner).expect(200);
  assert.equal(result.headers['cache-control'],'no-store');assert.equal(result.body.total,6);
  await request(application.getHttpServer()).get('/api/v1/businesses/'+business+'/activity').set('Authorization','Bearer '+subjects.foreign).expect(403);
 }finally{if(app)await app.close();await runtime.end();await admin.end();}
});
