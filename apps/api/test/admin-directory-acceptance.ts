import 'reflect-metadata';
import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {Test} from '@nestjs/testing';
import request from 'supertest';
import type {NestExpressApplication} from '@nestjs/platform-express';
import {AdminOperationsModule} from '../src/admin/admin.module';
import {BetterAuthService} from '../src/auth/better-auth.service';
import {DatabaseModule} from '../src/database.module';
import {setupApi} from '../src/main';
import {DATABASE_POOL} from '../src/tokens';
import {assertDisposable} from '../../../packages/database/scripts/disposable-target';

const db=new Pool({connectionString:process.env.FAJI_DATABASE_URL});
const runtime=new Pool({connectionString:process.env.FAJI_RUNTIME_DATABASE_URL});
const password='throwaway-directory-fixture-password';
const customers='/api/v1/admin/directory/customers',businesses='/api/v1/admin/directory/businesses';
const customerActivity='/api/v1/admin/integrations/customers/river/activity';
const registered='2026-10-17T12:00:00Z';
const bakery='afd982fe-7dbe-4608-91bb-96b55dd0e2b6';
const hotel='78005435-043f-4533-9087-16519c5c2391';
const shop='cb0a11d0-5757-4b65-bc53-2285ce851bc4';
const inactive='2f523a82-0287-40e7-92ef-e268d14ad31c';
const deleted='db9a448c-ed81-424a-b078-d0a3cb64dc75';
let app:NestExpressApplication;

before(async()=>{
 await assertDisposable(db);
 await assertDisposable(runtime);
 Object.assign(process.env,{
  NODE_ENV:'test',BETTER_AUTH_SECRET:'disposable-admin-directory-test-secret',BETTER_AUTH_URL:'http://127.0.0.1:3001',
  FAJI_WEB_ORIGINS:'http://127.0.0.1:3002',FAJI_EMAIL_DELIVERY_ENABLED:'false'
 });
 const module=await Test.createTestingModule({imports:[DatabaseModule,AdminOperationsModule]})
  .overrideProvider(DATABASE_POOL).useValue(runtime).compile();
 app=module.createNestApplication<NestExpressApplication>({bodyParser:false});
 app.use('/api/auth',(req:import('express').Request,res:import('express').Response,next:import('express').NextFunction)=>{
  if(req.originalUrl.startsWith('/api/auth/faji/'))return next();
  return module.get(BetterAuthService).handle(req,res).catch(next);
 });
 app.useBodyParser('json');
 setupApi(app);
 await app.init();
 const {hashPassword}=await import('better-auth/crypto');const hash=await hashPassword(password);
 for(const [id,scope] of [['customer-ops','integrations.read'],['business-ops','governance.read']] as const){
  await db.query("INSERT INTO auth_user(id,name,email,email_verified,account_type) VALUES($1,$1,$2,true,'admin')",[id,id+'@fixture.test']);
  await db.query("INSERT INTO auth_account(id,account_id,provider_id,user_id,password) VALUES($1,$2,'credential',$2,$3)",[randomUUID(),id,hash]);
  await db.query("INSERT INTO application_roles(identity_subject,role) VALUES($1,'platform-admin')",[id]);
  await db.query("INSERT INTO admin_scope_grants(identity_subject,scope,granted_by) VALUES($1,$2,'fixture-owner')",[id,scope]);
 }
 await db.query(`INSERT INTO auth_user(id,name,email,email_verified,account_type,created_at) VALUES
  ('river','River Guest','river@fixture.test',true,'customer',$1),
  ('mango','Mango % Guest','mango@fixture.test',false,'customer',$1),
  ('bay','Bay Guest','bay@fixture.test',true,'customer',$1),
  ('merchant','Owner','merchant@fixture.test',true,'business',$1)`,[registered]);
 await db.query("UPDATE user_profiles SET suspended=true WHERE identity_subject='mango'");
 await db.query("UPDATE account_access SET suspended=true WHERE identity_subject='bay'");
 await db.query(`INSERT INTO business_onboarding(id,applicant_subject,display_name,status,reviewer_subject,reviewed_at,created_at,deletion_due_at) VALUES
  ($1,'merchant','River Bakery','approved','business-ops',now(),$6,NULL),
  ($2,'merchant','Mango Hotel','pending',NULL,NULL,$6,NULL),
  ($3,'merchant','Mango % Shop','rejected','business-ops',now(),$6,NULL),
  ($4,'merchant','Inactive Kitchen','approved','business-ops',now(),$6,now()+interval '1 day'),
  ($5,'merchant','Deleted Kitchen','approved','business-ops',now(),$6,now()-interval '1 day')
 `,[bakery,hotel,shop,inactive,deleted,registered]);
 const branch=randomUUID(),otherBranch=randomUUID(),catalogue=randomUUID(),slot=randomUUID();
 await db.query(`INSERT INTO business_branches(id,business_id,name) VALUES ($1,$3,'Lagos branch'),($2,$4,'Other branch')`,[branch,otherBranch,bakery,hotel]);
 await db.query(`INSERT INTO business_orders(id,business_id,branch_id,customer_subject,total_minor,currency,created_at) VALUES
  ($1,$3,$4,'river',1000,'NGN',$6),($2,$5,$7,'mango',1000,'NGN',$6)`,
  [randomUUID(),randomUUID(),bakery,branch,hotel,registered,otherBranch]);
 await db.query(`INSERT INTO business_catalogue(id,business_id,branch_id,name,kind,price_minor)
  VALUES($1,$2,$3,'Lunch package','package',1000)`,[catalogue,bakery,branch]);
 await db.query(`INSERT INTO business_availability(id,business_id,branch_id,catalogue_id,starts_at,ends_at,capacity)
  VALUES($1,$2,$3,$4,now()+interval '1 day',now()+interval '2 days',5)`,[slot,bakery,branch,catalogue]);
 await db.query(`INSERT INTO business_reservations(id,business_id,branch_id,availability_id,customer_subject,guests,created_at)
  VALUES($1,$2,$3,$4,'river',1,$5)`,[randomUUID(),bakery,branch,slot,registered]);
});

