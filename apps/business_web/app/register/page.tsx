import {AuthPage} from '../../connected/AuthPage';
import Registration from '../../connected/BusinessRegistrationEntry';
import {optionalIdentity} from '@faji/web-auth/server';
import {redirect} from 'next/navigation';
export const dynamic='force-dynamic';
export default async function Page(){
 const identity=await optionalIdentity();
 if(identity)redirect(identity.accountType==='business'?'/onboarding':'/access-denied');
 return process.env.FAJI_BUSINESS_REGISTRATION_V2==='true'?<Registration/>:<AuthPage optimized mode="register"/>;
}
