import assert from 'node:assert/strict';
import {chromium} from 'playwright';

// This exercises the connected UI via loopback and fixture responses only.
const origin=process.env.FAJI_WEB_TEST_ORIGIN??'http://127.0.0.1:49167';
assert.ok(['127.0.0.1','localhost'].includes(new URL(origin).hostname),'Use an isolated local web server.');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',args:['--no-sandbox']});
const branch='Eko Fixture Kitchen', item='Peppered Yam', orderId='fixture-order', paymentId='3a4ff020-f0d8-45ba-beae-1c30fdd4345c';
const order={id:orderId,totalMinor:'250000',currency:'NGN',status:'placed',createdAt:'2026-12-20T21:00:00Z',cancellationPenaltyMinor:null};
const receiptText='FAJIFY PAYMENT RECEIPT\nSimulated at: 2026-12-20T21:00:00Z';
const receipt={id:paymentId,verified_at:'2026-12-20T21:00:00Z',amount_minor:'250000',currency:'NGN',filename:'fixture-payment.txt',content:receiptText};
const fixtureService={id:'fixture-service',category:'service',name:'QA Service',branchName:branch,priceMinor:'250000',currency:'NGN',media:[],customerReservationEnabled:true};
const fixtureSlot={id:'fixture-slot',startsAt:new Date(Date.now()+3*86400000).toISOString(),remaining:4,priceMinor:'250000',minParty:1,maxParty:4};
let placed=false,paid=false,orderRequest, notification;
try{
 const context=await browser.newContext({viewport:{width:390,height:845},acceptDownloads:true});
 await context.addCookies([{name:'better-auth.session_token',value:process.env.FAJI_TRANSACTION_LANGUAGE_SESSION??'fajify-local-fixture',url:origin}]);
 const page=await context.newPage();
 page.setDefaultTimeout(100000);
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/platform/**',route=>{
  const request=route.request(),path=new URL(request.url()).pathname.slice('/api/platform/'.length),method=request.method();
  const json=value=>route.fulfill({json:value});
  const list=(items=[])=>json({items,nextOffset:null});
  if(path==='discovery/offerings/'+fixtureService.id)return route.fulfill({json:fixtureService});
  if(path==='discovery/offerings/'+fixtureService.id+'/availability')return list([fixtureSlot]);
  if(path==='customer/cart')return json({data:{revision:1,items:placed?[]:[{catalogueId:'fixture-yam',quantity:1}],quotes:placed?[]:[{id:'fixture-yam',branch_id:'fixture-branch',branch_name:branch,business_name:branch,media:[],name:item,price_minor:'250000',currency:'NGN',merchant_delivery:false}],checkoutEnabled:true}});
  if(path==='customer/cart/1/orders'&&method==='POST'){orderRequest=request.postDataJSON();placed=true;return json(order);}
  if(path==='customer/orders')return list(placed?[order]:[]);
  if(path==='customer/orders/'+orderId)return json(order);
  if(path==='customer/orders/'+orderId+'/payment-state'||path==='customer/orders/'+orderId+'/payment-intent')return json({delivery:false,paymentIntentId:paymentId,status:paid?'succeeded':'pending',submitted:paid,mode:'simulated'});
  if(path==='customer/payments/'+paymentId+'/checkout'&&method==='POST'){paid=true;return json({paymentIntentId:paymentId,status:'succeeded'});}
  if(path==='customer/payments/'+paymentId)return json({paymentIntentId:paymentId,status:paid?'succeeded':'pending',verifiedAt:paid?new Date().toISOString():null,amountMinor:'250000',currency:'NGN',createdAt:new Date().toISOString(),events:[]});
  if(path==='customer/payments/'+paymentId+'/receipt')return json({data:receipt});
  if(path==='customer/notifications'){const state=new URL(request.url()).searchParams.get('state')??'all';return list((state==='read'&&!notification)||(state==='unread'&&notification)?[]:[{id:'11111111-1111-4111-8111-111111111111',title:'Merchant-authored event invite',resourceType:'order',resourceId:orderId,status:'placed',createdAt:'2026-12-20T21:00:00Z',readAt:notification??null}]);}
  if(path==='customer/notifications/11111111-1111-4111-8111-111111111111/read'&&method==='PUT'){notification='2026-12-20T21:00:00Z';return json({ok:true});}
  return list();
 });
 async function choose(code){await page.evaluate(value=>{
  localStorage.setItem('fajify.customer.language',value);
  window.dispatchEvent(new Event('fajify:customer-language'));
 },code);}
 const heading=name=>page.getByRole('heading',{name,exact:true});
 const btn=(name,exact=true)=>page.getByRole('button',{name,exact});
 const exact=text=>page.getByText(text,{exact:true});
 await page.goto(origin+'/customer#globalCart');
 for(const [code,title] of [['en','My Cart'],['pcm','My cart'],['yo','Agbọ̀n mi'],['ig','Ụgbọ ahịa m'],['ha','Kwandona'],['fr','Mon panier']]){
  await choose(code);await heading(title).waitFor();await exact(item).waitFor();
  if(code==='en')await exact('1 item from 1 place').waitFor();
  if(code==='fr')await exact('1 article · 1 lieu').waitFor();
 }
 await btn('Commander · '+branch,false).click();
 await btn('Payer',false).click();
 await exact('Paiement confirmé · Simulation').waitFor();
 assert.ok(paid);
 assert.deepEqual(orderRequest.items,[{catalogueId:'fixture-yam',quantity:1,expectedPriceMinor:'250000'}]);
 await page.goto(origin+'/customer#myTickets');
 await heading('Réservations et commandes').waitFor();
 await btn('Commandes').click();
 await exact('Passée').waitFor();
 await btn('Détails de la commande →').click();
 await exact('Paiement confirmé · Simulation').waitFor();
 await page.getByRole('link',{name:'Voir le reçu de paiement',exact:true}).click();
 await heading('Reçu de paiement').waitFor();
 await exact(paymentId).waitFor();
 await page.locator('.customer-receipt-scan figcaption').getByText('Scannez pour ouvrir le reçu',{exact:true}).waitFor();
 await exact('Connectez-vous avec le compte qui a effectué ce paiement.').waitFor();
 const downloading=page.waitForEvent('download');
 await btn('Télécharger le reçu de paiement').click();
 const download=await downloading;
 assert.equal(download.suggestedFilename(),`fajify-receipt-${paymentId}.pdf`);
 const chunks=[];
 for await(const chunk of await download.createReadStream())chunks.push(chunk);
 assert.equal(Buffer.concat(chunks).subarray(0,5).toString(),'%PDF-');
 await page.goto(origin+'/customer#notifications');
 await exact('Merchant-authored event invite').waitFor();
 await btn('Marquer comme lu').click();
 await page.getByRole('tab',{name:'Lues',exact:true}).click();
 await exact('Merchant-authored event invite').waitFor();
 assert.ok(notification);
 await page.reload();
 await page.getByRole('tab',{name:'Lues',exact:true}).click();
 await exact('Merchant-authored event invite').waitFor();
 assert.equal(await btn('Marquer comme lu').count(),0);
 await page.goto(origin+'/customer#reservation/'+fixtureService.id);
 await choose('en');
 await heading('Book Your Reservation').waitFor();
 await exact('Reservation fee for 1 guest').waitFor();
 const guests=page.getByLabel('Number of guests',{exact:true});
 await guests.selectOption('2');
 await exact('Reservation fee for 2 guests').waitFor();
 await guests.selectOption('1');
 await exact('Reservation fee for 1 guest').waitFor();
 await choose('fr');
 await exact('Frais de réservation pour 1 personne').waitFor();
 await page.goto(origin+'/customer#wishlist');
 await heading('Lieux enregistrés').waitFor();
 await heading('Aucun lieu enregistré').waitFor();
 for(const width of [320,390,768,1440]){
  await page.setViewportSize({width,height:845});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1), 'Horizontal overflow at '+width);
 }
 assert.deepEqual(errors,[]);
 console.log('PASS: six locale headings; French cart to simulated payment, history, branded PDF receipt download, notification read, reservation count labels, and responsive saved places.');
}finally{await browser.close();}