after(async()=>{if(app)await app.close();else await runtime.end();await db.end();});

async function signIn(id:string){
 const http=request(app.getHttpServer());
 const login=await http.post('/api/auth/sign-in/email').set('x-faji-auth-audience','admin').send({email:id+'@fixture.test',password});
 assert.equal(login.status,200);
 const authorization='Bearer '+login.body.token;
 const verification=await http.post('/api/auth/faji/step-up').set('Authorization',authorization).send({password});
 assert.equal(verification.status,201);
 return authorization;
}

test('directories enforce their read scopes and provide accurate totals, stable pages, and audited activity',async()=>{
 const http=request(app.getHttpServer());
 const customerAdmin=await signIn('customer-ops'),businessAdmin=await signIn('business-ops');
 const get=(path:string,role:string)=>http.get(path).set('Authorization',role);
 assert.equal((await http.get(customers)).status,401);
 assert.equal((await get(customers,businessAdmin)).status,403);
 assert.equal((await get(businesses,customerAdmin)).status,403);
 assert.equal((await get(businesses+'/'+bakery+'/activity',customerAdmin)).status,403);
 assert.equal((await get(customerActivity,businessAdmin)).status,403);

 const first=await get(customers+'?limit=1',customerAdmin);
 assert.equal(first.status,200,JSON.stringify(first.body));
 assert.equal(first.headers['cache-control'],'no-store');
 assert.deepEqual(first.body.totals,{total:3,active:1,suspended:2});
 assert.equal(first.body.matchingTotal,3);
 assert.equal(first.body.items[0].id,'river');
 assert.equal(first.body.nextCursor,'river');
 const next=await get(customers+'?limit=2&cursor=river',customerAdmin);
 assert.deepEqual(next.body.items.map((row:{id:string})=>row.id),['mango','bay']);
 assert.equal(next.body.nextCursor,null);
 const email=await get(customers+'?q=RIVER%40FIXTURE.TEST&status=active',customerAdmin);
 assert.equal(email.body.matchingTotal,1);
 assert.equal(email.body.items[0].email,'river@fixture.test');
 const literal=await get(customers+'?q=%25&status=suspended',customerAdmin);
 assert.equal(literal.body.matchingTotal,1);
 assert.equal(literal.body.items[0].id,'mango');
 assert.deepEqual(literal.body.totals,first.body.totals);
 assert.equal((await get(customers+'?status=deleted&limit=51',customerAdmin)).status,400);

 const businessFirst=await get(businesses+'?limit=2',businessAdmin);
 assert.equal(businessFirst.status,200,JSON.stringify(businessFirst.body));
 assert.deepEqual(businessFirst.body.totals,{total:5,approved:1,pending:1,rejected:1,inactive:1,deleted:1});
 const businessNext=await get(businesses+'?limit=3&cursor='+businessFirst.body.nextCursor,businessAdmin);
 assert.equal(businessNext.body.nextCursor,null);
 assert.equal(new Set([...businessFirst.body.items,...businessNext.body.items].map((row:{id:string})=>row.id)).size,5);
 const filtered=await get(businesses+'?status=rejected&q=mango',businessAdmin);
 assert.equal(filtered.body.matchingTotal,1);
 assert.equal(filtered.body.items[0].id,shop);
 assert.deepEqual(filtered.body.totals,businessFirst.body.totals);
 assert.equal((await get(businesses+'?cursor=not-a-uuid',businessAdmin)).status,400);
 assert.equal((await get(businesses+'?q='+deleted.toUpperCase(),businessAdmin)).body.items[0].status,'deleted');
 const empty=await get(businesses+'?q=unknown',businessAdmin);
 assert.deepEqual(empty.body.items,[]);
 assert.equal(empty.body.matchingTotal,0);

 const operations=await get(businesses+'/'+bakery+'/activity',businessAdmin);
 assert.equal(operations.status,200,JSON.stringify(operations.body));
 assert.deepEqual(new Set(operations.body.items.map((row:{kind:string})=>row.kind)),new Set(['order','reservation']));
 assert.ok(operations.body.items.every((row:{branchName:string})=>row.branchName==='Lagos branch'));
 assert.ok(operations.body.items.every((row:Record<string,unknown>)=>!('customerSubject'in row)&&!('totalMinor'in row)));
 const activity=await get(customerActivity,customerAdmin);
 assert.equal(activity.status,200,JSON.stringify(activity.body));
 assert.deepEqual(new Set(activity.body.items.map((row:{kind:string})=>row.kind)),new Set(['order','reservation']));
 assert.equal((await get('/api/v1/admin/integrations/customers/merchant/activity',customerAdmin)).status,404);
 const audits=await db.query("SELECT operation,actor_subject,resource_id FROM admin_action_events WHERE operation IN ('directory.business_history_read','integration.customer_history_read') ORDER BY operation");
 assert.deepEqual(audits.rows,[
  {operation:'directory.business_history_read',actor_subject:'business-ops',resource_id:bakery},
  {operation:'integration.customer_history_read',actor_subject:'customer-ops',resource_id:'river'}
 ]);
 assert.ok((await db.query("SELECT count(*)::int AS total FROM admin_action_events WHERE operation='admin.read_requested'")).rows[0].total>=12);
});

