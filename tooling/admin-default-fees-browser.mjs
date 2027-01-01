import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.FAJI_BROWSER_PLAYWRIGHT_MODULE??'../apps/customer_web/node_modules/playwright');
const adminRoot=fileURLToPath(new URL('../apps/admin_web/',import.meta.url));
const appOrigin='http://127.0.0.1:3260',upstreamOrigin='http://127.0.0.1:4260';
const scopes=['operations.read','audit.read','governance.read','governance.write','identity.write','finance.read','finance.write','support.read','support.write','integrations.read','reports.read','monitoring.read','incidents.write','waitlist.read','business_waitlist.read'];
const fees={ticket:{commissionBps:800,version:1},reservation:{commissionBps:3000,version:1},order:{commissionBps:1000,version:1},package:{commissionBps:1000,version:1},other:{commissionBps:1000,version:1}};
let stepUps=0,updates=0,reads=0,stepUp=false,conflict=false,failRead=false,badStepUp=false;
const writeBodies=[];
const server=createServer(async(req,res)=>{
 let raw='';for await(const chunk of req)raw+=chunk;
 let body;try{body=raw?JSON.parse(raw):null;}catch{body=null;}
 const send=(status,data)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data));};
 const cookie=req.headers.cookie||'',owner=cookie.includes('head-test');
 const route=new URL(req.url,upstreamOrigin).pathname;
 if(route==='/api/v1/auth/admin-session')return send(200,{subject:owner?'head':'finance',roles:['platform-admin'],accountType:'admin'});
 if(route==='/api/v1/admin/access/manager')return send(200,{canManageAdmins:owner,managerSubject:owner?'head':null,scopes:owner?scopes:['finance.read','finance.write']});
 if(route==='/api/v1/admin/finance/default-fees'){reads++;if(!owner)return send(403,{message:'Forbidden'});if(failRead)return send(503,{message:'Unavailable'});return send(200,{data:fees});}
 if(route==='/api/auth/faji/step-up'){assert.ok(owner);assert.equal(body.password,'synthetic-password');assert.equal(body.code,'123456');stepUps++;if(badStepUp)return send(403,{message:'Forbidden'});stepUp=true;return send(200,{ok:true});}
 if(/^\/api\/v1\/admin\/finance\/default-fees\/(ticket|reservation|order|package|other)$/.test(route)&&req.method==='POST'){
  updates++;const kind=route.split('/').at(-1);writeBodies.push({kind,body});assert.ok(owner&&stepUp);stepUp=false;
  if(conflict){conflict=false;fees[kind]={commissionBps:925,version:fees[kind].version+1};return send(409,{message:'Conflict'});}
  assert.equal(body.expectedVersion,fees[kind].version);assert.ok(Number.isSafeInteger(body.commissionBps));assert.deepEqual(Object.keys(body).sort(),['commissionBps','expectedVersion']);
  fees[kind]={commissionBps:body.commissionBps,version:fees[kind].version+1};return send(200,{data:{kind,...fees[kind]}});
 }
 if(route==='/api/v1/admin/operations/attention')return send(200,[]);
 if(['/api/v1/admin/governance/approvals','/api/v1/admin/finance/simulations'].includes(route))return send(200,{items:[],nextOffset:null});
 return send(503,{message:'Fixture intentionally unavailable'});
});
await new Promise(r=>server.listen(4260,'127.0.0.1',r));
const processServer=spawn('node',['node_modules/next/dist/bin/next','dev','-p','3260','-H','127.0.0.1'],{cwd:adminRoot,env:{...process.env,FAJI_API_URL:upstreamOrigin,FAJI_WEB_ORIGIN:appOrigin,NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','inherit','inherit']});
let browser;
try{
 for(let i=0;i<60;i++){try{await fetch(appOrigin+'/login');break;}catch{await new Promise(r=>setTimeout(r,1000));}}
 browser=await chromium.launch({executablePath:process.env.FAJI_BROWSER_EXECUTABLE,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
 const context=await browser.newContext({viewport:{width:1440,height:980}});
 await context.addCookies([{name:'better-auth.session_token',value:'head-test',url:appOrigin,httpOnly:true}]);
 const page=await context.newPage();
 page.on('pageerror',error=>console.log('PAGE_ERROR',error.message));
 await page.goto(appOrigin+'/dashboard?view=settings');
 const section=page.getByRole('region',{name:'Default platform fees'});
 await section.getByRole('heading',{name:'Tickets',exact:true}).waitFor({timeout:60000});
 for(const value of ['8%','30%'])await section.getByText(value,{exact:true}).waitFor();assert.equal(await section.getByText('10%',{exact:true}).count(),3);
 assert.equal(updates,0);
 await section.getByRole('button',{name:'Edit tickets'}).click();
 let form=section.getByRole('form',{name:'Edit tickets default fee'});
 await form.getByLabel('Commission percentage').fill('100.01');
 assert.equal(await form.getByRole('button',{name:'Save tickets fee'}).isDisabled(),true);
 await form.getByLabel('Commission percentage').fill('8.75');
 await form.getByLabel('Account password').fill('synthetic-password');
 await form.getByLabel('Authenticator or recovery code').fill('123456');
 await form.getByRole('button',{name:'Save tickets fee'}).click();
 await section.getByRole('status').filter({hasText:'Tickets default saved · 8.75% · Version 2.'}).waitFor();
 assert.equal(stepUps,1);assert.equal(updates,1);assert.deepEqual(fees.reservation,{commissionBps:3000,version:1});assert.deepEqual(fees.other,{commissionBps:1000,version:1});assert.deepEqual(fees.order,{commissionBps:1000,version:1});assert.deepEqual(fees.package,{commissionBps:1000,version:1});
 await section.getByRole('button',{name:'Edit tickets'}).click();
 form=section.getByRole('form',{name:'Edit tickets default fee'});
 assert.equal(await form.getByLabel('Account password').inputValue(),'');
 await form.getByLabel('Commission percentage').fill('9');
 await form.getByLabel('Account password').fill('synthetic-password');
 await form.getByLabel('Authenticator or recovery code').fill('123456');
 conflict=true;
 await form.getByRole('button',{name:'Save tickets fee'}).click();
 await section.getByRole('alert').filter({hasText:'The change could not be confirmed'}).waitFor();
 assert.equal(await section.getByText('8.75%',{exact:true}).isVisible(),true);
 assert.equal(await form.getByRole('button',{name:'Save tickets fee'}).isDisabled(),true);
 await section.getByRole('button',{name:'Refresh fees'}).click();
 await section.getByText('9.25%',{exact:true}).waitFor();
 assert.equal(await section.getByRole('form').count(),0);
 // Failed MFA never issues a fee write.
 await section.getByRole('button',{name:'Edit reservations'}).click();
 form=section.getByRole('form',{name:'Edit reservations default fee'});
 await form.getByLabel('Commission percentage').fill('31');
 await form.getByLabel('Account password').fill('synthetic-password');
 await form.getByLabel('Authenticator or recovery code').fill('123456');
 badStepUp=true;
 await form.getByRole('button',{name:'Save reservations fee'}).click();
 await section.getByRole('alert').filter({hasText:'Unable to confirm Head Administrator access'}).waitFor();
 assert.equal(updates,2);badStepUp=false;
 assert.equal(await form.getByLabel('Account password').inputValue(),'');
 await section.getByRole('button',{name:'Refresh fees'}).click();
 await section.getByText('9.25%',{exact:true}).waitFor();
 // Every category reaches its own endpoint, with its own revision.
 for(const [label,kind,rate] of [['reservations','reservation','32.25'],['orders','order','11.25'],['packages','package','12.5'],['other services','other','13.75']]){
  await section.getByRole('button',{name:'Edit '+label}).click();
  form=section.getByRole('form',{name:'Edit '+label+' default fee'});
  await form.getByLabel('Commission percentage').fill(rate);
  await form.getByLabel('Account password').fill('synthetic-password');
  await form.getByLabel('Authenticator or recovery code').fill('123456');
  await form.getByRole('button',{name:'Save '+label+' fee'}).click();
  await section.getByRole('status').filter({hasText:'default saved'}).waitFor();
  assert.equal(fees[kind].commissionBps,Math.round(Number(rate)*100));
  assert.equal(fees[kind].version,2);
 }
 assert.equal(fees.ticket.commissionBps,925);assert.equal(fees.ticket.version,3);
 // Responsive and keyboard paths.
 for(const [width,height] of [[320,780],[390,844],[768,1024],[1440,980]]){
  await page.setViewportSize({width,height});
  await section.getByRole('button',{name:'Edit other services'}).click();
  form=section.getByRole('form',{name:'Edit other services default fee'});
  assert.equal(await form.getByLabel('Commission percentage').evaluate(e=>document.activeElement===e),true);
  assert.ok(await section.evaluate(e=>e.scrollWidth<=e.clientWidth+2),'Fee panel overflows '+width);
  assert.ok(await form.evaluate(e=>e.scrollWidth<=e.clientWidth+2),'Fee editor overflows '+width);
  await form.getByRole('button',{name:'Cancel'}).click();
 }
 // Read failure shows no made-up rates.
 failRead=true;await section.getByRole('button',{name:'Refresh fees'}).click();
 await section.getByRole('alert').filter({hasText:'Unable to load platform fees'}).waitFor();
 assert.equal(await section.getByRole('button',{name:'Edit tickets'}).count(),0);failRead=false;
 await section.getByRole('button',{name:'Refresh fees'}).click();await section.getByText('9.25%',{exact:true}).waitFor();
 // Finance admin with all fee scopes but no Head Admin status cannot open platform settings.
 const other=await browser.newContext({viewport:{width:1440,height:980}});
 await other.addCookies([{name:'better-auth.session_token',value:'finance-test',url:appOrigin,httpOnly:true}]);
 const delegated=await other.newPage();const before=reads;await delegated.goto(appOrigin+'/dashboard?view=settings');
 await delegated.getByRole('button',{name:'Payments & commissions'}).first().waitFor({timeout:30000});
 assert.equal(await delegated.getByRole('region',{name:'Default platform fees'}).count(),0);
 assert.equal(reads,before);
 await other.close();await context.close();
 console.log('PASS actual Admin route: 5 independent rates, step-up, CAS conflict/refresh, false-success prevention, failed MFA, 4 responsive keyboard layouts, unavailable state and delegated access denied.',JSON.stringify(writeBodies));
}finally{await browser?.close();processServer.kill('SIGTERM');server.close();}
