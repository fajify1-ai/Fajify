'use client';
import ConnectedRegistration,{type MerchantSession} from '@faji/business-web/connected/ConnectedRegistration';
export default function BusinessRegistration({verificationUser}:{verificationUser?:MerchantSession}={}){return <ConnectedRegistration verificationUser={verificationUser} onExit={()=>location.assign('/business')}/>;}
