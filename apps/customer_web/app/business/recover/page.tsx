import BusinessRecovery from '@faji/business-web/connected/BusinessRecovery';
export const dynamic='force-dynamic';
export const metadata={referrer:'no-referrer' as const};
export default function Page(){return <BusinessRecovery backHref="/business/login" enabled={process.env.FAJI_BUSINESS_REGISTRATION_V2==='true'}/>;}
