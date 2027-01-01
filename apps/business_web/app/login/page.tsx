import Authentication from '../../connected/BusinessAuthentication';
import {optionalIdentity} from '@faji/web-auth/server';
import {redirect} from 'next/navigation';
import {businessLandingPath,registrationV2Enabled} from '../../lib/business-registration-access';
export const dynamic='force-dynamic';
export default async function Page(){const identity=await optionalIdentity();if(identity)redirect(identity.accountType==='business'?await businessLandingPath(identity):'/access-denied');return <Authentication registrationV2={registrationV2Enabled()}/>;}
