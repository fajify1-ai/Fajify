import {requireIdentity} from '@faji/web-auth/server';
import type {Identity} from '@faji/web-ui/types';
import Client from '../../connected/Client';
import {requireBusinessRegistrationComplete} from '../../lib/business-registration-access';

export const dynamic='force-dynamic';

export default async function Page(){
 const identity=await requireIdentity('/login','business');
 await requireBusinessRegistrationComplete(identity);
 return <Client identity={identity as Identity} initialTab="Verification"/>;
}
