export const dynamic='force-dynamic';
import {requireIdentity} from '@faji/web-auth/server';
import {redirect} from 'next/navigation';
export default async function Page(){await requireIdentity('/login','business');redirect('/dashboard?tab=Password%20and%20security');}
