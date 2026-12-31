"use client";
import {createAuthClient} from 'better-auth/react';
import {twoFactorClient,phoneNumberClient} from 'better-auth/client/plugins';
export const authClient=createAuthClient({plugins:[twoFactorClient(),phoneNumberClient()]});
function isRecord(value:unknown):value is Record<string,unknown>{
 return value!==null&&typeof value==='object'&&!Array.isArray(value);
}
export interface AuthPostResponse extends Record<string,unknown>{
 twoFactorRedirect?:boolean;
 totpURI?:string;
 backupCodes?:string[];
}
function isAuthPostResponse(value:unknown):value is AuthPostResponse{
 return isRecord(value)&&
  (!('twoFactorRedirect'in value)||typeof value.twoFactorRedirect==='boolean')&&
  (!('totpURI'in value)||typeof value.totpURI==='string')&&
  (!('backupCodes'in value)||(Array.isArray(value.backupCodes)&&value.backupCodes.every(code=>typeof code==='string')));
}
export class AuthPostError extends Error {
 constructor(message:string,readonly code?:string){
  super(message);
  this.name='AuthPostError';
 }
}
export async function authPost(path:string,body:Record<string,unknown>,audience?:'customer'|'business'|'admin'):Promise<AuthPostResponse>{
 const headers:Record<string,string>={'content-type':'application/json'};
 if(audience)headers['x-faji-auth-audience']=audience;
 const response=await fetch('/api/auth/'+path,{method:'POST',headers,body:JSON.stringify(body),credentials:'same-origin',cache:'no-store'});
 const text=await response.text();
 let data:unknown;
 try{data=text?JSON.parse(text):null;}catch{data=null;}
 if(!response.ok&&['faji/registration-email/send','faji/registration-email/verify'].includes(path)){
  const nested=isRecord(data)&&isRecord(data.error)?data.error:null;
  const safe=new Set(['Wait 30 seconds before requesting another code.','Too many codes requested. Try again later.','Too many verification attempts. Try again later.','Invalid or expired verification code. Request a new code if needed.','Reauthenticate with password and your enrolled factor','Enter the six-digit verification code.']);
  const detail=nested&&typeof nested.message==='string'?nested.message:undefined;
  // These exact messages are actionable and reveal no provider, credential or OTP details.
  const message=detail&&safe.has(detail)?detail:
   response.status===400?'Invalid verification code':response.status===401||response.status===403?'Sign in again or reauthenticate to continue.':response.status===429?'Too many requests. Please try again later.':path.endsWith('/send')?'We couldn’t send the code. Please try again.':'We couldn’t verify the code. Please try again.';
  throw new AuthPostError(message,nested&&typeof nested.code==='string'?nested.code:undefined);
 }
 if(!response.ok)throw new AuthPostError(
  isRecord(data)&&typeof data.message==='string'?data.message:`Authentication failed (${response.status}). Please try again.`,
  isRecord(data)&&typeof data.code==='string'?data.code:undefined,
 );
 if(response.status===204)return {};
 if(!isAuthPostResponse(data))throw Error('The authentication service returned an invalid response. Please try again.');
 return data;
}
