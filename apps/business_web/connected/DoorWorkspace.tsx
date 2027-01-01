'use client';
import {useCallback,useEffect,useRef,useState,type CSSProperties} from 'react';
import type {Identity,DoorEventAssignment} from '@faji/web-ui/types';
import {platform} from '@faji/web-ui/client';
import {SignOut} from '@faji/web-auth/form';
import FajifyLogo from '../webapp/components/FajifyLogo';
import GuestScanner from './GuestScanner';
import {BusinessState} from './BusinessLoading';
import {useBusinessLanguage} from './businessLanguage';
import './door-staff.css';

const uuid4=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
function valid(item:DoorEventAssignment){return item&&[item.grantId,item.businessId,item.branchId,item.eventId].every(x=>uuid4.test(x))&&typeof item.eventName==='string'&&typeof item.businessName==='string'&&typeof item.branchName==='string'&&Number.isFinite(Date.parse(item.startsAt))&&Date.parse(item.endsAt)>Date.parse(item.startsAt);}

/** Do not mount the merchant workspace for door-only accounts: its resource
 * hooks and ordinary nav must never fetch or display business-wide data. */
export default function DoorWorkspace({identity,signInHref,back}:{identity:Identity;signInHref:'/login'|'/business/login';back?:()=>void}){
 const {tr,locale}=useBusinessLanguage();
 const [selected,setSelected]=useState<string>(),[now,setNow]=useState(0),[light,setLight]=useState(false);
 const [current,setCurrent]=useState<Identity>(identity),[error,setError]=useState('');
 const generation=useRef(0);
 const refresh=useCallback(()=>{
  const request=++generation.current;
  void platform<Identity>('auth/me').then(data=>{
   if(request!==generation.current)return;
   if(data.subject!==identity.subject){setError('Sign in to continue.');return;}
   setCurrent(data);setError('');
  }).catch(e=>{if(request===generation.current)setError(e instanceof Error?e.message:'Unable to load door access.');});
 },[identity.subject]);
 useEffect(()=>{
  try{setLight(localStorage.getItem('fajify:merchant-theme')==='light');}catch{/* default dark */}
  setNow(Date.now());refresh();const tick=setInterval(()=>setNow(Date.now()),1000);const poll=setInterval(refresh,15000);
  return()=>{generation.current++;clearInterval(tick);clearInterval(poll);};
 },[refresh]);
 const grants=Array.isArray(current?.doorEvents)?current.doorEvents.filter(valid):[];
 const currentTime=now;
 const eligible=grants.filter(g=>Date.parse(g.endsAt)>currentTime);
 const grant=!error?eligible.find(g=>g.grantId===selected&&Date.parse(g.startsAt)<=currentTime):undefined;
 const format=(value:string)=>new Date(value).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Lagos'});
 // A revoked grant disappearing from the session listing immediately removes
 // the scanner. Independently, the API rechecks the window on every attempt.
 useEffect(()=>{if(selected&&current&&!grant)setSelected(undefined);},[selected,current,grant]);
 return <div className="connected merchant-shell business-v2" data-theme={light?'light':'dark'} data-business-tab="Door assignments" style={{'--v2-nav-height':'0px'} as CSSProperties}>
  <header className="merchant-topbar"><FajifyLogo suffix="Business"/><div className="v2-door-header-actions">{back&&<button className="faji-outline" onClick={back}>{tr('Back to account')}</button>}<SignOut signInHref={signInHref} translate={tr}/></div></header>
  <main className="content v2-door-workspace">
   <h1>{tr('Door assignments')}</h1>
   <BusinessState error={error} retry={refresh}>
    {grant?<><article className="faji-card v2-door-assignment"><div><h2>{grant.eventName}</h2><p>{grant.businessName} · {grant.branchName}</p></div><button className="faji-outline" onClick={()=>setSelected(undefined)}>{tr('Back')}</button></article>
     <GuestScanner key={grant.grantId} branch={`businesses/${grant.businessId}/branches/${grant.branchId}`} eventId={grant.eventId} close={()=>setSelected(undefined)} onSuccess={refresh}/></>:
     <>{eligible.map(item=><article className="faji-card v2-door-assignment" key={item.grantId}>
      <div><h2>{item.eventName}</h2><p>{item.businessName} · {item.branchName}</p><p>{format(item.startsAt)} – {format(item.endsAt)}</p></div>
      <button className="faji-primary" disabled={Date.parse(item.startsAt)>currentTime} onClick={()=>setSelected(item.grantId)}>{tr(Date.parse(item.startsAt)>currentTime?'Scheduled':'Scan QR')}</button>
     </article>)}{current&&eligible.length===0&&<p>{tr('No active door assignments.')}</p>}</>}
   </BusinessState>
  </main>
 </div>;
}
