"use client";
import { useCustomerLanguage } from "../webapp/store/customerLanguage";

import { useEffect, useState, type ComponentProps } from 'react';
import {State} from '@faji/web-ui/client';

export default function LoadingFallback({section='Customer workspace'}:{section?:string}) {
  const { tr } = useCustomerLanguage();
 const [slow,setSlow]=useState(false);
 useEffect(()=>{const timer=window.setTimeout(()=>setSlow(true),8000);return()=>window.clearTimeout(timer);},[]);
 return <main className="connected app-pending">
  <section className="customer-boot" aria-label={tr(section)}>
   <p className="sr-only" role="status" aria-live="polite">{slow?tr("This is taking longer than expected."):tr("Opening {section}…",{section:tr(section)})}</p>
   <div className="customer-boot-brand" aria-hidden="true">fajify</div>
   <div className="customer-boot-frame" aria-hidden="true" aria-busy="true">
    <div className="customer-boot-heading"><i/><i/></div>
    <div className="customer-boot-grid"><i/><i/><i/></div>
   </div>
   {slow&&<div className="customer-boot-recovery"><p>{tr("This is taking longer than expected.")}</p><button className="faji-primary" onClick={()=>window.location.reload()}>{tr("Reload Fajify")}</button></div>}
  </section>
 </main>;
}

export function CustomerState({loadingLabel='Loading this section',...props}:ComponentProps<typeof State>&{loadingLabel?:string}){
 const {tr}=useCustomerLanguage();
 if(!props.loading){
  if(props.error)return <div className="connection-state" role="alert"><p>{tr(props.error)}</p>{props.retry&&<button className="faji-outline" onClick={props.retry}>{tr("Try again")}</button>}{props.signInHref&&<a href={props.signInHref}>{tr("Sign in")}</a>}</div>;
  if(props.empty)return <div className="connection-state"><p>{tr("Nothing here yet.")}</p><p>{tr("Available items will appear here when published.")}</p></div>;
  return <>{props.children}</>;
 }
 return <div className="customer-section-placeholder" role="status"><span className="sr-only">{tr(loadingLabel)}…</span><i aria-hidden="true"/><i aria-hidden="true"/><i aria-hidden="true"/></div>;
}
