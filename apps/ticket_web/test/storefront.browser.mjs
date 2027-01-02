import assert from 'node:assert/strict';
import http from 'node:http';
import {randomUUID} from 'node:crypto';
import {mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
const port=Number(process.env.FAJI_TICKET_FIXTURE_API_PORT??4191),origin=process.env.FAJI_TICKET_TEST_ORIGIN??'https://127.0.0.1:3220';
if(!/^https?:\/\/(?:127\.0\.0\.1|localhost):\d+$/.test(origin))throw Error('Must use disposable local frontend.');
const ev='11111111-1111-4111-8111-111111111111',second='22222222-2222-4222-8222-222222222222',branch='33333333-3333-4333-8333-333333333333',biz='44444444-4444-4444-8444-444444444444',regular='55555555-5555-4555-8555-555555555555',vip='66666666-6666-4666-8666-666666666666',holdIds=['77777777-7777-4777-8777-777777777777','88888888-8888-4888-8888-888888888888'],paymentIds=['99999999-9999-4999-8999-999999999999','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'];
const started=new Date(Date.now()+86400000).toISOString(),ended=new Date(Date.now()+172800000).toISOString(),holds=[],paid=new Set(),calls=[];
let redeemedTicketId='';
let blockOptional=false,releaseOptional=()=>{},optionalStarted=()=>{};
let optionalGate=Promise.resolve();
const discoveryCookies=[];
let priceChanged=false,regularMinor=1000000,deniedKey='',ambiguousKey='',retryKey='',delayPending=false,releasePending=()=>{},pendingStarted=()=>{};
let displayArtwork=Buffer.alloc(0);
const artworkPath='/api/platform/discovery/events/'+ev+'/artwork';
const uploadedImage='data:image/jpeg;base64,'+(await readFile(new URL('./fixtures/uploaded-event-jpeg.b64',import.meta.url),'utf8')).trim();
const event=id=>({id,category:'event',name:id===ev?'Lagos Pool Party':'Afrobeats Friday',branchName:'Island Vibes Rooftop',businessName:'Island Vibes',branchId:branch,businessId:biz,address:'Victoria Island',priceMinor:'1000000',currency:'NGN',menuPhoto:id===ev?uploadedImage:undefined,media:id===ev?[{id:ev,url:uploadedImage,alt:'Uploaded event artwork',position:0},...visualMedia]:visualMedia,event:{startsAt:started,endsAt:ended,maxGuests:20},customerReservationEnabled:false});
const classes={legacy:false,items:[{id:regular,name:'Regular',priceMinor:'1000000',capacity:10,issued:0,held:0,remaining:10,active:true},{id:vip,name:'VIP',priceMinor:'2500000',capacity:10,issued:0,held:0,remaining:10,active:true}]};
const visual=process.env.FAJI_TICKET_VISUAL_FIXTURES;const screenshotDir=process.env.FAJI_TICKET_TEST_OUTPUT??'test-output';
const visualMedia=visual?[{id:'test-pod',url:'https://ticket-fixture.invalid/pod.jpg',alt:'Synthetic event visual QA',position:0},{id:'test-dance',url:'https://ticket-fixture.invalid/dance.jpg',alt:'Synthetic event visual QA',position:1}]:[];
const api=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost'),path=url.pathname.replace(/^\/api\/v1\//,''),body=JSON.parse((await new Promise(resolve=>{let b='';req.on('data',c=>b+=c);req.on('end',()=>resolve(b))}))||'{}');
 const auth=(req.headers.cookie??'').includes('better-auth.session_token=fixture');calls.push([path,req.method]);
 if(path.startsWith('discovery/'))discoveryCookies.push({path,cookie:req.headers.cookie??''});
 if(blockOptional&&(path==='discovery/venues/'+branch||path==='discovery/offerings/'+second)){
  optionalStarted();await optionalGate;
 }
 const send=(data,status=200,extra={})=>{res.writeHead(status,{'content-type':'application/json',...extra});res.end(JSON.stringify(data))};
 if(path==='/api/auth/sign-in/email'){assert.equal(req.headers['x-faji-auth-audience'],'customer');return send({user:{id:'fixture'}},200,{'set-cookie':'__Secure-better-auth.session_token=fixture; Path=/; HttpOnly; SameSite=Lax; Secure'})}
 if(path==='discovery/events/by-slug/lagospoolparty')return send({eventId:ev,slug:'lagospoolparty',relatedEvents:[{eventId:second,slug:'afrobeats-friday'}]});
 if(path==='discovery/events/by-slug/afrobeats-friday')return send({eventId:second,slug:'afrobeats-friday',relatedEvents:[{eventId:ev,slug:'lagospoolparty'}]});
 if(path==='discovery/events/'+ev+'/artwork'){assert.ok(displayArtwork.length>0);assert.equal(req.headers.cookie,undefined);res.writeHead(200,{'content-type':'image/jpeg','content-length':displayArtwork.length,'cache-control':'no-store'});return res.end(displayArtwork);}
 if(path==='discovery/offerings/'+ev)return send(event(ev));if(path==='discovery/offerings/'+second)return send(event(second));
 if(path==='discovery/venues/'+branch)return send({id:branch,businessId:biz,summary:'Parties and nightlife',rating:'4.8',reviewCount:12,media:visualMedia});
 if(path.endsWith('/availability'))return send({data:{capacity:20,remaining:20,issued:0,held:0,startsAt:started,endsAt:ended}});
 if(path.endsWith('/ticket-classes'))return send(classes);
 if(!auth)return send({message:'Sign in'},401);
 if(path==='auth/me')return send({subject:'fixture',accountType:'customer'});
 if(path==='customer/profile')return send({displayName:'QA Guest'});
 if(path==='customer/paid-holds/ticket-quote'){assert.equal(body.sourceId,ev);const base=(body.ticketClassId===vip?2500000:regularMinor)*body.quantity,discount=body.promoCode==='PARTY10'?base/10:0;return send({amountMinor:String(base-discount),subtotalMinor:String(base),discountMinor:String(discount),currency:'NGN'});}
 if(path==='customer/paid-holds'&&req.method==='POST'){
  assert.equal(body.kind,'ticket');assert.equal(body.sourceId,ev);
  const existing=holds.find(h=>h.requestKey===body.requestKey);if(existing){if(body.requestKey===ambiguousKey)retryKey=body.requestKey;return send(existing)}
  if(!priceChanged){priceChanged=true;deniedKey=body.requestKey;regularMinor=1100000;return send({error:{message:'Price changed. Refresh availability before booking.'}},409)}
  const i=holds.length,hold={id:holdIds[i]??randomUUID(),paymentIntentId:paymentIds[i]??randomUUID(),kind:'ticket',status:'held',catalogueId:ev,quantity:body.quantity,amountMinor:body.expectedAmountMinor,currency:'NGN',ticketClassId:body.ticketClassId,requestKey:body.requestKey,expiresAt:new Date(Date.now()+300000).toISOString()};holds.push(hold);
  if(i===0){ambiguousKey=body.requestKey;return send({message:'Temporary connection issue'},503)}return send(hold,201)
 }
 if(path==='customer/paid-holds')throw Error('Ticket BFF must not paginate full hold history');
 if(path==='customer/tickets')return send({items:holds.filter(h=>paid.has(h.paymentIntentId)&&h.status!=='expired').flatMap(h=>Array.from({length:h.quantity},(_,n)=>({id:h.id.slice(0,-2)+String(n+1).padStart(2,'0'),holdId:h.id,eventId:ev,status:(h.id.slice(0,-2)+String(n+1).padStart(2,'0'))===redeemedTicketId?'redeemed':'issued',ticketClassName:h.ticketClassId===vip?'VIP':'Regular',startsAt:started,endsAt:ended,qrToken:'synthetic-admission-token-'+h.id+'-'+n}))),nextOffset:null});
 for(const h of holds){const pay='customer/payments/'+h.paymentIntentId;if(path===pay+'/ticket-scope')return send({ticket:true});if(path===pay+'/checkout'){paid.add(h.paymentIntentId);return send({paymentIntentId:h.paymentIntentId,status:'succeeded',state:'succeeded',mode:'simulated'})}
 if(path===pay){const response={paymentIntentId:h.paymentIntentId,status:paid.has(h.paymentIntentId)?'succeeded':'pending',amountMinor:h.amountMinor,currency:'NGN'};if(delayPending){delayPending=false;pendingStarted();await new Promise(resolve=>{releasePending=resolve});}return send(response);}
 if(path===pay+'/receipt')return send({data:{id:h.paymentIntentId,amount_minor:h.amountMinor,verified_at:new Date().toISOString(),currency:'NGN',payment_mode:'simulated',content:'SYNTHETIC RECEIPT'}})}
 return send({message:'Not found'},404);
});
await new Promise(resolve=>api.listen(port,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
try{
 const page=await browser.newPage({ignoreHTTPSErrors:true,viewport:{width:390,height:844},colorScheme:'dark'});
 // Public browser must decode the large separate image, not the tiny JSON thumbnail.
 displayArtwork=Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=1600;c.height=900;const ctx=c.getContext('2d');const gradient=ctx.createLinearGradient(0,0,1600,900);gradient.addColorStop(0,'#FA3F38');gradient.addColorStop(1,'#123456');ctx.fillStyle=gradient;ctx.fillRect(0,0,1600,900);return c.toDataURL('image/jpeg',.92).split(',')[1]}),'base64');

 if(visual)await page.route('https://ticket-fixture.invalid/**',route=>{const file=new URL(route.request().url()).pathname.split('/').at(-1);return ['pod.jpg','dance.jpg'].includes(file)?route.fulfill({path:join(visual,file),contentType:'image/jpeg'}):route.abort()});
 await mkdir(screenshotDir,{recursive:true});
 // Request the document without executing browser JS, carrying a fixture
 // cookie to also prove the server's anonymous discovery reads omit it.
 const beforeHtml=calls.length,beforeCookies=discoveryCookies.length;
 const document=await page.request.get(origin+'/lagospoolparty',{headers:{cookie:'__Secure-better-auth.session_token=fixture'}});
 assert.equal(document.status(),200);
 const html=await document.text();
 assert.match(html,/<h1>Island Vibes<\/h1>/,'store is present in first HTML, without hydration');
 assert.match(html,/<b>Regular<\/b>/,'ticket class is present in first HTML');
 assert.ok(html.includes(artworkPath)&&!html.includes(uploadedImage),'SSR uses a separate image URL, not inline JPEG bytes');
 assert.equal(calls.slice(beforeHtml).filter(([path])=>path.startsWith('discovery/')).length,4);
 assert.ok(discoveryCookies.slice(beforeCookies).every(row=>!row.cookie),'server discovery forwarded a session');
 blockOptional=true;
 optionalGate=new Promise(resolve=>releaseOptional=resolve);
 const optionalPending=new Promise(resolve=>optionalStarted=resolve);
 const beforePage=calls.length;
 await page.goto(origin+'/lagospoolparty');await page.getByRole('heading',{name:'Island Vibes'}).waitFor();
 await Promise.race([optionalPending,new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('Optional enrichment did not start')),5000);timer.unref()})]);
 // Deliberately stalled venue/other listing must not block paint or choosing a ticket.
 assert.equal(await page.getByRole('button',{name:'Afrobeats Friday'}).count(),0);
 await page.getByRole('button',{name:'More Regular tickets'}).click();
 await page.getByText('1 ticket · ₦10,000',{exact:true}).waitFor({timeout:5000});
 assert.equal(calls.slice(beforePage).filter(([path])=>path==='discovery/events/by-slug/lagospoolparty').length,1,'critical data refetched after hydration');
 assert.equal(calls.slice(beforePage).filter(([path])=>path==='discovery/offerings/'+ev).length,1,'primary event refetched after hydration');
 blockOptional=false;releaseOptional();
 await page.getByRole('button',{name:'Afrobeats Friday'}).waitFor();
 await page.getByText('(12 reviews)',{exact:true}).waitFor();
 await page.getByText('1 ticket · ₦10,000',{exact:true}).waitFor({timeout:5000});
 await page.getByRole('button',{name:'Fewer Regular tickets'}).click();
 console.log('PASS public ticket storefront rendered in initial HTML with no forwarded cookies; primary purchase controls work during stalled optional reads without repeat primary fetches.');
 await page.waitForFunction(src=>['.tstore-hero-media','.tstore-clip'].every(selector=>{const image=document.querySelector(selector);return image instanceof HTMLImageElement&&image.getAttribute('src')===src&&image.complete&&image.naturalWidth===1600&&image.naturalHeight===900}),artworkPath);
 await page.getByRole('button',{name:'Afrobeats Friday'}).click();assert.ok(page.url().endsWith('/afrobeats-friday'));
 await page.waitForFunction(src=>!Array.from(document.querySelectorAll('.tstore-hero-media,.tstore-clip')).some(img=>img.getAttribute('src')===src),artworkPath);
 await page.getByRole('button',{name:'Lagos Pool Party'}).click();
 await page.waitForFunction(src=>['.tstore-hero-media','.tstore-clip'].every(selector=>{const image=document.querySelector(selector);return image instanceof HTMLImageElement&&image.getAttribute('src')===src&&image.complete&&image.naturalWidth===1600&&image.naturalHeight===900}),artworkPath);
 for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:844});for(const theme of ['light','dark']){await page.emulateMedia({colorScheme:theme});await page.locator('.tstore[data-theme='+theme+']').waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:join(screenshotDir,'storefront-'+width+'-'+theme+'.png'),fullPage:false,animations:'disabled'});}}
 await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'More Regular tickets'}).click();await page.getByRole('button',{name:'More Regular tickets'}).click();await page.getByRole('button',{name:'More VIP tickets'}).click();await page.locator('.tstore-list').scrollIntoViewIfNeeded();await page.screenshot({path:join(screenshotDir,'storefront-selected-390-dark.png'),animations:'disabled'});await page.locator('.tstore-sticky button').click();
 await page.getByRole('heading',{name:'Sign in to get tickets'}).waitFor();await page.getByLabel('Email').fill('qa@example.invalid');await page.getByLabel('Password').fill('synthetic-password');await page.getByRole('button',{name:'Continue',exact:true}).click();
 await page.getByLabel('Promo code (optional)').fill('PARTY10');await page.getByRole('button',{name:'Apply',exact:true}).click();
 await page.getByText('Discount',{exact:true}).waitFor();await page.getByRole('button',{name:'Hold tickets'}).click();
 await page.getByText('Price changed. Refresh availability before booking.',{exact:true}).waitFor();assert.equal(holds.length,0);
 await page.getByRole('button',{name:'Refresh price and try again'}).click();await page.getByRole('button',{name:'Hold tickets'}).click();
 await page.getByRole('button',{name:'Retry the same hold'}).waitFor();assert.equal(holds.length,1);assert.notEqual(deniedKey,ambiguousKey);assert.equal(holds[0].amountMinor,'1980000');assert.equal(await page.getByRole('button',{name:'Refresh price and try again'}).count(),0);
 await page.getByRole('button',{name:'Retry the same hold'}).click();await page.getByRole('button',{name:/^Pay /}).waitFor();assert.equal(retryKey,ambiguousKey);
 await page.getByText('Payment status: pending',{exact:true}).waitFor();const startedPending=new Promise(resolve=>{pendingStarted=resolve});delayPending=true;await page.getByRole('button',{name:'Refresh payment status'}).click();await startedPending;
 await page.getByRole('button',{name:/^Pay /}).click();await page.getByText('Payment confirmed.',{exact:false}).waitFor();await page.getByRole('button',{name:'Next category'}).click();releasePending();

 await page.getByRole('button',{name:'Hold tickets'}).click();await page.getByRole('button',{name:/^Pay /}).click();await page.getByText('Payment confirmed.',{exact:false}).waitFor();await page.getByRole('button',{name:'Finish'}).click();
 assert.equal(holds.length,2);assert.equal(paid.size,2);await page.getByRole('link',{name:'View payment receipt'}).first().click();await page.getByRole('heading',{name:'Payment receipt'}).waitFor();await page.getByText('Simulated payment · No real charge',{exact:true}).waitFor();if(!process.env.FAJI_VISUAL_ONLY_OLD_IMAGE){const download=page.waitForEvent('download');await page.getByRole('button',{name:'Download receipt (PDF)'}).click();assert.match((await download).suggestedFilename(),/^fajify-receipt-.*\.pdf$/);}
 await page.getByRole('link',{name:'View tickets'}).click();await page.getByRole('img',{name:'Ticket admission code'}).first().waitFor();assert.equal(await page.getByRole('img',{name:'Ticket admission code'}).count(),3);const codes=await page.getByRole('img',{name:'Ticket admission code'}).evaluateAll(nodes=>nodes.map(n=>n.innerHTML));assert.equal(new Set(codes).size,3);
 await page.goto(origin+'/lagospoolparty');await page.getByRole('heading',{name:'Island Vibes'}).waitFor();
 await page.clock.install({time:new Date()});await page.getByRole('button',{name:'More Regular tickets'}).click();await page.locator('.tstore-sticky button').click();
 await page.getByRole('button',{name:'Hold tickets'}).click();await page.getByText('Payment status: pending',{exact:true}).waitFor();
 const expiredHold=holds.at(-1);await page.clock.fastForward(310000);await page.getByRole('button',{name:'Check expired hold'}).waitFor();assert.equal(await page.getByRole('button',{name:/^Pay /}).isDisabled(),true);assert.equal(await page.getByRole('button',{name:'Start a new hold'}).count(),0);
 expiredHold.status='expired';await page.getByRole('button',{name:'Check expired hold'}).click();await page.getByRole('button',{name:'Start a new hold'}).click();
 await page.getByRole('button',{name:'Check previous payment'}).click();await page.getByText('Payment status: pending',{exact:true}).waitFor();
 const history=await page.evaluate(()=>JSON.parse(Object.entries(sessionStorage).find(([key])=>key.endsWith(':previous'))[1]));assert.equal(history[0].id,expiredHold.paymentIntentId);assert.equal(history[0].requestKey,expiredHold.requestKey);
 paid.add(expiredHold.paymentIntentId);await page.getByRole('button',{name:'Check previous payment'}).click();await page.getByRole('link',{name:'View previous payment receipt'}).waitFor();
 // Return the controlled client clock to server time before starting a fresh five-minute hold.
 await page.clock.setSystemTime(new Date());await page.getByRole('button',{name:'Hold tickets'}).click();await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent?.startsWith('Pay ')&&!b.disabled));assert.equal(holds.length,4);assert.notEqual(holds.at(-1).requestKey,expiredHold.requestKey);
 const foreign=await page.request.get(origin+'/api/platform/customer/payments/'+randomUUID());assert.equal(foreign.status(),404);
 const internal=await page.request.get(origin+'/api/platform/customer/payments/'+paymentIds[0]+'/ticket-scope');assert.equal(internal.status(),404);
 const denied=await page.request.post(origin+'/api/platform/customer/orders',{data:{},headers:{origin}});assert.equal(denied.status(),404);
 const cross=await page.request.post(origin+'/api/auth/sign-in/email',{data:{email:'qa@example.invalid',password:'test'},headers:{origin,'x-faji-auth-audience':'business'}});assert.equal(cross.status(),400);
 await page.goto(origin+'/my-tickets');await page.getByRole('img',{name:'Ticket admission code'}).first().waitFor();assert.equal(await page.getByRole('img',{name:'Ticket admission code'}).count(),3,'late captured expired hold is not an admission');
 redeemedTicketId=holds[0].id.slice(0,-2)+'01';await page.reload();await page.getByText('redeemed',{exact:true}).waitFor();assert.equal(await page.getByRole('img',{name:'Ticket admission code'}).count(),2,'redeemed admission no longer presents a reusable QR');
 assert.ok(!calls.some(([path])=>path==='customer/orders'));console.log('PASS standalone ticket store, responsive layouts, canonical event chips, scoped customer login, separate class payment, promo quote, receipt, QR and denied unrelated operations.');
}finally{releasePending();releaseOptional();await browser.close();api.closeAllConnections();await new Promise(resolve=>api.close(resolve))}
