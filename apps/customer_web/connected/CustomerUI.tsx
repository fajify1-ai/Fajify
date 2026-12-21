'use client';
import {useState} from 'react';
import {useCustomerLanguage} from '../webapp/store/customerLanguage';

export function CustomerMore({resource}:{resource:{hasMore:boolean;loadingMore:boolean;loadMore:()=>void}}){
 const {tr}=useCustomerLanguage();
 return resource.hasMore?<div className="connection-state"><button className="faji-outline" disabled={resource.loadingMore} onClick={resource.loadMore}>{tr(resource.loadingMore?'Loading more…':'Load more')}</button></div>:null;
}

export function CustomerAction({label,run,onSuccess,disabled=false}:{label:string;run:()=>Promise<unknown>;onSuccess?:()=>void;disabled?:boolean}){
 const {tr}=useCustomerLanguage();
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 return <div><button type="button" className="faji-primary" disabled={disabled||busy} onClick={async()=>{
  setBusy(true);setError('');try{await run();onSuccess?.();}catch(reason){setError(reason instanceof Error?reason.message:'Unable to complete.');}finally{setBusy(false);}
 }}>{tr(busy?'Please wait…':label)}</button>{error&&<p role="alert">{tr(error)}</p>}</div>;
}

export function CustomerComingSoon({onBack}:{onBack:()=>void}){
 const {tr}=useCustomerLanguage();
 return <section className="connection-state"><div className="coming-mark" aria-hidden="true">f.</div><h1>{tr('Rider & Dispatch')}</h1><p>{tr('Coming Soon')}</p><p>{tr('Rides, courier assignment and tracking are deferred.')}</p><button className="faji-primary" onClick={onBack}>{tr('Back to homepage')}</button></section>;
}
