export const dynamic='force-dynamic';
import {requireIdentity} from '@faji/web-auth/server';
import LocalizedSecurity from '../../unified/LocalizedSecurity';
import {AuthShell} from '../../connected/AuthPage';
import {AuthShell as BusinessAuthShell} from '@faji/business-web/connected/AuthPage';
import '@faji/business-web/connected/business-v2.css';
export default async function Page({searchParams}:{searchParams:Promise<{experience?:string}>}){const business=(await searchParams).experience==='business';await requireIdentity(business?'/business/login':'/login',business?'business':'customer',business?'/customer#home':'/business/dashboard');return business?<BusinessAuthShell backHref="/business/dashboard"><LocalizedSecurity business/></BusinessAuthShell>:<AuthShell><LocalizedSecurity business={false}/></AuthShell>;}
