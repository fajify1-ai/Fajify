// Real unified Business route and API proxy; exclusively synthetic, read-only fixture.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
const origin=process.env.FINANCE_REPORT_WEB_ORIGIN??'https://127.0.0.1:3220',apiPort=Number(process.env.FINANCE_REPORT_API_PORT??4198);
assert.ok(['127.0.0.1','localhost'].includes(new URL(origin).hostname));
const biz='11111111-1111-4111-8111-111111111111',second='33333333-3333-4333-8333-333333333333',staff='44444444-4444-4444-8444-444444444444';
const branch='22222222-2222-4222-8222-222222222222',subject='fixture-finance-owner';
const event='55555555-5555-4555-8555-555555555555',otherEvent='66666666-6666-4666-8666-666666666666';
const now=Date.now(),iso=h=>new Date(now+h*3600000).toISOString();
const parts=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',timeZone:'Africa/Lagos'}).formatToParts(new Date(now));
const month=parts.find(p=>p.type==='year').value+'-'+parts.find(p=>p.type==='month').value;
const merchants={[biz]:['Finance owner','owner','approved','tickets'],[second]:['Second owner','owner','pending','reservations'],[staff]:['Staff business','staff','approved','reservations']};
const identity={subject,accountType:'business',roles:[],memberships:Object.entries(merchants).map(([resourceId,[,role,status]])=>({resourceType:'business',resourceId,role,status})),accountKyc:{status:'verified'}};
const user={id:subject,name:'Finance fixture',email:'owner@example.test',emailVerified:true,accountType:'business'};
const catalogue=[{id:event,name:'Signed adjustment concert',kind:'event',active:true,published:true,price_minor:'100000',currency:'NGN'},{id:otherEvent,name:'Upcoming concert',kind:'event',active:true,published:true,price_minor:'30000',currency:'NGN'}];
const report={month,asOf:iso(0),monthly:{grossMinor:'30000',netMinor:'2900',feeMinor:'250',unallocatedMinor:'0'},events:[
 {id:event,name:catalogue[0].name,grossMinor:'0',netMinor:'-100',feeMinor:'-50',unallocatedMinor:'0',allGrossMinor:'10000',allNetMinor:'900',paidMinor:'1000',pendingMinor:'200',uncertainMinor:'50',eligibleMinor:'0',heldMinor:'0',reviewMinor:'20',nextEligibleAt:null,estimatedEligibleAt:null},
 {id:otherEvent,name:catalogue[1].name,grossMinor:'30000',netMinor:'3000',feeMinor:'300',unallocatedMinor:'0',allGrossMinor:'30000',allNetMinor:'3000',paidMinor:'0',pendingMinor:'0',uncertainMinor:'0',eligibleMinor:'500',heldMinor:'2500',reviewMinor:'0',nextEligibleAt:null,estimatedEligibleAt:iso(30)}
],payouts:[{id:'batch-paid:'+event,eventId:event,title:catalogue[0].name,amountMinor:'1000',status:'succeeded',date:iso(-2),environment:'test'},{id:'batch-pending:'+event,eventId:event,title:catalogue[0].name,amountMinor:'200',status:'pending',date:iso(-1),environment:'test'}]};
const requests=[];
let missingOwned=false,archivedOnly=false;
const api=createServer((req,res)=>{
 const path=new URL(req.url,'http://127.0.0.1').pathname,clean=path.replace(/^\/api\/v1\//,'');
 requests.push([req.method,clean]);
 const auth=(req.headers.cookie??'').includes('better-auth.session_token=fixture');
 const merchantId=Object.keys(merchants).find(id=>clean.includes(id))??biz;
 const [name,role,status,kind]=merchants[merchantId];
 let body,code=200;
 if(path==='/api/auth/get-session')body=auth?{user,session:{id:'fixture-session',userId:subject,expiresAt:iso(1)}}:null;
 else if(!auth){code=401;body={message:'Unauthorized'};}
 else if(clean==='auth/me')body=identity;
 else if(clean.endsWith('/workspace'))body={id:merchantId,display_name:name,status,registration_kind:kind};
 else if(clean.endsWith('/payout-account'))body={data:{bankName:'Synthetic bank',accountName:'Synthetic owner',accountLast4:'6789',verification:'manual'}};
 else if(clean.endsWith('/branches'))body=merchantId===biz?[{id:branch,business_id:biz,name:'Victoria Island',active:true,address:'Lagos'}]:[];
 else if(clean.endsWith('/catalogue'))body=merchantId===biz?(archivedOnly?catalogue.map(event=>({...event,active:false})):catalogue):[];
 else if(clean.endsWith('/services'))body={listings:{}};
 else if(clean.endsWith('/overview'))body={branches:merchantId===biz?1:0,orders:0,reservations:0,catalogue_items:merchantId===biz?2:0,fulfilled_order_total_minor:'0',customer_rating:4.7,review_count:3,health_score:72};
 else if(clean.endsWith('/finance')){
  if(role==='staff'){code=403;body={message:'Finance forbidden'};}
  else if(merchantId===second&&missingOwned){code=503;body={message:'Unavailable'};}
  else body={payableMinor:'1000',recoveryDebtMinor:'0',payments:[],batches:[],accountMonth:{month,currency:'NGN',netMinor:merchantId===biz?'2900':'30000'},...(merchantId===biz?{eventLedger:report}:{})};
 }else if(clean.endsWith('/settlement-summary'))body={environment:'simulated',recipient:true,eligibleMinor:'500'};
 else if(clean.endsWith('/kyc'))body={data:{status:'verified',documents:[]}};
 else if(clean.endsWith('/unread-count'))body={data:{unread:0}};
 else if(clean.endsWith('/notifications')||clean.endsWith('/support')||clean.endsWith('/media'))body={data:{items:[],nextOffset:null}};
 else if(clean.includes('/events/')&&clean.startsWith('businesses/'+biz+'/branches/'+branch+'/events/'))body={starts_at:iso(10),ends_at:iso(20),max_guests:50,inventory:{capacity:50,issued:5,held:0,remaining:45,startsAt:iso(10),endsAt:iso(20),saleEligible:true,saleClosesAt:iso(9)}};
 else if(clean.endsWith('/availability')||clean.endsWith('/reservations')||clean.endsWith('/orders')||clean.endsWith('/hours')||clean.endsWith('/staff'))body=[];
 else{code=404;body={message:'Fixture route unavailable'};}
 res.writeHead(code,{'content-type':'application/json'});res.end(JSON.stringify(body));
});
await new Promise(resolve=>api.listen(apiPort,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',args:['--no-sandbox']});
try{
 async function open(theme){
  const page=await browser.newPage({viewport:{width:390,height:900},ignoreHTTPSErrors:true});
  page.setDefaultTimeout(30000);
  await page.context().addCookies([{name:'better-auth.session_token',value:'fixture',url:origin}]);
  await page.addInitScript(({subject,theme})=>localStorage.setItem('fajify:business:'+subject+':theme',theme),{subject,theme});
  await page.goto(origin+'/dashboard');
  await page.getByText('Finance owner',{exact:true}).first().click();
  const nav=page.getByRole('navigation',{name:'Merchant navigation'});
  await nav.getByRole('button',{name:'Earnings',exact:true}).click();
  await page.getByRole('region',{name:'Ticket sales this month',exact:true}).waitFor();
  return {page,nav};
 }
 for(const theme of ['light','dark']){
  const {page,nav}=await open(theme);
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const panel=page.getByRole('region',{name:'Ticket sales this month',exact:true});
  await panel.locator('.payout-figure').filter({hasText:/^₦29$/}).waitFor();
  assert.equal(await page.getByLabel('Event',{exact:true}).count(),0,'No event filter in reference Earnings');
  assert.equal(await page.locator('.event-operational-balances, .payout-policy, .payout-bank-card summary').count(),0,'No duplicate operational collapse controls on ticket Earnings');
  assert.equal(await page.getByText('How you get paid',{exact:true}).count(),0);
  await page.getByRole('region',{name:'Next payout',exact:true}).getByText('Payout schedule unavailable',{exact:true}).waitFor();
  await page.getByRole('img',{name:'Business score: 72 / 100',exact:true}).waitFor();
  const bank=page.getByRole('region',{name:'Bank details',exact:true});
  await bank.getByText('Synthetic bank ···· 6789',{exact:true}).waitFor();
  for(const width of [320,390,768,1024,1440]){
   await page.setViewportSize({width,height:900});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.equal(await page.locator('.merchant-shell').getAttribute('data-theme'),theme);
   const columns=page.locator('.event-earnings-column');
   const [a,b]=await Promise.all([columns.nth(0).boundingBox(),columns.nth(1).boundingBox()]);
   assert.ok(a&&b&&(width>=960?Math.abs(a.y-b.y)<=1&&b.x>a.x:b.y>=a.y+a.height-1),'Reference column order at '+width);
  }
  await bank.getByRole('button',{name:/Synthetic bank/}).click();
  await page.locator('.merchant-page-heading h1').filter({hasText:'Payout account'}).waitFor();
  const picker=page.getByLabel('Event',{exact:true});
  await picker.selectOption(event);
  await panel.locator('.payout-figure').filter({hasText:/^-₦1$/}).waitFor();
  const history=page.getByRole('region',{name:'Recent event payouts',exact:true});
  await history.getByText('Paid',{exact:true}).waitFor();
  await history.getByText('Pending',{exact:true}).waitFor();
  await history.getByText('₦10',{exact:true}).waitFor();
  assert.equal(await history.getByText('₦2',{exact:true}).count(),1);
  await picker.selectOption(otherEvent);
  await panel.locator('.payout-figure').filter({hasText:/^₦30$/}).waitFor();
  await history.getByText('No recent payouts.',{exact:true}).waitFor();
  await page.getByText('Earliest estimated eligibility',{exact:true}).waitFor();
  assert.equal(await page.getByText('Next recorded eligibility',{exact:true}).count(),0);
  await page.getByRole('region',{name:'Ledger payable',exact:true}).waitFor();
  await page.getByRole('region',{name:'Eligible for payout',exact:true}).waitFor();
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await page.getByRole('region',{name:'Ticket sales this month',exact:true}).waitFor();
  for(const width of [320,390,768,1440]){
   await page.setViewportSize({width,height:900});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.equal(await page.locator('.merchant-shell').getAttribute('data-theme'),theme);
  }
  await nav.getByRole('button',{name:'Account',exact:true}).click();
  await page.locator('.v2-account-month').getByText('₦329',{exact:true}).waitFor();
  assert.ok(!requests.some(([,path])=>path==='businesses/'+staff+'/finance'),'staff-only business must not be requested for owner monthly income');
  assert.deepEqual(errors,[]);
  await page.context().close();
 }
 // Existing event-specific reporting stays read-only for authorized managers and pending owners.
 for(const [role,status,archived] of [['manager','approved',false],['owner','pending',false],['manager','approved',true]]){
  merchants[biz][1]=role;merchants[biz][2]=status;archivedOnly=archived;
  identity.memberships=Object.entries(merchants).map(([resourceId,[,role,status]])=>({resourceType:'business',resourceId,role,status}));
  const start=requests.length,{page,nav}=await open('dark');
  assert.equal(await page.getByLabel('Event',{exact:true}).count(),0);
  assert.equal(await page.getByRole('button',{name:'Withdraw',exact:true}).count(),0);
  if(role==='manager')assert.equal(await page.getByRole('region',{name:'Bank details',exact:true}).getByRole('button').count(),0);
  await nav.getByRole('button',{name:'Events',exact:true}).click();
  if(!archived)await page.getByRole('button',{name:'Open Signed adjustment concert',exact:true}).click();
  await page.getByRole('button',{name:'Sales stats',exact:false}).click();
  const picker=page.getByLabel('Event',{exact:true});
  await picker.waitFor();
  if(archived)await picker.selectOption(event);else assert.equal(await picker.inputValue(),event);
  await page.getByRole('region',{name:'Ticket sales this month',exact:true}).locator('.payout-figure').filter({hasText:/^-₦1$/}).waitFor();
  assert.equal(await page.getByRole('region',{name:'Bank details',exact:true}).count(),0);
  assert.equal(await page.getByRole('button',{name:'Withdraw',exact:true}).count(),0);
  if(role==='manager')assert.ok(!requests.slice(start).some(([,path])=>path.endsWith('/payout-account')||path.endsWith('/live-settlement')),'Manager does not request owner-only bank data');
  await picker.selectOption(otherEvent);
  await page.getByRole('region',{name:'Ticket sales this month',exact:true}).locator('.payout-figure').filter({hasText:/^₦30$/}).waitFor();
  await page.context().close();
 }
 merchants[biz][1]='owner';merchants[biz][2]='approved';archivedOnly=false;
 identity.memberships=Object.entries(merchants).map(([resourceId,[,role,status]])=>({resourceType:'business',resourceId,role,status}));
 missingOwned=true;
 const {page,nav}=await open('light');
 await nav.getByRole('button',{name:'Account',exact:true}).click();
 await page.locator('.v2-account-business').filter({hasText:'Second owner'}).waitFor();
 await page.locator('.v2-account-month').getByText('—',{exact:true}).waitFor();
 assert.ok(!requests.some(([method])=>method!=='GET'),'report review is read-only');
 console.log('PASS: reference ticket Earnings layout at five widths per theme; no extra controls, real masked bank row, score, payout status and timing, owner bank navigation, retained event-specific signed net and withdrawals, owned-business monthly income excludes staff.');
 await page.context().close();
}finally{await browser.close();api.closeAllConnections();await new Promise(resolve=>api.close(resolve));}
