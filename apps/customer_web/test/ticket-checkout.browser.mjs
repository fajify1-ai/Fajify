import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
const origin=process.env.FAJI_WEB_TEST_ORIGIN??'http://127.0.0.1:49167';
assert.ok(['127.0.0.1','localhost'].includes(new URL(origin).hostname),'Use an isolated local web server.');
const api=createServer((req,res)=>{
 res.setHeader('content-type','application/json');
 if(req.url==='/api/v1/auth/me'&&(req.headers.cookie??'').includes('better-auth.session_token=fajify-local-fixture')){res.end(JSON.stringify({subject:'fixture-customer',roles:[],accountType:'customer',memberships:[]}));return;}
 res.statusCode=404;res.end(JSON.stringify({message:'Not mocked'}));
});
const fixturePort=Number(process.env.FAJI_TICKET_FIXTURE_API_PORT??4191);
await new Promise((resolve,reject)=>{api.once('error',reject);api.listen(fixturePort,'127.0.0.1',resolve);});
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
const eventId='a13e4c80-1244-4160-a878-f868d4fb01d2',classId='c13e4c80-1244-4160-a878-f868d4fb01d2',paymentId='b13e4c80-1244-4160-a878-f868d4fb01d2',holdId='d13e4c80-1244-4160-a878-f868d4fb01d2';
const startsAt=new Date(Date.now()+86400000).toISOString(),endsAt=new Date(Date.now()+90000000).toISOString();
const event={id:eventId,category:'event',name:'Synthetic rooftop event',branchName:'Synthetic venue',businessName:'Synthetic ticketing',branchId:'fixture-branch',priceMinor:'250000',currency:'NGN',media:[],event:{startsAt,endsAt,maxGuests:20},customerReservationEnabled:false};
const ticketClass={id:classId,name:'VIP',priceMinor:'500000',capacity:5,issued:0,held:0,remaining:5,active:true};
const regular={id:'e13e4c80-1244-4160-a878-f868d4fb01d2',name:'Regular',priceMinor:'250000',capacity:15,issued:0,held:0,remaining:15,active:true};
let hold,paid=false,verified=false,legacy=false;let holdCalls=0;
try{
 const context=await browser.newContext({viewport:{width:390,height:845},ignoreHTTPSErrors:true});
 await context.addCookies([{name:'better-auth.session_token',value:'fajify-local-fixture',url:origin}]);
 const page=await context.newPage();page.setDefaultTimeout(60000);
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/platform/**',route=>{
  const request=route.request(),path=new URL(request.url()).pathname.slice('/api/platform/'.length),method=request.method();
  const json=value=>route.fulfill({json:value}),list=(items=[])=>json({items,nextOffset:null});
  if(path==='discovery/offerings/'+eventId)return json(event);
  if(path==='discovery/offerings/'+eventId+'/availability')return list();
  if(path==='discovery/events/'+eventId+'/availability')return json({data:{capacity:20,issued:0,held:0,remaining:20,startsAt,endsAt}});
  if(path==='discovery/events/'+eventId+'/ticket-classes')return json({items:legacy?[]:[regular,ticketClass],legacy});
  if(path==='customer/profile')return json({displayName:'Fixture Guest'});
  if(path==='customer/paid-holds/ticket-quote'&&method==='POST'){
   const body=request.postDataJSON();assert.equal(body.sourceId,eventId);assert.ok(body.quantity>=1);
   if(!legacy)assert.ok([classId,regular.id].includes(body.ticketClassId));else assert.equal('ticketClassId' in body,false);
   if(body.promoCode&&body.promoCode!=='VIP10')return route.fulfill({status:409,json:{message:body.promoCode==='EXPIRED'?'Promo code expired.':body.promoCode==='USEDUP'?'Promo usage limit reached.':'Promo code not valid for this event.'}});
   const amount=(legacy||body.ticketClassId===regular.id?250000:500000)*body.quantity,discount=body.promoCode?amount/10:0;
   return json({amountMinor:String(amount-discount),subtotalMinor:String(amount),discountMinor:String(discount),currency:'NGN',...(legacy?{}:{ticketClassName:body.ticketClassId===classId?'VIP':'Regular'}),...(body.promoCode?{promoCode:body.promoCode}:{})});
  }
  if(path==='customer/paid-holds'&&method==='POST'){
   holdCalls++;const body=request.postDataJSON();
   assert.equal(body.kind,'ticket');assert.equal(body.sourceId,eventId);assert.equal(body.quantity,2);assert.equal(body.ticketClassId,classId);assert.equal(body.promoCode,'VIP10');assert.equal(body.expectedAmountMinor,'900000');
   hold={id:holdId,paymentIntentId:paymentId,amountMinor:'900000',subtotalMinor:'1000000',discountMinor:'100000',currency:'NGN',ticketClassId:classId,ticketClassName:'VIP',promoCode:'VIP10',quantity:2,expiresAt:new Date(Date.now()+300000).toISOString(),status:'held'};
   return json(hold);
  }
  if(path==='customer/payments/'+paymentId+'/checkout'){paid=true;return json({paymentIntentId:paymentId,status:'succeeded'});}
  if(path==='customer/payments/'+paymentId)return json({paymentIntentId:paymentId,status:paid?'succeeded':'pending',verifiedAt:paid&&verified?new Date().toISOString():null,amountMinor:'900000',currency:'NGN',createdAt:new Date().toISOString(),events:[]});
  if(path==='customer/payments/'+paymentId+'/receipt')return json({data:{id:paymentId,verified_at:new Date().toISOString(),amount_minor:'900000',currency:'NGN',filename:'fixture.txt',content:'FAJIFY PAYMENT RECEIPT',payment_mode:'simulated',ticketClassName:'VIP',promoCode:'VIP10',subtotalMinor:'1000000',discountMinor:'100000'}});
  return list();
 });
 const btn=(name,exact=true)=>page.getByRole('button',{name,exact});
 await page.goto(origin+'/customer#eventDetail/'+eventId);
 await page.getByText('VIP',{exact:true}).waitFor();await btn('Get tickets').click();
 const type=page.getByRole('combobox',{name:'Ticket class',exact:true});
 try{await type.waitFor({timeout:20000});}catch(error){console.error('checkout diagnostics',{url:page.url(),body:(await page.locator('body').innerText()).slice(0,2200),errors});throw error;}
 assert.equal(await btn(/Hold a place/,false).isDisabled(),true);
 await type.selectOption(classId);
 await btn('Increase tickets').click();
 const field=page.getByLabel('Promo code',{exact:true});
 for(const [code,message] of [['WRONG','Promo code not valid for this event.'],['EXPIRED','Promo code expired.'],['USEDUP','Promo usage limit reached.']]){
  await field.fill(code);await btn('Apply').click();await page.getByText(message,{exact:true}).waitFor();
  assert.equal(await btn(/Hold a place/,false).isDisabled(),true);
 }
 assert.equal(holdCalls,0);
 await field.fill('vip10');await btn('Apply').click();
 await page.getByText('Promo code applied: VIP10',{exact:true}).waitFor();
 await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(el=>!el.disabled&&el.textContent.includes('Hold a place')&&el.textContent.includes('₦9,000')));
 for(const width of [320,390,768,1363]){
  await page.setViewportSize({width,height:845});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow at '+width);
 }
 await btn(/Hold a place/,false).click();await btn(/Pay now/,false).click();
 await btn(/Payment pending/,false).waitFor();
 assert.equal(await page.getByRole('link',{name:'View payment receipt',exact:true}).count(),0);
 assert.equal(await btn(/Payment pending/,false).isDisabled(),true);
 verified=true;await btn('Refresh payment status').click();
 await page.getByRole('link',{name:'View payment receipt',exact:true}).click();
 await page.getByRole('heading',{name:'Payment receipt',exact:true}).waitFor();
 await page.getByText('VIP10',{exact:true}).waitFor();await page.getByText('VIP',{exact:true}).waitFor();
 assert.ok(paid);assert.equal(holdCalls,1);
 legacy=true;await page.goto(origin+'/customer#checkout/'+eventId);
 await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(el=>!el.disabled&&el.textContent.includes('Hold a place')&&el.textContent.includes('₦2,500')));
 assert.equal(await page.getByLabel('Ticket class',{exact:true}).count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS: Customer class selection, invalid/expired/exhausted promos, exact discounted hold, simulated payment, class/discount receipt, legacy checkout, 4 responsive widths.');
}finally{await browser.close();await new Promise(resolve=>api.close(resolve));}
