import Authentication from '../../unified/Authentication';
import {optionalIdentity} from '@faji/web-auth/server';
import {redirect} from 'next/navigation';
export const dynamic='force-dynamic';
export default async function Page(){const identity=await optionalIdentity();if(identity)redirect(identity.accountType==='business'?'https://business.fajify.com/business/dashboard':identity.accountType==='customer'?'/customer#home':'/access-denied');return <Authentication emailEnabled={process.env.FAJI_PUBLIC_EMAIL_ENABLED==='true'} register/>;}
