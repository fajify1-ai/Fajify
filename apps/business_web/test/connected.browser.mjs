import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.env.BUSINESS_WEB_TEST_URL??'https://localhost:3443';
const output=process.env.WEB_EVIDENCE_DIR??'../../docs/engineering/evidence/customer-business-web';await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',args:['--no-sandbox']});const context=await browser.newContext({ignoreHTTPSErrors:true});const page=await context.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
await page.route('**/api/platform/business/onboarding/location-search', route=>route.fulfill({json:[
 {address:'Lekki, Lagos',city:'Lagos',area:'Lekki',latitude:6.52,longitude:3.34},
]}));
try{
 const email=process.env.BUSINESS_TEST_EMAIL??`business-web-${Date.now()}@example.test`,password=process.env.BUSINESS_TEST_PASSWORD??'Disposable-test-browser-2026!';
 await page.goto(base+(process.env.BUSINESS_TEST_EMAIL?'/login':'/register'));
 if(!process.env.BUSINESS_TEST_EMAIL)await page.getByLabel('Name',{exact:true}).fill('Web Verification Merchant');await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);if(!process.env.BUSINESS_TEST_EMAIL)await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Continue',exact:true}).click();await page.waitForURL('**/dashboard');
 if(!process.env.BUSINESS_TEST_EMAIL){
  await page.getByRole('heading',{name:'Business approval',exact:true}).waitFor();await page.getByRole('button',{name:'Register a business',exact:true}).click();
  for(let step=1;step<=8;step++){
   if(step===1)await page.getByRole('button',{name:/Restaurant \/ Bar/}).click();
   if(step===2)await page.getByRole('button',{name:'Table / Seat Reservations',exact:true}).click();
   if(step===3)await page.getByRole('button',{name:/Small/}).click();
   if(step===4){await page.getByLabel('Full Name',{exact:true}).fill('Verification Merchant');await page.getByLabel('Email Address',{exact:true}).fill(email);await page.getByLabel('Phone Number',{exact:true}).fill('+2348012345678');}
   if(step===5){await page.getByLabel('Business Name',{exact:true}).fill('Disposable Browser Bistro');}
   if(step===7){
    const picker=page.getByRole('region',{name:'Select business location'});
    await picker.getByLabel('Find my business').fill('Lekki');
    await picker.getByRole('button',{name:'Search',exact:true}).click();
    await picker.getByRole('button',{name:'Lekki, Lagos',exact:true}).click();
    await picker.getByRole('button',{name:'Confirm business location',exact:true}).click();
   }
   if([1,6,8].includes(step))await page.screenshot({path:`${output}/business-onboarding-step-${step}.png`,fullPage:true});
   if(step<8)await page.getByRole('button',{name:/Continue/}).click();
  }
  await page.getByRole('button',{name:'Submit Application',exact:true}).click();await page.getByRole('heading',{name:'Business approval',exact:true}).waitFor();await page.getByText(/Application .*pending/).waitFor();
  const identity=await (await page.request.get(base+'/api/platform/auth/me')).json();const application=await page.getByLabel('Existing application reference').inputValue();
  if(process.env.BUSINESS_TEST_FIXTURE_FILE)await writeFile(process.env.BUSINESS_TEST_FIXTURE_FILE,JSON.stringify({email,password,subject:identity.subject,application}));
  assert.equal(identity.memberships.length,0);
 }else{
  await page.getByRole('heading',{name:'Dashboard',exact:true}).waitFor();
  await page.locator('.merchant-nav button').last().click();await page.locator('.v2-account-locations button').first().click();await page.getByRole('button',{name:'Business Management',exact:true}).click();await page.getByRole('button',{name:/^Options for /}).first().click();await page.getByRole('button',{name:'Manage branches',exact:true}).click();
  await page.getByText('+ Add a location',{exact:true}).click();
  for (const [label,value] of Object.entries({
    'Branch name':'Lekki','Contact email':email
  })) await page.getByLabel(label,{exact:true}).fill(value);
  const picker=page.getByRole('region',{name:'Select business location'});
  await picker.getByLabel('Find my business').fill('Lekki');
  await picker.getByRole('button',{name:'Search',exact:true}).click();
  await picker.getByRole('button',{name:'Lekki, Lagos',exact:true}).click();
  const create=page.getByText('Create branch and submit location',{exact:true});
  assert.ok(await create.isDisabled());
  await picker.getByRole('button',{name:'Confirm business location',exact:true}).click();
  await create.click();
  await page.getByRole('heading',{name:'Lekki',exact:true}).first().waitFor();
  await page.getByRole('button',{name:'Menu',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'Add menu item',exact:true}).evaluate(el=>getComputedStyle(el).borderRadius),'999px');
  const menuToolbar=await page.locator('.menu-toolbar').evaluate(el=>{const title=el.querySelector('h2').getBoundingClientRect(),button=el.querySelector('button').getBoundingClientRect();return {height:button.height,centred:Math.abs(title.y+title.height/2-button.y-button.height/2)<1};});
  assert.deepEqual(menuToolbar,{height:42,centred:true});
  assert.equal(await page.getByText('Share this menu',{exact:true}).count(),0);
  async function menuService(name,price){
   await page.getByRole('button',{name:'Add menu item',exact:true}).click();
   const sheet=page.getByRole('dialog');
   await sheet.getByLabel('Name',{exact:true}).fill(name);
   await sheet.locator('select[name=kind]').selectOption('service');
   await sheet.getByLabel('Category',{exact:true}).selectOption('Mains');
   await sheet.getByLabel('Price (NGN)',{exact:true}).fill(price);
   await sheet.getByLabel('Available to customers').uncheck();
   const saved=page.waitForResponse(response=>response.url().endsWith('/menu')&&response.request().method()==='POST');
   await sheet.getByRole('button',{name:'Save Item'}).click();
   const response=await saved;
   if(!response.ok())throw Error('Menu save failed: '+response.status());
   await page.getByRole('button',{name,exact:true}).first().waitFor();
   return response.json();
  }
  await menuService('Browser Verification Service','2500.00');
  const freeName='Browser Free Seat '+Date.now();
  const created=await menuService(freeName,'0');
  const freeRow=page.locator('.menu-row').filter({has:page.getByRole('button',{name:freeName,exact:true})});
  await page.getByText('Tap to edit menu',{exact:true}).waitFor();
  assert.equal(await page.getByText('Edit catalogue media',{exact:true}).count(),0);
  await freeRow.locator('.menu-thumbnail').click({position:{x:15,y:15},force:true});
  await page.getByRole('dialog',{name:'Edit Menu Item'}).waitFor();
  assert.equal(await page.getByRole('dialog').getByLabel('Name',{exact:true}).inputValue(),freeName);
  assert.equal(await page.getByRole('dialog').getByText('Additional photos',{exact:true}).count(),0);
  await page.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).click();
  await freeRow.getByRole('button',{name:freeName,exact:true}).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog',{name:'Edit Menu Item'}).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({state:'hidden'});
  await page.getByRole('switch',{name:'Publication of '+freeName}).click();
  await page.getByRole('switch',{name:'Publication of '+freeName,checked:true}).waitFor();
  assert.equal(await page.getByRole('dialog').count(),0);
  await page.getByRole('button',{name:'Reservations',exact:true}).click();
  await page.getByRole('heading',{name:'Reservations',exact:true}).waitFor();
  await page.getByRole('button',{name:'All reservations',exact:true}).click();
  assert.equal(await page.locator('.table-calendar,.additional-availability,.v2-calendar-setup').count(),0);
  assert.equal(await page.getByText('Today at a glance',{exact:true}).count(),0);
  const style=await page.getByRole('group',{name:'Filter reservations'}).evaluate(el=>({background:getComputedStyle(el).backgroundColor,border:getComputedStyle(el).borderTopWidth}));
  assert.deepEqual(style,{background:'rgba(0, 0, 0, 0)',border:'0px'});
  const filters=page.getByRole('group',{name:'Filter reservations'});
  assert.equal(await filters.getByRole('button').count(),5);
  await filters.getByRole('button',{name:/^No-show /}).waitFor();
  await page.getByRole('button',{name:'Calendar',exact:true}).click();
  await page.locator('.v2-calendar-setup').waitFor();
  await page.locator('.v2-calendar-setup').click();
  await page.locator('.table-calendar[open]').waitFor();
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await page.locator('.merchant-nav').getByRole('button',{name:'Account',exact:true}).click();
  await page.locator('.v2-account-locations button').first().click();await page.getByRole('button',{name:'Business settings',exact:true}).click();await page.getByRole('button',{name:'Services',exact:true}).click();
  await page.locator('.additional-availability > summary').click();
  await page.getByLabel('Published service or package',{exact:true}).selectOption(created.id);await page.locator('input[name=start]').fill(new Date(Date.now()+86400000).toISOString().slice(0,16));await page.locator('input[name=end]').fill(new Date(Date.now()+90000000).toISOString().slice(0,16));await page.locator('input[name=capacity]').fill('20');await page.getByRole('button',{name:'Save changes',exact:true}).click();await page.getByText('Saved by the server.',{exact:true}).waitFor();
  if(process.env.BUSINESS_TEST_OFFERING_FILE)await writeFile(process.env.BUSINESS_TEST_OFFERING_FILE,JSON.stringify({id:created.id}));
  await page.getByRole('button',{name:'Home',exact:true}).click();
  for(const width of [390,768,1440]){await page.setViewportSize({width,height:1000});await page.screenshot({path:`${output}/business-dashboard-${width}.png`,fullPage:true});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
  for(const tab of ['Reservations','Orders','Menu','Services']){if(['Orders','Services'].includes(tab)){await page.locator('.merchant-nav').getByRole('button',{name:'Account',exact:true}).click();await page.locator('.v2-account-locations button').first().click();await page.getByRole('button',{name:'Business settings',exact:true}).click();await page.getByRole('button',{name:tab,exact:true}).click();}else await page.getByRole('button',{name:tab,exact:true}).first().click();await page.getByRole('heading',{name:tab,exact:true}).waitFor();}
  await page.locator('.merchant-nav button').last().click();await page.locator('.v2-account-locations button').first().click();await page.getByRole('button',{name:'Business Management',exact:true}).click();await page.getByRole('button',{name:/^Options for /}).first().click();await page.getByRole('button',{name:'Manage branches',exact:true}).click();await page.getByRole('heading',{name:'Locations',exact:true}).waitFor();
  await page.screenshot({path:`${output}/business-branches.png`,fullPage:true});
 }
 assert.equal((await page.request.get(base+'/api/platform/customer/profile')).status(),404);assert.equal((await page.request.post(base+'/api/platform/business/onboarding/foreign/review')).status(),404);await page.locator('.merchant-nav').getByRole('button',{name:'Account',exact:true}).click();await page.getByRole('button',{name:'Sign out',exact:true}).click();await page.waitForURL('**/login');await page.goto(base+'/dashboard');await page.waitForURL('**/login');assert.equal((await page.request.get(base+'/design-preview')).status(),404);assert.deepEqual(errors,[]);console.log('PASS Business: '+(process.env.BUSINESS_TEST_EMAIL?'approved membership, dashboard/operational/settings navigation, responsive screenshots':'registration, eight onboarding steps, real pending application, no approval escalation')+', API isolation and no page errors.');
}finally{await browser.close();}
