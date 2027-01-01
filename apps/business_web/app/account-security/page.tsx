export const dynamic='force-dynamic';
import {requireIdentity} from '@faji/web-auth/server';
import {redirect} from 'next/navigation';
import {requireBusinessRegistrationComplete} from '../../lib/business-registration-access';
export default async function Page(){const user=await requireIdentity('/login','business');await requireBusinessRegistrationComplete(user);redirect('/dashboard?tab=Password%20and%20security');}
