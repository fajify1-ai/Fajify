export const dynamic="force-dynamic";
import DemoFlow from '@faji/web-ui/demo';
import {requireIdentity} from '@faji/web-auth/server';
import {registrationV2Enabled,requireBusinessRegistrationComplete} from '../../../unified/business-registration-access';
export default async function Page(){if(registrationV2Enabled()){const identity=await requireIdentity('/business/login','business','/customer#home');await requireBusinessRegistrationComplete(identity);}return <DemoFlow kind='payout'/>;}
