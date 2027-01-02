import {redirect} from 'next/navigation';
import {requireIdentity} from '@faji/web-auth/server';
import Rides from '../../connected/Rides';
import {customerRideEnabled} from '../../connected/rideContract';
export const dynamic='force-dynamic';
export default async function Page(){
 if(!customerRideEnabled(process.env.FAJI_CUSTOMER_RIDE_QA))redirect('/customer#comingSoon');
 await requireIdentity('/login?returnTo=%2Fride','customer','https://business.fajify.com/business/dashboard');
 return <Rides/>;
}
