import {AuthPage} from '../../connected/AuthPage';
import {notFound} from 'next/navigation';
export const dynamic='force-dynamic';
export default function Page(){if(process.env.FAJI_PUBLIC_EMAIL_ENABLED!=='true')notFound();return <AuthPage mode="verify"/>;}
