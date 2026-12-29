export const dynamic='force-dynamic';
import {requireIdentity} from '@faji/web-auth/server';
import LocalizedSecurity from '../../unified/LocalizedSecurity';
import {AuthShell} from '../../connected/AuthPage';
export default async function Page({searchParams}:{searchParams:Promise<{experience?:string}>}){const business=(await searchParams).experience==='business';await requireIdentity(business?'/business/login':'/login',business?'business':'customer',business?'/customer#home':'/business/dashboard');return <AuthShell><LocalizedSecurity business={business} emailEnabled={process.env.FAJI_PUBLIC_EMAIL_ENABLED==='true'}/></AuthShell>;}
