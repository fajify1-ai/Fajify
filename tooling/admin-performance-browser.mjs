// Synthetic Admin dashboard only, against the actual standalone image over loopback TLS.
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(new URL('../apps/customer_web/package.json',import.meta.url));
const {chromium}=require('playwright');
const origin=process.env.ADMIN_TEST_ORIGIN??'https://127.0.0.1:3220';
const port=Number(process.env.ADMIN_TEST_API_PORT??4191);
assert.ok(['127.0.0.1','localhost'].includes(new URL(origin).hostname));
const scopes=['operations.read','audit.read','governance.read','governance.write','identity.write','finance.read','finance.write','support.read','support.write','integrations.read','reports.read','monitoring.read','incidents.write','waitlist.read','business_waitlist.read'];
const timestamp='2027-01-01T10:00:00.000Z';
const rows=Array.from({length:7},(_,i)=>({id:'11111111-1111-4111-8111-'+String(i+1).padStart(12,'0'),displayName:'Synthetic application '+String(i+1).padStart(2,'0'),status:'pending',createdAt:timestamp}));
const payment={id:'22222222-2222-4222-8222-222222222222',amountMinor:'1000',currency:'NGN',createdAt:timestamp,status:'pending'};
const caseA={id:'33333333-3333-4333-8333-333333333333',subject:'Synthetic case Alpha',status:'open',priority:'normal'};
const caseB={id:'44444444-4444-4444-8444-444444444444',subject:'Synthetic case Beta',status:'open',priority:'normal'};
let releaseB,startedB;const gateB=new Promise(r=>{releaseB=r}),bRequest=new Promise(r=>{startedB=r});
const calls=[];
const api=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1'),path=url.pathname,token=req.headers.cookie??'';
 const who=token.includes('fixture-governance')?'governance':token.includes('fixture-head')?'head':'anonymous';
 calls.push({who,path,method:req.method,limit:url.searchParams.get('limit')});
 const send=(status,body)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(body));};
 if(who==='anonymous')return send(401,{message:'Sign in'});
 assert.equal(req.method,'GET','No privileged writes or provider operations in performance fixture');
 if(path==='/api/v1/auth/admin-session')return send(200,{subject:who,roles:['platform-admin'],accountType:'admin'});
 if(path==='/api/v1/admin/access/manager')return send(200,{canManageAdmins:who==='head',managerSubject:who==='head'?'head':null,scopes:who==='head'?scopes:['governance.read']});
 if(path==='/api/v1/admin/operations/attention')return send(200,[{queue:'business_approvals',count:7,oldestAt:timestamp,urgentCount:0},{queue:'account_kyc',count:0,oldestAt:null,urgentCount:0}]);
 if(path==='/api/v1/admin/governance/kyc')return send(200,{items:[],nextOffset:null});
 if(path==='/api/v1/admin/governance/approvals')return send(200,{items:rows.slice(0,Number(url.searchParams.get('limit')??50)),nextOffset:null});
 if(path==='/api/v1/admin/finance/simulations'){assert.equal(who,'head','Governance-only account must not fetch payment rows');return send(200,{items:[payment],nextOffset:null});}
 if(path==='/api/v1/admin/support/cases'){assert.equal(who,'head');return send(200,{items:url.searchParams.get('state')==='closed'?[]:[caseA,caseB],nextOffset:null});}
 if(path==='/api/v1/admin/support/cases/'+caseA.id)return send(200,{...caseA,messages:{items:[{id:'alpha-message',body:'Private Alpha fixture message',authorKind:'customer',createdAt:timestamp}],nextOffset:null}});
 if(path==='/api/v1/admin/support/cases/'+caseB.id){startedB();await gateB;return send(200,{...caseB,messages:{items:[{id:'beta-message',body:'Private Beta fixture message',authorKind:'customer',createdAt:timestamp}],nextOffset:null}});}
 return send(503,{message:'Fixture route intentionally unavailable'});
});
await new Promise(resolve=>api.listen(port,'127.0.0.1',resolve));
let browser;
const count=(who,p)=>calls.filter(x=>x.who===who&&x.path==='/api/v1/'+p).length;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',args:['--no-sandbox']});
 async function open(who){
  const context=await browser.newContext({viewport:{width:1440,height:980},ignoreHTTPSErrors:true});
  await context.addCookies([{name:'better-auth.session_token',value:'fixture-'+who,url:origin,secure:origin.startsWith('https:'),httpOnly:true}]);
  const page=await context.newPage(),errors=[],managerBrowser=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',req=>{if(new URL(req.url()).pathname==='/api/platform/admin/access/manager')managerBrowser.push(1);});
  await page.goto(origin+'/dashboard?view=account-kyc');
  await page.getByText('No account identity reviews are waiting.',{exact:true}).waitFor();
  await page.waitForLoadState('networkidle');
  return {context,page,errors,managerBrowser};
 }
 const head=await open('head'),page=head.page;
 const nav=page.getByRole('navigation',{name:'Platform administration'});
 assert.equal(count('head','admin/access/manager'),1);
 assert.equal(head.managerBrowser.length,0,'Fresh permissions are server-rendered; no browser waterfall');
 assert.equal(count('head','admin/governance/approvals'),0);
 assert.equal(count('head','admin/finance/simulations'),0);
 assert.equal(count('head','admin/operations/attention'),1);
 await page.getByRole('button',{name:'Search the admin workspace',exact:true}).click();
 const search=page.getByRole('textbox',{name:'Search navigation and queue items'});
 await search.fill('Synthetic application 07');
 await page.getByRole('region',{name:'Business application results'}).getByRole('button',{name:/Synthetic application 07/}).waitFor();
 await search.fill(payment.id);
 await page.getByRole('region',{name:'Payment simulation results'}).getByRole('button',{name:/Open simulation queue/}).waitFor();
 await page.keyboard.press('Escape');
 assert.equal(count('head','admin/governance/approvals'),1);
 assert.equal(count('head','admin/finance/simulations'),1);
 // Warm queues remain available for overview and search without fetching twice.
 await nav.getByRole('button',{name:'Overview',exact:true}).click();
 await page.getByRole('heading',{name:'Needs attention',exact:true}).waitFor();
 await page.waitForLoadState('networkidle');
 assert.equal(count('head','admin/operations/attention'),2);
 assert.equal(count('head','admin/governance/approvals'),1);
 assert.equal(count('head','admin/finance/simulations'),1);
 await nav.getByRole('button',{name:'Support cases',exact:true}).click();
 await page.getByRole('button',{name:/Synthetic case Alpha/}).waitFor();
 await page.waitForLoadState('networkidle');
 assert.equal(count('head','admin/operations/attention'),2,'Leaving Overview must not refetch Attention');
 await page.getByRole('button',{name:/Synthetic case Alpha/}).click();
 await page.getByText('Private Alpha fixture message',{exact:true}).waitFor();
 await page.getByRole('button',{name:/Synthetic case Beta/}).click();
 await bRequest;
 assert.equal(await page.getByText('Private Alpha fixture message',{exact:true}).count(),0);
 assert.equal(await page.getByRole('button',{name:'Send reply',exact:true}).count(),0,'Never expose a previous case’s actions under a new case ID');
 releaseB();
 await page.getByText('Private Beta fixture message',{exact:true}).waitFor();
 await page.getByLabel('Case status',{exact:true}).selectOption('closed');
 await page.getByText('No closed support cases were returned.',{exact:true}).waitFor();
 assert.equal(await page.getByText('Private Beta fixture message',{exact:true}).count(),0);
 assert.deepEqual(head.errors,[]);
 await head.context.close();
 const staff=await open('governance');
 assert.equal(count('governance','admin/governance/approvals'),0);
 assert.equal(count('governance','admin/finance/simulations'),0);
 await staff.page.getByRole('button',{name:'Search the admin workspace',exact:true}).click();
 await staff.page.getByRole('textbox',{name:'Search navigation and queue items'}).fill('Synthetic application 07');
 await staff.page.getByRole('region',{name:'Business application results'}).getByRole('button',{name:/Synthetic application 07/}).waitFor();
 assert.equal(count('governance','admin/governance/approvals'),1);
 assert.equal(count('governance','admin/finance/simulations'),0);
 assert.deepEqual(staff.errors,[]);
 await staff.context.close();
 const anon=await browser.newPage({ignoreHTTPSErrors:true});
 await anon.goto(origin+'/dashboard?view=settings');await anon.waitForURL('**/login');
 assert.equal(await anon.locator('.admin-shell').count(),0);
 await anon.close();
 console.log('PASS Admin request budget: direct scoped entry, server permissions, on-demand full queue search, Overview entrance/departure, cross-role denial, fresh support record controls and anonymous guard.');
}finally{releaseB();if(browser)await browser.close();api.closeAllConnections();await new Promise(resolve=>api.close(resolve));}
