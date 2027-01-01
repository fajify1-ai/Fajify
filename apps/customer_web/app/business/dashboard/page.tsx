export const dynamic='force-dynamic';
import {requireIdentity} from '@faji/web-auth/server';
import type {Identity} from '@faji/web-ui/types';
import Client from '@faji/business-web/connected/client';
import {requireBusinessRegistrationComplete} from '../../../unified/business-registration-access';
export default async function Page(){const identity=await requireIdentity('/business/login','business','/customer#home');await requireBusinessRegistrationComplete(identity,true);return <Client registrationV2={process.env.FAJI_BUSINESS_REGISTRATION_V2==='true'} experienceHref="/" identity={identity as Identity}/>;}
