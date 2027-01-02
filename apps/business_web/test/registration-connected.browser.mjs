// Actual standalone Business app route and same-origin proxies, isolated synthetic upstream.
// Run with next dev at FAJI_WEB_ORIGIN and the local API fixture port.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
const origin=process.env.REGISTRATION_TEST_ORIGIN??'http://127.0.0.1:3191';
assert.ok(['127.0.0.1','localhost'].includes(new URL(origin).hostname),'Synthetic registration test must run locally');
const secureCookie=origin.startsWith('https:')?'; Secure':'';
const port=4191,uid='synthetic-business-user',id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const branchId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';let noticeRead=false;
 const ticketId='dddddddd-dddd-4ddd-8ddd-dddddddddddd',otherId='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',hiddenId='ffffffff-ffff-4fff-8fff-ffffffffffff';
 const ticketBranch='11111111-1111-4111-8111-111111111111',otherBranch='22222222-2222-4222-8222-222222222222';
 let workspaceMemberships=null,slowSelection=false;
 const pendingItems=[],pendingSlots=[];const pendingEventConfig=new Map(),pendingInventory=new Map(),pendingTicketClasses=new Map(),pendingPromos=[];
 const membership=(resourceId,role,status='approved')=>({resourceType:'business',resourceId,role,status});
