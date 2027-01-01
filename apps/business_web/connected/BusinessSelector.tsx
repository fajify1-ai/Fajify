'use client';
import {useEffect,useState} from 'react';
import {authClient} from '@faji/web-auth/client';
import {platform,PlatformError} from '@faji/web-ui/client';
import type {MerchantRow} from '@faji/web-ui/types';
import {useBusinessLanguage} from './businessLanguage';
import {BusinessLoading} from './BusinessLoading';
import {verificationStatusLabel} from './ApplicationRecovery';
import type {Member} from './workspace';
import './business-selector.css';

import {workspaceCapability,workspaceInitials,registrationCapability,type Capability} from './businessSelectorModel';
export type BusinessCard={id:string;name:string;status:string;branches:number|null;paused:number|null;capability?:Capability};
export async function businessCard(member:Member):Promise<BusinessCard>{
 const id=member.resourceId;
 const [business,branches]=await Promise.all([
  platform<MerchantRow&{registration_kind?:string|null}>('business/onboarding/'+id+'/workspace'),
  platform<MerchantRow[]>('businesses/'+id+'/branches').catch(error=>{
    if(error instanceof PlatformError&&error.status===401)throw error;
    return null;
  })
 ]);
 if(business.id!==id||!business.display_name?.trim())throw new Error('Business unavailable');
 const accessible=Array.isArray(branches)?branches.filter(row=>row.business_id===id&&(member.role!=='staff'||row.active===true)):null;
 const active=accessible?.filter(row=>row.active===true)??[];
 let capability:Capability|undefined=registrationCapability(business.registration_kind);
 // V2 registration is authoritative. Only legacy workspaces infer from complete published listings.
 if(!capability&&business.status==='approved'&&active.length>0&&active.length<=6){
   try{
    const results=await Promise.all(active.map(row=>platform<{listings?:unknown}>(`businesses/${id}/branches/${row.id}/services`)));
    capability=workspaceCapability(results.map(row=>row.listings));
   }catch(error){if(error instanceof PlatformError&&error.status===401)throw error;}
 }
 return {id,name:business.display_name,status:business.status??member.status,branches:accessible?.length??null,paused:accessible?accessible.filter(row=>row.active===false).length:null,capability};
}
export default function BusinessSelector({members,current,subject,light,version,opening=false,onSelect,onBack,onSessionLost}:{members:Member[];current:string;subject:string;light:boolean;version:number;opening?:boolean;onSelect:(id:string)=>void;onBack?:()=>void;onSessionLost:()=>void}){
 const {tr}=useBusinessLanguage();
 const {data:session}=authClient.useSession();
 const email=session?.user?.id===subject?session.user.email:null;
 const key=JSON.stringify(members);
 const [attempt,setAttempt]=useState(0),[result,setResult]=useState<{key:string;cards:BusinessCard[];unavailable:number}>();
 const [backError,setBackError]=useState(false),[leaving,setLeaving]=useState(false);
 const scope=JSON.stringify([subject,key,version,attempt]);
 useEffect(()=>{
   let live=true;
   Promise.allSettled((JSON.parse(key) as Member[]).map(businessCard)).then(results=>{
    if(!live)return;
    if(results.some(row=>row.status==='rejected'&&row.reason instanceof PlatformError&&row.reason.status===401)){onSessionLost();return;}
    const cards=results.flatMap(row=>row.status==='fulfilled'?[row.value]:[]);
    setResult({key:scope,cards,unavailable:results.length-cards.length});
   });
   return()=>{live=false};
 },[key,scope,onSessionLost]);
 const data=result?.key===scope?result:null;
 const back=async()=>{
  if(onBack){onBack();return;}
  setLeaving(true);setBackError(false);
  try{
   const result=await authClient.signOut();
   if(result.error)throw new Error('Sign out failed');
   window.location.assign(location.pathname.startsWith('/business/')?'/business/login':'/login');
  }catch{setBackError(true);setLeaving(false);}
 };
 return <main className="v2-business-selector" data-theme={light?'light':'dark'} data-opening={opening||undefined}>
  <section aria-labelledby="business-choice-title" className="v2-business-choice">
   <header><button type="button" className="v2-business-choice-back" aria-label={tr('Back')} disabled={leaving||opening} onClick={()=>void back()}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M19 12H5m6-6-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg></button><h1 id="business-choice-title">{tr('Which business?')}</h1></header>
   <p className="v2-business-choice-intro">{email?tr("{email} has {count} businesses. Tap one to open it.",{email,count:members.length}):tr("Your account has {count} businesses. Tap one to open it.",{count:members.length})}</p>
   {backError&&<p role="alert">{tr('Sign out failed. Please retry.')}</p>}
   {!data?<BusinessLoading label={tr('Loading business cards')} variant="rows"/>:<>
    {data.cards.length>0&&<div className="v2-business-choice-list">
      {data.cards.map(card=>{
       const capability=card.capability==='tickets'?tr('Sells tickets'):card.capability==='reservations'?tr('Takes reservations'):card.capability==='both'?tr('Sells tickets and takes reservations'):null;
       const details=[capability,tr(verificationStatusLabel(card.status)),card.branches===null?null:tr(card.branches===1?'{count} branch':'{count} branches',{count:card.branches})].filter(Boolean);
       return <button className="workspace-row v2-business-choice-row" key={card.id} type="button" disabled={leaving||opening} aria-busy={opening&&current===card.id||undefined} aria-pressed={current===card.id} onClick={()=>onSelect(card.id)}><span aria-hidden="true" className="v2-business-choice-avatar" data-capability={card.capability}>{workspaceInitials(card.name)}</span><span className="v2-business-choice-description"><strong>{card.name}</strong><small data-status={card.status}>{details.join(' · ')}</small></span>{current===card.id&&<svg className="v2-business-choice-check" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="m5 12 4 4L19 6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>}</button>
      })}
    </div>}
    {data.unavailable>0&&<div className="v2-business-choice-error" role="alert"><p>{tr('Some businesses could not be loaded.')}</p><button type="button" disabled={opening} onClick={()=>setAttempt(value=>value+1)}>{tr('Try again')}</button></div>}
   </>}
   <p className="v2-business-choice-footer">{tr("You only see this if your email has more than one business. Staff only sees the business they're invited to.")}</p>
  </section>
 </main>;
}
