import test from 'node:test';import assert from 'node:assert/strict';
import {ticketRoute,ticketAuthRoute,validSlug} from '../lib/paths';import {validQuote,validClasses,parsePromo,mediaUrl,toStoreEvent,makeStore} from '../lib/data';
const id='11111111-1111-4111-8111-111111111111';
test('standalone route allowlist isolates ticket app',()=>{assert.equal(ticketRoute('customer/orders','POST'),false);assert.equal(ticketRoute('businesses/'+id+'/finance','GET'),false);assert.equal(ticketRoute('customer/payments/'+id+'/checkout','POST'),true);assert.equal(ticketAuthRoute('faji/accept-staff-invitation','POST'),false);assert.equal(ticketAuthRoute('sign-in/email','POST'),true);assert.equal(validSlug('../foo'),false);assert.equal(validSlug('lagos-pool-party'),true)});
test('quote, promo, class and images validated',()=>{assert.ok(validQuote({amountMinor:'900',subtotalMinor:'1000',discountMinor:'100',currency:'NGN'}));assert.ok(!validQuote({amountMinor:'900',subtotalMinor:'1000',discountMinor:'200',currency:'NGN'}));assert.ok(!validClasses({items:[{}],legacy:false}));assert.equal(parsePromo(' hello-20 '),'HELLO-20');assert.equal(mediaUrl('javascript:alert(1)'),undefined);assert.equal(mediaUrl('https://example.invalid/photo.jpg'),'https://example.invalid/photo.jpg')});

import {receiptPdfDetails} from '../lib/receiptPdf';
test('receipt download is branded PDF with explicit test disclosure',()=>{const result=receiptPdfDetails({id,verified_at:'2027-01-01T00:00:00Z',amount_minor:'90000',currency:'NGN',content:'',payment_mode:'simulated'});assert.equal(result.filename,'fajify-receipt-'+id+'.pdf');assert.equal(result.isTest,true);assert.equal(result.displayedAmount,'NGN 900.00')});


import {readFileSync} from 'node:fs';
const upload='data:image/jpeg;base64,'+readFileSync(new URL('./fixtures/uploaded-event-jpeg.b64',import.meta.url),'utf8').trim();
test('merchant-uploaded JPEG media is accepted without allowing active or malformed data URLs',()=>{
 assert.equal(mediaUrl(upload),upload);
 for(const invalid of [
  upload.slice(0,-8),upload.replace('image/jpeg','image/svg+xml'),upload.replace('image/jpeg','text/html'),
  'data:image/jpeg;base64,/9j/'+ 'A'.repeat(56000),'data:image/jpeg;base64,/9j/2Q==',
  'data:image/jpeg;base64,/9j/invalid!', 'data:image/png;base64,AAAA','blob:https://example.invalid/id',
  'https://user:pass@example.invalid/photo.jpg','http://example.invalid/photo.jpg'
 ])assert.equal(mediaUrl(invalid),undefined);
});
test('published event upload leads the storefront gallery and event detail, even with a venue cover',()=>{
 const detail:Parameters<typeof toStoreEvent>[0]={id,businessId:id,branchId:id,businessName:'Event brand',branchName:'Venue',address:null,description:null,package:null,customerReservationEnabled:false,customerOrderEnabled:false,name:'Uploaded event',category:'event',priceMinor:'1000000',currency:'NGN',media:[{id,url:upload,alt:'Uploaded event',position:0}],event:{startsAt:'2099-01-01T12:00:00Z',endsAt:'2099-01-01T14:00:00Z',maxGuests:20}};
 const event=toStoreEvent(detail,{remaining:20,capacity:20,issued:0,held:0,startsAt:'2099-01-01T12:00:00Z',endsAt:'2099-01-01T14:00:00Z'},{legacy:true,items:[]},'uploaded-event');
 const artwork='/api/platform/discovery/events/'+id+'/artwork';
 assert.equal(event.imageUrl,artwork);
 const venue={id,businessId:id,media:[{id,url:'https://example.invalid/venue.jpg',position:0}]} as Parameters<typeof makeStore>[1];
 assert.deepEqual(makeStore(detail,venue,[event]).images,[artwork,'https://example.invalid/venue.jpg']);
});

test('legacy complimentary tickets and events that already started are read-only, and promo syntax matches API',()=>{
 const detail:Parameters<typeof toStoreEvent>[0]={id,businessId:id,branchId:id,businessName:'Event brand',branchName:'Venue',address:null,description:null,package:null,customerReservationEnabled:false,customerOrderEnabled:false,name:'Event',category:'event',priceMinor:'0',currency:'NGN',media:[],event:{startsAt:'2099-01-01T12:00:00Z',endsAt:'2099-01-01T14:00:00Z',maxGuests:20}};
 const inventory={remaining:20,capacity:20,issued:0,held:0,startsAt:'2099-01-01T12:00:00Z',endsAt:'2099-01-01T14:00:00Z'},classes={legacy:true,items:[]};
 assert.equal(toStoreEvent(detail,inventory,classes,'event-link').classes[0].unavailable,true);
 assert.equal(toStoreEvent({...detail,priceMinor:'100000'},inventory,classes,'event-link').classes[0].unavailable,false);
 assert.equal(toStoreEvent({...detail,priceMinor:'100000',event:{...detail.event!,startsAt:'2000-01-01T12:00:00Z'}},inventory,classes,'event-link').classes[0].unavailable,true);
 assert.equal(parsePromo('_PROMO'),null);assert.equal(parsePromo('-PROMO'),null);assert.equal(parsePromo('A-10'),'A-10');
});
