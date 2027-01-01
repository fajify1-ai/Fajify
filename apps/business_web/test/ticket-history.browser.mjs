// Real unified Business route and API proxy, synthetic read-only inventory fixture.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
const origin=process.env.EVENT_TEST_ORIGIN??'http://127.0.0.1:3198',apiPort=Number(process.env.EVENT_TEST_API_PORT??4198);
assert.ok(['127.0.0.1','localhost'].includes(new URL(origin).hostname));
const now=Date.now(),iso=h=>new Date(now+h*3600000).toISOString();
const biz='11111111-1111-4111-8111-111111111111',branch='22222222-2222-4222-8222-222222222222',subject='fixture-owner';
const identity={subject,accountType:'business',roles:[],memberships:[{resourceType:'business',resourceId:biz,role:'owner',status:'approved'}],accountKyc:{status:'verified'}};
const user={id:subject,name:'Fixture owner',email:'owner@example.test',emailVerified:true,accountType:'business'};
const fixtures=[
 ['55555555-5555-4555-8555-555555555555','Fixture Ticket',true,12,15,1000,620,9,11.8,true,'On sale'],
 ['66666666-6666-4666-8666-666666666666','Fixture Draft',false,24,27,200,0,0,23.8,false,'Draft'],
 ['77777777-7777-4777-8777-777777777777','Fixture Past',true,-24,-21,500,310,4,-24.2,true,'Ended'],
 ['99999999-9999-4999-8999-999999999999','Fixture Sold',true,18,20,100,100,0,17.8,true,'Sold out'],
 ['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Fixture Started',true,-1,2,100,25,0,-1.2,true,'In progress'],
 ['bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Fixture Closed',true,.1,2,100,25,0,-.1,true,'Sales closed'],
 ['cccccccc-cccc-4ccc-8ccc-cccccccccccc','Fixture Missing',true,18,20,100,null,null,null,false,'Published'],
 ['dddddddd-dddd-4ddd-8ddd-dddddddddddd','Fixture Held',true,18,20,100,20,80,17.8,true,'No tickets available'],
 ['eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','Fixture Disabled stock',true,18,20,100,20,0,17.8,true,'No tickets available',0],
];
const catalogue=fixtures.map(([id,name,published])=>({id,name,kind:'event',active:true,published,price_minor:'1000000',currency:'NGN'}));
const requests=[];
const api=createServer((req,res)=>{
 const path=new URL(req.url,'http://127.0.0.1').pathname,clean=path.replace(/^\/api\/v1\//,'');
 requests.push([req.method,clean]);
 const auth=(req.headers.cookie??'').includes('better-auth.session_token=fixture');
 let body,status=200;
 if(path==='/api/auth/get-session')body=auth?{user,session:{id:'fixture-session',userId:subject,expiresAt:iso(1)}}:null;
 else if(!auth){status=401;body={message:'Unauthorized'};}
 else if(clean==='auth/me')body=identity;
 else if(clean==='business/onboarding/'+biz+'/workspace')body={id:biz,display_name:'Connected Events',status:'approved',registration_kind:'tickets'};
 else if(clean.endsWith('/branches'))body=[{id:branch,business_id:biz,name:'Victoria Island',active:true,address:'Lagos'}];
 else if(clean.endsWith('/catalogue'))body=catalogue;
 else if(clean.endsWith('/services'))body={listings:{}};
 else if(clean.endsWith('/overview'))body={branches:1,orders:0,reservations:0,catalogue_items:fixtures.length,fulfilled_order_total_minor:'0',customer_rating:4.7,review_count:3,health_score:72};
 else if(clean.endsWith('/finance'))body={payableMinor:'0',recoveryDebtMinor:'0',payments:[],batches:[]};
 else if(clean.endsWith('/settlement-summary'))body={environment:'simulated',recipient:true,eligibleMinor:'0'};
 else if(clean.startsWith('discovery/events/')){status=404;body={message:'Public inventory is not the merchant inventory'};}
 else if(clean.startsWith('businesses/'+biz+'/branches/'+branch+'/events/')){
  const f=fixtures.find(row=>clean.endsWith('/'+row[0]));
  if(f){const [, , ,start,end,capacity,issued,held,cutoff,saleEligible,,saleRemaining]=f;
   body={starts_at:iso(start),ends_at:iso(end),max_guests:capacity,inventory:issued===null?null:{capacity,issued,held,remaining:capacity-issued-held,startsAt:iso(start),endsAt:iso(end),saleEligible,saleClosesAt:iso(cutoff),...(saleRemaining===undefined?{}:{saleRemaining})}};
  }else{status=404;body={message:'Event configuration unavailable'};}
 }
 else if(clean.endsWith('/availability'))body=[{id:'wrong-generic-slot',catalogue_id:fixtures[0][0],starts_at:iso(12),ends_at:iso(15),active:true,capacity:1000,reserved:999}];
 else if(clean.endsWith('/kyc'))body={data:{status:'verified',documents:[]}};
 else if(clean.endsWith('/unread-count'))body={data:{unread:0}};
 else if(clean.endsWith('/notifications')||clean.endsWith('/support')||clean.endsWith('/media'))body={data:{items:[],nextOffset:null}};
 else if(clean.endsWith('/reservations')||clean.endsWith('/orders')||clean.endsWith('/hours')||clean.endsWith('/staff'))body=[];
 else {status=404;body={message:'Fixture route unavailable'};}
 res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(body));
});
await new Promise(resolve=>api.listen(apiPort,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',args:['--no-sandbox']});
try{
 const tierAware=process.env.EVENT_TEST_TIER_AWARE==='true';
 const page=await browser.newPage({viewport:{width:390,height:900},ignoreHTTPSErrors:true});page.setDefaultTimeout(20000);
 await page.context().addCookies([{name:'better-auth.session_token',value:'fixture',url:origin}]);
 await page.goto(origin+'/business/dashboard');
 const nav=page.getByRole('navigation',{name:'Merchant navigation'});
 await nav.getByRole('button',{name:'Events',exact:true}).click();
 await page.getByRole('button',{name:'Upcoming (7)',exact:true}).waitFor();
 for(const [id,name,published,start,end,capacity,issued,held,cutoff,eligible,status] of fixtures.filter(row=>row[2]&&row[4]>0)){
  if(name==='Fixture Disabled stock'&&!tierAware)continue;
  const card=page.locator('.v2-event-card').filter({has:page.getByRole('button',{name:'Open '+name,exact:true})});
  await card.locator('.v2-event-card-status').getByText(status,{exact:true}).waitFor();
  await page.getByRole('button',{name:'Open '+name,exact:true}).click();
  const detail=page.locator('.v2-event-detail');
  await detail.locator('.v2-featured-badge').getByText(status,{exact:true}).waitFor();
  if(name==='Fixture Ticket'){
   await detail.getByText('620 / 1,000',{exact:true}).waitFor();
   await detail.locator('.v2-event-data-row').filter({hasText:'Held'}).getByText('9',{exact:true}).waitFor();
  }
  await detail.getByRole('button',{name:'Back',exact:true}).click();
 }
 await page.getByRole('button',{name:'Past (1)',exact:true}).click();
 await page.getByRole('button',{name:/Fixture Past.*310 sold/}).waitFor();
 await page.getByRole('button',{name:/Fixture Past.*310 sold/}).click();
 await page.locator('.v2-event-detail').getByText('310 / 500',{exact:true}).waitFor();
 await page.locator('.v2-event-detail').getByRole('button',{name:'Back',exact:true}).click();
 await page.getByRole('button',{name:'Drafts (1)',exact:true}).click();
 await page.getByRole('button',{name:'Open Fixture Draft',exact:true}).click();
 await page.locator('.v2-event-detail').getByText('0 / 200',{exact:true}).waitFor();
 for(const width of [320,390,768,1363]){await page.setViewportSize({width,height:950});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}
 assert.ok(!requests.some(([,path])=>path.startsWith('discovery/events/')),'Merchant does not require a public event to read its stock');
 assert.ok(!requests.some(([method])=>method!=='GET'),'Review is read-only');
 assert.ok(!await page.getByText('999 / 1,000 sold',{exact:true}).count(),'Generic reservation slots cannot become paid sales');
 console.log('PASS: ticket history from merchant-scoped stock, truthful current statuses and issued/held distinction; unpublished draft and ended events reachable, no public stock requests, responsive layout.');
}finally{await browser.close();await new Promise(resolve=>api.close(resolve));}
