// Local production unified build, actual same-origin API proxy; all records are disposable.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
const origin=process.env.EVENT_TEST_ORIGIN??'http://127.0.0.1:3191',apiPort=Number(process.env.EVENT_TEST_API_PORT??4191),now=Date.now(),iso=h=>new Date(now+h*3600000).toISOString();
const biz='11111111-1111-4111-8111-111111111111',rest='22222222-2222-4222-8222-222222222222',b='33333333-3333-4333-8333-333333333333',rb='44444444-4444-4444-8444-444444444444';
const event='55555555-5555-4555-8555-555555555555',draft='66666666-6666-4666-8666-666666666666',past='77777777-7777-4777-8777-777777777777';
const table='88888888-8888-4888-8888-888888888888';
const sold='99999999-9999-4999-8999-999999999999',started='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',closed='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',missing='cccccccc-cccc-4ccc-8ccc-cccccccccccc',held='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const identity={subject:'fixture-owner',accountType:'business',roles:[],memberships:[biz,rest].map(resourceId=>({resourceType:'business',resourceId,role:'owner',status:'approved'}))};
const catalogue=[{id:event,name:'Fixture Ticket',kind:'event',active:true,published:true,price_minor:'1000000',currency:'NGN'},{id:draft,name:'Fixture Draft',kind:'event',active:true,published:false,price_minor:'1000000',currency:'NGN'},{id:past,name:'Fixture Past',kind:'event',active:true,published:true,price_minor:'1000000',currency:'NGN'}];
for(const [id,name] of [[sold,'Fixture Sold'],[started,'Fixture Started'],[closed,'Fixture Closed'],[missing,'Fixture Missing'],[held,'Fixture Held']])catalogue.push({id,name,kind:'event',active:true,published:true,price_minor:'1000000',currency:'NGN'});
const eventConfigs={[event]:[12,15,1000,620,9,11.8],[draft]:[24,27,200,null,null,null],[past]:[-24,-21,500,310,4,-24.2],[sold]:[18,20,100,100,0,17.8],[started]:[-1,2,100,25,0,-1.2],[closed]:[0.1,2,100,25,0,-0.1],[missing]:[18,20,100,null,null,null],[held]:[18,20,100,20,80,17.8]};
const restaurant=[{id:table,name:'Table reservation',kind:'service',active:true,published:true,price_minor:'500000',currency:'NGN',reservation_capacity:40,reservation_minutes:90,max_party:4,min_party:1,reservation_open:720,reservation_close:1320,advance_days:30},{id:'meal',name:'Fixture Meal',kind:'product',active:true,published:true,price_minor:'650000',currency:'NGN',menu_category:'Mains'}];
const requests=[];
const api=createServer((req,res)=>{
 const pathname=new URL(req.url,'http://127.0.0.1').pathname.replace(/^\/api\/v1\//,'');const business=pathname.includes(rest)?rest:biz;const branch=business===rest?rb:b;let body,status=200;requests.push([req.method,pathname]);
 if(pathname==='auth/me')body=identity;
 else if(pathname.startsWith('business/onboarding/')&&pathname.endsWith('/workspace'))body={id:business,display_name:business===rest?'Connected Bistro':'Connected Events',status:'approved'};
 else if(pathname.endsWith('/branches'))body=[{id:branch,business_id:business,name:business===rest?'Lekki':'Victoria Island',active:true,address:'Lagos'}];
 else if(pathname.endsWith('/catalogue'))body=business===rest?restaurant:catalogue;
 else if(pathname.endsWith('/services'))body={listings:business===rest?restaurant:catalogue};
 else if(pathname.endsWith('/overview'))body={branches:1,orders:0,reservations:0,catalogue_items:3,fulfilled_order_total_minor:'0',customer_rating:4.7,review_count:3,health_score:72};
 else if(pathname.endsWith('/finance'))body={payableMinor:'12345000',recoveryDebtMinor:'0',payments:[{id:'pay123',created_at:iso(-2),amount_minor:'1000000',merchant_minor:'900000',status:'succeeded'}],batches:[]};
 else if(pathname.endsWith('/settlement-summary'))body={environment:'simulated',recipient:true,eligibleMinor:'9000000'};
 else if(pathname.startsWith('discovery/events/')){status=404;body={message:'Public inventory is not the merchant inventory'};}
 else if(pathname.includes('/events/')&&eventConfigs[pathname.split('/').at(-1)]){const [start,end,capacity,issued,held,cutoff]=eventConfigs[pathname.split('/').at(-1)];body={starts_at:iso(start),ends_at:iso(end),max_guests:capacity,inventory:issued===null?null:{capacity,issued,held,remaining:capacity-issued-held,startsAt:iso(start),endsAt:iso(end),saleEligible:true,saleClosesAt:iso(cutoff)}};}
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
 else if(pathname.endsWith('/availability'))body=business===biz?[{id:'wrong-generic-slot',catalogue_id:event,starts_at:iso(12),ends_at:iso(15),active:true,capacity:1000,reserved:999}]:[];
 else if(pathname.endsWith('/reservations')||pathname.endsWith('/orders')||pathname.endsWith('/hours')||pathname.endsWith('/staff'))body=[];
 else if(pathname.endsWith('get-session'))body=null;
 else {status=404;body={message:'Fixture route not found'};}
 res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(body));
});
await new Promise(resolve=>api.listen(apiPort,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:390,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);
 await page.context().addCookies([{name:'better-auth.session_token',value:'fixture',url:origin}]);
 await page.goto(origin+'/business/dashboard');
 await page.getByRole('button',{name:/Connected Events/}).click();
 await page.getByText('25 / 100 sold',{exact:true}).waitFor();
 assert.equal(await page.getByText('999 / 1,000 sold',{exact:true}).count(),0);
 await page.getByRole('navigation',{name:'Merchant navigation'}).getByRole('button',{name:'Events',exact:true}).click();
 await page.getByRole('button',{name:'Upcoming (6)',exact:true}).waitFor();
 for(const [name,status] of [['Fixture Ticket','On sale'],['Fixture Sold','Sold out'],['Fixture Started','In progress'],['Fixture Closed','Sales closed'],['Fixture Missing','Published'],['Fixture Held','No tickets available']]){
  const card=page.locator('.v2-event-card').filter({has:page.getByRole('button',{name:'Open '+name,exact:true})});
  await card.locator('.v2-event-card-status').getByText(status,{exact:true}).waitFor();
  await page.getByRole('button',{name:'Open '+name,exact:true}).click();
  await page.locator('.v2-event-detail .v2-featured-badge').getByText(status,{exact:true}).waitFor();
  if(name==='Fixture Ticket'){await page.getByText('620 / 1,000',{exact:true}).waitFor();await page.locator('.v2-event-data-row').filter({hasText:'Held'}).getByText('9',{exact:true}).waitFor();}
  await page.locator('.v2-event-detail').getByRole('button',{name:'Back',exact:true}).click();
 }
 assert.ok(await page.getByRole('button',{name:'Add a promo code'}).isDisabled());
 await page.getByRole('button',{name:'Past (1)',exact:true}).click();await page.getByRole('button',{name:/Fixture Past.*310 sold/}).waitFor();
 await page.getByRole('button',{name:'Drafts (1)',exact:true}).click();await page.getByRole('button',{name:'Open Fixture Draft'}).waitFor();
 await page.getByRole('button',{name:'Switch business'}).click();await page.getByRole('button',{name:/Connected Bistro/}).click();
 await page.getByRole('navigation',{name:'Merchant navigation'}).getByRole('button',{name:'Account',exact:true}).click();
 await page.getByRole('button',{name:/View my store/}).click();
 await page.getByText('★ 4.7',{exact:true}).waitFor();await page.getByText('Connected lunch offer',{exact:true}).waitFor();await page.getByText('Fixture Meal',{exact:true}).waitFor();
 assert.ok(await page.getByRole('button',{name:/Book a Reservation/}).isDisabled());assert.ok(await page.getByRole('button',{name:'Save',exact:true}).isDisabled());
 await page.getByRole('button',{name:'Back',exact:true}).click();await page.getByRole('button',{name:'ID and business check'}).click();await page.getByRole('button',{name:/Business registration.*Added/}).waitFor();assert.ok(await page.getByRole('button',{name:'Approved',exact:true}).isDisabled());
 await page.getByRole('button',{name:'Back',exact:true}).click();await page.getByRole('navigation',{name:'Merchant navigation'}).getByRole('button',{name:'Home',exact:true}).click();
 const health=page.locator('.overview-health').first();await health.click();await page.getByRole('button',{name:'Reviews',exact:true}).click();await page.getByText('Connected review',{exact:true}).waitFor();assert.ok(await page.getByRole('button',{name:'Reply',exact:true}).isDisabled());
 for(const width of [320,390,768,1363]){await page.setViewportSize({width,height:950});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}
 assert.deepEqual(errors,[]);
 assert.ok(!requests.some(([,path])=>path.startsWith('discovery/events/')));
 for(const route of ['businesses/'+biz+'/branches/'+b+'/events/'+event,'businesses/'+biz+'/branches/'+b+'/events/'+past,'discovery/venues/'+rb,'discovery/venues/'+rb+'/reviews','businesses/'+rest+'/promotions'])assert.ok(requests.some(([method,path])=>method==='GET'&&path===route),route);
 console.log('PASS: real unified frontend/API proxy, scoped event config and issued/held stock, draft/past filters, public branch ratings/reviews/promotions, verification and disabled unsupported operations.');
}finally{await browser.close();await new Promise(resolve=>api.close(resolve));}
