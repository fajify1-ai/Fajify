// Isolated browser contract: the local fixture records requests; it never moves funds.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
const origin=process.env.WEB_TEST_ORIGIN??'http://127.0.0.1:49303';
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
const output=process.env.WEB_EVIDENCE_DIR;
if(output)await mkdir(output,{recursive:true});
const business='dc886bf0-2d05-4d61-8db2-b9593621f4a5', branch='59c97d11-805b-4f4e-94fa-11bc9e71bdf8';
const subject='local-bank-fixture';
const paidPayment='1935f085-30d9-4d53-9f15-ac0c700d6cfe', pendingPayment='2fa5ecc4-6f06-4cad-927c-09ce5d135d36';
const payout='bc06ac56-66b3-4b36-aba3-e17fb8d23381';
let environment='simulated', role='owner', eligible='675000', failPayout=true, failSummary=false, emptyBatches=false, missingAmounts=false;
const payoutWrites=[],supportWrites=[];
let holdFinance=true, financeWait;
const financeGate=new Promise(resolve=>{financeWait=resolve;});
const api=createServer(async (req,res)=>{
 const path=req.url.split('?')[0];
 const json=(status,data)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data));};
 if(path.endsWith('/auth/me'))return json(200,{subject,accountType:'business',roles:[],memberships:[{role,resourceId:business,resourceType:'business',status:'approved'}]});
 if(path.endsWith('/workspace'))return json(200,{id:business,display_name:'Fictional Bank QA',status:'approved'});
 if(path.endsWith('/branches'))return json(200,[{id:branch,business_id:business,name:'Local fixture',active:true,address:'Fictional address'}]);
 if(path.endsWith('/account/kyc'))return json(200,{data:{status:'verified'}});
 if(path.endsWith('/unread-count'))return json(200,{data:{count:0}});
 if(path.endsWith('/finance')){
  if(holdFinance)await financeGate;
  return json(200,{payableMinor:missingAmounts?'':'1575000',recoveryDebtMinor:missingAmounts?undefined:'12500',
   payments:[{id:paidPayment,status:'succeeded',amount_minor:'1750000',merchant_minor:'1575000',gateway_fee_minor:'0',created_at:'2026-12-22T11:00:00.000Z'},
    {id:pendingPayment,status:'pending',amount_minor:'100000',merchant_minor:null,gateway_fee_minor:null,created_at:'2026-12-22T12:00:00.000Z'}],
   batches:emptyBatches?[]:[{id:payout,status:'succeeded',amountMinor:'100000',createdAt:'2026-12-22T10:00:00.000Z',recoveredMinor:'0'}]});
 }
 if(path.endsWith('/settlement-summary'))return json(failSummary?503:200,failSummary?{message:'Local fixture unavailable'}:{environment,recipient:environment!=='test',eligibleMinor:missingAmounts?'invalid':eligible});
 if(path.endsWith('/support')&&req.method==='GET')return json(200,{data:{items:supportWrites.map((record,id)=>({...record,id:String(id),status:'pending',created_at:'2026-12-22T12:00:00Z'}))}});
 if((path.endsWith('/support')||path.endsWith('/simulated-payouts'))&&req.method==='POST'){
  const parts=[];for await(const part of req)parts.push(part);
  const record=JSON.parse(Buffer.concat(parts).toString());
  if(role!=='owner')return json(403,{message:'Owner only'});
  if(path.endsWith('/support')){supportWrites.push(record);return json(200,{data:{id:'fixture-review'}});}
  payoutWrites.push(record);
  if(failPayout){failPayout=false;return json(503,{message:'Local recovery fixture'});}
  eligible=(BigInt(eligible)-BigInt(record.amountMinor)).toString();
  return json(200,{id:payout,amountMinor:record.amountMinor});
 }
 return json(200,[]);
});
await new Promise(resolve=>api.listen(Number(process.env.WEB_TEST_API_PORT??49304),'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',args:['--no-sandbox']});
 const open=async(tab='Finance')=>{
  const context=await browser.newContext({viewport:{width:390,height:844}});
  await context.addCookies([{name:'better-auth.session_token',value:'synthetic-private-session',url:origin}]);
  const page=await context.newPage();page.setDefaultTimeout(60000);page.setDefaultNavigationTimeout(180000);
  await page.goto(`${origin}/dashboard?tab=${tab}`);
  return {page,context};
 };
 const opened=await open('Settings'),{page}=opened;
 const heading=name=>page.getByRole('heading',{name,exact:true});
 const button=(name,opts={})=>page.getByRole('button',{name,exact:true,...opts});
 const text=(value,opts={})=>page.getByText(value,{exact:true,...opts});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await button('Bank and payout').click();
 await page.getByRole('heading',{level:1,name:/Earnings$/}).waitFor();
 assert.match(page.url(),/tab=Finance/);
 await page.getByText('Loading transaction history…',{exact:true}).waitFor({state:'attached'});
 await page.getByRole('region',{name:'Eligible for payout',exact:true}).getByText('₦6,750',{exact:true}).waitFor();
 assert.equal(await text('No payments or withdrawals yet.').count(),0);
 holdFinance=false;financeWait();
 await page.getByRole('region',{name:'Ledger payable',exact:true}).getByText('₦15,750',{exact:true}).waitFor();
 await page.getByRole('region',{name:'Recovery debt',exact:true}).getByText('₦125',{exact:true}).waitFor();
 console.log('PASS Settings entry, loading, and three distinct balances');
 for(const theme of ['light','dark']){
  await page.evaluate(({subject,theme})=>localStorage.setItem('fajify:business:'+subject+':theme',theme),{subject,theme});
  await page.reload();
  await button('Withdraw').click();
  await heading('Withdraw').waitFor();
  await button('Continue').waitFor();
  for(const width of [320,390,768,1440]){
   await page.setViewportSize({width,height:844});
   const layout=await page.locator('.payout-bank').evaluate(el=>{
    const [bank,payout]=Array.from(el.closest('.payout-page').children).map(node=>node.getBoundingClientRect());
    const nav=document.querySelector('.merchant-nav').getBoundingClientRect();
    return {wide:Math.abs(bank.top-payout.top)<2,overflow:document.documentElement.scrollWidth>innerWidth,
     navVisible:nav.height>0&&nav.bottom<=innerHeight+1,theme:el.closest('[data-theme]').dataset.theme};
   });
   assert.deepEqual(layout,{wide:width>=800,overflow:false,navVisible:true,theme});
   if(output&&[390,768,1440].includes(width))await page.screenshot({path:join(output,`bank-${theme}-${width}.png`),fullPage:true});
  }
 }
 console.log('PASS four viewports in each theme; fixture screenshots saved if configured');
 await page.getByTitle(paidPayment).waitFor();
 await page.getByTitle(pendingPayment).waitFor();
 await page.getByTitle(payout).waitFor();
 const history=page.getByRole('region',{name:'Recent money in',exact:true});
 assert.equal(await history.getByRole('tab').count(),0);
 assert.equal(await history.getByRole('combobox').count(),0);
 assert.deepEqual(await history.locator('.payout-history-id').allTextContents(),[pendingPayment,paidPayment,payout].map(id=>'· '+id.slice(-8)));
 assert.equal(await history.getByText('Gateway fee: ₦0',{exact:true}).count(),0);
 await history.getByText('—',{exact:true}).waitFor(); // pending merchant share is not a verified balance
 assert.equal(await history.getByText('+₦15,750',{exact:true}).count(),1);
 assert.equal(await history.getByText('−₦1,000',{exact:true}).count(),1);
 console.log('PASS compact combined history, actual creation dates, truthful pending shares and no tabs/filter');
 let controls=page.getByRole('region',{name:'Withdraw',exact:true});
 await controls.getByText('No bank transfer will be sent.',{exact:true}).waitFor();
 await button('Enter amount').click();
 const amount=page.getByRole('textbox',{name:'Requested amount (₦)',exact:true});
 await amount.fill('6750.01');assert.equal(await button('Continue').isDisabled(),true);
 await amount.fill('100.25');assert.equal(await button('Continue').isEnabled(),true);
 await button('Continue').click();
 await heading('Withdraw ₦100.25?').waitFor();
 assert.equal(payoutWrites.length,0);
 await page.waitForFunction(()=>document.activeElement?.textContent?.trim()==='Withdraw ₦100.25?');
 await button('Cancel').click();
 await page.waitForFunction(()=>document.activeElement?.textContent?.trim()==='Continue');
 await button('Continue').click();
 await button('Confirm withdrawal').click();
 await controls.getByRole('alert').waitFor();
 await button('Confirm withdrawal').click();
 await controls.getByRole('status').getByText(/Withdrawal recorded.*No bank transfer was sent/).waitFor();
 assert.equal(payoutWrites.length,2);
 assert.deepEqual(payoutWrites[0],payoutWrites[1],'Retry must reuse the same exact amount/idempotency key');
 assert.match(payoutWrites[0].requestKey,/^[0-9a-f-]{36}$/);
 assert.equal(payoutWrites[0].amountMinor,'10025');
 await page.getByRole('region',{name:'Eligible for payout',exact:true}).getByText('₦6,649.75',{exact:true}).waitFor();
 await button('Done').click();
 await page.getByText('How you get paid',{exact:true}).click();
 assert.equal(await button('Refresh balances').count(),0);
 const revisitEarnings=async()=>{const nav=page.getByRole('navigation',{name:'Merchant navigation'});await nav.getByRole('button',{name:'Home',exact:true}).click();await nav.getByRole('button',{name:'Earnings',exact:true}).click();};
 failSummary=true;await revisitEarnings();
 const eligibleRegion=page.getByRole('region',{name:'Eligible for payout',exact:true});
 await eligibleRegion.getByRole('alert').waitFor();
 assert.equal(await button('Confirm withdrawal').count(),0);
 await page.getByTitle(paidPayment).waitFor();
 failSummary=false;await eligibleRegion.getByRole('button',{name:'Try again',exact:true}).click();
 await button('Withdraw').click();
 await button('Continue').waitFor();
 emptyBatches=true;await revisitEarnings();
 await page.getByTitle(payout).waitFor({state:'detached'});
 await page.getByTitle(paidPayment).waitFor();
 await page.evaluate(()=>localStorage.setItem('fajify.business.language','yo'));
 await page.reload();
 await page.getByRole('heading',{level:1,name:/Owó tó wọlé$/}).waitFor();
 assert.deepEqual(errors,[]);
 await opened.context.close();

 environment='live';role='owner';
 const live=await open();
 const bank=live.page.getByRole('region',{name:'Bank details',exact:true});
 await bank.getByText('Verified recipient ✓',{exact:true}).waitFor();
 await live.page.getByText('Live withdrawals cannot be started here.',{exact:true}).waitFor();
 assert.equal(await live.page.getByRole('button',{name:'Continue',exact:true}).count(),0);
 await bank.locator('.payout-bank-row').click();
 await bank.getByRole('button',{name:'Request settlement account review',exact:true}).click();
 await live.page.getByRole('heading',{name:'Request bank setup or update?',exact:true}).waitFor();
 assert.equal(supportWrites.length,0);
 await live.page.getByRole('button',{name:'Confirm request',exact:true}).click();
 await live.page.getByText('Request sent to support for review. No transfer has been made.',{exact:true}).waitFor();
 assert.deepEqual(supportWrites,[{title:'Settlement account review',message:'Please review the settlement account setup.'}]);
 await bank.getByText('Recent review requests',{exact:true}).click();
 await bank.getByText(/Settlement account review · Pending/).waitFor();
 await live.context.close();

 role='manager';environment='simulated';
 const manager=await open();
 await manager.page.getByText('Only the owner can withdraw here.',{exact:true}).waitFor();
 await manager.page.getByTitle(paidPayment).waitFor();
 assert.equal(await manager.page.getByRole('button',{name:'Continue',exact:true}).count(),0);
 assert.equal(await manager.page.getByRole('button',{name:'Request settlement account review',exact:true}).count(),0);
 missingAmounts=true;
 await manager.page.reload();
 const metrics=manager.page.locator('.payout-summary');
 await manager.page.waitForFunction(()=>[...document.querySelectorAll('.payout-summary p')].filter(p=>p.textContent==='Balance unavailable').length===3);
 assert.equal(await metrics.getByText('Balance unavailable',{exact:true}).count(),3);
 assert.equal(await metrics.getByText('₦0.00',{exact:true}).count(),0);
 await manager.context.close();
 role='staff';
 const staff=await open();
 await staff.page.getByText('This operation requires owner or manager access.',{exact:true}).waitFor();
 assert.equal(await staff.page.getByRole('heading',{name:'Withdraw',exact:true}).count(),0);
 assert.equal(payoutWrites.length,2);assert.equal(supportWrites.length,1);
 console.log('PASS: bank settings entry, distinct ledger/eligible/debt, truthful combined history/empty/loading, responsive themes, exact payout retry, support confirmation, and owner/manager/staff scope.');
}finally{
 await browser?.close();
 api.closeAllConnections();
 api.close();
}
