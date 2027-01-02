import {test,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {NextRequest} from 'next/server';
import {allowedRoute,platformProxy} from '../server';
const original=globalThis.fetch;
const originalIngress=process.env.FAJI_TRUSTED_INGRESS;
const originalWebOrigins=process.env.FAJI_WEB_ORIGINS;
const originalLocalProxyEnv=Object.fromEntries(['FAJI_LOCAL_STAGING_PROXY','FAJI_LOCAL_WEB_ORIGIN'].map(key=>[key,process.env[key]]));
afterEach(()=>{
 globalThis.fetch=original;
 if(originalIngress===undefined)delete process.env.FAJI_TRUSTED_INGRESS;
 else process.env.FAJI_TRUSTED_INGRESS=originalIngress;
 if(originalWebOrigins===undefined)delete process.env.FAJI_WEB_ORIGINS;
 else process.env.FAJI_WEB_ORIGINS=originalWebOrigins;
 for(const [key,value] of Object.entries(originalLocalProxyEnv)){if(value===undefined)delete process.env[key];else process.env[key]=value;}
});
function setup(){process.env.NODE_ENV='test';process.env.FAJI_API_URL='http://127.0.0.1:3001';process.env.FAJI_WEB_ORIGIN='https://customer.test';delete process.env.FAJI_WEB_ORIGINS;delete process.env.FAJI_LOCAL_STAGING_PROXY;delete process.env.FAJI_LOCAL_WEB_ORIGIN;}
function req(path:string,method='GET',origin='https://customer.test',body?:string){return new NextRequest('https://customer.test/api/platform/'+path,{method,headers:{origin,authorization:'Bearer attacker','x-forwarded-for':'attacker',cookie:'private=secret; __Secure-better-auth.session_token=opaque'},body});}
test('contract allowlist isolates merchant, customer and deferred products',()=>{
 for(const path of ['customer/rides','customer/rides/quotes','customer/rides/abc/cancellation','customer/rides/abc/payment-intent']){
  assert.ok(allowedRoute(path,'POST','customer'));
  assert.ok(allowedRoute(path,'POST','unified'));
  assert.equal(allowedRoute(path,'POST','business'),false);
 }
 assert.ok(allowedRoute('discovery/venues','GET','customer'));
 assert.ok(allowedRoute('businesses/abc/branches','POST','business'));
 for(const audience of ['customer','business'] as const){
  for(const path of ['admin/finance','customer/rides/dispatch','customer/integrations/booking-rides','business/onboarding/abc/review','../auth','discovery//venues'])assert.equal(allowedRoute(path,'POST',audience),false,path);
 }
 assert.equal(allowedRoute('businesses/abc/finance','GET','customer'),false);
 assert.equal(allowedRoute('customer/profile','GET','business'),false);
});
test('bridge only forwards session cookies to fixed API and preserves query',async()=>{
 setup();globalThis.fetch=async(input,init)=>{assert.equal(String(input),'http://127.0.0.1:3001/api/v1/discovery/venues?q=test');const headers=new Headers(init?.headers);assert.equal(headers.get('authorization'),null);assert.equal(headers.get('x-forwarded-for'),null);assert.equal(headers.get('cookie'),'__Secure-better-auth.session_token=opaque');assert.equal(init?.redirect,'manual');return Response.json({items:[]},{headers:{'set-cookie':'bad=value'}});};
 const response=await platformProxy(req('discovery/venues?q=test'),'customer');assert.equal(response.status,200);assert.equal(response.headers.get('set-cookie'),null);assert.equal(response.headers.get('cache-control'),'no-store');
});
test('mutations reject untrusted origins and oversized payloads before fetch',async()=>{
 setup();globalThis.fetch=async()=>{throw Error('must not reach API');};
 assert.equal((await platformProxy(req('customer/profile','PATCH','https://evil.test','{}'),'customer')).status,403);
 assert.equal((await platformProxy(req('customer/profile','PATCH',undefined,'x'.repeat(65537)),'customer')).status,413);
});
test('mutations accept only exact explicitly configured web origins and forward the browser origin',async()=>{
 setup();process.env.FAJI_WEB_ORIGINS='https://customer.test,https://fajify.com';
 let requests=0;
 globalThis.fetch=async(input,init)=>{
  requests++;
  assert.equal(String(input),'http://127.0.0.1:3001/api/v1/waitlist/business');
  assert.equal(new Headers(init?.headers).get('origin'),'https://fajify.com');
  return Response.json({accepted:true},{status:201});
 };
 const trusted=new NextRequest('https://fajify.com/api/platform/waitlist/business',{method:'POST',headers:{
  origin:'https://fajify.com','content-type':'application/json'
 },body:'{"businessName":"Cafe One","category":"restaurant_lounge","email":"owner@example.com","whatsapp":"8012345678","consent":true}'});
 assert.equal((await platformProxy(trusted,'unified')).status,201);
 const untrusted=new NextRequest('https://evil.test/api/platform/waitlist/business',{method:'POST',headers:{
  origin:'https://evil.test','content-type':'application/json'
 },body:'{}'});
 assert.equal((await platformProxy(untrusted,'unified')).status,403);
 assert.equal(requests,1);
});
test('local staging mutations forward only from the configured loopback Business origin',async()=>{
 setup();process.env.NODE_ENV='development';process.env.FAJI_API_URL='https://api.fajify.com';process.env.FAJI_WEB_ORIGIN='https://preview.fajify.com';
 process.env.FAJI_WEB_ORIGINS='https://preview.fajify.com';process.env.FAJI_LOCAL_STAGING_PROXY='true';process.env.FAJI_LOCAL_WEB_ORIGIN='http://127.0.0.1:3003';
 let requests=0;
 globalThis.fetch=async(input,init)=>{
  requests++;assert.equal(String(input),'https://api.fajify.com/api/v1/businesses/business-1/branches');
  assert.equal(new Headers(init?.headers).get('origin'),'https://preview.fajify.com');
  return Response.json({id:'branch-1'},{status:201});
 };
 const local=new NextRequest('http://localhost:3003/api/platform/businesses/business-1/branches',{method:'POST',headers:{origin:'http://127.0.0.1:3003','content-type':'application/json'},body:'{}'});
 assert.equal((await platformProxy(local,'business')).status,201);
 const evil=new NextRequest('http://localhost:3000/api/platform/businesses/business-1/branches',{method:'POST',headers:{origin:'https://evil.test','content-type':'application/json'},body:'{}'});
 assert.equal((await platformProxy(evil,'business')).status,403);
 const wrongOrigin=new NextRequest('http://localhost:3003/api/platform/businesses/business-1/branches',{method:'POST',headers:{origin:'http://localhost:3003','content-type':'application/json'},body:'{}'});
 assert.equal((await platformProxy(wrongOrigin,'business')).status,403);
 const wrongHost=new NextRequest('http://evil.test:3003/api/platform/businesses/business-1/branches',{method:'POST',headers:{origin:'http://127.0.0.1:3003','content-type':'application/json'},body:'{}'});
 assert.equal((await platformProxy(wrongHost,'business')).status,403);
 assert.equal(requests,1);
});
test('upstream failures, redirects and permission errors never expose internals',async()=>{
 setup();for(const status of [302,500,401,403]){globalThis.fetch=async()=>new Response('password-private-stack',{status});const result=await platformProxy(req('customer/profile'),'customer');assert.equal(result.status,status>=300&&status<400||status>=500?503:status);assert.ok(!(await result.text()).includes('password-private-stack'));}
});

// One public host combines contract audiences; this never adds Admin/Ride authority.
test('unified bridge accepts both product contracts and preserves server denials',async()=>{
 assert.equal(allowedRoute('customer/profile','GET','unified'),true);
 assert.equal(allowedRoute('businesses/abc/finance','GET','unified'),true);
 for(const path of ['admin/finance','rides','customer/rides/dispatch','business/onboarding/abc/review'])assert.equal(allowedRoute(path,'POST','unified'),false);
 setup();globalThis.fetch=async()=>Response.json({private:'not exposed'},{status:403});
 const response=await platformProxy(req('businesses/abc/finance'),'unified');
 assert.equal(response.status,403);assert.doesNotMatch(await response.text(),/not exposed/);
});
test('waitlist bridge preserves the trusted origin, omits auth cookies and conditionally forwards ingress IP',async()=>{
 setup();
 assert.equal(allowedRoute('waitlist','POST','customer'),true);
 assert.equal(allowedRoute('waitlist','POST','unified'),true);
 assert.equal(allowedRoute('waitlist/business','POST','customer'),true);
 assert.equal(allowedRoute('waitlist/business','POST','unified'),true);
 assert.equal(allowedRoute('waitlist','POST','business'),false);
 assert.equal(allowedRoute('admin/waitlist','GET','unified'),false);
 assert.equal(allowedRoute('admin/waitlist/business','GET','unified'),false);
 process.env.FAJI_TRUSTED_INGRESS='true';
 const visitor=()=>new NextRequest('https://customer.test/api/platform/waitlist',{method:'POST',headers:{
  origin:'https://customer.test','content-type':'application/json','x-faji-client-ip':'203.0.113.8',
  cookie:'__Secure-better-auth.session_token=opaque'
 },body:'{"email":"person@example.com","whatsapp":"8012345678","consent":true}'});
 globalThis.fetch=async(input,init)=>{
  assert.equal(String(input),'http://127.0.0.1:3001/api/v1/waitlist');
  const headers=new Headers(init?.headers);
  assert.equal(headers.get('cookie'),null);
  assert.equal(headers.get('origin'),'https://customer.test');
  assert.equal(headers.get('x-faji-client-ip'),'203.0.113.8');
  return Response.json({accepted:true},{status:201});
 };
 assert.equal((await platformProxy(visitor(),'unified')).status,201);
 const businessVisitor=()=>new NextRequest('https://customer.test/api/platform/waitlist/business',{method:'POST',headers:{
  origin:'https://customer.test','content-type':'application/json','x-faji-client-ip':'203.0.113.9',
  cookie:'__Secure-better-auth.session_token=opaque'
 },body:'{"businessName":"Cafe One","category":"restaurant_lounge","email":"owner@example.com","whatsapp":"8012345678","consent":true}'});
 globalThis.fetch=async(input,init)=>{
  assert.equal(String(input),'http://127.0.0.1:3001/api/v1/waitlist/business');
  const headers=new Headers(init?.headers);
  assert.equal(headers.get('cookie'),null);
  assert.equal(headers.get('origin'),'https://customer.test');
  assert.equal(headers.get('x-faji-client-ip'),'203.0.113.9');
  return Response.json({accepted:true},{status:201});
 };
 assert.equal((await platformProxy(businessVisitor(),'unified')).status,201);
 process.env.FAJI_TRUSTED_INGRESS='false';
 globalThis.fetch=async(_input,init)=>{
  assert.equal(new Headers(init?.headers).get('x-faji-client-ip'),null);
  return Response.json({accepted:true},{status:201});
 };
 assert.equal((await platformProxy(businessVisitor(),'unified')).status,201);
 globalThis.fetch=async()=>new Response('Invalid origin',{status:400});
 const rejected=await platformProxy(visitor(),'unified');
 assert.equal(rejected.status,400);
 assert.equal((await rejected.json()).message,'The request could not be completed. Check your details and try again.');
});
test('waitlist bridge explains API validation failures for customer and business forms',async()=>{
 setup();
 const validations=[
  {path:'waitlist',message:['email must be an email','Enter a valid Nigerian mobile number.']},
  {path:'waitlist/business',message:[
   'businessName must match /\\S/ regular expression',
   'businessName must be longer than or equal to 2 characters',
   'category must be one of the following values: party_event_organizer, restaurant_lounge, event_venue, fun_recreation, other',
   'email must be an email',
   'whatsapp must be longer than or equal to 7 characters',
   'consent must be equal to true'
  ]}
 ];
 for(const validation of validations){
  globalThis.fetch=async()=>Response.json({
   error:{code:'VALIDATION_ERROR',message:validation.message,requestId:'safe-test-id'}
  },{status:400});
  const response=await platformProxy(req(validation.path,'POST','https://customer.test','{}'),'unified');
  assert.equal(response.status,400);
  assert.equal((await response.json()).message,validation.message.join(' '));
 }
});
test('reservation publishing exposes known validation and conflict messages only',async()=>{
 setup();
 const path='businesses/business-1/branches/branch-1/reservation-calendar';
 const cases=[
  {status:400,detail:'Guest limits must fit the seating capacity',message:'Guest limits must fit the seating capacity.'},
  {status:409,detail:'Capacity is below seats already booked or held',message:'Capacity is below seats already booked or held.'},
  {status:400,detail:'unexpected internal error',message:'Check the seating capacity, guest limits, fees and opening hours before publishing.'},
  {status:500,detail:'unexpected internal error',message:'The service is currently unavailable. No action has been confirmed.'},
 ];
 for(const {status,detail,message} of cases){
  globalThis.fetch=async()=>Response.json({error:{message:detail}},{status});
  const response=await platformProxy(req(path,'POST','https://customer.test','{}'),'business');
  assert.equal(response.status,status===500?503:status);
  assert.deepEqual(await response.json(),{message});
 }
});
test('Admin bridge exposes only reviewed admin workflows and preserves the strict allowlist',async()=>{
 for(const [path,method] of [
  ['admin/governance/approvals','GET'],
  ['admin/governance/approvals/history','GET'],
  ['admin/governance/kyc/history','GET'],
  ['admin/governance/approvals/00000000-0000-4000-8000-000000000000','GET'],
  ['business/onboarding/00000000-0000-4000-8000-000000000000/review','POST'],
  ['admin/finance/business-policies','GET'],
  ['admin/finance/businesses/00000000-0000-4000-8000-000000000000/policies','POST'],
  ['admin/finance/simulations','GET'],
  ['admin/finance/payments/00000000-0000-4000-8000-000000000000/simulation','POST'],
  ['admin/operations/overview','GET'],
  ['admin/access/manager','GET'],
  ['admin/access/admins','GET'],
  ['admin/access/grants','POST'],
  ['admin/access/admins/staff-id/status','POST'],
  ['admin/waitlist','GET'],
  ['admin/waitlist/business','GET'],
  ['admin/operations/audit','GET'],
  ['admin/operations/command-audit','GET'],
  ['admin/governance/reviews','GET'],
  ['admin/governance/reviews/00000000-0000-4000-8000-000000000000/moderation','POST'],
  ['admin/governance/restrictions','GET'],
  ['admin/governance/branches/00000000-0000-4000-8000-000000000000/restriction','POST'],
  ['admin/governance/catalogue/00000000-0000-4000-8000-000000000000/restriction','POST'],
  ['admin/support/cases','GET'],
  ['admin/support/cases/00000000-0000-4000-8000-000000000000','GET'],
  ['admin/support/cases/00000000-0000-4000-8000-000000000000/assignment','POST'],
  ['admin/support/cases/00000000-0000-4000-8000-000000000000/messages','POST'],
  ['admin/support/cases/00000000-0000-4000-8000-000000000000/status','POST'],
  ['admin/incidents','GET'],
  ['admin/incidents','POST'],
  ['admin/incidents/00000000-0000-4000-8000-000000000000/status','POST'],
  ['admin/finance/summary','GET'],
  ['admin/reports/overview','GET'],
  ['admin/reports/businesses/00000000-0000-4000-8000-000000000000','GET'],
  ['admin/integrations/consistency','GET'],
  ['admin/integrations/customers/customer_subject-1/activity','GET'],
  ['admin/monitoring/status','GET'],
  ['admin/monitoring/check','POST'],
  ['admin/monitoring/alerts','GET'],
  ['admin/monitoring/alerts/00000000-0000-4000-8000-000000000000/acknowledgement','POST'],
 ] as const)assert.equal(allowedRoute(path,method,'admin'),true,`${method} ${path}`);
 for(const [path,method] of [
  ['admin/finance/payments/00000000-0000-4000-8000-000000000000/provider-recheck','POST'],
  ['admin/finance/refunds/00000000-0000-4000-8000-000000000000/decision','POST'],
  ['admin/accounts/customer_subject-1/suspension','POST'],
  ['admin/accounts/customer_subject-1/memberships','POST'],
  ['admin/finance/operations','GET'],
  ['admin/finance/businesses/00000000-0000-4000-8000-000000000000/settlements','POST'],
  ['admin/finance/jobs/00000000-0000-4000-8000-000000000000/retry','POST'],
  ['admin/ride-payouts/00000000-0000-4000-8000-000000000000/submit','POST'],
  ['admin/ride-tariffs','POST'],
  ['business/onboarding/00000000-0000-4000-8000-000000000000/workspace','GET'],
  ['admin/governance/approvals','POST'],
 ] as const)assert.equal(allowedRoute(path,method,'admin'),false,`${method} ${path}`);
 assert.equal(allowedRoute('admin/finance/simulations','GET','unified'),false);
 assert.equal(allowedRoute('admin/access/grants','POST','unified'),false);
 assert.equal(allowedRoute('admin/access/admins/staff-id/status','POST','unified'),false);
 setup();let target='';
 globalThis.fetch=async(input)=>{target=String(input);return Response.json({items:[],nextOffset:null});};
 const response=await platformProxy(req('admin/finance/simulations?limit=20&offset=0'),'admin');
 assert.equal(response.status,200);
 assert.equal(target,'http://127.0.0.1:3001/api/v1/admin/finance/simulations?limit=20&offset=0');
});

test('customer mark-all forwards PUT and keeps customer and business inboxes separate',async()=>{
 setup();
 const path='customer/notifications/read-all';
 globalThis.fetch=async(input,init)=>{
  assert.equal(String(input),'http://127.0.0.1:3001/api/v1/'+path);
  assert.equal(init?.method,'PUT');
  assert.equal(new Headers(init?.headers).get('cookie'),'__Secure-better-auth.session_token=opaque');
  return Response.json({unread:0});
 };
 const response=await platformProxy(req(path,'PUT',undefined,'{}'),'customer');
 assert.equal(response.status,200);
 assert.deepEqual(await response.json(),{unread:0});
 assert.equal(allowedRoute(path,'POST','customer'),false);
 assert.equal(allowedRoute(path,'PUT','business'),false);
 assert.equal(allowedRoute(path,'PUT','admin'),false);
 assert.equal(allowedRoute('business/onboarding/account/notifications/read-all','PUT','customer'),false);
});

test('pickup credentials and redemption are POST-only and scoped to their respective web experiences',()=>{
 const id='ae5d7bce-c422-4eae-bf45-e68e46c06c11';
 const customer='customer/orders/'+id+'/pickup-code';
 const merchant='businesses/'+id+'/branches/'+id+'/orders/'+id+'/pickup';
 for(const path of [customer,merchant]){
  assert.equal(allowedRoute(path,'GET','unified'),false);
  assert.equal(allowedRoute(path,'POST','unified'),true);
  assert.equal(allowedRoute(path,'POST','admin'),false);
  assert.equal(allowedRoute(path,'POST','business'),path===merchant);
  assert.equal(allowedRoute(path,'POST','customer'),path===customer);
 }
});

test('menu publication and branch cart checkout have separate audiences',()=>{
 const menu='businesses/abc/branches/def/menu';
 const checkout='customer/cart/4/orders';
 assert.ok(allowedRoute(menu,'POST','business'));
 assert.ok(allowedRoute(checkout,'POST','customer'));
 assert.ok(allowedRoute(menu,'POST','unified'));
 assert.ok(allowedRoute(checkout,'POST','unified'));
 assert.ok(!allowedRoute(menu,'POST','customer'));
 assert.ok(!allowedRoute(checkout,'POST','business'));
});

test('public venue cover bridge preserves bounded JPEG bytes without session cookies',async()=>{
 setup();
 process.env.FAJI_TRUSTED_INGRESS='true';
 const path='discovery/venues/ae5d7bce-c422-4eae-bf45-e68e46c06c11/cover';
 const image=new Uint8Array([255,216,1,2,255,217]);
 globalThis.fetch=async(input,init)=>{
  assert.equal(String(input),'http://127.0.0.1:3001/api/v1/'+path);
  const headers=new Headers(init?.headers);
  assert.equal(headers.get('cookie'),null);
  assert.equal(headers.get('x-faji-client-ip'),null);
  return new Response(image,{headers:{'content-type':'image/jpeg','set-cookie':'private=test'}});
 };
 assert.equal(allowedRoute(path,'GET','customer'),true);
 assert.equal(allowedRoute(path,'GET','unified'),true);
 assert.equal(allowedRoute(path,'GET','business'),false);
 const response=await platformProxy(req(path),'customer');
 assert.equal(response.status,200);
 assert.equal(response.headers.get('content-type'),'image/jpeg');
 assert.equal(response.headers.get('set-cookie'),null);
 assert.equal(response.headers.get('cache-control'),'no-store');
 assert.deepEqual(new Uint8Array(await response.arrayBuffer()),image);
 for(const upstream of [()=>new Response('<svg/>',{headers:{'content-type':'image/svg+xml'}}),
  ()=>new Response(new Uint8Array(33001),{headers:{'content-type':'image/jpeg'}})]){
  globalThis.fetch=async()=>upstream();assert.equal((await platformProxy(req(path),'unified')).status,503);
 }
});

test('Business V2 reads existing public venue and ticket inventory projections only',()=>{
 for(const path of ['discovery/venues/example','discovery/venues/example/reviews','discovery/events/example/availability']){
  assert.ok(allowedRoute(path,'GET','business'));
  assert.ok(allowedRoute(path,'GET','customer'));
  assert.ok(allowedRoute(path,'GET','unified'));
  assert.equal(allowedRoute(path,'POST','business'),false);
  assert.equal(allowedRoute(path,'PATCH','business'),false);
 }
 assert.equal(allowedRoute('customer/payments/example','GET','business'),false);
});

test('NIN submission explains safe failures and never echoes confidential validation detail',async()=>{
 setup();const path='business/onboarding/account/kyc/nin';
 for(const [status,detail,expected] of [
  [400,'Use separate NIN slip and selfie images','Use a separate selfie and NIN slip.'],
  [400,'private identity data must not be returned','Check the 11-digit NIN, date of birth and both evidence files. Each file must be complete and no larger than 5 MB.'],
  [409,'NIN evidence is awaiting manual review','Your NIN evidence is already under review. Refresh the page to continue.'],
 ] as const){
  globalThis.fetch=async()=>Response.json({error:{message:detail}},{status});
  const response=await platformProxy(req(path,'POST','https://customer.test','{}'),'unified');
  assert.equal(response.status,status);assert.equal((await response.json()).message,expected);
 }
});

test('two five MiB NIN files fit the dedicated route, while unrelated request limits stay unchanged',async()=>{
 setup();
 const base64=Buffer.alloc(5*1024*1024).toString('base64');
 const body=JSON.stringify({draftRevision:1,nin:'01234567890',dateOfBirth:'1990-01-01',ninSlip:{mime:'application/pdf',base64},selfie:{mime:'image/jpeg',base64}});
 let forwards=0;
 globalThis.fetch=async(_url,init)=>{forwards++;assert.equal(init?.body,body);return Response.json({data:{acceptedForV2:true}});};
 assert.equal((await platformProxy(req('business/onboarding/account/kyc/nin','POST','https://customer.test',body),'unified')).status,200);
 const tooLarge=await platformProxy(req('business/onboarding/account/kyc/nin','POST','https://customer.test',body+' '.repeat(150_000)),'unified');
 assert.equal(tooLarge.status,413);assert.match((await tooLarge.json()).message,/5 MB each/);
 assert.equal((await platformProxy(req('business/onboarding/account/kyc/documents','POST','https://customer.test',body),'unified')).status,413);
 assert.equal(forwards,1);
});

test('ticket bridge exposes only fixed scoped messages and denies unrelated audiences',async()=>{
 setup();
 const caller='customer/paid-holds/ticket-quote',merchant='businesses/abc/branches/def/promo-codes';
 globalThis.fetch=async()=>Response.json({error:{message:'Promo code usage limit reached'}},{status:409});
 let response=await platformProxy(req(caller,'POST','https://customer.test','{}'),'customer');
 assert.equal(response.status,409);assert.deepEqual(await response.json(),{message:'Promo code usage limit reached'});
 response=await platformProxy(req(merchant,'POST','https://customer.test','{}'),'customer');assert.equal(response.status,404);
 globalThis.fetch=async()=>Response.json({error:{message:'private upstream token or guest detail'}},{status:409});
 response=await platformProxy(req(caller,'POST','https://customer.test','{}'),'customer');
 assert.equal(response.status,409);assert.ok(!(await response.text()).includes('private upstream token'));
});

test('finance account bridge relays only reviewed errors on exact merchant routes',async()=>{
 setup();const path='businesses/abc/live-settlement/withdraw';
 globalThis.fetch=async()=>Response.json({error:{message:'Eligible balance changed. Refresh before withdrawing.'}},{status:409});
 let response=await platformProxy(req(path,'POST','https://customer.test','{}'),'business');
 assert.equal(response.status,409);assert.deepEqual(await response.json(),{message:'Eligible balance changed. Refresh before withdrawing.'});
 response=await platformProxy(req(path,'POST','https://customer.test','{}'),'customer');assert.equal(response.status,404);
 globalThis.fetch=async()=>Response.json({error:{message:'sensitive unreviewed provider details'}},{status:409});
 response=await platformProxy(req(path,'POST','https://customer.test','{}'),'business');assert.equal(response.status,409);assert.ok(!(await response.text()).includes('sensitive unreviewed'));
});

test('merchant event public-link bridge is scoped and reports only fixed validation errors',async()=>{
 setup();const path='businesses/abc/branches/def/events/ghi/public-link',lookup='discovery/events/by-slug/lagospoolparty';
 assert.equal(allowedRoute(path,'GET','business'),true);assert.equal(allowedRoute(path,'PATCH','business'),true);
 assert.equal(allowedRoute(path,'PATCH','customer'),false);assert.equal(allowedRoute(path,'PATCH','admin'),false);
 assert.equal(allowedRoute(lookup,'GET','customer'),true);assert.equal(allowedRoute(lookup,'POST','customer'),false);
 globalThis.fetch=async()=>Response.json({error:{message:'This event link is already taken'}},{status:409});
 let response=await platformProxy(req(path,'PATCH','https://customer.test','{"slug":"lagospoolparty"}'),'business');
 assert.equal(response.status,409);assert.deepEqual(await response.json(),{message:'This event link is already taken'});
 response=await platformProxy(req(path,'PATCH','https://customer.test','{}'),'customer');assert.equal(response.status,404);
 globalThis.fetch=async()=>Response.json({error:{message:'private merchant identity'}},{status:409});
 response=await platformProxy(req(path,'PATCH','https://customer.test','{}'),'business');assert.equal(response.status,409);assert.ok(!(await response.text()).includes('private merchant identity'));
});

test('Firebase settings and test routes are Admin-only with exact methods',async()=>{
 setup();
 const routes=[['admin/settings/firebase','GET'],['admin/settings/firebase','POST'],['admin/settings/firebase/test','POST']] as const;
 globalThis.fetch=async()=>{throw Error('Forbidden request reached upstream');};
 for(const [path,method] of routes){
  assert.ok(allowedRoute(path,method,'admin'));
  for(const audience of ['customer','business','unified'] as const){
   assert.equal(allowedRoute(path,method,audience),false);
   assert.equal((await platformProxy(req(path,method,'https://customer.test',method==='POST'?'{}':undefined),audience)).status,404);
  }
 }
 assert.equal(allowedRoute('admin/settings/firebase/test','GET','admin'),false);
 assert.equal(allowedRoute('admin/settings/firebase','DELETE','admin'),false);
 assert.equal((await platformProxy(req('admin/settings/firebase','POST','https://evil.test','{}'),'admin')).status,403);
 assert.equal((await platformProxy(req('admin/settings/firebase','POST','https://customer.test','x'.repeat(65537)),'admin')).status,413);
});

test('Firebase bridge forwards the revision and explicit settings but returns only status fields',async()=>{
 setup();
 const status={configured:true,androidConfigured:true,enabled:false,projectId:'faji-test',revision:'01234567-89ab-4cde-8fab-0123456789ab'};
 const payload={revision:'empty',enabled:false,android:'synthetic android config',service:'synthetic private key'};
 let calls=0;
 globalThis.fetch=async(input,init)=>{
  calls++;
  assert.equal(String(input),'http://127.0.0.1:3001/api/v1/admin/settings/firebase');
  assert.equal(new Headers(init?.headers).get('cookie'),'__Secure-better-auth.session_token=opaque');
  assert.equal(new Headers(init?.headers).get('authorization'),null);
  assert.equal(init?.redirect,'manual');
  if(init?.method==='POST')assert.deepEqual(JSON.parse(String(init.body)),payload);
  return Response.json({...status,service:payload.service,token:'synthetic device token'});
 };
 for(const method of ['GET','POST'] as const){
  const response=await platformProxy(req('admin/settings/firebase',method,'https://customer.test',method==='POST'?JSON.stringify(payload):undefined),'admin');
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.deepEqual(await response.json(),status);
 }
 assert.equal(calls,2);
});

test('Firebase bridge keeps known validation messages and suppresses unexpected secret text',async()=>{
 setup();
 const path='admin/settings/firebase';
 const known='Both files must belong to the same Firebase project.';
 globalThis.fetch=async()=>Response.json({error:{message:known}},{status:400});
 const response=await platformProxy(req(path,'POST','https://customer.test','{}'),'admin');
 assert.deepEqual(await response.json(),{message:known});
 globalThis.fetch=async()=>Response.json({message:'PRIVATE KEY synthetic-secret'},{status:400});
 const unexpected=await platformProxy(req(path,'POST','https://customer.test','{}'),'admin');
 assert.equal(unexpected.status,400);
 assert.ok(!(await unexpected.text()).includes('synthetic-secret'));
 globalThis.fetch=async()=>Response.json({configured:true,androidConfigured:true,enabled:true,projectId:'faji-test',revision:'synthetic-secret'});
 const malformed=await platformProxy(req(path),'admin');
 assert.equal(malformed.status,503);
 assert.ok(!(await malformed.text()).includes('synthetic-secret'));
});

test('Firebase test acceptance does not disclose token or claim device delivery',async()=>{
 setup();
 const path='admin/settings/firebase/test';
 const installation='01234567-89ab-4cde-8fab-0123456789ab';
 globalThis.fetch=async(input,init)=>{
  assert.equal(String(input),'http://127.0.0.1:3001/api/v1/'+path);
  assert.deepEqual(JSON.parse(String(init?.body)),{installation});
  return Response.json({accepted:true,token:'synthetic device token',delivered:true});
 };
 const response=await platformProxy(req(path,'POST','https://customer.test',JSON.stringify({installation})),'admin');
 assert.deepEqual(await response.json(),{accepted:true});
 globalThis.fetch=async()=>Response.json({message:'sensitive provider response'},{status:503});
 const rejected=await platformProxy(req(path,'POST','https://customer.test',JSON.stringify({installation})),'admin');
 assert.equal(rejected.status,503);
 assert.deepEqual(await rejected.json(),{message:'Firebase could not accept the test notification. Check the sender settings and try again.'});
 globalThis.fetch=async()=>Response.json({accepted:false});
 const invalid=await platformProxy(req(path,'POST','https://customer.test',JSON.stringify({installation})),'admin');
 assert.equal(invalid.status,503);
});

test('staff invitation management is only available through the Admin platform bridge',()=>{
 for(const [path,method] of [
  ['admin/access/staff-invitations','GET'],['admin/access/staff-invitations','POST'],
  ['admin/access/staff-invitations/invite-one/revoke','POST']
 ]){
  assert.equal(allowedRoute(path,method,'admin'),true);
  for(const audience of ['business','customer','unified'] as const)assert.equal(allowedRoute(path,method,audience),false);
 }
});
test('staff password reset issuance is isolated to the Admin platform bridge',()=>{
 const path='admin/access/admins/staff-fixture/password-reset';
 assert.equal(allowedRoute(path,'POST','admin'),true);
 for(const audience of ['business','customer','unified'] as const)assert.equal(allowedRoute(path,'POST',audience),false);
});
test('customer and business directories and business activity are private Admin reads',()=>{
 for(const path of ['admin/directory/customers','admin/directory/businesses','admin/directory/businesses/fixture/activity']){
  assert.equal(allowedRoute(path,'GET','admin'),true);
  assert.equal(allowedRoute(path,'POST','admin'),false);
  for(const audience of ['business','customer','unified'] as const)assert.equal(allowedRoute(path,'GET',audience),false);
 }
});
test('the attention summary is a private Admin read',()=>{
 const path='admin/operations/attention';
 assert.equal(allowedRoute(path,'GET','admin'),true);
 assert.equal(allowedRoute(path,'POST','admin'),false);
 for(const audience of ['business','customer','unified'] as const)assert.equal(allowedRoute(path,'GET',audience),false);
});

test('staff suspension and restoration route is private Admin-only',()=>{
 const path='admin/access/admins/staff-fixture/status';
 assert.equal(allowedRoute(path,'POST','admin'),true);
 assert.equal(allowedRoute(path,'GET','admin'),false);
 for(const audience of ['business','customer','unified'] as const)assert.equal(allowedRoute(path,'POST',audience),false);
});

test('business-wide sales pause preview and command are Admin-only',()=>{
 const path='admin/directory/businesses/fixture/suspension';
 for(const method of ['GET','POST']){
  assert.equal(allowedRoute(path,method,'admin'),true);
  for(const audience of ['business','customer','unified'] as const)assert.equal(allowedRoute(path,method,audience),false);
 }
 assert.equal(allowedRoute(path,'DELETE','admin'),false);
});

test('sales-pause conflict exposes only the known safe message',async()=>{
 setup();
 const path='businesses/fixture/branches/fixture/orders';
 globalThis.fetch=async()=>Response.json({error:{message:'Business sales are paused'}},{status:409});
 const response=await platformProxy(req(path,'POST','https://customer.test','{}'),'business');
 assert.equal(response.status,409);
 assert.deepEqual(await response.json(),{message:'Business sales are paused'});
 globalThis.fetch=async()=>Response.json({error:{message:'Business sales are paused: private details'}},{status:409});
 const rejected=await platformProxy(req(path,'POST','https://customer.test','{}'),'business');
 assert.equal(rejected.status,409);
 assert.ok(!(await rejected.text()).includes('private details'));
});

test('Email configuration routes are Admin-only and redact all nested SMTP credentials',async()=>{
 setup();
 const base='admin/settings/email';
 const paths=[[base,'GET'],[base,'POST'],[base+'/test','POST'],[base+'/activation','POST']] as const;
 globalThis.fetch=async()=>{throw Error('Denied request forwarded');};
 for(const [path,method] of paths){
  assert.ok(allowedRoute(path,method,'admin'));
  for(const audience of ['customer','business','unified'] as const){
   assert.equal(allowedRoute(path,method,audience),false);
   assert.equal((await platformProxy(req(path,method,'https://customer.test',method==='POST'?'{}':undefined),audience)).status,404);
  }
 }
 assert.equal((await platformProxy(req(base,'POST','https://evil.test','{}'),'admin')).status,403);
 const clean={region:'eu-north-1',port:2465,sender:'auth@fajify.test'};
 const status={managed:true,configured:true,revision:'01234567-89ab-4cde-8fab-0123456789ab',draft:clean,active:clean,testedAt:'2026-01-01T00:00:00.000Z',canActivate:true};
 globalThis.fetch=async()=>Response.json({...status,username:'secret',password:'secret',active:{...clean,password:'secret'},draft:{...clean,username:'secret'}});
 for(const [path,method] of paths){
  const response=await platformProxy(req(path,method,'https://customer.test',method==='POST'?'{}':undefined),'admin');
  assert.equal(response.status,200);assert.deepEqual(await response.json(),status);
 }
 globalThis.fetch=async()=>Response.json({error:{message:'secret credentials'}},{status:400});
 const failure=await platformProxy(req(base,'POST','https://customer.test','{}'),'admin');
 assert.equal(failure.status,400);assert.doesNotMatch(await failure.text(),/secret credentials/);
});

test('Managed test returns only fixed SES failure categories, never provider response text',async()=>{
 setup();
 globalThis.fetch=async()=>Response.json({error:{code:'SMTP_PERMISSION_DENIED',message:'sensitive-raw-provider-text'}},{status:503});
 const response=await platformProxy(req('admin/settings/email/test','POST','https://customer.test','{}'),'admin');
 assert.equal(response.status,503);assert.deepEqual(await response.json(),{message:'SES denied permission to send. Check the SMTP user SendRawEmail policy.'});
 globalThis.fetch=async()=>Response.json({error:{code:'sensitive-raw-provider-text',message:'sensitive-raw-provider-text'}},{status:503});
 const unknown=await platformProxy(req('admin/settings/email/test','POST','https://customer.test','{}'),'admin');
 assert.equal(unknown.status,503);assert.doesNotMatch(await unknown.text(),/sensitive-raw-provider-text/);
});


test('Business correction conflicts reveal only fixed actionable messages',async()=>{
 setup();
 const id='11111111-1111-4111-8111-111111111111',path='business/onboarding/'+id+'/resubmit';
 globalThis.fetch=async()=>Response.json({error:{message:'Draft changed. Reload before submitting.'}},{status:409});
 const response=await platformProxy(req(path,'POST','https://customer.test','{}'),'business');
 assert.equal(response.status,409);assert.deepEqual(await response.json(),{message:'Your application changed. Reopen it before submitting again.'});
 globalThis.fetch=async()=>Response.json({error:{message:'Draft changed. secret personal details'}},{status:409});
 const unknown=await platformProxy(req(path,'POST','https://customer.test','{}'),'business');
 assert.equal(unknown.status,409);assert.doesNotMatch(await unknown.text(),/secret personal details/);
});


test('large event flyer body fits only the authorized menu route',async()=>{
 setup();const id='ae5d7bce-c422-4eae-bf45-e68e46c06c11',path='businesses/'+id+'/branches/'+id+'/menu';
 const body=JSON.stringify({kind:'event',eventArtwork:'A'.repeat(900000),photo:'A'.repeat(44000)});
 let forwards=0;
 globalThis.fetch=async(_url,init)=>{forwards++;assert.equal(init?.body,body);return Response.json({id});};
 assert.equal((await platformProxy(req(path,'POST','https://customer.test',body),'business')).status,200);
 assert.equal((await platformProxy(req(path,'POST','https://customer.test',body),'customer')).status,404);
 assert.equal((await platformProxy(req(path,'POST','https://untrusted.test',body),'business')).status,403);
 assert.equal((await platformProxy(req(path,'POST','https://customer.test',body+' '.repeat(40000)),'business')).status,413);
 assert.equal((await platformProxy(req('businesses/'+id+'/branches/'+id+'/catalogue','POST','https://customer.test',body),'business')).status,413);
 assert.equal(forwards,1);
});
