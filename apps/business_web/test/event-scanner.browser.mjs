// Local production unified build, actual same-origin API proxy; all records are disposable.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
const origin=process.env.EVENT_SCANNER_WEB_ORIGIN??'http://127.0.0.1:3197',apiPort=Number(process.env.EVENT_SCANNER_API_PORT??4197),now=Date.now(),iso=h=>new Date(now+h*3600000).toISOString();
assert.ok(['127.0.0.1','localhost'].includes(new URL(origin).hostname),'Disposable loopback origin required');
const sessionCookie=new URL(origin).protocol==='https:'?'__Secure-better-auth.session_token':'better-auth.session_token';
const biz='11111111-1111-4111-8111-111111111111',rest='22222222-2222-4222-8222-222222222222',b='33333333-3333-4333-8333-333333333333',rb='44444444-4444-4444-8444-444444444444';
const event='55555555-5555-4555-8555-555555555555',draft='66666666-6666-4666-8666-666666666666',past='77777777-7777-4777-8777-777777777777';
const table='88888888-8888-4888-8888-888888888888';
const identity={subject:'fixture-owner',accountType:'business',roles:[],memberships:[biz,rest].map(resourceId=>({resourceType:'business',resourceId,role:'owner',status:'approved'}))};
const catalogue=[{id:event,name:'Fixture Ticket',kind:'event',active:true,published:true,price_minor:'1000000',currency:'NGN'},{id:draft,name:'Fixture Draft',kind:'event',active:true,published:false,price_minor:'1000000',currency:'NGN'},{id:past,name:'Fixture Past',kind:'event',active:true,published:true,price_minor:'1000000',currency:'NGN'}];
const restaurant=[{id:table,name:'Table reservation',kind:'service',active:true,published:true,price_minor:'500000',currency:'NGN',reservation_capacity:40,reservation_minutes:90,max_party:4,min_party:1,reservation_open:720,reservation_close:1320,advance_days:30},{id:'meal',name:'Fixture Meal',kind:'product',active:true,published:true,price_minor:'650000',currency:'NGN',menu_category:'Mains'}];
const requests=[],scans=[];
let timingMode='live';
const longAddress='123 Unusually Long Registered Event Venue Address, Victoria Island, Lagos';
const eventDates=()=>timingMode==='future'?{startsAt:iso(72),endsAt:iso(75)}:{startsAt:iso(-1),endsAt:iso(3)};
const tier=(id,name,capacity,issued,held=0)=>({id,name,priceMinor:'1000000',capacity,issued,held,remaining:capacity-issued-held,active:true});
const classes=[tier('regular','Regular',800,500,9),tier('vip','VIP',140,120),tier('balcony','Premium Balcony and Reserved Lounge Seating',60,0)];
const wrongTicket='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',rightTicket='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const api=createServer(async(req,res)=>{
 const pathname=new URL(req.url,'http://127.0.0.1').pathname.replace(/^\/api\/v1\//,'');const business=pathname.includes(rest)?rest:biz;const branch=business===rest?rb:b;let body,status=200;requests.push([req.method,pathname]);
 if(pathname==='auth/me')body=identity;
 else if(pathname.startsWith('business/onboarding/')&&pathname.endsWith('/workspace'))body={id:business,display_name:business===rest?'Connected Bistro':'Connected Events',status:'approved',...(business===biz&&['deferred','verified'].includes(timingMode)?{registered_branch_id:b,location_deferred:true,location_verified:timingMode==='verified'}:{})};
 else if(pathname.endsWith('/tickets/check-in')){
  let raw='';for await(const chunk of req)raw+=chunk;
  const input=JSON.parse(raw);scans.push({pathname,input});
  assert.equal(req.method,'POST');
  if(input.eventId!==event||input.id===wrongTicket){status=404;body={message:'Ticket not found'};}
  else {body={id:input.id,status:'redeemed'};}
 }
 else if(pathname.endsWith('/branches'))body=[{id:branch,business_id:business,name:business===rest?'Lekki':'Victoria Island',active:true,address:business===biz&&timingMode==='future'?'Location to be confirmed':business===biz&&timingMode==='verified'?longAddress:'Lagos'}];
 else if(pathname.endsWith('/catalogue'))body=business===rest?restaurant:timingMode==='unpublished'?catalogue.map(row=>row.id===event?{...row,published:false}:row):catalogue;
 else if(pathname.endsWith('/services'))body={listings:business===rest?restaurant:catalogue};
 else if(pathname.endsWith('/overview'))body={branches:1,orders:0,reservations:0,catalogue_items:3,fulfilled_order_total_minor:'0',customer_rating:4.7,review_count:3,health_score:72};
 else if(pathname.endsWith('/finance'))body={payableMinor:'12345000',recoveryDebtMinor:'0',payments:[{id:'pay123',created_at:iso(-2),amount_minor:'1000000',merchant_minor:'900000',status:'succeeded'}],batches:[]};
 else if(pathname.endsWith('/settlement-summary'))body={environment:'simulated',recipient:true,eligibleMinor:'9000000'};
 else if(pathname==='discovery/events/'+event+'/availability')body={data:{capacity:1000,issued:620,held:9,remaining:371,...eventDates()}};
 else if(pathname==='discovery/events/'+past+'/availability'){status=404;body={message:'Ticket availability is not published'};}
 else if(pathname.endsWith('/ticket-classes'))body={items:pathname.endsWith('/events/'+event+'/ticket-classes')?classes:[]};
 else if(pathname.endsWith('/events/'+event))body=timingMode==='unscheduled'?{inventory:null}:{starts_at:eventDates().startsAt,ends_at:eventDates().endsAt,max_guests:1000};
 else if(pathname.endsWith('/events/'+draft))body={starts_at:iso(24),ends_at:iso(27),max_guests:200};
 else if(pathname.endsWith('/events/'+past))body={starts_at:iso(-24),ends_at:iso(-21),max_guests:500};
 else if(pathname.endsWith('/presentation'))body={name:'Lekki',display_name:'Connected Bistro',category:'restaurant',verified:true,address:'Lagos',brand_images:{}};
 else if(pathname==='discovery/venues/'+rb)body={id:rb,businessId:rest,businessName:'Connected Bistro',name:'Lekki',timezone:'Africa/Lagos',rating:'4.70',reviewCount:3,hours:[{weekday:4,opensMinute:0,closesMinute:1440}],media:[]};
 else if(pathname==='discovery/venues/'+rb+'/reviews')body={items:[{id:'review1',rating:5,author:'Verified customer',body:'Connected review',createdAt:iso(-1)}],nextOffset:null};
 else if(pathname.endsWith('/promotions'))body={data:{items:[{id:'offer1',business_id:rest,title:'Connected lunch offer',description:'Actual offer',expires_at:iso(18)}],nextOffset:null}};
 else if(pathname.endsWith('/verification-documents'))body={data:{items:[{id:'doc1',document_type:'business_registration',name:'cac.pdf',mime:'application/pdf'}],verificationStatus:'approved'}};
 else if(pathname.endsWith('/location'))body={approved:{address:'Lagos',latitude:6.4,longitude:3.4},proposal:null,history:[]};
 else if(pathname.endsWith('/kyc'))body={data:{status:'verified',documents:[]}};
 else if(pathname.endsWith('/unread-count'))body={data:{unread:0}};
 else if(pathname.endsWith('/notifications')||pathname.endsWith('/support'))body={data:{items:[],nextOffset:null}};
 else if(pathname.endsWith('/media'))body={data:{items:[]}};
 else if(pathname.endsWith('/availability'))body=business===biz?[{id:'wrong-generic-slot',catalogue_id:event,starts_at:iso(500),ends_at:iso(503),active:true,capacity:1000,reserved:999}]:[];
 else if(pathname.endsWith('/reservations')||pathname.endsWith('/orders')||pathname.endsWith('/hours')||pathname.endsWith('/staff'))body=[];
 else if(pathname.endsWith('get-session'))body={user:{id:identity.subject,name:'Fixture owner',email:'owner@example.invalid',emailVerified:true,accountType:'business'},session:{userId:identity.subject}};
 else {status=404;body={message:'Fixture route not found'};}
 res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(body));
});
await new Promise(resolve=>api.listen(apiPort,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:390,height:900},ignoreHTTPSErrors:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(20000);
 await page.context().addCookies([{name:sessionCookie,value:'fixture',url:origin}]);
 await page.goto(origin+'/dashboard');
 await page.getByRole('button',{name:/Connected Events/}).click();
 await page.getByText('620 / 1,000 sold',{exact:true}).waitFor();
 // Sales summary reconciles exact category names and counts, and ignores temporary holds.
 const featured=page.locator('.v2-featured-event');
 await featured.locator('.v2-featured-badge').getByText('Live',{exact:true}).waitFor();
 const normalise=value=>value.replace(/\s+/g,' ').trim();
 const localTime=value=>{const date=new Date(value);return new Intl.DateTimeFormat('en-NG',{hour:'numeric',...(Number(new Intl.DateTimeFormat('en-GB',{minute:'2-digit',timeZone:'Africa/Lagos'}).format(date))===0?{}:{minute:'2-digit'}),hour12:true,timeZone:'Africa/Lagos'}).format(date).toUpperCase()};
 assert.equal(normalise(await featured.locator('.v2-featured-title small').textContent()),normalise(localTime(iso(-1))+', Lagos'));
 const progress=featured.getByRole('progressbar',{name:'Tickets sold',exact:true});
 assert.equal(await progress.getAttribute('aria-valuenow'),'62');
 assert.equal(await progress.getAttribute('aria-valuetext'),'620 / 1,000 sold');
 const ticker=featured.getByRole('group',{name:'Ticket categories',exact:true});
 await ticker.getByText('500 Regular · 120 VIP · 0 Premium Balcony and Reserved Lounge Seating',{exact:true}).first().waitFor();
 await page.setViewportSize({width:320,height:900});
 await page.waitForFunction(()=>document.querySelector('.v2-ticket-category-viewport')?.getAttribute('data-overflow')==='true');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 const track=ticker.locator('.v2-ticket-category-track');
 assert.equal(await track.evaluate(el=>getComputedStyle(el).animationName),'v2-ticket-category-scroll');
 assert.equal(await ticker.locator('.v2-ticket-category-copy').getAttribute('aria-hidden'),'true');
 await page.emulateMedia({reducedMotion:'reduce'});
 assert.equal(await track.evaluate(el=>getComputedStyle(el).animationName),'none');
 await ticker.focus();
 assert.equal(await ticker.evaluate(el=>getComputedStyle(el).overflowX),'auto');
 await ticker.evaluate(el=>el.blur());
 await page.emulateMedia({reducedMotion:'no-preference'});
 for(const width of [390,768,1440]){
  await page.setViewportSize({width,height:950});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.equal(await featured.getByText('620 / 1,000 sold',{exact:true}).count(),1);
 }
 assert.ok(requests.filter(([,path])=>path.endsWith('/ticket-classes')).every(([,path])=>path.endsWith('/events/'+event+'/ticket-classes')),'Only featured class data is fetched on Home');
 // Featured Home action must also carry the event rather than start a general scanner.
 await page.getByRole('button',{name:'Scan for Fixture Ticket',exact:true}).click();
 await page.getByText('Only tickets for this event can be redeemed here.').waitFor();
 const input=()=>page.getByRole('textbox',{name:'Ticket ID',exact:true});
 await input().fill(wrongTicket);await page.getByRole('button',{name:'Verify and check in'}).click();
 await page.getByText('No matching ticket for this event.').waitFor();
 assert.equal(await page.getByText('Ticket redeemed',{exact:true}).count(),0);
 assert.deepEqual(scans.at(-1),{pathname:'businesses/'+biz+'/branches/'+b+'/tickets/check-in',input:{id:wrongTicket,eventId:event}});
 await page.getByRole('button',{name:'Close scanner'}).click();
 await page.getByRole('navigation',{name:'Merchant navigation'}).getByRole('button',{name:'Events',exact:true}).click();
 await page.getByRole('button',{name:'Open Fixture Ticket',exact:true}).click();
 await page.getByRole('button',{name:'Scan QR',exact:true}).click();
 await page.getByText('Only tickets for this event can be redeemed here.').waitFor();
 const hash=new URL(page.url()).hash;
 assert.equal(hash,'#scan-event/'+biz+'/'+b+'/'+event+'/Events');
 await page.reload();
 await page.getByText('Only tickets for this event can be redeemed here.').waitFor();
 await input().fill(rightTicket);await page.getByRole('button',{name:'Verify and check in'}).click();
 await page.getByText('Ticket redeemed',{exact:true}).waitFor();
 assert.deepEqual(scans.at(-1),{pathname:'businesses/'+biz+'/branches/'+b+'/tickets/check-in',input:{id:rightTicket,eventId:event}});
 await page.getByRole('button',{name:'Close scanner'}).click();
 await page.getByRole('heading',{name:'Fixture Ticket',exact:true}).waitFor();
 // A stale event scope must not become a general branch scanner after a branch change.
 await page.goto(origin+'/dashboard?tab=QR#scan-event/'+biz+'/'+rb+'/'+event+'/Events');
 await page.getByText('Open this event in its original business and branch before scanning.').waitFor();
 assert.equal(await input().count(),0);assert.equal(scans.length,2);
 assert.deepEqual(errors,[]);
 await page.close();
 // Featured timing and location must come from the proper event config and
 // stored branch address, never from generic booking slots or placeholders.
 for(const mode of ['future','unscheduled','unpublished','deferred','verified']){
  timingMode=mode;
  const p=await browser.newPage({viewport:{width:390,height:900},ignoreHTTPSErrors:true});
  p.setDefaultTimeout(20000);
  await p.context().addCookies([{name:sessionCookie,value:'fixture',url:origin}]);
  await p.goto(origin+'/dashboard');
  await p.getByRole('button',{name:/Connected Events/}).click();
  if(mode==='unpublished'){
   await p.getByRole('img',{name:'Fajify Tickets',exact:true}).waitFor();
   assert.equal(await p.locator('.v2-featured-event').count(),0);
   assert.equal(await p.locator('.v2-featured-badge,.v2-featured-title small').count(),0);
  }else{
   const card=p.locator('.v2-featured-event');
   await card.getByRole('button',{name:'Open Fixture Ticket',exact:true}).waitFor();
   if(mode==='future'){
    const year=value=>new Intl.DateTimeFormat('en-GB',{year:'numeric',timeZone:'Africa/Lagos'}).format(new Date(value));
    const badge=new Intl.DateTimeFormat('en-NG',{day:'numeric',month:'short',...(year(iso(72))!==year(now)?{year:'numeric'}:{}),timeZone:'Africa/Lagos'}).format(new Date(iso(72)));
    await card.locator('.v2-featured-badge').getByText(badge,{exact:true}).waitFor();
    assert.equal(normalise(await card.locator('.v2-featured-title small').textContent()),normalise(localTime(iso(72))));
    assert.equal(await card.getByText('Location to be confirmed',{exact:false}).count(),0);
   }else if(mode==='deferred'||mode==='verified'){
    await card.locator('.v2-featured-badge').getByText('Live',{exact:true}).waitFor();
    const actual=localTime(iso(-1))+(mode==='verified'?', '+longAddress:'');
    const subtitle=card.locator('.v2-featured-title small');
    assert.equal(normalise(await subtitle.textContent()),normalise(actual));
    assert.equal(normalise(await subtitle.getAttribute('title')),normalise(actual));
    await p.setViewportSize({width:320,height:900});
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   }else{
    assert.equal(await card.locator('.v2-featured-badge,.v2-featured-title small').count(),0);
   }
  }
  await p.close();
 }
 console.log('PASS: featured timing uses actual published configuration and Lagos zone; Live, future date, missing schedule/address, and unpublished states render without invented metadata.');
 console.log('PASS: Home and event detail scans submit exact business/branch/event scope; wrong event and stale branch denied; reload preserves scope.');
}finally{await browser.close();await new Promise(resolve=>api.close(resolve));}
