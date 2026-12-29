const {createServer}=require('node:http'),https=require('node:https'),fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('../apps/customer_web/node_modules/playwright');
const root=require('node:path').resolve(__dirname,'../apps/admin_web'),certDir=process.env.FAJI_BROWSER_CERT_DIR;
if(!certDir||process.env.GITHUB_ACTIONS!=='true')throw Error('Hosted disposable browser only');
const origin='https://127.0.0.1:3343',api='http://127.0.0.1:3341';
const status={email:'head@fixture.test',emailVerified:false,mfaEnrolled:false};
let proof=false,requested=false,failedOnce=false;
function json(res,status,body,headers={}){res.writeHead(status,{'content-type':'application/json',...headers});res.end(JSON.stringify(body));}
const backend=createServer(async(req,res)=>{
 const path=new URL(req.url,api).pathname;let raw='';for await(const chunk of req)raw+=chunk;
 let body;try{body=JSON.parse(raw)}catch{body={}}
 const hasSession=(req.headers.cookie??'').includes('synthetic-session');
 if(path==='/api/auth/sign-in/email'){
  assert.equal(body.email,status.email);assert.equal(req.headers['x-faji-auth-audience'],'admin');
  return json(res,200,{user:{email:status.email}}, {'Set-Cookie':'__Secure-better-auth.session_token=synthetic-session; Path=/; HttpOnly; Secure; SameSite=Lax'});
 }
 if(path==='/api/v1/auth/admin-session')return json(res,403,{});
 if(!hasSession)return json(res,401,{});
 if(path==='/api/v1/admin/head-bootstrap')return json(res,200,{...status,secret:'must-not-render'});
 if(path==='/api/auth/two-factor/enable')return json(res,200,{totpURI:'otpauth://totp/Fajify?secret=SYNTHETICKEY123',backupCodes:['synthetic-recovery-code']});
 if(path==='/api/auth/two-factor/verify-totp'){assert.equal(body.code,'123456');status.mfaEnrolled=true;return json(res,200,{verified:true});}
 if(path==='/api/auth/faji/step-up'){assert.equal(body.code,'123456');proof=true;return json(res,201,{verified:true});}
 if(path==='/api/v1/admin/head-bootstrap/request'){
  assert.ok(proof);proof=false;assert.equal(body.username,'SYNTHETICUSERNAME123');assert.equal(body.password,'SyntheticPassword123+/=');assert.equal(body.sender,'auth@fixture.test');assert.equal(body.region,'eu-north-1');assert.equal(body.port,2465);assert.equal('recipient' in body,false);
  if(!failedOnce){failedOnce=true;return json(res,503,{error:{code:'SMTP_AUTH_REJECTED',message:'must-not-render',password:'must-not-render'}});}
  requested=true;return json(res,200,{accepted:true,password:'must-not-render'});
 }
 if(path==='/api/v1/admin/head-bootstrap/verify'){
  assert.ok(proof&&requested);proof=false;assert.equal(body.code,'12345678');status.emailVerified=true;return json(res,200,{verified:true,code:'must-not-render'});
 }
 return json(res,404,{});
});
const tls=https.createServer({key:fs.readFileSync(certDir+'/tls.key'),cert:fs.readFileSync(certDir+'/tls.crt')},(req,res)=>{
 const upstream=require('node:http').request({hostname:'127.0.0.1',port:3342,path:req.url,method:req.method,headers:{...req.headers,'x-forwarded-proto':'https'}},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res)});upstream.on('error',()=>{res.writeHead(502);res.end()});req.pipe(upstream);
});
const listen=(s,p)=>new Promise(resolve=>s.listen(p,'127.0.0.1',resolve));
(async()=>{
 await listen(backend,3341);await listen(tls,3343);
 const server=spawn('node',[root+'/node_modules/next/dist/bin/next','start','-p','3342','-H','127.0.0.1'],{cwd:root,env:{...process.env,FAJI_API_URL:api,FAJI_WEB_ORIGIN:origin,FAJI_WEB_ORIGINS:origin,FAJI_ALLOW_INTERNAL_HTTP:'true',NODE_ENV:'production',FAJI_HEAD_BOOTSTRAP_ENABLED:'true'},stdio:['ignore','pipe','pipe']});
 server.stdout.on('data',d=>process.stdout.write(d));server.stderr.on('data',d=>process.stderr.write(d));
 let browser;
 try{
  for(let i=0;i<60;i++){try{if((await fetch('http://127.0.0.1:3342/head-setup')).ok)break;}catch{}await new Promise(r=>setTimeout(r,500));}
  browser=await chromium.launch({executablePath:process.env.FAJI_BROWSER_EXECUTABLE,args:['--no-sandbox']});
  const context=await browser.newContext({ignoreHTTPSErrors:true}),page=await context.newPage();
  await page.goto(origin+'/head-setup');
  await page.getByLabel('Head work email',{exact:true}).fill(status.email);
  await page.getByLabel('Your password',{exact:true}).fill('synthetic-head-password');
  await page.getByRole('button',{name:'Sign in to setup'}).click();
  await page.getByRole('heading',{name:'1. Enroll an authenticator'}).waitFor();
  await page.getByLabel('Account password',{exact:true}).fill('synthetic-head-password');
  await page.getByRole('button',{name:'Generate authenticator key'}).click();
  await page.getByText('SYNTHETICKEY123',{exact:true}).waitFor();
  await page.getByLabel('Authenticator code',{exact:true}).fill('123456');
  await page.getByRole('button',{name:'Verify enrollment'}).click();
  await page.getByRole('heading',{name:'2. Verify your mailbox'}).waitFor();
  await page.getByRole('button',{name:'I saved my codes'}).click();
  const send=page.locator('form').filter({has:page.getByRole('heading',{name:'2. Verify your mailbox'})});
  await send.getByLabel('SES region',{exact:true}).fill('eu-north-1');
  const port=send.locator('select[name="port"]');
  await port.waitFor({state:'visible'});
  assert.deepEqual(await port.locator('option').evaluateAll(options=>options.map(o=>o.value)),['2465','2587','587','465']);
  assert.equal(await port.inputValue(),'2465');
  await port.selectOption('2587');await port.selectOption('2465');
  async function attempt(){
    await send.getByLabel('SES region',{exact:true}).fill('eu-north-1');
    await send.getByLabel('Verified sender address',{exact:true}).fill('auth@fixture.test');
    await send.getByLabel('SES SMTP username',{exact:true}).fill('SYNTHETICUSERNAME123');
    await send.getByLabel('SES SMTP password',{exact:true}).fill('SyntheticPassword123+/=');
    await send.getByLabel('Account password',{exact:true}).fill('synthetic-head-password');
    await send.getByLabel('Fresh authenticator code',{exact:true}).fill('123456');
    await send.getByRole('button',{name:'Send verification code to my mailbox'}).click();
  }
  await attempt();
  await page.getByRole('alert').filter({hasText:'SES rejected SMTP authentication.'}).waitFor();
  assert.equal(await send.getByLabel('SES SMTP password',{exact:true}).inputValue(),'');
  assert.equal(await page.getByText('must-not-render').count(),0);
  await attempt();
  await page.getByText('SES accepted the verification message. Check your Head Administrator Gmail inbox.').waitFor();
  assert.equal(await send.getByLabel('SES SMTP password',{exact:true}).inputValue(),'');
  const verify=page.locator('form').filter({has:page.getByRole('heading',{name:'3. Confirm the email code'})});
  await verify.getByLabel('Email verification code',{exact:true}).fill('12345678');
  await verify.getByLabel('Account password',{exact:true}).fill('synthetic-head-password');
  await verify.getByLabel('Fresh authenticator code',{exact:true}).fill('123456');
  await verify.getByRole('button',{name:'Verify mailbox'}).click();
  await page.getByText('Both authentication proofs are complete.',{exact:false}).waitFor();
  assert.equal(await page.getByText('must-not-render').count(),0);
  await page.goto(origin+'/dashboard');await page.waitForURL('**/login');
  console.log('PASS: actual Admin browser signs into locked setup, enrolls authenticator, sends and confirms mailbox code, clears secrets, retains denied dashboard.');
 }finally{if(browser)await browser.close();server.kill();tls.close();backend.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
