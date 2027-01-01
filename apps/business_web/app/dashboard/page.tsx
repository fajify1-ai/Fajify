export const dynamic='force-dynamic';
import {requireIdentity} from '@faji/web-auth/server';
import type {Identity} from '@faji/web-ui/types';
import Client from '../../connected/Client';
import {requireBusinessRegistrationComplete} from '../../lib/business-registration-access';
export default async function Page(){const identity=await requireIdentity('/login','business');await requireBusinessRegistrationComplete(identity,true);return <Client registrationV2={process.env.FAJI_BUSINESS_REGISTRATION_V2==='true'} identity={identity as Identity}/>;}
