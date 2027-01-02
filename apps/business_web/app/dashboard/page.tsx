export const dynamic='force-dynamic';
import {requireIdentity} from '@faji/web-auth/server';
import type {Identity} from '@faji/web-ui/types';
import Client from '../../connected/Client';
import {beginBusinessRegistrationProof,registrationV2Enabled,requireBusinessRegistrationComplete} from '../../lib/business-registration-access';
export default async function Page(){const enabled=registrationV2Enabled(),proof=enabled?beginBusinessRegistrationProof():undefined;const identity=await requireIdentity('/login','business');await requireBusinessRegistrationComplete(identity,true,proof);return <Client registrationV2={enabled} identity={identity as Identity}/>;}
