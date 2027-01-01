'use client';
import type {CustomerReturnTo} from './return-to';
import {useState} from 'react';
import {AuthPostError,authPost} from '@faji/web-auth/client';
import {AuthForm} from '@faji/web-auth/form';
import CustomerAuthScreen from '../webapp/screens/CustomerAuthScreen';
import {useCustomerLanguage} from '../webapp/store/customerLanguage';
const credentialErrorCodes=new Set(['INVALID_EMAIL_OR_PASSWORD','INVALID_PASSWORD','USER_NOT_FOUND']);
function customerSignInError(error:unknown){
 if(error instanceof AuthPostError){
  if((error.code&&credentialErrorCodes.has(error.code))||/^invalid email or password[.!]?$/i.test(error.message.trim())){
   return new Error('Invalid email or password.');
  }
  if(error.code==='AUTH_UNAVAILABLE')return new Error('Sign-in unavailable. Please retry.');
 }
 return error;
}
export default function Authentication({register=false,returnTo='/customer#home',emailEnabled=false}:{register?:boolean;returnTo?:CustomerReturnTo;emailEnabled?:boolean}){
 const {tr}=useCustomerLanguage();
 const [challenge,setChallenge]=useState(false);
 const destination=returnTo;
 async function authenticate(mode:'signin'|'register',form:{email:string;password:string;name?:string;phone?:string;termsAccepted?:boolean;rememberMe?:boolean}){
  const result=await authPost(mode==='register'?'sign-up/email':'sign-in/email',{email:form.email,password:form.password,...(mode==='register'?{name:form.name,phoneNumber:form.phone,accountType:'customer',termsAccepted:form.termsAccepted,callbackURL:window.location.origin}:{rememberMe:form.rememberMe===true})},'customer').catch(error=>{
   if(mode==='signin')throw customerSignInError(error);
   throw error;
  });
  if(result.twoFactorRedirect){setChallenge(true);return;}
  window.location.assign(mode==='register'?'/customer#home':destination);
 }
 if(challenge)return <div className="auth-design"><section className="auth-body"><AuthForm mode="login" initialSecondFactor translate={tr} returnTo={destination} audience={'customer'}/></section></div>;
 const recover=()=>location.assign('/recover');
 return <CustomerAuthScreen onRecovery={recover} onVerifyEmail={emailEnabled?()=>location.assign('/verify-email'):undefined} initialMode={register?'register':'signin'} onBack={()=>location.assign('/')} onComplete={()=>{}} authenticate={authenticate}/>;
}
