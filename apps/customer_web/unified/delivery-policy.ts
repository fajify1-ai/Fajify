/** SMS remains deferred; public email is enabled explicitly only after acceptance. */
export function publicEmailEnabled(){return process.env.FAJI_PUBLIC_EMAIL_ENABLED==='true';}
export function requiresDeferredDelivery(pathname:string,emailEnabled=publicEmailEnabled()){
 let path:string;try{path=decodeURIComponent(pathname).replace(/\/+$/,'');}catch{return true;}
 if(/\/api\/auth\/(?:phone-number\/|two-factor\/(?:send-otp|verify-otp)$|change-email$)/.test(path))return true;
 return !emailEnabled&&/\/api\/auth\/(?:request-password-reset|reset-password)$/.test(path);
}
