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
 const emailSettings=['admin/settings/email','admin/settings/email/test','admin/settings/email/activation'].includes(path);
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
  const upstream=await fetch(target,{method:request.method,headers,body,cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(ninUpload?25000:path==='admin/settings/email/test'?30000:path==='admin/settings/firebase/test'?18000:10000)});
  if(upstream.status>=300&&upstream.status<400)throw Error('Redirect refused');
  if(upstream.status===503&&path==='mapping/web-load')return Response.json({message:'The interactive map is unavailable. You can still use the location details on this page.'},{status:503,headers:responseHeaders});
  if(upstream.status===503&&path==='business/onboarding/location-search')return Response.json({message:'Address lookup is unavailable. You can still use GPS or enter coordinates.'},{status:503,headers:responseHeaders});
  if(upstream.status===503&&emailSettings){
   let message='Email configuration or delivery is unavailable. Reload settings before retrying.';
   if(path==='admin/settings/email/test'&&request.method==='POST'&&audience==='admin'){
    const safe:Readonly<Record<string,string>>={
     SMTP_AUTH_REJECTED:'SES rejected SMTP authentication. Check the region-specific SMTP credentials.',
     SMTP_AUTH_REQUIRED:'SES reports authentication was not completed.',
     SMTP_ACCOUNT_NOT_SUBSCRIBED:'SES reports the SMTP account is not subscribed in this region.',
     SMTP_AUTH_FAILED:'SMTP authentication could not complete.',
     SMTP_TEMPORARY:'SES returned a temporary failure. Wait before retrying.',
     SMTP_PERMISSION_DENIED:'SES denied permission to send. Check the SMTP user SendRawEmail policy.',
     SMTP_IDENTITY_UNVERIFIED:'SES reports an unverified identity or recipient restriction.',
     SMTP_SENDER_REJECTED:'SES rejected the sender. Check its verified identity and permissions.',
     SMTP_RECIPIENT_REJECTED:'SES rejected the recipient. Check sending permissions and restrictions.',
     SMTP_MESSAGE_REJECTED:'SES rejected the submitted message. Check sending authorization and account status.',
     SMTP_TLS_FAILED:'SMTP TLS verification or negotiation failed.',
     SMTP_CONNECTION_FAILED:'SMTP connection failed. Check the chosen region and port.',
     SMTP_UNKNOWN:'SMTP acceptance could not be confirmed.',
    };
    try{const body=await upstream.text();if(body.length<=4096){const code=JSON.parse(body)?.error?.code;if(typeof code==='string'&&Object.hasOwn(safe,code))message=safe[code];}}catch{/* No raw provider information. */}
   }
   return Response.json({message},{status:503,headers:responseHeaders});
  }
  if(upstream.status===503&&path==='admin/settings/firebase/test')return Response.json({message:'Firebase could not accept the test notification. Check the sender settings and try again.'},{status:503,headers:responseHeaders});
  if(upstream.status>=500)throw Error('Service unavailable');
  if(upstream.status===204){
   if(emailSettings||path==='admin/settings/firebase'||path==='admin/settings/firebase/test')throw Error('Missing settings response');
   return new Response(null,{status:204,headers:responseHeaders});
  }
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
   if(audience==='customer'&&request.method==='POST'&&path==='customer/paid-holds'&&[404,409].includes(upstream.status)){
    const known=['Offering unavailable','Paid offering unavailable','Merchant unavailable','Ticket category inventory changed'];
    try{const detail=JSON.parse(raw)?.error?.message??JSON.parse(raw)?.message;if(known.includes(detail))message=detail;}catch{/* Keep generic fallback. */}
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
   if((path==='admin/settings/firebase'||path==='admin/settings/firebase/test')&&upstream.status===400){
    const safe=[
     'Enable Business app push notifications first.',
     'No active Business app device matches this ID.',
     'Device registration expired. Re-enable push in the Business app and copy its device ID again.',
     'Select a valid Firebase service account JSON file.',
     'Select google-services.json for dev.faji.faji_business.',
     'Select both Firebase JSON files.',
     'Both files must belong to the same Firebase project.',
     'Project changes require migrating registered devices.',
     'Firebase check failed. Check the service account, Cloud Messaging API and sender permissions.',
    ];
    try{
     const result=JSON.parse(raw);
     const detail=result?.error?.message??result?.message;
     if(safe.includes(detail))message=detail;
    }catch{/* Never reflect uploaded data. */}
   }
   if(audience==='business'&&((request.method==='POST'&&new RegExp('^business/onboarding/[a-f0-9-]{36}/resubmit$','i').test(path))||(request.method==='PUT'&&new RegExp('^business/onboarding/[a-f0-9-]{36}/correction-draft$','i').test(path)))&&upstream.status===409){
    const known:Readonly<Record<string,string>>={
     'Only a rejected application can be resubmitted':'This application is no longer rejected. Open Notifications to check its current status.',
     'Draft changed. Reload before submitting.':'Your application changed. Reopen it before submitting again.',
     'Draft changed. Reload before saving.':'Your application changed. Reopen it before saving again.',
     'Account identity verification must be approved first':'Complete account identity verification before resubmitting.',
     'A CAC or accepted alternative ID document and at least one business photo are required':'Add a business registration document and at least one business photo before resubmitting.',
     'Complete and approve the registered location before approving this business':'Confirm your business location and request a location review.',
     'Verify your account email before submitting':'Verify your account email before submitting.',
     'Use the current account contact phone':'Use the current verified account contact phone.',
    };
    try{const result=JSON.parse(raw);const detail=result?.error?.message??result?.message;if(typeof detail==='string'&&Object.hasOwn(known,detail))message=known[detail];}catch{/* Keep the safe fallback. */}
   }
   if(upstream.status===409){
    try{
     const detail=JSON.parse(raw)?.error?.message;
     if(detail==='Business sales are paused'||detail==='Business sales are paused or unavailable')message=detail;
    }catch{/* Keep the safe fallback. */}
   }
   if(upstream.status===409&&path==='admin/access/staff-invitations'){
    try{
     if(JSON.parse(raw)?.error?.message==='That email already belongs to a Fajify account. Use a dedicated staff email.')
      message='That email already belongs to a Fajify account. Use a dedicated staff email.';
    }catch{/* Keep the safe fallback. */}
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
  // Project a strict status response, including nested fields, never SMTP credentials.
  if(emailSettings){
   const value=JSON.parse(raw);
   if(!value||typeof value.managed!=='boolean'||typeof value.configured!=='boolean'||typeof value.canActivate!=='boolean'||
    !(value.revision===null||typeof value.revision==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.revision))||
    !(value.testedAt===null||typeof value.testedAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.testedAt)))throw Error('Invalid email status');
   function provider(config:unknown){
    if(config===null)return null;
    if(!config||typeof config!=='object')throw Error('Invalid email provider');
    const {region,port,sender}=config as Record<string,unknown>;
    if(typeof region!=='string'||!/^(?:us|eu|ap|sa|ca|me|af|il|mx)-[a-z]+(?:-[a-z]+)?-[1-9][0-9]?$/.test(region)||
     (port!==465&&port!==587&&port!==2465&&port!==2587)||typeof sender!=='string'||sender.length>254||!/^[a-z0-9][a-z0-9._+-]{0,63}@[a-z0-9.-]+$/i.test(sender))throw Error('Invalid email provider');
    return {region,port,sender};
   }
   return Response.json({managed:value.managed,configured:value.configured,revision:value.revision,draft:provider(value.draft),active:provider(value.active),testedAt:value.testedAt,canActivate:value.canActivate},{status:upstream.status,headers:responseHeaders});
  }
  // The Firebase browser bridge must never echo uploaded service credentials, tokens or provider responses.
  if(path==='admin/settings/firebase'){
   const value=JSON.parse(raw);
   if(!value||typeof value.configured!=='boolean'||typeof value.androidConfigured!=='boolean'||typeof value.enabled!=='boolean'||
    !(value.projectId===null||typeof value.projectId==='string'&&/^[a-z][a-z0-9-]{4,29}$/.test(value.projectId))||
    typeof value.revision!=='string'||!(/^(?:empty|environment|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(value.revision)))throw Error('Invalid Firebase settings response');
   return Response.json({configured:value.configured,androidConfigured:value.androidConfigured,enabled:value.enabled,
    projectId:value.projectId,revision:value.revision},{status:upstream.status,headers:responseHeaders});
  }
  if(path==='admin/settings/firebase/test'){
   if(JSON.parse(raw)?.accepted!==true)throw Error('Invalid Firebase test response');
   return Response.json({accepted:true},{status:upstream.status,headers:responseHeaders});
  }
  return Response.json(raw?JSON.parse(raw):null,{status:upstream.status,headers:responseHeaders});
 }catch{return Response.json({message:'The service is currently unavailable. No action has been confirmed.'},{status:503,headers:responseHeaders});}
}
,'i').test(path))||(request.method==='PUT'&&new RegExp('^business/onboarding/[a-f0-9-]{36}/correction-draft
    const known:Readonly<Record<string,string>>={
     'Only a rejected application can be resubmitted':'This application is no longer rejected. Open Notifications to check its current status.',
     'Draft changed. Reload before submitting.':'Your application changed. Reopen it before submitting again.',
     'Account identity verification must be approved first':'Complete account identity verification before resubmitting.',
     'A CAC or accepted alternative ID document and at least one business photo are required':'Add a business registration document and at least one business photo before resubmitting.',
     'Complete and approve the registered location before approving this business':'Confirm your business location and request a location review.',
     'Verify your account email before submitting':'Verify your account email before submitting.',
     'Use the current account contact phone':'Use the current verified account contact phone.',
    };
    try{const result=JSON.parse(raw);const detail=result?.error?.message??result?.message;if(typeof detail==='string'&&Object.hasOwn(known,detail))message=known[detail];}catch{/* Keep the safe fallback. */}
   }
   if(upstream.status===409){
    try{
     const detail=JSON.parse(raw)?.error?.message;
     if(detail==='Business sales are paused'||detail==='Business sales are paused or unavailable')message=detail;
    }catch{/* Keep the safe fallback. */}
   }
   if(upstream.status===409&&path==='admin/access/staff-invitations'){
    try{
     if(JSON.parse(raw)?.error?.message==='That email already belongs to a Fajify account. Use a dedicated staff email.')
      message='That email already belongs to a Fajify account. Use a dedicated staff email.';
    }catch{/* Keep the safe fallback. */}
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
  // Project a strict status response, including nested fields, never SMTP credentials.
  if(emailSettings){
   const value=JSON.parse(raw);
   if(!value||typeof value.managed!=='boolean'||typeof value.configured!=='boolean'||typeof value.canActivate!=='boolean'||
    !(value.revision===null||typeof value.revision==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.revision))||
    !(value.testedAt===null||typeof value.testedAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.testedAt)))throw Error('Invalid email status');
   function provider(config:unknown){
    if(config===null)return null;
    if(!config||typeof config!=='object')throw Error('Invalid email provider');
    const {region,port,sender}=config as Record<string,unknown>;
    if(typeof region!=='string'||!/^(?:us|eu|ap|sa|ca|me|af|il|mx)-[a-z]+(?:-[a-z]+)?-[1-9][0-9]?$/.test(region)||
     (port!==465&&port!==587&&port!==2465&&port!==2587)||typeof sender!=='string'||sender.length>254||!/^[a-z0-9][a-z0-9._+-]{0,63}@[a-z0-9.-]+$/i.test(sender))throw Error('Invalid email provider');
    return {region,port,sender};
   }
   return Response.json({managed:value.managed,configured:value.configured,revision:value.revision,draft:provider(value.draft),active:provider(value.active),testedAt:value.testedAt,canActivate:value.canActivate},{status:upstream.status,headers:responseHeaders});
  }
  // The Firebase browser bridge must never echo uploaded service credentials, tokens or provider responses.
  if(path==='admin/settings/firebase'){
   const value=JSON.parse(raw);
   if(!value||typeof value.configured!=='boolean'||typeof value.androidConfigured!=='boolean'||typeof value.enabled!=='boolean'||
    !(value.projectId===null||typeof value.projectId==='string'&&/^[a-z][a-z0-9-]{4,29}$/.test(value.projectId))||
    typeof value.revision!=='string'||!(/^(?:empty|environment|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(value.revision)))throw Error('Invalid Firebase settings response');
   return Response.json({configured:value.configured,androidConfigured:value.androidConfigured,enabled:value.enabled,
    projectId:value.projectId,revision:value.revision},{status:upstream.status,headers:responseHeaders});
  }
  if(path==='admin/settings/firebase/test'){
   if(JSON.parse(raw)?.accepted!==true)throw Error('Invalid Firebase test response');
   return Response.json({accepted:true},{status:upstream.status,headers:responseHeaders});
  }
  return Response.json(raw?JSON.parse(raw):null,{status:upstream.status,headers:responseHeaders});
 }catch{return Response.json({message:'The service is currently unavailable. No action has been confirmed.'},{status:503,headers:responseHeaders});}
}
,'i').test(path)))&&upstream.status===409){
    const known:Readonly<Record<string,string>>={
     'Only a rejected application can be resubmitted':'This application is no longer rejected. Open Notifications to check its current status.',
     'Draft changed. Reload before submitting.':'Your application changed. Reopen it before submitting again.',
     'Account identity verification must be approved first':'Complete account identity verification before resubmitting.',
     'A CAC or accepted alternative ID document and at least one business photo are required':'Add a business registration document and at least one business photo before resubmitting.',
     'Complete and approve the registered location before approving this business':'Confirm your business location and request a location review.',
     'Verify your account email before submitting':'Verify your account email before submitting.',
     'Use the current account contact phone':'Use the current verified account contact phone.',
    };
    try{const result=JSON.parse(raw);const detail=result?.error?.message??result?.message;if(typeof detail==='string'&&Object.hasOwn(known,detail))message=known[detail];}catch{/* Keep the safe fallback. */}
   }
   if(upstream.status===409){
    try{
     const detail=JSON.parse(raw)?.error?.message;
     if(detail==='Business sales are paused'||detail==='Business sales are paused or unavailable')message=detail;
    }catch{/* Keep the safe fallback. */}
   }
   if(upstream.status===409&&path==='admin/access/staff-invitations'){
    try{
     if(JSON.parse(raw)?.error?.message==='That email already belongs to a Fajify account. Use a dedicated staff email.')
      message='That email already belongs to a Fajify account. Use a dedicated staff email.';
    }catch{/* Keep the safe fallback. */}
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
  // Project a strict status response, including nested fields, never SMTP credentials.
  if(emailSettings){
   const value=JSON.parse(raw);
   if(!value||typeof value.managed!=='boolean'||typeof value.configured!=='boolean'||typeof value.canActivate!=='boolean'||
    !(value.revision===null||typeof value.revision==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.revision))||
    !(value.testedAt===null||typeof value.testedAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.testedAt)))throw Error('Invalid email status');
   function provider(config:unknown){
    if(config===null)return null;
    if(!config||typeof config!=='object')throw Error('Invalid email provider');
    const {region,port,sender}=config as Record<string,unknown>;
    if(typeof region!=='string'||!/^(?:us|eu|ap|sa|ca|me|af|il|mx)-[a-z]+(?:-[a-z]+)?-[1-9][0-9]?$/.test(region)||
     (port!==465&&port!==587&&port!==2465&&port!==2587)||typeof sender!=='string'||sender.length>254||!/^[a-z0-9][a-z0-9._+-]{0,63}@[a-z0-9.-]+$/i.test(sender))throw Error('Invalid email provider');
    return {region,port,sender};
   }
   return Response.json({managed:value.managed,configured:value.configured,revision:value.revision,draft:provider(value.draft),active:provider(value.active),testedAt:value.testedAt,canActivate:value.canActivate},{status:upstream.status,headers:responseHeaders});
  }
  // The Firebase browser bridge must never echo uploaded service credentials, tokens or provider responses.
  if(path==='admin/settings/firebase'){
   const value=JSON.parse(raw);
   if(!value||typeof value.configured!=='boolean'||typeof value.androidConfigured!=='boolean'||typeof value.enabled!=='boolean'||
    !(value.projectId===null||typeof value.projectId==='string'&&/^[a-z][a-z0-9-]{4,29}$/.test(value.projectId))||
    typeof value.revision!=='string'||!(/^(?:empty|environment|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(value.revision)))throw Error('Invalid Firebase settings response');
   return Response.json({configured:value.configured,androidConfigured:value.androidConfigured,enabled:value.enabled,
    projectId:value.projectId,revision:value.revision},{status:upstream.status,headers:responseHeaders});
  }
  if(path==='admin/settings/firebase/test'){
   if(JSON.parse(raw)?.accepted!==true)throw Error('Invalid Firebase test response');
   return Response.json({accepted:true},{status:upstream.status,headers:responseHeaders});
  }
  return Response.json(raw?JSON.parse(raw):null,{status:upstream.status,headers:responseHeaders});
 }catch{return Response.json({message:'The service is currently unavailable. No action has been confirmed.'},{status:503,headers:responseHeaders});}
}
