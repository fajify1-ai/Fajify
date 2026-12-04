import Client from '../../connected/Client';
import {requireIdentity} from '@faji/web-auth/server';
export const dynamic='force-dynamic';
export default async function Page(){await requireIdentity('/login','customer','/business/dashboard');return <Client/>;}
