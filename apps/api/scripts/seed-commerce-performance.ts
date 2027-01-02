// Run once in a freshly migrated, explicitly marked, loopback PostgreSQL 16 database.
import {Pool} from 'pg';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {assertDisposable} from '../../../packages/database/scripts/disposable-target';

async function seed() {
 const url=new URL(process.env.FAJI_DATABASE_URL!);
 assert.equal(url.hostname,'127.0.0.1');
 const pool=new Pool({connectionString:url.href,max:1});
 try {
  await assertDisposable(pool);
  const {hashPassword}=await import('better-auth/crypto');
  const password=await hashPassword('local-performance-fixture-only');
  await pool.query('BEGIN');
  for(const role of ['owner','staff','admin']){
   const subject='perf-'+role;
   await pool.query(`INSERT INTO auth_user(id,name,email,email_verified,account_type,terms_accepted)
    VALUES($1,$1,$2,true,$3,true)`,[subject,subject+'@example.test',role==='admin'?'admin':'business']);
   await pool.query("INSERT INTO auth_account(id,account_id,provider_id,user_id,password) VALUES($1,$2,'credential',$2,$3)",[randomUUID(),subject,password]);
  }
  await pool.query("INSERT INTO application_roles(identity_subject,role) VALUES('perf-admin','platform-admin')");
  await pool.query("INSERT INTO admin_scope_grants(identity_subject,scope,granted_by) VALUES ('perf-admin','governance.read','fixture'),('perf-admin','support.read','fixture')");
  await pool.query("INSERT INTO business_onboarding(applicant_subject,display_name) SELECT 'perf-owner','Performance queue '||i FROM generate_series(1,55)i");
  const business=(await pool.query(`INSERT INTO business_onboarding(applicant_subject,display_name,status,reviewer_subject,reviewed_at)
    VALUES('perf-owner','Benchmark Kitchen','approved','fixture',now()) RETURNING id`)).rows[0].id;
  await pool.query("INSERT INTO resource_memberships(identity_subject,resource_type,resource_id,role,active) VALUES ('perf-owner','business',$1,'owner',true),('perf-staff','business',$1,'staff',true)",[business]);
  for(const [name,n] of [['Central',5000],['East',500]] as const){
   const branch=(await pool.query('INSERT INTO business_branches(business_id,name,is_default) VALUES($1,$2,$3) RETURNING id',[business,name,name==='Central'])).rows[0].id;
   if(name==='Central')await pool.query("INSERT INTO resource_memberships(identity_subject,resource_type,resource_id,role,active) VALUES ('perf-staff','branch',$1,'staff',true)",[branch]);
   const item=(await pool.query("INSERT INTO business_catalogue(business_id,branch_id,name,kind,price_minor,published) VALUES($1,$2,'Lunch','service',12345,true) RETURNING id",[business,branch])).rows[0].id;
   const slot=(await pool.query(`INSERT INTO business_availability(business_id,branch_id,catalogue_id,starts_at,ends_at,capacity,reserved)
    VALUES($1,$2,$3,now()+interval '1 day',now()+interval '25 hours',100,5) RETURNING id`,[business,branch,item])).rows[0].id;
   await pool.query(`INSERT INTO business_orders(business_id,branch_id,customer_subject,total_minor,currency,status,created_at)
    SELECT $1,$2,'guest-'||i,12345,'NGN',CASE WHEN i<=6 THEN 'placed' ELSE 'fulfilled' END,
     now()-(i/5)*interval '1 minute' FROM generate_series(1,$3::int)i`,[business,branch,n]);
   await pool.query(`INSERT INTO business_reservations(business_id,branch_id,availability_id,customer_subject,guest_name,guests,status,created_at)
    SELECT $1,$2,$3,'guest-'||i,$5::text||' guest '||i,1,CASE WHEN i<=5 THEN 'confirmed' ELSE 'completed' END,
     now()-(i/5)*interval '1 minute' FROM generate_series(1,$4::int)i`,[business,branch,slot,n,name]);
   console.log({business,branch,name,n});
  }
  await pool.query('COMMIT');
  await pool.query('ANALYZE business_orders; ANALYZE business_reservations; ANALYZE business_availability');
 }finally{await pool.end();}
}
void seed();
