export const dynamic='force-dynamic';
import {requireIdentity} from '@faji/web-auth/server';
import LocalizedSecurity from '../../connected/LocalizedSecurity';
import {AuthShell} from '../../connected/AuthPage';
export default async function Page(){await requireIdentity('/login','business');return <AuthShell backHref="/dashboard"><LocalizedSecurity/></AuthShell>;}
