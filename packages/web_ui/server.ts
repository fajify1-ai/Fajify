import 'server-only';
import {isIP} from 'node:net';
import { authConfiguration, authCookies, trustedUpstreamOrigin } from '@faji/web-auth/config';
import type { NextRequest } from 'next/server';
import rules from './routes.json';

export function allowedRoute(path:string,method:string,audience:'customer'|'business'|'unified'|'admin') {
  if (!/^[A-Za-z0-9_/-]+$/.test(path) || path.includes('//')) return false;
  return rules.some(rule => (rule.audience===audience||rule.audience==='all'||rule.audience==='both'||(audience==='unified'&&(rule.audience==='customer'||rule.audience==='business'))) && rule.method===method && new RegExp('^'+rule.path.replace(/\{[^}]+\}/g,'[A-Za-z0-9_-]+')+'$').test(path));
}
function trustedWebOrigins(fallback:string) {
 const configured=process.env.FAJI_WEB_ORIGINS;
 if(!configured)return [fallback];
 const origins=configured.split(',').map(value=>value.trim());
 if(!origins.length||origins.some(value=>!value))throw Error('Invalid web origins');
 return [...new Set(origins.map(value=>{
  const parsed=new URL(value);
  if(parsed.origin!==value||parsed.pathname!=='/'||parsed.username||parsed.password||parsed.search||parsed.hash||!['http:','https:'].includes(parsed.protocol))throw Error('Invalid web origin');
  return parsed.origin;
 }))];
}
/** Same-origin, fixed upstream BFF. NestJS remains the authorization authority. */
export async function platformProxy(request:NextRequest,audience:'customer'|'business'|'unified'|'admin') {
 const responseHeaders={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'};
 const path=request.nextUrl.pathname.replace(/^\/api\/platform\//,'');
 const publicVenueCover=request.method==='GET'&&/^discovery\/venues\/[0-9a-f-]{36}\/cover$/i.test(path);
 if(!allowedRoute(path,request.method,audience))return Response.json({message:'This operation is unavailable.'},{status:404,headers:responseHeaders});
 try {
  const {api,origin}=authConfiguration();
  const requestOrigin=request.headers.get('origin');
  const trustedOrigins=trustedWebOrigins(origin);
  const upstreamOrigin=trustedUpstreamOrigin(requestOrigin,trustedOrigins,api,origin,request.nextUrl.origin);
  if(request.method!=='GET'&&!upstreamOrigin)return Response.json({message:'Invalid request origin.'},{status:403,headers:responseHeaders});
  const body=request.method==='GET'?undefined:await request.text();
  const ninUpload=path==='business/onboarding/account/kyc/nin'&&request.method==='POST';
  const bodyLimit=ninUpload?14_100_000:/^business\/onboarding\/[^/]+\/verification-documents$/.test(path)||path==='business/onboarding/account/kyc/documents'?7_200_000:65_536;
  if(body&&new TextEncoder().encode(body).length>bodyLimit)return ninUpload?Response.json({message:'Choose a NIN slip and selfie no larger than 5 MB each.'},{status:413,headers:responseHeaders}):new Response(null,{status:413,headers:responseHeaders});
  const target=new URL('/api/v1/'+path+request.nextUrl.search,api);
  const headers:Record<string,string>={'content-type':'application/json',origin:request.method==='GET'?origin:upstreamOrigin!};
  if(!publicVenueCover){
   if(path!=='waitlist'&&path!=='waitlist/business')headers.cookie=authCookies(request.headers.get('cookie')??'');
   else if(process.env.FAJI_TRUSTED_INGRESS==='true'){
    const clientIp=request.headers.get('x-faji-client-ip');
    if(clientIp&&isIP(clientIp))headers['x-faji-client-ip']=clientIp;
   }
  }
  const upstream=await fetch(target,{method:request.method,headers,body,cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(ninUpload?25000:10000)});
  if(upstream.status>=300&&upstream.status<400)throw Error('Redirect refused');
  if(upstream.status===503&&path==='mapping/web-load')return Response.json({message:'The interactive map is unavailable. You can still use the location details on this page.'},{status:503,headers:responseHeaders});
  if(upstream.status===503&&path==='business/onboarding/location-search')return Response.json({message:'Address lookup is unavailable. You can still use GPS or enter coordinates.'},{status:503,headers:responseHeaders});
  if(upstream.status>=500)throw Error('Service unavailable');
  if(upstream.status===204)return new Response(null,{status:204,headers:responseHeaders});
  if(publicVenueCover&&upstream.ok){
   const limit=33000; // 44,000 base64 characters at most, before decoding.
   if(upstream.headers.get('content-type')?.split(';')[0]!=='image/jpeg'||Number(upstream.headers.get('content-length'))>limit)throw Error('Invalid venue cover');
   const body=await upstream.arrayBuffer();
   if(!body.byteLength||body.byteLength>limit)throw Error('Invalid venue cover');
   return new Response(body,{status:200,headers:{...responseHeaders,'content-type':'image/jpeg'}});
  }
  const raw=await upstream.text();
  const privateDocument=/^(?:admin\/governance\/(?:approvals|kyc)\/[^/]+\/documents|business\/onboarding\/[^/]+\/verification-documents)\/[^/]+$/.test(path);
  if(raw.length>(privateDocument?7_200_000:2_000_000))throw Error('Response too large');
  if(!upstream.ok){
   let message=upstream.status===401?'Sign in to continue.':upstream.status===403?'Your account does not have permission for this operation.':upstream.status===409?'This item changed or is no longer available. Refresh and try again.':upstream.status===429?'Too many requests. Please try again later.':'The request could not be completed. Check your details and try again.';
   if(ninUpload&&[400,409,413].includes(upstream.status)){
    // Allow only fixed, privacy-safe messages. Never echo identity data or raw request errors.
    if(upstream.status===413)message='Choose a NIN slip and selfie no larger than 5 MB each.';
    if(upstream.status===400)message='Check the 11-digit NIN, date of birth and both evidence files. Each file must be complete and no larger than 5 MB.';
    const safeMessages:Record<string,string>={
     'Use separate NIN slip and selfie images':'Use a separate selfie and NIN slip.',
     'Reload the current owner identity step before submitting':'Your registration changed. Refresh this page and continue from Owner ID.',
     'This application is already submitted':'This application is already submitted. Refresh the page to continue.',
     'Account identity is already manually verified':'Your identity is already verified. Refresh the page to continue.',
     'NIN evidence is awaiting manual review':'Your NIN evidence is already under review. Refresh the page to continue.',
    };
    try{const detail=JSON.parse(raw)?.error?.message;if(typeof detail==='string'&&Object.hasOwn(safeMessages,detail))message=safeMessages[detail];}catch{/* Keep the safe fallback. */}
   }
   // Ticketing failures expose only fixed, reviewed messages on the relevant routes.
   const ticketRoute=/^(?:customer\/paid-holds(?:\/ticket-quote)?|discovery\/events\/[^/]+\/ticket-classes|businesses\/[^/]+\/branches\/[^/]+(?:\/promo-codes(?:\/[^/]+)?|\/events\/[^/]+(?:\/ticket-classes(?:\/[^/]+)?|\/door-staff(?:\/[^/]+)?(?:\/revoke)?|\/inventory)?))$/.test(path);
   if(ticketRoute&&[400,404,409].includes(upstream.status)){
    const safe=["Choose an available ticket category", "Ticket category sold out", "Tickets exhausted", "Promo code unavailable for this event", "Promo code usage limit reached", "Promo code must leave a positive payable amount", "Enter a valid promo code", "Event unavailable", "Price changed. Refresh availability before booking.", "Hold retry key conflict", "Resolve existing ticket commitments before switching to ticket categories", "Ticket category limit reached", "Ticket category name already exists", "Ticket categories exceed event capacity", "Capacity below reserved category inventory", "Promo code already exists", "Selected events unavailable", "Invalid promo code settings", "Promo code unavailable or expired", "Venue capacity cannot be lower than an active event or its ticket inventory", "Enter a venue capacity from 1 to 1000000", "Choose an access window of up to seven days ending no later than this event", "Enter the verified email of an active Fajify Business account.", "This person already has door access. Revoke the existing grant first.", "Cannot grant yourself door access.", "Door grant unavailable"];
    try{const result=JSON.parse(raw);const detail=result?.error?.message??result?.message;if(typeof detail==='string'&&safe.includes(detail))message=detail;}catch{/* Keep the generic privacy-safe error. */}
   }
   // Ticket public-link edits expose fixed validation messages, never another owner's event or slug details.
   if(/^businesses\/[^/]+\/branches\/[^/]+\/events\/[^/]+\/public-link$/.test(path)&&[400,409].includes(upstream.status)){
    const safeLinkMessages=['Use 3–64 letters, numbers and single hyphens for the event link','This event link name is reserved','This event link is already taken','Event link change limit reached','Event link changed; retry'];
    try{const result=JSON.parse(raw);const detail=result?.error?.message??result?.message;if(typeof detail==='string'&&safeLinkMessages.includes(detail))message=detail;}catch{/* Retain the safe generic error. */}
   }
   // Only reviewed, static messages from this narrow merchant workflow reach the browser.
   if(/^businesses\/[^/]+\/(?:live-settlement(?:\/(?:activate|withdraw))?|custom-roles(?:\/[^/]+(?:\/archive)?)?|custom-grants(?:\/[^/]+\/revoke)?|activity|branches\/[^/]+\/custom-work(?:\/[^/]+){1,3})$/.test(path)&&[400,403,404,409].includes(upstream.status)){
    const safeFinanceAccountMessages=["Owner password and enrolled authenticator proof required", "Activate the verified payout account first", "Verified payout account changed. Refresh before continuing.", "Verified payout account changed", "Payout account requires a new review", "Payout retry conflict", "Eligible balance changed. Refresh before withdrawing.", "Live settlement requires a separate live ledger", "Role name already exists", "Custom role limit reached", "Role changed or unavailable. Refresh and try again.", "Choose a future expiry within one year", "Enter the verified email of an active Fajify Business account.", "Cannot grant yourself a custom role", "Remove existing business access before assigning a custom role", "This person already has this role at this branch", "Staff assignment limit reached", "Only unpublished active drafts may be renamed", "Choose today or an earlier activity date", "Invalid activity filters", "Invalid activity cursor", "Custom role permission required", "Role unavailable", "Branch unavailable"];
    try{const result=JSON.parse(raw);const detail=result?.error?.message??result?.message;if(typeof detail==='string'&&safeFinanceAccountMessages.includes(detail))message=detail;}catch{/* Retain the safe generic error. */}
   }
   if(upstream.status===409&&path.endsWith('/pickup'))message='Invalid or expired code, or this order is no longer ready. Refresh and check the customer’s latest code.';
   if(upstream.status===404&&path.endsWith('/pickup-code'))message='This order is no longer ready for pickup. Refresh your orders.';
   if(upstream.status===429&&(path==='mapping/web-load'||path==='business/onboarding/location-search'))message='The monthly mapping allowance has been reached.';
   if(privateDocument&&upstream.status===404)message='This verification document could not be found.';
   if(path.startsWith('waitlist')&&upstream.status===403)message='This signup request was blocked. Refresh the page and try again.';
   if(/^businesses\/[^/]+\/branches\/[^/]+\/reservation-calendar$/.test(path)&&[400,409].includes(upstream.status)){
    const knownMessages=[
     'Guest limits must fit the seating capacity',
     'Each date must be unique and fit a complete seating',
     'Enter a reservation name and hours that fit at least one seating',
     'Choose an approved, active branch',
     'Capacity is below seats already booked or held',
    ];
    if(upstream.status===400)message='Check the seating capacity, guest limits, fees and opening hours before publishing.';
    try{
     const detail=JSON.parse(raw)?.error?.message;
     if(knownMessages.includes(detail))message=detail+'.';
    }catch{/* Keep the safe fallback for unexpected upstream responses. */}
   }
   if(request.method==='POST'&&/^businesses\/[^/]+\/branches\/[^/]+\/availability$/.test(path)&&[400,404,409].includes(upstream.status)){
    try{
     const detail=JSON.parse(raw)?.error?.message;
     if(detail==='Choose a start time in the future')message='Choose a start time in the future.';
     else if(detail==='This seating overlaps an existing time')message='This time overlaps an existing slot. Choose a different start or end time.';
     else if(detail==='Published catalogue item unavailable')message='This service or package is no longer available. Refresh the catalogue and choose a published item.';
    }catch{/* Keep the safe fallback for unexpected upstream responses. */}
   }
   if(path.startsWith('waitlist')&&upstream.status===400){
    try{
     const errorBody:unknown=JSON.parse(raw);
     if(typeof errorBody==='object'&&errorBody!==null){
      const apiError='error'in errorBody?errorBody.error:undefined;
      const detail=apiError&&typeof apiError==='object'&&'message'in apiError
       ?apiError.message
       :'message'in errorBody?errorBody.message:undefined;
      if(typeof detail==='string'&&detail.length<=200)message=detail;
      else if(Array.isArray(detail)&&detail.length<=10&&detail.every(item=>typeof item==='string'&&item.length<=200)){
       const validationMessage=detail.join(' ');
       if(validationMessage.length<=500)message=validationMessage;
      }
     }
    }catch{message='The request could not be completed. Check your details and try again.';}
   }
   return Response.json({message},{status:upstream.status,headers:responseHeaders});
  }
  return Response.json(raw?JSON.parse(raw):null,{status:upstream.status,headers:responseHeaders});
 }catch{return Response.json({message:'The service is currently unavailable. No action has been confirmed.'},{status:503,headers:responseHeaders});}
}
