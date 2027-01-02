// Run against an isolated Next server with FAJI_CUSTOMER_RIDE_QA=1 and mocked identity/HTTP.
// No external API/provider requests; do not use an actual production account.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
const base=process.env.QA_BASE_URL;
if(!base||!['localhost','127.0.0.1'].includes(new URL(base).hostname))throw Error('Local QA server required');
const api=createServer((req,res)=>{
 res.setHeader('content-type','application/json');
 if(req.url==='/api/v1/auth/me'&&(req.headers.cookie??'').includes('better-auth.session_token=fajify-local-fixture'))return res.end(JSON.stringify({subject:'fixture-customer',roles:['customer'],accountType:'customer',memberships:[]}));
 res.statusCode=404;res.end(JSON.stringify({message:'Not mocked'}));
});
await new Promise((resolve,reject)=>{api.once('error',reject);api.listen(Number(process.env.FAJI_RIDE_FIXTURE_API_PORT??4191),'127.0.0.1',resolve)});
const quoteId='87a1b289-ea0d-4f15-8fbe-55f1313d93e7',rideId='473f7d5b-6694-46b9-a23f-d4442c27b183';
let created=false,cancelled=false,requests=0;
let browser;
try{
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:390,height:844}});
 await context.addCookies([{name:'better-auth.session_token',value:'fajify-local-fixture',url:new URL(base).origin}]);
 const page=await context.newPage();
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!==new URL(base).origin)return route.abort();
  if(!url.pathname.startsWith('/api/platform/'))return route.continue();
  const path=url.pathname.slice('/api/platform/'.length);
  if(path==='customer/rides/quotes')return route.fulfill({json:{id:quoteId,amountMinor:'750000',currency:'NGN',expiresAt:new Date(Date.now()+60000).toISOString(),pricingVersion:'fixture',distanceBasis:'straight_line_estimate'}});
  if(path==='customer/rides'&&route.request().method()==='POST'){requests++;const input=route.request().postDataJSON();assert.equal(input.quoteId,quoteId);assert.equal(input.idempotencyKey,'ride-'+quoteId);assert.deepEqual(input.pickup,{latitude:6.52,longitude:3.38});assert.deepEqual(input.destination,{latitude:6.55,longitude:3.45});created=true;if(requests===1)return route.abort();return route.fulfill({json:{id:rideId,replayed:true}})}
  if(path==='customer/rides')return route.fulfill({json:{items:created?[{id:rideId,status:cancelled?'cancelled':'requested',category:'standard',amount_minor:'750000',currency:'NGN',created_at:new Date().toISOString(),assigned_driver_id:null}]:[],nextOffset:null}});
  if(path==='customer/rides/'+rideId+'/cancellation'){cancelled=true;return route.fulfill({json:{rideId,status:'cancelled'}})}
  throw Error('Unexpected API: '+path);
 });
 await page.goto(base+'/ride');
 await page.getByRole('textbox',{name:'Latitude'}).nth(0).fill('6.52');await page.getByRole('textbox',{name:'Longitude'}).nth(0).fill('3.38');
 await page.getByRole('textbox',{name:'Latitude'}).nth(1).fill('6.55');await page.getByRole('textbox',{name:'Longitude'}).nth(1).fill('3.45');
 await page.getByRole('button',{name:'Get fare'}).click();await page.getByRole('button',{name:'Request ride'}).click();await page.getByRole('button',{name:'Retry the same request'}).click();
 await page.getByText('Ride requested. Check your ride history for the latest status.').waitFor();
 await page.getByRole('button',{name:'View ride'}).click();page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Cancel ride'}).click();
 await page.getByText('Cancelled',{exact:true}).first().waitFor();assert.equal(requests,2);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
}finally{await browser?.close();await new Promise(resolve=>api.close(resolve))}
