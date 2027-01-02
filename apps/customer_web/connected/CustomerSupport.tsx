'use client';
import {useRef,useState} from 'react';
import {platform,requestKey,usePages,useResource} from '@faji/web-ui/client';
import type {Schema} from '@faji/web-ui/types';
import {useCustomerLanguage} from '../webapp/store/customerLanguage';
import type {NavigateFn} from '../webapp/App';
import HelpScreen from '../webapp/screens/HelpScreen';
import {CustomerMore as More} from './CustomerUI';
import {CustomerState as State} from './LoadingFallback';
import {activityPath,parseActivityToken,validResourceId} from './activityContext';

export function CustomerHelp({token,navigate,open}:{token?:string;navigate:NavigateFn;open:(screen:string,id?:string)=>void}){
 const {tr}=useCustomerLanguage();
 const context=token?parseActivityToken(token):null;
 const resource=useResource<Schema<'ReservationView'>|Schema<'OrderDetail'>>(context?activityPath(context):null);
 const cases=usePages<Schema<'SupportCasePage'>>('customer/support');
 if(token&&(!context||resource.error||!resource.data||resource.data.id!==context.id)){
  return <main className="faji-stack p-5"><button className="faji-outline" onClick={()=>open('help')}>{tr('Help & support')}</button>
   <State loading={!!context&&resource.loading} error={resource.error||(!resource.loading?'This activity is unavailable. Open Help to contact support.':'')} retry={context?resource.reload:undefined}/></main>;
 }
 return <HelpScreen navigate={navigate} resourceContext={context?{category:context.kind,resourceId:context.id}:undefined}
  onSendSupport={async input=>{await platform('customer/support',input);cases.reload();}}
  history={<section className="mt-6 grid gap-3"><h2 className="text-lg font-bold">{tr('My support requests')}</h2>
   <State loading={cases.loading} error={cases.error} empty={cases.data?.items.length===0} retry={cases.reload}>
    {cases.data?.items.map(item=><article className="faji-card" key={item.id}><h3 className="text-base font-bold [overflow-wrap:anywhere]">{item.subject}</h3>
     <p>{tr(item.status==='closed'?'Closed':'Open')} · {tr(item.category)}</p>
     {validResourceId(item.id)&&<button className="faji-outline" onClick={()=>open('supportCase',item.id)}>{tr('View conversation')}</button>}</article>)}
   </State><More resource={cases}/></section>}/>;
}

export function CustomerSupportCase({id,open}:{id:string;open:(screen:string,id?:string)=>void}){
 const {locale,tr}=useCustomerLanguage();
 const valid=validResourceId(id);
 const detail=useResource<Schema<'SupportCaseView'>>(valid?'customer/support/'+id:null);
 const messages=usePages<Schema<'SupportMessagePage'>>(valid?'customer/support/'+id+'/messages':null);
 const [body,setBody]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const lock=useRef(false),intent=useRef<{body:string;key:string}|null>(null);
 const active=detail.data?.id===id&&detail.data.status==='open';
 const reload=()=>{detail.reload();messages.reload();};
 async function reply(){
  const text=body.trim();
  if(!active||lock.current||!text||text.length>4000)return;
  lock.current=true;setBusy(true);setError('');
  // Save the key for retries of the same text after a lost response.
  if(intent.current?.body!==text)intent.current={body:text,key:requestKey()};
  try{await platform('customer/support/'+id+'/messages',{message:text,requestKey:intent.current.key});intent.current=null;setBody('');reload();}
  catch(e){setError(e instanceof Error?e.message:'Unable to send reply. Retry the same message.');}
  finally{lock.current=false;setBusy(false);}
 }
 async function close(){
  if(!active||lock.current||!window.confirm(tr('Close this support request?')))return;
  lock.current=true;setBusy(true);setError('');
  try{await platform('customer/support/'+id+'/closure',{},'PUT');reload();}
  catch(e){setError(e instanceof Error?e.message:'Unable to close support request.');}
  finally{lock.current=false;setBusy(false);}
 }
 return <main className="faji-stack p-5 mx-auto max-w-[920px]">
  <button className="faji-outline" onClick={()=>open('help')}>{tr('My support requests')}</button>
  <State loading={valid&&detail.loading} error={!valid?'Invalid support link.':detail.error||(!detail.loading&&!detail.data?'Support request unavailable.':'')} retry={valid?reload:undefined}>
   {detail.data?.id===id&&<><h1 className="text-xl font-bold [overflow-wrap:anywhere]">{detail.data.subject}</h1><p>{tr(detail.data.status==='closed'?'Closed':'Open')} · {tr(detail.data.category)}</p>
    {detail.data.resourceId&&<p className="text-sm [overflow-wrap:anywhere]">{tr('Reference')}: {detail.data.resourceId}</p>}
    <State loading={messages.loading} error={messages.error} retry={messages.reload} empty={messages.data?.items.length===0}>
     {messages.data?.items.map(message=><article className="faji-card [overflow-wrap:anywhere]" key={message.id}><p className="whitespace-pre-wrap">{message.body}</p><small>{new Date(message.createdAt).toLocaleString(locale,{timeZone:'Africa/Lagos'})}</small></article>)}
    </State><More resource={messages}/>
    {active&&<><form className="faji-card faji-stack" onSubmit={event=>{event.preventDefault();void reply();}}><label>{tr('Reply')}<textarea required maxLength={4000} value={body} disabled={busy} onChange={event=>setBody(event.target.value)}/></label>
     <button className="faji-primary" disabled={busy||!body.trim()}>{tr('Send reply')}</button></form>
     <button className="faji-outline" disabled={busy} onClick={()=>void close()}>{tr('Close case')}</button></>}
    {error&&<p role="alert">{tr(error)}</p>}
   </>}
  </State>
 </main>;
}
