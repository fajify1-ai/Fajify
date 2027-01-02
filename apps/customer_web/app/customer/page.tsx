import Client from '../../connected/Client';
import {requireIdentity} from '@faji/web-auth/server';
export const dynamic='force-dynamic';
export default async function Page(){await requireIdentity('/login','customer','https://business.fajify.com/business/dashboard');return <Client rideEnabled={process.env.FAJI_CUSTOMER_RIDE_QA==='1'}/>;}
