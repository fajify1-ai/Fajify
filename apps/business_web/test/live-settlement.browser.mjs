// Real unified Business/BFF UI with loopback synthetic API only. No provider or bank calls.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {chromium} from 'playwright';
const origin=process.env.LIVE_SETTLEMENT_TEST_ORIGIN??'https://127.0.0.1:3220';
const port=Number(process.env.LIVE_SETTLEMENT_TEST_API_PORT??4198);
assert.match(origin,/^https:\/\/127\.0\.0\.1:\d+$/);
const biz='11111111-1111-4111-8111-111111111111',branch='22222222-2222-4222-8222-222222222222',reviewId='33333333-3333-4333-8333-333333333333',batchId='44444444-4444-4444-8444-444444444444';
const subject='fixture-owner',user={id:subject,name:'Synthetic owner',email:'owner@example.test',emailVerified:true,accountType:'business'};
let gate=false,status='reviewed',eligible='9000',failed=false,posted=false,fresh=false;
const activation=[],withdrawals=[],proof=[];
const api=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://127.0.0.1').pathname,clean=path.replace(/^\/api\/v1\//,'');
 const json=(status,body)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(body));};
 const auth=(req.headers.cookie??'').includes('better-auth.session_token=fixture');
 if(path==='/api/auth/get-session')return json(200,auth?{user,session:{id:'fixture-session',userId:subject,expiresAt:new Date(Date.now()+3600000).toISOString()}}:null);
 if(!auth)return json(401,{message:'Unauthorized'});
 const read=async()=>{const chunks=[];for await(const chunk of req)chunks.push(chunk);return JSON.parse(Buffer.concat(chunks).toString());};
 if(path==='/api/auth/faji/step-up'&&req.method==='POST'){
  const body=await read();proof.push({password:body.password,code:body.code});fresh=body.password==='synthetic-password'&&body.code==='123456';
  return json(fresh?200:403,fresh?{verified:true}:{message:'Reauthentication failed'});
 }
 if(clean==='auth/me')return json(200,{subject,accountType:'business',roles:[],memberships:[{resourceType:'business',resourceId:biz,role:'owner',status:'approved'}],accountKyc:{status:'verified'}});
 if(clean==='business/onboarding/'+biz+'/workspace')return json(200,{id:biz,display_name:'Fictional Business',status:'approved',registration_kind:'restaurant'});
 if(clean.endsWith('/branches'))return json(200,[{id:branch,business_id:biz,name:'Synthetic branch',active:true,address:'Lagos'}]);
 if(clean.endsWith('/finance'))return json(200,{payableMinor:'9000',recoveryDebtMinor:'0',payments:[],batches:posted?[{id:batchId,status:'uncertain',amountMinor:'9000',createdAt:new Date().toISOString(),recoveredMinor:'0'}]:[]});
 if(clean.endsWith('/settlement-summary'))return json(200,{environment:gate?'live':'simulated',recipient:gate?status==='active':true,eligibleMinor:gate?eligible:'0'});
 if(clean.endsWith('/live-settlement')&&req.method==='GET')return json(200,gate?{available:true,status,reviewId,accountLast4:'6789',eligibleMinor:status==='active'?eligible:'0'}:{available:false});
 if(clean.endsWith('/live-settlement/activate')&&req.method==='POST'){
  const body=await read();activation.push(body);
  if(!gate||!fresh||body.reviewId!==reviewId)return json(403,{message:'Denied'});
  fresh=false;status='active';return json(200,{available:true,status,reviewId,accountLast4:'6789',eligibleMinor:'0'});
 }
 if(clean.endsWith('/live-settlement/withdraw')&&req.method==='POST'){
  const body=await read();withdrawals.push(body);
  if(!fresh||body.reviewId!==reviewId||body.expectedAmountMinor!=='9000')return json(403,{message:'Denied'});
  fresh=false;
  if(!failed){failed=true;return json(503,{message:'Response unavailable'});}
  assert.deepEqual(body,withdrawals[0]);posted=true;eligible='0';
  return json(200,{id:batchId,businessId:biz,status:'uncertain',amountMinor:'9000',recoveredMinor:'0'});
 }
 if(clean.endsWith('/kyc'))return json(200,{data:{status:'verified',documents:[]}});
 if(clean.endsWith('/overview'))return json(200,{branches:1,orders:0,reservations:0,catalogue_items:0,fulfilled_order_total_minor:'0',customer_rating:4.7,review_count:3,health_score:72});
 if(clean.endsWith('/unread-count'))return json(200,{data:{unread:0}});
 if(clean.endsWith('/services'))return json(200,{listings:{}});
 if(clean.endsWith('/notifications')||clean.endsWith('/support')||clean.endsWith('/media'))return json(200,{data:{items:[],nextOffset:null}});
 if(clean==='business/onboarding/'+biz+'/payout-account')return json(200,{data:{bankName:'Synthetic bank',accountName:'Synthetic owner',accountLast4:'6789',verification:'manual'}});
 if(['/catalogue','/reservations','/orders','/hours','/staff','/availability'].some(s=>clean.endsWith(s)))return json(200,[]);
 return json(404,{message:'Fixture route unavailable'});
});
await new Promise(resolve=>api.listen(port,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:390,height:900},ignoreHTTPSErrors:true});
 page.setDefaultTimeout(20000);
 await page.context().addCookies([{name:'better-auth.session_token',value:'fixture',url:origin}]);
 const button=(name)=>page.getByRole('button',{name,exact:true});
 const openEarnings=async()=>{await page.goto(origin+'/business/dashboard');await page.getByRole('navigation',{name:'Merchant navigation'}).getByRole('button',{name:'Earnings',exact:true}).click();await page.getByRole('region',{name:'Eligible for payout'}).waitFor();};
 await openEarnings();
 await page.getByText('Bank transfers unavailable',{exact:true}).waitFor();
 assert.equal(await button('Withdraw').isDisabled(),true);
 assert.equal(await button('Activate settlement account').count(),0);
 assert.equal(await button('Withdraw eligible balance').count(),0);
 assert.equal(activation.length+withdrawals.length,0);
 gate=true;await openEarnings();
 const bank=page.getByRole('region',{name:'Bank details',exact:true});await bank.getByText('Ready to activate',{exact:true}).waitFor();
 await bank.locator('.payout-bank-row').click();
 await bank.getByRole('button',{name:'Activate settlement account',exact:true}).click();
 await bank.getByLabel('Password',{exact:true}).fill('synthetic-password');
 await bank.getByLabel('Authenticator code',{exact:true}).fill('123456');
 assert.equal(activation.length,0);
 await bank.getByRole('button',{name:'Activate',exact:true}).click();
 await bank.getByText('Verified settlement account ✓',{exact:true}).waitFor();
 assert.deepEqual(activation,[{reviewId}]);
 await page.getByRole('region',{name:'Eligible for payout'}).getByText('₦90',{exact:true}).waitFor();
 await button('Withdraw').click();await button('Withdraw eligible balance').click();
 const panel=page.getByRole('region',{name:'Withdraw',exact:true});
 await panel.getByText(/₦90(?:\.00)? · ••••••6789/).waitFor();
 await panel.getByLabel('Password',{exact:true}).fill('synthetic-password');
 await panel.getByLabel('Authenticator code',{exact:true}).fill('123456');
 assert.equal(withdrawals.length,0);
 await panel.getByRole('button',{name:'Confirm withdrawal',exact:true}).click();
 await panel.getByRole('alert').waitFor();
 await panel.getByLabel('Password',{exact:true}).fill('synthetic-password');
 await panel.getByLabel('Authenticator code',{exact:true}).fill('123456');
 await panel.getByRole('button',{name:'Confirm withdrawal',exact:true}).click();
 await page.getByText('Withdrawal recorded. Check transaction history for its status.',{exact:true}).waitFor();
 await page.getByText('Under review',{exact:true}).waitFor();
 assert.equal(withdrawals.length,2);assert.deepEqual(withdrawals[0],withdrawals[1]);assert.match(withdrawals[0].requestKey,/^[0-9a-f-]{36}$/);
 assert.equal(withdrawals[0].expectedAmountMinor,'9000');assert.equal(proof.length,3);
 assert.equal(await page.getByText('No bank transfer was sent.',{exact:true}).count(),0);
 assert.equal(await page.getByText(/Paystack OTP|Provider OTP|Transfer successful|0123456789/i).count(),0);
 for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}
 console.log('PASS: disabled gate, reviewed/active masked account, fresh owner authenticator, full exact eligible balance, lost response stable retry, uncertain status and responsive layout.');
}finally{await browser.close();api.closeAllConnections();await new Promise(resolve=>api.close(resolve));}
