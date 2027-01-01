export const dynamic='force-dynamic';
import {requireIdentity} from '@faji/web-auth/server';
import {redirect} from 'next/navigation';
import LocalizedSecurity from '../../unified/LocalizedSecurity';
import {AuthShell} from '../../connected/AuthPage';
import {BUSINESS_ACCOUNT_SECURITY_URL,BUSINESS_DASHBOARD_URL} from '../../unified/business-redirect';
export default async function Page({searchParams}:{searchParams:Promise<{experience?:string}>}){
 if((await searchParams).experience==='business')redirect(BUSINESS_ACCOUNT_SECURITY_URL);
 await requireIdentity('/login','customer',BUSINESS_DASHBOARD_URL);
 return <AuthShell><LocalizedSecurity emailEnabled={process.env.FAJI_PUBLIC_EMAIL_ENABLED==='true'}/></AuthShell>;
}
