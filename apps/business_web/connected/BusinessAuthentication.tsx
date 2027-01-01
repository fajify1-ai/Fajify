'use client';

import {useLayoutEffect,useState,useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {authPost} from '@faji/web-auth/client';
import {AuthForm} from '@faji/web-auth/form';
import BusinessAuthScreen from './BusinessAuthScreen';
import {useBusinessLanguage} from './businessLanguage';

export default function BusinessAuthentication({register=false,registrationV2=false}:{register?:boolean;registrationV2?:boolean}={}){
 const merchant=useBusinessLanguage();
 const [challenge,setChallenge]=useState(false);
 const router=useRouter();
 const [handoff,startHandoff]=useTransition();
 useLayoutEffect(()=>{
  if(!registrationV2)return;
  let selected:string|null=null;try{selected=localStorage.getItem('fajify:merchant-theme');}catch{/* Browser storage may be unavailable. */}
  document.documentElement.dataset.merchant=selected==='dark'?'dark':'light';
 },[registrationV2]);
 const destination=registrationV2?'/onboarding?entry=login':'/dashboard';
 async function authenticate(mode:'signin'|'register',form:{email:string;password:string;name?:string;phone?:string;termsAccepted?:boolean;rememberMe?:boolean}){
  const result=await authPost(mode==='register'?'sign-up/email':'sign-in/email',{email:form.email,password:form.password,...(mode==='register'?{name:form.name,phoneNumber:form.phone,accountType:'business',termsAccepted:form.termsAccepted,callbackURL:window.location.origin}:{rememberMe:form.rememberMe===true})},'business');
  if(result.twoFactorRedirect){setChallenge(true);return;}
  if(mode==='signin'){try{sessionStorage.setItem('fajify:business:choose-on-login','1')}catch{/* Browser storage may be unavailable. */}}
  // The response only chooses a destination; the server independently validates
  // identity and email verification before rendering onboarding or workspace.
  const user=result.user;
  const unverifiedBusiness=registrationV2&&mode==='signin'&&user!==null&&typeof user==='object'&&'emailVerified' in user&&user.emailVerified===false;
  if(registrationV2){startHandoff(()=>router.replace(unverifiedBusiness?'/onboarding':destination));return;}
  window.location.assign(mode==='register'?'/onboarding':unverifiedBusiness?'/onboarding':destination);
 }
 if(challenge)return <div className="auth-design auth-design-business"><section className="auth-body"><AuthForm mode="login" initialSecondFactor translate={merchant.tr} returnTo='/dashboard' onAuthenticated={registrationV2?()=>startHandoff(()=>router.replace(destination)):undefined} handoffPending={handoff} audience={'business'}/></section></div>;
 const recover=()=>location.assign('/recover');
 return <BusinessAuthScreen onRecovery={recover} initialMode={register?'register':'signin'} onBack={()=>location.assign('/')} authenticate={authenticate} handoffPending={handoff}/>;
}
