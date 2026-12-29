import BusinessWelcome from '../connected/BusinessWelcome';
import {optionalIdentity} from '@faji/web-auth/server';
import {redirect} from 'next/navigation';
export const dynamic='force-dynamic';
export default async function Page(){const identity=await optionalIdentity();if(identity)redirect(identity.accountType==='business'?'/dashboard':'/access-denied');return <BusinessWelcome/>;}
