// Local-only browser acceptance against the real API and both built web apps.
const assert=require('node:assert/strict');
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../apps/business_web/package.json'))('playwright');
const {signIn}=require('../apps/api/scripts/bench-commerce.cjs');
const [api,business,admin]=process.argv.slice(2,5).map(Number);
const baseline=process.argv.includes('--baseline');

async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  for(const role of ['owner','admin']){
   const {cookie,get}=await signIn(api,role);
   const owner=role==='owner';
   const origin='http://127.0.0.1:'+(owner?business:admin);
   const me=JSON.parse(await get('auth/me'));
   const id=owner?me.memberships[0].resourceId:null;
   const branches=owner?JSON.parse(await get('businesses/'+id+'/branches')):[];
   const errors=[];
   async function open(name){
    const context=await browser.newContext({viewport:{width:owner?390:1440,height:900}});
    await context.addCookies(cookie.split('; ').map(pair=>({name:pair.split('=')[0],value:pair.slice(pair.indexOf('=')+1),url:origin,httpOnly:true})));
    if(owner)await context.addInitScript(([key,branch])=>localStorage.setItem(key,branch),
     ['fajify:business:'+me.subject+':branch:'+id,branches.find(b=>b.name===name).id]);
    const page=await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror',e=>errors.push(e.message));
    const calls=[];
    page.on('response',res=>{
     const path=new URL(res.url()).pathname;
     if(path.startsWith('/api/platform/'))calls.push(path.split('/').pop()+' '+res.status());
    });
    await page.goto(origin+'/dashboard',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(label=>document.body.innerText.includes(label),owner?name+' guest':'Performance queue ');
    const ready=await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(performance.now())))));
    const metrics=await page.evaluate(()=>({js:performance.getEntriesByType('resource').filter(v=>v.name.includes('.js')).reduce((n,x)=>n+x.encodedBodySize,0),overflow:document.documentElement.scrollWidth>innerWidth}));
    console.log(JSON.stringify({role,name,ready:Math.round(ready),...metrics,calls}));
    assert.equal(metrics.overflow,false);
    assert.ok(calls.every(call=>call.endsWith(' 200')));
    assert.deepEqual(errors,[]);
    if(owner&&!baseline){
     assert.ok(calls.includes('tasks 200'));
     assert.ok(!calls.some(call=>/^(orders|reservations) /.test(call)));
     await page.getByText('6 active orders',{exact:true}).waitFor();
     await page.getByText('5 confirmed reservations',{exact:true}).waitFor();
    }
    return {context,page,calls};
   }
   for(let i=0;i<4;i++){
    const {context}=await open(owner?'East':'Overview');
    await context.close();
   }
   if(!owner||baseline)continue;
   const {page,context,calls}=await open('Central');
   await page.getByText('6 active orders',{exact:true}).click();
   await page.getByRole('button',{name:'Completed 4994',exact:true}).click();
   await page.getByRole('button',{name:'View details'}).first().click();
   await page.getByRole('region',{name:'Order details'}).waitFor();
   await page.getByRole('button',{name:'Reservations',exact:true}).first().click();
   await page.getByRole('button',{name:'All reservations',exact:true}).click();
   await page.getByRole('button',{name:'All 5000',exact:true}).waitFor();
   await page.getByRole('button',{name:/Booking details.*Central guest/}).first().click();
   await page.locator('.v2-booking-detail').waitFor();
   assert.equal(calls.filter(c=>c==='calendar 200').length,5);
   assert.deepEqual(errors,[]);
   assert.ok(calls.every(c=>c.endsWith(' 200')));
   console.log('PASS authenticated order history, booking calendar and scoped details',calls);
   await context.close();
  }
 }finally{await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
