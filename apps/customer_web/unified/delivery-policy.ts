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