let user=null,verified=false,kyc='unverified',draft={revision:0,data:{step:1,businessName:'',fields:'{}'}},applied=false,documents=[],failedUpload=false,applyCount=0,emailSends=0,failedSignout=false,sessionUnavailable=false,slowVerification=false,requireMfa=false,bankDetails=null,applicationBank=null,ninEvidence=false;
const calls=[];let activeProof=0,proofOverlap=0;
let submittedFields=null,correctionFixture=null,resubmitAttempts=0;
let feeDefaults={ticket:{commissionBps:800,version:1},reservation:{commissionBps:3000,version:1},order:{commissionBps:1000,version:1},package:{commissionBps:1000,version:1},other:{commissionBps:1000,version:1}};
const ticketing=process.env.REGISTRATION_KIND==='tickets';
const mobileVenue=process.env.REGISTRATION_FIXED==='false';
const deferLocation=process.env.REGISTRATION_DEFER_LOCATION==='true';
const api=createServer(async(req,res)=>{
 let raw='';for await(const c of req)raw+=c;
 let body;try{body=raw?JSON.parse(raw):null;}catch{body=null;}
 const route=new URL(req.url,'http://127.0.0.1').pathname,method=req.method;
 const auth=(req.headers.cookie??'').includes('better-auth.session_token=synthetic');
 calls.push([method,route]);
 if(slowVerification&&['/api/v1/auth/me','/api/auth/get-session','/api/v1/business/onboarding/draft/current'].includes(route)){
   const proof=route!=='/api/v1/business/onboarding/draft/current';
   if(proof&&++activeProof>1)proofOverlap++;
   try{await new Promise(resolve=>setTimeout(resolve,550));}finally{if(proof)activeProof--;}
  }
 if(slowSelection&&(route.includes(ticketId)||route.includes(ticketBranch)))await new Promise(resolve=>setTimeout(resolve,700));
 let status=200,result;
 if(route==='/api/auth/sign-up/email'){
  assert.equal(body.accountType,'business');assert.equal(body.termsAccepted,true);assert.equal(body.password,'SyntheticPassword123!');assert.equal(body.phoneNumber,'+2348012345678');assert.equal('nin'in body,false);assert.equal('confirmPassword'in body,false);
  user={id:uid,accountType:'business',name:body.name,email:body.email,registrationPhone:body.phoneNumber,phoneNumber:null,phoneNumberVerified:false,emailVerified:false};
  result={user};res.setHeader('set-cookie','better-auth.session_token=synthetic; Path=/; HttpOnly; SameSite=Lax'+secureCookie);
 }else if(route==='/api/auth/sign-in/email'){
  assert.equal(body.email,user.email);assert.equal(body.password,'SyntheticPassword123!');
  if(requireMfa){result={twoFactorRedirect:true};}
  else{result={user};res.setHeader('set-cookie','better-auth.session_token=synthetic; Path=/; HttpOnly; SameSite=Lax'+secureCookie);}
 }else if(route==='/api/auth/two-factor/verify-totp'){
  assert.equal(body.code,'123456');requireMfa=false;result={user};res.setHeader('set-cookie','better-auth.session_token=synthetic; Path=/; HttpOnly; SameSite=Lax'+secureCookie);
 }else if(route==='/api/auth/sign-out'){
  assert.ok(auth);if(!failedSignout){failedSignout=true;status=503;result={message:'Temporary signout outage'};}else{result={success:true};res.setHeader('set-cookie','better-auth.session_token=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax'+secureCookie);}
 }else if(route==='/api/auth/get-session'){if(sessionUnavailable){status=503;result={message:'Session unavailable'};}else result=auth?{user,session:{id:'synthetic-session',userId:uid,expiresAt:new Date(Date.now()+3600000).toISOString()}}:null;}
 else if(route==='/api/v1/auth/me') {if(!auth){status=401;result={message:'Unauthorized'};}else result={subject:uid,accountType:'business',roles:[],memberships:workspaceMemberships??(applied?[membership(id,'owner','pending')]:[]),accountKyc:{status:kyc}};}
 else if(!auth){status=401;result={message:'Unauthorized'};}
 else if(route==='/api/auth/faji/step-up'){throw Error('OTP page must not require password step-up');}
 else if(route==='/api/auth/faji/registration-email/send'){assert.deepEqual(body,{});emailSends++;if(emailSends===1){status=503;result={message:'Provider rejected delivery'};}else result={sent:true,verified:false};}
 else if(route==='/api/auth/faji/registration-email/verify'){assert.deepEqual(Object.keys(body),['code']);if(body.code!=='123456'){status=400;result={message:'Invalid verification code'};}else{user={...user,emailVerified:true};verified=true;result={verified:true};}}
 else if(route==='/api/v1/business/onboarding/fees'){result={data:feeDefaults};}
 else if(route==='/api/v1/mapping/web-load'){status=503;result={message:'Map unavailable in disposable test'};}
 else if(route==='/api/v1/business/onboarding/location-search'){
  const point={latitude:6.6,longitude:3.35};
  if(body.query)assert.ok(body.query.length>=3);else assert.deepEqual(body,point);
  if(deferLocation){status=503;result={message:'Temporary address lookup outage'};}else result=[{address:'12 Confirmed Street, Ikeja, Lagos',city:'Lagos',area:'Ikeja',...point}];
 }
 else if(route==='/api/v1/business/onboarding/draft/current/payout-account/banks'){
  result={data:ticketing?[{name:'GTBank',code:'058'},{name:'Access Bank',code:'044'}]:[]};
 }else if(route==='/api/v1/business/onboarding/draft/current/payout-account/resolve'){
  assert.equal(body.draftRevision,draft.revision);assert.ok(ticketing);
  if(body.accountNumber==='0123456789')result={data:{bankCode:body.bankCode,accountNumber:body.accountNumber,accountName:'Synthetic bank name'}};
  else{status=503;result={message:'Lookup unavailable'};}
 }else if(route==='/api/v1/business/onboarding/draft/current/payout-account'){
  if(method==='PUT'){
   assert.equal(body.draftRevision,draft.revision);assert.equal(JSON.parse(JSON.parse(draft.data.fields).v2).stage,'payout');
   if(body.clear)bankDetails=null;
   else{assert.equal(body.accountNumber.length,10);bankDetails={bankName:body.bankName,accountName:body.accountName,accountNumber:body.accountNumber,...(body.bankCode?{bankCode:body.bankCode}:{})};}
   draft={...draft,revision:draft.revision+1};result={data:{draftRevision:draft.revision,verification:bankDetails?'manual':null}};
  }else result={data:bankDetails?{...bankDetails,draftRevision:draft.revision,verification:'manual',locked:applied}:null};
 }else if(route==='/api/v1/business/onboarding/draft/current'){
  if(method==='PUT'){
   assert.equal(body.revision,draft.revision);assert.ok(body.step<=8);const fields=JSON.parse(body.fields);
   for(const forbidden of ['password','otp','nin','dateOfBirth','ninSlip','selfie','accountNumber','file'])assert.equal(forbidden in fields,false);
   draft={revision:draft.revision+1,data:{step:body.step,businessName:body.businessName,fields:body.fields}};if(body.fields==='{}')bankDetails=null;
   result={data:draft};
  }else result={data:{...draft,...(applied&&draft.data.step===8?{resumeApplicationId:id}:{})}};
 }else if(route==='/api/v1/business/onboarding/account/kyc/nin'){
  assert.equal(user.emailVerified,true);
  if(method==='POST'){
   assert.equal(body.draftRevision,draft.revision);assert.equal(JSON.parse(JSON.parse(draft.data.fields).v2).stage,'owner-id');
   assert.equal(body.nin,'01234567890');assert.equal(body.dateOfBirth,'1990-01-15');
   assert.equal(body.ninSlip.mime,'application/pdf');assert.equal(Buffer.from(body.ninSlip.base64,'base64').length,5*1024*1024);assert.equal(body.selfie.mime,'image/jpeg');assert.notEqual(body.ninSlip.base64,body.selfie.base64);
   const selfieBytes=Buffer.from(body.selfie.base64,'base64');assert.equal(selfieBytes.subarray(-2).toString('hex'),'ffd9');assert.ok(selfieBytes.length>4*1024*1024);assert.ok(!selfieBytes.includes('synthetic-motion-photo-trailer'));
   assert.ok(!draft.data.fields.includes(body.nin));assert.ok(!draft.data.fields.includes(body.dateOfBirth));ninEvidence=true;kyc='pending';
  }
  result={data:{status:kyc,method:ninEvidence?'nin':null,acceptedForV2:ninEvidence}};
 }else if(route==='/api/v1/business/onboarding/account/kyc')result={data:{status:kyc,documents:[]}};
 else if(route==='/api/v1/business/onboarding/account/kyc/documents'){assert.equal(body.mime,'image/png');kyc='pending';result={data:{status:kyc}};}
 else if(route==='/api/v1/business/onboarding'&&method==='POST'){
  assert.equal(verified,true);assert.equal(kyc,'pending');assert.equal(body.draftRevision,draft.revision);assert.equal(draft.data.step,8);applyCount++;applied=true;applicationBank=bankDetails;if(deferLocation)assert.equal(applicationBank,null);else assert.equal(applicationBank.accountName,'Manually confirmed name');assert.equal(JSON.parse(draft.data.fields).certificateName,'Synthetic Legal Name Ltd');if(!deferLocation&&!ticketing)assert.equal(JSON.parse(draft.data.fields).latitude,6.6);else assert.equal(JSON.parse(draft.data.fields).latitude,undefined);
  const f=JSON.parse(draft.data.fields),v2=JSON.parse(f.v2);submittedFields=structuredClone(f);assert.equal(v2.kind,ticketing?'tickets':'restaurant');assert.equal(v2.categoryLabel,ticketing?'':'Restaurant');assert.equal(f.category,ticketing?'other':'restaurant');assert.equal(f.scale,'');if(ticketing){assert.equal(v2.fixed,!mobileVenue);assert.equal(v2.venueCapacity,mobileVenue?undefined:120);assert.deepEqual(f.services,['tickets']);assert.equal(v2.locationDeferred,true);assert.equal(f.bizAddr,'');assert.equal(f.city,'');assert.equal(f.lga,'');}else{assert.equal(v2.menu[0].name,'Rice');assert.equal(v2.menu[0].priceMinor,650000);assert.deepEqual(v2.reservation,{tables:5,seats:6,duration:90,ahead:30,foodEnabled:true});assert.equal(v2.locationDeferred,deferLocation);}result={id,status:'pending'};status=201;
 }else if(route===`/api/v1/business/onboarding/${id}/correction-draft`&&correctionFixture){
  if(method==='PUT'){assert.equal(body.revision,correctionFixture.revision);const f=JSON.parse(body.fields);assert.deepEqual(JSON.parse(f.v2),JSON.parse(submittedFields.v2));assert.equal(f.category,submittedFields.category);assert.deepEqual(f.services,submittedFields.services);assert.equal(f.bizAddr,submittedFields.bizAddr);correctionFixture={revision:body.revision+1,data:{step:body.step,businessName:body.businessName,fields:body.fields}};}
  result={data:correctionFixture};
 }else if(route===`/api/v1/business/onboarding/${id}/resubmit`&&correctionFixture&&method==='POST'){
  assert.equal(body.draftRevision,correctionFixture.revision);resubmitAttempts++;
  if(resubmitAttempts===1){status=409;result={error:{message:'Draft changed. Reload before submitting.'}};}
  else{status=201;result={id,status:'pending'};workspaceMemberships=[membership(id,'owner','pending')];}
 }else if(route===`/api/v1/business/onboarding/${id}/verification-documents`&&method==='POST'){
  if(body.documentType==='business_photo'&&!failedUpload){failedUpload=true;status=503;result={message:'Temporary outage'};}
  else{if(!documents.some(x=>x.base64===body.base64))documents.push(body);result={data:{stored:true}};}
 }else if(route===`/api/v1/business/onboarding/${id}/payout-account`){
  if(method==='PUT'){assert.equal(body.accountNumber,'0123456788');applicationBank=body;}
  result={data:applicationBank?{bankName:applicationBank.bankName,accountName:applicationBank.accountName,accountLast4:applicationBank.accountNumber.slice(-4),verification:'manual'}:null};
 }else if(route===`/api/v1/business/onboarding/${id}`||route===`/api/v1/business/onboarding/${id}/workspace`)result={id,status:workspaceMemberships?.find(m=>m.resourceId===id)?.status??'pending',display_name:'Synthetic Restaurant',registration_kind:ticketing?'tickets':'restaurant',registered_branch_id:branchId,location_deferred:!ticketing&&deferLocation,location_verified:!ticketing&&!deferLocation,location_photo_added:documents.some(item=>item.documentType==='business_photo')};
 else if(route===`/api/v1/business/onboarding/${ticketId}/workspace`||route===`/api/v1/business/onboarding/${otherId}/workspace`){
  const extraId=route.includes(ticketId)?ticketId:otherId;
  if(!workspaceMemberships?.some(m=>m.resourceId===extraId&&m.status==='approved')){status=403;result={message:'Forbidden'};}
  else result={id:extraId,status:'approved',display_name:extraId===ticketId?'Synthetic Ticketing':'Synthetic Other',registration_kind:extraId===ticketId?'tickets':null,registered_branch_id:extraId===ticketId?ticketBranch:otherBranch};
 }
 else if(route===`/api/v1/business/onboarding/${hiddenId}/workspace`){throw Error('Uninvited workspace must never be requested');}
 else if(route===`/api/v1/businesses/${ticketId}/branches`||route===`/api/v1/businesses/${otherId}/branches`){
  const extraId=route.includes(ticketId)?ticketId:otherId;
  result=[{id:extraId===ticketId?ticketBranch:otherBranch,business_id:extraId,name:'Synthetic branch',active:true,is_default:true}];
 }
 else if(route.endsWith('/services'))result={name:'Synthetic venue',bookings:0,orders:0,tickets:0,packages:0,rides:0,extras:0,paused:[],requested:[],merchant_delivery:false,listings:{product:1}};
 else if(route.endsWith('/reports')||route.endsWith('/health'))result={data:{orders:[],reservations:[],daily:[],timezone:'UTC'}};
 else if(route.endsWith('/finance'))result={payableMinor:'0',recoveryDebtMinor:'0',policy:null,payments:[],batches:[]};
 else if(route.endsWith('/settlement-summary'))result={environment:null,recipient:false,eligibleMinor:'0'};
 else if(route.endsWith('/support'))result={data:{items:[],nextOffset:null}};
 else if(route.endsWith('/simulated-payouts')){throw Error('Pending browser must not request payout');}
 else if(route===`/api/v1/businesses/${id}/branches/${branchId}/menu`&&method==='POST'){
  assert.equal(body.published,false);const item={id:body.id??'33333333-3333-4333-8333-'+String(pendingItems.length+1).padStart(12,'0'),kind:body.kind,name:body.name,published:false,price_minor:String(body.priceMinor),currency:'NGN',description:body.description,menu_category:body.category,menu_photo:body.photo,active:true};
  const index=pendingItems.findIndex(x=>x.id===item.id);if(index>=0)pendingItems[index]=item;else pendingItems.push(item);
  result={id:item.id,published:false};status=201;
 }
 else if(route===`/api/v1/businesses/${id}/branches/${branchId}/reservation-calendar`&&method==='POST'){
  const table={id:'44444444-4444-4444-8444-444444444444',kind:'service',name:body.name,published:false,active:true,price_minor:String(body.priceMinor),currency:'NGN',reservation_capacity:body.capacity,reservation_open:body.opensMinute,reservation_close:body.closesMinute,reservation_minutes:body.duration,min_party:body.minParty,max_party:body.maxParty,advance_days:body.advanceDays};
  pendingItems.push(table);pendingSlots.push({id:'55555555-5555-4555-8555-555555555555',catalogue_id:table.id,active:true,in_schedule:true,capacity:body.capacity,reserved:0,starts_at:new Date(Date.now()+3600000).toISOString(),ends_at:new Date(Date.now()+7200000).toISOString()});result={id:table.id};status=201;
 }
 else if(route.includes('/events/')&&route.startsWith(`/api/v1/businesses/${id}/branches/${branchId}/events/`)){
  const eventId=route.split('/')[8];
  if(route.includes('/ticket-classes')){
   assert.ok(pendingEventConfig.has(eventId));const classes=pendingTicketClasses.get(eventId)??[];
   if(method==='POST'){assert.equal(typeof body.priceMinor,'string');assert.ok(body.capacity>0);const row={id:'77777777-7777-4777-8777-'+String(classes.length+1).padStart(12,'0'),...body,active:true,issued:0,held:0,remaining:body.capacity};classes.push(row);pendingTicketClasses.set(eventId,classes);pendingInventory.set(eventId,classes.reduce((sum,row)=>sum+row.capacity,0));result=row;}
   else if(method==='PATCH'){const row=classes.find(row=>route.endsWith('/'+row.id));assert.ok(row);Object.assign(row,body,{remaining:body.capacity});result=row;}
   else result={items:classes};
  }
  else if(route.endsWith('/inventory')&&method==='POST'){assert.ok(pendingEventConfig.has(eventId));pendingInventory.set(eventId,body.capacity);result={catalogue_id:eventId,capacity:body.capacity,issued:0,held:0};}
  else if(method==='PATCH'){assert.ok(body.venueAddress||body.venueLatitude!==undefined);pendingEventConfig.set(eventId,{starts_at:body.startsAt,ends_at:body.endsAt,max_guests:body.maxGuests,venue_address:body.venueAddress,venue_latitude:body.venueLatitude,venue_longitude:body.venueLongitude});result=pendingEventConfig.get(eventId);}
  else if(pendingEventConfig.has(eventId)){const config=pendingEventConfig.get(eventId),capacity=pendingInventory.get(eventId);result={...config,inventory:capacity===undefined?null:{capacity,issued:0,held:0,remaining:capacity,startsAt:config.starts_at,endsAt:config.ends_at}};}
  else {status=404;result={message:'No schedule yet'};}
 }
 else if(route.includes('/promo-codes')){
  if(method==='POST'){assert.equal(body.code,'TICKET10');assert.equal(body.discountKind,'percent');assert.equal(body.discountValue,'10');assert.equal(body.usageLimit,50);assert.equal(body.perPersonLimit,1);assert.equal(body.eventIds[0],pendingItems.find(row=>row.kind==='event').id);const row={id:'99999999-9999-4999-8999-999999999999',...body,active:true,used:0,held:0};pendingPromos.push(row);result=row;}
  else if(method==='PATCH'){const row=pendingPromos.find(row=>route.endsWith('/'+row.id));assert.ok(row);assert.equal(body.active,false);row.active=false;result=row;}
  else result={items:pendingPromos};
 }
 else if(route.endsWith('/media'))result={data:{items:[]}};
 else if(route.endsWith('/presentation'))result={display_name:'Synthetic Restaurant',name:'Synthetic venue',summary:'',verified:false,brand_images:{}};
 else if(route==='/api/auth/update-user'||route==='/api/auth/change-password')result={success:true};
 else if(route.endsWith('/unread-count'))result={data:{unread:applied&&!noticeRead?1:0}};
 else if(route==='/api/v1/business/onboarding/account/notifications')result={data:{items:applied?[{id:'synthetic-review-notice',businessId:id,businessName:'Synthetic Restaurant',kind:'business_verification',title:'Business under review',description:'Your business application was submitted.',created_at:new Date().toISOString(),read:noticeRead}]:[],nextOffset:null}};
 else if(route==='/api/v1/business/onboarding/account/notifications/synthetic-review-notice/read'&&method==='PUT'){noticeRead=true;result={data:{read:true}};}
 else if(route.endsWith('/branches'))result=applied?[{id:branchId,business_id:id,name:'Synthetic venue',active:true,is_default:true,registered_location:true,address:'12 Synthetic Street'}]:[];
 else if(route.endsWith('/catalogue'))result=route.includes(id)?pendingItems:[];
 else if(route.endsWith('/availability'))result=route.includes(id)?pendingSlots:[];
 else if(route.endsWith('/hours')||route.endsWith('/orders')||route.endsWith('/reservations'))result=[];
 else if(route.endsWith('/overview'))result={branches:0,orders:0,reservations:0,catalogue_items:0,fulfilled_order_total_minor:'0'};
 else {status=404;result={message:'Fixture route unavailable'};}
 res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(result));
});
await new Promise(resolve=>api.listen(port,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/tmp/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
try{
 const page=await browser.newPage({viewport:{width:390,height:900},ignoreHTTPSErrors:origin.startsWith('https:')});
 page.setDefaultTimeout(30000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 // Record even transient dashboard/customer skeletons before the auth page settles.
 await page.addInitScript(()=>{
  window.authSkeletonSeen=false;
  const scan=()=>{if(document.querySelector('.customer-boot-frame,.business-loading-page,.merchant-shell')||Array.from(document.querySelectorAll('h1')).some(h=>['Access unavailable','Unable to load registration'].includes(h.textContent?.trim())))window.authSkeletonSeen=true;};
  new MutationObserver(scan).observe(document,{childList:true,characterData:true,subtree:true});scan();
 });
 const noSkeleton=async()=>assert.equal(await page.evaluate(()=>window.authSkeletonSeen),false,'Unexpected skeleton while opening an auth screen');
 const watchExit=async(stage)=>page.evaluate(stage=>{
  window.exitFrames=[];window.exitRecording=true;window.exitStart=performance.timeOrigin;
  const scan=()=>{if(!window.exitRecording)return;
   const reg=document.querySelector('.reg-journey'),login=document.querySelector('[data-account=business]');
   const frame=document.querySelector('.business-auth-pending,.customer-boot-frame,.business-loading-page,.merchant-shell')?'interstitial':reg?'registration:'+reg.dataset.regScreen:login?'login':'blank';
   if(window.exitFrames.at(-1)!==frame)window.exitFrames.push(frame);requestAnimationFrame(scan);
  };requestAnimationFrame(scan);
 },stage);
 const assertExit=async(stage)=>{
  await page.waitForTimeout(250);
  assert.deepEqual(await page.evaluate(()=>{window.exitRecording=false;return window.exitFrames;}),['registration:'+stage,'login']);
  assert.equal(await page.evaluate(()=>window.exitStart===performance.timeOrigin),true,'Logout must stay in the same document');
  assert.equal(await page.evaluate(async()=>await (await fetch('/api/auth/get-session')).json()),null);
 };
 const title=text=>page.getByRole('heading',{name:text,exact:true});
 await page.addInitScript(ticketing=>{
  window.wrongDashboardSeen=false;
  const scan=()=>{if(ticketing&&(document.querySelector('.merchant-overview')||Array.from(document.querySelectorAll('.merchant-nav button')).some(button=>button.textContent?.trim()==='Reservations')))window.wrongDashboardSeen=true;};
  new MutationObserver(scan).observe(document,{childList:true,characterData:true,subtree:true});scan();
 },ticketing);
 const checkNewWorkspace=async()=>{
  await page.locator(ticketing?'.v2-event-home':'.merchant-overview').waitFor();
  assert.equal(await page.locator('.merchant-shell').getAttribute('data-event-workspace'),String(ticketing));
  assert.equal(await page.evaluate(()=>window.wrongDashboardSeen),false,'Ticketing must not flash the reservation dashboard or navigation');
  assert.equal(await page.getByRole('heading',{name:'Business under review',exact:true}).count(),0);
  assert.equal(await page.getByRole('heading',{name:'Complete your business verification',exact:true}).count(),0);
  const nav=page.getByRole('navigation',{name:'Merchant navigation'});
  assert.deepEqual(await nav.getByRole('button').allTextContents(),ticketing?['Home','Events','Earnings','Account']:['Home','Reservations','Menu','Earnings','Account']);
  if(ticketing)assert.equal(await page.getByRole('button',{name:'Scan QR',exact:true}).count(),0);
  if(process.env.REGISTRATION_CAPTURE_DIR)await page.screenshot({path:process.env.REGISTRATION_CAPTURE_DIR+'/workspace-home-'+(ticketing?'tickets':'restaurant')+'.png',fullPage:true});
  await page.getByRole('button',{name:'Notifications',exact:true}).click();
  await page.locator('.merchant-shell[data-business-tab="Notifications"]').waitFor();
  await page.getByRole('button',{name:'Business under review',exact:true}).waitFor();
  if(deferLocation&&!ticketing){
   await page.getByRole('heading',{name:'Complete your business verification',exact:true}).waitFor();
   await page.getByRole('button',{name:'Confirm location',exact:true}).click();
   await page.locator('.merchant-shell[data-business-tab="Location"]').waitFor();
   await page.getByRole('button',{name:'Notifications',exact:true}).click();await page.locator('.merchant-shell[data-business-tab="Notifications"]').waitFor();
   await page.getByRole('button',{name:'Upload business photo',exact:true}).waitFor();
  }
  await page.getByRole('button',{name:'Business under review',exact:true}).click();await page.locator('.merchant-shell[data-business-tab="Verification"]').waitFor();
  assert.equal(noticeRead,true);
  await page.getByRole('navigation',{name:'Merchant navigation'}).getByRole('button',{name:'Home',exact:true}).click();
  await page.locator(ticketing?'.v2-event-home':'.merchant-overview').waitFor();
  console.log('PASS '+(ticketing?'ticketing':'reservation')+' registered workspace with empty catalogue, no wrong navigation, verification actions only in Notifications.');
  if(!deferLocation){
   await nav.getByRole('button',{name:'Earnings',exact:true}).click();await page.locator('.payout-page').first().waitFor();
   const withdraw=page.getByRole('button',{name:'Withdraw',exact:true});
   if(ticketing){
    await page.getByRole('region',{name:'Next payout',exact:true}).waitFor();
    assert.equal(await withdraw.count(),0,'Ticket Earnings has no withdrawal control');
    await page.getByRole('region',{name:'Bank details',exact:true}).getByRole('button').click();
    await page.locator('.merchant-shell[data-business-tab="Payout account"]').waitFor();
    assert.equal(await withdraw.count(),0,'Pending ticketing owner cannot withdraw from payout account');
    await page.getByRole('button',{name:'Back',exact:true}).click();
    await page.locator('.event-earnings-reference').waitFor();
   }else{await withdraw.waitFor();assert.equal(await withdraw.isDisabled(),true);await page.getByText('Ready to withdraw',{exact:true}).waitFor();}
   assert.equal(await page.getByText('Financial activity',{exact:true}).count(),0);
   if(process.env.REGISTRATION_CAPTURE_DIR)await page.screenshot({path:process.env.REGISTRATION_CAPTURE_DIR+'/workspace-finance-'+(ticketing?'tickets':'restaurant')+'.png',fullPage:true});
   if(!ticketing){
    await nav.getByRole('button',{name:'Reservations',exact:true}).click();await page.locator('.reservation-calendar').waitFor();
    assert.equal(await page.getByRole('button',{name:/Scan guest QR/}).isDisabled(),true);
    await page.getByRole('button',{name:'All reservations',exact:true}).click();await page.getByText('No reservations in this view.',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Calendar',exact:true}).click();
    if(process.env.REGISTRATION_CAPTURE_DIR)await page.screenshot({path:process.env.REGISTRATION_CAPTURE_DIR+'/workspace-reservations.png',fullPage:true});
    await page.getByRole('button',{name:/Reservation setup/}).click();await page.locator('.table-calendar input[name=price]').fill('5000');await page.getByRole('button',{name:'Save changes',exact:true}).click();await page.getByText('Changes saved.',{exact:true}).waitFor();
    assert.ok(pendingItems.some(item=>item.reservation_capacity&&!item.published));
    await nav.getByRole('button',{name:'Menu',exact:true}).click();await page.getByRole('button',{name:'Add menu item',exact:true}).click();
    await page.locator('.menu-sheet input[name=name]').fill('Private draft meal');
    await page.locator('.menu-sheet select[name=category]').selectOption('Mains');await page.locator('.menu-sheet input[name=price]').fill('2500');
    assert.equal(await page.locator('.menu-sheet input[name=publish]').isDisabled(),true);
    await page.getByRole('button',{name:'Save Item',exact:true}).click();await page.getByText('Private draft meal',{exact:true}).waitFor();
    await page.reload();await page.getByText('Private draft meal',{exact:true}).waitFor();
    assert.equal(await page.getByRole('switch',{name:'Publication of Private draft meal'}).isDisabled(),true);
    await nav.getByRole('button',{name:'Account',exact:true}).click();
    await page.getByRole('button',{name:/View my store/}).click();await page.getByText('Private preview · not published',{exact:true}).waitFor();
    await page.getByRole('heading',{name:'Private draft meal',exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Add Private draft meal',exact:true}).isDisabled(),true);
    assert.ok(!calls.some(([,route])=>route==='/api/v1/discovery/venues/'+branchId));
    await page.getByRole('button',{name:'Back to my dashboard',exact:true}).click();
   }else{
    await nav.getByRole('button',{name:'Events',exact:true}).click();await page.getByRole('button',{name:'Create event',exact:true}).click();
    // The original file only needs to be a decodable JPEG or PNG at or below 5 MB.
    // A genuine one-pixel image is allowed; a zero/invalid image is not.
    const photoInput=page.locator('.menu-sheet input[type=file]'),preview=page.locator('.menu-sheet .photo-target img');
    const target=page.locator('.v2-event-editor .photo-target');
    await page.getByText('Best fit: 1280 × 720 px · All dimensions accepted',{exact:true}).waitFor();
    const viewport=page.viewportSize();
    const geometry=async()=>await target.evaluate(el=>{
      const r=el.getBoundingClientRect(),f=el.querySelector('.v2-event-photo-frame').getBoundingClientRect();
      return {width:r.width,height:r.height,ratio:f.width/f.height,contained:f.left>=r.left&&f.right<=r.right+1,overflow:el.scrollWidth>el.clientWidth+1};
    });
    const before=new Map();
    for(const width of [320,390,768,1440]){
      await page.setViewportSize({width,height:900});
      const g=await geometry();assert.ok(Math.abs(g.ratio-16/9)<0.02&&g.contained&&!g.overflow);
      before.set(width,g.height);
    }
    await page.setViewportSize(viewport);
    const tiny=await page.evaluate(()=>{
      const c=document.createElement('canvas');c.width=1;c.height=1;
      const ctx=c.getContext('2d');ctx.fillStyle='#fa3f38';ctx.fillRect(0,0,1,1);
      return {png:c.toDataURL('image/png').split(',')[1],jpeg:c.toDataURL('image/jpeg').split(',')[1]};
    });
    const png=Buffer.from(tiny.png,'base64'),jpg=Buffer.from(tiny.jpeg,'base64');
    assert.ok(png.length<1024&&jpg.length<1024);
    const errorMessage='Choose a valid JPG or PNG up to 5 MB.';
    await photoInput.setInputFiles({name:'invalid.png',mimeType:'image/png',buffer:Buffer.from('not an image')});
    await page.locator('.menu-sheet form [role=alert]').filter({hasText:errorMessage}).waitFor();
    await photoInput.setInputFiles({name:'one-pixel.png',mimeType:'image/png',buffer:png});
    await preview.waitFor();await page.waitForFunction(()=>document.querySelector('.menu-sheet .photo-target img')?.naturalWidth===1);
    const pngPreview=await preview.getAttribute('src');assert.match(pngPreview,/^data:image\/jpeg;base64,\/9j\//);
    await photoInput.setInputFiles({name:'too-big.jpg',mimeType:'image/jpeg',buffer:Buffer.concat([jpg,Buffer.alloc(5*1024*1024+1-jpg.length)])});
    await page.locator('.menu-sheet form [role=alert]').filter({hasText:errorMessage}).waitFor();
    assert.equal(await preview.getAttribute('src'),pngPreview,'An oversized replacement must not discard the valid picture');
    await photoInput.setInputFiles({name:'one-pixel.jpg',mimeType:'image/jpeg',buffer:jpg});
    await page.locator('.menu-sheet form [role=alert]').filter({hasText:errorMessage}).waitFor({state:'hidden'});
    await page.waitForFunction(()=>document.querySelector('.menu-sheet .photo-target img')?.naturalHeight===1);
    // A tall original must also be accepted, but neither its size nor aspect
    // ratio may change the displayed frame or create horizontal overflow.
    const portrait=Buffer.from(await page.evaluate(()=>{
      const c=document.createElement('canvas');c.width=1600;c.height=2600;
      const ctx=c.getContext('2d');ctx.fillStyle='#fa3f38';ctx.fillRect(0,0,c.width,c.height);
      ctx.fillStyle='#123456';ctx.fillRect(0,0,600,2400);
      return c.toDataURL('image/png').split(',')[1];
    }),'base64');
    assert.ok(portrait.length<5*1024*1024);
    await photoInput.setInputFiles({name:'portrait.png',mimeType:'image/png',buffer:portrait});
    await page.waitForFunction(()=>document.querySelector('.menu-sheet .photo-target img')?.naturalHeight===1920);
    for(const width of [320,390,768,1440]){
      await page.setViewportSize({width,height:900});
      const g=await geometry();
      assert.ok(Math.abs(g.ratio-16/9)<0.02&&g.contained&&!g.overflow);
      assert.ok(Math.abs(g.height-before.get(width))<=2,'Photo upload changes the card height: '+width);
      assert.equal(await preview.evaluate(el=>getComputedStyle(el).objectFit),'contain');
      const sourceRatio=await preview.evaluate(el=>el.naturalWidth/el.naturalHeight);
      assert.ok(Math.abs(sourceRatio-1600/2600)<0.02,'stored portrait composition must be preserved');
    }
    await page.setViewportSize(viewport);
    await photoInput.setInputFiles({name:'portrait-final.png',mimeType:'image/png',buffer:portrait});
    await page.waitForFunction(()=>document.querySelector('.menu-sheet .photo-target img')?.naturalHeight===1920);
    await page.locator('.menu-sheet input[name=name]').fill('Private draft event');await page.locator('.menu-sheet input[name=price]').fill('2500');
    const photoWrite=page.waitForResponse(r=>r.url().endsWith('/menu')&&r.request().method()==='POST');
    await page.getByRole('button',{name:'Save draft and continue',exact:true}).click();
    const savedPhoto=await photoWrite;assert.equal(savedPhoto.status(),201);
    const photoBody=savedPhoto.request().postDataJSON();
    assert.match(photoBody.photo,/^data:image\/jpeg;base64,\/9j\//);assert.ok(photoBody.photo.length<=44000);
    assert.match(photoBody.eventArtwork,/^data:image\/jpeg;base64,\/9j\//);assert.ok(photoBody.eventArtwork.length<=900000);
    const savedDimensions=await page.evaluate(async src=>{const img=new Image();img.src=src;await img.decode();return {width:img.naturalWidth,height:img.naturalHeight}},photoBody.eventArtwork);
    assert.equal(savedDimensions.height,1920);assert.ok(Math.abs(savedDimensions.width/savedDimensions.height-1600/2600)<0.02);
    console.log('PASS uploaded event artwork retains 1920px flyer separately from catalogue thumbnail.');
    assert.equal(pendingItems.find(item=>item.kind==='event').menu_photo,photoBody.photo);
    console.log('PASS event flyer: tiny JPEG and PNG accepted, invalid and oversized images rejected before save.');
    await page.locator('.v2-event-schedule input[name=start]').fill('2028-01-05T17:00');
    await page.locator('.v2-event-schedule input[name=end]').fill('2028-01-05T20:00');await page.locator('.v2-event-schedule input[name=guests]').fill('70');
    // Map provider may be unavailable but verified browser location lookup can still supply a pin.
    const venueAddress=page.getByLabel('Event venue / address',{exact:true});
    await page.getByText('Choose on map',{exact:true}).click();
    await page.context().grantPermissions(['geolocation'],{origin});await page.context().setGeolocation({latitude:6.6,longitude:3.35,accuracy:25});
    await page.getByRole('button',{name:'Use my current location',exact:true}).click();
    await page.getByRole('button',{name:'Confirm event location',exact:true}).click();
    await page.getByText('Map pin added',{exact:true}).waitFor();
    assert.equal(await venueAddress.inputValue(),'12 Confirmed Street, Ikeja, Lagos');
    await venueAddress.fill('Synthetic Event Venue');
    // Inspect the actual expanded venue form in both V2 themes and across screen sizes.
    const originalTheme=await page.locator('.merchant-shell').getAttribute('data-theme');
    const originalViewport=page.viewportSize();
    for(const width of [320,390,768,1440])for(const theme of ['light','dark']){
     await page.setViewportSize({width,height:900});
     await page.locator('.merchant-shell').evaluate((el,t)=>el.dataset.theme=t,theme);
     const result=await page.locator('.v2-event-venue').evaluate(el=>{
      const rect=el.getBoundingClientRect(),input=el.querySelector('input'),map=el.querySelector('.v2-event-venue-map'),pin=el.querySelector('.v2-venue-pin');
      const inside=node=>{const r=node.getBoundingClientRect();return r.left>=rect.left-2&&r.right<=rect.right+2};
      const style=getComputedStyle(el),field=getComputedStyle(input);
      return {overflow:document.documentElement.scrollWidth>innerWidth,inside:[input,map,pin].every(inside),inputHeight:input.getBoundingClientRect().height,color:style.backgroundColor,field:field.backgroundColor};
     });
     assert.equal(result.overflow,false,theme+' '+width);assert.equal(result.inside,true,theme+' '+width);assert.ok(result.inputHeight>=44,theme+' '+width+' venue field height '+result.inputHeight);assert.notEqual(result.color,result.field,theme+' '+width+' venue field contrast');
     if(process.env.REGISTRATION_CAPTURE_DIR)await page.screenshot({path:process.env.REGISTRATION_CAPTURE_DIR+'/event-venue-'+theme+'-'+width+'.png',fullPage:true});
    }
    await page.locator('.merchant-shell').evaluate((el,t)=>el.dataset.theme=t,originalTheme);
    await page.setViewportSize(originalViewport);
    console.log('PASS event venue UI: 8 responsive theme/viewport combinations, manual address and confirmed map pin.');
    const eventWrite=page.waitForResponse(r=>r.url().includes('/events/')&&r.request().method()==='PATCH');
    await page.getByRole('button',{name:'Save and continue',exact:true}).click();
    const venueResponse=await eventWrite;assert.equal(venueResponse.status(),200);const venuePayload=venueResponse.request().postDataJSON();
    assert.deepEqual([venuePayload.venueAddress,venuePayload.venueLatitude,venuePayload.venueLongitude],['Synthetic Event Venue',6.6,3.35]);
    await page.getByLabel('Ticket capacity',{exact:true}).fill('60');
    const inventoryResponse=page.waitForResponse(r=>r.url().endsWith('/inventory')&&r.request().method()==='POST');await page.getByRole('button',{name:/Save inventory:/i}).click();assert.equal((await inventoryResponse).status(),200);await page.waitForLoadState('networkidle');
    await page.getByRole('button',{name:'Add ticket class',exact:true}).click();await page.getByLabel('Name',{exact:true}).fill('Regular');await page.getByLabel('Price (₦)',{exact:true}).fill('2500');await page.getByLabel('Capacity',{exact:true}).fill('40');await page.getByRole('button',{name:'Save ticket class',exact:true}).click();await page.getByText('Regular',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Add ticket class',exact:true}).click();await page.getByLabel('Name',{exact:true}).fill('VIP');await page.getByLabel('Price (₦)',{exact:true}).fill('5000');await page.getByLabel('Capacity',{exact:true}).fill('20');await page.getByRole('button',{name:'Save ticket class',exact:true}).click();await page.getByText('VIP',{exact:true}).waitFor();
    assert.deepEqual(pendingTicketClasses.get(pendingItems.find(x=>x.kind==='event').id).map(row=>[row.name,row.priceMinor,row.capacity]),[['Regular','250000',40],['VIP','500000',20]]);
    await page.getByRole('button',{name:/Review event/}).click();await page.getByRole('heading',{name:'Private draft event',exact:true}).waitFor();
    assert.equal(pendingInventory.get(pendingItems.find(x=>x.kind==='event').id),60);
    await page.reload();await page.getByRole('button',{name:/Drafts/}).click();await page.getByRole('button',{name:'Open Private draft event',exact:true}).click();
    await page.getByText('0 / 60',{exact:true}).waitFor();
    await nav.getByRole('button',{name:'Events',exact:true}).click();
    // The explicit page route survives reload. Return to the event list if detail is still open.
    if(await page.getByRole('button',{name:'Back',exact:true}).count())await page.getByRole('button',{name:'Back',exact:true}).first().click();
    await page.getByRole('button',{name:'See all codes',exact:true}).click();
    await title('Promo codes').waitFor();
    assert.equal(await page.getByRole('button',{name:'Events',exact:true}).getAttribute('aria-current'),'page');
    await page.getByRole('button',{name:'Create code',exact:true}).waitFor();
    assert.equal(await page.getByText('EARLYBIRD',{exact:true}).count(),0);
    await page.getByLabel('Code',{exact:true}).fill('ticket10');
    await page.getByLabel('How much off',{exact:true}).fill('10%');
    await page.getByLabel('Ends on',{exact:true}).fill('2028-01-05');
    await page.getByLabel('Total uses',{exact:true}).fill('50');
    await page.getByRole('button',{name:'Only the ones I pick',exact:true}).click();
    await page.getByText('Private draft event',{exact:true}).waitFor();
    await page.getByRole('checkbox').check();
    await page.getByRole('button',{name:'Create code',exact:true}).click();await page.getByText('TICKET10',{exact:true}).waitFor();
    assert.equal(pendingPromos.length,1);
    await page.reload();await title('Promo codes').waitFor();await page.getByText('TICKET10',{exact:true}).waitFor();
    const promoSwitch=page.getByRole('switch',{name:'TICKET10 on'});await promoSwitch.click();await page.waitForFunction(()=>document.querySelector('[role=switch][aria-label="TICKET10 on"]')?.getAttribute('aria-checked')==='false');assert.equal(pendingPromos[0].active,false);
    await page.getByRole('button',{name:'Back',exact:true}).click();
    await page.getByRole('button',{name:'See all codes',exact:true}).waitFor();
    await page.getByRole('button',{name:'Add a promo code',exact:true}).click();
    await title('Promo codes').waitFor();
    await page.getByLabel('Code',{exact:true}).fill('');
    await page.getByRole('button',{name:'Back',exact:true}).click();
 
   }
   assert.ok(pendingItems.length>0&&pendingItems.every(item=>item.published===false));
   await nav.getByRole('button',{name:'Home',exact:true}).click();await page.locator(ticketing?'.v2-event-home':'.merchant-overview').waitFor();
   console.log('PASS pending workspace renders earnings, saves '+(ticketing?'event schedule and inventory':'reservation calendar and menu')+' drafts, and blocks publication and withdrawal.');
   if(!mobileVenue){
    const shared=['Home','Notifications','My account','Settings','Profile','Gallery','Location','Hours','Branches','Add branch','Staff','Personal profile','Password and security','ID and business check','Verification','Payout account','Support','Health','Reports','Services','View my store','Identity verification','Business Management','Select branch','Orders','Packages','QR','Activity log','Reviews','Finance'];
    const screenTabs=[...shared,...(ticketing?['Events','Promo codes']:['Reservations','Reservation setup','Menu'])];
    let checked=0,short=0,long=0;const layoutIssues=[];
    for(const currentTab of screenTabs){
     await page.goto(origin+'/dashboard?tab='+encodeURIComponent(currentTab));
     await page.locator('.merchant-shell[data-business-tab="'+currentTab+'"]').waitFor();
     await page.waitForLoadState('networkidle');
     for(const [width,height] of [[320,568],[390,844],[768,1024],[1024,768],[1363,900]])for(const theme of ['dark','light']){
      await page.setViewportSize({width,height});
      await page.evaluate(theme=>{document.documentElement.dataset.merchant=theme;document.querySelector('.merchant-shell').dataset.theme=theme;},theme);
      await page.evaluate(()=>document.fonts.ready);
      await page.waitForFunction(()=>{const nav=document.querySelector('.merchant-nav'),shell=document.querySelector('.merchant-shell');return !nav||Math.abs(parseFloat(shell.style.getPropertyValue('--v2-nav-height'))-nav.getBoundingClientRect().height)<=1;});
      const size=await page.evaluate(()=>{
       scrollTo({top:0,behavior:"instant"});const shell=document.querySelector('.merchant-shell'),content=shell.querySelector('.content'),nav=shell.querySelector('.merchant-nav'),style=getComputedStyle(content);
       const doc=document.documentElement,view=innerHeight,rect=content.getBoundingClientRect(),height=nav?.getBoundingClientRect().height??0;
       const clearance=parseFloat(style.paddingBottom),documentHeight=doc.scrollHeight,shellBottom=shell.getBoundingClientRect().bottom;
       // The content may be genuinely long. At its bottom the fixed nav must not overlap it.
       scrollTo({top:documentHeight,behavior:"instant"});const finalBottom=content.getBoundingClientRect().bottom-clearance;
       const navTop=height>0?nav.getBoundingClientRect().top:innerHeight;
       scrollTo({top:0,behavior:"instant"});
       const nested=[...content.querySelectorAll('.business-options,.account-help,.branch-list,.services-page,.branch-form,.guest-scanner')].filter(el=>el.getClientRects().length>0).map(el=>({class:el.className,extra:parseFloat(getComputedStyle(el)[el.matches('.branch-form,.guest-scanner')?'marginBottom':'paddingBottom'])}));
       return {nested,width:doc.scrollWidth,viewportWidth:innerWidth,view,documentHeight,shellBottom,contentBottom:rect.bottom,clearance,height,finalBottom,navTop,overflow:getComputedStyle(document.body).overflowY};
      });
      const label=currentTab+' '+width+'x'+height+' '+theme+': '+JSON.stringify(size);
      const verify=(ok,message)=>{if(!ok)layoutIssues.push(message+' '+label);};
      verify(size.width<=size.viewportWidth+1,'Horizontal overflow');
      verify(size.clearance<=size.height+23,'Extra bottom whitespace');
      verify(size.nested.every(e=>e.extra<=1),'Duplicate nested bottom whitespace');
      // Full-bleed preview and identity details intentionally hide the bottom nav.
      verify(size.height===0||size.clearance>=size.height+18,'Insufficient navigation clearance');
      verify(size.documentHeight<=Math.max(size.view,size.shellBottom)+2,'Document extends beyond shell');
      verify(!['hidden','clip'].includes(size.overflow),'Real content may not be clipped');
      if(size.contentBottom<=size.view+1){short++;verify(size.documentHeight<=size.view+2,'Unnecessary scrolling');}
      else {long++;verify(size.finalBottom<=size.navTop+2,'Bottom nav obscures content');}
      if(currentTab==='Promo codes'&&process.env.REGISTRATION_CAPTURE_DIR&&[390,768,1363].includes(width))await page.screenshot({path:process.env.REGISTRATION_CAPTURE_DIR+'/workspace-home-promo-'+width+'-'+theme+'.png',fullPage:true});
      checked++;
     }
    }
    assert.ok(short>0&&long>0);
    if(layoutIssues.length)console.log('Layout findings:\n'+layoutIssues.join('\n'));
    assert.deepEqual(layoutIssues,[]);
    console.log('PASS '+checked+' responsive workspace checks: '+short+' fit without scrolling, '+long+' scroll only for real content; '+(ticketing?'ticketing':'restaurant')+'.');
    await page.goto(origin+'/dashboard?tab=Home');await page.locator(ticketing?'.v2-event-home':'.merchant-overview').waitFor();
   }
 
  }
 };

 const click=name=>page.getByRole('button',{name,exact:true}).click();
 const fill=(name,value)=>page.getByLabel(name,{exact:true}).fill(value);
 const file=async(name,type,buffer)=>page.locator('input[type=file]').setInputFiles({name,mimeType:type,buffer});
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jF9sAAAAASUVORK5CYII=','base64');
 const checkFit=async(label,selector)=>{
  if(process.env.REGISTRATION_FAST==='true')return;
  for(const [width,height] of [[320,568],[360,640],[390,844],[768,1024],[1024,768],[1363,768],[1363,900]])for(const theme of ['dark','light']){
   await page.setViewportSize({width,height});await page.evaluate(theme=>{document.documentElement.dataset.merchant=theme;const reg=document.querySelector('.reg-journey');if(reg)reg.dataset.theme=theme;},theme);await page.evaluate(()=>document.fonts.ready);
   await page.waitForTimeout(70);
   const dims=await page.evaluate(selector=>{const e=document.querySelector(selector),r=e.getBoundingClientRect();return {scroll:document.documentElement.scrollHeight,body:document.body.scrollHeight,viewport:innerHeight,width:document.documentElement.scrollWidth,expectedWidth:innerWidth,top:r.top,bottom:r.bottom}},selector);
   assert.ok(dims.scroll<=height+1 && dims.width<=width && dims.top>=0 && dims.bottom<=height+1, label+' does not fit '+width+'x'+height+': '+JSON.stringify(dims));
  }
  await page.setViewportSize({width:390,height:900});
  console.log('Viewport fit:',label);
 };
 await page.goto(origin+'/');await page.getByRole('heading',{name:'Grow your business with Fajify'}).waitFor();
 for(let i=1;i<=3;i++){await click('Slide '+i);await checkFit('welcome slide '+i,'.v2-welcome-body');}
 assert.equal(await page.getByRole('link',{name:'Create an account',exact:true}).count(),1);
 assert.equal(await page.getByText('Take a look around first').count(),0);
 // The actual Business login has a reveal control in the same pill.
 await page.goto(origin+'/login');await page.getByRole('heading',{name:'Welcome back',exact:true}).waitFor();
 await checkFit('login','main[data-account=business]>section:last-child>div:last-child');
 const loginPassword=page.getByLabel('Password',{exact:true});
 await loginPassword.fill('SyntheticPassword123!');
 for(const width of [320,390,768,1363])for(const theme of ['dark','light']){
  await page.setViewportSize({width,height:900});await page.evaluate(theme=>{document.documentElement.dataset.merchant=theme},theme);
  const eye=page.getByRole('button',{name:'Show password',exact:true});
  assert.equal(await eye.isVisible(),true);
  assert.equal(await eye.evaluate(el=>{const a=el.getBoundingClientRect(),b=el.parentElement.querySelector('input').getBoundingClientRect();return Math.abs(a.y+a.height/2-b.y-b.height/2)<2&&a.x>=b.right&&a.width>=44}),true);
 }
 await click('Show password');assert.equal(await loginPassword.getAttribute('type'),'text');await click('Hide password');assert.equal(await loginPassword.getAttribute('type'),'password');
 await page.setViewportSize({width:390,height:900});
 const registrationSessionGets=[];
 const recordRegistrationSession=request=>{if(request.method()==='GET'&&new URL(request.url()).pathname==='/api/auth/get-session')registrationSessionGets.push(1)};
 page.on('request',recordRegistrationSession);
 await page.goto(origin+'/register');await title('Create your business account').waitFor();
 await checkFit('signup','.reg-glass');
 await page.setViewportSize({width:390,height:420});const continueButton=page.getByRole('button',{name:'Continue',exact:true});await continueButton.scrollIntoViewIfNeeded();assert.ok(await continueButton.evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;}));
 await page.setViewportSize({width:390,height:900});
 await fill('Full name','Synthetic Owner');await fill('Phone number','08012345678');await fill('Email address','synthetic@example.test');await fill('Password','SyntheticPassword123!');
 assert.equal(await page.getByLabel('NIN (National Identification Number)').count(),0);
 for(const width of [320,390,768,1363])for(const theme of ['dark','light']){
  await page.setViewportSize({width,height:900});await page.locator('.reg-journey').evaluate((el,theme)=>{el.dataset.theme=theme},theme);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  for(const name of ['Show password','Show confirmation password']){
   const eye=page.getByRole('button',{name,exact:true});assert.equal(await eye.isVisible(),true);
   assert.equal(await eye.evaluate(el=>{const a=el.getBoundingClientRect(),b=el.parentElement.querySelector('input').getBoundingClientRect();return Math.abs(a.y+a.height/2-b.y-b.height/2)<2&&a.x>=b.right&&a.width>=44}),true);
  }
 }
 await page.setViewportSize({width:390,height:900});
 await page.locator('#v2-consent').check();
 await fill('Confirm password','DifferentPassword123!');
 const pass=page.getByLabel('Password',{exact:true}),confirm=page.getByLabel('Confirm password',{exact:true});
 assert.equal(await pass.getAttribute('type'),'password');assert.equal(await confirm.getAttribute('type'),'password');
 await click('Show password');assert.equal(await pass.getAttribute('type'),'text');assert.equal(await confirm.getAttribute('type'),'password');await click('Hide password');
 await click('Show confirmation password');assert.equal(await confirm.getAttribute('type'),'text');assert.equal(await pass.getAttribute('type'),'password');await click('Hide confirmation password');
 await click('Continue');await page.getByText('Passwords do not match.',{exact:true}).waitFor();
 assert.equal(calls.filter(([,route])=>route==='/api/auth/sign-up/email').length,0);
 await fill('Confirm password','SyntheticPassword123!');await click('Continue');await title('Check your email').waitFor();
 await page.getByText('We couldn’t send the code. Please try again.',{exact:true}).waitFor();
 await checkFit('otp error','.reg-glass');
 assert.equal(await page.getByLabel('Password',{exact:true}).count(),0);assert.equal(await page.getByText('Authenticator code (if enabled)').count(),0);assert.equal(await page.getByRole('button',{name:'Sign out',exact:true}).count(),0);
 await click('Resend code');await page.getByText('We sent a 6-digit code to',{exact:false}).waitFor();assert.equal(await page.getByRole('button',{name:/Resend in/}).isDisabled(),true);
 await checkFit('otp sent','.reg-glass');
 await page.waitForLoadState('networkidle');
 assert.equal(registrationSessionGets.length,0,'Signup and OTP do not need a browser session probe');
 page.off('request',recordRegistrationSession);
 // An active registration session must not enter settings by URL, reload or API.
 slowVerification=true;
 for(const path of ['/business/dashboard?tab=My%20account','/dashboard?tab=My%20account','/dashboard?tab=Password%20and%20security','/verification','/login','/','/account-security?experience=business']){
  await page.goto(origin+path);await title('Check your email').waitFor();
  assert.equal(new URL(page.url()).pathname,'/onboarding');
  assert.equal(await page.locator('.merchant-shell').count(),0);
  await noSkeleton();
 }
 slowVerification=false;
 slowVerification=true;await page.reload();await title('Check your email').waitFor();await noSkeleton();slowVerification=false;
 const denied=await page.evaluate(async()=>Promise.all([
  fetch('/api/platform/business/onboarding/account/kyc'),
  fetch('/api/platform/business/onboarding/draft/current'),
  fetch('/api/auth/update-user',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'Should not change'})}),
  fetch('/api/auth/change-password',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({currentPassword:'SyntheticPassword123!',newPassword:'NotApplied123456'})}),
 ].map(async pending=>{const response=await pending;return [response.status,(await response.json()).code]})));
 assert.deepEqual(denied,Array(4).fill([403,'EMAIL_VERIFICATION_REQUIRED']));
 sessionUnavailable=true;
 const unavailable=await page.evaluate(async()=>{const response=await fetch('/api/platform/business/onboarding/account/kyc');return [response.status,(await response.json()).code]});
 sessionUnavailable=false;assert.deepEqual(unavailable,[503,'SESSION_UNAVAILABLE']);
 assert.ok(!calls.some(([,route])=>route.startsWith('/api/v1/business/')||route==='/api/auth/update-user'||route==='/api/auth/change-password'));
 // The arrow cancels this registration session, not the account. Sign-in resumes OTP.
 await click('Back');await page.getByText('Unable to go back. Please try again.',{exact:true}).waitFor();await title('Check your email').waitFor();assert.equal(await page.locator('.merchant-shell').count(),0);
 await watchExit('code');await click('Back');await page.getByRole('heading',{name:'Welcome back',exact:true}).waitFor();await assertExit('code');await noSkeleton();
 assert.equal(new URL(page.url()).pathname,'/login');assert.equal(await page.locator('.merchant-shell').count(),0);
 assert.ok(calls.some(([,route])=>route==='/api/auth/sign-out'));
 await page.goto(origin+'/dashboard?tab=My%20account');await page.getByRole('heading',{name:'Welcome back',exact:true}).waitFor();
 await page.goto(origin+'/login');await page.waitForLoadState('networkidle');
 await click('Show password');await page.getByRole('button',{name:'Hide password',exact:true}).waitFor();await click('Hide password');
 await page.locator('input[type=email]').fill('synthetic@example.test');await fill('Password','SyntheticPassword123!');const directRoutes=[];const recordRoute=request=>{if(request.method()==='GET'&&['/login','/register','/onboarding','/dashboard','/verification'].includes(new URL(request.url()).pathname))directRoutes.push(new URL(request.url()).pathname)};page.on('request',recordRoute);slowVerification=true;await click('Log in');
 await title('Check your email').waitFor();await page.waitForLoadState('networkidle');slowVerification=false;page.off('request',recordRoute);await noSkeleton();assert.ok(directRoutes.includes('/onboarding'));assert.ok(!directRoutes.includes('/dashboard'));assert.equal(await page.locator('.merchant-shell').count(),0);
 assert.equal(calls.filter(([,route])=>route==='/api/auth/sign-up/email').length,1);
 assert.equal(await page.getByLabel('Password',{exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'Sign out',exact:true}).count(),0);
 await fill('Digit 1','000000');await click('Confirm');await page.getByText('Invalid verification code',{exact:true}).waitFor();
 await fill('Digit 1','123456');await click('Confirm');await title('What do you want to do?').waitFor();
 await page.waitForLoadState('networkidle');
 assert.equal(calls.filter(([method,route])=>method==='GET'&&route.endsWith('/account/kyc/nin')).length,0,'Do not fetch NIN ahead of verification');
 const rejectDashboard=async(label)=>{
  const callsBefore=calls.length;
  const result=await page.evaluate(async()=>Promise.all([
   fetch('/api/platform/business/onboarding/account/notifications'),
   fetch('/api/platform/businesses/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/overview'),
   fetch('/api/auth/update-user',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'Should not change'})}),
   fetch('/api/auth/change-password',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({currentPassword:'SyntheticPassword123!',newPassword:'NotApplied123456'})}),
  ].map(async item=>{const response=await item;return [response.status,(await response.json()).code]})));
  assert.deepEqual(result,Array(4).fill([403,'REGISTRATION_INCOMPLETE']),label);assert.equal(await page.getByRole('button',{name:'Sign out',exact:true}).count(),0);
  assert.ok(!calls.slice(callsBefore).some(([,route])=>route.includes('/overview')||route.includes('/account/notifications')||route==='/api/auth/update-user'||route==='/api/auth/change-password'));
  assert.equal(await page.locator('.merchant-shell').count(),0);
 };
 const capture=async(name)=>{
  const path=process.env.REGISTRATION_CAPTURE_DIR;if(!path)return;
  const original=page.viewportSize(),theme=await page.locator('.reg-journey').getAttribute('data-theme');
  await page.setViewportSize({width:768,height:1024});
  await page.locator('.reg-journey').evaluate(el=>{el.dataset.theme='dark';});
  await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(260);
  await page.screenshot({path:path+'/'+name+'.png',fullPage:true});
  if(original)await page.setViewportSize(original);
  await page.locator('.reg-journey').evaluate((el,theme)=>{el.dataset.theme=theme??'dark';},theme);
 };
 const checkStageFit=async(label)=>{
  const original=page.viewportSize();
  const originalTheme=await page.locator('.reg-journey').getAttribute('data-theme');
  for(const [width,height] of [[320,568],[390,844],[768,1024],[1024,768],[1363,900]])for(const theme of ['dark','light']){
   await page.setViewportSize({width,height});
   await page.locator('.reg-journey').evaluate((el,theme)=>{el.dataset.theme=theme;},theme);
   await page.evaluate(()=>document.fonts.ready);
   const geometry=await page.evaluate(()=>{
    window.scrollTo(0,0);
    const wrap=document.querySelector('.reg-journey .reg-wrap');
    const contentHeight=Math.ceil(wrap.getBoundingClientRect().height);
    const pad=parseFloat(getComputedStyle(wrap).paddingBottom);
    const doc=document.documentElement;
    const scrollHeight=Math.max(doc.scrollHeight,document.body.scrollHeight);
    window.scrollTo(0,100000);
    return {contentHeight,pad,scrollHeight,viewport:innerHeight,scrollY,overflow:doc.scrollWidth-innerWidth};
   });
   assert.ok(geometry.pad<=40,label+' has unnecessary bottom spacing '+JSON.stringify(geometry));
   assert.ok(geometry.overflow<=1,label+' overflows horizontally '+JSON.stringify(geometry));
   assert.ok(geometry.scrollHeight<=Math.max(geometry.viewport,geometry.contentHeight)+2,label+' has extra vertical space '+JSON.stringify(geometry));
   if(geometry.contentHeight<=geometry.viewport+1)assert.ok(geometry.scrollY<=1,label+' scrolls despite fitting '+width+'x'+height+' '+JSON.stringify(geometry));
   else assert.ok(geometry.scrollY>=geometry.contentHeight-geometry.viewport-3,label+' long form cannot fully scroll '+JSON.stringify(geometry));
   if(label==='Verify your business'&&width>=768)assert.ok(geometry.scrollY<=1,'Tablet verification page must not scroll');
  }
  if(original)await page.setViewportSize(original);
  await page.locator('.reg-journey').evaluate((el,theme)=>{if(theme)el.dataset.theme=theme;else delete el.dataset.theme;},originalTheme);
  await page.evaluate(()=>window.scrollTo(0,0));
 };
 const checkLater=async()=>{
  const original=page.viewportSize(),theme=await page.locator('.reg-journey').getAttribute('data-theme');
  for(const width of [320,390,768,1363])for(const mode of ['dark','light']){
   await page.setViewportSize({width,height:900});await page.locator('.reg-journey').evaluate((el,mode)=>{el.dataset.theme=mode},mode);
   const later=page.getByRole('button',{name:'Do it later',exact:true});assert.equal(await later.isVisible(),true);
   const geometry=await later.evaluate(el=>{const box=el.getBoundingClientRect(),h=el.parentElement.querySelector('h1').getBoundingClientRect(),wrap=el.closest('.reg-wrap').getBoundingClientRect();return {left:box.left,right:box.right,height:box.height,headingRight:h.right,wrapRight:wrap.right,overflow:document.documentElement.scrollWidth-innerWidth};});assert.ok(geometry.left>=geometry.headingRight-1&&geometry.right<=geometry.wrapRight+1&&geometry.height>=43.5&&geometry.overflow<=1,JSON.stringify({width,mode,geometry}));
  }
  if(original)await page.setViewportSize(original);
  await page.locator('.reg-journey').evaluate((el,theme)=>{el.dataset.theme=theme??'dark'},theme);
 };
 const direct=async(label)=>{
  for(const path of ['/dashboard?tab=My%20account']){
   await page.goto(origin+path);await title(label).waitFor();await page.waitForLoadState('networkidle');assert.equal(new URL(page.url()).pathname,'/onboarding');await noSkeleton();assert.equal(await page.locator('.merchant-shell').count(),0);
  }
  await checkStageFit(label);
  await rejectDashboard(label);
 };
 await direct('What do you want to do?');
 const bypass=await page.evaluate(async()=>{const r=await fetch('/api/platform/business/onboarding',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({displayName:'Incomplete application'})});return [r.status,(await r.json()).code]});
 assert.deepEqual(bypass,[400,'REGISTRATION_DRAFT_REQUIRED']);assert.equal(applyCount,0);
 for(const path of ['/account-security?experience=business','/demo-payout','/dashboard#business-management','/login','/verification','/onboarding?tab=Password%20and%20security#business-management']){await page.goto(origin+path);await title('What do you want to do?').waitFor();assert.equal(await page.locator('.merchant-shell').count(),0);}
 await watchExit('goals');await click('Back');await page.getByRole('heading',{name:'Welcome back',exact:true}).waitFor();await assertExit('goals');await page.waitForLoadState('networkidle');
 await page.locator('input[type=email]').fill('synthetic@example.test');await fill('Password','SyntheticPassword123!');await click('Log in');await title('What do you want to do?').waitFor();assert.equal(await page.locator('.merchant-shell').count(),0);
 for(const [width,height] of [[320,568],[390,844],[768,1024],[1363,900]])for(const theme of ['dark','light']){
  await page.setViewportSize({width,height});
  await page.locator('.reg-journey').evaluate((el,theme)=>{el.dataset.theme=theme},theme);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.equal(await page.getByRole('button',{name:'Sign out',exact:true}).count(),0);
 }
 await page.setViewportSize({width:390,height:900});
 assert.equal(await page.getByRole('button',{name:'Continue',exact:true}).isDisabled(),true);await page.getByRole('button',{name:ticketing?/Sell tickets/:/Take reservations/}).click();
 assert.equal(await page.getByText('What type of business is it?',{exact:true}).count(),ticketing?0:1);if(!ticketing)await click('Restaurant');assert.equal(await page.getByText('Business size',{exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'Sign out',exact:true}).count(),0);await click('Continue');await title('Your fees').waitFor();
 assert.equal(await page.locator('.reg-wrap').evaluate(el=>getComputedStyle(el).animationName),'registration-step-in');
 await page.locator('.reg-fee-rate').getByText(ticketing?'8%':'30%',{exact:true}).waitFor();
 assert.equal(await page.locator('.reg-fee-example strong').textContent(),ticketing?'₦9,200':'₦3,500');
 assert.equal(await page.getByText('No sign-up cost and no monthly fee. You only pay when you sell.',{exact:true}).count(),1);
 // Simulate the admin publishing a new default while the owner is away.
 feeDefaults={...feeDefaults,[ticketing?'ticket':'reservation']:{commissionBps:ticketing?950:2800,version:2}};
 await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.reg-wrap').evaluate(el=>getComputedStyle(el).animationName),'none');await page.emulateMedia({reducedMotion:'no-preference'});
 await noSkeleton();
 // A returning owner must see only login and the actual saved step. Delay
 // identity, session and draft reads so any intermediate frame is detectable.
 for(const [width,height,theme] of [[390,844,'light'],[768,1024,'dark'],[1363,900,'light']]){
  await page.context().clearCookies();
  await page.goto(origin+'/login');
  await title('Welcome back').waitFor();
  await page.setViewportSize({width,height});
  await page.evaluate(theme=>{localStorage.setItem('fajify:merchant-theme',theme);},theme);
  await page.reload();await title('Welcome back').waitFor();await page.waitForLoadState('networkidle');
  await fill('Email address','synthetic@example.test');await fill('Password','SyntheticPassword123!');
  await page.evaluate(()=>{
   window.resumeFrames=[];window.resumeRecording=true;
   const scan=()=>{if(!window.resumeRecording)return;
    const reg=document.querySelector('.reg-journey'),login=document.querySelector('[data-account=business]');
    const frame=document.querySelector('.business-auth-pending,.customer-boot-frame,.business-loading-page,.merchant-shell')?'interstitial':reg?'registration:'+reg.dataset.regScreen:login?'login':'blank';
    if(window.resumeFrames.at(-1)!==frame)window.resumeFrames.push(frame);
    requestAnimationFrame(scan);
   };requestAnimationFrame(scan);
  });
  const requestsBefore=calls.length;slowVerification=true;
  await click('Log in');await title('Your fees').waitFor();await page.waitForTimeout(350);
  assert.equal(await page.locator('.reg-fee-rate b').textContent(),ticketing?'9.5%':'28%');
  assert.equal(await page.locator('.reg-fee-example strong').textContent(),ticketing?'₦9,050':'₦3,600');
  slowVerification=false;
  assert.deepEqual(await page.evaluate(()=>{window.resumeRecording=false;return window.resumeFrames;}),['login','registration:fees']);
  assert.equal(await page.locator('.reg-journey').getAttribute('data-theme'),theme);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.equal(calls.slice(requestsBefore).filter(([,route])=>route==='/api/v1/business/onboarding/draft/current').length,1);
  await rejectDashboard('Resumed saved registration');await noSkeleton();
 }
 await page.setViewportSize({width:390,height:900});
 const overlapBefore=proofOverlap;slowVerification=true;await page.goto(origin+'/onboarding');await title('Your fees').waitFor();await page.waitForLoadState('networkidle');slowVerification=false;
 assert.ok(proofOverlap>overlapBefore,'Fresh identity and session authorization reads overlap on resume');
 // An enrolled Business account follows the same safe handoff after MFA.
 requireMfa=true;await page.context().clearCookies();
 await page.goto(origin+'/login');await title('Welcome back').waitFor();await page.waitForLoadState('networkidle');
 await fill('Email address','synthetic@example.test');await fill('Password','SyntheticPassword123!');await click('Log in');
 await title('Verify your second factor').waitFor();await fill('Verification code','123456');
 slowVerification=true;await click('Continue');await title('Your fees').waitFor();slowVerification=false;
 await noSkeleton();assert.equal(await page.locator('.merchant-shell').count(),0);
 await direct('Your fees');
 await page.goBack();await title('Your fees').waitFor();assert.equal(await page.locator('.merchant-shell').count(),0);
 await click('Back');await title('What do you want to do?').waitFor();await click('Continue');await title('Your fees').waitFor();await click('Continue');
 const place=async()=>{await fill('Business name','Synthetic Restaurant');await fill('Address','12 Synthetic Street');if(await page.getByLabel('City',{exact:true}).count()){await fill('City','Lagos');await fill('Area / LGA','Ikeja');}};
 if(ticketing){
  await title('Do you have your own place?').waitFor();await direct('Do you have your own place?');
  await page.getByRole('button',{name:mobileVenue?/No, it changes/:/Yes, I have a place/}).click();
  if(!mobileVenue){await title('Your place').waitFor();await direct('Your place');await fill('Business name','Synthetic Restaurant');assert.equal(await page.getByLabel('Address',{exact:true}).count(),0);await page.getByLabel('How many people fit').fill('0');assert.equal(await page.getByRole('button',{name:'Continue',exact:true}).isDisabled(),true);await page.getByLabel('How many people fit').fill('120');await click('Continue');await title('Where should we pay you?').waitFor();assert.equal(JSON.parse(JSON.parse(draft.data.fields).v2).venueCapacity,120);await page.reload();await title('Where should we pay you?').waitFor();await click('Back');await title('Your place').waitFor();assert.equal(await page.getByLabel('How many people fit').inputValue(),'120');await click('Continue');}else{await title('Your business').waitFor();await fill('Business name','Synthetic Restaurant');assert.equal(await page.getByLabel('Address',{exact:true}).count(),0);await click('Continue');}
 }else{
  await title('Your place').waitFor();await direct('Your place');await place();await click('Continue');await title('Opening hours').waitFor();
  for(const width of [320,390,768,1363]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}
  await direct('Opening hours');
  for(const width of [320,360,390,430,768,1024,1363])for(const theme of ['dark','light']){
   await page.setViewportSize({width,height:900});await page.locator('.reg-journey').evaluate((el,theme)=>{el.dataset.theme=theme;},theme);await page.evaluate(()=>document.fonts.ready);
   assert.equal(await page.locator('.reg-hours-connected select').count(),0);
   const result=await page.locator('.reg-clock-trigger').evaluateAll(els=>els.map(el=>{
    const rect=el.getBoundingClientRect(),row=el.closest('.reg-hour-row').getBoundingClientRect();return {width:rect.width,height:rect.height,contained:rect.left>=row.left&&rect.right<=row.right,textFits:el.scrollWidth<=el.clientWidth+1};
   }));
   assert.equal(result.length,12);assert.ok(result.every(x=>x.width>=96&&x.height>=44&&x.contained&&x.textFits),JSON.stringify({width,theme,result}));
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   if([320,768].includes(width)){
    await page.getByRole('button',{name:'Mon Opens time, 12:00 PM',exact:true}).click();
    const picker=page.getByRole('dialog',{name:'Set opening time'});await picker.waitFor();await page.waitForTimeout(300);
    const box=await picker.boundingBox();assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=width+1&&box.y+box.height<=901,JSON.stringify({width,theme,box}));
    assert.equal(await picker.getByRole('listbox').count(),3);
    assert.equal(await picker.getByRole('listbox',{name:'Hour',exact:true}).evaluate(el=>Math.round(el.scrollTop/44)),11);
    assert.equal(await picker.getByRole('listbox',{name:'AM or PM',exact:true}).evaluate(el=>Math.round(el.scrollTop/44)),1);
    if(process.env.REGISTRATION_CAPTURE_DIR)await page.screenshot({path:process.env.REGISTRATION_CAPTURE_DIR+'/hours-clock-'+width+'-'+theme+'.png'});
    await picker.getByRole('button',{name:'Cancel',exact:true}).click();await picker.waitFor({state:'detached'});
   }
  }
  await page.setViewportSize({width:390,height:900});
  const timeButton=page.getByRole('button',{name:'Mon Opens time, 12:00 PM',exact:true});
  await timeButton.click();let picker=page.getByRole('dialog',{name:'Set opening time'});await picker.waitFor();
  await picker.getByRole('listbox',{name:'Hour',exact:true}).press('Home');
  assert.equal(await picker.getByRole('option',{name:'01',exact:true}).getAttribute('aria-selected'),'true');
  await page.keyboard.press('Escape');await picker.waitFor({state:'detached'});assert.equal(await timeButton.count(),1);assert.equal(await timeButton.evaluate(el=>document.activeElement===el),true);
  await timeButton.click();picker=page.getByRole('dialog',{name:'Set opening time'});await picker.waitFor();
  await picker.getByRole('listbox',{name:'Hour',exact:true}).press('Home');
  await picker.getByRole('listbox',{name:'Minutes',exact:true}).evaluate(el=>{el.scrollTop=3*44;});
  await page.waitForFunction(()=>document.querySelector('[role=listbox][aria-label="Minutes"] [aria-selected=true]')?.textContent==='15');
  assert.equal(await picker.getByRole('option',{name:'PM',exact:true}).getAttribute('aria-selected'),'true');
  await picker.getByRole('button',{name:'Set time',exact:true}).click();await picker.waitFor({state:'detached'});
  await page.getByRole('button',{name:'Mon Opens time, 01:15 PM',exact:true}).waitFor();
  await page.getByRole('switch',{name:'Tue open',exact:true}).click();assert.equal(await page.getByRole('button',{name:/^Tue Opens time/}).count(),0);
  await page.getByRole('switch',{name:'Tue open',exact:true}).click();await page.getByRole('button',{name:/^Tue Opens time/}).waitFor();
  await capture('opening-hours');await click('Save and continue');await title('Tables and seats').waitFor();
  assert.deepEqual(JSON.parse(JSON.parse(draft.data.fields).v2).hours[0].from,['1','15','PM']);
  await click('Back');await title('Opening hours').waitFor();await page.getByRole('button',{name:'Mon Opens time, 01:15 PM',exact:true}).waitFor();
  await click('Save and continue');await title('Tables and seats').waitFor();await direct('Tables and seats');await capture('seating');await click('More tables');await click('More seats');await click('More seats');await page.getByText('30 people at once',{exact:true}).waitFor();await click('Continue');await title('Booking rules').waitFor();await direct('Booking rules');await capture('booking-rules');await click('1.5 hours');await click('30 days');await click('Continue');await title('Food add-ons').waitFor();await direct('Food add-ons');await capture('food-addons');
  await page.getByText('No food items yet',{exact:true}).waitFor();
  assert.equal(await page.getByText('Jollof rice and chicken',{exact:true}).count(),0);
  await click('Add food item');await fill('Food name','Rice');await fill('Price (₦)','6500');await click('Add food item');
  await page.getByRole('button',{name:'Edit Rice',exact:true}).waitFor();
  await click('Add food item');await fill('Food name','Chicken');await fill('Price (₦)','2000');await click('Add food item');
  await page.getByRole('switch',{name:'Offer Chicken',exact:true}).click();
  await page.getByRole('button',{name:'Edit Chicken',exact:true}).click();assert.equal(await page.getByLabel('Food name',{exact:true}).inputValue(),'Chicken');await click('Remove item');
  await page.getByRole('button',{name:'Edit Rice',exact:true}).click();await fill('Price (₦)','6500');await click('Save changes');
  assert.equal(await page.getByRole('switch',{name:'Offer Rice',exact:true}).getAttribute('aria-checked'),'true');
  for(const width of [320,390,768])for(const theme of ['dark','light']){
   await page.setViewportSize({width,height:900});await page.locator('.reg-journey').evaluate((el,theme)=>{el.dataset.theme=theme;},theme);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.equal(await page.getByRole('button',{name:'Continue',exact:true}).evaluate(el=>getComputedStyle(el).borderRadius),'14px');
   if(process.env.REGISTRATION_CAPTURE_DIR&&width===768)await page.screenshot({path:process.env.REGISTRATION_CAPTURE_DIR+'/food-'+theme+'.png',fullPage:true});
  }
  await page.setViewportSize({width:390,height:900});await click('Continue');
 }
 await title('Where should we pay you?').waitFor();await direct('Where should we pay you?');await checkLater();
 await page.waitForLoadState('networkidle');
 assert.ok(calls.some(([method,route])=>method==='GET'&&route.endsWith('/account/kyc/nin')),'Verify owner status when onboarding reaches payout');
 const payoutWrites=()=>calls.filter(([method,route])=>method==='PUT'&&route.endsWith('/payout-account')).length;
 const beforeSkip=payoutWrites();
 await click('Do it later');await title('Verify your business').waitFor();
 assert.equal(bankDetails,null);assert.equal(payoutWrites(),beforeSkip);assert.equal(applyCount,0);
 await direct('Verify your business');assert.equal(await page.getByRole('button',{name:'Submit for review',exact:true}).isDisabled(),true);
 if(!deferLocation){
 await page.getByRole('button',{name:/Bank account/}).click();await title('Where should we pay you?').waitFor();
 await page.getByLabel('Bank',{exact:true}).waitFor();
 if(ticketing){
  await page.getByLabel('Bank',{exact:true}).selectOption('code:058');
  await fill('Account number','0123456789');await page.getByText('Account name found',{exact:true}).waitFor();
  assert.equal(await page.getByLabel('Account name',{exact:true}).inputValue(),'Synthetic bank name');
  await fill('Account number','0123456788');await page.getByText('Enter or confirm the account name manually.',{exact:true}).waitFor();
  assert.equal(await page.getByLabel('Account name',{exact:true}).inputValue(),'');
 }else{
  await page.getByLabel('Bank',{exact:true}).selectOption('other');
  await fill('Bank name','Synthetic manual bank');await fill('Account number','0123456788');
 }
 await fill('Account name','Manually confirmed name');await click('Continue');await title('Verify your business').waitFor();
 assert.equal(bankDetails.accountName,'Manually confirmed name');assert.equal(bankDetails.accountNumber,'0123456788');
 assert.ok(!draft.data.fields.includes('0123456788'));assert.ok(!draft.data.fields.includes('Manually confirmed name'));
 const bankRow=page.getByRole('button',{name:/Bank account/});
 assert.equal(await bankRow.isEnabled(),true);assert.match(await bankRow.textContent(),/Details saved · verification pending/);
 assert.ok(!(await page.locator('.reg-journey').innerText()).includes('0123456788'));
 await bankRow.click();await title('Where should we pay you?').waitFor();
 await page.getByLabel('Account name',{exact:true}).waitFor();
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('.reg-field input')).some(input=>input.value==='Manually confirmed name'&&!input.disabled));
 assert.equal(await page.getByLabel('Account name',{exact:true}).inputValue(),'Manually confirmed name');
 const savedBeforeSkip=payoutWrites();await fill('Account name','Unsaved edit');await click('Do it later');await title('Verify your business').waitFor();
 assert.equal(payoutWrites(),savedBeforeSkip);assert.equal(bankDetails.accountName,'Manually confirmed name');
 await page.getByRole('button',{name:/Bank account/}).click();await title('Where should we pay you?').waitFor();
 await page.getByLabel('Account name',{exact:true}).waitFor();
 await page.context().clearCookies();await page.goto(origin+'/login');await title('Welcome back').waitFor();await page.waitForLoadState('networkidle');
 await fill('Email address','synthetic@example.test');await fill('Password','SyntheticPassword123!');await click('Log in');
 await title('Where should we pay you?').waitFor();
 assert.equal(await page.getByLabel('Account number',{exact:true}).inputValue(),'0123456788');
 assert.equal(await page.getByLabel('Account name',{exact:true}).inputValue(),'Manually confirmed name');
 await click('Continue');await title('Verify your business').waitFor();await direct('Verify your business');
 assert.match(await page.getByRole('button',{name:/Bank account/}).textContent(),/Details saved · verification pending/);
 }
 await page.getByRole('button',{name:/Owner ID/}).click();await title('Owner ID').waitFor();await direct('Owner ID');await capture('owner-nin');
 assert.equal(await page.getByText('Pick one',{exact:true}).count(),0);assert.equal(await page.getByText('BVN',{exact:true}).count(),0);
 await fill('National Identification Number (NIN)','0123456789');await fill('Date of birth','1990-01-15');
 const slipStart=Buffer.from('%PDF-1.4\nSynthetic identity slip\n%'),slipEnd=Buffer.from('\n%%EOF');
 await page.getByLabel('NIN slip file',{exact:true}).setInputFiles({name:'synthetic-nin.pdf',mimeType:'application/pdf',buffer:Buffer.concat([slipStart,Buffer.alloc(5*1024*1024-slipStart.length-slipEnd.length,32),slipEnd])});
 // A genuine JPEG with a trailing Android-style motion-photo payload previously
 // appeared selected but was rejected by the live secure API's end-marker check.
 const jpeg=Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=32;c.height=32;const ctx=c.getContext('2d');ctx.fillStyle='#a84a30';ctx.fillRect(0,0,32,32);return c.toDataURL('image/jpeg').split(',')[1];}),'base64');
 const appSegments=[];for(let i=0;i<70;i++){const marker=Buffer.alloc(65535);marker[0]=255;marker[1]=239;marker.writeUInt16BE(65533,2);appSegments.push(marker);}
 const withTrailer=Buffer.concat([jpeg.subarray(0,2),...appSegments,jpeg.subarray(2),Buffer.from('synthetic-motion-photo-trailer')]);
 await page.getByLabel('Selfie file',{exact:true}).setInputFiles({name:'synthetic-motion-selfie.jpg',mimeType:'image/jpeg',buffer:withTrailer});
 await page.getByRole('button',{name:/Selfie added/}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Continue',exact:true}).isDisabled(),true);
 await fill('National Identification Number (NIN)','01234567890');await click('Continue');await title('Business registration').waitFor();assert.ok(ninEvidence);
 await direct('Business registration');assert.ok(!(await page.locator('.reg-journey').innerText()).includes('01234567890'));
 await page.getByRole('button',{name:'Not yet',exact:true}).click();
 assert.equal(await page.getByLabel('Business name on certificate',{exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:/Upload NIN slip/}).count(),1);
 await page.getByRole('button',{name:"Yes, it's registered",exact:true}).click();
 await fill('RC or BN number','RC123456');await fill('Business name on certificate','Synthetic Legal Name Ltd');
 await page.getByRole('button',{name:/Upload CAC certificate/}).click({noWaitAfter:true});await file('cac.pdf','application/pdf',Buffer.from('%PDF-1.4\nSynthetic certificate\n%%EOF'));
 await page.getByRole('button',{name:/CAC certificate added/}).waitFor();await capture('cac');assert.equal(await page.getByText('Tap to change',{exact:true}).count(),1);
 await click('Continue');
 if(ticketing){
  await title('Verify your business').waitFor();
  assert.equal(await page.getByRole('button',{name:/^Location /}).count(),0);
  assert.equal(await page.getByRole('button',{name:'Submit for review',exact:true}).isEnabled(),true);
  await rejectDashboard('Ticketing verification');
 }else{
await title('Confirm your location').waitFor();await rejectDashboard('Confirm your location');await checkLater();
 if(ticketing&&mobileVenue&&!deferLocation)await place();
 if(deferLocation){
  await page.getByRole('button',{name:'Open interactive map',exact:true}).click();
  await page.getByText('The interactive map is unavailable, Try again or set it up later in your business settings',{exact:true}).waitFor();
  await page.context().grantPermissions(['geolocation'],{origin});await page.context().setGeolocation({latitude:6.6,longitude:3.35,accuracy:25});
  await page.getByRole('button',{name:"I'm at my business, use my location",exact:true}).click();
  await page.getByText('Address lookup is unavailable. Try again or set it up later in your business settings',{exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Do it later',exact:true}).isEnabled(),true);
  assert.equal(await page.locator('.reg-location-notice').count(),2);
  for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}
  await page.getByRole('button',{name:/Take a photo of your storefront/}).click({noWaitAfter:true});await file('front.png','image/png',png);
  await capture('location-errors');
 }
 await click('Do it later');await title('Verify your business').waitFor();
 assert.equal(applyCount,0);assert.equal(JSON.parse(JSON.parse(draft.data.fields).v2).stage,'verify');
 assert.equal(await page.getByRole('button',{name:'Submit for review',exact:true}).isDisabled(),false);
 assert.doesNotMatch(await page.getByRole('button',{name:/^Location /}).textContent(),/Added/);
 await rejectDashboard('Deferred location');
 }
 if(ticketing||deferLocation){
  await click('Submit for review');await title("We're checking your details").waitFor();
  assert.equal(documents.length,1);assert.equal(applyCount,1);assert.equal(draft.data.step,1);
  await click('Go to my dashboard');await page.locator('.merchant-shell').waitFor();await checkNewWorkspace();
  await page.context().clearCookies();await page.goto(origin+'/login');await title('Welcome back').waitFor();await page.waitForLoadState('networkidle');
  await fill('Email address','synthetic@example.test');await fill('Password','SyntheticPassword123!');await click('Log in');await page.waitForURL('**/dashboard');await page.locator('.merchant-shell').waitFor();
  if(deferLocation){await page.goto(origin+'/dashboard?tab=Payout%20account');await page.getByRole('heading',{name:'Bank account',exact:true}).waitFor();
  await fill('Bank name','Synthetic deferred bank');await fill('Account number','0123456788');await fill('Account name','Synthetic deferred owner');await click('Save bank account');await page.getByText('Details submitted for verification.',{exact:true}).waitFor();
  assert.equal(applicationBank.accountName,'Synthetic deferred owner');}
  assert.deepEqual(errors,[]);console.log('PASS '+(ticketing?(mobileVenue?'mobile tickets':'fixed tickets'):'restaurant')+' deferred location and bank: errors, skip, CAC, pending workspace, relogin and late payout settings.');
 }else{
 await page.getByRole('button',{name:/^Location /}).click();await title('Confirm your location').waitFor();
 if(ticketing&&mobileVenue&&await page.getByLabel('City',{exact:true}).count())await place();
 else if(ticketing){assert.equal(await page.getByLabel('City',{exact:true}).count(),0);assert.equal(await page.getByLabel('Area / LGA',{exact:true}).count(),0);}
 assert.equal(await page.getByRole('button',{name:'Open interactive map',exact:true}).count(),1);await capture('location');
 await page.getByRole('button',{name:'Open interactive map',exact:true}).click();
 await page.getByRole('status').filter({hasText:/interactive map is unavailable/i}).waitFor();assert.equal(await page.getByText('The interactive map is unavailable, Try again or set it up later in your business settings',{exact:true}).count(),1);
 if(ticketing){
  await page.context().grantPermissions(['geolocation'],{origin});await page.context().setGeolocation({latitude:6.6,longitude:3.35,accuracy:25});
  await page.getByRole('button',{name:"I'm at my business, use my location",exact:true}).click();
 }else{
  await fill('Address','12 Confirmed Street');await page.getByRole('button',{name:'Search address',exact:true}).click();
  await page.getByRole('button',{name:'12 Confirmed Street, Ikeja, Lagos',exact:true}).click();
 }
 await page.getByRole('button',{name:'Confirm business location',exact:true}).click();
 assert.equal(await page.getByLabel('Address',{exact:true}).inputValue(),'12 Confirmed Street, Ikeja, Lagos');
 assert.equal(await page.getByLabel('City',{exact:true}).count(),0);
 assert.equal(await page.getByLabel('Area / LGA',{exact:true}).count(),0);
 await page.getByRole('button',{name:/Take a photo of your storefront/}).click({noWaitAfter:true});await file('front.png','image/png',png);await click('Submit for review');await page.locator('.reg-connection-error').waitFor();
 assert.equal(applyCount,1,await page.getByRole('alert').allTextContents());assert.equal(documents.length,1);
 // Reload after a partial submission; the owned pending application is resumed.
 await page.goto(origin+'/dashboard?tab=My%20account');await title('Verify your business').waitFor();await rejectDashboard('Incomplete evidence');await noSkeleton();
 await page.getByRole('button',{name:/Business registration/}).click();await title('Business registration').waitFor();
 await page.getByRole('button',{name:/Upload CAC certificate/}).click({noWaitAfter:true});await file('cac.pdf','application/pdf',Buffer.from('%PDF-1.4\nSynthetic certificate\n%%EOF'));await click('Continue');await title('Confirm your location').waitFor();
 await page.getByRole('button',{name:/Take a photo of your storefront/}).click({noWaitAfter:true});await file('front.png','image/png',png);await click('Submit for review');await title("We're checking your details").waitFor();
 assert.equal(documents.length,2);assert.equal(applyCount,1);assert.equal(emailSends,2);assert.ok(!calls.some(([,route])=>route==='/api/auth/faji/step-up'));assert.ok(!calls.some(([,route])=>route.includes('phone-number/')));assert.equal(draft.data.step,1);await noSkeleton();await click('Go to my dashboard');await page.locator('.merchant-shell').waitFor();await checkNewWorkspace();assert.equal(new URL(page.url()).pathname,'/dashboard');assert.deepEqual(errors,[]);
 // A completed account still lands in its workspace rather than restarting registration.
 await page.context().clearCookies();await page.goto(origin+'/login');await title('Welcome back').waitFor();await page.waitForLoadState('networkidle');
 await fill('Email address','synthetic@example.test');await fill('Password','SyntheticPassword123!');
 const completedRoutes=[],loginCallsBefore=calls.length;
 const recordCompletedRoute=req=>{if(req.method()==='GET'&&['/onboarding','/dashboard'].includes(new URL(req.url()).pathname))completedRoutes.push(new URL(req.url()).pathname)};
 page.on('request',recordCompletedRoute);await click('Log in');
 await page.waitForURL('**/dashboard');await page.locator('.merchant-shell').waitFor();assert.equal(await page.locator('.reg-journey').count(),0);
 await page.waitForLoadState('networkidle');page.off('request',recordCompletedRoute);
 assert.ok(completedRoutes.includes('/onboarding'),'Completed login still uses protected server landing');
 assert.ok(!completedRoutes.includes('/dashboard'),'Completed login avoids a redundant dashboard server navigation after permission checks');
 assert.equal(calls.slice(loginCallsBefore).filter(([method,route])=>method==='GET'&&route==='/api/v1/business/onboarding/account/kyc').length,0,'Completed dashboard does not fetch unused KYC evidence');
 if(ticketing&&mobileVenue&&deferLocation){
  // Rejected mobile-ticket organizer: use canonical server correction data, no
  // legacy edits to expression or location; a safe conflict is visible in both themes.
  workspaceMemberships=[membership(id,'owner','rejected')];kyc='verified';
  correctionFixture={revision:20,data:{step:8,businessName:'Synthetic Restaurant',fields:JSON.stringify(submittedFields)}};
  await page.goto(origin+'/dashboard#onboarding/'+id);
  await page.getByRole('heading',{name:/Review your application/}).waitFor();
  assert.equal(await page.getByText('Ticketing',{exact:true}).count(),1);
  assert.equal(await page.getByText('Location changes are managed in business settings.',{exact:true}).count(),0);
  assert.equal(await page.getByRole('button',{name:'Edit',exact:true}).count(),3,'Only Contact, Business and Verification are editable for V2 corrections');
  await page.getByRole('button',{name:'Submit Application',exact:true}).click();
  const errorBox=page.locator('.onboarding-error[role=alert]');
  await errorBox.waitFor();assert.equal((await errorBox.textContent())?.trim(),'Your application changed. Reopen it before submitting again.');
  for(const theme of ['dark','light']){
   await page.locator('.onboarding-shell').evaluate((el,value)=>el.dataset.theme=value,theme);
   const ratio=await errorBox.evaluate(el=>{
    const color=v=>v.match(/\\d+(?:\\.\\d+)?/g).slice(0,3).map(Number).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
    const s=getComputedStyle(el),a=color(s.color),b=color(s.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
   });
   assert.ok(ratio>=4.5,'Correction error visible in '+theme+' theme; contrast '+ratio);
  }
  await page.getByRole('button',{name:'Submit Application',exact:true}).click();
  await page.locator('.merchant-shell').waitFor();assert.equal(resubmitAttempts,2);
  console.log('PASS V2 ticket correction: immutable setup, readable error, retry into pending review with no publication.');
 }
 assert.deepEqual(errors,[]);
 console.log('PASS V2 '+(ticketing?(mobileVenue?'ticketing changing venue':'ticketing fixed venue'):'restaurant')+': signup, OTP, every-stage access gate, back and resume, document retry, one application, dashboard only after completion.');
 if(!ticketing){
  // A second expression becomes available; the former automatic single-business
  // entry must not silently choose a dashboard. The pending staff record is denied.
  workspaceMemberships=[membership(id,'owner','pending'),membership(ticketId,'owner'),membership(otherId,'owner'),membership(hiddenId,'staff','pending')];
  await page.reload();
  await title('Which business?').waitFor();
  assert.equal(await page.locator('.merchant-shell').count(),0);
  await page.getByText('Synthetic Ticketing',{exact:true}).waitFor();
  assert.equal(await page.locator('.v2-business-choice-row').count(),3);
  await page.getByText("You only see this if your email has more than one business. Staff only sees the business they're invited to.",{exact:true}).waitFor();
  assert.equal(await page.getByText('Synthetic Other',{exact:true}).count(),1);
  for(const width of [320,390,768,1280]){
   await page.setViewportSize({width,height:900});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  slowSelection=true;
  await page.getByRole('button',{name:/Synthetic Ticketing/}).click();
  await page.locator('.v2-business-choice-row[aria-busy="true"]').waitFor();
  assert.equal(await page.locator('.merchant-shell').count(),0,'Never show a loading or wrong dashboard before the selected workspace resolves');
  assert.equal(await page.getByRole('button',{name:/Synthetic Ticketing/}).isDisabled(),true);
  await page.locator('.v2-event-home').waitFor();slowSelection=false;
  assert.equal(await page.locator('.merchant-shell').getAttribute('data-event-workspace'),'true');
  await page.reload();await page.locator('.v2-event-home').waitFor();
  assert.equal(await title('Which business?').count(),0);
  // Existing correction resubmission returns through this authorized notifications hash.
  await page.goto(origin+'/dashboard#notifications/'+ticketId);
  await page.locator('.merchant-shell[data-business-tab="Notifications"]').waitFor();
  await page.getByRole('button',{name:'Switch business',exact:true}).filter({hasText:'Synthetic Ticketing'}).waitFor();
  assert.equal(await title('Which business?').count(),0);
  await page.getByRole('navigation',{name:'Merchant navigation'}).getByRole('button',{name:'Home',exact:true}).click();
  await page.locator('.v2-event-home').waitFor();
  await page.getByRole('button',{name:'Switch business',exact:true}).click();
  await title('Which business?').waitFor();await page.getByRole('button',{name:/Synthetic Restaurant/}).click();
  await page.locator('.merchant-overview').waitFor();
  assert.equal(await page.locator('.merchant-shell').getAttribute('data-event-workspace'),'false');
  // Fresh login must ask even though a valid business is remembered.
  await page.context().clearCookies();await page.goto(origin+'/login');await title('Welcome back').waitFor();await page.waitForLoadState('networkidle');
  await fill('Email address','synthetic@example.test');await fill('Password','SyntheticPassword123!');await click('Log in');
  await title('Which business?').waitFor();await page.getByRole('button',{name:/Synthetic Other/}).click();await page.locator('.merchant-overview').waitFor();
  // An account with one approved invitation goes straight to that workspace.
  // End the previous document before changing the synthetic account's permissions;
  // late requests from the formerly authorized dashboard are not requests by staff.
  await page.waitForLoadState('networkidle');await page.goto('about:blank');
  workspaceMemberships=[membership(ticketId,'staff'),membership(hiddenId,'staff','pending')];
  const offset=calls.length;
  await page.goto(origin+'/dashboard');await page.locator('.v2-event-home').waitFor();
  await page.waitForLoadState('networkidle');
  assert.equal(await title('Which business?').count(),0);
  assert.equal(await page.getByRole('button',{name:'Switch business',exact:true}).count(),0);
  assert.deepEqual(calls.slice(offset).filter(([,route])=>route.includes(id)||route.includes(otherId)||route.includes(hiddenId)),[]);
  // Staff with two actual invitations see only those two choices.
  await page.goto('about:blank');
  workspaceMemberships=[membership(ticketId,'staff'),membership(otherId,'staff'),membership(hiddenId,'staff','pending')];
  const staffOffset=calls.length;
  await page.goto(origin+'/dashboard');await title('Which business?').waitFor();
  await page.getByText('Synthetic Other',{exact:true}).waitFor();
  assert.equal(await page.locator('.v2-business-choice-row').count(),2);
  await page.getByRole('button',{name:/Synthetic Ticketing/}).click();await page.locator('.v2-event-home').waitFor();
  await page.waitForLoadState('networkidle');
  assert.deepEqual(calls.slice(staffOffset).filter(([,route])=>route.includes(id)||route.includes(hiddenId)),[]);
  assert.deepEqual(errors,[]);
  console.log('PASS multiple authorized expressions show chooser, correct ticketing/reservation/other dashboard, remembered choice, fresh login, staff invitation isolation.');
 }
 }
}finally{await browser.close();await new Promise(resolve=>api.close(resolve));}
