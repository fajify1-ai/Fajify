'use client';
import { useBusinessLanguage } from './businessLanguage';

import {useState,useRef,useCallback,useEffect} from 'react';
import dynamic from 'next/dynamic';
import {useResource} from '@faji/web-ui/client';
import {SignOut} from '@faji/web-auth/form';
import {BusinessState as State} from './BusinessLoading';
import type {OnboardingDraft,BusinessSubmission} from '../webapp/screens/BusinessOnboardingScreen';
function Preparing(){
  const { tr } = useBusinessLanguage();
 return <div className="onboarding-loading" role="status"><span aria-hidden="true"/>{tr("Preparing your application…")}</div>;
}
const Wizard=dynamic(()=>import('../webapp/screens/BusinessOnboardingScreen'),{ssr:false,loading:()=> <Preparing/>});
type Saved={revision:number;data:OnboardingDraft};
type Props={signInHref?:'/login'|'/business/login';submissionError?:string;light?:boolean;application?:string;onBack:()=>void;onComplete:(draft?:BusinessSubmission&{draftRevision?:number})=>Promise<void>;submitting:boolean};
export default function DraftOnboarding(props:Props){
 const path=props.application?`business/onboarding/${props.application}/correction-draft`:'business/onboarding/draft/current';
 const saved=useResource<{data:Saved}>(props.application?path:path+'?newBusiness=true');
 if(saved.loading)return <Preparing/>;
 return <State variant="form" error={saved.error} retry={saved.reload}>{saved.data&&<DraftWizard key={path+JSON.stringify(saved.data.data)} path={path} initial={saved.data.data} {...props}/>}</State>;
}
function DraftWizard({signInHref,submissionError,light,initial,onBack,onComplete,submitting,path}:Props&{initial:Saved;path:string}){
  const { tr } = useBusinessLanguage();
 const saved=useRef(initial),queue=useRef(Promise.resolve()),timer=useRef<ReturnType<typeof setTimeout>|null>(null),latest=useRef(initial.data),busy=useRef(false),mounted=useRef(true);
 const [error,setError]=useState('');
 const flush=useCallback(async()=>{
  if(timer.current)clearTimeout(timer.current);
  const draft=latest.current;
  const operation=queue.current.then(async()=>{
   const previous=saved.current;
   if(previous.data.step===draft.step&&previous.data.businessName===draft.businessName&&previous.data.fields===draft.fields)return;
   const response=await fetch('/api/platform/'+path,{
    method:'PUT',credentials:'same-origin',headers:{'content-type':'application/json'},
    body:JSON.stringify({...draft,revision:previous.revision}),keepalive:true,
   });
   const result=await response.json();
   if(!response.ok)throw new Error(result?.message??tr("Draft could not be saved."));
   saved.current=result.data as Saved;
   if(mounted.current)setError('');
  });
  queue.current=operation.catch(()=>{});
  try{await operation;}catch(error){if(mounted.current)setError(error instanceof Error?error.message:tr("Draft could not be saved."));throw error;}
 },[path]);
 useEffect(()=>{
  mounted.current=true;
  const saveWhenHidden=()=>{if(document.hidden)void flush().catch(()=>{});};
  document.addEventListener('visibilitychange',saveWhenHidden);
  return()=>{mounted.current=false;if(timer.current)clearTimeout(timer.current);document.removeEventListener('visibilitychange',saveWhenHidden);};
 },[flush]);
 const save=useCallback((draft:OnboardingDraft)=>{
  const stepChanged=latest.current.step!==draft.step;
  latest.current=draft;
  if(timer.current)clearTimeout(timer.current);
  if(stepChanged)void flush().catch(()=>{});
  else timer.current=setTimeout(()=>{void flush().catch(()=>{});},700);
 },[flush]);
 return <>{error&&<section className="connection-state" role="alert"><p>{error}</p><button type="button" className="faji-outline" onClick={()=>void flush().catch(()=>{})}>{tr("Retry saving draft")}</button></section>}<Wizard translate={tr} submissionError={error||submissionError} light={light} initialDraft={initial.data} correction={!!path.includes("correction-draft")} onDraftChange={save} connected submitting={submitting} onBack={()=>{void flush().then(onBack).catch(()=>{});}} onComplete={async draft=>{
  if(busy.current)return;busy.current=true;
  try{await flush();await onComplete(draft?{...draft,draftRevision:saved.current.revision}:undefined);}catch{/* Keep the wizard and recovery actions visible. */}finally{busy.current=false;}
 }}/>{signInHref&&<div className="onboarding-sign-out"><SignOut signInHref={signInHref} beforeSignOut={flush}/></div>}</>;
}
