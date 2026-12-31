import BusinessWelcome from '@faji/business-web/connected/welcome';
import {optionalIdentity} from '@faji/web-auth/server';
import {redirect} from 'next/navigation';
import {businessLandingPath} from '../../unified/business-registration-access';
export const dynamic='force-dynamic';
export default async function Page(){const identity=await optionalIdentity();if(identity)redirect(identity.accountType==='business'?await businessLandingPath(identity.subject):identity.accountType==='customer'?'/customer#home':'/access-denied');return <BusinessWelcome unified/>;}
