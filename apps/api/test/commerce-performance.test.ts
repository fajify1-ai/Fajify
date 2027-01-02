import assert from 'node:assert/strict';
import test from 'node:test';
import {historyPage,historyResult,historySource} from '../src/business/history';
import {FinanceJobs} from '../src/payments/finance-jobs.service';

test('page bounds, status whitelist and cursor validation',()=>{
 const parse=(q:Record<string,unknown>)=>historyPage(q,['placed']);
 assert.equal(parse({}).limit,25);
 assert.equal(parse({limit:'100'}).limit,100);
 for(const limit of ['0','101','01','1.2',['2'],null])assert.throws(()=>parse({limit}));
 for(const status of ['confirmed','',["placed"]])assert.throws(()=>parse({status}));
 assert.throws(()=>parse({before:'invalid'}));
});
test('legacy arrays are unbounded, pages bind filters and use the last visible row',()=>{
 for(const table of ['business_orders','business_reservations'] as const){
  const values:unknown[]=['business','branch',true];
  assert.equal(historySource(table,undefined,values),table);
  const sql=historySource(table,{limit:1,status:'cancelled',before:'cursor'},values);
  assert.match(sql,/status=\$4/);
  assert.match(sql,/business_id=\$1 AND branch_id=\$2 AND id=\$5/);
  assert.match(sql,/ORDER BY created_at DESC,id DESC LIMIT \$6/);
  assert.deepEqual(values.slice(3),['cancelled','cursor',2]);
 }
 const rows=[{id:'1'},{id:'2'}];
 assert.deepEqual(historyResult(rows,1),{items:[rows[0]],nextCursor:'1'});
 assert.equal(historyResult(rows,2).nextCursor,null);
 assert.equal(historyResult([],25).nextCursor,null);
});
test('timer skips lost claims and releases only its own lease on failure',async()=>{
 const calls:string[]=[];
 let claimed=false;
 const pool={query:async(sql:string,[id]:string[])=>{
  calls.push(id);
  return {rowCount:claimed?1:0};
 }};
 let count=0;
 const jobs=new FinanceJobs({pool} as never,{expire:async()=>{count++;throw Error('retry');}} as never,null!,null!,null!);
 await jobs.maintainSimulated();
 assert.equal(count,0);
 claimed=true;
 await assert.rejects(jobs.maintainSimulated(),/retry/);
 assert.equal(count,1);
 assert.equal(calls.length,3);
 assert.equal(calls[1],calls[2]);
 assert.notEqual(calls[0],calls[1]);
});

test('detail requests are exact and cannot be combined with a filtered cursor',()=>{
 const id='73581e91-b111-490b-a665-05e44f9ba535';
 const parse=(query:Record<string,unknown>)=>historyPage(query,['placed']);
 for(const value of [{record:''},{record:[id]},{record:id,status:'placed'},{record:id,before:id}])assert.throws(()=>parse(value));
 const values:unknown[]=['business','branch',false];
 const source=historySource('business_orders',parse({record:id}),values);
 assert.match(source,/business_id=\$1 AND branch_id=\$2 AND id=\$4/);
 assert.deepEqual(values.slice(3),[id,26]);
});
