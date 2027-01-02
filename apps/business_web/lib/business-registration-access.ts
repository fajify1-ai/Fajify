import 'server-only';
import {isIP} from 'node:net';
import {headers} from 'next/headers';
import {redirect} from 'next/navigation';
import {authConfiguration,authCookies} from '@faji/web-auth/config';
import type {Identity} from '@faji/web-ui/types';
import type {RegistrationBootstrap,MerchantSession,PayoutAccount,RegistrationFeeDefaults,NinStatus} from '../connected/ConnectedRegistration';

type RegistrationDraft=RegistrationBootstrap['draft'];
type SessionUser=MerchantSession&{accountType:'customer'|'business'|'admin';emailVerified:boolean};
const responseHeaders={'cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff'};
const registrationAuthPaths=new Set([
 '/api/auth/get-session','/api/auth/sign-out','/api/auth/sign-in/email','/api/auth/sign-up/email',
 '/api/auth/two-factor/verify-totp','/api/auth/two-factor/verify-backup-code',
 '/api/auth/faji/registration-email/send','/api/auth/faji/registration-email/verify',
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
type RegistrationIdentity=Pick<Identity,'subject'|'memberships'|'accountKyc'|'doorEvents'|'merchantAssignments'>;
async function readUpstream<T>(path:string,cookie:string):Promise<T>{
 const response=await fetch(new URL(path,authConfiguration().api),{headers:{cookie:authCookies(cookie)},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw Error('Registration status unavailable');
 return await response.json() as T;
}
function validMemberships(identity:RegistrationIdentity){
 if(!Array.isArray(identity.memberships))throw Error('Registration membership status unavailable');
 return identity.memberships.filter(m=>m.resourceType==='business'&&(m.status==='approved'||m.role==='owner'&&['pending','rejected'].includes(m.status)));
}
function validDoorEvents(identity:RegistrationIdentity){
 if(!Array.isArray(identity.doorEvents))return [];
 const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
 return identity.doorEvents.filter(g=>g&&[g.grantId,g.businessId,g.branchId,g.eventId].every(v=>typeof v==='string'&&uuid.test(v))&&Number.isFinite(Date.parse(g.startsAt))&&Date.parse(g.endsAt)>Date.now()&&Date.parse(g.endsAt)>Date.parse(g.startsAt));
}
function validCustomAssignments(identity:RegistrationIdentity){
 if(!Array.isArray(identity.merchantAssignments))return [];
 const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
 return identity.merchantAssignments.filter(g=>g&&[g.grantId,g.businessId,g.branchId].every(x=>typeof x==='string'&&uuid.test(x))&&Array.isArray(g.permissions)&&(g.expiresAt===null||Date.parse(g.expiresAt)>Date.now()));
}
function permitsCustomWork(request:Request,identity:RegistrationIdentity){
 const url=new URL(request.url),grants=validCustomAssignments(identity);
 const match=/^\/api\/platform\/businesses\/([a-f0-9-]{36})\/branches\/([a-f0-9-]{36})\/custom-work\/(bookings|orders|catalogue|events)(?:\/([a-f0-9-]{36})\/(status|name))?$/i.exec(url.pathname);
 if(match){
  const [,business,branch,area,id,action]=match;
  const read=request.method==='GET'&&!id,write=request.method==='PATCH'&&id&&((['bookings','orders'].includes(area)&&action==='status')||(area==='catalogue'&&action==='name'));
  if(!read&&!write)return false;
  return grants.some(g=>g.businessId===business&&g.branchId===branch&&(g.permissions.includes(area+'.manage')||read&&g.permissions.includes(area+'.read')));
 }
 const activity=/^\/api\/platform\/businesses\/([a-f0-9-]{36})\/activity$/i.exec(url.pathname);
 return request.method==='GET'&&!!activity&&grants.some(g=>g.businessId===activity[1]&&g.branchId===url.searchParams.get('branchId')&&g.permissions.includes('activity.read'));
}
async function permitsDoorAdmission(request:Request,identity:RegistrationIdentity){
 if(request.method!=='POST')return false;
 const path=new URL(request.url).pathname,grants=validDoorEvents(identity);
 const match=/^\/api\/platform\/businesses\/([a-f0-9-]{36})\/branches\/([a-f0-9-]{36})\/tickets\/(check-in|redemption)$/i.exec(path);
 if(!match)return false;
 const payload=await request.clone().json().catch(()=>null);
 if(!payload||typeof payload.eventId!=='string')return false;
 return grants.some(g=>g.businessId===match[1].toLowerCase()&&g.branchId===match[2].toLowerCase()&&g.eventId===payload.eventId.toLowerCase()&&Date.parse(g.startsAt)<=Date.now());
}
async function readRegistrationDraft(cookie:string){
 const {data}=await readUpstream<{data:RegistrationDraft}>('/api/v1/business/onboarding/draft/current?newBusiness=true',cookie);
 if(!data||!Number.isInteger(data.revision)||!data.data||!Number.isInteger(data.data.step)||typeof data.data.businessName!=='string'||(data.data.fields!==undefined&&typeof data.data.fields!=='string'))throw Error('Registration draft unavailable');
 return data;
}
async function incompleteRegistration(identity:RegistrationIdentity,cookie:string,loadDraft=false){
 const members=validMemberships(identity);
 if(!members.length){
  if(validDoorEvents(identity).length||validCustomAssignments(identity).length)return {registrationOnly:false};
  return {registrationOnly:true,draft:loadDraft?await readRegistrationDraft(cookie):undefined};
 }
 // A newly submitted first application creates a pending membership before its
 // evidence uploads finish. Do not treat that provisional membership as completion.
 if(members.some(m=>m.status!=='pending')||new Set(members.map(m=>m.resourceId)).size!==1)return {registrationOnly:false};
 const draft=await readRegistrationDraft(cookie);
 return {registrationOnly:draft.resumeApplicationId===members[0].resourceId,draft};
}
/** Start a fresh session proof in parallel with the protected page's identity
 * request. The page still completes requireIdentity first, and both subjects,
 * account audience and email proof must agree before any draft read. */
export function beginBusinessRegistrationProof(){
 return (async()=>{const incoming=await headers();return sessionUser(incoming.get('cookie')??'',incoming.get('x-faji-client-ip'));})().then(user=>({ok:true as const,user}),()=>({ok:false as const}));
}
export async function businessRegistrationContext(identity:RegistrationIdentity,loadDraft=false,proof?:ReturnType<typeof beginBusinessRegistrationProof>):Promise<{user:SessionUser;registrationOnly:boolean;draft?:RegistrationDraft}>{
 const result=proof?await proof:null;
 const user=result?(result.ok?result.user:null):await businessRegistrationUser(identity.subject);
 if(!user||user.id!==identity.subject||user.accountType!=='business')throw Error('Business session verification unavailable');
 if(!user.emailVerified)return {user,registrationOnly:true};
 const incoming=await headers();
 return {user,...await incompleteRegistration(identity,incoming.get('cookie')??'',loadDraft)};
}
export async function businessRegistrationFees(draft:RegistrationDraft):Promise<RegistrationFeeDefaults|undefined>{
 const fields=JSON.parse(draft.data.fields??'{}');
 if(typeof fields.v2!=='string'||JSON.parse(fields.v2).stage!=='fees'||draft.resumeApplicationId)return undefined;
 const incoming=await headers();
 const result=await readUpstream<{data:RegistrationFeeDefaults}>('/api/v1/business/onboarding/fees',incoming.get('cookie')??'');
 if(!result.data)throw Error('Registration fees unavailable');
 return result.data;
}
export async function businessRegistrationNin(draft:RegistrationDraft):Promise<NinStatus|undefined>{
 const fields=JSON.parse(draft.data.fields??'{}');
 const stage=typeof fields.v2==='string'?JSON.parse(fields.v2).stage:null;
 if(!['payout','verify','owner-id','cac','location'].includes(stage)&&!draft.resumeApplicationId)return undefined;
 const incoming=await headers();
 const result=await readUpstream<{data:NinStatus}>('/api/v1/business/onboarding/account/kyc/nin',incoming.get('cookie')??'');
 if(!result.data||typeof result.data.acceptedForV2!=='boolean')throw Error('Identity verification unavailable');
 return result.data;
}
export async function businessRegistrationPayout(draft:RegistrationDraft):Promise<{payoutAccount?:PayoutAccount|null;bankSaved?:boolean}>{
 const fields=JSON.parse(draft.data.fields??'{}');
 const stage=typeof fields.v2==='string'?JSON.parse(fields.v2).stage:null;
 if(!['payout','verify','owner-id','cac','location'].includes(stage)&&!draft.resumeApplicationId)return {};
 const incoming=await headers();
 const result=await readUpstream<{data:PayoutAccount|null}>('/api/v1/business/onboarding/draft/current/payout-account',incoming.get('cookie')??'');
 if(result.data!==null&&(!result.data||result.data.draftRevision!==draft.revision))throw Error('Registration bank details unavailable');
 // After the payout step only the presence of saved evidence is needed.
 // Never serialize the account number into another registration screen.
 return {bankSaved:Boolean(result.data),...(stage==='payout'&&!draft.resumeApplicationId?{payoutAccount:result.data}:{})};
}
export async function businessLandingPath(identity:RegistrationIdentity){
 return registrationV2Enabled()&&(await businessRegistrationContext(identity)).registrationOnly?'/onboarding':'/dashboard';
}
export async function requireBusinessRegistrationComplete(identity:RegistrationIdentity,allowDoorWorkspace=false,proof?:ReturnType<typeof beginBusinessRegistrationProof>){
 if(!registrationV2Enabled())return;
 const context=await businessRegistrationContext(identity,false,proof);
 if(context.registrationOnly)redirect('/onboarding');
 if(!allowDoorWorkspace&&!validMemberships(identity).length&&(validDoorEvents(identity).length||validCustomAssignments(identity).length))redirect('/dashboard');
}
function permitsOnboarding(request:Request){
 const path=new URL(request.url).pathname;
 const method=request.method;
 if(path==='/api/platform/auth/me')return method==='GET';
 if(path==='/api/platform/mapping/web-load')return method==='POST'||method==='GET';
 if(path==='/api/platform/business/onboarding')return method==='POST';
 const base='/api/platform/business/onboarding/';
 if(!path.startsWith(base))return false;
 const rest=path.slice(base.length);
 if(rest==='fees')return method==='GET';
 if(rest==='draft/current')return ['GET','PUT'].includes(method);
 if(rest==='draft/current/payout-account')return ['GET','PUT'].includes(method);
 if(rest==='draft/current/payout-account/banks')return method==='GET';
 if(rest==='draft/current/payout-account/resolve')return method==='POST';
 if(rest==='account/kyc')return method==='GET';
 if(rest==='account/kyc/nin')return ['GET','POST'].includes(method);
 if(rest==='account/kyc/documents'||rest==='location-search')return method==='POST';
 return /^[a-f0-9-]{36}(?:\/verification-documents)?$/i.test(rest)&&(method==='GET'||method==='POST'&&rest.endsWith('/verification-documents'));
}
/** No Business V2 settings or operations can use an unfinished registration cookie.
 * Preserve existing behavior outside this opt-in deployment. Public and anonymous
 * routing still delegates to the existing proxies and their normal backend checks.
 */
export async function registrationAccessRejection(request:Request,kind:'auth'|'platform'):Promise<Response|null>{
 if(!registrationV2Enabled())return null;
 if(kind==='auth'&&registrationAuthPaths.has(new URL(request.url).pathname))return null;
 try{
  const user=await sessionUser(request.headers.get('cookie')??'',request.headers.get('x-faji-client-ip'));
  if(user&&user.accountType!=='business')return Response.json({code:'INVALID_AUDIENCE',message:'Choose a supported sign-in page.'},{status:403,headers:responseHeaders});
  if(user?.accountType==='business'&&user.emailVerified!==true)return Response.json({code:'EMAIL_VERIFICATION_REQUIRED',message:'Verify your email to continue.'},{status:403,headers:responseHeaders});
  // The connected wizard always submits an actual saved revision. Do not let a
  // bare legacy create request manufacture membership through the V2 web proxy.
  if(user?.accountType==='business'&&kind==='platform'&&request.method==='POST'&&new URL(request.url).pathname==='/api/platform/business/onboarding'){
   const draft=await request.clone().json().catch(()=>null);
   if(!Number.isSafeInteger(draft?.draftRevision)||draft.draftRevision<1)return Response.json({code:'REGISTRATION_DRAFT_REQUIRED',message:'Complete your business registration before submitting.'},{status:400,headers:responseHeaders});
  }
  if(user?.accountType==='business'&&(kind==='auth'||new URL(request.url).pathname!=='/api/platform/auth/me')){
   const cookie=request.headers.get('cookie')??'';
   const identity=await readUpstream<RegistrationIdentity&{accountType:string}>('/api/v1/auth/me',cookie);
   if(identity.subject!==user.id||identity.accountType!=='business')throw Error('Business identity mismatch');
   // Door-only accounts may land on a restricted scanner workspace without
   // gaining any ordinary merchant proxy authority. No wildcard route grant.
   if(!validMemberships(identity).length&&(validDoorEvents(identity).length||validCustomAssignments(identity).length)){
    if(kind==='platform'&&(await permitsDoorAdmission(request,identity)||permitsCustomWork(request,identity)))return null;
    return Response.json({code:validCustomAssignments(identity).length?'SCOPED_ACCESS_REQUIRED':'DOOR_SCOPE_REQUIRED',message:validCustomAssignments(identity).length?'Access is limited to your assigned work.':'Access is limited to your assigned event.'},{status:403,headers:responseHeaders});
   }
   if((kind==='auth'||!permitsOnboarding(request))&&(await incompleteRegistration(identity,cookie)).registrationOnly)return Response.json({code:'REGISTRATION_INCOMPLETE',message:'Complete your business registration to continue.'},{status:403,headers:responseHeaders});
  }
  return null;
 }catch{return Response.json({code:'SESSION_UNAVAILABLE',message:'Session verification is temporarily unavailable. Please try again.'},{status:503,headers:responseHeaders});}
}
