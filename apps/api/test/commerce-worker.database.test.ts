import 'reflect-metadata';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {assertDisposable} from '../../../packages/database/scripts/disposable-target';
import {applyMigrations} from '../../../packages/database/scripts/migrate';
import {grantM5Runtime} from '../../../packages/database/scripts/grant-m5-runtime';
import {FinanceLedger} from '../src/payments/finance-ledger.service';
import {FinanceJobs} from '../src/payments/finance-jobs.service';

test('API and worker share scans while independent workers drain and fence jobs',async()=>{
 const admin=new Pool({connectionString:process.env.FAJI_DATABASE_URL});
 const url=new URL(process.env.FAJI_RUNTIME_DATABASE_URL!);
 const runtime=new Pool({connectionString:url.href});
 try{
  assert.notEqual(new URL(process.env.FAJI_DATABASE_URL!).username,url.username);
  await assertDisposable(admin);await assertDisposable(runtime);
  await applyMigrations(admin);
  await grantM5Runtime(admin,url.href);
  await assert.rejects(runtime.query('DELETE FROM commerce_maintenance'),{code:'42501'});
  const ledger=new FinanceLedger(runtime);
  let expires=0,fulfilled=0,processed=0;
  const replica=()=>new FinanceJobs(ledger,{expire:async()=>{expires++;}} as never,
   {fulfilment:async()=>{fulfilled++;}} as never,null!,null!);
  const first=replica(),other=replica();
  const resource=randomUUID();
  const event=await admin.query("INSERT INTO outbox_events(event_type,payload) VALUES('payment.verified',$1) RETURNING id",[JSON.stringify({paymentIntentId:resource})]);
  await Promise.all([first.maintainSimulated(),other.tick(0),first.tick(0)]);
  assert.equal(expires,1);assert.equal(fulfilled,1);
  assert.equal((await runtime.query('SELECT 1 FROM finance_consumed_events WHERE event_id=$1',[event.rows[0].id])).rowCount,1);
  await admin.query("UPDATE commerce_maintenance SET next_at=now(),lease_until=now()-interval '1 minute',lease_id=$1",[randomUUID()]);
  await other.maintainSimulated();
  assert.equal(expires,2);assert.equal(fulfilled,2);
  const job=await admin.query("UPDATE finance_jobs SET next_at=now()-interval '1 week' WHERE kind='payment' AND resource_id=$1 RETURNING id",[resource]);
  const id=job.rows[0].id;
  const successor=randomUUID();
  first.run=other.run=async(_kind,key)=>{
   assert.equal(key,resource);
   processed++;
   // Simulate a takeover before the stale worker tries to acknowledge.
   await admin.query("UPDATE finance_jobs SET lease_id=$1 WHERE id=$2",[successor,id]);
   return {done:true,recurring:false};
  };
  await Promise.all([first.tick(1),other.tick(1)]);
  assert.equal(processed,1);
  assert.deepEqual((await runtime.query('SELECT state,lease_id FROM finance_jobs WHERE id=$1',[id])).rows,[{state:'running',lease_id:successor}]);
  await admin.query("UPDATE finance_jobs SET attempts=8,lease_until=now()-interval '1 second' WHERE id=$1",[id]);
  await other.tick(0);
  assert.deepEqual((await runtime.query('SELECT state,lease_id FROM finance_jobs WHERE id=$1',[id])).rows,[{state:'dead',lease_id:null}]);
 }finally{await Promise.all([admin.end(),runtime.end()]);}
});
