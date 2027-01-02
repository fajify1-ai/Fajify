// Run on separate disposable clones with identical work queues. The optional
// argument is the built apps/api/dist directory for the revision under test.
import 'reflect-metadata';
import {resolve} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {strict as assert} from 'node:assert';
import {Pool} from 'pg';
import {assertDisposable} from '../../../packages/database/scripts/disposable-target';

async function run(){
 const url=new URL(process.env.FAJI_RUNTIME_DATABASE_URL!);
 assert.equal(url.hostname,'127.0.0.1');
 assert.equal(process.env.NODE_ENV,'test');
 assert.equal(process.env.FAJI_PAYMENT_MODE,'simulated');
 const pool=new Pool({connectionString:url.href,max:12});
 try{
  await assertDisposable(pool);
  const load=(name:string)=>require(resolve(process.argv.slice(2).find(arg=>arg!=='--smoke')??'dist','payments',name+'.service.js'));
  const {FinanceLedger}=load('finance-ledger'),{CommerceLifecycle}=load('commerce-lifecycle');
  const {FinancialOperations}=load('financial-operations'),{FinanceJobs}=load('finance-jobs');
  const stats=async()=>(await pool.query(`SELECT relname,seq_scan::int,idx_scan::int FROM pg_stat_user_tables
   WHERE relname IN ('business_reservations','business_orders','paid_holds') ORDER BY 1`)).rows;
  let expires=0,fulfilments=0;
  function replica(){
   // No external payment, mail, SMS or push transport is constructed.
   const ledger=new FinanceLedger(pool),commerce=new CommerceLifecycle(ledger,null);
   const operations=new FinancialOperations(ledger,commerce,null);
   const expire=commerce.expire.bind(commerce),fulfil=operations.fulfilment.bind(operations);
   commerce.expire=(limit:number)=>{expires++;return expire(limit);};
   operations.fulfilment=(limit:number)=>{fulfilments++;return fulfil(limit);};
   return new FinanceJobs(ledger,commerce,operations,null,null);
  }
  const [first,second,left,right]=Array.from({length:4},replica);
  const seconds=process.argv.includes('--smoke')?6:300;
  const before=await stats(),start=Date.now();
  for(let i=0;i<seconds;i++){
   await wait(Math.max(0,start+i*1000-Date.now()));
   const workers=[first.tick(),second.tick()];
   const fallback=i%5===0?[left.maintainSimulated(),right.maintainSimulated()]:[];
   await Promise.all([...workers,...fallback]);
  }
  await wait(Math.max(0,start+seconds*1000-Date.now()));
  await pool.query('SELECT pg_stat_force_next_flush()');
  console.log(JSON.stringify({before,after:await stats(),elapsed:Date.now()-start,expires,fulfilments}));
 }finally{await pool.end();}
}
void run();
