export const dynamic='force-dynamic';
import {requireIdentity} from '@faji/web-auth/server';
import Client from '../../connected/Client';
export default async function Page(){await requireIdentity('/login','customer','https://business.fajify.com/business/dashboard');return <Client initial="profile"/>;}
