// Requires the isolated seed-commerce-performance.ts fixture and a loopback API.
const assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');
async function signIn(port,role) {
 const api='http://127.0.0.1:'+Number(port)+'/api/';
 const password='local-performance-fixture-only';
 const res=await fetch(api+'auth/sign-in/email',{method:'POST',redirect:'error',
  headers:{origin:'http://localhost:3000','content-type':'application/json','x-faji-auth-audience':role==='admin'?'admin':'business'},
  body:JSON.stringify({email:'perf-'+role+'@example.test',password})});
 assert.equal(res.status,200,'sign-in '+role+' '+res.status);
 const cookie=res.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');
 if(role==='admin') {
  const proof=await fetch(api+'auth/faji/step-up',{method:'POST',redirect:'error',headers:{cookie,origin:'http://localhost:3000','content-type':'application/json'},body:JSON.stringify({password})});
  assert.ok(proof.ok,'step-up '+proof.status);
 }
 async function get(path,status=200) {
  const response=await fetch(api+'v1/'+path,{headers:{cookie},redirect:'error'});
  assert.equal(response.status,status,path+' '+response.status);
  return response.text();
 }
 return {cookie,get};
}
async function measure(name,action,clients=1,samples=15){
 const times=[];
 const bytes=await action();
 const start=performance.now();
 await Promise.all(Array.from({length:clients},async()=>{
  for(let i=0;i<samples;i++){
   const t=performance.now();
   assert.equal(await action(),bytes);
   times.push(performance.now()-t);
  }
 }));
 const seconds=(performance.now()-start)/1000;
 times.sort((a,b)=>a-b);
 const p=q=>Number(times[Math.ceil(q*times.length)-1].toFixed(2));
 console.log(JSON.stringify({name,clients,n:times.length,bytes,p50:p(.5),p95:p(.95),perSecond:+(times.length/seconds).toFixed(2)}));
}
async function benchmark(port,candidate){
 const {get}=await signIn(port,'owner'),staff=await signIn(port,'staff'),admin=await signIn(port,'admin');
 const id=JSON.parse(await get('auth/me')).memberships[0].resourceId;
 const root='businesses/'+id+'/branches';
 const branches=JSON.parse(await get(root));
 const branch=root+'/'+branches.find(b=>b.name==='Central').id;
 const east=root+'/'+branches.find(b=>b.name==='East').id;
 const reads=(...paths)=>async()=>(await Promise.all(paths.map(p=>get(branch+'/'+p)))).reduce((n,r)=>n+Buffer.byteLength(r),0);
 for(const kind of ['orders','reservations']){
  const list=JSON.parse(await get(branch+'/'+kind));
  assert.equal(list.length,5000);
  assert.equal(JSON.parse(await get(east+'/'+kind+'/page')).items.length,25);
  await staff.get(east+'/'+kind+'/page',403);
  for(const offset of [0,4500]){
   const path=kind+'/page?limit=25'+(offset?'&before='+list[offset-1].id:'');
   const page=JSON.parse(await get(branch+'/'+path));
   assert.deepEqual(page.items,list.slice(offset,offset+25));
   assert.equal(page.nextCursor,page.items.at(-1).id);
   await measure(kind+' '+offset,reads(path));
  }
 }
 if(candidate){
  await staff.get(east+'/tasks',403);
  const data=JSON.parse(await staff.get(branch+'/tasks'));
  assert.equal(data.orderCount,5000);assert.equal(data.reservationCount,5000);
  assert.equal(data.confirmedCount,5);assert.equal(data.recent.length,3);
  assert.equal(data.active.placed,6);
 }
 const home=candidate?reads('tasks'):reads('orders','reservations');
 await measure('home tasks',home);
 await measure('home tasks load',home,6,12);
 const approvals='admin/governance/approvals?limit='+(candidate?5:50)+'&offset=0';
 await measure('admin preview',async()=>{
  const response=await admin.get(approvals);
  assert.equal(JSON.parse(response).items.length,candidate?5:50);
  return Buffer.byteLength(response);
 },1,6);
 await measure('admin attention',async()=>Buffer.byteLength(await admin.get('admin/operations/attention')),1,6);
}
module.exports={signIn};
if(require.main===module)benchmark(process.argv[2],process.argv.includes('--candidate')).catch(error=>{console.error(error);process.exitCode=1});
