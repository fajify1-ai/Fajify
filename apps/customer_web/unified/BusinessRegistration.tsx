'use client';
import ConnectedRegistration,{type MerchantSession,type RegistrationBootstrap} from '@faji/business-web/connected/ConnectedRegistration';
import Client from '@faji/business-web/connected/client';
import type {Identity} from '@faji/web-ui/types';
import BusinessAuthPending from './BusinessAuthPending';
export default function BusinessRegistration({verificationUser,identity,firstRegistration=false,initialRegistration}:{verificationUser?:MerchantSession;identity?:Identity;firstRegistration?:boolean;initialRegistration?:RegistrationBootstrap}={}){
 return <ConnectedRegistration identity={identity} verificationUser={verificationUser} firstRegistration={firstRegistration} initialRegistration={initialRegistration} pending={<BusinessAuthPending onboarding={firstRegistration}/>} legacy={identity?()=> <Client registrationV2 experienceHref="/" identity={identity} firstRegistration/>:undefined} onExit={()=>location.assign('/business')}/>;
}
