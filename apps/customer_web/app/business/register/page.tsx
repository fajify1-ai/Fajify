import Registration from '../../../unified/BusinessRegistration';
import Authentication from '../../../unified/Authentication';
import {optionalIdentity} from '@faji/web-auth/server';
import {redirect} from 'next/navigation';
export const dynamic='force-dynamic';
export default async function Page(){const identity=await optionalIdentity();if(identity)redirect(identity.accountType==='business'?'/business/onboarding':identity.accountType==='customer'?'/customer#home':'/access-denied');return process.env.FAJI_BUSINESS_REGISTRATION_V2==='true'?<Registration/>:<Authentication business register/>;}
