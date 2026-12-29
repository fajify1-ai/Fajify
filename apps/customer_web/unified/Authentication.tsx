'use client';
import type {CustomerReturnTo} from './return-to';
import {useState} from 'react';
import {AuthPostError,authPost} from '@faji/web-auth/client';
import {AuthForm} from '@faji/web-auth/form';
import CustomerAuthScreen from '../webapp/screens/CustomerAuthScreen';
import {useBusinessLanguage} from '@faji/business-web/connected/businessLanguage';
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
export default function Authentication({business=false,register=false,returnTo='/customer#home',emailEnabled=false}:{business?:boolean;register?:boolean;returnTo?:CustomerReturnTo;emailEnabled?:boolean}){
 const {tr}=useCustomerLanguage();
 const merchant=useBusinessLanguage();
 const [challenge,setChallenge]=useState(false);
 const destination=business?'/business/dashboard':returnTo;
 async function authenticate(mode:'signin'|'register',form:{email:string;password:string;name?:string;phone?:string;termsAccepted?:boolean;rememberMe?:boolean}){
  const result=await authPost(mode==='register'?'sign-up/email':'sign-in/email',{email:form.email,password:form.password,...(mode==='register'?{name:form.name,phoneNumber:form.phone,accountType:business?'business':'customer',termsAccepted:form.termsAccepted,callbackURL:window.location.origin}:{rememberMe:form.rememberMe===true})},business?'business':'customer').catch(error=>{
   if(!business&&mode==='signin')throw customerSignInError(error);
   throw error;
  });
  if(result.twoFactorRedirect){setChallenge(true);return;}
  window.location.assign(mode==='register'?(business?'/business/onboarding':'/customer#home'):destination);
 }
 if(challenge)return <div className={`auth-design${business?' auth-design-business':''}`}><section className="auth-body"><AuthForm mode="login" initialSecondFactor translate={business?merchant.tr:tr} returnTo={destination} audience={business?'business':'customer'}/></section></div>;
 const recover=()=>location.assign(business?'/business/recover':'/recover');
 return <CustomerAuthScreen onRecovery={recover} onVerifyEmail={emailEnabled?()=>location.assign(business?'/business/verify-email':'/verify-email'):undefined} initialMode={register?'register':'signin'} businessExperience={business} onBack={()=>location.assign(business?'/business':'/')} onComplete={()=>{}} authenticate={authenticate}/>;
}
