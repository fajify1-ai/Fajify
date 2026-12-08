const {chromium}=require('playwright');
const {randomUUID,randomBytes}=require('node:crypto');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');

async function main(){
 const [phase,path]=process.argv.slice(2);
 assert.ok(['web-create','web-check'].includes(phase)&&path);
 const web=new URL(process.env.FAJI_WEB_TEST_ORIGIN??'http://localhost:3210');
 const api=new URL(process.env.FAJI_API_TEST_ORIGIN??'http://localhost:3211');
 for(const url of [web,api])assert.ok(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname));
 const browser=await chromium.launch({executablePath:process.env.FAJI_CHROMIUM_PATH??'/usr/bin/chromium',args:['--no-sandbox']});
 const page=await browser.newPage();
 try{
  const dashboard=()=>page.waitForURL('**/business/dashboard');
  const workspace=()=>page.getByRole('heading',{name:'Welcome to your Business workspace'}).waitFor();
  async function login({email,password}){
   await page.goto(new URL('/business/login',web).href);
   await page.getByLabel('Email address').fill(email);
   await page.getByLabel('Password',{exact:true}).fill(password);
   await page.getByRole('button',{name:'Sign in to Business',exact:true}).click();
   await dashboard();
  }
  async function identity(){
   const me=await page.request.get(new URL('/api/platform/auth/me',web).href);
   assert.equal(me.status(),200);
   const auth=await me.json();
   assert.equal(auth.accountType,'business');
   const session=await page.request.get(new URL('/api/auth/get-session',web).href);
   assert.equal(session.status(),200);
   assert.equal((await session.json()).user.emailVerified,false);
   return auth;
  }
  async function logout(){
   const response=await page.request.post(new URL('/api/auth/sign-out',web).href,{headers:{origin:web.origin},data:{}});
   assert.equal(response.status(),200);
   const me=await page.request.get(new URL('/api/platform/auth/me',web).href);
   assert.equal(me.status(),401);
  }
  if(phase==='web-create'){
   const account=()=>({email:`business-parity-${randomUUID()}@example.test`,password:randomBytes(24).toString('base64url')+'-aA1!'});
   const webAccount=account(),mobileAccount=account();
   await page.goto(new URL('/business/register',web).href);
   await page.getByLabel('Full name').fill('Business Web acceptance');
   await page.getByLabel('Email address').fill(webAccount.email);
   await page.getByLabel('Phone number').fill('+2348012345678');
   await page.getByLabel('Password',{exact:true}).fill(webAccount.password);
   await page.getByLabel('Confirm password').fill(webAccount.password);
   await page.getByLabel(/I agree to the Fajify Terms/).check();
   await page.getByRole('button',{name:'Create account',exact:true}).click();
   await dashboard();
   await workspace();
   const registered=await identity();
   assert.deepEqual(registered.memberships,[]);
   await page.reload();
   await workspace();
   await logout();
   await login(webAccount);
   await workspace();
   assert.equal((await identity()).subject,registered.subject);
   await logout();
   const foreign=await page.request.post(new URL('/api/auth/sign-up/email',api).href,{
    headers:{'x-faji-auth-audience':'business'},data:{...account(),name:'Separate synthetic account',accountType:'business',termsAccepted:true},
   });
   assert.equal(foreign.status(),200);
   const token=(await foreign.json()).token;
   const response=await page.request.post(new URL('/api/v1/business/onboarding',api).href,{
    headers:{authorization:'Bearer '+token},data:{displayName:'Separate synthetic Web workspace'},
   });
   assert.equal(response.status(),201);
   const foreignBusinessId=(await response.json()).id;
   await fs.writeFile(path,JSON.stringify({api:api.origin,webAccount:{...webAccount,subject:registered.subject},mobileAccount,foreignBusinessId}),{mode:0o600,flag:'wx'});
   console.log('PASS Business Web signup, login, reload and logout before verification');
  }else{
   const {mobileAccount}=JSON.parse(await fs.readFile(path,'utf8'));
   await login(mobileAccount);
   const me=await identity();
   assert.equal(me.subject,mobileAccount.subject);
   assert.deepEqual(me.memberships,[{resourceType:'business',resourceId:mobileAccount.businessId,role:'owner',status:'pending'}]);
   const routes=new URL(`/api/platform/businesses/${mobileAccount.businessId}/branches`,web);
   const branches=await page.request.get(routes.href);
   assert.equal(branches.status(),200);
   assert.deepEqual((await branches.json()).map(({id,name,contact_email})=>({id,name,contact_email})),[
    {id:mobileAccount.branchId,name:'Shared branch',contact_email:'branch@example.test'},
   ]);
   await page.getByRole('button',{name:'Reservations',exact:true}).first().click();
   await page.getByText('Reservations are available after business approval.').waitFor();
   await logout();
   console.log('PASS native-created account, shared branch, pending status and transaction notice on Business Web');
  }
 }finally{await browser.close();}
}

main().catch(error=>{console.error(error.message);process.exitCode=1;});
