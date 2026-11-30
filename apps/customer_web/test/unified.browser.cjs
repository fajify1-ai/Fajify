const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const out=path.resolve(__dirname,'../../..','docs/engineering/evidence/unified-implementation');

(async()=>{
 if(process.env.FAJI_UNIFIED_TEST_DISPOSABLE!=='1')throw Error('Set FAJI_UNIFIED_TEST_DISPOSABLE=1 for disposable test data only');
 const target=new URL(process.env.FAJI_WEB_TEST_ORIGIN??'https://localhost:3440');
 if(!['localhost','127.0.0.1'].includes(target.hostname))throw Error('Local disposable origin required');
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
 const page=await browser.newPage({ignoreHTTPSErrors:true,viewport:{width:390,height:900}});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const base=process.env.FAJI_WEB_TEST_ORIGIN??'https://localhost:3440';
 page.setDefaultTimeout(20000);

 for(const width of [390,768,1440]){
  await page.setViewportSize({width,height:900});
  await page.goto(base);
  await page.getByRole('link',{name:'Login as a user'}).waitFor();
  await page.screenshot({path:`${out}/entry-${width}.png`,fullPage:true,animations:'disabled'});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.getByRole('link',{name:'Faji Ride'}).click();
  await page.getByRole('heading',{name:'Faji Ride'}).waitFor();
  assert.match(await page.innerText('body'),/Coming soon/i);
  await page.screenshot({path:`${out}/ride-${width}.png`,fullPage:true});
 }

 await page.goto(base+'/#planForMe');
 await page.waitForURL('**/customer#planForMe');
 await page.getByRole('heading',{name:/What are you planning/}).waitFor();
 console.log('PASS legacy planning bookmark reaches the Customer experience');

 const customerEmail=`unified-customer-${Date.now()}@fixture.test`;
 const businessEmail=`unified-business-${Date.now()}@fixture.test`;
 const password='Disposable-Unified-Only-42!';
 await page.goto(base+'/register');
 await page.getByLabel('Full name').fill('Unified Disposable Customer');
 await page.getByLabel('Email address').fill(customerEmail);
 await page.getByLabel('Phone number').fill('+2348012345678');
 await page.getByLabel('Password',{exact:true}).fill(password);
 await page.getByLabel('Confirm password').fill(password);
 await page.getByLabel(/I agree to the Fajify Terms/).check();
 await page.getByRole('button',{name:'Create account',exact:true}).click();
 await page.getByRole('heading',{name:'Account created'}).waitFor();
 await page.getByRole('button',{name:'Continue to Fajify'}).click();
 await page.waitForURL('**/customer');
 console.log('PASS Customer registration creates a Customer identity');

 await page.goto(base+'/customer#profile');
 await page.getByRole('heading',{name:'Unified Disposable Customer'}).waitFor();
 assert.doesNotMatch(await page.innerText('body'),/Alex Johnson|alexjohnson@email/);
 await page.screenshot({path:`${out}/customer-live-profile-1440.png`,fullPage:true});
 for(const width of [390,768]){
  await page.setViewportSize({width,height:900});
  await page.screenshot({path:`${out}/customer-live-profile-${width}.png`,fullPage:true});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 }
 await page.setViewportSize({width:1440,height:900});
 await page.goto(base+'/business/dashboard');
 await page.waitForURL('**/access-denied');
 console.log('PASS Customer session is denied by the Business workspace');

 await page.goto(base+'/customer#profile');
 await page.getByRole('button',{name:'Sign out',exact:true}).click();
 await page.waitForURL(base+'/');
 await page.goto(base+'/business/login');
 await page.getByLabel('Email address').fill(customerEmail);
 await page.getByLabel('Password').fill(password);
 await page.getByRole('button',{name:'Sign in to Business'}).click();
 await page.getByRole('alert').getByText(/cannot sign in to this experience|invalid email or password/i).waitFor();
 console.log('PASS Customer credentials are rejected by Business login');

 await page.goto(base+'/business/register');
 await page.getByLabel('Full name').fill('Unified Disposable Business');
 await page.getByLabel('Email address').fill(businessEmail);
 await page.getByLabel('Phone number').fill('+2348012345679');
 await page.getByLabel('Password',{exact:true}).fill(password);
 await page.getByLabel('Confirm password').fill(password);
 await page.getByLabel(/I agree to the Fajify Terms/).check();
 await page.getByRole('button',{name:'Create account',exact:true}).click();
 await page.getByRole('heading',{name:'Account created'}).waitFor();
 await page.getByRole('button',{name:'Continue to business verification'}).click();
 await page.waitForURL('**/business/verification');
 await page.goto(base+'/business/dashboard');
 await page.getByRole('heading',{name:'Dashboard',exact:true}).waitFor();
 await page.getByRole('heading',{name:'Welcome to your Business workspace'}).waitFor();
 await page.getByRole('button',{name:'Continue business setup'}).waitFor();
 console.log('PASS Business registration keeps approval and membership as separate requirements');

 await page.goto(base+'/customer');
 await page.waitForURL('**/access-denied');
 await page.goto(base+'/business/dashboard');
 await page.getByRole('button',{name:/Sign out/i}).click();
 await page.waitForURL('**/business/login');
 await page.getByLabel('Email address').fill(businessEmail);
 await page.getByLabel('Password').fill(password);
 await page.getByRole('button',{name:'Sign in to Business'}).click();
 await page.waitForURL('**/business/dashboard');
 console.log('PASS Business credentials authenticate in Business and restore its session');

 await page.getByRole('button',{name:/Sign out/i}).click();
 await page.waitForURL('**/business/login');
 await page.goto(base+'/login');
 await page.getByLabel('Email address').fill(businessEmail);
 await page.getByLabel('Password').fill(password);
 await page.getByRole('button',{name:'Sign in',exact:true}).click();
 await page.getByRole('alert').getByText(/cannot sign in to this experience|invalid email or password/i).waitFor();
 console.log('PASS Business credentials are rejected by Customer login');

 await page.goto(base+'/login');
 await page.getByLabel('Email address').fill(customerEmail);
 await page.getByLabel('Password').fill(password);
 await page.getByRole('button',{name:'Sign in',exact:true}).click();
 await page.waitForURL('**/customer');
 await page.reload();
 await page.getByRole('heading',{name:'Unified Disposable Customer'}).waitFor();
 console.log('PASS Customer login restores its validated session after refresh');
 await page.goto(base+'/recover');
 assert.match(await page.innerText('body'),/currently disabled/i);
 assert.equal(await page.locator('form').count(),0);
 await page.goto(base+'/account-security');
 await page.getByRole('heading',{name:'Account security',exact:true}).waitFor();
 console.log('PASS recovery remains safely disabled and account security remains available');

 assert.deepEqual(errors,[]);
 fs.writeFileSync(out+'/smoke.json',JSON.stringify({
  result:'passed',
  auth:'real local Nest/Better Auth; disposable PostgreSQL',
  viewports:[390,768,1440],
  runtimeErrors:errors,
  notes:'Customer and Business identities are distinct. No deployment or real payments.',
 },null,2));
 await browser.close();
})().catch(error=>{console.error(error);process.exit(1);});
