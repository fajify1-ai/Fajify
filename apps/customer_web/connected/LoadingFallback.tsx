"use client";

import { useEffect, useState, type ComponentProps } from 'react';
import {State} from '@faji/web-ui/client';

export default function LoadingFallback({section='Customer workspace'}:{section?:string}) {
 const [slow,setSlow]=useState(false);
 useEffect(()=>{const timer=window.setTimeout(()=>setSlow(true),8000);return()=>window.clearTimeout(timer);},[]);
 return <main className="connected app-pending">
  <section className="customer-boot" aria-label={section}>
   <p className="sr-only" role="status" aria-live="polite">{slow?'This is taking longer than expected.':'Opening '+section+'…'}</p>
   <div className="customer-boot-brand" aria-hidden="true">fajify</div>
   <div className="customer-boot-frame" aria-hidden="true" aria-busy="true">
    <div className="customer-boot-heading"><i/><i/></div>
    <div className="customer-boot-grid"><i/><i/><i/></div>
   </div>
   {slow&&<div className="customer-boot-recovery"><p>This is taking longer than expected.</p><button className="faji-primary" onClick={()=>window.location.reload()}>Reload Fajify</button></div>}
  </section>
 </main>;
}

export function CustomerState({loadingLabel='Loading this section',...props}:ComponentProps<typeof State>&{loadingLabel?:string}){
 if(!props.loading)return <State {...props}/>;
 return <div className="customer-section-placeholder" role="status"><span className="sr-only">{loadingLabel}…</span><i aria-hidden="true"/><i aria-hidden="true"/><i aria-hidden="true"/></div>;
}
