// Run against a local production build with FAJI_API_URL=http://127.0.0.1:4188.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const origin = 'http://127.0.0.1:3003';
const output = process.env.WEB_EVIDENCE_DIR;
if (output) await mkdir(output, { recursive: true });
let count = 1,
  locations = 1,
  role = 'owner';
const names = ['Shiro Lagos', 'Shiro Market', 'Shiro Beauty'];
const statuses = ['approved', 'approved', 'pending'];
const homeRefreshOnly=process.env.WEB_HOME_REFRESH_ONLY==='1';
const homeStaleOnly=process.env.WEB_HOME_STALE_ONLY==='1';
const homeFailures=new Map();
const floatingNavOnly=process.env.WEB_FLOATING_NAV_ONLY==='1';
const v2Only=process.env.WEB_V2_ONLY==='1';
let homeRevision=0, homeOverviewReads=0;
const localizationOnly=process.env.WEB_LOCALIZATION_ONLY==='1';
const brandOnly=localizationOnly||process.env.WEB_BRAND_ONLY==='1';
let orderStatusWrites=0;
const memberships = () =>
  names.slice(0, count).map((name, i) => ({
    resourceId: i===1&&submissions ? onboardingId : 'biz' + i,
    role,
    status: statuses[i],
    resourceType: 'business',
  }));
let uploads = 0, submissions = 0, branchPending = false, archived = false;
const onboardingId = '39b54390-c615-4ab0-85d9-0b925742e013';
const reservationItems = [];
const v2Events=[{id:'event-fixture',kind:'event',published:true,active:true,name:'Reference Event',price_minor:'1200000',currency:'NGN',menu_category:'Events'}];
const v2Config=new Map([['event-fixture',{starts_at:'2030-01-02T12:00:00Z',ends_at:'2030-01-02T15:00:00Z',max_guests:40}]]);
const v2Inventory=new Map();
let v2ScheduleWrites=0;
let slotRequest, calendarRequest, calendarRequests = 0;
const api = createServer(async (req, res) => {
  const path = req.url.split('?')[0],
    i = path.includes(onboardingId) ? 1 : Number(path.match(/biz(\d)/)?.[1] ?? 0);
  const id = i===1&&submissions ? onboardingId : 'biz' + i;
  let body = [];
  if(homeStaleOnly) {
    const end=path.split('/').at(-1);
    const failure=homeFailures.get(path)??homeFailures.get(end);
    if(failure){
      res.writeHead(failure,{'content-type':'application/json'});
      res.end(JSON.stringify({message:'Local fixture read rejected'}));return;
    }
    if(path.endsWith('/orders')){
      const orderID=path.includes('/biz01/')?'LEKKI001':i===1?'MARKET01':'ISLAND01';
      body=[{id:orderID+'-fixture',status:'placed',total_minor:'750000',currency:'NGN'}];
    }
  }
  if (path.endsWith('/auth/me'))
    body = {
      accountType: 'business',
      subject: 'demo',
      memberships: memberships(),
      roles: [],
    };
  if (path.endsWith('/workspace'))
    body = { id, display_name: names[i], status: statuses[i] };
  if (path.endsWith('/branches/located')) { locations++; branchPending=true; body={id:id+'1'}; }
  if (path.endsWith('/branches')) {
    body = ['Victoria Island', 'Lekki']
      .slice(0, i === 0 ? locations : i === 1 ? 1 : 0)
      .map((name, n) => ({
        id: id + n,
        name,
        business_id: id,
        active: !(i===0&&n===1&&branchPending),
        location_required: i===0&&n===1&&branchPending,
        address: i===0&&n===1&&branchPending ? null : name + ', Lagos',
      }));
    if (req.method === 'POST') {
      locations++;
      body = { id: id + '1' };
    }
  }
  if (path.endsWith('/location')) {
    const proposal = {id:'pending-location',revision:1,status:'pending',proposed:{address:'Lekki, Lagos'}};
    body = { approved: {}, proposal, history: [proposal] };
  }
  if (path.endsWith('/catalogue') && process.env.WEB_QA_ONLY==='1')
    body = archived ? [] : [{id:'fixture-menu',name:'Fixture meal',kind:'product',menu_category:'Mains',price_minor:'10000',published:false}];
  if (process.env.WEB_RESERVATION_ONLY === '1') {
    if (path.endsWith('/catalogue')) body = reservationItems;
    if (req.method === 'POST' && /\/(menu|availability|reservation-calendar)$/.test(path)) {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      const input = JSON.parse(raw);
      if (path.endsWith('/menu')) {
        body = {id:'fixture-service', published:input.published};
        reservationItems.push({...body, name:input.name, kind:input.kind});
      }
      if (path.endsWith('/availability')) {
        slotRequest = input;
        body = {id:'fixture-slot'};
      }
      if (path.endsWith('/reservation-calendar')) {
        calendarRequest = input;
        calendarRequests++;
        if (calendarRequests === 1) {
          res.statusCode = 409;
          body = {error:{message:'Capacity is below seats already booked or held'}};
        } else body = {id:'fixture-calendar'};
      }
    }
  }
  if(v2Only&&path.endsWith('/catalogue'))body=i===1?v2Events:[{id:'menu-fixture',kind:'product',published:true,active:true,name:'Fixture Meal',price_minor:'650000',currency:'NGN'}];
  if(v2Only&&i===0&&path.endsWith('/reservations'))body=[{id:'reservation-v2',status:'confirmed',guest_name:'Ada Test',availability_id:'fixture-slot',guests:3,paid:true,total_minor:'1950000',currency:'NGN'}];
  if(v2Only&&path.endsWith('/menu')&&req.method==='POST'&&i===1){
    let raw='';for await(const chunk of req)raw+=chunk;const input=JSON.parse(raw);
    const event={id:input.id??'event-created',kind:input.kind,published:input.published,active:true,name:input.name,price_minor:String(input.priceMinor),currency:'NGN',menu_category:input.category,description:input.description};
    const at=v2Events.findIndex(row=>row.id===event.id);if(at>=0)v2Events[at]=event;else v2Events.push(event);body={id:event.id};
  }
  if(v2Only&&/\/events\/event-(fixture|created)$/.test(path)){
    const eventId=path.split('/').at(-1);
    if(req.method==='PATCH'){let raw='';for await(const chunk of req)raw+=chunk;const input=JSON.parse(raw);v2ScheduleWrites++;body={starts_at:input.startsAt,ends_at:input.endsAt,max_guests:input.maxGuests};v2Config.set(eventId,body);}
    else if(v2Config.has(eventId))body=v2Config.get(eventId);
    else{res.statusCode=404;body={message:'Event configuration unavailable'};}
  }
  if(v2Only&&/\/events\/event-(fixture|created)\/inventory$/.test(path)&&req.method==='POST'){let raw='';for await(const chunk of req)raw+=chunk;const input=JSON.parse(raw);v2Inventory.set(path.split('/').at(-2),input.capacity);body={capacity:input.capacity,issued:0,held:0};}

  if (path.endsWith('/media')) body = {data:{items:[]}};
  if (path.endsWith('/catalogue/fixture-menu') && req.method==='PATCH') {
    archived = true;
    body = {id:'fixture-menu',active:false,published:false};
  }
  if (path.endsWith('/overview')) {
    homeOverviewReads++;
    body = {
      branches: locations,
      orders: (homeStaleOnly&&i===1?70:2)+homeRevision,
      reservations: 3,
      catalogue_items: 4,
      fulfilled_order_total_minor: '14000000',
      health_score: 91,
      review_count: 27,
      customer_rating: 4.8,
    };
    }
  if(brandOnly&&path.endsWith('/orders'))body=[
    {id:'qa-pending-order',status:'placed',payment_state:'pending',pickup_required:true,total_minor:'750000',currency:'NGN',items:[{name:'Payment pending test order',quantity:1,unit_price_minor:'750000'}]},
    {id:'qa-paid-order',status:'placed',payment_state:'simulated_paid',pickup_required:true,total_minor:'750000',currency:'NGN',items:[{name:'Paid test order',quantity:1,unit_price_minor:'750000'}]},
    {id:'qa-counter-order',status:'placed',payment_state:null,total_minor:'750000',currency:'NGN',items:[{name:'Counter sale test order',quantity:1,unit_price_minor:'750000'}]},
    {id:'qa-unpaid-ready',status:'ready',payment_state:'pending',pickup_required:true,total_minor:'750000',currency:'NGN',items:[{name:'Unpaid ready order',quantity:1,unit_price_minor:'750000'}]},
    {id:'qa-paid-ready',status:'ready',payment_state:'paid',pickup_required:true,total_minor:'750000',currency:'NGN',items:[{name:'Paid ready order',quantity:1,unit_price_minor:'750000'}]},
    {id:'qa-preparing-order',status:'accepted',payment_state:'simulated_paid',pickup_required:true,total_minor:'750000',currency:'NGN',items:[{name:'Accepted paid order',quantity:1,unit_price_minor:'750000'}]},
  ];
  if(brandOnly&&req.method==='PATCH'&&/\/orders\/[^/]+\/status$/.test(path)){orderStatusWrites++;body={status:'accepted'};}
  if ((brandOnly||floatingNavOnly||v2Only)&&path.endsWith('/services')) body={name:names[i],paused:[],requested:[],merchant_delivery:false,listings:v2Only?(i===1?{event:1}:{service:1,product:1}):{},bookings:0,orders:0,tickets:0,packages:0,rides:0,extras:0};
  if(path.endsWith('/settlement-summary'))body={recipient:false,eligibleMinor:'2250000',environment:'simulated'};
  if(path.endsWith('/support'))body={data:{items:[],nextOffset:null}};
  if (path.endsWith('/finance'))
    body = {
      payableMinor: homeStaleOnly&&i===1?'675000':'32000000',
      recoveryDebtMinor: '0',
      payments: [],
      batches: [],
    };
  if (path.endsWith('/availability') && req.method === 'GET') body = [{ id: 'fixture-slot', catalogue_id: 'fixture-service', starts_at: new Date(Date.now()+86400000).toISOString(), ends_at: new Date(Date.now()+90000000).toISOString(), active: true, capacity: 12, reserved: 8 }];
  if (path.endsWith('/onboarding') && req.method === 'POST') {
    count = 2;
    submissions++;
    statuses[1] = 'pending';
    body = { id: onboardingId };
  }
  if (path.endsWith('/'+onboardingId+'/verification-documents') && req.method === 'POST') {
    uploads++;
    body = { data: {} };
  }
  if (path.endsWith('/draft/current'))
    body = {
      data: {
        data: {
          step: 6,
          businessName: 'Shiro Market',
          fields: JSON.stringify({
            category: 'restaurant',
            services: ['reservations'],
            scale: 'small',
            fullName: 'Example Owner',
            email: 'owner@example.test',
            phone: '+2348012345678',
            bizAddr: 'Lagos',
            city: 'Lagos',
            lga: 'Lekki',
            latitude: 6.45,
            longitude: 3.35,
            idType: 'business_registration',
          }),
        },
        revision: 0,
      },
    };
  if (path.endsWith('/location-search'))
    body = [{address:'Lekki, Lagos',city:'Lagos',area:'Lekki',latitude:6.52,longitude:3.34}];
  if (path.endsWith('/kyc')) body = { data: { status: 'verified' } };
  if (path.endsWith('/unread-count')) body = { data: { unread: 1 } };
  if (path.endsWith('/notifications'))
    body = { data: { items: [], nextOffset: null } };
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(body));
}).listen(4188, '127.0.0.1');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--no-sandbox'],
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', message => { if (message.type() === 'error') console.error('BROWSER ERROR:', message.text()); });
page.setDefaultTimeout(Number(process.env.WEB_TEST_TIMEOUT_MS ?? 5000));
await page
  .context()
  .addCookies([
    { name: 'better-auth.session_token', value: 'fixture', url: origin },
  ]);
