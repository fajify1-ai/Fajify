const assert = require('node:assert/strict');
const {chromium}=require('playwright');
const {Pool}=require('../../api/node_modules/pg');
const {join}=require('node:path');

assert.equal(process.env.FAJI_UNIFIED_TEST_DISPOSABLE,'1');
const origin=new URL(process.env.FAJI_WEB_TEST_ORIGIN);
const database=new URL(process.env.FAJI_DATABASE_URL);
assert.equal(origin.hostname,'127.0.0.1');
assert.equal(database.hostname,'127.0.0.1');
assert.match(database.pathname,/^\/fajify_m5_test_[a-z0-9_]+$/);
assert.match(process.env.FAJI_PLANNING_EMAIL,/^[^@]+@example\.test$/);

(async()=>{
 const sql=new Pool({connectionString:database.href});
 let browser;
 try{
  const marker=(await sql.query("SELECT shobj_description(oid,'pg_database') AS marker FROM pg_database WHERE datname=current_database()")).rows[0];
  assert.equal(marker?.marker,'fajify:m5:disposable');
  const record=(await sql.query(`SELECT c.id,c.name,c.price_minor::text AS price,b.display_name AS brand,
    to_char(a.starts_at AT TIME ZONE 'Africa/Lagos','YYYY-MM-DD"T"HH24:MI') AS slot,
    EXTRACT(HOUR FROM a.starts_at AT TIME ZONE 'Africa/Lagos') AS hour
    FROM customer_catalogue c JOIN business_public_packages p ON p.catalogue_id=c.id
    JOIN business_availability a ON a.catalogue_id=c.id
    JOIN business_onboarding b ON b.id=c.business_id
    WHERE c.kind='package' AND c.active AND c.published AND a.active AND a.capacity-a.reserved>=2
    AND p.min_guests=2 AND p.max_guests>=2 AND p.pricing_model='per_group'
    AND (a.starts_at AT TIME ZONE 'Africa/Lagos')::date=(now() AT TIME ZONE 'Africa/Lagos')::date+1
    AND EXTRACT(HOUR FROM a.starts_at AT TIME ZONE 'Africa/Lagos')>=6
    ORDER BY c.created_at DESC LIMIT 1`)).rows[0];
  assert.ok(record,'Publish a disposable group package for tomorrow first (marketplace-workflow fixture).');
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:320,height:850},timezoneId:'America/Los_Angeles',reducedMotion:'reduce'});
  const btn=(name)=>page.getByRole('button',{name,exact:typeof name==='string'});
  const outputs=process.env.FAJI_WEB_TEST_OUTPUT_DIR;
  const failures=[];
  page.on('pageerror',error=>failures.push(error.message));
  page.setDefaultTimeout(45000);
  const wide=async()=>{for(const width of [320,390,768,1024,1440,1920]){
   await page.setViewportSize({width,height:850});
   const budget=page.locator('.customer-browse-budget-row');
   if(await budget.count())assert.ok(await budget.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Budget controls must not be clipped');
   assert.ok(await page.locator('html').evaluate(el=>el.scrollWidth<=innerWidth+1),`Horizontal overflow at ${width}px on ${page.url()}`);
  }await page.setViewportSize({width:320,height:850});};
  await page.goto(new URL('/login',origin).href);
  await page.getByLabel('Email address').fill(process.env.FAJI_PLANNING_EMAIL);
  await page.getByLabel('Password',{exact:true}).fill(process.env.FAJI_PLANNING_PASSWORD);
  await btn('Sign in').click();
  await page.getByRole('heading',{name:'Recommended for you'}).waitFor();
  await page.locator('.customer-planning summary').click();
  await btn('Browse plans').click();
  await page.getByRole('heading',{name:'Browse Plans',exact:true}).waitFor();
  assert.equal(await btn('All Plans').getAttribute('aria-pressed'),'true');
  const detail=page.getByRole('article').filter({hasText:record.brand}).getByRole('button',{name:'View details',exact:true});
  await detail.waitFor();await wide();
  if(outputs)await page.screenshot({path:join(outputs,'browse-plans-light-320.png')});
  let expand=page.getByText('More filters',{exact:true});
  await expand.click();
  await page.getByLabel('Maximum group budget (NGN)').fill('1');
  await btn('Apply filters').click();
  await page.getByText('No plans match these filters',{exact:true}).waitFor();
  await btn('Clear filters').click();
  await detail.waitFor();
  await expand.click();
  await page.getByLabel('Maximum group budget (NGN)').fill(String(Number(record.price)/100));
  await page.getByLabel('Guests',{exact:true}).fill('2');
  await page.getByLabel('Slot starts at (Lagos time)').fill(record.slot);
  const filtered=page.waitForResponse(r=>r.url().includes('/api/platform/discovery/plans?')&&r.url().includes('startsAt='));
  await btn('Apply filters').click();
  const url=new URL((await filtered).url());
  assert.equal(url.searchParams.get('startsAt'),new Date(record.slot+':00+01:00').toISOString());
  await detail.click();
  await page.waitForURL(u=>u.hash==='#offering/'+record.id);
  await page.getByLabel('Plan start (Lagos time)').fill(record.slot);
  await btn('Get plan quote').click();
  await page.getByText(/Quoted total:.*Quote only/).waitFor();
  await page.goto(new URL('/customer#planForMe',origin).href);
  await page.getByRole('heading',{name:/What are you planning/}).waitFor();
  await wide();
  if(outputs)await page.screenshot({path:join(outputs,'plan-for-me-light-320.png')});
  console.log('PASS Browse Plans defaults to all, filters by budget and exact Lagos slot, opens the right package and quotes it without payment.');

  await page.goto(new URL('/customer#home',origin).href);
  const nav=page.getByRole('navigation',{name:'Primary navigation'});
  await nav.getByRole('button',{name:'Profile',exact:true}).click();
  await btn('Settings').click();
  await btn(/Dark/i).click();
  await nav.getByRole('button',{name:'Home',exact:true}).click();
  await page.locator('.customer-planning summary').click();
  await btn('Browse plans').click();
  await page.getByRole('heading',{name:'Browse Plans',exact:true}).waitFor();
  await wide();
  assert.equal(await page.locator('html').getAttribute('data-dark'),'true');
  if(outputs)await page.screenshot({path:join(outputs,'browse-plans-dark-320.png')});
  await btn(/Need ideas\? Plan for me/).click();
  await btn(/Friends Hangout/).click();await btn('Continue').click();
  await btn('Increase guests').click();await btn('Continue').click();
  await btn('Anywhere in Lagos').click();await btn('Continue').click();
  await btn(/Not sure/).click();await btn('Continue').click();
  await btn('Tomorrow').click();
  const hour=Number(record.hour);
  await btn(hour<12?'Morning':hour<16?'Afternoon':hour<21?'Evening':'Night').click();
  await wide();await btn('Continue').click();
  await btn(/Chill/).click();
  const sent=page.waitForRequest(r=>r.method()==='POST'&&r.url().endsWith('/api/platform/plans'));
  await btn(/Show My Plans/).click();
  const payload=(await sent).postDataJSON();
  assert.deepEqual(payload.attributes,['Chill']);assert.equal(payload.guests,2);
  const slot=Date.parse(record.slot+':00+01:00');
  assert.ok(Date.parse(payload.startsAfter)<=slot&&Date.parse(payload.startsBefore)>slot);
  const result=page.getByRole('article').filter({has:page.getByRole('heading',{name:record.name,exact:true})}).first();
  await result.waitFor();await page.waitForFunction(()=>getComputedStyle(document.querySelector('.customer-plan-result-heading')).position!=='sticky');await result.getByText(/Lagos time/).waitFor();
  assert.equal(await result.getByRole('button',{name:'Save plan'}).count(),0);
  await wide();
  if(outputs)await page.screenshot({path:join(outputs,'plan-for-me-dark-320.png')});
  await result.getByRole('button',{name:'View experience',exact:true}).click();
  await page.waitForURL(u=>u.hash.startsWith('#planBooking/'));
  const selected=page.url().split('#planBooking/')[1].split('~');
  assert.equal(selected[3],record.id);assert.equal(selected[6],'2');
  assert.equal(Number(selected[9]),slot);
  await page.getByText(/My plans · 2 guests/).waitFor();
  assert.deepEqual(failures,[]);
  console.log('PASS Plan for me sends vibe and group size, finds real availability with a non-Lagos browser, and opens a priced experience. Both planning flows fit 320, 390, 768, 1024, 1440 and 1920px.');
 }finally{await browser?.close();await sql.end();}
})().catch(error=>{console.error(error);process.exitCode=1;});
