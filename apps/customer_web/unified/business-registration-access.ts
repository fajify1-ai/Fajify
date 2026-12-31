import 'server-only';
import {isIP} from 'node:net';
import {headers} from 'next/headers';
import {redirect} from 'next/navigation';
import {authConfiguration,authCookies} from '@faji/web-auth/config';
import type {MerchantSession} from '@faji/business-web/connected/ConnectedRegistration';

type SessionUser=MerchantSession&{accountType:'customer'|'business'|'admin';emailVerified:boolean};
const responseHeaders={'cache-control':'no-store','x-content-type-options':'nosniff'};
const registrationAuthPaths=new Set([
 '/api/auth/get-session','/api/auth/sign-out','/api/auth/sign-in/email','/api/auth/sign-up/email',
 '/api/auth/two-factor/verify-totp','/api/auth/two-factor/verify-backup-code',
 '/api/auth/faji/step-up','/api/auth/faji/registration-email/send','/api/auth/faji/registration-email/verify',
]);
export function registrationV2Enabled(){return process.env.FAJI_BUSINESS_REGISTRATION_V2==='true';}
async function sessionUser(cookie:string,clientIp:string|null):Promise<SessionUser|null>{
 const safe=authCookies(cookie);
 if(!safe)return null;
 const {api}=authConfiguration();
 const upstreamHeaders:Record<string,string>={cookie:safe};
 if(process.env.FAJI_TRUSTED_INGRESS==='true'&&clientIp&&isIP(clientIp))upstreamHeaders['x-faji-client-ip']=clientIp;
 const response=await fetch(new URL('/api/auth/get-session',api),{headers:upstreamHeaders,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
 if(response.status===401||response.status===403)return null;
 if(!response.ok)throw Error('Session verification unavailable');
 const data=await response.json();
 if(data===null)return null;
 const user=data?.user,session=data?.session;
 if(!user||typeof user.id!=='string'||typeof user.name!=='string'||typeof user.email!=='string'||typeof user.emailVerified!=='boolean'||!['customer','business','admin'].includes(user.accountType)||session?.userId!==user.id)throw Error('Invalid session verification response');
 return {id:user.id,name:user.name,email:user.email,accountType:user.accountType,emailVerified:user.emailVerified,
  registrationPhone:typeof user.registrationPhone==='string'?user.registrationPhone:null,
  phoneNumber:typeof user.phoneNumber==='string'?user.phoneNumber:null,phoneNumberVerified:user.phoneNumberVerified===true};
}
/** The protected page already validates auth/me; bind email proof to that same subject. */
export async function businessRegistrationUser(subject:string):Promise<SessionUser>{
 const incoming=await headers();
 const user=await sessionUser(incoming.get('cookie')??'',incoming.get('x-faji-client-ip'));
 if(!user||user.id!==subject||user.accountType!=='business')throw Error('Business session verification unavailable');
 return user;
}
export async function businessLandingPath(subject:string){
 return registrationV2Enabled()&&!(await businessRegistrationUser(subject)).emailVerified?'/business/onboarding':'/business/dashboard';
}
export async function requireBusinessEmailVerified(subject:string){
 if(registrationV2Enabled()&&!(await businessRegistrationUser(subject)).emailVerified)redirect('/business/onboarding');
}
/** No Business V2 settings or operations can use an unfinished registration cookie.
 * Preserve existing behavior outside this opt-in deployment. Public and anonymous
 * routing still delegates to the existing proxies and their normal backend checks.
 */
export async function registrationAccessRejection(request:Request,kind:'auth'|'platform'):Promise<Response|null>{
 if(!registrationV2Enabled())return null;
 if(kind==='auth'&&registrationAuthPaths.has(new URL(request.url).pathname))return null;
 if(kind==='platform'&&['/api/platform/waitlist','/api/platform/waitlist/business'].includes(new URL(request.url).pathname))return null;
 try{
  const user=await sessionUser(request.headers.get('cookie')??'',request.headers.get('x-faji-client-ip'));
  if(user?.accountType==='business'&&user.emailVerified!==true)return Response.json({code:'EMAIL_VERIFICATION_REQUIRED',message:'Verify your email to continue.'},{status:403,headers:responseHeaders});
  return null;
 }catch{return Response.json({code:'SESSION_UNAVAILABLE',message:'Session verification is temporarily unavailable. Please try again.'},{status:503,headers:responseHeaders});}
}