const button = (name) => page.getByRole('button', { name, exact: true });
const openAccountLocations=async()=>{await page.locator('.merchant-nav button').last().click();await page.locator('.v2-account-locations button').first().click();};
const openAccountOperation=async(name)=>{await openAccountLocations();const settings=page.locator('.v2-account-links button[data-account-action=settings]');if(await settings.count())await settings.click();await button(name).first().click();};
const click = async (name) => {
 if(name==='My account'){await page.locator('.merchant-nav button').last().click();return;}
 if(name==='Finance'){const finance=page.locator('.merchant-nav').getByRole('button',{name:'Earnings',exact:true});if(await finance.count()){await finance.click();return;}}
 const target=button(name);
 if(await target.count()===1){await target.click();return;}
 if(name==='Business Management'){await openAccountLocations();await button(name).click();return;}
 if(name==='Bank and payout'){await page.locator('.merchant-nav').getByRole('button',{name:'Earnings',exact:true}).click();return;}
 if(['Orders','Services','Events','Reports','Packages','Business settings'].includes(name)){await openAccountLocations();const direct=button(name);if(await direct.count()===1){await direct.click();return;}await button('Business settings').click();await button(name).click();return;}
 await target.first().click();
};
const wait = (name) => page.getByText(name, { exact: true }).first().waitFor();
const waitHeaderStatus = (status) =>
  page.locator('.merchant-branch-status').filter({ hasText: new RegExp('^'+status+'$') }).waitFor();
