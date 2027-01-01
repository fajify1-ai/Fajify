// Actual local production unified build + synthetic upstream; no live data.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
const origin=process.env.DOOR_WEB_ORIGIN??'http://127.0.0.1:3198',port=Number(process.env.DOOR_API_PORT??4198);
assert.ok(['127.0.0.1','localhost'].includes(new URL(origin).hostname),'Disposable local web origin required');
const sessionCookie=new URL(origin).protocol==='https:'?'__Secure-better-auth.session_token':'better-auth.session_token';
const business='11111111-1111-4111-8111-111111111111',branch='22222222-2222-4222-8222-222222222222',event='33333333-3333-4333-8333-333333333333',other='44444444-4444-4444-8444-444444444444',grantId='55555555-5555-4555-8555-555555555555',ticket='66666666-6666-4666-8666-666666666666';
const path='businesses/'+business+'/branches/'+branch;
const now=Date.now(),iso=h=>new Date(now+h*3600000).toISOString();
let revoked=false;const assignments=[{grantId,businessId:business,branchId:branch,eventId:event,eventName:'Evening music',businessName:'Event house',branchName:'Lagos',startsAt:iso(-1),endsAt:iso(3)}];
const requests=[];
const api=createServer(async(req,res)=>{
 const rawPath=new URL(req.url,'http://localhost').pathname,pathname=rawPath.replace(/^\/api\/v1\//,'');
 const door=(req.headers.cookie??'').includes('better-auth.session_token=door');const subject=door?'door-fixture':'owner-fixture';
 const identity={subject,accountType:'business',roles:[],memberships:door?[]:[{resourceType:'business',resourceId:business,role:'owner',status:'approved'}],accountKyc:{status:'verified',rejection_reason:null},doorEvents:door&&!revoked?assignments:[]};
 let body,status=200;requests.push({door,pathname,method:req.method});
 async function input(){let raw='';for await(const chunk of req)raw+=chunk;return JSON.parse(raw);}
 if(rawPath==='/api/auth/get-session')body={user:{id:subject,name:'Fixture',email:subject+'@example.invalid',emailVerified:true,accountType:'business'},session:{userId:subject}};
 else if(pathname==='auth/me')body=identity;
 else if(pathname===path+'/tickets/check-in'){
  const data=await input();requests.at(-1).input=data;
  if(data.eventId!==event||data.id!==ticket||revoked){status=403;body={message:'Door access unavailable'};}
  else body={id:data.id,status:'redeemed'};
 }
 else if(door){status=403;body={message:'No general merchant authority'};}
 else if(pathname.startsWith('business/onboarding/')&&pathname.endsWith('/workspace'))body={id:business,display_name:'Event house',status:'approved',registration_kind:'tickets'};
 else if(pathname===path+'/events/'+event+'/door-staff'){
  if(req.method==='POST'){const data=await input();assert.equal(data.email,'new-staff@example.invalid');assert.ok(data.endsAt>data.startsAt);body={id:grantId,email:data.email,startsAt:data.startsAt,endsAt:data.endsAt};}
  else body=[{id:grantId,email:'new-staff@example.invalid',startsAt:iso(-1),endsAt:iso(3),status:revoked?'revoked':'active'}];
 }
 else if(pathname===path+'/events/'+event+'/door-staff/revoke'){const data=await input();assert.equal(data.grantId,grantId);revoked=true;body={id:grantId,revokedAt:iso(0)};}
 else if(pathname.endsWith('/branches'))body=[{id:branch,name:'Lagos',active:true,business_id:business}];
 else if(pathname.endsWith('/catalogue'))body=[{id:event,name:'Evening music',kind:'event',active:true,published:true,price_minor:'200000',currency:'NGN'}];
 else if(pathname.endsWith('/ticket-classes'))body={items:[]};
 else if(pathname===path+'/events/'+event)body={starts_at:iso(-1),ends_at:iso(3),max_guests:100,inventory:{capacity:100,issued:20,held:0,remaining:80,startsAt:iso(-1),endsAt:iso(3)}};
 else if(pathname==='discovery/events/'+event+'/availability')body={data:{capacity:100,issued:20,held:0,remaining:80,startsAt:iso(-1),endsAt:iso(3)}};
 else if(pathname.endsWith('/finance'))body={payableMinor:'0',recoveryDebtMinor:'0',payments:[],batches:[]};
 else if(pathname.endsWith('/overview'))body={branches:1,catalogue_items:1,reservations:0,orders:0,fulfilled_order_total_minor:'0'};
 else if(pathname.endsWith('/unread-count'))body={data:{unread:0}};
 else if(pathname.endsWith('/kyc'))body={data:{status:'verified',documents:[]}};
 else if(pathname.endsWith('/media'))body={data:{items:[]}};
 else if(pathname.endsWith('/orders')||pathname.endsWith('/reservations')||pathname.endsWith('/availability')||pathname.endsWith('/hours'))body=[];
 else {status=404;body={message:'Fixture route not found'};}
 res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(body));
});
await new Promise(resolve=>api.listen(port,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',args:['--no-sandbox']});
try{
 const owner=await browser.newPage({viewport:{width:390,height:844},ignoreHTTPSErrors:true});owner.setDefaultTimeout(20000);
 await owner.context().addCookies([{name:sessionCookie,value:'owner',url:origin}]);
 await owner.goto(origin+'/business/dashboard');
 await owner.getByRole('navigation',{name:'Merchant navigation'}).getByRole('button',{name:'Events',exact:true}).click();
 await owner.getByRole('button',{name:'Open Evening music'}).click();
 await owner.getByText('Door staff',{exact:true}).click();
 await owner.getByLabel('Business account email').fill('new-staff@example.invalid');
 await owner.getByRole('button',{name:'Grant door access'}).click();
 await owner.getByText('Door access granted.').waitFor();

 const door=await browser.newPage({viewport:{width:390,height:844},ignoreHTTPSErrors:true});door.setDefaultTimeout(20000);
 await door.context().addCookies([{name:sessionCookie,value:'door',url:origin}]);
 await door.goto(origin+'/business/dashboard');
 await door.getByRole('heading',{name:'Door assignments'}).waitFor();
 await door.getByRole('button',{name:'Scan QR',exact:true}).click();
 await door.getByText('Only tickets for this event can be redeemed here.').waitFor();
 assert.equal(await door.getByRole('navigation',{name:'Merchant navigation'}).count(),0);
 await door.getByRole('textbox',{name:'Ticket ID'}).fill(ticket);
 await door.getByRole('button',{name:'Verify and check in'}).click();
 await door.getByText('Ticket redeemed',{exact:true}).waitFor();
 assert.deepEqual(requests.filter(r=>r.door&&r.pathname===path+'/tickets/check-in').at(-1).input,{id:ticket,eventId:event});
 // Unauthorized direct requests rejected by the registration proxy, not merely CSS.
 for(const [suffix,data] of [['/tickets/check-in',{id:ticket}],['/tickets/check-in',{id:ticket,eventId:other}]]){
  const status=await door.evaluate(async ({path,data})=>(await fetch('/api/platform/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)})).status,{path:path+suffix,data});
  assert.equal(status,403);
 }
 const financeStatus=await door.evaluate(async business=>(await fetch('/api/platform/businesses/'+business+'/finance')).status,business);
 assert.equal(financeStatus,403);
 const draftStatus=await door.evaluate(async()=>(await fetch('/api/platform/business/onboarding/draft/current')).status);assert.equal(draftStatus,403);
 assert.ok(!requests.some(r=>r.door&&r.pathname==='business/onboarding/draft/current'));
 assert.ok(!requests.some(r=>r.door&&r.pathname==='businesses/'+business+'/finance'));
 assert.equal(requests.filter(r=>r.door&&r.pathname===path+'/tickets/check-in').length,1);
 owner.on('dialog',d=>d.accept());
 await owner.getByRole('button',{name:'Remove access'}).click();await owner.getByText('Access removed.').waitFor();
 await owner.getByText('Revoked',{exact:true}).waitFor();
 // Polling removes revoked assignments; server independently refuses any stale scanner.
 await door.getByText('No active door assignments.').waitFor({timeout:20000});
 assert.equal(await door.getByRole('textbox',{name:'Ticket ID'}).count(),0);
 assert.equal(await door.getByRole('navigation',{name:'Merchant navigation'}).count(),0);
 console.log('PASS: owner grant + revoke, restricted door-only dashboard, exact scope payload, direct unauthorized proxies denied, revocation closes scanner.');
}finally{await browser.close();await new Promise(resolve=>api.close(resolve));}
