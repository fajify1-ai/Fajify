import 'reflect-metadata';
import {strict as assert} from 'node:assert';
import {Pool} from 'pg';
import {assertDisposable} from '../../../packages/database/scripts/disposable-target';
import {BusinessService} from '../src/business/business.service';
import {AccessService} from '../src/auth/access.service';
import {historyResult} from '../src/business/history';

async function run(){
 const url=new URL(process.env.FAJI_RUNTIME_DATABASE_URL!);
 assert.equal(url.hostname,'127.0.0.1');
 const pool=new Pool({connectionString:url.href,max:1});
 try{
  await assertDisposable(pool);
  const owner='perf-owner';
  const {business_id:business,id:branch}=(await pool.query(`SELECT b.business_id,b.id FROM business_branches b
    JOIN business_onboarding o ON o.id=b.business_id WHERE o.applicant_subject=$1 AND b.name='Central'`,[owner])).rows[0];
  // Capture the service's final query on the real session, including bound parameters.
  let last:{text:string;values:unknown[]}|undefined;
  const client=await pool.connect();
  const query=client.query.bind(client) as (...args:unknown[])=>unknown;
  client.query=((text:string,values:unknown[],...rest:unknown[])=>{
   if(/^SELECT [or]\./.test(text))last={text,values};
   return query(text,values,...rest);
  }) as typeof client.query;
  client.release();
  const service=new BusinessService(pool,new AccessService(pool));
  for(const kind of ['orders','reservations'] as const){
   const read=service[kind].bind(service,owner,business,branch);
   const full=await read();
   assert.equal(full.length,5000);
   async function explain(label:string){
    assert.ok(last);
    const {text,values}=last;
    const samples=[];
    for(let i=0;i<11;i++){
     await pool.query('BEGIN');
     if(kind==='orders')await pool.query('SET LOCAL jit = off');
     const plan=(await pool.query('EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) '+text,values)).rows[0]['QUERY PLAN'][0];
     await pool.query('COMMIT');
     samples.push(plan);
    }
    const median=samples.sort((a,b)=>a['Execution Time']-b['Execution Time'])[5];
    console.log(JSON.stringify({kind,label,ms:median['Execution Time'],hits:median.Plan['Shared Hit Blocks'],reads:median.Plan['Shared Read Blocks'],plan:median.Plan}));
   }
   await explain('full');
   for(const status of [undefined,kind==='orders'?'fulfilled':'completed']){
    const expected=status?full.filter(row=>row.status===status):full;
    for(const offset of [0,4500]){
     const rows=await read({limit:25,status,before:expected[offset-1]?.id});
     const page=historyResult(rows,25);
     assert.deepEqual(page.items,expected.slice(offset,offset+25));
     assert.equal(page.nextCursor,expected[offset+24].id);
     await explain((status??'all')+'-'+offset);
    }
   }
  }
 }finally{await pool.end();}
}
void run();
