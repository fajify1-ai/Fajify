const {createServer}=require('node:http'),https=require('node:https'),fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('../apps/customer_web/node_modules/playwright');
const root=require('node:path').resolve(__dirname,'../apps/admin_web');
const certDir=process.env.FAJI_BROWSER_CERT_DIR;
if(!certDir||process.env.GITHUB_ACTIONS!=='true')throw Error('Hosted disposable browser fixture required');
const origin='https://127.0.0.1:3343',api='http://127.0.0.1:3341';
const revisions=['01234567-89ab-4cde-8fab-0123456789ab','11234567-89ab-4cde-8fab-0123456789ab','21234567-89ab-4cde-8fab-0123456789ab','31234567-89ab-4cde-8fab-0123456789ab'];
const status={managed:true,configured:false,revision:revisions[0],draft:null,active:null,testedAt:null,canActivate:false};
const calls=[];
const headScopes=['operations.read','audit.read','governance.read','governance.write','identity.write','finance.read','finance.write','support.read','support.write','integrations.read','reports.read','monitoring.read','incidents.write','waitlist.read','business_waitlist.read'];
let mode='head';
function json(res,status,body){res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(body));}
const backend=createServer(async(req,res)=>{
 const path=new URL(req.url,api).pathname;let body='';for await(const c of req)body+=c;
 let data;try{data=JSON.parse(body)}catch{data={}}
 if(path==='/api/v1/auth/admin-session')return json(res,200,{subject:mode,roles:['platform-admin'],accountType:'admin'});
 if(path==='/api/v1/admin/access/manager')return json(res,200,{canManageAdmins:mode==='head',managerSubject:mode==='head'?'head':null,scopes:mode==='staff'?['integrations.read']:headScopes});
 if(path==='/api/v1/admin/operations/attention')return json(res,200,[]);
 if(path==='/api/v1/admin/settings/maps')return json(res,200,{});
 if(path==='/api/v1/admin/settings/firebase')return json(res,200,{configured:false,androidConfigured:false,enabled:false,projectId:null,revision:'empty'});
 if(path==='/api/auth/faji/step-up'){calls.push('stepup');assert.equal(data.password,'synthetic-account-password');assert.equal(data.code,'123456');return json(res,201,{verified:true});}
 if(path.startsWith('/api/v1/admin/settings/email')){
  if(mode!=='head'){calls.push('denied email route');return json(res,403,{})}
  if(req.method==='GET')return json(res,200,status);
  assert.equal(calls.pop(),'stepup','write must follow real step-up request');
  assert.equal(data.revision,status.revision);
  if(path.endsWith('/test')){assert.deepEqual(Object.keys(data),['revision']);status.testedAt='2026-01-01T00:00:00.000Z';status.canActivate=true;status.revision=revisions[2];}
  else if(path.endsWith('/activation')){assert.equal(data.enabled,true);status.active=status.draft;status.revision=revisions[3];}
  else {assert.equal(data.region,'eu-north-1');assert.equal(data.port,2465);assert.equal(data.sender,'auth@fixture.test');assert.equal(data.username,'SYNTHETICUSERNAME123');assert.equal(data.password,'SyntheticPassword123+/=');status.configured=true;status.draft={region:data.region,port:data.port,sender:data.sender};status.revision=revisions[1];}
  return json(res,200,{...status,password:'unexpected-secret-redacted',draft:{...status.draft,password:'unexpected-secret-redacted'}});
 }
 return json(res,200,{items:[],nextOffset:null});
});
const tls=https.createServer({key:fs.readFileSync(certDir+'/tls.key'),cert:fs.readFileSync(certDir+'/tls.crt')},(req,res)=>{
 const upstream=require('node:http').request({hostname:'127.0.0.1',port:3342,path:req.url,method:req.method,headers:{...req.headers,'x-forwarded-proto':'https'}},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res)});upstream.on('error',()=>{res.writeHead(502);res.end()});req.pipe(upstream);
});
const listen=(s,p)=>new Promise(resolve=>s.listen(p,'127.0.0.1',resolve));
(async()=>{
 await listen(backend,3341);await listen(tls,3343);
 const server=spawn('node',[root+'/node_modules/next/dist/bin/next','start','-p','3342','-H','127.0.0.1'],{cwd:root,env:{...process.env,FAJI_API_URL:api,FAJI_WEB_ORIGIN:origin,FAJI_WEB_ORIGINS:origin,FAJI_ALLOW_INTERNAL_HTTP:'true',NODE_ENV:'production'},stdio:['ignore','pipe','pipe']});
 server.stdout.on('data',d=>process.stdout.write(d));server.stderr.on('data',d=>process.stderr.write(d));
 let browser;
 try{
  for(let i=0;i<60;i++){try{const r=await fetch('http://127.0.0.1:3342/login');if(r.ok)break}catch{}await new Promise(r=>setTimeout(r,500));}
  browser=await chromium.launch({executablePath:process.env.FAJI_BROWSER_EXECUTABLE,args:['--no-sandbox']});
  const context=await browser.newContext({ignoreHTTPSErrors:true});
  await context.addCookies([{name:'better-auth.session_token',value:'synthetic-session',url:origin,secure:true,httpOnly:true}]);
  const page=await context.newPage();page.on('dialog',d=>d.accept());
  await page.goto(origin+'/dashboard?view=settings');
  await page.getByRole('heading',{name:'Email configuration'}).waitFor();
  await page.getByRole('button',{name:'Save draft'}).waitFor();
  for(const [label,value] of [['SES region','eu-north-1'],['Verified sender address','auth@fixture.test'],['SMTP username','SYNTHETICUSERNAME123'],['SMTP password','SyntheticPassword123+/=']])await page.getByLabel(label,{exact:true}).fill(value);
  const port=page.locator('select[name="port"]');await port.waitFor({state:'visible'});
  assert.deepEqual(await port.locator('option').evaluateAll(options=>options.map(o=>o.value)),['2465','2587','587','465']);assert.equal(await port.inputValue(),'2465');
  await port.selectOption('2587');await port.selectOption('2465');
  const emailPanel=page.locator('section').filter({has:page.getByRole('heading',{name:'Email configuration',exact:true})});
  const proof=async()=>{await emailPanel.getByLabel('Account password',{exact:true}).fill('synthetic-account-password');await emailPanel.getByLabel('Authenticator code',{exact:true}).fill('123456')};
  await proof();await emailPanel.getByRole('button',{name:'Save draft',exact:true}).click();await page.getByText('Draft saved securely. Current delivery is unchanged.').waitFor();
  assert.equal(await page.getByLabel('SMTP password',{exact:true}).inputValue(),'');
  await proof();await page.getByRole('button',{name:'Send test to Head Administrator'}).click();await page.getByText('SMTP accepted the test. Check that it arrived in your mailbox before activating.').waitFor();
  await proof();await page.getByRole('button',{name:'Activate tested draft'}).click();await page.getByText('Email delivery activated.').waitFor();
  assert.equal(await page.getByLabel('SMTP username',{exact:true}).inputValue(),'');
  assert.equal(await page.getByText('unexpected-secret-redacted').count(),0);
  await page.screenshot({path:certDir+'/email-settings.png',fullPage:true});
  mode='staff';await page.goto(origin+'/dashboard?view=settings');await page.getByText('You do not have permission to open this workspace.',{exact:true}).waitFor();
  assert.equal(await page.getByRole('heading',{name:'Firebase Cloud Messaging'}).count(),0);assert.equal(await page.getByRole('heading',{name:'Email configuration'}).count(),0);assert.ok(!calls.includes('denied email route'));
  console.log('PASS: production Admin browser Head-only settings, MFA before writes, save/test/activate, no credential echo, scoped staff cannot open Head-only platform settings.');
 }finally{if(browser)await browser.close();server.kill();tls.close();backend.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
