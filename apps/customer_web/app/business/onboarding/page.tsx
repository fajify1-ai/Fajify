import {requireIdentity} from '@faji/web-auth/server';
import type {Identity} from '@faji/web-ui/types';
import Client from '@faji/business-web/connected/client';
import Registration from '../../../unified/BusinessRegistration';
import {businessRegistrationContext,registrationV2Enabled} from '../../../unified/business-registration-access';

export const dynamic='force-dynamic';
export default async function Page(){
 const identity=await requireIdentity('/business/login','business','/customer#home');
 if(registrationV2Enabled()){const {user,registrationOnly}=await businessRegistrationContext(identity);if(!user.emailVerified)return <Registration verificationUser={user}/>;if(registrationOnly)return <Registration identity={identity} verificationUser={user} firstRegistration/>;}
 return <Client registrationV2={process.env.FAJI_BUSINESS_REGISTRATION_V2==='true'} experienceHref="/" identity={identity as Identity}/>;
}
