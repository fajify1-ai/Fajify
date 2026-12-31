'use client';
export default function RegistrationError({reset}:{reset:()=>void}){
 return <main className="business-auth-pending business-auth-pending-onboarding"><div className="business-auth-pending-brand"><img src="/reference/v2/logo-white.svg" alt="Fajify"/><span>Business</span></div><section className="business-auth-pending-retry"><h1>Unable to load registration</h1><p role="alert">Your saved progress has not changed.</p><button type="button" onClick={reset}>Try again</button></section></main>;
}
