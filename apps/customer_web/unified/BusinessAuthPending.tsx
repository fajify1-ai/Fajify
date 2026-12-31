'use client';
import {useEffect,useState} from 'react';

export default function BusinessAuthPending({onboarding=false}:{onboarding?:boolean}={}){
 const [slow,setSlow]=useState(false);
 useEffect(()=>{const timer=window.setTimeout(()=>setSlow(true),8000);return ()=>window.clearTimeout(timer);},[]);
 return <main className={'business-auth-pending'+(onboarding?' business-auth-pending-onboarding':'')} aria-busy="true">
  <div className="business-auth-pending-brand"><img src="/reference/v2/logo-white.svg" alt="Fajify"/><span>Business</span></div>
  <span className="sr-only" role="status">Opening Fajify Business…</span>
  {slow&&<div className="business-auth-pending-retry"><p>This is taking longer than expected.</p><button type="button" onClick={()=>window.location.reload()}>Try again</button></div>}
 </main>;
}
