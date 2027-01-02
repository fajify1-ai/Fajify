import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'node:http';

const origin=process.env.FAJI_HISTORY_TEST_ORIGIN??'http://127.0.0.1:49169';
assert.ok(['127.0.0.1','localhost'].includes(new URL(origin).hostname),'Use an isolated local web server.');
const fixturePort=Number(process.env.FAJI_HISTORY_FIXTURE_API_PORT??4193);
const api=createServer((req,res)=>{
 res.setHeader('content-type','application/json');
 if(req.url==='/api/v1/auth/me'&&(req.headers.cookie??'').includes('better-auth.session_token=fajify-local-fixture')){
  res.end(JSON.stringify({subject:'fixture-customer',roles:[],accountType:'customer',memberships:[]}));return;
 }
 res.statusCode=404;res.end(JSON.stringify({message:'Not mocked'}));
});
await new Promise((resolve,reject)=>{api.once('error',reject);api.listen(fixturePort,'127.0.0.1',resolve);});
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
const ids={reservation:'a13e4c80-1244-4160-a878-f868d4fb01d2',paidReservation:'b13e4c80-1244-4160-a878-f868d4fb01d2',hold:'c13e4c80-1244-4160-a878-f868d4fb01d2',ticket:'d13e4c80-1244-4160-a878-f868d4fb01d2',event:'e13e4c80-1244-4160-a878-f868d4fb01d2',payment:'f13e4c80-1244-4160-a878-f868d4fb01d2'};
const createdAt=new Date().toISOString(),startsAt=new Date(Date.now()+86400000).toISOString(),endsAt=new Date(Date.now()+90000000).toISOString();
const token=ids.ticket+'.'+'a'.repeat(48)+'.fixture-key.'+'b'.repeat(64);
let ticketStatus='issued',ticketExists=true,ticketRequests=0;
try{
 const context=await browser.newContext({viewport:{width:390,height:845}});
 await context.addCookies([{name:'better-auth.session_token',value:'fajify-local-fixture',url:origin}]);
 const page=await context.newPage();page.setDefaultTimeout(30000);
 await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.fallback():route.abort());
 await page.route('**/api/platform/**',route=>{
  const request=route.request(),path=new URL(request.url()).pathname.slice('/api/platform/'.length);
  assert.equal(request.method(),'GET','History credential review must be read-only');
  const json=value=>route.fulfill({json:value}),list=(items=[])=>json({items,nextOffset:null});
  if(path==='customer/profile')return json({displayName:'Fixture Guest'});
  if(path==='customer/reservations')return list([
   {id:ids.reservation,branchId:'Fixture free branch',guests:2,status:'confirmed',createdAt},
   {id:ids.paidReservation,branchId:'Fixture paid branch',guests:3,status:'confirmed',createdAt},
  ]);
  if(path==='customer/paid-holds')return list([{
   id:ids.hold,reservationId:ids.paidReservation,reservationStatus:'confirmed',kind:'reservation',status:'confirmed',paymentIntentId:ids.payment,quantity:3,branchName:'Fixture paid venue',offeringName:'Paid reservation fixture',branchId:'fixture-branch',amountMinor:'100000',currency:'NGN',createdAt,startsAt,endsAt
  }]);
  if(path==='customer/payments/'+ids.payment)return json({paymentIntentId:ids.payment,status:'succeeded',verifiedAt:createdAt,amountMinor:'100000',currency:'NGN',createdAt,events:[]});
  if(path==='customer/tickets'){ticketRequests++;return list(ticketExists?[{id:ids.ticket,holdId:ids.hold,eventId:ids.event,status:ticketStatus,startsAt,endsAt,redeemedAt:null,ticketClassName:'Fixture VIP',qrToken:token}]:[]);}
  return list();
 });
 const qr=page.locator('svg:has(title:text-is("Server-issued ticket QR code"))');
 const close=()=>page.getByRole('button',{name:'Close',exact:true}).click();
 const openCard=async(name)=>{await page.locator('.customer-history-card').filter({hasText:name}).getByRole('button',{name:'View details →',exact:true}).click();};
 await page.goto(origin+'/customer#myTickets');
 await page.getByRole('heading',{name:'Bookings & orders',exact:true}).waitFor();
 for(const [name,ref] of [['Fixture free branch',ids.reservation],['Paid reservation fixture',ids.paidReservation]]){
  await openCard(name);
  await page.getByText('No server-issued QR is available for this record.',{exact:true}).waitFor();
  assert.match(await page.innerText('body'),new RegExp(ref));
  assert.equal(await qr.count(),0);assert.equal(await page.locator('svg[height="192"][width="192"]').count(),0);
  await close();
 }
 await openCard('Fixture VIP');
 await qr.waitFor();assert.equal(await qr.count(),1);
 assert.match(await page.innerText('body'),new RegExp(ids.ticket));
 for(const width of [320,390,768,1363]){
  await page.setViewportSize({width,height:845});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow: '+width);
 }
 await page.setViewportSize({width:390,height:845});
 ticketStatus='revoked';
 let previous=ticketRequests;await page.getByRole('button',{name:'Refresh booking',exact:true}).click();
 await page.waitForFunction(()=>document.body.innerText.includes('No server-issued QR is available for this record.'));
 assert.ok(ticketRequests>previous);assert.equal(await qr.count(),0);
 ticketExists=false;
 previous=ticketRequests;await page.getByRole('button',{name:'Refresh booking',exact:true}).click();
 await page.getByText('This booking or ticket is no longer available.',{exact:true}).waitFor();
 assert.ok(ticketRequests>previous);assert.equal(await qr.count(),0);assert.doesNotMatch(await page.innerText('body'),new RegExp(ids.ticket));
 console.log('PASS: confirmed free/paid references without QR, issued server token, revoked/missing ticket refresh and 4 responsive widths.');
}finally{await browser.close();await new Promise(resolve=>api.close(resolve));}