test('dashboard access returns only the signed-in admin’s active scopes',async()=>{
 const path='/api/v1/admin/access/manager',http=request(app.getHttpServer());
 await db.query('DELETE FROM auth_rate_limit');
 const customerAdmin=await signIn('customer-ops'),businessAdmin=await signIn('business-ops');
 const get=(role:string)=>http.get(path).set('Authorization',role);
 assert.equal((await http.get(path)).status,401);

 const customer=await get(customerAdmin);
 assert.equal(customer.status,200);
 assert.equal(customer.headers['cache-control'],'no-store');
 assert.deepEqual(customer.body,{canManageAdmins:false,managerSubject:null,scopes:['integrations.read']});

 const business=await get(businessAdmin);
 assert.equal(business.status,200);
 assert.deepEqual(business.body,{canManageAdmins:false,managerSubject:null,scopes:['governance.read']});
 await db.query("UPDATE admin_scope_grants SET active=false WHERE identity_subject='business-ops' AND scope='governance.read'");
 try{
  const revoked=await get(businessAdmin);
  assert.equal(revoked.status,200);
  assert.deepEqual(revoked.body.scopes,[]);
  assert.equal((await http.get(businesses).set('Authorization',businessAdmin)).status,403);
 }finally{
  await db.query("UPDATE admin_scope_grants SET active=true WHERE identity_subject='business-ops' AND scope='governance.read'");
 }
});

