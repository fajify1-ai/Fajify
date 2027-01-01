import {test,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {NextRequest} from 'next/server';
import {proxyAuth} from '../proxy';
const original=globalThis.fetch;afterEach(()=>{globalThis.fetch=original;process.env.NODE_ENV='test';});
const localProxyEnv=['FAJI_LOCAL_STAGING_PROXY','FAJI_LOCAL_WEB_ORIGIN'];
const originalLocalProxyEnv=Object.fromEntries(localProxyEnv.map(key=>[key,process.env[key]]));
afterEach(()=>{for(const key of localProxyEnv){const value=originalLocalProxyEnv[key];if(value===undefined)delete process.env[key];else process.env[key]=value;}});
function setup(){process.env.FAJI_API_URL='http://127.0.0.1:3001';process.env.FAJI_WEB_ORIGIN='https://app.example.test';process.env.NODE_ENV='test';}
function req(origin='https://app.example.test',body='{}'){return new NextRequest('https://app.example.test/api/auth/sign-in/email',{method:'POST',headers:{origin,'content-type':'application/json',authorization:'Bearer malicious','x-forwarded-for':'attacker',cookie:'other.secret=do-not-forward; __Secure-better-auth.session_token=opaque'},body});}
test('proxy strips nested tokens and forwards only authentication cookies',async()=>{setup();globalThis.fetch=async(input,init)=>{assert.equal(String(input),'http://127.0.0.1:3001/api/auth/sign-in/email');const headers=new Headers(init?.headers);assert.equal(headers.get('cookie'),'__Secure-better-auth.session_token=opaque');assert.equal(headers.get('authorization'),null);assert.equal(headers.get('x-forwarded-for'),null);return Response.json({token:'secret',session:{token:'secret'},sessions:[{token:'secret',id:'id'}]},{headers:{'set-auth-token':'secret','set-cookie':'__Secure-better-auth.session_token=opaque; HttpOnly; Secure; SameSite=Lax; Path=/'}});};const response=await proxyAuth(req());assert.equal(response.status,200);assert.deepEqual(await response.json(),{session:{},sessions:[{id:'id'}]});assert.equal(response.headers.get('set-auth-token'),null);assert.match(response.headers.get('set-cookie')!,/HttpOnly/);});
test('untrusted origin and oversized bodies do not reach the upstream',async()=>{setup();globalThis.fetch=async()=>{throw Error('must not fetch');};assert.equal((await proxyAuth(req('https://evil.test'))).status,403);assert.equal((await proxyAuth(req(undefined,'x'.repeat(17000)))).status,413);});
test('credentials, query strings and non-web upstream protocols are rejected',async()=>{setup();globalThis.fetch=async()=>{throw Error('must not fetch');};for(const url of ['https://user:pass@api.test','https://api.test?secret=1','file:///etc/passwd']){process.env.FAJI_API_URL=url;assert.equal((await proxyAuth(req())).status,503);}});
test('network failures, redirects and upstream errors never expose credentials or cookies',async()=>{setup();for(const response of [new Response('private-password-stack',{status:500,headers:{'set-cookie':'sensitive=1'}}),new Response(null,{status:302,headers:{location:'https://evil.test'}})]){globalThis.fetch=async()=>response;const result=await proxyAuth(req());assert.equal(result.status,503);assert.equal(result.headers.get('set-cookie'),null);assert.ok(!(await result.text()).includes('private-password'));}globalThis.fetch=async()=>{throw Error('secret exception');};assert.equal((await proxyAuth(req())).status,503);});
test('HTTPS host rejects insecure or domain-scoped upstream cookies',async()=>{setup();for(const cookie of ['better-auth.session_token=t; HttpOnly; SameSite=Lax','__Secure-better-auth.session_token=t; HttpOnly; Secure; Domain=example.test']){globalThis.fetch=async()=>Response.json({},{headers:{'set-cookie':cookie}});const result=await proxyAuth(req());assert.equal(result.status,503);assert.equal(result.headers.get('set-cookie'),null);}});
test('trusted staging frontend origin is proxied to the API without trusting the API origin',async()=>{
 process.env.NODE_ENV='production';process.env.FAJI_API_URL='https://api.fajify.com';process.env.FAJI_WEB_ORIGIN='https://preview.fajify.com';
 globalThis.fetch=async(input,init)=>{
  assert.equal(String(input),'https://api.fajify.com/api/auth/sign-up/email');
  assert.equal(new Headers(init?.headers).get('origin'),'https://preview.fajify.com');
  return Response.json({user:{id:'customer-1'}},{headers:{'set-cookie':'__Secure-better-auth.session_token=opaque; HttpOnly; Secure; SameSite=Lax; Path=/'}});
 };
 const request=new NextRequest('https://preview.fajify.com/api/auth/sign-up/email',{method:'POST',headers:{origin:'https://preview.fajify.com','content-type':'application/json'},body:'{}'});
 const response=await proxyAuth(request);
 assert.equal(response.status,200);assert.deepEqual(await response.json(),{user:{id:'customer-1'}});
 globalThis.fetch=async()=>{throw Error('API host is not a trusted browser origin');};
 const apiOrigin=new NextRequest('https://preview.fajify.com/api/auth/sign-up/email',{method:'POST',headers:{origin:'https://api.fajify.com','content-type':'application/json'},body:'{}'});
 const rejected=await proxyAuth(apiOrigin);
 assert.equal(rejected.status,403);
 assert.deepEqual(await rejected.json(),{code:'UNTRUSTED_ORIGIN',message:'This site is not authorized to start authentication.'});
});
test('local staging auth proxy maps only the configured loopback origin to the trusted preview origin',async()=>{
 process.env.NODE_ENV='development';process.env.FAJI_API_URL='https://api.fajify.com';process.env.FAJI_WEB_ORIGIN='https://preview.fajify.com';
 process.env.FAJI_LOCAL_STAGING_PROXY='true';process.env.FAJI_LOCAL_WEB_ORIGIN='http://127.0.0.1:3003';
 globalThis.fetch=async(input,init)=>{
  assert.equal(String(input),'https://api.fajify.com/api/auth/sign-in/email');
  assert.equal(new Headers(init?.headers).get('origin'),'https://preview.fajify.com');
  return Response.json({user:{id:'staging-user'}},{headers:{'set-cookie':'__Secure-better-auth.session_token=opaque; HttpOnly; Secure; SameSite=Lax; Path=/'}});
 };
 const local=new NextRequest('http://localhost:3003/api/auth/sign-in/email',{method:'POST',headers:{origin:'http://127.0.0.1:3003','content-type':'application/json'},body:'{}'});
 const response=await proxyAuth(local);assert.equal(response.status,200);assert.match(response.headers.get('set-cookie')!,/;\s*Secure(?:;|$)/i);
 globalThis.fetch=async()=>{throw Error('untrusted request reached API');};
 const evil=new NextRequest('http://localhost:3003/api/auth/sign-in/email',{method:'POST',headers:{origin:'https://evil.test','content-type':'application/json'},body:'{}'});
 assert.equal((await proxyAuth(evil)).status,403);
 const wrongOrigin=new NextRequest('http://localhost:3003/api/auth/sign-in/email',{method:'POST',headers:{origin:'http://localhost:3003','content-type':'application/json'},body:'{}'});
 assert.equal((await proxyAuth(wrongOrigin)).status,403);
 const wrongHost=new NextRequest('http://evil.test:3003/api/auth/sign-in/email',{method:'POST',headers:{origin:'http://127.0.0.1:3003','content-type':'application/json'},body:'{}'});
 assert.equal((await proxyAuth(wrongHost)).status,403);
});
test('local staging auth proxy stays disabled outside the explicit development staging setup',async()=>{
 process.env.NODE_ENV='production';process.env.FAJI_API_URL='https://api.fajify.com';process.env.FAJI_WEB_ORIGIN='https://preview.fajify.com';
 process.env.FAJI_LOCAL_STAGING_PROXY='true';process.env.FAJI_LOCAL_WEB_ORIGIN='http://localhost:3003';
 globalThis.fetch=async()=>{throw Error('must not fetch');};
 const local=new NextRequest('http://localhost:3003/api/auth/sign-in/email',{method:'POST',headers:{origin:'http://localhost:3003','content-type':'application/json'},body:'{}'});
 assert.equal((await proxyAuth(local)).status,403);
});
test('missing or malformed web origin configuration fails closed as JSON',async()=>{
 setup();process.env.NODE_ENV='production';globalThis.fetch=async()=>{throw Error('must not fetch');};
 for(const value of [undefined,'https://preview.fajify.com/path','http://preview.fajify.com']){
  if(value===undefined)delete process.env.FAJI_WEB_ORIGIN;else process.env.FAJI_WEB_ORIGIN=value;
  const response=await proxyAuth(req());
  assert.equal(response.status,503);
  assert.deepEqual(await response.json(),{code:'AUTH_UNAVAILABLE',message:'Authentication is temporarily unavailable'});
 }
});
test('dedicated web auth proxies reject another audience and scope session retrieval',async()=>{
 setup();
 const signIn=req();
 signIn.headers.set('x-faji-auth-audience','customer');
 globalThis.fetch=async()=>{throw Error('wrong audience reached API');};
 assert.equal((await proxyAuth(signIn,'admin')).status,400);
 assert.equal((await proxyAuth(signIn,'business')).status,400);
 globalThis.fetch=async(_input,init)=>{
  assert.equal(new Headers(init?.headers).get('x-faji-auth-audience'),'admin');
  return Response.json(null);
 };
 const session=new NextRequest('https://app.example.test/api/auth/get-session');
 assert.equal((await proxyAuth(session,'admin')).status,200);
});

test('Business and Rider auth proxies accept their own origin and issue host-only cookies',async()=>{
 setup();
 process.env.NODE_ENV='production';
 process.env.FAJI_API_URL='https://api.fajify.com';
 const business='https://business.fajify.com', rider='https://ride.fajify.com';
 for(const [host,other] of [[business,rider],[rider,business]]){
  process.env.FAJI_WEB_ORIGIN=host;
  let requests=0;
  globalThis.fetch=async(_input,init)=>{
   requests++;
   assert.equal(new Headers(init?.headers).get('origin'),host);
   return Response.json({user:{id:'fixture'}},{headers:{
    'set-cookie':'__Secure-better-auth.session_token=fixture; Path=/; HttpOnly; Secure; SameSite=Lax',
   }});
  };
  const signIn=(origin:string)=>new NextRequest(host+'/api/auth/sign-in/email',{
   method:'POST',headers:{origin,'content-type':'application/json'},body:'{}',
  });
  const audience=host===business?'business':undefined;
  assert.equal((await proxyAuth(signIn(other),audience)).status,403);
  assert.equal(requests,0);
  const response=await proxyAuth(signIn(host),audience);
  assert.equal(response.status,200);
  assert.equal(requests,1);
  const cookies=response.headers.getSetCookie();
  assert.equal(cookies.length,1);
  assert.match(cookies[0],/; Path=\/; HttpOnly; Secure; SameSite=Lax$/);
  assert.doesNotMatch(cookies[0],/;\s*domain=/i);
 }
});

test('admin staff invitation and password-reset endpoints stay unavailable on Business and unified ingress',async()=>{
 setup();let fetches=0;globalThis.fetch=async()=>{fetches++;return Response.json({})};
 for(const name of ['accept-staff-invitation','complete-staff-password-reset'])for(const trailing of ['','/'])for(const audience of ['business',undefined] as const){
  const request=new NextRequest('https://app.example.test/api/auth/faji/'+name+trailing,{method:'POST',headers:{origin:'https://app.example.test','content-type':'application/json'},body:'{}'});
  assert.equal((await proxyAuth(request,audience)).status,404);
 }
 assert.equal(fetches,0);
});

test('staff invitation acceptance is only forwarded by the Admin auth bridge',async()=>{
 setup();
 const request=new NextRequest('https://app.example.test/api/auth/faji/accept-staff-invitation',{
  method:'POST',headers:{origin:'https://app.example.test','content-type':'application/json'},body:'{}'
 });
 let forwarded=0;
 globalThis.fetch=async()=>{
  forwarded++;
  return Response.json({error:{message:'do not expose auth details'}},{status:409});
 };
 assert.equal((await proxyAuth(request)).status,404);
 assert.equal((await proxyAuth(request,'business')).status,404);
 assert.equal(forwarded,0);
 const response=await proxyAuth(request,'admin');
 assert.equal(response.status,409);
 assert.deepEqual(await response.json(),{message:'This invitation is no longer available. Ask the Head Administrator for a new link.'});
 assert.equal(forwarded,1);
});
test('staff password replacement is only forwarded by the Admin auth bridge',async()=>{
 setup();
 const request=new NextRequest('https://app.example.test/api/auth/faji/complete-staff-password-reset',{
  method:'POST',headers:{origin:'https://app.example.test','content-type':'application/json'},body:'{}'
 });
 let calls=0;
 globalThis.fetch=async()=>{
  calls++;
  return Response.json({error:{message:'unexpected upstream detail'}},{status:409});
 };
 assert.equal((await proxyAuth(request)).status,404);
 assert.equal((await proxyAuth(request,'business')).status,404);
 assert.equal(calls,0);
 const response=await proxyAuth(request,'admin');
 assert.equal(response.status,409);
 assert.deepEqual(await response.json(),{message:'This reset link is no longer available. Ask the Head Administrator for a new link.'});
 assert.equal(calls,1);
});

test('standalone Business and Customer bind their audience to a headerless login and reject the other audience before forwarding',async()=>{
 setup();
 for(const audience of ['business','customer'] as const){
  let forwarded=0;
  globalThis.fetch=async(_input,init)=>{
   forwarded++;
   assert.equal(new Headers(init?.headers).get('x-faji-auth-audience'),audience);
   return Response.json({user:{id:'synthetic'}});
  };
  const missing=req();
  assert.equal((await proxyAuth(missing,audience)).status,200);
  assert.equal(forwarded,1);
  const wrong=req();
  wrong.headers.set('x-faji-auth-audience',audience==='business'?'customer':'business');
  assert.equal((await proxyAuth(wrong,audience)).status,400);
  assert.equal(forwarded,1);
 }
});

test('registration OTP routes require explicit Business bridge and audience and existing registration feature gate',async()=>{
 setup();
 const previous=process.env.FAJI_BUSINESS_REGISTRATION_V2;
 try{
  process.env.FAJI_BUSINESS_REGISTRATION_V2='true';
  let forwarded=0;
  globalThis.fetch=async()=>{forwarded++;return Response.json({})};
  const make=(audience?:string)=>new NextRequest('https://app.example.test/api/auth/faji/registration-email/send',{method:'POST',headers:{origin:'https://app.example.test','content-type':'application/json',...(audience?{'x-faji-auth-audience':audience}:{})},body:'{}'});
  for(const audience of ['customer','admin',undefined] as const)assert.equal((await proxyAuth(make('business'),audience)).status,403);
  assert.equal((await proxyAuth(make(),'business')).status,403);
  assert.equal((await proxyAuth(make('business'),'business')).status,200);
  assert.equal(forwarded,1);
  process.env.FAJI_BUSINESS_REGISTRATION_V2='false';
  assert.equal((await proxyAuth(make('business'),'business')).status,403);
  assert.equal(forwarded,1);
 }finally{if(previous===undefined)delete process.env.FAJI_BUSINESS_REGISTRATION_V2;else process.env.FAJI_BUSINESS_REGISTRATION_V2=previous;}
});
