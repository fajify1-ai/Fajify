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
let emptyCatalogue=false;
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
 else if(clean.endsWith('/catalogue'))body=emptyCatalogue?[]:catalogue;
 else if(clean.endsWith('/services'))body={listings:{}};
 else if(clean.endsWith('/overview'))body={branches:1,orders:0,reservations:0,catalogue_items:fixtures.length,fulfilled_order_total_minor:'0',customer_rating:4.7,review_count:3,health_score:72};
 else if(clean.endsWith('/finance'))body={payableMinor:'0',recoveryDebtMinor:'0',payments:[],batches:[]};
 else if(clean.endsWith('/settlement-summary'))body={environment:'simulated',recipient:true,eligibleMinor:'0'};
 else if(clean.startsWith('discovery/events/')){status=404;body={message:'Public inventory is not the merchant inventory'};}
 else if(clean.endsWith('/promo-codes'))body={items:[]};
 else if(clean.endsWith('/ticket-classes'))body={items:clean.includes(fixtures[0][0])?[{id:'regular',name:'Regular',priceMinor:'1000000',capacity:800,issued:500,held:9,remaining:291,active:true},{id:'vip',name:'VIP',priceMinor:'3000000',capacity:200,issued:120,held:0,remaining:80,active:true}]:[]};
 else if(clean.endsWith('/admissions')){const match=fixtures.find(row=>clean.includes(row[0]));body={total:match?.[5]??0,checkedIn:0,items:[],nextOffset:null};}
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
 await page.goto(origin+'/dashboard');
 await page.locator('.v2-featured-event').waitFor();
 assert.equal(await page.locator('.v2-featured-ticket-art').count(),0,'Published events replace the branded illustration');
 const nav=page.getByRole('navigation',{name:'Merchant navigation'});
 await page.locator('.v2-event-home .overview-health').click();
 const health=page.locator('.v2-ticket-health');
 await health.getByRole('heading',{name:'Good',exact:true}).waitFor();
 assert.equal(await health.getByRole('img',{name:'72 out of 100',exact:true}).count(),1);
 const factors=health.locator('.health-factor-row');assert.equal(await factors.count(),4);
 await factors.first().getByText('4.7 from 3 reviews',{exact:true}).waitFor();
 await factors.first().getByText('Strong',{exact:true}).waitFor();
 for(const label of ['Events that ran as planned','Refund complaints','Replies to reviews']){
  const row=factors.filter({hasText:label});assert.equal(await row.getByText('Unavailable',{exact:true}).count(),1);
 }
 await health.getByRole('heading',{name:'How to raise it',exact:true}).waitFor();
 assert.equal(await health.locator('.v2-ticket-health-tips p').count(),3);
 await health.getByRole('heading',{name:'What a good score gets you',exact:true}).waitFor();
 assert.equal(await health.locator('.v2-ticket-health-benefits .health-benefit').count(),2);
 assert.equal(await health.getByText('Paid before your events',{exact:true}).count(),0,'Unsupported payout rewards must not be promised');
 for(const width of [320,390,768,1440]){
  await page.setViewportSize({width,height:950});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  const box=await health.boundingBox();assert.ok(box&&box.width>0&&box.x>=0&&box.x+box.width<=width+1);
  if(width===768)assert.ok(box.width>=width-40,'Health must occupy tablet width like the reference');
 }
 assert.equal(await nav.getByRole('button',{name:'Home',exact:true}).getAttribute('aria-current'),'page');
 await factors.first().click();
 await page.getByRole('heading',{name:/Reviews/}).waitFor();
 await page.getByRole('button',{name:'Back',exact:true}).click();
 await health.getByRole('heading',{name:'Good',exact:true}).waitFor();
 await page.getByRole('button',{name:'Back',exact:true}).click();
 await page.locator('.v2-featured-event').waitFor();
 await nav.getByRole('button',{name:'Events',exact:true}).click();
 await page.getByRole('button',{name:'Upcoming (7)',exact:true}).waitFor();
 for(const [id,name,published,start,end,capacity,issued,held,cutoff,eligible,status] of fixtures.filter(row=>row[2]&&row[4]>0)){
  if(name==='Fixture Disabled stock'&&!tierAware)continue;
  const card=page.locator('.v2-event-card').filter({has:page.getByRole('button',{name:'Open '+name,exact:true})});
  await card.locator('.v2-event-card-status').getByText(status,{exact:true}).waitFor();
  if(name==='Fixture Ticket'){const listProgress=card.getByRole('progressbar',{name:'Tickets sold',exact:true});await listProgress.waitFor();assert.equal(await listProgress.getAttribute('aria-valuenow'),'62','Listed event progress excludes 9 temporary holds');}
  await page.getByRole('button',{name:'Open '+name,exact:true}).click();
  const detail=page.locator('.v2-event-detail');
  await detail.locator('.v2-featured-badge').waitFor();
  if(status==='In progress')await detail.locator('.v2-featured-badge').getByText('Live',{exact:true}).waitFor();
  if(['Sold out','Sales closed','Paused','No tickets available'].includes(status))await detail.locator('.v2-ticket-event-status').getByText(status,{exact:true}).waitFor();
  if(name==='Fixture Ticket'){
   await detail.getByText('620 / 1,000',{exact:true}).waitFor();
   const sold=detail.locator('.v2-ticket-sold-card');
   assert.equal(await sold.getByRole('progressbar',{name:'Tickets sold'}).getAttribute('aria-valuenow'),'62');
   await sold.getByText('Regular, ₦10,000',{exact:true}).waitFor();
   await sold.getByText('500 / 800',{exact:true}).waitFor();
   await sold.getByText('VIP, ₦30,000',{exact:true}).waitFor();
   await sold.getByText('120 / 200',{exact:true}).waitFor();
   await sold.getByText('0 so far',{exact:true}).waitFor();
   assert.equal(await sold.getByText('Held',{exact:true}).count(),0);
   assert.deepEqual(await detail.locator('.v2-ticket-event-actions button').allTextContents(),['Share','Scan','Door staff']);
   assert.ok(await detail.getByRole('button',{name:'Send update',exact:true}).isDisabled());
   for(const width of [320,390,768,1440]){
    await page.setViewportSize({width,height:950});
    const layout=await detail.evaluate(el=>{
     const card=el.querySelector('.v2-ticket-sold-card').getBoundingClientRect(),hero=el.querySelector('.v2-event-hero').getBoundingClientRect(),tiles=el.querySelector('.v2-ticket-event-actions').getBoundingClientRect();
     return {overflow:document.documentElement.scrollWidth>innerWidth+1,hero:hero.width,card:card.width,tiles:tiles.width};
    });
    assert.ok(!layout.overflow&&Math.abs(layout.card-layout.tiles)<=1&&layout.hero>=layout.card,JSON.stringify(layout));
   }
   await page.setViewportSize({width:390,height:900});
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
 assert.ok(!await page.getByText('999 / 1,000 sold',{exact:true}).count(),'Generic reservation slots cannot become paid sales');
 await page.close();
 emptyCatalogue=true;
 for(const theme of ['dark','light']){
  const emptyPage=await browser.newPage({viewport:{width:390,height:900},ignoreHTTPSErrors:true,reducedMotion:'reduce'});
  await emptyPage.addInitScript(({subject,theme})=>localStorage.setItem('fajify:business:'+subject+':theme',theme),{subject,theme});
  await emptyPage.context().addCookies([{name:'better-auth.session_token',value:'fixture',url:origin}]);
  await emptyPage.goto(origin+'/dashboard');
  await emptyPage.locator('.v2-event-home .overview-health').click();
  const healthPage=emptyPage.locator('.v2-ticket-health');
  await healthPage.getByRole('heading',{name:'Good',exact:true}).waitFor();
  assert.equal(await emptyPage.locator('.merchant-shell').getAttribute('data-theme'),theme);
  for(const width of [320,390,720,768,820,1440]){
   await emptyPage.setViewportSize({width,height:950});
   assert.equal(await emptyPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.equal(await healthPage.locator('.health-factor-row').count(),4);
  }
  await emptyPage.getByRole('button',{name:'Back',exact:true}).click();
  const home=emptyPage.locator('.v2-event-home');
  await home.locator('.v2-event-empty').waitFor();
  assert.equal(await home.getByText('No events in this view.',{exact:true}).count(),1,'Only one empty dashboard message');
  await home.getByRole('img',{name:'Fajify Tickets',exact:true}).waitFor();
  assert.equal(await home.locator('.v2-featured-event').count(),0,'No fabricated featured event');
  assert.equal(await home.getByRole('button',{name:'Scan Tickets',exact:true}).isDisabled(),true,'No scan without a published event');
  assert.equal(await home.getByRole('progressbar',{name:'Tickets sold',exact:true}).getAttribute('aria-valuenow'),'0');
  assert.equal(await home.getByRole('progressbar',{name:'Tickets sold',exact:true}).getAttribute('aria-valuetext'),'0 / 0 sold');
  assert.equal((await emptyPage.request.get(origin+'/reference/v2/logo-white.svg')).status(),200,'Official logo served');
  for(const width of [320,390,720,768,820,1440]){
   await emptyPage.setViewportSize({width,height:950});
   const art=home.getByRole('img',{name:'Fajify Tickets',exact:true});
   // Read both rectangles in the same layout frame, after responsive styles settle.
   await art.waitFor({state:'visible'});
   const artGeometry=await art.evaluate(async el=>{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const art=el.getBoundingClientRect(),svg=el.querySelector('svg').getBoundingClientRect();
    return {art:art.toJSON(),svg:svg.toJSON(),viewport:innerWidth};
   });
   const {art:a,svg:s,viewport}=artGeometry;
   assert.ok(viewport===width&&a.width>0&&a.height>0&&s.width>0&&s.height>0&&s.left>=a.left-1&&s.top>=a.top-1&&s.right<=a.right+1&&s.bottom<=a.bottom+1&&a.left>=-1&&a.right<=width+1,`Responsive ticket art ${theme}/${width}: ${JSON.stringify(artGeometry)}`);
   assert.equal(await art.locator('image').getAttribute('href'),'/reference/v2/logo-white.svg');
   const empty=home.locator('.v2-event-home-list .v2-event-home-rows .v2-event-empty');
   const geometry=await empty.evaluate(el=>({margin:getComputedStyle(el).marginTop,radius:getComputedStyle(el).borderRadius,background:getComputedStyle(el).backgroundColor}));
   assert.equal(geometry.margin,'0px');assert.equal(geometry.radius,'0px');assert.equal(geometry.background,'rgba(0, 0, 0, 0)');
   await emptyPage.getByRole('navigation',{name:'Merchant navigation'}).getByRole('button',{name:'Events',exact:true}).click();
   const group=emptyPage.getByRole('group',{name:'Event list filter'});
   await group.waitFor();
   for(const label of ['Upcoming (0)','Drafts (0)','Past (0)']){
    await group.getByRole('button',{name:label,exact:true}).click();
    assert.equal(await group.getByRole('button',{name:label,exact:true}).getAttribute('aria-pressed'),'true');
    const list=emptyPage.locator('.v2-event-reference-list');
    const emptyCard=list.locator('.v2-event-home-rows');
    await emptyCard.locator('.v2-event-empty').waitFor();
    assert.equal(await emptyCard.count(),1,'No empty list wrapper or nested card');
    const [g,el]=await Promise.all([group.boundingBox(),emptyCard.boundingBox()]);
    assert.ok(g&&el&&Math.abs(g.x-el.x)<=1&&Math.abs(g.width-el.width)<=1,'Full-width filter at '+theme+'/'+width+': '+JSON.stringify({g,el}));
    assert.ok(await emptyPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   }
   await emptyPage.getByRole('navigation',{name:'Merchant navigation'}).getByRole('button',{name:'Home',exact:true}).click();
   await home.locator('.v2-event-empty').waitFor();
  }
  await emptyPage.close();
 }
 assert.ok(!requests.some(([,path])=>path.startsWith('discovery/events/')),'Merchant does not require a public event to read its stock');
 assert.ok(!requests.some(([method])=>method!=='GET'),'Review is read-only');
 console.log('PASS: ticket history from merchant-scoped stock, truthful current statuses and issued/held distinction; unpublished draft and ended events reachable, no public stock requests, responsive layout.');
}finally{await browser.close();await new Promise(resolve=>api.close(resolve));}