test('attention summaries show full queue counts and age only for the admin’s queue scopes',async()=>{
 const path='/api/v1/admin/operations/attention',http=request(app.getHttpServer());
 await db.query('DELETE FROM auth_rate_limit');
 const customerAdmin=await signIn('customer-ops'),businessAdmin=await signIn('business-ops');
 const get=(role:string)=>http.get(path).set('Authorization',role);
 assert.equal((await http.get(path)).status,401);
 assert.deepEqual((await get(customerAdmin)).body,[]);

 const liveBranch=await db.query('SELECT id FROM business_branches WHERE business_id=$1',[bakery]);
 const archivedBranch=randomUUID();
 await db.query("INSERT INTO business_branches(id,business_id,name,active,archived_at) VALUES($1,$2,'Archived Test Branch',false,now())",[archivedBranch,bakery]);
 const oldest='2026-10-18T10:01:00.000Z';
 const newer='2026-10-19T11:00:00.000Z';
 await db.query(`INSERT INTO branch_location_reviews(business_id,branch_id,proposed,previous,status,author,submitted_at)
  VALUES($1,$2,'{}','{}','pending','merchant',$3),($1,$4,'{}','{}','pending','merchant',$5)`,
  [bakery,liveBranch.rows[0].id,newer,archivedBranch,registered]);
 await db.query("INSERT INTO account_kyc_verifications(identity_subject,status,submitted_at) VALUES('river','pending',$1)",[oldest]);
 await db.query(`INSERT INTO customer_support_cases(customer_subject,request_key,fingerprint,category,subject,status,priority,created_at)
  VALUES('river','opened-queue',repeat('a',64),'account','Help with account','open','normal',$1),
   ('river','urgent-queue',repeat('b',64),'account','Time-sensitive issue','open','urgent',$2),
   ('mango','closed-queue',repeat('c',64),'account','Old issue','closed','high',$3)`,[oldest,newer,registered]);
 await db.query(`INSERT INTO admin_incidents(incident_type,summary,severity,state,created_by,created_at) VALUES
  ('platform','Investigate fixture incident','critical','investigating','fixture-owner',$1),
  ('platform','Observe fixture incident','low','open','fixture-owner',$2),
  ('platform','Resolved fixture incident','high','resolved','fixture-owner',$3)`,[newer,oldest,registered]);

 const governance=await get(businessAdmin);
 assert.equal(governance.status,200,JSON.stringify(governance.body));
 assert.equal(governance.headers['cache-control'],'no-store');
 assert.deepEqual(governance.body,[
  {queue:'business_approvals',count:1,oldestAt:new Date(registered).toISOString(),urgentCount:0},
  {queue:'account_kyc',count:1,oldestAt:oldest,urgentCount:0},
  {queue:'location_reviews',count:1,oldestAt:newer,urgentCount:0}
 ]);
 await db.query(`INSERT INTO admin_scope_grants(identity_subject,scope,granted_by)
  VALUES('customer-ops','support.read','fixture-owner'),('customer-ops','monitoring.read','fixture-owner')`);
 const operations=await get(customerAdmin);
 assert.deepEqual(operations.body,[
  {queue:'support_cases',count:2,oldestAt:oldest,urgentCount:1},
  {queue:'incidents',count:2,oldestAt:oldest,urgentCount:1}
 ]);
 await db.query("UPDATE admin_scope_grants SET active=false WHERE identity_subject='customer-ops' AND scope='support.read'");
 assert.deepEqual((await get(customerAdmin)).body,[operations.body[1]]);
 const audit=await db.query("SELECT actor_subject FROM admin_action_events WHERE operation='admin.read_requested' AND resource_id='AdminAttentionController:attention' ORDER BY id");
 assert.equal(audit.rows.length,4);
});
