import {chromium} from 'playwright';

import assert from 'node:assert/strict';

// Browser-only regression against a local build. All authentication requests are intercepted.
const origin=process.env.FAJI_WEB_TEST_ORIGIN??'http://127.0.0.1:3916';
if(!['127.0.0.1','localhost'].includes(new URL(origin).hostname))throw Error('Use a local test server');
const b=await chromium.launch();
try{
const p=await b.newPage();

p.setDefaultTimeout(15000);
let calls=0;
const errors=[];
p.on('pageerror',err=>errors.push(err.message));
await p.route('**/api/auth/**',route=>{
 const req=route.request();
 if(!req.url().endsWith('/email'))return route.abort();
 const a=req.headers()['x-faji-auth-audience'];
 assert.equal(a,new URL(p.url()).pathname.startsWith('/business/')?'business':'customer');
 if(req.url().includes('sign-up'))assert.equal(req.postDataJSON().accountType,a);
 else assert.equal(req.postDataJSON().rememberMe,true);
 calls++;
 return route.fulfill({status:401,json:{message:'Fixture response'}});
});
for(const business of [false,true])for(const register of [false,true]){
 const url=origin+(business?'/business':'')+(register?'/register':'/login');
 await p.goto(url);
 await p.locator('main[data-connected-auth]').waitFor();
 for(const provider of ['Google','Apple']){
  const button=p.getByRole('button',{name:provider+', coming soon'});
  assert.equal(await button.isDisabled(),true);
  assert.equal(await button.getAttribute('type'),'button');
  assert.equal(await button.evaluate(el=>el.closest('form')===null),true);
 }
 for(const width of [320,390,768,1024,1440])for(const dark of [false,true]){
  await p.setViewportSize({width,height:800});
  const result=await p.evaluate(([b,d])=>{
   document.documentElement.dataset.merchant=b&&d?'dark':'light';document.documentElement.dataset.dark=String(!b&&d);
   const input=document.querySelector('[type=email]'),photo=document.querySelector('main img');
   return [document.documentElement.scrollWidth,input.offsetHeight,photo.naturalWidth,getComputedStyle(input).color,getComputedStyle(input,'::placeholder').color];
  },[business,dark]);
  const eyes=p.locator('form button[aria-label^="Show "] svg');
  assert.equal(await eyes.count(),register?2:1);
  for(const eye of await eyes.all()){
   const centered=await eye.evaluate(svg=>{
    const icon=svg.getBoundingClientRect();
    const field=svg.closest('button').parentElement.querySelector('input').getBoundingClientRect();
    return Math.abs(icon.y+icon.height/2-field.y-field.height/2)<2&&icon.x>=field.right;
   });
   assert.ok(centered,'Eye icon should be centred beside the input');
  }
  assert.ok(result[0]<=width&&result[1]>=48&&result[2]>0,JSON.stringify({width,result}));
 }
 await p.locator('input[type=email]').fill('fixture@example.invalid');
 await p.locator('input[aria-label=Password]').fill('Fixture-only-1234');
 await p.getByLabel('Show password').click();await p.getByLabel('Hide password').click();
 await p.locator('[type=checkbox]').check();
 if(register){
  await p.getByRole('button',{name:'Show confirmation password'}).click();
  assert.equal(await p.getByLabel('Confirm password',{exact:true}).getAttribute('type'),'text');
  assert.equal(await p.locator('input[aria-label=Password]').getAttribute('type'),'password');
  await p.getByRole('button',{name:'Hide confirmation password'}).click();
  await p.locator('[autocomplete=name]').fill('Fixture Name');
  await p.locator('[type=tel]').fill('+2348012345678');
  await p.locator('[placeholder="Re-enter your password"]').fill('Fixture-only-1234');
 }
 await p.locator('[type=submit]').click();await p.getByText('Fixture response').waitFor();
 console.log(url,'passed');
}
assert.equal(calls,4);assert.deepEqual(errors,[]);console.log('PASS');
}finally{await b.close()}
