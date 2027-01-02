import {requireIdentity} from '@faji/web-auth/server';
import {redirect} from 'next/navigation';
import type {Identity} from '@faji/web-ui/types';
import Client from '../../connected/Client';
import Registration from '../../connected/BusinessRegistrationEntry';
import {beginBusinessRegistrationProof,businessRegistrationContext,businessRegistrationFees,businessRegistrationNin,businessRegistrationPayout,registrationV2Enabled} from '../../lib/business-registration-access';

export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{entry?:string}>}){
 const enabled=registrationV2Enabled();
 const proof=enabled?beginBusinessRegistrationProof():undefined;
 const identity=await requireIdentity('/login','business');
 if(enabled){
  const {user,registrationOnly,draft}=await businessRegistrationContext(identity,true,proof);
  if(!user.emailVerified)return <Registration verificationUser={user}/>;
  if(registrationOnly){
   const status=(identity as Identity).accountKyc?.status;
   if(!draft||!status||!['unverified','pending','verified','rejected'].includes(status))throw Error('Registration status unavailable');
   const [bankBootstrap,feeDefaults,ninStatus]=await Promise.all([businessRegistrationPayout(draft),businessRegistrationFees(draft),businessRegistrationNin(draft)]);
   return <Registration identity={identity} verificationUser={user} firstRegistration initialRegistration={{draft,kycStatus:status,...bankBootstrap,feeDefaults,ninStatus}}/>;
  }
  // Both fresh server proofs and registration completion are already verified.
  // Render the authorized workspace now; avoid a second RSC navigation and
  // repeating those same checks solely to reach the canonical dashboard URL.
  if((await searchParams).entry==='login')return <Client registrationV2 identity={identity as Identity} canonicalDashboard/>;
  if(!identity.memberships?.length&&(identity.doorEvents?.length||identity.merchantAssignments?.length))redirect('/dashboard');
 }
 return <Client registrationV2={process.env.FAJI_BUSINESS_REGISTRATION_V2==='true'} identity={identity as Identity}/>;
}
