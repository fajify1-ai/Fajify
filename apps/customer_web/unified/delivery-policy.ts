/** Public delivery workflows are deferred; TOTP and recovery codes remain active. */
export function requiresDeferredDelivery(pathname:string){
 let path:string;try{path=decodeURIComponent(pathname).replace(/\/+$/,'');}catch{return true;}
 return /\/api\/auth\/(?:phone-number\/|two-factor\/(?:send-otp|verify-otp)$|(?:request-password-reset|reset-password|change-email)$)/.test(path);
}
/** Narrow opt-in for Business onboarding only: never resume general phone login or recovery. */
export async function permitsBusinessRegistrationOtp(request:Request,enabled:boolean){
 if(!enabled||request.method!=='POST'||request.headers.get('x-faji-auth-audience')!=='business')return false;
 const path=new URL(request.url).pathname;
 if(!['/api/auth/phone-number/send-otp','/api/auth/phone-number/verify'].includes(path))return false;
 try{
  const data=await request.clone().json();
  return data?.updatePhoneNumber===true&&typeof data.phoneNumber==='string'&&/^\+[1-9][0-9]{6,14}$/.test(data.phoneNumber)&&
   (path.endsWith('/send-otp')||data.disableSession===true&&typeof data.code==='string'&&/^\d{6}$/.test(data.code));
 }catch{return false;}
}
