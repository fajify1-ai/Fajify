// Exact unified Business app + synthetic API over loopback only. No provider calls.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
const origin=process.env.TICKET_STORE_WEB_ORIGIN??'https://127.0.0.1:3220',apiPort=Number(process.env.TICKET_STORE_API_PORT??4198);
assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname));
const biz='11111111-1111-4111-8111-111111111111',branch='22222222-2222-4222-8222-222222222222',subject='fixture-ticket-store';
const event='55555555-5555-4555-8555-555555555555',draft='66666666-6666-4666-8666-666666666666',event2='77777777-7777-4777-8777-777777777777',duplicate='88888888-8888-4888-8888-888888888888';
const pathBase='businesses/'+biz+'/branches/'+branch;
const now=Date.now(),iso=h=>new Date(now+h*3600000).toISOString(),url=slug=>'https://ticket.fajify.com/'+slug;
const rows=[
 {id:event,name:'Lagos Pool Party',kind:'event',active:true,published:true,price_minor:'1000000',currency:'NGN',description:'Pool party',menu_photo:'/reference/v2/dance.jpg'},
 {id:event2,name:'Afrobeats Friday',kind:'event',active:true,published:true,price_minor:'1500000',currency:'NGN'},
 {id:draft,name:'Sunrise Party',kind:'event',active:true,published:false,price_minor:'1000000',currency:'NGN'}
];
const early={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',name:'Early bird',priceMinor:'500000',capacity:5,held:0,issued:5,remaining:0,active:true};
const regular={id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',name:'Regular',priceMinor:'1000000',capacity:30,held:0,issued:22,remaining:8,active:true};
const vip={id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',name:'VIP',priceMinor:'2500000',capacity:12,held:0,issued:0,remaining:12,active:true};
let pending=false,emptyReviews=false,holdOtherConfig=false,blockedOtherConfig=0,releaseOtherConfig;
const otherConfigGate=new Promise(resolve=>{releaseOtherConfig=resolve});
const promoRows=[{id:'promo',code:'EARLY10',discountKind:'percent',discountValue:'10',expiresAt:iso(120),usageLimit:100,perPersonLimit:1,eventIds:[event],active:true,used:2,held:0},{id:'other-promo',code:'OTHER10',discountKind:'percent',discountValue:'10',expiresAt:iso(120),usageLimit:100,perPersonLimit:1,eventIds:[event2],active:true,used:0,held:0}];
const roster=Array.from({length:27},(_,i)=>({key:'paid-'+i,name:'Paid attendee '+(i+1),ticketClassName:i<5?'Early bird':'Regular',status:i<2?'redeemed':'issued'}));
const reviewRows=[
 {id:'review-one',rating:5,author:'Verified customer',body:'Entry was fast with the QR code.',createdAt:iso(-48)},
 {id:'review-two',rating:4,author:'Verified customer',body:'Great music, the bar line was long though.',createdAt:iso(-96)},
 {id:'review-three',rating:5,author:'Verified customer',body:'Booked in a minute. Will come again.',createdAt:iso(-168)}
];
const slugs=new Map([[event,'lagospoolparty'],[event2,'afrobeats-friday']]),requests=[];
const api=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://127.0.0.1').pathname,clean=path.replace(/^\/api\/v1\//,'');
 const reqBody=['PATCH','POST'].includes(req.method)?JSON.parse(await new Promise((resolve,reject)=>{let body='';req.on('data',data=>body+=data);req.on('end',()=>resolve(body||'null'));req.on('error',reject)})):undefined;
 requests.push([req.method,clean,reqBody]);
 const auth=(req.headers.cookie??'').includes('better-auth.session_token=fixture');
 const identity={subject,accountType:'business',roles:[],memberships:[{resourceType:'business',resourceId:biz,role:'owner',status:pending?'pending':'approved'}],accountKyc:{status:'verified'}};
 const user={id:subject,name:'Fixture owner',email:'owner@example.test',emailVerified:true,accountType:'business'};
 let body,status=200;
 if(path==='/api/auth/get-session')body=auth?{user,session:{id:'fixture-session',userId:subject,expiresAt:iso(1)}}:null;
 else if(!auth){status=401;body={message:'Unauthorized'}}
 else if(clean==='auth/me')body=identity;
 else if(clean==='business/onboarding/draft/current')body={data:{revision:12,data:{step:0,businessName:'',fields:'{}'}}};
 else if(clean.endsWith('/workspace'))body={id:biz,display_name:'Island Vibes',status:pending?'pending':'approved',registration_kind:'tickets'};
 else if(clean.endsWith('/branches'))body=[{id:branch,business_id:biz,name:'Victoria Island',active:true,address:'Lagos'}];
 else if(clean.endsWith('/catalogue'))body=rows;
 else if(clean===pathBase+'/menu'&&req.method==='POST'){
  assert.equal(reqBody.id,undefined);assert.equal(reqBody.kind,'event');assert.equal(reqBody.published,false);
  assert.equal(reqBody.name,'Lagos Pool Party (copy)');assert.equal(reqBody.description,'Pool party');assert.equal(reqBody.priceMinor,1000000);
  assert.ok(!('inventory' in reqBody)&&!('slug' in reqBody)&&!('startsAt' in reqBody)&&!('ticketClasses' in reqBody));
  holdOtherConfig=true;
   rows.push({id:duplicate,name:reqBody.name,kind:'event',active:true,published:false,price_minor:String(reqBody.priceMinor),currency:'NGN',description:reqBody.description,menu_category:reqBody.category});body={id:duplicate,published:false};status=201;
 }
 else if(clean===pathBase+'/promo-codes')body={items:promoRows};
 else if(clean===pathBase+'/presentation')body={display_name:'Island Vibes',category:'Parties and nightlife',address:'Victoria Island',verified:!pending,brand_images:{cover:'/reference/v2/pod.jpg',photo1:'/reference/v2/dance.jpg'}};
 else if(clean==='discovery/venues/'+branch)body={id:branch,rating:emptyReviews?'0':'4.8',reviewCount:emptyReviews?0:126,timezone:'Africa/Lagos',hours:[]};
 else if(clean==='discovery/venues/'+branch+'/reviews'){
  const offset=Number(new URL(req.url,'http://127.0.0.1').searchParams.get('offset')??0);
  body=emptyReviews?{items:[],nextOffset:null}:offset?{items:reviewRows.slice(2),nextOffset:null}:{items:reviewRows.slice(0,2),nextOffset:2};
 }
 else if(clean.endsWith('/services'))body={listings:{}};
 else if(clean.endsWith('/overview'))body={branches:1,orders:0,reservations:0,catalogue_items:3,fulfilled_order_total_minor:'0',customer_rating:4.8,review_count:126,health_score:72};
 else if(clean.endsWith('/finance'))body={payableMinor:'0',recoveryDebtMinor:'0',payments:[],batches:[],accountMonth:{month:'2027-01',currency:'NGN',netMinor:'0'}};
 else if(clean.endsWith('/settlement-summary'))body={environment:'simulated',recipient:true,eligibleMinor:'0'};
 else if(clean.endsWith('/kyc'))body={data:{status:'verified',documents:[]}};
 else if(clean.endsWith('/unread-count'))body={data:{unread:0}};
 else if(clean.endsWith('/notifications')||clean.endsWith('/support')||clean.endsWith('/media'))body={data:{items:[],nextOffset:null}};
 else if(clean.endsWith('/reservation-setup')||clean.endsWith('/location'))body={};
 else if(clean.endsWith('/availability')||clean.endsWith('/reservations')||clean.endsWith('/orders')||clean.endsWith('/hours')||clean.endsWith('/staff'))body=[];
 else if(clean.startsWith(pathBase+'/events/')){
  const id=clean.slice((pathBase+'/events/').length).split('/')[0],row=rows.find(r=>r.id===id);
   if(holdOtherConfig&&req.method==='GET'&&id!==duplicate&&clean===pathBase+'/events/'+id){blockedOtherConfig++;await otherConfigGate;}
  if(!row){status=404;body={message:'Unknown event'}}
  else if(clean.endsWith('/public-link')){
   if(req.method==='PATCH'){
    assert.deepEqual(Object.keys(reqBody),['slug']);
    if(reqBody.slug==='taken-event'){status=409;body={error:{message:'This event link is already taken'}}}
    else slugs.set(id,reqBody.slug);
   }
   if(status===200){const slug=slugs.get(id)??null;body={slug,url:slug?url(slug):null,published:!!slug&&row.published&&!pending};}
  }
  else if(clean.endsWith('/ticket-classes'))body={items:id===event?[early,regular,vip]:id===duplicate?[]:[regular]};
  else if(clean.endsWith('/admissions')){const q=new URL(req.url,'http://127.0.0.1').searchParams,limit=Number(q.get('limit')),offset=Number(q.get('offset'));assert.equal(id,event);assert.ok(limit===0||limit===25);const items=limit?roster.slice(offset,offset+limit):[];body={total:roster.length,checkedIn:2,items,nextOffset:limit&&offset+items.length<roster.length?offset+items.length:null};}
  else if(clean.endsWith('/door-staff'))body={items:[]};
  else if(id===duplicate){status=404;body={message:'Event configuration unavailable'};}
  else{const start=iso(id===event?10:20),end=iso(id===event?15:24),capacity=id===event?47:30,issued=id===event?27:22;body={starts_at:start,ends_at:end,max_guests:100,inventory:{capacity,issued,held:0,remaining:capacity-issued,startsAt:start,endsAt:end,saleEligible:row.published&&!pending,saleRemaining:capacity-issued,saleClosesAt:iso(9)}}}
 }
 else {status=404;body={message:'Fixture route unavailable'}}
 res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(body));
});
await new Promise(resolve=>api.listen(apiPort,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',args:['--no-sandbox']});
try{
 async function open(theme){
  const context=await browser.newContext({viewport:{width:390,height:900},ignoreHTTPSErrors:true,permissions:['clipboard-read','clipboard-write']});
  await context.addCookies([{name:'better-auth.session_token',value:'fixture',url:origin,secure:origin.startsWith('https:')}]);
  const page=await context.newPage();page.setDefaultTimeout(30000);
  await page.addInitScript(({subject,theme})=>localStorage.setItem('fajify:business:'+subject+':theme',theme),{subject,theme});
  await page.goto(origin+'/dashboard');
  const nav=page.getByRole('navigation',{name:'Merchant navigation'});
  await nav.waitFor();return {page,nav,context};
 }
 async function verifyLayout(page,store,theme){
 for(const width of [320,390,768,1440]){
  await page.setViewportSize({width,height:900});
  const layout=await store.evaluate(el=>{const box=selector=>el.querySelector(selector).getBoundingClientRect();const cta=el.querySelector('.tstore-cta');return {overflow:document.documentElement.scrollWidth>innerWidth,background:getComputedStyle(el).backgroundColor,red:getComputedStyle(cta).backgroundColor,ctaHeight:box('.tstore-cta').height,contentWidth:box('.tstore-in').width,heroHeight:box('.tstore-hero').height}});
  assert.equal(layout.overflow,false);
  assert.equal(layout.background,theme==='light'?'rgb(247, 247, 247)':'rgb(11, 11, 11)');
  assert.equal(layout.red,'rgb(250, 63, 56)');
  assert.ok(layout.ctaHeight>=75&&layout.contentWidth<=761&&layout.heroHeight>=270&&layout.heroHeight<=300,JSON.stringify(layout));
 }
}
 const {page,nav,context}=await open('light');
 await nav.getByRole('button',{name:'Events',exact:true}).click();
 await page.getByRole('button',{name:'Open Lagos Pool Party',exact:true}).click();
 const eventDetail=page.locator('.v2-event-detail');
 await eventDetail.locator('.v2-ticket-sold-card').getByText('2 so far',{exact:true}).waitFor();
 await eventDetail.getByRole('button',{name:'Promo codes 1 active',exact:true}).waitFor();
 assert.equal(await eventDetail.getByRole('button',{name:'Send update',exact:true}).isDisabled(),true);
 assert.equal(await eventDetail.getByRole('button',{name:'Guest list',exact:true}).isEnabled(),true);
 await eventDetail.getByRole('button',{name:'Guest list',exact:true}).click();
 await eventDetail.getByRole('heading',{name:'Ticket admissions',exact:true}).waitFor();
 await eventDetail.getByText('27 admissions',{exact:true}).waitFor();
 await eventDetail.getByText('2 checked in',{exact:true}).waitFor();
 assert.equal(await eventDetail.getByRole('button',{name:'Add guest',exact:true}).isDisabled(),true);
 assert.equal(await eventDetail.locator('.v2-event-admission-row').count(),25);
 await eventDetail.getByText('Paid attendee 1',{exact:true}).waitFor();
 assert.equal(await eventDetail.locator('.v2-event-admission-status[data-redeemed=true]').count(),2);
 await eventDetail.getByRole('button',{name:'Next',exact:true}).click();
 await eventDetail.getByText('Paid attendee 26',{exact:true}).waitFor();
 assert.equal(await eventDetail.locator('.v2-event-admission-row').count(),2);
 await eventDetail.getByRole('button',{name:'Previous',exact:true}).click();
 await eventDetail.getByText('Paid attendee 1',{exact:true}).waitFor();
 await eventDetail.locator('.v2-back').click();
 await eventDetail.getByRole('button',{name:'Promo codes 1 active',exact:true}).click();
 await page.getByRole('heading',{name:'Promo codes',exact:true}).waitFor();
 await page.locator('.v2-promo-heading').getByRole('button',{name:'Back',exact:true}).click();
 await eventDetail.getByRole('heading',{name:'Lagos Pool Party',exact:true}).waitFor();
 await eventDetail.getByRole('button',{name:'Edit event',exact:true}).click();
 await eventDetail.getByRole('button',{name:'When and where',exact:true}).waitFor();
 await eventDetail.getByRole('button',{name:'Event details',exact:true}).click();
 await page.getByRole('dialog').waitFor();
 await page.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).click();
 await eventDetail.getByRole('button',{name:'Tickets',exact:true}).waitFor();
 await eventDetail.locator('.v2-back').click();
 await eventDetail.getByRole('button',{name:'Share',exact:true}).click();
 const link=page.getByRole('region',{name:'Event link',exact:true});
 await link.getByText(url('lagospoolparty'),{exact:true}).waitFor();
 await link.getByRole('button',{name:'Edit',exact:true}).click();
 const input=link.getByLabel('Customize your event link');
 await input.fill('taken-event');await link.getByRole('button',{name:'Save link',exact:true}).click();
 await link.getByRole('alert').filter({hasText:'This event link is already taken'}).waitFor();
 assert.equal(await input.inputValue(),'taken-event');
 await input.fill('lagos-pool-party-2027');await link.getByRole('button',{name:'Save link',exact:true}).click();
 await link.getByText(url('lagos-pool-party-2027'),{exact:true}).waitFor();
 await link.getByRole('button',{name:'Copy link',exact:true}).click();await link.getByText('Link copied.',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),url('lagos-pool-party-2027'));
 await eventDetail.locator('.v2-back').click();
 await page.locator('.v2-event-detail').getByRole('button',{name:'Back',exact:true}).click();
 await page.getByRole('button',{name:'Drafts (1)',exact:true}).click();
 await page.getByRole('button',{name:'Open Sunrise Party',exact:true}).click();
 await link.getByLabel('Customize your event link').waitFor();
 assert.equal(await link.getByLabel('Customize your event link').inputValue(),'sunrise-party');
 await link.getByRole('button',{name:'Save link',exact:true}).click();
 await link.getByText('Publish your event to share this link.',{exact:true}).waitFor();
 assert.equal(await link.getByRole('button',{name:'Share',exact:true}).count(),0);
 await nav.getByRole('button',{name:'Account',exact:true}).click();
 await page.getByRole('button',{name:/View my store/}).click();
 const store=page.locator('.tstore');await store.getByRole('heading',{name:'Island Vibes',exact:true}).waitFor();
 assert.equal(await store.getAttribute('data-theme'),'light');
 await store.getByText('Preview: this is how customers see you',{exact:true}).waitFor();
 await store.getByText('4.8',{exact:false}).waitFor();
 assert.equal(await store.getByRole('button',{name:'Sunrise Party',exact:true}).count(),0);
 await store.getByRole('button',{name:'More Regular tickets',exact:true}).click();
 await store.getByRole('button',{name:'More VIP tickets',exact:true}).click();
 await store.locator('.tstore-sticky').getByText(/2 tickets.*35,000/).waitFor();
 await store.locator('.tstore-sticky').getByRole('button',{name:'Get Tickets',exact:true}).click();
 await page.getByRole('status').filter({hasText:'Customers go to checkout and pay here.'}).waitFor();
 await store.getByRole('button',{name:'Afrobeats Friday',exact:true}).click();
 await store.locator('.tstore-sticky').getByText('No tickets yet',{exact:true}).waitFor();
 await verifyLayout(page,store,'light');
 await store.getByRole('button',{name:'Back',exact:true}).click();await page.getByRole('button',{name:/View my store/}).waitFor();
 await page.getByRole('button',{name:'Dark mode',exact:true}).click();await page.getByRole('button',{name:/View my store/}).click();
 await store.getByRole('heading',{name:'Island Vibes',exact:true}).waitFor();assert.equal(await store.getAttribute('data-theme'),'dark');
 await verifyLayout(page,store,'dark');
 await store.getByRole('button',{name:'Back to my dashboard',exact:true}).click();await nav.getByRole('button',{name:'Home',exact:true}).waitFor();
 await context.close();
 // Ticketing reviews use actual all-time branch statistics and paginated review
 // records; unsupported merchant replies are disabled and never write.
 for(const theme of ['dark','light']){
  const reviewSession=await open(theme);
  const rp=reviewSession.page;
  await rp.goto(origin+'/dashboard?tab=Reviews');
  const reviewSummary=rp.locator('.v2-ticket-review-summary'),reviewList=rp.locator('.v2-ticket-review-list');
  await reviewSummary.getByText('126 reviews',{exact:true}).waitFor();
  await reviewSummary.getByText('4.8',{exact:true}).waitFor();
  assert.equal(await reviewSummary.getByText('All time',{exact:true}).count(),1);
  assert.equal(await reviewSummary.getByText('Last 90 days',{exact:true}).count(),0);
  assert.equal(await reviewSummary.getByRole('img',{name:'4.8 out of 5'}).textContent(),'★★★★★');
  await reviewList.getByText(reviewRows[0].body,{exact:true}).waitFor();
  assert.equal(await reviewList.locator('.v2-ticket-review-row').count(),2);
  assert.equal(await reviewList.getByRole('img',{name:'4 out of 5'}).textContent(),'★★★★☆');
  await reviewList.getByText('2 days ago',{exact:true}).waitFor();
  assert.equal(await reviewList.getByText('Verified customer',{exact:true}).count(),2);
  const replies=reviewList.getByRole('button',{name:'Reply unavailable',exact:true});
  assert.equal(await replies.count(),2);
  for(const button of await replies.all())assert.equal(await button.isDisabled(),true);
  await rp.getByRole('button',{name:'Load more',exact:true}).click();
  await reviewList.getByText(reviewRows[2].body,{exact:true}).waitFor();
  assert.equal(await reviewList.locator('.v2-ticket-review-row').count(),3);
  assert.equal(await reviewList.getByText('1 week ago',{exact:true}).count(),1);
  assert.equal(await rp.getByRole('button',{name:'Load more',exact:true}).count(),0);
  assert.equal(await reviewSession.nav.getByRole('button',{name:'Home',exact:true}).getAttribute('aria-current'),'page');
  for(const width of [320,390,768,1440]){
   await rp.setViewportSize({width,height:900});
   const geometry=await reviewSummary.evaluate(el=>{
    const list=document.querySelector('.v2-ticket-review-list'),a=el.getBoundingClientRect(),b=list.getBoundingClientRect();
    return {width:a.width,aligned:Math.abs(a.left-b.left)<=1&&Math.abs(a.width-b.width)<=1,background:getComputedStyle(el).backgroundColor,overflow:document.documentElement.scrollWidth>innerWidth+1||list.scrollWidth>list.clientWidth+1};
   });
   assert.ok(geometry.aligned&&!geometry.overflow&&geometry.width<=510&&geometry.width>0,JSON.stringify(geometry));
   assert.equal(geometry.background,theme==='dark'?'rgb(25, 25, 25)':'rgb(255, 255, 255)');
  }
  await rp.locator('.merchant-page-heading').getByRole('button',{name:'Back',exact:true}).click();
  await reviewSummary.waitFor({state:'detached'});
  await reviewSession.context.close();
 }
 emptyReviews=true;
 const empty=await open('dark');
 await empty.page.goto(origin+'/dashboard?tab=Reviews');
 const emptySummary=empty.page.locator('.v2-ticket-review-summary');
 await emptySummary.getByText('0 reviews',{exact:true}).waitFor();
 assert.equal(await emptySummary.getByRole('img',{name:'Rating unavailable',exact:true}).textContent(),'☆☆☆☆☆');
 await empty.page.getByText('No reviews yet.',{exact:true}).waitFor();
 assert.equal(await empty.page.locator('.v2-ticket-review-row').count(),0);
 await empty.context.close();
 emptyReviews=false;
 const duplicateSession=await open('light'),dp=duplicateSession.page;
 await duplicateSession.nav.getByRole('button',{name:'Events',exact:true}).click();
 await dp.getByRole('button',{name:'Open Lagos Pool Party',exact:true}).click();
 await dp.getByRole('button',{name:'Duplicate event',exact:true}).click();
 const duplicateDialog=dp.getByRole('dialog');
 await duplicateDialog.waitFor();
 assert.equal(await duplicateDialog.getByLabel('Event name',{exact:true}).inputValue(),'Lagos Pool Party (copy)');
 assert.equal(await duplicateDialog.locator('textarea[name="description"]').inputValue(),'Pool party');
 assert.equal(await duplicateDialog.locator('input[name="price"]').inputValue(),'10000');
 assert.equal(await duplicateDialog.locator('input[name=publish]').count(),0);
 await duplicateDialog.getByRole('button',{name:'Save draft and continue',exact:true}).click();
 await dp.locator('.v2-event-schedule input[name="start"]').waitFor({timeout:10000});
  assert.ok(blockedOtherConfig>0,'Unrelated event configuration remains pending while draft schedule is visible');
 assert.equal(await dp.locator('.v2-event-schedule input[name="start"]').inputValue(),'');
 assert.equal(await dp.locator('.v2-event-schedule input[name="guests"]').inputValue(),'');
 assert.equal(rows.find(row=>row.id===duplicate).published,false);
 assert.equal(rows.find(row=>row.id===event).published,true);
 assert.equal(slugs.has(duplicate),false);
  releaseOtherConfig();holdOtherConfig=false;
 await duplicateSession.context.close();
 console.log('PASS published event detail: actual paid admission summary/list/paging, promo return to same event, share and edit actions, safe duplicate draft with no inherited inventory or schedule.');
 console.log('PASS Ticketing Reviews: actual all-time rating and count, five-star rows, relative age, pagination, unavailable reply, empty state and responsive light/dark layout.');
 pending=true;const privatePage=await open('dark');
 await privatePage.nav.getByRole('button',{name:'Account',exact:true}).click();
 await privatePage.page.getByRole('button',{name:/View my store/}).click();
 const preview=privatePage.page.locator('.tstore');
 await preview.getByText('Private preview · not published',{exact:true}).waitFor();
 await preview.getByRole('button',{name:'Sunrise Party',exact:true}).click();
 assert.equal(await preview.getByRole('button',{name:'Share',exact:true}).isDisabled(),true);
 await preview.getByRole('button',{name:'More Regular tickets',exact:true}).click();
 await preview.locator('.tstore-sticky').getByText(/1 ticket.*10,000/).waitFor();
 await privatePage.context.close();
 assert.deepEqual(requests.filter(([m,p])=>m!=='GET'&&p!==pathBase+'/menu').map(([m,p,b])=>[m,p,b]),[
  ['PATCH',pathBase+'/events/'+event+'/public-link',{slug:'taken-event'}],['PATCH',pathBase+'/events/'+event+'/public-link',{slug:'lagos-pool-party-2027'}],['PATCH',pathBase+'/events/'+draft+'/public-link',{slug:'sunrise-party'}]
 ],'Preview operations never make purchase, save or payment requests');
 assert.equal(requests.filter(([m,p])=>m==='POST'&&p===pathBase+'/menu').length,1,'Only explicitly confirmed duplicate creates a new draft');
 console.log('PASS: Business event link customization, collision retry, copy, draft isolation, prototype ticket store reuses selected branch data, multi-tier preview read-only, responsive light and dark, pending merchants preview but cannot share.');
}finally{releaseOtherConfig();holdOtherConfig=false;await browser.close();api.closeAllConnections();await new Promise(resolve=>api.close(resolve));}
