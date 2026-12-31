'use client';
import type {CustomerReturnTo} from './return-to';
import {useLayoutEffect,useState,useTransition} from 'react';
import {useRouter} from 'next/navigation';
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
export default function Authentication({business=false,register=false,registrationV2=false,returnTo='/customer#home'}:{business?:boolean;register?:boolean;registrationV2?:boolean;returnTo?:CustomerReturnTo}){
 const {tr}=useCustomerLanguage();
 const merchant=useBusinessLanguage();
 const [challenge,setChallenge]=useState(false);
 const router=useRouter();
 const [handoff,startHandoff]=useTransition();
 useLayoutEffect(()=>{
  if(!business||!registrationV2)return;
  let selected:string|null=null;try{selected=localStorage.getItem('fajify:merchant-theme');}catch{}
  document.documentElement.dataset.merchant=selected==='dark'?'dark':'light';
 },[business,registrationV2]);
 const destination=business?(registrationV2?'/business/onboarding?entry=login':'/business/dashboard'):returnTo;
 async function authenticate(mode:'signin'|'register',form:{email:string;password:string;name?:string;phone?:string;termsAccepted?:boolean;rememberMe?:boolean}){
  const result=await authPost(mode==='register'?'sign-up/email':'sign-in/email',{email:form.email,password:form.password,...(mode==='register'?{name:form.name,phoneNumber:form.phone,accountType:business?'business':'customer',termsAccepted:form.termsAccepted,callbackURL:window.location.origin}:{rememberMe:form.rememberMe===true})},business?'business':'customer').catch(error=>{
   if(!business&&mode==='signin')throw customerSignInError(error);
   throw error;
  });
  if(result.twoFactorRedirect){setChallenge(true);return;}
  if(business&&mode==='signin'){try{sessionStorage.setItem('fajify:business:choose-on-login','1')}catch{/* Optional storage may be unavailable. */}}
  // The response only chooses a destination; the server independently validates
  // identity and email verification before rendering onboarding or workspace.
  const user=result.user;
  const unverifiedBusiness=business&&registrationV2&&mode==='signin'&&user!==null&&typeof user==='object'&&'emailVerified' in user&&user.emailVerified===false;
  if(business&&registrationV2){startHandoff(()=>router.replace(unverifiedBusiness?'/business/onboarding':destination));return;}
  window.location.assign(mode==='register'?(business?'/business/onboarding':'/customer#home'):unverifiedBusiness?'/business/onboarding':destination);
 }
 if(challenge)return <div className={`auth-design${business?' auth-design-business':''}`}><section className="auth-body"><AuthForm mode="login" initialSecondFactor translate={business?merchant.tr:tr} returnTo={business?'/business/dashboard':destination as CustomerReturnTo} onAuthenticated={business&&registrationV2?()=>startHandoff(()=>router.replace(destination)):undefined} handoffPending={handoff} audience={business?'business':'customer'}/></section></div>;
 const recover=()=>location.assign(business?'/business/recover':'/recover');
 return <CustomerAuthScreen onRecovery={recover} initialMode={register?'register':'signin'} businessExperience={business} onBack={()=>location.assign(business?'/business':'/')} onComplete={()=>{}} authenticate={authenticate} handoffPending={handoff}/>;
}
