'use client';
import {useRouter} from 'next/navigation';
import {startTransition} from 'react';
import ConnectedRegistration,{type MerchantSession,type RegistrationBootstrap} from './ConnectedRegistration';
import Client from './Client';
import type {Identity} from '@faji/web-ui/types';
import BusinessAuthPending from './BusinessAuthPending';
export default function BusinessRegistration({verificationUser,identity,firstRegistration=false,initialRegistration}:{verificationUser?:MerchantSession;identity?:Identity;firstRegistration?:boolean;initialRegistration?:RegistrationBootstrap}={}){
 const router=useRouter();
 function signedOut(){startTransition(()=>{router.replace('/login');router.refresh();});}
 return <ConnectedRegistration loginHref="/login" dashboardHref="/dashboard" identity={identity} verificationUser={verificationUser} firstRegistration={firstRegistration} initialRegistration={initialRegistration} pending={<BusinessAuthPending onboarding={firstRegistration}/>} legacy={identity?()=> <Client registrationV2 identity={identity} firstRegistration/>:undefined} onSignedOut={signedOut} onExit={()=>location.assign('/')}/>;
}
