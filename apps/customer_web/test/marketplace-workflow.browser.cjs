const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {Pool}=require('../../api/node_modules/pg');
const {randomUUID}=require('node:crypto');
const {mkdir,readFile}=require('node:fs/promises');
const {join}=require('node:path');

// Real browser and API acceptance, with an explicitly marked PostgreSQL fixture.
// The launcher must enable simulated payments and provide a disposable ticket signing key.
assert.equal(process.env.FAJI_UNIFIED_TEST_DISPOSABLE,'1');
const origin=process.env.FAJI_WEB_TEST_ORIGIN;
assert.equal(new URL(origin).hostname,'127.0.0.1');
const database=new URL(process.env.FAJI_DATABASE_URL);
assert.equal(database.hostname,'127.0.0.1');
assert.match(process.env.FAJI_DISPOSABLE_DATABASE??'',/^fajify_m5_test_[a-z0-9_]+$/);
assert.equal(database.pathname,'/'+process.env.FAJI_DISPOSABLE_DATABASE);
const output=process.env.FAJI_WEB_TEST_OUTPUT_DIR;
const sql=new Pool({connectionString:process.env.FAJI_DATABASE_URL});
const now=new Date();
const fixtureSuffix=randomUUID().slice(0,8);
const future=(hours)=>new Date(now.getTime()+hours*3600000);
const lagos=(date)=>new Date(date.getTime()+3600000).toISOString().slice(0,16);
const pass=(message)=>console.log('PASS',message);
const password='Local-marketplace-only-629!';
const ownerEmail='owner-'+fixtureSuffix+'@example.test';
const customerEmail='customer-'+fixtureSuffix+'@example.test';
async function api(page,path,{method='GET',data,expect}={}){
 const response=await page.request.fetch(origin+'/api/platform/'+path,{method,headers:{origin},data});
 const text=await response.text();
 if(expect)assert.equal(response.status(),expect,`${method} ${path}: ${text}`);
 else assert.ok(response.ok(),`${method} ${path}: ${response.status()} ${text}`);
 return text?JSON.parse(text):null;
}
const button=(p,name)=>p.getByRole('button',{name,exact:typeof name==='string'});
const click=(p,name)=>button(p,name).click();
async function mutation(p,path,method,action){
 const match=p.waitForResponse(r=>r.url().split('?')[0].endsWith('/api/platform/'+path)&&r.request().method()===method);
 await action();
 const r=await match;
 assert.ok(r.ok(),`${method} ${path}: ${r.status()} ${await r.text()}`);
 return await r.json();
}
async function signup(p,kind,email,name){
 await p.goto(origin+(kind==='business'?'/business':'')+'/register');
 await p.getByLabel('Full name').fill(name);
 await p.getByLabel('Email address').fill(email);
 await p.getByLabel('Phone number').fill(kind==='business'?'+2348012345678':'+2348012345679');
 await p.getByLabel('Password',{exact:true}).fill(password);
 await p.getByLabel('Confirm password',{exact:true}).fill(password);
 await p.locator('[type=checkbox]').check();
 await click(p,'Create account');
 await p.waitForURL(kind==='business'?'**/business/onboarding':'**/customer#home',{waitUntil:'domcontentloaded'});
 const identity=await api(p,'auth/me');
 assert.equal(identity.accountType,kind);
 return identity.subject;
}
async function show(p,view){
 await p.goto(origin+'/customer#'+view);
}
async function main(){
 const marker=(await sql.query("SELECT current_database() AS name, shobj_description(oid,'pg_database') AS marker FROM pg_database WHERE datname=current_database()")).rows[0];
 assert.equal(marker.name,process.env.FAJI_DISPOSABLE_DATABASE);
 assert.equal(marker.marker,'fajify:m5:disposable');
 if(output)await mkdir(output,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
 const owner=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});
 const customer=await browser.newPage({viewport:{width:390,height:850},reducedMotion:'reduce',colorScheme:'dark'});
 const errors=[], failures=[];
 async function check(label,fn){
  try{await fn();}catch(e){failures.push(label+': '+e.message);console.log('FAIL',label,e.message);}
 }

 for(const p of [owner,customer]){
  p.setDefaultTimeout(40000);
  p.setDefaultNavigationTimeout(60000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error'&&/Error:|same key/.test(m.text()))console.log('Browser:',m.text().slice(0,210));});
 }
 try{
 const ownerId=await signup(owner,'business',ownerEmail,'Marketplace Owner');
 const buyerId=await signup(customer,'customer',customerEmail,'Marketplace Guest');
 assert.notEqual(ownerId,buyerId);
 pass('registered separate owner and customer accounts using real Better Auth');
 await customer.getByRole('heading',{name:'Recommended for you'}).waitFor();
 assert.equal(await customer.locator('html').getAttribute('data-dark'),'false');
 assert.equal(await customer.evaluate(()=>localStorage.getItem('fajify:customer-theme')),null);
 pass('new Customer visits default to light even with a dark OS preference');
 const fixtureName='Lagos Marketplace Test Kitchen '+fixtureSuffix;
 const business=(await sql.query("INSERT INTO business_onboarding(applicant_subject,display_name,status,reviewer_subject,reviewed_at) VALUES($1,$2,'approved','local-qa-approval',now()) RETURNING id",[ownerId,fixtureName])).rows[0].id;
 await sql.query("INSERT INTO resource_memberships(identity_subject,resource_type,resource_id,role,active) VALUES($1,'business',$2,'owner',true)",[ownerId,business]);
 const branch=(await api(owner,`businesses/${business}/branches`,{method:'POST',data:{name:'Victoria Island Test Branch',address:'12 Test Street, Lagos',contactEmail:ownerEmail,timezone:'Africa/Lagos'}})).id;
 const scope=`businesses/${business}/branches/${branch}`;
 const coverApiPath=`/api/v1/discovery/venues/${branch}/cover`;
 const coverWebPath=`/api/platform/discovery/venues/${branch}/cover`;
 const encodedCover=(await readFile(join(__dirname,'fixtures/venue-cover.b64'),'utf8')).trim();
 const coverBytes=Buffer.from(encodedCover,'base64');
 await api(owner,scope+'/presentation',{method:'PATCH',data:{section:'cover',value:'data:image/jpeg;base64,'+encodedCover}});
 await owner.reload();
 await owner.locator('.merchant-topbar').getByText('Open For Business',{exact:true}).waitFor();
 assert.equal((await api(customer,'discovery/venues?q='+encodeURIComponent(fixtureName))).items.length,0);
 assert.equal((await customer.request.get(origin+coverWebPath)).status(),404,'An unpublished venue cover must not be served');
 pass('approved test business created an active branch; a branch with nothing published stayed out of discovery');

 await click(owner,'Reservations');
 const calendar=owner.locator('.table-calendar');
 await calendar.locator(':scope > summary').click();
 await calendar.getByLabel('Venue capacity (guests)',{exact:true}).fill('12');
 await calendar.getByLabel('Weekday (₦)',{exact:true}).fill('2500');
 await calendar.getByLabel('Guests per seating',{exact:true}).fill('10');
 const table=await mutation(owner,scope+'/reservation-calendar','POST',()=>calendar.getByRole('button',{name:'Save changes',exact:true}).click());
 const tables=(await api(customer,`discovery/offerings/${table.id}/availability`)).items;
 assert.ok(tables.length>0);
 assert.equal(tables[0].remaining,12);
 pass('owner published table reservations through the UI; real customer API returned priced availability');

 const more=owner.locator('.additional-availability');
 await more.locator(':scope > summary').click();
 await more.getByLabel('Search or enter an item name').fill('Complimentary tasting');
 await click(owner,'Create a service or package');
 let dialog=owner.getByRole('dialog');
 assert.equal(await dialog.getByLabel('Name',{exact:true}).inputValue(),'Complimentary tasting');
 await dialog.getByLabel('Price (NGN)',{exact:true}).fill('0');
 const service=await mutation(owner,scope+'/menu','POST',()=>click(owner,'Publish item'));
 await more.getByLabel('Published service or package').waitFor();
 assert.equal(await more.getByLabel('Published service or package').inputValue(),service.id);
 await more.getByLabel('Start (Lagos time)').fill(lagos(future(26)));
 await more.getByLabel('End (Lagos time)').fill(lagos(future(27)));
 await more.getByLabel('Capacity').fill('6');
 const serviceSlot=await mutation(owner,scope+'/availability','POST',()=>more.getByRole('button',{name:'Save changes',exact:true}).click());
 assert.equal((await api(customer,`discovery/offerings/${service.id}/availability`)).items[0].id,serviceSlot.id);
 pass('created and published a free one-off service; it auto-selected and the saved slot became visible to the customer');

 await click(owner,'Menu');
 await click(owner,'+ Add Menu Item');
 dialog=owner.getByRole('dialog');
 await dialog.getByLabel('Name',{exact:true}).fill('Market Rice Bowl');
 await dialog.getByLabel('Category',{exact:true}).selectOption('Mains');
 await dialog.getByLabel('Price (NGN)',{exact:true}).fill('3500');
 const product=await mutation(owner,scope+'/menu','POST',()=>click(owner,'Save Item'));
 assert.equal(product.published,true);
 const discovery=await api(customer,'discovery/venues?q='+encodeURIComponent(fixtureName));
 assert.equal(discovery.items.length,1);
 assert.equal(discovery.items[0].cover?.url,coverApiPath);
 assert.doesNotMatch(JSON.stringify(discovery),/data:image\//);
 const coverResponse=await customer.request.get(origin+coverWebPath);
 assert.equal(coverResponse.status(),200);
 assert.match(coverResponse.headers()['content-type'],/^image\/jpeg/);
 assert.deepEqual(await coverResponse.body(),coverBytes);
 pass('published cover uses the real Gallery bytes without embedding them in discovery JSON');
 await show(customer,'restaurant/'+branch);
 await customer.getByRole('heading',{name:'Victoria Island Test Branch',exact:true}).waitFor();
 await customer.getByText('Market Rice Bowl',{exact:true}).first().waitFor();
 pass('merchant-published product and reservation offerings appeared on the customer-facing venue page');

 const home=customer.getByRole('navigation',{name:'Primary navigation'});
 await customer.context().grantPermissions(['clipboard-read','clipboard-write'],{origin});
 await click(customer,'Share');
 await customer.getByText('Place link copied.',{exact:true}).waitFor();
 assert.equal(await customer.evaluate(()=>navigator.clipboard.readText()),origin+'/customer#restaurant/'+branch);
 await customer.waitForFunction(()=>{const img=document.querySelector('.customer-place-hero img');return !!img&&img.complete&&img.naturalWidth>0});
 await button(customer,'Back to discovery').click();
 const discoverySearch=customer.getByRole('searchbox',{name:'Search places and experiences'});
 await discoverySearch.fill('Market Rice Bowl');
 const venueGrid=customer.getByRole('region',{name:'Recommended places'});
 const place=venueGrid.getByRole('article').filter({hasText:fixtureName})
  .getByRole('button',{name:'View place: Victoria Island Test Branch, '+fixtureName,exact:true});
 await place.waitFor();
 const signedInCover=venueGrid.getByRole('article').filter({hasText:fixtureName}).locator('img[src="'+coverWebPath+'"]');
 await signedInCover.waitFor();
 await signedInCover.scrollIntoViewIfNeeded();
 await customer.waitForFunction(src=>[...document.images].some(image=>image.getAttribute('src')===src&&image.complete&&image.naturalWidth>0),coverWebPath);
 assert.equal(await venueGrid.getByText('No places match that search',{exact:true}).count(),0);
 await click(customer,'Map');
 const map=customer.getByRole('region',{name:'Venue map'});
 await map.waitFor();
 assert.equal(await venueGrid.count(),0);
 const noCoordinates=map.getByRole('button',{name:'Back to list'});
 if(await noCoordinates.count())await noCoordinates.click();else await click(customer,'List');
 await place.waitFor();

 const opener=button(customer,'Filter venues');
 await opener.click();
 let filters=customer.getByRole('dialog',{name:'Refine your search'});
 await filters.waitFor();
 await filters.getByLabel('Experience type').selectOption({index:1});
 await customer.keyboard.press('Escape');
 await filters.waitFor({state:'hidden'});
 assert.equal(await opener.evaluate(el=>el===document.activeElement),true);
 const categoryGroup=customer.getByRole('group',{name:'Filter by experience type'});
 await categoryGroup.getByRole('button',{name:'All',pressed:true,exact:true}).waitFor();
 await opener.click();
 filters=customer.getByRole('dialog',{name:'Refine your search'});
 await filters.getByLabel('City or area').fill('No matching area '+fixtureSuffix);
 await filters.getByRole('button',{name:'Show places',exact:true}).click();
 await venueGrid.getByRole('heading',{name:'No places match that search'}).waitFor();
 await click(customer,'Reset filters');
 await place.waitFor();
 pass('Customer search uses published catalogue matches; List and Map are distinct; filter drafts cancel with Escape and restore focus');

 const themeName=(mode)=>new RegExp(mode,'i');
 async function changeTheme(mode) {
  await home.getByRole('button',{name:'Profile',exact:true}).click();
  await click(customer,'Settings');
  await button(customer,themeName(mode)).click();
  await home.getByRole('button',{name:'Home',exact:true}).click();
  await customer.waitForFunction(expected=>document.documentElement.dataset.dark===String(expected),mode==='Dark');
 }
 async function verifyWidths(mode){
  await changeTheme(mode);
  await customer.reload();
  await place.waitFor();
  assert.equal(await customer.locator('html').getAttribute('data-dark'),mode==='Dark'?'true':'false');
  for(const width of [320,390,768,1440]){
   await customer.setViewportSize({width,height:880});
   const layout=await venueGrid.evaluate(el=>({
    cols:getComputedStyle(el).gridTemplateColumns.split(' ').filter(Boolean).length,
    fill:getComputedStyle(el.closest('main')).backgroundColor,
    fits:document.documentElement.scrollWidth<=innerWidth+1
   }));
   assert.deepEqual(layout,{cols:width>=1100?3:width>=600?2:1,fill:mode==='Dark'?'rgb(19, 17, 20)':'rgb(247, 245, 245)',fits:true});
   await home.getByRole('button',{name:'Home',exact:true}).waitFor();
   assert.equal(await home.getByRole('button',{name:'Home',exact:true}).getAttribute('aria-current'),'page');
   const planning=customer.locator('.customer-planning');
   await planning.locator('summary').click();
   await planning.getByRole('button',{name:'Plan for me',exact:true}).waitFor();
   assert.equal(await planning.evaluate(el=>{
    const nav=document.querySelector('.customer-live-nav').getBoundingClientRect();
    return getComputedStyle(el).position==='fixed' && [...el.querySelectorAll('summary,button')].every(control=>{
      const rect=control.getBoundingClientRect();
      return rect.right<=nav.left||rect.left>=nav.right||rect.bottom<=nav.top||rect.top>=nav.bottom;
    });
   }),true);
   await planning.locator('summary').click();
   assert.equal(await planning.getByRole('button',{name:'Plan for me',exact:true}).isVisible(),false);
   if(output&&[320,1440].includes(width))await customer.screenshot({path:join(output,`customer-polish-${mode.toLowerCase()}-${width}.png`)});
   await home.getByRole('button',{name:'Bookings',exact:true}).click();
   const statuses=customer.getByRole('group',{name:'Booking and order status'});
   await statuses.getByRole('button',{name:'Upcoming',pressed:true}).waitFor();
   await customer.getByRole('heading',{name:'No upcoming bookings or tickets',exact:true}).waitFor();
   assert.equal(await statuses.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   await statuses.getByRole('button',{name:'Orders',exact:true}).click();
   await customer.getByRole('heading',{name:'No orders yet',exact:true}).waitFor();
   await home.getByRole('button',{name:'Wishlist',exact:true}).click();
   await customer.getByRole('heading',{name:'Nothing saved yet'}).waitFor();
   assert.equal(await customer.locator('html').evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   await home.getByRole('button',{name:'Home',exact:true}).click();
   await place.waitFor();
  }
 }
 await verifyWidths('Dark');
 await verifyWidths('Light');
 await customer.setViewportSize({width:390,height:850});
 pass('light and dark persist across reloads; discovery, bookings and wishlist fit 320, 390, 768 and 1440 px');

 const guest=await browser.newPage({viewport:{width:390,height:850},reducedMotion:'reduce'});
 await guest.goto(origin);
 const search=guest.getByPlaceholder('Restaurant, event or neighbourhood');
 await search.fill(fixtureName);
 await click(guest,'Explore Lagos');
 await guest.getByRole('heading',{name:/Results for/}).waitFor();
 await button(guest,new RegExp(fixtureName)).waitFor();
 await button(guest,new RegExp(fixtureName)).scrollIntoViewIfNeeded();
 await guest.waitForFunction(src=>[...document.images].some(image=>image.getAttribute('src')===src&&image.complete&&image.naturalWidth>0),coverWebPath);
 assert.equal(new URL(guest.url()).pathname,'/');
 pass('signed-out and signed-in discovery both render the published venue cover');
 await search.fill('no-matching-venue-'+fixtureSuffix);
 await click(guest,'Explore Lagos');
 await guest.getByText('No matching experiences',{exact:true}).waitFor();
 await click(guest,'Clear search');
 await button(guest,new RegExp(fixtureName)).waitFor();
 await guest.goto(origin+'/#planForMe');
 await guest.waitForURL(url=>url.pathname==='/login',{waitUntil:'domcontentloaded'});
 await guest.close();
 pass('public discovery uses the guest query, distinguishes no matches, and clears without signing in');
 await api(owner,scope+'/presentation',{method:'PATCH',data:{section:'cover',value:''}});
 const afterRemoval=await api(customer,'discovery/venues?q='+encodeURIComponent(fixtureName));
 assert.equal(afterRemoval.items[0].cover,null);
 assert.equal((await customer.request.get(origin+coverWebPath)).status(),404);
 await customer.reload();
 await place.waitFor();
 assert.equal(await venueGrid.getByRole('article').filter({hasText:fixtureName}).locator('img').count(),0);
 pass('removing the cover restores the branded fallback without a broken image');

 await show(customer,'offering/'+product.id);
 await mutation(customer,'customer/wishlist/'+product.id,'PUT',()=>click(customer,'Save to wishlist'));
 await show(customer,'wishlist');
 await button(customer,'Market Rice Bowl').waitFor();
 const removed=customer.waitForResponse(r=>r.url().endsWith('/customer/wishlist/'+product.id)&&r.request().method()==='DELETE');
 await button(customer,/Remove.*Market Rice Bowl/).click();
 assert.ok((await removed).ok());
 assert.equal((await api(customer,'customer/wishlist')).items.length,0);
 pass('customer saved and removed a published item from the wishlist');

 await show(customer,'reservation/'+service.id);
 const progress=customer.getByRole('list',{name:'Reservation progress'});
 assert.match(await progress.locator('[aria-current=step]').innerText(),/Date and Time/);
 const x=await progress.getByRole('listitem').evaluateAll(items=>items.map(item=>item.getBoundingClientRect().x));
 assert.ok(x.length===4&&x.every((left,i)=>!i||left-x[i-1]>55),'Reservation steps should span the phone layout');
 await button(customer,'Previous month').click();
 await customer.getByText(/No dates available this month/).waitFor();
 assert.ok(await button(customer,/Review reservation/).isDisabled());
 if(output)await customer.screenshot({path:join(output,'reservation-no-dates-mobile.png'),fullPage:true});
 await click(customer,'Go to an available date');
 assert.ok(await button(customer,/Review reservation/).isEnabled());
 pass('phone reservation explains an empty month, shows aligned steps, and returns to an available date');
 await click(customer,/Review reservation/);
 await customer.waitForURL('**#checkout/'+service.id);
 await customer.getByText('Free reservation · No payment required',{exact:true}).waitFor();
 const free=await mutation(customer,'customer/reservations','POST',()=>click(customer,/Reserve a place/));
 assert.equal(free.status,'confirmed');
 let customerBookings=await api(customer,'customer/reservations');
 assert.ok(customerBookings.items.some(row=>row.id===free.id));
 assert.ok((await api(owner,scope+'/reservations')).some(row=>row.id===free.id));
 assert.equal((await api(customer,`discovery/offerings/${service.id}/availability`)).items[0].remaining,5);
 pass('free reservation confirmed in both accounts and decremented capacity');

 await show(customer,'reservation/'+table.id);
 await click(customer,/Review reservation/);
 const paid=await mutation(customer,'customer/paid-holds','POST',()=>click(customer,/Hold a place/));
 assert.equal(paid.amountMinor,'250000');
 const pay=await mutation(customer,`customer/payments/${paid.paymentIntentId}/checkout`,'POST',()=>click(customer,/Pay now/));
 assert.equal(pay.status,'succeeded');
 await customer.getByText(/Payment confirmed\. View your/).waitFor();
 assert.equal((await api(customer,`customer/payments/${paid.paymentIntentId}/receipt`)).data.content.includes('simulated payment'),true);
 assert.equal((await api(customer,'customer/paid-holds')).items.find(x=>x.id===paid.id).status,'confirmed');
 const paidBooking=(await api(customer,'customer/reservations')).items.find(x=>x.availabilityId===paid.availabilityId);
 assert.ok(paidBooking);
 assert.ok((await api(owner,scope+'/reservations')).some(row=>row.id===paidBooking.id));
 pass('customer paid for a table reservation in simulation; server confirmed payment, reservation and receipt');

 await show(customer,'offering/'+product.id);
 await click(customer,'Save item to cart');
 await customer.getByRole('heading',{name:'My Cart',exact:true}).waitFor();
 const cart=(await api(customer,'customer/cart')).data;
 const order=await mutation(customer,`customer/cart/${cart.revision}/orders`,'POST',()=>click(customer,/^Place order ·/));
 assert.equal(order.totalMinor,'350000');
 await customer.getByText(new RegExp('Order #'+order.id+' placed')).waitFor();
 await click(owner,'Orders');
 const card=(id)=>owner.getByRole('article').filter({hasText:'ORD#'+id.slice(0,12)});
 const waiting=card(order.id);
 await waiting.getByText('Payment pending · Wait for confirmation',{exact:true}).waitFor();
 assert.equal(await waiting.getByRole('button',{name:'Accept',exact:true}).isEnabled(),false);
 assert.equal((await api(owner,scope+'/orders')).find(row=>row.id===order.id).payment_state,'pending');
 await waiting.getByRole('button',{name:'View details',exact:true}).click();
 assert.equal(await waiting.getByRole('button',{name:'Cancel order',exact:true}).isEnabled(),true);
 pass('online checkout is shown as unpaid before a payment attempt; merchant can view or cancel, not advance it');
 const prepare=await mutation(customer,`customer/orders/${order.id}/payment-intent`,'POST',()=>click(customer,/^Pay\b/));
 await customer.getByText('Payment confirmed · Simulation',{exact:true}).waitFor();
 assert.equal((await api(customer,`customer/payments/${prepare.paymentIntentId}`)).status,'succeeded');
 await owner.reload();
 for(const [label,state] of [[/^Accept$/i,'accepted'],[/^Start prepar/i,'preparing'],[/^Mark ready$/i,'ready']]){
  await mutation(owner,`${scope}/orders/${order.id}/status`,'PATCH',()=>card(order.id).getByRole('button',{name:label}).click());
  assert.equal((await api(owner,scope+'/orders')).find(x=>x.id===order.id).status,state);
 }
 await show(customer,'myTickets');
 await click(customer,'Orders');
 await click(customer,'Order details →');
 const proof=await mutation(customer,`customer/orders/${order.id}/pickup-code`,'POST',()=>click(customer,'Show pickup code'));
 await card(order.id).getByRole('button',{name:'Verify pickup',exact:true}).click();
 await owner.getByLabel('Customer pickup code',{exact:true}).fill(proof.code);
 await mutation(owner,`${scope}/orders/${order.id}/pickup`,'POST',()=>click(owner,'Verify and complete'));
 assert.equal((await api(customer,`customer/orders/${order.id}`)).status,'fulfilled');
 pass('paid cart order reached owner inbox, completed preparation, and verified pickup with customer-issued code');

 await click(owner,'Add order manually');
 const manual=owner.locator('.counter-sale form');
 await manual.getByLabel('Customer name (optional)').fill('Local walk-in fixture');
 await manual.locator('summary').click();
 await manual.getByRole('spinbutton',{name:/Market Rice Bowl/}).fill('1');
 const counter=await mutation(owner,scope+'/orders','POST',()=>manual.getByRole('button',{name:'Add order',exact:true}).click());
 for(const [label,state] of [[/^Accept$/i,'accepted'],[/^Start prepar/i,'preparing'],[/^Mark ready$/i,'ready'],[/^Complete$/i,'fulfilled']]){
  await mutation(owner,`${scope}/orders/${counter.id}/status`,'PATCH',()=>card(counter.id).getByRole('button',{name:label}).click());
 }
 await click(owner,/^Completed \d+$/);
 assert.equal((await api(owner,scope+'/orders')).find(row=>row.id===counter.id).status,'fulfilled');
 pass('merchant-created walk-in can still complete without an online payment');

 await check('event quantity and paid tickets',async()=>{
  await click(owner,'Menu');
  await click(owner,'+ Add Menu Item');
  const form=owner.getByRole('dialog');
  await form.getByLabel('Name',{exact:true}).fill('Marketplace Concert');
  await form.getByLabel('Category',{exact:true}).selectOption('Mains');
  await form.locator('select[name=kind]').selectOption('event');
  await form.getByLabel('Available to customers',{exact:true}).uncheck();
  await form.getByLabel('Price (NGN)',{exact:true}).fill('4500');
  const event=await mutation(owner,scope+'/menu','POST',()=>click(owner,'Save Item'));
  assert.equal(event.published,false);
  await api(customer,`discovery/offerings/${event.id}`,{expect:404});
  await api(owner,`${scope}/events/${event.id}`,{method:'PATCH',data:{startsAt:future(52).toISOString(),endsAt:future(55).toISOString(),maxGuests:20}});
  await api(owner,`${scope}/events/${event.id}/inventory`,{method:'POST',data:{capacity:10}});
  await mutation(owner,`${scope}/catalogue/${event.id}`,'PATCH',()=>owner.getByRole('switch',{name:'Publication of Marketplace Concert'}).click());
  await show(customer,'eventDetail/'+event.id);
  await click(customer,'Get tickets');
  await customer.waitForURL('**#checkout/'+event.id);
  await click(customer,/Increase (guests|tickets)/);
  assert.ok(customer.url().endsWith('#checkout/'+event.id),'Increasing ticket quantity redirected to '+customer.url());
  const hold=await mutation(customer,'customer/paid-holds','POST',()=>click(customer,/Hold a place/));
  assert.equal(hold.quantity,2);
  assert.equal(hold.amountMinor,'900000');
  await mutation(customer,`customer/payments/${hold.paymentIntentId}/checkout`,'POST',()=>click(customer,/Pay now/));
  assert.equal((await api(customer,'customer/tickets')).items.filter(x=>x.holdId===hold.id).length,2);
  assert.equal((await api(customer,`discovery/events/${event.id}/availability`)).data.remaining,8);
  pass('unpublished event was private; owner configured and published it; customer bought two tickets and inventory fell by two');
 });
 await check('package guest limits and paid booking',async()=>{
  await click(owner,'Menu');
  await click(owner,'+ Add Menu Item');
  const form=owner.getByRole('dialog');
  await form.getByLabel('Name',{exact:true}).fill('Dinner Experience');
  await form.getByLabel('Category',{exact:true}).selectOption('Mains');
  await form.locator('select[name=kind]').selectOption('package');
  await form.getByLabel('Available to customers',{exact:true}).uncheck();
  await form.getByLabel('Price (NGN)',{exact:true}).fill('5000');
  const pack=await mutation(owner,scope+'/menu','POST',()=>click(owner,'Save Item'));
  await api(owner,`${scope}/packages/${pack.id}`,{method:'PATCH',data:{components:[{catalogueId:service.id,quantity:1}]}});
  await api(owner,`${scope}/packages/${pack.id}/public-options`,{method:'PUT',data:{pricingModel:'per_group',minGuests:2,maxGuests:4,addOns:[]}});
  await mutation(owner,`${scope}/catalogue/${pack.id}`,'PATCH',()=>owner.getByRole('switch',{name:'Publication of Dinner Experience'}).click());
  await api(owner,scope+'/availability',{method:'POST',data:{catalogueId:pack.id,startsAt:serviceSlot.starts_at,endsAt:serviceSlot.ends_at,capacity:5}});
  await show(customer,'reservation/'+pack.id);
  const party=customer.getByLabel('Number of guests',{exact:true});
  await party.waitFor();
  assert.equal(await party.inputValue(),'2','Package should default to its configured minimum');
  assert.deepEqual(await party.locator('option').evaluateAll(options=>options.map(x=>x.value)),['2','3','4']);
  await click(customer,/Review reservation/);
  const hold=await mutation(customer,'customer/paid-holds','POST',()=>click(customer,/Hold a place/));
  assert.equal(hold.amountMinor,'500000');
  assert.equal(hold.quantity,2);
  await mutation(customer,`customer/payments/${hold.paymentIntentId}/checkout`,'POST',()=>click(customer,/Pay now/));
  assert.equal((await api(customer,'customer/paid-holds')).items.find(x=>x.id===hold.id).status,'confirmed');
  pass('customer booked a published per-group package at approved guest limits and group price');
 });
 await check('one-off slot dates and channel visibility',async()=>{
  await click(owner,'Reservations');
  await more.locator(':scope > summary').click();
  const select=more.getByLabel('Published service or package',{exact:true});
  await select.selectOption(service.id);
  await more.getByLabel('Start (Lagos time)',{exact:true}).fill(lagos(future(-8)));
  await more.getByLabel('End (Lagos time)',{exact:true}).fill(lagos(future(-7)));
  await more.getByLabel('Capacity',{exact:true}).fill('4');
  await more.getByRole('button',{name:'Save changes',exact:true}).click();
  await more.getByText('Choose a start time in the future.',{exact:true}).waitFor({timeout:3500});
  const slotInput={catalogueId:service.id,startsAt:future(-8).toISOString(),endsAt:future(-7).toISOString(),capacity:4};
  assert.equal((await api(owner,scope+'/availability',{method:'POST',data:slotInput,expect:400})).message,'Choose a start time in the future.');
  assert.match((await api(owner,scope+'/availability',{method:'POST',data:{...slotInput,startsAt:serviceSlot.starts_at,endsAt:serviceSlot.ends_at},expect:409})).message,/overlaps an existing slot/);
  await api(owner,scope+'/services',{method:'PATCH',data:{key:'service',enabled:false}});
  await api(customer,'discovery/offerings/'+service.id,{expect:404});
  assert.ok((await api(customer,'customer/reservations')).items.some(x=>x.id===free.id));
  await api(owner,scope+'/services',{method:'PATCH',data:{key:'service',enabled:true}});
  await api(customer,'discovery/offerings/'+service.id);
  pass('past slot is rejected; pausing hides the service and preserves previous bookings; re-enabling restores visibility');
 });
 await api(customer,scope+'/orders',{expect:403});
 pass('customer account was denied access to merchant order data');
 assert.deepEqual(failures,[]);
 assert.deepEqual(errors,[]);
 }catch(e){
  for(const [name,p] of [['owner',owner],['customer',customer]]){
   console.log(name,p.url(),(await p.locator('body').innerText()).slice(0,1400));
   if(output)await p.screenshot({path:join(output,'failure-'+name+'.png')});
  }
  throw e;
 }finally{
  await browser.close();
  await sql.end();
 }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
