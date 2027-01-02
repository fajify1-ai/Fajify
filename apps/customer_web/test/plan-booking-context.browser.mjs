import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'node:http';

// All identity and platform calls below are disposable in-memory fixtures.
const origin=new URL(process.env.FAJI_WEB_TEST_ORIGIN??'http://127.0.0.1:49167');
assert.ok(['localhost','127.0.0.1'].includes(origin.hostname));
const api=createServer((req,res)=>{
  res.setHeader('content-type','application/json');
  if(req.url==='/api/v1/auth/me'&&(req.headers.cookie??'').includes('better-auth.session_token=fajify-local-fixture')){
    res.end(JSON.stringify({subject:'fixture-customer',roles:['customer'],accountType:'customer',memberships:[]}));return;
  }
  res.statusCode=404;res.end(JSON.stringify({message:'Not mocked'}));
});
await new Promise((resolve,reject)=>{api.once('error',reject);api.listen(Number(process.env.FAJI_PLAN_FIXTURE_API_PORT??4191),'127.0.0.1',resolve);});
const id=n=>String(n).repeat(8)+'-1111-4111-8111-'+String(n).repeat(12);
const date=new Date(Date.now()+86400000).toISOString(),earlier=new Date(Date.parse(date)-3600000).toISOString();
const plan={id:id(1),revision:2,occasion:'Date',guests:3,currency:'NGN',budgetMinor:'10000000',status:'draft',startsAfter:earlier,startsBefore:new Date(Date.parse(date)+7200000).toISOString(),categories:['service'],attributes:[],createdAt:new Date().toISOString()};
const item={id:id(2),availabilityId:id(3),businessId:id(4),branchId:id(5),category:'service',name:'Fixture experience',startsAt:date,totalMinor:'900000',currency:'NGN',score:5,reasons:[],bookingStatus:'revalidation_required',bookingMethod:'paid_hold'};
const other={...item,availabilityId:id(6),startsAt:earlier};
const detail={id:item.id,businessId:item.businessId,branchId:item.branchId,businessName:'Fixture merchant',branchName:'Fixture branch',address:null,name:item.name,category:'service',description:null,priceMinor:'300000',currency:'NGN',media:[],package:null,event:null,customerReservationEnabled:false,customerOrderEnabled:false};
const slot=(record)=>({id:record.availabilityId,catalogueId:record.id,startsAt:record.startsAt,endsAt:new Date(Date.parse(record.startsAt)+3600000).toISOString(),remaining:5,priceMinor:'300000',minParty:1,maxParty:10});
const token=[plan.id,plan.revision,item.availabilityId,item.id,item.businessId,item.branchId,plan.guests,item.totalMinor,item.currency,Date.parse(date),item.bookingMethod].join('~');
let browser,stale=false,holdCalls=0;
try{
  browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
  const context=await browser.newContext({viewport:{width:390,height:844}});
  await context.addCookies([{name:'better-auth.session_token',value:'fajify-local-fixture',url:origin.origin}]);
  const page=await context.newPage();
  await page.route('**/api/platform/**',route=>{
    const request=route.request(),path=new URL(request.url()).pathname.replace('/api/platform/','');
    const json=value=>route.fulfill({json:value});
    if(path==='plans/'+plan.id)return json({...plan,revision:stale?3:2});
    if(path==='plans/'+plan.id+'/recommendations')return json({items:[other,item],evaluatedAt:new Date().toISOString(),alternatives:[]});
    if(path==='discovery/offerings/'+item.id)return json(detail);
    if(path==='discovery/offerings/'+item.id+'/availability')return json({items:[slot(other),slot(item)],nextOffset:null});
    if(path==='customer/profile')return json({displayName:'Fixture guest'});
    if(path==='plans/'+plan.id+'/booking-holds'&&request.method()==='POST'){
      holdCalls++;assert.deepEqual(request.postDataJSON(),{revision:2,availabilityId:item.availabilityId,expectedTotalMinor:item.totalMinor,guestName:'Fixture guest',requestKey:'plan-'+plan.id+'-2-'+item.availabilityId});
      return json({id:id(7),paymentIntentId:id(8),catalogueId:item.id,availabilityId:item.availabilityId,amountMinor:item.totalMinor,currency:'NGN',quantity:3,status:'held',expiresAt:new Date(Date.now()+300000).toISOString()});
    }
    if(path==='customer/payments/'+id(8))return json({paymentIntentId:id(8),status:'pending',verifiedAt:null,amountMinor:item.totalMinor,currency:'NGN',createdAt:new Date().toISOString(),events:[]});
    assert.equal(request.method(),'GET','No generic reservation, ticket, or payment writes expected');
    return json({items:[],nextOffset:null});
  });
  await page.goto(new URL('/customer#planBooking/'+token,origin).href);
  const hold=page.getByRole('button',{name:/Hold a place/});
  await hold.waitFor();assert.equal(await hold.isEnabled(),true);
  await page.getByText(/My plans · 3 guests/).waitFor();
  for(const width of [320,390,768,1440]){
    await page.setViewportSize({width,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  await hold.click();
  await page.getByRole('button',{name:/Pay now/}).waitFor();
  assert.equal(holdCalls,1);
  // No payment is submitted. A revised plan cannot use a bookmarked old selection.
  stale=true;await page.reload();
  await page.getByRole('alert').filter({hasText:'Your saved plan has changed or expired'}).waitFor();
  assert.equal(await page.getByRole('button',{name:/Hold a place/}).count(),0);
  assert.equal(holdCalls,1);
  console.log('PASS exact second slot and group preserved, no generic hold/payment, stale revision blocked.');
}finally{
  await browser?.close();
  await new Promise(resolve=>api.close(resolve));
}
