import 'reflect-metadata';
import {WEB_COMPLETION_PATHS} from '../src/web-completion/contracts';
import {readFileSync,writeFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {M5_OPERATIONS,FEE_DEFAULT_OPERATIONS} from '../src/payments/m5-contracts';
import {M4_OPERATIONS} from '../src/customer/customer-contracts';
import {M6_OPERATIONS} from '../src/planning/planning-contracts';
import {M8_OPERATIONS,M8_CUSTOMER_OPERATIONS} from '../src/admin/admin-contracts';
import {resolve} from 'node:path';
import {NestFactory} from '@nestjs/core';
import {AppModule} from '../src/app.module';
import {apiDocument,setupApi} from '../src/main';
async function run(){
 const app=await NestFactory.create(AppModule,{logger:['error','warn']});
 try{
  setupApi(app);await app.init();
  const doc=apiDocument(app);
  if(!doc.paths['/api/v1/health']||!doc.paths['/api/v1/health/ready'])throw new Error('Missing versioned health routes in API contract');
  const root='/api/v1/businesses/{businessId}';
  const required:ReadonlyArray<[string,string,boolean]>=[
   ['/branches','get',false],['/branches','post',true],
   ['/branches/{branchId}','patch',true],
   ['/branches/{branchId}/hours','get',false],['/branches/{branchId}/hours','patch',true],
   ['/branches/{branchId}/catalogue','get',false],['/branches/{branchId}/catalogue','post',true],
   ['/branches/{branchId}/catalogue/{itemId}','patch',true],
   ['/branches/{branchId}/availability','get',false],['/branches/{branchId}/availability','post',true],
   ['/branches/{branchId}/availability/{slotId}','patch',true],
   ['/branches/{branchId}/reservations','get',false],['/branches/{branchId}/reservations','post',true],
   ['/branches/{branchId}/reservations/{id}/status','patch',true],
   ['/branches/{branchId}/orders','get',false],['/branches/{branchId}/orders','post',true],
   ['/branches/{branchId}/orders/{id}/status','patch',true],
   ['/branches/{branchId}/events/{itemId}','get',false],['/branches/{branchId}/events/{itemId}','patch',true],
   ['/branches/{branchId}/packages/{itemId}','get',false],['/branches/{branchId}/packages/{itemId}','patch',true],
   ['/staff','get',false],['/staff/grants','post',true],['/staff/revocations','post',true],
   ['/branches/{branchId}/events/{eventId}/door-staff','get',false],['/branches/{branchId}/events/{eventId}/door-staff','post',true],['/branches/{branchId}/events/{eventId}/door-staff/revoke','post',true],
   ['/overview','get',false]
  ];
  for(const [suffix,verb,hasBody] of required){
   const operation=doc.paths[root+suffix]?.[verb as 'get'|'post'|'patch'];
   if(!operation)throw new Error('Missing M3 merchant contract: '+verb.toUpperCase()+' '+root+suffix);
   if(!operation.security?.some(v=>Object.hasOwn(v,'session')))
    throw new Error('Missing session bearer contract on '+verb+' '+suffix);
   if(hasBody&&!operation.requestBody)
    throw new Error('Missing M3 request body schema: '+verb+' '+suffix);
  }
  if(doc.paths['/api/v1/payments/webhooks/paystack']||doc.paths['/api/v1/admin/finance/payments/{id}/provider-recheck'])
   throw new Error('External payment-provider routes must remain unregistered in simulated-payment mode');
  const simulation=doc.paths['/api/v1/admin/finance/payments/{id}/simulation']?.post;
  if(!simulation?.requestBody||!simulation.responses?.['200']||
   !simulation.security?.some(v=>Object.hasOwn(v,'session'))||
   !simulation.parameters?.some(p=>'name' in p&&p.name==='id'&&p.in==='path'&&p.required))
   throw new Error('Missing protected M5 simulated-payment outcome contract');
  for(const path of ['/api/v1/customer/payments/{id}','/api/v1/customer/payments/{id}/ticket-scope','/api/v1/admin/finance/payments/{id}/reconciliation']){
   const operation=doc.paths[path]?.get;
   if(!operation?.security?.some(v=>Object.hasOwn(v,'session'))||!operation.responses?.['200']||
    !operation.parameters?.some(p=>'name' in p&&p.name==='id'&&p.in==='path'&&p.required))
    throw new Error('Missing protected M5 payment read contract: '+path);
  }
  const prepare=doc.paths['/api/v1/customer/orders/{id}/payment-intent']?.post;
  if(!prepare?.security?.some(s=>Object.hasOwn(s,'session'))||!prepare.requestBody||!prepare.responses?.['200'])
   throw new Error('Missing authoritative M5 order-intent preparation contract');
  for(const contract of M4_OPERATIONS){
   const operation=doc.paths[contract.path]?.[contract.method];
   if(!operation)throw new Error('Missing M4 operation: '+contract.method+' '+contract.path);
   for(const name of [...contract.path.matchAll(/\{([^}]+)\}/g)].map(m=>m[1]))
    if(!operation.parameters?.some(p=>'name' in p&&p.in==='path'&&p.name===name&&p.required))
     throw new Error('Missing M4 path parameter: '+name+' '+contract.path);
   if(contract.paginated&&!operation.parameters?.some(p=>'name' in p&&p.in==='query'&&p.name==='limit'))
    throw new Error('Missing M4 pagination: '+contract.path);
   if(contract.protected&&!operation.security?.some(s=>Object.hasOwn(s,'session')))
    throw new Error('Missing M4 bearer security: '+contract.path);
   if(contract.body&&!operation.requestBody)throw new Error('Missing M4 request schema: '+contract.path);
   const response=operation.responses[String(contract.status)];
   if(!response||!('content' in response)||!response.content?.['application/json']?.schema)
    throw new Error('Missing M4 response schema: '+contract.method+' '+contract.path);
  }
  const ticketMerchant='/api/v1/businesses/{businessId}/branches/{branchId}';
  for(const [path,method,protectedRoute] of [
   [ticketMerchant+'/events/{eventId}/admissions','get',true],
   [ticketMerchant+'/events/{eventId}/ticket-classes','get',true],
   [ticketMerchant+'/events/{eventId}/ticket-classes','post',true],
   [ticketMerchant+'/events/{eventId}/ticket-classes/{classId}','patch',true],
   [ticketMerchant+'/promo-codes','get',true],
   [ticketMerchant+'/promo-codes','post',true],
   [ticketMerchant+'/promo-codes/{promoId}','patch',true],
   ['/api/v1/customer/paid-holds/ticket-quote','post',true],
   ['/api/v1/discovery/events/{eventId}/ticket-classes','get',false],
  ] as const){
   const op=doc.paths[path]?.[method];
   if(!op?.responses?.['200']||(method!=='get'&&!op.requestBody)||
      (protectedRoute&&!op.security?.some(entry=>Object.hasOwn(entry,'session'))))throw Error('Incomplete ticket commerce contract '+method+' '+path);
  }
  for(const [path,method,body] of M5_OPERATIONS){
   const op=doc.paths[path]?.[method];
   if(!op?.security?.some(s=>Object.hasOwn(s,'session')))throw new Error('Missing protected M5 lifecycle operation: '+method+' '+path);
   if(body&&!op.requestBody)throw new Error('Missing M5 lifecycle body: '+path);
   const response=op.responses['200'];
   if(!response||!('content' in response)||!response.content?.['application/json']?.schema)throw new Error('Missing M5 lifecycle response: '+path);
   if(method==='get'&&!op.parameters?.some(p=>'name' in p&&p.in==='query'&&p.name==='limit'))throw new Error('Missing M5 pagination: '+path);
   for(const name of [...path.matchAll(/\{([^}]+)\}/g)].map(m=>m[1]))
    if(!op.parameters?.some(p=>'name' in p&&p.name===name&&p.in==='path'&&p.required))throw new Error('Missing M5 lifecycle path parameter: '+path);
  }
  for(const [path,method,body] of FEE_DEFAULT_OPERATIONS){
   const op=doc.paths[path]?.[method],response=op?.responses['200'];
   if(!op?.security?.some(s=>Object.hasOwn(s,'session'))||body&&!op.requestBody||
    !response||!('content' in response)||!response.content?.['application/json']?.schema)
    throw new Error('Missing protected fee schedule contract: '+method+' '+path);
   if(path.includes('{kind}')&&!op.parameters?.some(p=>'name' in p&&p.name==='kind'&&p.in==='path'&&p.required))
    throw new Error('Missing fee kind parameter: '+path);
  }
  for(const contract of M6_OPERATIONS){
   const operation=doc.paths[contract.path]?.[contract.method];
   if(!operation)throw new Error('Missing M6 planning route: '+contract.method+' '+contract.path);
   if(!operation.security?.some(s=>Object.hasOwn(s,'session')))throw new Error('Missing M6 identity protection: '+contract.path);
   if(contract.body&&!operation.requestBody)throw new Error('Missing M6 request body: '+contract.path);
   const response=operation.responses[String(contract.status)];
   if(!response||!('content' in response)||!response.content?.['application/json']?.schema)
    throw new Error('Missing M6 response schema: '+contract.path);
   for(const name of [...contract.path.matchAll(/\{([^}]+)\}/g)].map(m=>m[1]))
    if(!operation.parameters?.some(p=>'name' in p&&p.name===name&&p.in==='path'&&p.required))
     throw new Error('Missing M6 path parameter: '+contract.path);
   if('paginated' in contract&&contract.paginated&&!operation.parameters?.some(p=>'name' in p&&p.name==='limit'&&p.in==='query'))
    throw new Error('Missing M6 pagination: '+contract.path);
  }
  // M7-P1 contract presence and authenticated operation policy.
  const rides:ReadonlyArray<[string,'get'|'post'|'patch',boolean]>=[
   ['/api/v1/customer/rides/quotes','post',true],
   ['/api/v1/customer/rides','post',true],
   ['/api/v1/customer/rides','get',false],
   ['/api/v1/customer/rides/{id}','get',false],
   ['/api/v1/customer/rides/{id}/cancellation','post',false],
   ['/api/v1/customer/rides/{id}/payment-intent','post',false],
   ['/api/v1/admin/ride-tariffs','post',true],
   ['/api/v1/dispatch/rides/{id}/offers','post',true],
   ['/api/v1/dispatch/rides/{id}/match','post',true],
   ['/api/v1/dispatch/rides/{id}/reassignment','post',true],
   ['/api/v1/dispatch/areas','post',true],
   ['/api/v1/dispatch/areas/{id}','patch',true],
   ['/api/v1/dispatch/areas/{areaId}/rides/{rideId}/candidates','get',false],
   ['/api/v1/dispatch/areas/{areaId}/rides','get',false],
   ['/api/v1/rides/offers/{id}/accept','post',false],
   ['/api/v1/rides/driver/offers','get',false],
   ['/api/v1/rides/driver/trips','get',false],
   ['/api/v1/rides/{id}/state','patch',true],
   ['/api/v1/rides/driver/location','post',true],
   ['/api/v1/rides/driver/location/revoke','post',false],
   ['/api/v1/rides/{id}/timeline','get',false],
   ['/api/v1/rides/{id}/events','get',false],
   ['/api/v1/drivers/onboarding','post',true],
   ['/api/v1/drivers/me','get',false],
   ['/api/v1/drivers/me/availability','post',true],
   ['/api/v1/drivers/me/documents/uploads','post',true],
   ['/api/v1/drivers/me/documents','post',true],
   ['/api/v1/drivers/me/payout-recipient','post',true],
   ['/api/v1/drivers/me/earnings','get',false],
   ['/api/v1/drivers/{id}/review','post',true],
   ['/api/v1/drivers/documents/{id}/review','post',true],
   ['/api/v1/drivers/vehicles/{id}/review','post',true],
   ['/api/v1/drivers/{id}/suspension','post',true],
   ['/api/v1/drivers/{id}/payout-recipient/verify','post',true],
   ['/api/v1/ride-safety/rides/{rideId}/incidents','post',true],
   ['/api/v1/ride-safety/incidents/{id}','get',false],
   ['/api/v1/ride-safety/areas/{areaId}/incidents','get',false],
   ['/api/v1/ride-safety/incidents/{id}','patch',true],
   ['/api/v1/admin/rides/{id}/payout-reservation','post',false],
   ['/api/v1/admin/ride-payouts/{id}/submit','post',false],
   ['/api/v1/admin/ride-payouts/{id}/reconcile','post',false]
  ];
  for(const [path,method,hasBody] of rides){
   const op=doc.paths[path]?.[method];
   if(!op)throw new Error('Missing M7 ride operation: '+method+' '+path);
   if(!op.security?.some(s=>Object.hasOwn(s,'session')))throw new Error('M7 ride route lacks bearer schema: '+path);
   if(hasBody&&!op.requestBody)throw new Error('M7 ride operation lacks request schema: '+path);
   if(!op.responses?.['200']&&!op.responses?.['201'])throw new Error('M7 ride operation lacks a success response: '+path);
  }
  for(const contract of [...M8_OPERATIONS,...M8_CUSTOMER_OPERATIONS]){
   const op=doc.paths[contract.path]?.[contract.method];
   if(!op)throw new Error('Missing M8 administrative route: '+contract.method+' '+contract.path);
   if(!op.security?.some(s=>Object.hasOwn(s,'session')))throw new Error('Missing M8 bearer auth: '+contract.path);
   if(contract.body&&!op.requestBody)throw new Error('Missing M8 command body: '+contract.path);
   const response=op.responses[String(contract.status)];
   if(!response||!('content' in response)||!response.content?.['application/json']?.schema)
    throw new Error('Missing M8 JSON response schema: '+contract.path);
   for(const name of [...contract.path.matchAll(/\{([^}]+)\}/g)].map(m=>m[1]))
    if(!op.parameters?.some(p=>'name' in p&&p.in==='path'&&p.name===name&&p.required))
     throw new Error('Missing M8 path parameter: '+contract.path);
   if(contract.paginated&&!op.parameters?.some(p=>'name' in p&&p.in==='query'&&p.name==='limit'))
    throw new Error('Missing M8 pagination contract: '+contract.path);
  }
  const device='/api/v1/business/onboarding/account/notifications/device';
  for(const method of ['get','put'] as const){
   const operation=doc.paths[device]?.[method];
   if(!operation?.security?.some(s=>Object.hasOwn(s,'session')))throw new Error('Missing protected Business device contract: '+method);
   if(method==='put'&&!operation.requestBody)throw new Error('Missing Business device registration body');
  }
  const snapshot=resolve(__dirname,'../../../packages/api_contracts/openapi.json');
  const previous=JSON.parse(readFileSync(snapshot,'utf8')) as typeof doc;
  for(const [path,method,hasBody] of [
   ['/api/v1/businesses/{businessId}/live-settlement','get',false],
   ['/api/v1/businesses/{businessId}/live-settlement/activate','post',true],
   ['/api/v1/businesses/{businessId}/live-settlement/withdraw','post',true],
   ['/api/v1/admin/finance/businesses/{businessId}/live-recipient-approval','post',true],
  ] as const){
   const op=doc.paths[path]?.[method];
   if(!op?.security?.some(s=>Object.hasOwn(s,'session'))||hasBody&&!op.requestBody||!op.responses['200'])throw Error('Incomplete protected live settlement contract '+path);
  }
  const merchantRoot='/api/v1/businesses/{businessId}';
  for(const [suffix,method,body] of [
   ['/activity','get',false],['/custom-roles','get',false],['/custom-roles','post',true],
   ['/custom-roles/{roleId}','patch',true],['/custom-roles/{roleId}/archive','post',true],
   ['/custom-grants','post',true],['/custom-grants/{grantId}/revoke','post',false],
   ['/branches/{branchId}/custom-work/{area}','get',false],
   ['/branches/{branchId}/custom-work/bookings/{id}/status','patch',true],
   ['/branches/{branchId}/custom-work/orders/{id}/status','patch',true],
   ['/branches/{branchId}/custom-work/catalogue/{id}/name','patch',true]
  ] as const){
   const op=doc.paths[merchantRoot+suffix]?.[method];
   if(!op?.security?.some(s=>Object.hasOwn(s,'session'))||body&&!op.requestBody||!op.responses['200'])throw Error('Incomplete protected merchant permission/activity contract '+suffix);
  }
  const activePathContracts=JSON.stringify(doc.paths);
  const changedPaymentSchemas=new Set(['CalendarInput','ReservationTransition','ReservationView','SlotView','M5PolicyInput','M5HoldInput','M5CheckoutResponse','PaymentStatusResponse','CaptureReconciliationResponse','PreparedOrderIntentResponse']);
  // Permit reviewed auth, payment-simulation and onboarding contract changes.
  const onboarding=JSON.parse(JSON.stringify(doc.paths['/api/v1/business/onboarding']));
  delete onboarding.post.requestBody;
  const oldOnboarding=JSON.parse(JSON.stringify(previous.paths['/api/v1/business/onboarding']));delete oldOnboarding.post.requestBody;
  if(!isDeepStrictEqual(onboarding,oldOnboarding))throw new Error('Legacy onboarding operation changed');
  const retiredProviderRoutes=new Set(['/api/v1/payments/webhooks/paystack','/api/v1/admin/finance/payments/{id}/provider-recheck']);
  for(const [path,operation] of Object.entries(previous.paths)){
   if(path==='/api/v1/businesses/{businessId}/branches/{branchId}/events/{itemId}'){
    const current=JSON.parse(JSON.stringify(doc.paths[path])),old=JSON.parse(JSON.stringify(operation));
    const projection=current.get.responses['200'].content?.['application/json']?.schema?.properties?.inventory;
    const required=['capacity','issued','held','remaining','saleRemaining','startsAt','endsAt','saleClosesAt','saleEligible'];
    if(projection?.nullable!==true||!required.every(field=>projection.required?.includes(field))||!['capacity','issued','held','remaining','saleRemaining'].every(field=>projection.properties?.[field]?.type==='integer'))throw new Error('Merchant event inventory projection is missing or invalid');
    delete current.get.responses['200'].content;delete old.get.responses['200'].content;
    if(!isDeepStrictEqual(current,old))throw new Error('Existing merchant event routing or authorization changed');
    continue;
   }
   if(path!=='/api/v1/business/onboarding'&&!retiredProviderRoutes.has(path)&&!path.startsWith('/api/auth/faji/')&&!path.startsWith('/api/v1/auth/')&&!M5_OPERATIONS.some(([owned])=>owned===path)&&!FEE_DEFAULT_OPERATIONS.some(([owned])=>owned===path)&&!path.startsWith('/api/v1/customer/')&&!path.startsWith('/api/v1/discovery/')&&!WEB_COMPLETION_PATHS.includes(path)&&!isDeepStrictEqual(doc.paths[path],operation))
    throw new Error('Existing identity/merchant contract changed: '+path);
  }
  for(const [name,schema] of Object.entries(previous.components?.schemas??{})){
   if(name==='BranchUpdate'){
    const current=JSON.parse(JSON.stringify(doc.components?.schemas?.[name])),old=JSON.parse(JSON.stringify(schema));
    const venue=current.properties?.ticketVenueCapacity;
    if(!venue||venue.nullable!==true||venue.minimum!==1||venue.maximum!==1000000||current.required?.includes('ticketVenueCapacity'))throw new Error('Venue capacity must remain an optional bounded field');
    delete current.properties.ticketVenueCapacity;delete old.properties.ticketVenueCapacity;
    if(!isDeepStrictEqual(current,old))throw new Error('Existing branch update fields changed');
   }else if(name==='GuestIdInput'||name==='M5RedeemInput'||name==='SessionIdentityResponse'){
    const current=JSON.parse(JSON.stringify(doc.components?.schemas?.[name]));
    const old=JSON.parse(JSON.stringify(schema));
    const field=name==='SessionIdentityResponse'?'doorEvents':'eventId',value=current.properties?.[field];
    const valid=name==='SessionIdentityResponse'?value?.type==='array'&&value.items?.$ref==='#/components/schemas/DoorEventAssignmentResponse':value?.type==='string'&&value.format==='uuid';
    if(!valid||current.required?.includes(field))throw new Error('Door-access field must remain optional: '+field);
    delete current.properties[field];delete old.properties[field];
    if(name==='SessionIdentityResponse'){
     const custom=current.properties.merchantAssignments;
     if(custom?.type!=='array'||custom.items?.$ref!=='#/components/schemas/MerchantAssignmentResponse'||current.required?.includes('merchantAssignments'))throw new Error('Custom merchant assignments must remain optional');
     delete current.properties.merchantAssignments;delete old.properties.merchantAssignments;
    }
    if(!isDeepStrictEqual(current,old))throw new Error('Existing identity/admission fields changed: '+name);
   }else if(name==='CustomerOrderInput'||name==='ServiceSetting'){
    const current=JSON.parse(JSON.stringify(doc.components?.schemas?.[name]));
    const old=JSON.parse(JSON.stringify(schema));
    for(const shape of [current,old]){
     if(name==='CustomerOrderInput')delete shape.properties.deliveryAddress;
     else shape.properties.key.enum=shape.properties.key.enum.filter((key:string)=>key!=='merchant_delivery');
    }
    if(!isDeepStrictEqual(current,old))throw new Error('Legacy order or service fields changed');
   }else if(name==='OrderTransition'){
    const current=JSON.parse(JSON.stringify(doc.components?.schemas?.[name]));
    const old=JSON.parse(JSON.stringify(schema));
    const field='cancellationReason';
    if(!isDeepStrictEqual(current.properties[field],{type:'string',enum:['item_unavailable','unable_to_fulfil','other']})||
     current.required.includes(field))throw new Error('Merchant cancellation reason must remain optional');
    delete current.properties[field];delete old.properties[field];
    if(!isDeepStrictEqual(current,old))throw new Error('Existing merchant order transition fields changed');
   }else if(name==='M5HoldResponse'){
    const current=JSON.parse(JSON.stringify(doc.components?.schemas?.[name]));
    const old=JSON.parse(JSON.stringify(schema));
    for(const [field,type] of Object.entries({cancellationCutoffMinutes:'number',hasRedeemedTicket:'boolean'})){
     if(current.properties[field]?.type!==type||current.required.includes(field))throw new Error('Invalid eligibility field '+field);
     delete current.properties[field];delete old.properties[field];
    }
    for(const field of ['startsAt','endsAt','branchName','offeringName','reservationStatus','penaltyMinor','businessPenaltyMinor','refundMinor','cancellationKind','ticketClassId','ticketClassName','promoCode','subtotalMinor','discountMinor']){
     if(current.properties[field]?.type!=='string'||current.required.includes(field))throw new Error('Booking detail must remain optional: '+field);
     delete current.properties[field];delete old.properties[field];
    }
    if(!isDeepStrictEqual(current,old))throw new Error('Existing hold fields changed');
   }else if(name==='M5TicketResponse'){
    const current=JSON.parse(JSON.stringify(doc.components?.schemas?.[name]));
    const old=JSON.parse(JSON.stringify(schema));
    if(current.properties.ticketClassName?.type!=='string'||current.required.includes('ticketClassName'))throw new Error('Ticket category metadata must remain optional');
    delete current.properties.ticketClassName;delete old.properties.ticketClassName;
    if(!isDeepStrictEqual(current,old))throw new Error('Existing ticket fields changed');
   }else if(name==='VenueView'||name==='VenueDetail'){
    const current=JSON.parse(JSON.stringify(doc.components?.schemas?.[name]));
    const old=JSON.parse(JSON.stringify(schema));
    const cover=current.properties?.cover;
    if(cover?.nullable!==true||!cover.allOf?.some((part:{$ref?:string})=>part.$ref==='#/components/schemas/VenueCoverView')||current.required?.includes('cover'))
     throw new Error('Venue cover must remain optional and nullable');
    delete current.properties.cover;delete old.properties.cover;
    if(!isDeepStrictEqual(current,old))throw new Error('Existing venue fields changed');
   }else if(name==='EventConfig'||name==='EventView'){
    const current=JSON.parse(JSON.stringify(doc.components?.schemas?.[name]));
    const old=JSON.parse(JSON.stringify(schema));
    const fields=name==='EventConfig'?{venueAddress:'string',venueLatitude:'number',venueLongitude:'number'}:{venueLatitude:'number',venueLongitude:'number'};
    for(const [field,type] of Object.entries(fields)){
     if(current.properties?.[field]?.type!==type||current.required?.includes(field))throw new Error('Event venue field must remain optional: '+field);
     delete current.properties[field];delete old.properties[field];
    }
    if(!isDeepStrictEqual(current,old))throw new Error('Existing event fields changed');
   }else if(name==='WishlistView'){
    const current=JSON.parse(JSON.stringify(doc.components?.schemas?.[name]));
    if(current.properties?.media?.type!=='array'||current.properties.media.items?.$ref!=='#/components/schemas/PublicMediaView')throw new Error('Wishlist media contract is not concrete');
    delete current.properties.media;
    current.required=current.required.filter((field:string)=>field!=='media');
    const old=JSON.parse(JSON.stringify(schema));delete old.properties.media;old.required=old.required.filter((field:string)=>field!=='media');
    if(!isDeepStrictEqual(current,old))throw new Error('Legacy wishlist fields changed');
   }else if(!name.startsWith('Web')&&!changedPaymentSchemas.has(name)&&activePathContracts.includes('#/components/schemas/'+name)&&!isDeepStrictEqual(doc.components?.schemas?.[name],schema))throw new Error('Existing schema changed: '+name);
  }
  // Keep checked-in entry order so adding modules does not reorder existing contracts.
  const inSnapshotOrder=<T>(old:Record<string,T>,current:Record<string,T>)=>Object.fromEntries(
   [...new Set([...Object.keys(old),...Object.keys(current)])].filter(key=>Object.hasOwn(current,key)).map(key=>[key,current[key]]));
  doc.paths=inSnapshotOrder(previous.paths,doc.paths);
  if(doc.components?.schemas)doc.components.schemas=inSnapshotOrder(previous.components?.schemas??{},doc.components.schemas);
  writeFileSync(snapshot,JSON.stringify(doc,null,2)+"\n");
 }finally{await app.close();}
}
run().catch(err=>{console.error(err);process.exitCode=1;});
