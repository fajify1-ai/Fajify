import {requireIdentity} from '@faji/web-auth/server';
import Rides from '../../connected/Rides';
export const dynamic='force-dynamic';
export default async function Page(){
 await requireIdentity('/login?returnTo=%2Fride','customer','/business/dashboard');
 return <Rides/>;
}
