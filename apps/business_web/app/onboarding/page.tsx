import {requireIdentity} from '@faji/web-auth/server';
import {redirect} from 'next/navigation';
import type {Identity} from '@faji/web-ui/types';
import Client from '../../connected/Client';
import Registration from '../../connected/BusinessRegistrationEntry';
import {businessRegistrationContext,businessRegistrationFees,businessRegistrationNin,businessRegistrationPayout,registrationV2Enabled} from '../../lib/business-registration-access';

export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{entry?:string}>}){
 const identity=await requireIdentity('/login','business');
 if(registrationV2Enabled()){
  const {user,registrationOnly,draft}=await businessRegistrationContext(identity,true);
  if(!user.emailVerified)return <Registration verificationUser={user}/>;
  if(registrationOnly){
   const status=(identity as Identity).accountKyc?.status;
   if(!draft||!status||!['unverified','pending','verified','rejected'].includes(status))throw Error('Registration status unavailable');
   const [bankBootstrap,feeDefaults,ninStatus]=await Promise.all([businessRegistrationPayout(draft),businessRegistrationFees(draft),businessRegistrationNin(draft)]);
   return <Registration identity={identity} verificationUser={user} firstRegistration initialRegistration={{draft,kycStatus:status,...bankBootstrap,feeDefaults,ninStatus}}/>;
  }
  if((!identity.memberships?.length&&(identity.doorEvents?.length||identity.merchantAssignments?.length))||(await searchParams).entry==='login')redirect('/dashboard');
 }
 return <Client registrationV2={process.env.FAJI_BUSINESS_REGISTRATION_V2==='true'} identity={identity as Identity}/>;
}
