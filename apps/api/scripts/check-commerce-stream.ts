import assert from 'node:assert/strict';
import {Pool} from 'pg';
import {setTimeout as wait} from 'node:timers/promises';
import {assertDisposable} from '../../../packages/database/scripts/disposable-target';
const {signIn}=require('./bench-commerce.cjs');

// Run against the isolated commerce fixture. A real staff cookie traverses the
// authorization guards. A second connection generates commit/rollback signals.
async function check(){
 const url=new URL(process.env.FAJI_DATABASE_URL!);
 assert.equal(url.hostname,'127.0.0.1');
 const pool=new Pool({connectionString:url.href,max:1});
 const port=Number(process.argv[2]);
 const controller=new AbortController();
 try{
  await assertDisposable(pool);
  const {cookie,get}=await signIn(port,'staff');
  const id=JSON.parse(await get('auth/me')).memberships[0].resourceId;
  const rows=(await pool.query('SELECT id,name FROM business_branches WHERE business_id=$1',[id])).rows;
  const central=rows.find(b=>b.name==='Central').id;
  const east=rows.find(b=>b.name==='East').id;
  const base='businesses/'+id+'/branches/';
  const endpoint=(branch:string)=>'http://127.0.0.1:'+port+'/api/v1/'+base+branch+'/changes';
  const open=(branch:string)=>fetch(endpoint(branch),{headers:{cookie},signal:controller.signal,redirect:'error'});
  assert.equal((await fetch(endpoint(central))).status,401);
  assert.equal((await open(east)).status,403);
  for(const kind of ['orders','reservations']){
   const other=(await pool.query('SELECT id FROM business_'+kind+' WHERE branch_id=$1 LIMIT 1',[east])).rows[0];
   for(const filter of ['before','record']){
    const data=JSON.parse(await get(base+central+'/'+kind+'/page?'+filter+'='+other.id));
    assert.deepEqual(data,{items:[],nextCursor:null});
   }
  }
  const response=await open(central);
  assert.equal(response.status,200);
  const reader=response.body!.getReader(),decoder=new TextDecoder();
  let text='',ended=false;
  const read=(async()=>{
   for(;;){
    const part=await reader.read();
    if(part.done){ended=true;return;}
    text+=decoder.decode(part.value);
   }
  })();
  const until=async(ready:()=>boolean)=>{
   const start=performance.now();
   while(!ready()&&performance.now()-start<8000)await wait(20);
   assert.ok(ready());return Math.round(performance.now()-start);
  };
  await until(()=>text.includes(': ready'));
  const change=async(branch:string,commit=true)=>{
   await pool.query('BEGIN');
   try{
    await pool.query(`UPDATE business_orders SET status=status WHERE id IN
     (SELECT id FROM business_orders WHERE branch_id=$1 LIMIT 3)`,[branch]);
    await pool.query(commit?'COMMIT':'ROLLBACK');
   }catch(e){await pool.query('ROLLBACK');throw e;}
  };
  await change(east);
  await change(central,false);
  await wait(900);
  assert.doesNotMatch(text,/data:/);
  await change(central);
  const elapsed=await until(()=>text.includes('data: changed'));
  assert.equal(text.match(/data:/g)?.length,1);
  assert.ok(!text.includes(id)&&!text.includes(central));
  await pool.query("UPDATE resource_memberships SET active=false WHERE identity_subject='perf-staff' AND resource_type='branch' AND resource_id=$1",[central]);
  try{
   await change(central);
   await until(()=>ended);
   await read;
   assert.equal(text.match(/data:/g)?.length,1);
   assert.equal((await open(central)).status,403);
  }finally{
   await pool.query("UPDATE resource_memberships SET active=true WHERE identity_subject='perf-staff' AND resource_type='branch' AND resource_id=$1",[central]);
  }
  console.log('PASS scoped stream, rollback, coalescing, revocation and cursor isolation. Commit to signal (ms)',elapsed);
 }finally{controller.abort();await pool.end();}
}
void check();
