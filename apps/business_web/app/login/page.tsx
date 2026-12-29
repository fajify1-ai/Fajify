import {AuthPage} from '../../connected/AuthPage';
export const dynamic='force-dynamic';
export default function Page(){return <AuthPage mode="login" verifyAvailable={process.env.FAJI_PUBLIC_EMAIL_ENABLED==='true'}/>;}
