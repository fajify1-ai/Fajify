import 'server-only';
import {isIP} from 'node:net';
import {NextRequest} from 'next/server';
import {authConfiguration,authCookies,trustedUpstreamOrigin} from './config';
const privateFields=new Set(['token','accessToken','refreshToken','idToken','password']);
function publicResult(value:unknown):unknown{
 if(Array.isArray(value))return value.map(publicResult);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).filter(([key])=>!privateFields.has(key)).map(([key,v])=>[key,publicResult(v)]));
 return value;
}
/** Only a fixed, validated owned upstream; no bearer tokens enter browser JavaScript. */
export async function proxyAuth(request:NextRequest,siteAudience?:'business'|'admin'|'customer'){
 const outgoing=new Headers({'cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff'});
 try{
  const {api,origin}=authConfiguration();
  if(!['GET','POST'].includes(request.method))return new Response(null,{status:405,headers:outgoing});
  const requestOrigin=request.headers.get('origin');
  const upstreamOrigin=trustedUpstreamOrigin(requestOrigin,[origin],api,origin,request.nextUrl.origin);
  if(request.method==='POST'&&!upstreamOrigin)return Response.json({code:'UNTRUSTED_ORIGIN',message:'This site is not authorized to start authentication.'},{status:403,headers:outgoing});
  if(!request.nextUrl.pathname.startsWith('/api/auth/'))return new Response(null,{status:404,headers:outgoing});
  // Preserve the already-deployed admin-only staff invitation/reset boundary.
  // Business V2 uses the same API but must never proxy these privileged routes.
  const authPath=decodeURIComponent(request.nextUrl.pathname).replace(/\/+$/,'');
  const staffInvitation=authPath==='/api/auth/faji/accept-staff-invitation';
  const staffReset=authPath==='/api/auth/faji/complete-staff-password-reset';
  if(siteAudience!=='admin'&&(staffInvitation||staffReset))
   return new Response(null,{status:404,headers:outgoing});

  if(authPath.startsWith('/api/auth/faji/registration-email/')&&(siteAudience!=='business'||request.headers.get('x-faji-auth-audience')!=='business'||process.env.FAJI_BUSINESS_REGISTRATION_V2!=='true'))
   return Response.json({code:'REGISTRATION_UNAVAILABLE',message:'Business registration verification is unavailable.'},{status:403,headers:outgoing});

  const target=new URL(request.nextUrl.pathname+request.nextUrl.search,api);
  if(target.origin!==api.origin)throw Error('Invalid upstream');
  const headers=new Headers();
  for(const name of ['content-type','user-agent']){const value=request.headers.get(name);if(value)headers.set(name,value);}
  const audience=request.headers.get('x-faji-auth-audience');
  if(audience!==null&&(!['customer','business','admin'].includes(audience)||(siteAudience&&audience!==siteAudience)))
   return Response.json({code:'INVALID_AUDIENCE',message:'Choose a supported sign-in page.'},{status:400,headers:outgoing});
  if(audience)headers.set('x-faji-auth-audience',audience);
  else if(siteAudience&&['/api/auth/get-session','/api/auth/sign-up/email','/api/auth/sign-in/email'].includes(authPath))
   headers.set('x-faji-auth-audience',siteAudience);
  if(upstreamOrigin)headers.set('origin',upstreamOrigin);
  const peer=request.headers.get('x-faji-client-ip');if(process.env.FAJI_TRUSTED_INGRESS==='true'&&peer&&isIP(peer))headers.set('x-faji-client-ip',peer);
  headers.set('cookie',authCookies(request.headers.get('cookie')??''));
  const body=request.method==='GET'?undefined:await request.text();
  if(body&&new TextEncoder().encode(body).length>16384)return new Response(null,{status:413,headers:outgoing});
  const response=await fetch(target,{method:request.method,headers,body,redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(8000)});
  if(response.status>=500||response.status>=300&&response.status<400)throw Error('Upstream unavailable');
  const text=await response.text();
  if(text.length>1048576)throw Error('Invalid upstream response');
  const data=text?JSON.parse(text):null;
  for(const cookie of response.headers.getSetCookie()){
   if(!/^(?:__Secure-|__Host-)?better-auth\.[a-zA-Z0-9_.-]+=/.test(cookie)||/;\s*domain=/i.test(cookie))throw Error('Invalid auth cookie');
   if(!/;\s*httponly(?:;|$)/i.test(cookie)||!/;\s*samesite=lax(?:;|$)/i.test(cookie))throw Error('Invalid cookie policy');
   if(origin.startsWith('https:')&&!/;\s*secure(?:;|$)/i.test(cookie))throw Error('Insecure auth cookie');
   outgoing.append('set-cookie',cookie);
  }
  if(staffInvitation&&response.status===409)return Response.json({
   message:'This invitation is no longer available. Ask the Head Administrator for a new link.'
  },{status:409,headers:outgoing});
  if(staffReset&&response.status===409)return Response.json({
   message:'This reset link is no longer available. Ask the Head Administrator for a new link.'
  },{status:409,headers:outgoing});
  if(staffReset&&response.status===400&&data?.error?.message==='Choose a password different from your current password')
   return Response.json({message:'Choose a password different from your current password.'},{status:400,headers:outgoing});
  if(response.status===204)return new Response(null,{status:204,headers:outgoing});
  return Response.json(publicResult(data),{status:response.status,headers:outgoing});
 }catch{
  // Never forward upstream stacks, HTML error pages, response cookies or credentials on failure.
  outgoing.delete('set-cookie');
  return Response.json({code:'AUTH_UNAVAILABLE',message:'Authentication is temporarily unavailable'},{status:503,headers:outgoing});
 }
}