async function capture(name) {
  await page.waitForTimeout(680);
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
    name,
  );
  const account = page.locator('.v2-account-grid');
  if(await account.count()){
    const box=await account.boundingBox();
    const title=await page.locator('.merchant-page-heading').boundingBox();
    assert.ok(Math.abs(box.x-title.x)<2,name+' account title alignment');
    const columns=account.locator(':scope > .v2-account-column');
    const first=await columns.first().boundingBox(), second=await columns.last().boundingBox();
    assert.ok(page.viewportSize().width>=760?second.x>=first.x+first.width-1:second.y>=first.y+first.height-1,name+' account layout');
  }else{
    const list=page.locator('.content > .workspace-list').first();
    if(await list.count()){
      const box=await list.boundingBox(),title=await page.locator('.merchant-page-heading').boundingBox(),width=page.viewportSize().width;
      assert.ok(Math.abs(2*box.x+box.width-width)<2,name+' centered');
      assert.ok(Math.abs(box.x-title.x)<2,name+' title alignment');
    }
  }
  if (output)
    await page.screenshot({
      path: output + '/' + name + '.png',
      fullPage: false,
    });
}
async function load() {
  await page.goto(origin + '/dashboard');
  if (!count) await wait('Set up your business');
  if (count){
    const choice=page.getByRole('heading',{name:'Which business?',exact:true});
    await choice.or(page.locator('.merchant-topbar')).waitFor();
    if(await choice.isVisible())await page.locator('.v2-business-choice-row').filter({hasText:'Shiro Lagos'}).click();
    await waitHeaderStatus('Open For Business');
  }
}
async function state(business, branch) {
  assert.equal(await button('Switch business').count(), Number(business));
  assert.equal(await button('Select branch').count(), Number(branch));
}
async function reservationRegression() {
  // Regression: duplicate sibling keys previously left orphaned setup panels on Home.
  for (let cycle = 0; cycle < 4; cycle++) {
    await click('Reservations');
    await page.getByRole('button',{name:'All reservations',exact:true}).click();
    assert.equal(await page.locator('.table-calendar,.additional-availability,.v2-calendar-setup').count(),0);
    await click('Services');
    const panel = page.locator('.table-calendar');
    await panel.waitFor();
    assert.equal(await panel.count(), 1, 'single reservation setup panel');
    const heading = panel.locator('summary');
    if (!(await panel.evaluate(node => node.open))) await heading.click();
    await panel.getByLabel('Reservation name').fill('Draft seating');
    await panel.getByRole('button', { name: 'Add special date' }).click();
    assert.equal(await panel.getByLabel('Reservation name').inputValue(), 'Draft seating');
    assert.equal(await panel.count(), 1);
    await heading.click();
    assert.equal(await panel.evaluate(node => node.open), false);
    await click('Home');
    assert.equal(await page.locator('.table-calendar').count(), 0, 'no orphan panel on Dashboard');
  }
}
async function reservationPublishing() {
  await page.setViewportSize({width:390,height:900});
  count = 2;
  await page.goto(origin + '/dashboard');
  await waitHeaderStatus('Open For Business');
  const switcher = button('Switch business');
  await switcher.waitFor();
  assert.equal(await switcher.innerText(), 'Shiro Lagos');
  const chevron = await switcher.evaluate(element => {
    const style = getComputedStyle(element, '::after');
    return {width: style.width, color: style.color, labelColor: getComputedStyle(element).color};
  });
  assert.equal(chevron.width, '6px');
  assert.notEqual(chevron.color, chevron.labelColor);
  await switcher.click();
  await page.locator('.workspace-row').filter({hasText:'Shiro Market'}).waitFor();
  count = 1;
  statuses[0] = 'rejected';
  await page.goto(origin + '/dashboard');
  await waitHeaderStatus('Verification rejected');
  statuses[0] = 'pending';
  await page.goto(origin + '/dashboard');
  await waitHeaderStatus('Under review');
  await click('My account');
  await page.getByRole('button',{name:/Dark mode/}).click();
  await click('Services');
  const additional = page.locator('.additional-availability');
  await additional.locator(':scope > summary').click();
  const card = additional.locator('.faji-card').first();
  await card.waitFor();
  assert.equal(await card.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(25, 25, 25)');

  statuses[0] = 'approved';
  await load();
  if (await additional.count() === 0) await click('Services');
  await additional.locator(':scope > summary').click();
  await wait('This branch has no published services or packages yet.');
  assert.equal(await button('Save changes').isDisabled(),true);
  const search = additional.getByLabel('Search or enter an item name');
  await search.fill('Sunday brunch');
  await click('Create a service or package');
  const dialog = page.getByRole('dialog');
  assert.equal(await dialog.getByLabel('Name',{exact:true}).inputValue(),'Sunday brunch');
  await dialog.getByLabel('Price (NGN)',{exact:true}).fill('5000');
  await click('Publish item');
  const picker = additional.getByLabel('Published service or package');
  await picker.waitFor();
  assert.equal(await picker.inputValue(),'fixture-service');
  assert.equal(reservationItems[0].published,true);
  assert.equal(await picker.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(25, 25, 25)');
  await search.fill('Lunch');
  await wait('No published items match your search.');
  assert.equal(await button('Save changes').isDisabled(),true);
  await search.fill('BRUNCH');
  assert.equal(await picker.inputValue(),'fixture-service');
  await additional.getByLabel('Start (Lagos time)').fill('2035-01-24T12:00');
  await additional.getByLabel('End (Lagos time)').fill('2035-01-24T11:00');
  await additional.getByLabel('Capacity').fill('30');
  await click('Save changes');
  await wait('Enter an end time after the start time.');
  assert.equal(slotRequest,undefined);
  await additional.getByLabel('End (Lagos time)').fill('2035-01-24T13:00');
  await click('Save changes');
  await wait('Saved by the server.');
  assert.deepEqual(slotRequest,{catalogueId:'fixture-service',capacity:30,
    startsAt:'2035-01-24T11:00:00.000Z',endsAt:'2035-01-24T12:00:00.000Z'});

  const calendar = page.locator('.table-calendar');
  if (!(await calendar.evaluate(el=>el.open))) await calendar.locator('summary').click();
  await calendar.getByLabel('Venue capacity (guests)').fill('4');
  await calendar.getByLabel('Weekday (₦)',{exact:true}).fill('1000');
  await calendar.getByLabel('Guests per seating',{exact:true}).fill('5');
  await calendar.getByRole('button',{name:'Save changes',exact:true}).click();
  await calendar.getByRole('alert').filter({hasText:'Guests per seating cannot exceed venue capacity.'}).waitFor();
  assert.equal(calendarRequests,0);
  await calendar.getByLabel('Guests per seating',{exact:true}).fill('4');
  await calendar.getByRole('button',{name:'Save changes',exact:true}).click();
  await calendar.getByRole('alert').filter({hasText:'Capacity is below seats already booked or held.'}).waitFor();
  await calendar.getByLabel('Venue capacity (guests)').fill('8');
  await calendar.getByRole('button',{name:'Save changes',exact:true}).click();
  await wait('Changes saved.');
  assert.equal(calendarRequest.capacity,8);
  assert.equal(calendarRequest.priceMinor,100000);
  console.log('PASS reservation publishing, typed catalogue creation, Lagos time and pending/approved dark mode');
}
try {
  if (v2Only) {
    count=2;locations=2;
    const nav=page.getByRole('navigation',{name:'Merchant navigation'});
    const heading=page.locator('.merchant-page-heading h1');
    // A fresh multi-business login must not render or fetch a default dashboard.
    await page.setViewportSize({width:320,height:900});
    await page.goto(origin+'/dashboard');
    const picker=page.locator('.v2-business-selector');
    const chooseBusiness=name=>picker.locator('.v2-business-choice-row').filter({hasText:name}).click();
    await picker.locator('.v2-business-choice-row').nth(1).waitFor();
    assert.equal(await picker.getByText('Takes reservations · Verified · 2 branches').count(),1);
    assert.equal(await picker.getByText('Sells tickets · Verified · 1 branch').count(),1);
    assert.equal(await nav.count(),0);
    assert.equal(homeOverviewReads,0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await chooseBusiness('Shiro Lagos');
    await waitHeaderStatus('Open For Business');
    await page.locator('.v2-branch-pills').getByRole('button',{name:'Lekki'}).click();
    await page.locator('.workspace-location').filter({hasText:'Lekki'}).waitFor();
    await page.evaluate(()=>sessionStorage.setItem('fajify:business:choose-on-login','1'));
    const beforeChoice=homeOverviewReads;
    await page.reload();
    await picker.locator('.v2-business-choice-row').nth(1).waitFor();
    assert.equal(homeOverviewReads,beforeChoice);
    assert.equal(await nav.count(),0);
    await page.reload(); // Reloading before the choice does not dismiss it.
    await picker.locator('.v2-business-choice-row').nth(1).waitFor();
    await chooseBusiness('Shiro Market');
    await nav.getByRole('button',{name:'Events',exact:true}).waitFor();
    assert.equal(await button('Select branch').count(),0);
    await page.reload();
    await nav.getByRole('button',{name:'Events',exact:true}).waitFor();
    assert.equal(await picker.count(),0);
    await button('Switch business').click();
    await chooseBusiness('Shiro Lagos');
    await page.locator('.workspace-location').filter({hasText:'Lekki'}).waitFor();
    console.log('PASS V2 new login selection, persisted choice, isolated branch selection and event navigation');
    await page.emulateMedia({reducedMotion:'reduce'});
    for(const width of [320,390,768,1440]){
      await page.setViewportSize({width,height:900});await load();
      await page.locator('.overview-revenue').waitFor();
      assert.deepEqual(await nav.getByRole('button').allTextContents(),['Home','Reservations','Menu','Earnings','Account']);
      for(const theme of ['Dark','Light']){
        await nav.getByRole('button',{name:'Account',exact:true}).click();
        await page.getByRole('button',{name:theme+' mode',exact:true}).click();
        await nav.getByRole('button',{name:'Home',exact:true}).click();
        assert.equal(await page.locator('.merchant-shell').getAttribute('data-theme'),theme.toLowerCase());
        const geometry=await nav.evaluate(el=>{const b=el.getBoundingClientRect();return {width:innerWidth,left:b.left,right:innerWidth-b.right,bottom:innerHeight-b.bottom,direction:getComputedStyle(el).flexDirection,overflow:document.documentElement.scrollWidth>innerWidth};});
        assert.equal(geometry.direction,'row');assert.equal(geometry.overflow,false);assert.ok(Math.abs(geometry.left-geometry.right)<2&&geometry.bottom>=9);
        if(output)await page.screenshot({path:output+'/v2-home-'+theme.toLowerCase()+'-'+width+'.png'});
        for(const label of ['Reservations','Menu','Earnings','Account']){
          await nav.getByRole('button',{name:label,exact:true}).click();
          assert.equal(await nav.getByRole('button',{name:label,exact:true}).getAttribute('aria-current'),'page');
          assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
          if(label==='Reservations'){
            const rows=await page.locator('.v2-calendar-guest').evaluateAll(guests=>guests.map(row=>{const avatar=row.querySelector('.reservation-avatar').getBoundingClientRect(),action=row.querySelector('.v2-calendar-guest-action').getBoundingClientRect(),box=row.getBoundingClientRect();return {inline:Math.abs(avatar.y+avatar.height/2-action.y-action.height/2)<2,inside:action.right<=box.right};}));
            assert.ok(rows.every(row=>row.inline&&row.inside),'calendar check-in stays on the guest row');
          }
          if(label==='Account'){
            const select=page.locator('.v2-setting-row select');await select.waitFor();
            assert.equal(Math.round(await select.evaluate(el=>el.getBoundingClientRect().height)),34,'reference language selector height');
            const previewLabel=page.locator('[data-account-action=store][data-chevron=false] small');
            if(await previewLabel.count())assert.ok(await previewLabel.evaluate(el=>el.getBoundingClientRect().height<=parseFloat(getComputedStyle(el).lineHeight)+1),'store preview label stays on one line');
          }
          if(output&&width===1440)await page.screenshot({path:output+'/v2-'+label.toLowerCase()+'-'+theme.toLowerCase()+'.png'});
        }
        for(const target of ['Orders','Services','Events','Business settings','Notifications']){
          await nav.getByRole('button',{name:'Account',exact:true}).click();
          if(target==='Notifications')await page.locator('.v2-reference-settings').getByRole('button',{name:/Notifications/}).click();else await click(target);
          assert.ok((await heading.textContent()).includes(target));
        }
      }
      console.log('PASS V2 restaurant workspace and navigation at '+width+'px in both themes');
    }
    await nav.getByRole('button',{name:'Home',exact:true}).click();
    await page.getByRole('button',{name:'View business health',exact:false}).click();
    await page.locator('.v2-health-score').getByRole('heading',{name:'Excellent',exact:true}).waitFor();assert.equal(await page.locator('.v2-score-ring strong').innerText(),'91');
    await nav.getByRole('button',{name:'Reservations',exact:true}).click();await page.getByRole('button',{name:'All reservations',exact:true}).click();
    const compactBooking=page.locator('.v2-booking-summary').first();
    await compactBooking.waitFor();
    assert.equal(await compactBooking.locator('.v2-booking-summary-metrics>span').count(),3);
    assert.equal(await compactBooking.locator('.reservation-actions,.v2-booking-money').count(),0);
    assert.ok(await compactBooking.evaluate(el=>el.getBoundingClientRect().height<190));
    await compactBooking.focus();await page.keyboard.press('Enter');
    await page.locator('.v2-booking-money strong').getByText('₦19,500.00',{exact:true}).waitFor();
    await page.getByRole('button',{name:'← Reservations',exact:true}).click();await page.getByRole('button',{name:'All reservations',exact:true}).waitFor();
    await nav.getByRole('button',{name:'Earnings',exact:true}).click();
    await page.getByRole('region',{name:'Ledger payable',exact:true}).getByText('₦320,000',{exact:true}).waitFor();await page.getByRole('region',{name:'Eligible for payout',exact:true}).getByText('Ready to withdraw',{exact:true}).waitFor();await page.getByRole('region',{name:'Eligible for payout',exact:true}).getByText('₦22,500',{exact:true}).waitFor();
    await button('Switch business').click();await page.locator('.workspace-row').filter({hasText:'Shiro Market'}).click();
    await page.locator('.overview-revenue').waitFor();
    await nav.getByRole('button',{name:'Events',exact:true}).waitFor();
    assert.deepEqual(await nav.getByRole('button').allTextContents(),['Home','Events','Earnings','Account']);
    await nav.getByRole('button',{name:'Events',exact:true}).click();
    await page.getByRole('heading',{name:'Reference Event',exact:true}).waitFor();
    await page.getByRole('button',{name:'Open ›',exact:true}).click();
    await page.getByText('Maximum guests: 40',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Edit event',exact:true}).click();
    await page.getByRole('dialog').waitFor();
    await page.getByRole('button',{name:'Close',exact:true}).click();
    await page.getByRole('button',{name:'When and where',exact:false}).first().click();
    const start=page.getByLabel('Event start',{exact:true}),end=page.getByLabel('Event end',{exact:true});
    assert.equal(await start.inputValue(),'2030-01-02T13:00');
    assert.equal(await page.getByRole('button',{name:'Save and continue',exact:true}).isDisabled(),true);await page.getByLabel('Event venue / address',{exact:true}).fill('Synthetic Venue A');await end.fill('2030-01-02T12:00');await page.getByRole('button',{name:'Save and continue',exact:true}).click();
    await page.getByRole('alert').filter({hasText:'Enter a valid schedule'}).waitFor();assert.equal(v2ScheduleWrites,0);
    await end.fill('2030-01-02T17:00');await page.getByLabel('Maximum guests',{exact:true}).fill('55');await page.getByLabel('Event venue / address',{exact:true}).fill('Synthetic Venue A');await page.getByRole('button',{name:'Save and continue',exact:true}).click();
    await page.getByLabel('Ticket capacity',{exact:true}).waitFor();assert.equal(v2Config.get('event-fixture').ends_at,'2030-01-02T16:00:00.000Z');assert.equal(v2Config.get('event-fixture').max_guests,55);
    await page.getByLabel('Ticket capacity',{exact:true}).fill('50');await page.getByRole('button',{name:/Save inventory:/i}).click();await page.getByText('Saved by the server.',{exact:true}).waitFor();assert.equal(v2Inventory.get('event-fixture'),50);
    await page.getByRole('button',{name:'Review event',exact:false}).click();await page.getByText('Maximum guests: 55',{exact:true}).waitFor();
    await page.getByRole('button',{name:'← Events',exact:true}).click();
    await page.getByRole('button',{name:/Create event/}).click();const draft=page.getByRole('dialog');
    await draft.getByLabel('Event name',{exact:true}).fill('V2 draft event');await draft.getByLabel('Price (NGN)',{exact:true}).fill('8500');await draft.getByRole('button',{name:'Save draft and continue',exact:true}).click();await page.getByLabel('Event start',{exact:true}).waitFor();
    assert.equal(v2Events.find(row=>row.id==='event-created').published,false);
    await page.getByLabel('Event start',{exact:true}).fill('2030-02-03T13:00');await page.getByLabel('Event end',{exact:true}).fill('2030-02-03T16:00');await page.getByLabel('Maximum guests',{exact:true}).fill('20');await page.getByLabel('Event venue / address',{exact:true}).fill('Synthetic Venue B');await page.getByRole('button',{name:'Save and continue',exact:true}).click();
    await page.getByLabel('Ticket capacity',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Review event',exact:false}).click();await page.getByText('Maximum guests: 20',{exact:true}).waitFor();
    for(const width of [320,390,768]){
      await page.setViewportSize({width,height:900});for(const mode of ['Dark','Light']){
        await nav.getByRole('button',{name:'Account',exact:true}).click();await page.getByRole('button',{name:mode+' mode',exact:true}).click();await nav.getByRole('button',{name:'Events',exact:true}).click();await page.getByRole('button',{name:/All/}).click();
        await page.locator('.v2-event-card').filter({hasText:'V2 draft event'}).getByRole('button',{name:'Open ›',exact:true}).click();await page.getByText('Maximum guests: 20',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      }
    }
    console.log('PASS V2 event-focused workspace, schedule validation, real contract writes, draft-only creation and compact detail themes');
    assert.deepEqual(errors,[]);
  } else if (floatingNavOnly) {
    const nav=page.getByRole('navigation',{name:'Merchant navigation'});
    const names=['Home','Reservations','Menu','Earnings','Account'];
    await page.emulateMedia({reducedMotion:'reduce'});
    for(const [width,height] of [[320,750],[390,844],[768,850],[1440,900]]) {
      await page.setViewportSize({width,height});
      await load();
      for(const mode of ['Dark','Light']) {
        await click('My account');
        await page.getByRole('button',{name:new RegExp(mode+' mode')}).click();
        await nav.getByRole('button',{name:'Home',exact:true}).click();
        assert.equal(await page.locator('.merchant-shell').getAttribute('data-theme'),mode.toLowerCase());
        assert.deepEqual(await nav.getByRole('button').allTextContents(),names);
        const geometry=await nav.evaluate(el=>{
          const box=el.getBoundingClientRect(),style=getComputedStyle(el);
          return {left:box.left,right:innerWidth-box.right,bottom:innerHeight-box.bottom,
            direction:style.flexDirection,position:style.position,radius:parseFloat(style.borderTopLeftRadius),
            shadow:style.boxShadow,overflow:document.documentElement.scrollWidth>innerWidth,
            targets:[...el.querySelectorAll('button')].map(node=>node.getBoundingClientRect().height)};
        });
        assert.equal(geometry.position,'fixed');
        assert.equal(geometry.overflow,false);
        assert.ok(geometry.radius>=20 && geometry.shadow!=='none',JSON.stringify(geometry));
        assert.ok(geometry.targets.every(height=>height>=44),JSON.stringify(geometry));
        assert.equal(geometry.direction,'row');
        assert.ok(geometry.left>=9 && Math.abs(geometry.left-geometry.right)<1 && geometry.bottom>=9,JSON.stringify(geometry));
        for(const name of names.slice(1)){
          const tab=nav.getByRole('button',{name,exact:true});
          await tab.click();
          assert.equal(await tab.getAttribute('aria-current'),'page');
        }
        const home=nav.getByRole('button',{name:'Home',exact:true});
        await home.focus();
        await page.keyboard.press('Enter');
        assert.equal(await home.getAttribute('aria-current'),'page');
        if(width===390) await capture('floating-business-nav-'+mode.toLowerCase());
      }
    }
    console.log('PASS V2 floating bottom navigation in both themes at every width');
  } else if (homeStaleOnly) {
    count=2;locations=2;
    await page.clock.install();
    await load();
    const ordersTile=page.locator('.overview-metrics button').filter({hasText:'Orders'});
    const stale=page.getByText('Some dashboard data could not be refreshed. Showing the last verified results.',{exact:true});
    const forbidden=page.getByText('Your account does not have permission for this operation.',{exact:true}).first();
    const accountBalance=page.locator('.overview-balances').getByText('₦320,000',{exact:true});
    const overflow=()=>page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
    await ordersTile.getByText('2',{exact:true}).waitFor();
    await accountBalance.waitFor();
    await wait('Order #ISLAND01');
    for(const resource of ['overview','finance','orders'])homeFailures.set(resource,503);
    await page.clock.fastForward(30_000);
    await stale.waitFor();
    await ordersTile.getByText('2',{exact:true}).waitFor();
    await accountBalance.waitFor();
    await wait('Order #ISLAND01');
    await page.setViewportSize({width:320,height:850});
    assert.equal(await overflow(),false,'localized refresh notice should fit narrow Home');
    await click('Retry dashboard refresh');
    await stale.waitFor(); // A repeated failure cannot erase the verified snapshot.
    await wait('Order #ISLAND01');
    homeFailures.clear();homeRevision=1;
    await click('Retry dashboard refresh');
    await ordersTile.getByText('3',{exact:true}).waitFor();
    await stale.waitFor({state:'detached'});

    // With a permission denial the old value must clear and a later temporary outage must not resurrect it.
    homeFailures.set('finance',403);
    await page.clock.fastForward(30_000);
    await forbidden.waitFor();
    await accountBalance.waitFor({state:'detached'});
    homeFailures.set('finance',503);
    await page.clock.fastForward(30_000);
    await page.getByText('The service is currently unavailable. No action has been confirmed.',{exact:true}).first().waitFor();
    assert.equal(await stale.count(),0);
    homeFailures.clear();
    await page.clock.fastForward(30_000);
    await accountBalance.waitFor();

    // A new branch's failed first request cannot inherit old rows.
    homeFailures.set('/api/v1/businesses/biz0/branches/biz01/orders',503);
    await click('Select branch');
    await page.locator('.workspace-row').filter({hasText:'Lekki'}).click();
    await page.locator('.workspace-location').filter({hasText:'Lekki'}).waitFor();
    await page.getByText('The service is currently unavailable. No action has been confirmed.',{exact:true}).first().waitFor();
    assert.equal(await page.getByText('Order #ISLAND01',{exact:true}).count(),0);
    assert.equal(await stale.count(),0);
    homeFailures.clear();
    await page.clock.fastForward(30_000);
    await wait('Order #LEKKI001');

    // A new business cannot inherit business-wide totals or branch rows from the previous selection.
    homeFailures.set('/api/v1/businesses/biz1/overview',503);
    await click('Switch business');
    await page.locator('.workspace-row').filter({hasText:'Shiro Market'}).click();
    await page.getByText('The service is currently unavailable. No action has been confirmed.',{exact:true}).first().waitFor();
    assert.equal(await ordersTile.getByText('3',{exact:true}).count(),0);
    assert.equal(await page.getByText('Order #LEKKI001',{exact:true}).count(),0);
    assert.equal(await stale.count(),0);
    homeFailures.clear();
    await page.clock.fastForward(30_000);
    await ordersTile.getByText('71',{exact:true}).waitFor();
    await wait('Order #MARKET01');

    homeFailures.set('orders',401);
    await page.clock.fastForward(30_000);
    await page.getByRole('link',{name:'Sign in',exact:true}).waitFor();
    assert.equal(await page.locator('.merchant-overview').count(),0,'a lost session must hide all Home snapshots');
    assert.equal(await stale.count(),0);
    console.log('PASS Business Home retains verified metrics only across transient same-scope failures, retries and recovers, clears permission-denied or changed scopes, and hides all values on session loss');
  } else if (homeRefreshOnly) {
    await page.clock.install();
    await load();
    const ordersTile=page.locator('.overview-metrics button').filter({hasText:'Orders'});
    await ordersTile.getByText('2',{exact:true}).waitFor();
    homeRevision=1; // Represents a write by a different client after Home has loaded.
    await page.clock.fastForward(30_000);
    await ordersTile.getByText('3',{exact:true}).waitFor();

    await page.evaluate(()=>{
      Object.defineProperty(document,'hidden',{configurable:true,value:true});
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const beforeForeground=homeOverviewReads;
    homeRevision=2;
    await page.clock.fastForward(30_000);
    assert.equal(homeOverviewReads,beforeForeground,'hidden Home does not poll');
    await page.evaluate(()=>{
      Reflect.deleteProperty(document,'hidden');
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('focus'));
    });
    await ordersTile.getByText('4',{exact:true}).waitFor();
    assert.equal(homeOverviewReads,beforeForeground+1,'foreground events coalesce');

    await click('Menu');
    const beforeLeaving=homeOverviewReads;
    await page.clock.fastForward(30_000);
    assert.equal(homeOverviewReads,beforeLeaving,'inactive Home does not poll');
    await click('Home');
    await ordersTile.getByText('4',{exact:true}).waitFor();
    console.log('PASS Business Home observes cross-client changes, pauses when hidden or inactive and coalesces foreground refresh');
  } else if (brandOnly) {
    count=2;
    locations=2;
    await page.emulateMedia({reducedMotion:'reduce'});
    const orderArticle=(label)=>page.getByRole('article').filter({has:page.getByRole('heading',{name:label,exact:true})});
    if(localizationOnly) await load();
    if(!localizationOnly){
    for(const width of [320,390,768,1440]){
      await page.setViewportSize({width,height:900});
      await load();
      for(const mode of ['Dark','Light']){
        await click('My account');
        await page.getByRole('button',{name:new RegExp(mode+' mode')}).click();
        await click('Home');
        const shell=page.locator('.merchant-shell');
        await shell.locator('.overview-revenue').waitFor();
        assert.equal(await shell.getAttribute('data-theme'),mode.toLowerCase());
        if(mode==='Light') assert.equal(await shell.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(247, 247, 247)');
        const chrome=await shell.locator('.merchant-nav').evaluate(el=>{const box=el.getBoundingClientRect();return {left:box.left,right:box.right,top:box.top,direction:getComputedStyle(el).flexDirection,view:innerWidth}});
        assert.ok(chrome.left>=0&&chrome.right<=chrome.view,JSON.stringify(chrome));
        assert.equal(chrome.direction,'row');
        assert.equal(await shell.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
        await page.getByRole('button',{name:'Select branch',exact:true}).waitFor();
        await openAccountLocations();await button('Business Management').waitFor();await click('Home');
        if(mode==='Light'){
          await click('Reservations');
          const calendar=shell.locator('.reservation-calendar');
          const selected=calendar.locator('button[aria-pressed=true]');
          await selected.waitFor();
          const next=calendar.locator('button[aria-pressed=false]:not(.has-bookings)').first();
          const nextLabel=await next.getAttribute('aria-label');
          await next.click();
          assert.equal(await selected.getAttribute('aria-label'),nextLabel);
          const colors={fill:'rgb(250, 63, 56)',label:'rgb(28, 28, 30)',edge:'rgb(250, 63, 56)'};
          await page.waitForFunction(({label,fill})=>{
            const el=document.querySelector('.reservation-calendar button[aria-pressed=true]');
            return el?.getAttribute('aria-label')===label&&getComputedStyle(el).backgroundColor===fill;
          },{label:nextLabel,fill:colors.fill},{timeout:4000});
          const style=await selected.evaluate(el=>({
            fill:getComputedStyle(el).backgroundColor,
            label:getComputedStyle(el.querySelector('strong')).color,
            edge:getComputedStyle(el).borderColor
          }));
          assert.deepEqual(style,colors);
          const tabs=shell.getByRole('group',{name:'Reservation view'});
          assert.equal(await tabs.getByRole('button',{name:'Calendar',pressed:true}).evaluate(el=>getComputedStyle(el).color),'rgb(255, 255, 255)');
          await tabs.getByRole('button',{name:'All reservations',exact:true}).click();
          assert.equal(await tabs.getByRole('button',{name:'All reservations',pressed:true}).isVisible(),true);
          assert.equal(await shell.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
          await tabs.getByRole('button',{name:'Calendar',exact:true}).click();
          await selected.waitFor();
          if(output) await page.screenshot({path:output+'/reservations-light-'+width+'.png',fullPage:false});
        }
        await click('Orders');
        const row=(name)=>page.getByRole('article').filter({has:page.getByRole('heading',{name,exact:true})});
        const pending=row('Payment pending test order');
        await pending.getByText('Payment pending · Wait for confirmation',{exact:true}).waitFor();
        assert.equal(await pending.getByRole('button',{name:'Accept',exact:true}).isEnabled(),false);
        await pending.getByRole('button',{name:'View details',exact:true}).click();
        assert.equal(await page.locator('.v2-order-detail').getByRole('button',{name:'Cancel order',exact:true}).isEnabled(),true);
        await page.locator('.reference-detail-heading button').click();
        assert.equal(await row('Paid test order').getByRole('button',{name:'Accept',exact:true}).isEnabled(),true);
        assert.equal(await row('Counter sale test order').getByRole('button',{name:'Accept',exact:true}).isEnabled(),true);
        await button('Add order manually').waitFor();
        await button('Scan QR to Verify Order Recipient').waitFor();
        assert.equal(await shell.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
        if(output) await page.screenshot({path:output+'/brand-'+mode+'-'+width+'.png',fullPage:false});
      }
      console.log('PASS Business branding, navigation, and pending/payment controls at '+width+'px in both themes');
    }
    const paidButton=page.getByRole('article').filter({has:page.getByRole('heading',{name:'Paid test order',exact:true})}).getByRole('button',{name:'Accept',exact:true});
    const write=page.waitForResponse(res=>res.request().method()==='PATCH'&&res.url().includes('/orders/qa-paid-order/status'));
    await paidButton.click();
    assert.equal((await write).ok(),true);
    assert.equal(orderStatusWrites,1);
    const counterAdvance=page.waitForResponse(res=>res.request().method()==='PATCH'&&res.url().includes('/orders/qa-counter-order/status'));
    await orderArticle('Counter sale test order').getByRole('button',{name:'Accept',exact:true}).click();
    assert.equal((await counterAdvance).ok(),true);
    assert.equal(orderStatusWrites,2);
    console.log('PASS paid online and exempt counter orders both advanced');
    }

    const locales=[
      {code:'pcm',width:320,theme:'Dark',account:'My account',orders:'Orders',language:'Language',accept:'Accept',start:'Start to prepare am',verify:'Confirm pickup',payment:'Payment never confirm · Wait make e confirm',more:'See details',cancel:'Cancel order',scan:'Scan QR to confirm who go collect the order',ready:'Order wey ready',close:'Close pickup check',counter:'Add order by hand'},
      {code:'yo',width:390,theme:'Light',account:'Àkọọ́lẹ̀ mi',orders:'Àwọn Ọ́dà',language:'Èdè',accept:'Gbà',start:'Bẹ̀rẹ̀ sí í pèsè',verify:'Jẹ́rìí gbígbà',payment:'Ìsanwó ṣì ń dúró · Dúró de ìmúdájú',more:'Wo àlàyé',cancel:'Fagilé ọ̀dà',scan:'Ṣàyẹ̀wò QR láti mọ ẹni tó máa gba ọ̀dà',ready:'Ọ̀dà tó ṣetán',close:'Pa ìmúdájú gbígbà dé',counter:'Fi ọ̀dà kún un lọ́wọ́'},
      {code:'ig',width:768,theme:'Dark',account:'Akaụntụ m',orders:'Ọdà',language:'Asụsụ',accept:'Nabata',start:'Bido nkwadebe',verify:'Kwenye na e werela ya',payment:'Ịkwụ ụgwọ ka na-echere · Chere nkwenye',more:'Lee nkọwa',cancel:'Kagbuo ọ̀dà',scan:'Nyocha QR iji mata onye ga-anata ọ̀dà',ready:'Ọ̀dà dị njikere',close:'Mechie nkwenye nnata',counter:'Tinye ọ̀dà n’aka'},
      {code:'ha',width:1440,theme:'Light',account:'Asusuna',orders:'Oda',language:'Harshe',accept:'Karɓa',start:'Fara shiryawa',verify:'Tabbatar da karɓa',payment:'Ana jiran biyan kuɗi · Jira tabbaci',more:'Duba bayani',cancel:'Soke oda',scan:'Duba QR don tabbatar da mai karɓar oda',ready:'Odar da ta shirya',close:'Rufe tabbatar da karɓa',counter:'Ƙara oda da hannu'},
    ];
    const nav=page.locator('.merchant-nav');
    const coreCopy={
      pcm:{manualName:'Customer name (if e dey)',menu:'Menu',addItem:'Add menu item',itemName:'Name',close:'Close',services:'Services',booking:'Table and seat bookings',reservations:'Bookings',checkin:'Scan guest QR to check in',signout:'Comot'},
      yo:{manualName:'Orúkọ oníbàárà (kò pọndandan)',menu:'Àkójọ',addItem:'Fi ọjà kún àkójọ',itemName:'Orúkọ',close:'Pa á dé',services:'Iṣẹ́',booking:'Ìfipamọ́ tábìlì àti àga',reservations:'Ìfipamọ́',checkin:'Ṣàyẹ̀wò QR àlejò fún ìforúkọsílẹ̀ ìwọlé',signout:'Jáde'},
      ig:{manualName:'Aha onye ahịa (ọ bụghị iwu)',menu:'Ndepụta',addItem:'Tinye ihe na ndepụta',itemName:'Aha',close:'Mechie',services:'Ọrụ',booking:'Ndoputa tebụl na oche',reservations:'Ndebanye',checkin:'Nyochaa QR ọbịa iji dee mbata',signout:'Pụọ'},
      ha:{manualName:'Sunan abokin ciniki (na zaɓi)',menu:'Jeri',addItem:'Ƙara kaya a jeri',itemName:'Suna',close:'Rufe',services:'Ayyuka',booking:'Ajiyar tebur da kujera',reservations:'Ajiyar wuri',checkin:'Duba QR na baƙo don rajistar shiga',signout:'Fita'},
    };
    const insideOrder=(article,name)=>orderArticle(article).getByRole('button',{name,exact:true});
    for(const locale of locales){
      await page.setViewportSize({width:locale.width,height:900});
      await click('My account');
      await page.getByRole('button',{name:new RegExp(locale.theme+' mode')}).click();
      await page.getByRole('combobox',{name:'Language',exact:true}).selectOption(locale.code);
      await openAccountOperation(locale.orders);
      await page.getByRole('heading',{name:locale.orders,exact:true}).waitFor();
      await page.reload();
      await page.getByRole('heading',{name:locale.orders,exact:true}).waitFor();
      const pending=orderArticle('Payment pending test order');
      await pending.getByText(locale.payment,{exact:true}).waitFor();
      assert.equal(await insideOrder('Payment pending test order',locale.accept).isEnabled(),false);
      assert.equal(await insideOrder('Paid test order',locale.accept).isEnabled(),true);
      assert.equal(await insideOrder('Counter sale test order',locale.accept).isEnabled(),true);
      assert.equal(await insideOrder('Accepted paid order',locale.start).isEnabled(),true);
      assert.equal(await insideOrder('Unpaid ready order',locale.verify).isEnabled(),false);
      await insideOrder('Payment pending test order',locale.more).click();
      assert.equal(await page.locator('.v2-order-detail').getByRole('button',{name:locale.cancel,exact:true}).isEnabled(),true);
      await page.locator('.reference-detail-heading button').click();
      const copy=coreCopy[locale.code];
      await button(locale.counter).click();
      await page.getByLabel(copy.manualName,{exact:true}).waitFor();
      await button(locale.counter).click();
      await button(locale.scan).click();
      const available=page.getByRole('combobox',{name:locale.ready,exact:true});
      await available.waitFor();
      assert.deepEqual(await available.locator('option').evaluateAll(options=>options.map(option=>option.value)),['','qa-paid-ready']);
      assert.equal(await page.locator('.merchant-shell').getAttribute('data-theme'),locale.theme.toLowerCase());
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      await button(locale.close).click();
      assert.equal(await page.locator('html').getAttribute('lang'),locale.code+'-NG');
      await nav.getByRole('button',{name:copy.menu,exact:true}).click();
      await button(copy.addItem).click();
      const menuEditor=page.getByRole('dialog',{name:copy.addItem,exact:true});
      await menuEditor.getByLabel(copy.itemName,{exact:false}).waitFor();
      await menuEditor.getByRole('button',{name:copy.close,exact:true}).click();
      await button(locale.account).click();await openAccountOperation(copy.services);
      await page.getByRole('heading',{name:copy.booking,exact:true}).waitFor();
      await nav.getByRole('button',{name:copy.reservations,exact:true}).click();
      await page.getByText(copy.checkin,{exact:true}).waitFor();
      await click(locale.account);
      await button(copy.signout).waitFor();
      await page.getByRole('combobox',{name:locale.language,exact:true}).selectOption('en');
      await page.getByRole('combobox',{name:'Language',exact:true}).waitFor();
      console.log('PASS Business '+locale.code+' locale persists in '+locale.theme.toLowerCase()+' mode with payment and pickup controls at '+locale.width+'px');
    }
    assert.equal(orderStatusWrites,localizationOnly?0:2);
    if(localizationOnly){
      await page.getByRole('combobox',{name:'Language',exact:true}).selectOption('yo');
      await page.goto(origin+'/access-denied',{waitUntil:'domcontentloaded'});
      await page.getByRole('heading',{name:'Àṣẹ ìwọlé kò wà',exact:true}).waitFor();
      await button('Jáde').waitFor();
      assert.equal(await page.locator('html').getAttribute('lang'),'yo-NG');
      console.log('PASS standalone Business access-denied retains Yoruba heading and sign out');
    }
    assert.deepEqual(errors,[]);
  } else if (process.env.WEB_QA_ONLY === '1') {
    await load();
    await click('Menu');
    await page.reload();
    await page.getByRole('heading',{name:'Menu',exact:true}).waitFor();
    await click('Fixture meal');
    await page.getByLabel('Price (NGN)',{exact:true}).fill('-1');
    await click('Save Item');
    await page.getByRole('alert').filter({hasText:'Enter zero or a positive price'}).waitFor();
    await click('Archive item');
    await click('Cancel');
    await click('Archive item');
    await click('Confirm archive');
    await wait('Fixture meal archived.');
    await page.getByText('No menu items yet.',{exact:true}).waitFor();
    console.log('PASS menu refresh and confirmed archival');
  } else if (process.env.WEB_RESERVATION_ONLY === '1') {
    count = 1;
    locations = 2;
    for (const width of [320,390,768,1280]) {
      await page.setViewportSize({width,height:900});
      await load();
      for (const mode of ['Dark','Light']) {
        await click('My account');
        await page.getByRole('button',{name:new RegExp(mode+' mode')}).click();
        await click('Home');
        await reservationRegression();
        await click('Services');
        const panel=page.locator('.table-calendar');
        await panel.waitFor();
        assert.equal(await panel.count(),1);
        if (!(await panel.evaluate(node=>node.open))) await panel.locator('summary').click();
        await capture('reservation-'+mode+'-'+width);
        const input=panel.getByLabel('Reservation name');
        const colours=await input.evaluate(el=>[getComputedStyle(el).backgroundColor,getComputedStyle(el).color]);
        assert.equal(colours[0],mode==='Dark'?'rgb(11, 11, 11)':'rgb(246, 246, 248)');
        await click('Home');
        assert.equal(await page.locator('.table-calendar').count(),0);
      }
      console.log('PASS reservation stability, light/dark theme and no horizontal overflow at '+width+'px');
    }
    await reservationPublishing();
    assert.deepEqual(errors,[]);
  } else {
  count = 0;
  await load();
  await state(false, false);
  count = 1;
  for (const width of [390, 768, 1280]) {
    await page.setViewportSize({ width, height: width === 390 ? 1030 : 1024 });
    count = 1;
    locations = 1;
    await load();
    await state(false, false);
    await capture('default-' + width);
    await click('Orders');
    await click('Verify order recipient');
    await wait('No pickups ready');
    await capture('pickup-' + width);
    await reservationRegression();
    await click('Reservations');
    await page.locator('.reservation-checkin').click();
    const input = page.getByLabel('Ticket ID', { exact: true });
    await input.fill('not-a-ticket');
    await click('Verify and check in');
    await page.getByText(/Enter the full ticket ID/).waitFor();
    await capture('guest-' + width);
    await click('Close scanner');
    await page.locator('.reservation-checkin').waitFor();
    await click('Business Management');
    await wait('Verified');
    await capture('single-' + width);
    await click('My account');
    await capture('dark-' + width);
    assert.match(
      await page
        .locator('.merchant-shell')
        .evaluate((e) => getComputedStyle(e).transitionDuration),
      /0.6s/,
    );
    await page.getByText('Light mode', { exact: false }).click();
    await capture('light-' + width);
    await click('Help and support');
    await wait('Frequently asked questions');
    await click('Back');
    await button('Help and support').waitFor();
    await page.reload();
    await waitHeaderStatus('Open For Business');
    assert.equal(
      await page.locator('.merchant-shell').getAttribute('data-theme'),
      'light',
    );
    await click('My account');
    await page.getByText('Dark mode', { exact: false }).click();
    locations = 2;
    await load();
    await state(false, true);
    count = 3;
    await load();
    await state(true, true);
    await capture('growth-' + width);
    await click('Business Management');
    await page
      .locator('.workspace-row')
      .filter({ hasText: 'Shiro Market' })
      .waitFor();
    await capture('management-' + width);
    await click('Switch business');
    await page
      .locator('.workspace-row')
      .filter({ hasText: 'Shiro Market' })
      .waitFor();
    await page
      .locator('.workspace-row')
      .filter({ hasText: 'Shiro Market' })
      .click();
    await waitHeaderStatus('Open For Business');
    await state(true, false);
    await click('Switch business');
    await page
      .locator('.workspace-row')
      .filter({ hasText: 'Shiro Lagos' })
      .click();
    await waitHeaderStatus('Open For Business');
    await click('Select branch');
    await page.locator('.workspace-row').filter({ hasText: 'Lekki' }).click();
    await page
      .locator('.workspace-location')
      .filter({ hasText: 'Lekki' })
      .waitFor();
    await load();
    await page
      .locator('.workspace-location')
      .filter({ hasText: 'Lekki' })
      .waitFor();
    await click('Notifications');
    await page.getByRole('tablist').waitFor();
    console.log('passed', width);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await click('My account');
  assert.ok(
    await page
      .locator('.merchant-shell')
      .evaluate(
        (e) => parseFloat(getComputedStyle(e).transitionDuration) < 0.001,
      ),
  );
  count = 1;
  locations = 1;
  for (role of ['staff', 'manager', 'owner']) {
    await load();
    await click('Business Management');
    await click('Options for Shiro Lagos');
    assert.equal(
      await button('Business profile').count(),
      Number(role !== 'staff'),
    );
    assert.equal(
      await button('Delete business').count(),
      Number(role === 'owner'),
    );
  }
  await click('Manage branches');
  await page.locator('.branch-list article').first().waitFor();
  await page.getByText('+ Add a location',{exact:true}).click();
  for (const [label,value] of Object.entries({
    'Branch name':'Lekki','Contact email':'test@example.test'
  })) await page.getByLabel(label,{exact:true}).fill(value);
  const picker=page.getByRole('region',{name:'Select business location'});
  await picker.getByLabel('Find my business').fill('Lekki');
  await picker.getByRole('button',{name:'Search',exact:true}).click();
  await picker.getByRole('button',{name:'Lekki, Lagos',exact:true}).click();
  const create=page.getByText('Create branch and submit location',{exact:true});
  assert.ok(await create.isDisabled());
  await picker.getByRole('button',{name:'Confirm business location',exact:true}).click();
  const email=page.getByLabel('Contact email',{exact:true});
  await email.fill('name@gmail');
  await create.click();
  await page.getByRole('alert').filter({hasText:'Enter a complete email address'}).waitFor();
  await email.fill('test@example.test');
  await create.click();
  await page.getByRole('heading',{name:'Lekki',exact:true}).first().waitFor();
  await state(false, false);
  for(const [mode,background] of [['Dark','rgb(27, 27, 29)'],['Light','rgb(255, 255, 255)']]){
    await click('My account');
    await page.getByRole('button',{name:new RegExp(mode+' mode')}).click();
    await page.goto(origin+'/dashboard?tab=Branches');
    await wait('Review location status');
    await page.getByText('Review location status',{exact:true}).click();
    const review=page.locator('.branch-location-review');
    await review.getByRole('status').filter({hasText:'first location is awaiting review'}).waitFor();
    assert.equal(await review.getByText(/Current address/).count(),0);
    assert.equal(await review.evaluate(el=>getComputedStyle(el).backgroundColor),background);
  }
  branchPending=false;
  await click('Business Management');
  await page.getByText(/Register another business/).click();
  const image = {
    name: 'fixture.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
      'base64',
    ),
  };
  await page.getByLabel('Upload ID document').setInputFiles(image);
  await page
    .getByLabel('Business Photos', { exact: true })
    .setInputFiles(image);
  await click('Continue');
  await click('Continue');
  await click('Submit Application');
  await page.getByText(/Use a separate business photo/).waitFor();
  assert.equal(uploads, 0);
  await page.getByRole('button', { name: 'Edit', exact: true }).nth(5).click();
  await page.getByLabel('Business Photos', { exact: true }).setInputFiles({
    name: 'location.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('ffd8ff112233445566', 'hex'),
  });
  await click('Continue');
  await click('Continue');
  await click('Submit Application');
  await button('Switch business').waitFor();
  assert.equal(uploads, 2);
  await page.getByRole('heading',{name:'Notifications',exact:true}).waitFor();
  await page.goBack();
  await page.locator('.merchant-page-heading h1').filter({hasText:'Business Management'}).waitFor();
  assert.equal(await button('Submit Application').count(),0);
  assert.equal(submissions,1);
  await click('Business Management');
  await wait('Under review');
  statuses[1] = 'rejected';
  await page.goto(origin + '/dashboard');
  await click('Business Management');
  await wait('Rejected');
  statuses[1] = 'approved';
  await load();
  await click('Switch business');
  await page
    .locator('.workspace-row')
    .filter({ hasText: 'Shiro Market' })
    .click();
  await waitHeaderStatus('Open For Business');
  await page.reload();
  await waitHeaderStatus('Open For Business');
  assert.match(await page.locator('.workspace-name').innerText(), /Market/);
  count = 1;
  locations = 1;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await wait('Shiro Lagos');
  await waitHeaderStatus('Open For Business');
  await state(false, false);
  console.log(
    'passed roles, branch creation, registration entry, status, restoration, revocation',
  );
  assert.deepEqual(errors, []);
  }
} catch (error) {
  console.log((await page.locator('body').innerText()).slice(0, 500), errors);
  throw error;
} finally {
  await browser.close();
  api.close();
}
