/** Public delivery workflows are deferred; TOTP and recovery codes remain active. */
export function requiresDeferredDelivery(pathname:string){
 let path:string;try{path=decodeURIComponent(pathname).replace(/\/+$/,'');}catch{return true;}
 return /\/api\/auth\/(?:phone-number\/|faji\/registration-email\/|two-factor\/(?:send-otp|verify-otp)$|(?:request-password-reset|reset-password|change-email)$)/.test(path);
}
/** Narrow opt-in for Business onboarding only: never resume SMS, password recovery or other email operations. */
export async function permitsBusinessRegistrationOtp(request:Request,enabled:boolean){
 if(!enabled||request.method!=='POST'||request.headers.get('x-faji-auth-audience')!=='business')return false;
 const path=new URL(request.url).pathname;
 if(!['/api/auth/faji/registration-email/send','/api/auth/faji/registration-email/verify'].includes(path)||new URL(request.url).search)return false;
 try{
  const raw=await request.clone().text();
  if(raw.length>1024)return false;
  const data=JSON.parse(raw);
  if(!data||typeof data!=='object'||Array.isArray(data))return false;
  const keys=Object.keys(data);
  return path.endsWith('/send')?keys.length===0:keys.length===1&&keys[0]==='code'&&typeof data.code==='string'&&/^\d{6}$/.test(data.code);
 }catch{return false;}
}

/** Existing email reset only, on the approved Business runtime. Never accept an arbitrary
 * caller-supplied callback, query token, arbitrary fields or another audience. */
export async function permitsBusinessPasswordRecovery(request:Request,enabled:boolean,webOrigin:string|undefined){
 if(!enabled||!webOrigin||request.method!=='POST'||request.headers.get('x-faji-auth-audience')!=='business')return false;
 try{
  const origin=new URL(webOrigin);
  if(origin.pathname!=='/'||origin.search||origin.hash||origin.username||origin.password||!['https:','http:'].includes(origin.protocol))return false;
  const url=new URL(request.url),path=url.pathname;
  if(!['/api/auth/request-password-reset','/api/auth/reset-password'].includes(path)||url.search)return false;
  const raw=await request.clone().text();
  if(raw.length>1024)return false;
  const data=JSON.parse(raw);
  if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).length!==2)return false;
  if(path.endsWith('/request-password-reset'))return typeof data.email==='string'&&data.email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)&&data.redirectTo===origin.origin+'/business/recover';
  return typeof data.token==='string'&&/^[A-Za-z0-9_-]{24}$/.test(data.token)&&typeof data.newPassword==='string'&&data.newPassword.length>=12&&data.newPassword.length<=128;
 }catch{return false;}
}
