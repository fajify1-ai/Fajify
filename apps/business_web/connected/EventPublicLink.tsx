'use client';
import {useRef,useState,type FormEvent} from 'react';
import {platform,PlatformError} from '@faji/web-ui/client';
import {useScoped} from './workspace';
import {useBusinessLanguage} from './businessLanguage';
import {BusinessState as State} from './BusinessLoading';
import {readEventPublicLink,shareableEventUrl,shareEventUrl,suggestEventSlug,validEventSlug,type EventPublicLink as Link,TICKET_LINK_ORIGIN} from './eventPublicLinkModel';

export default function EventPublicLink({branch,eventId,eventName,canShare}:{branch:string;eventId:string;eventName:string;canShare:boolean}){
 const {tr}=useBusinessLanguage(),path=branch+'/events/'+encodeURIComponent(eventId)+'/public-link';
 const resource=useScoped<unknown>(path);
 const [changed,setChanged]=useState<Link|null>(null),[editing,setEditing]=useState(false),[input,setInput]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const lock=useRef(false);
 const link=changed??readEventPublicLink(resource.data);
 const editingLink=editing||link?.slug===null;
 const value=editing?input:suggestEventSlug(eventName);
 const shareUrl=shareableEventUrl(link,canShare);
 function begin(){setInput(link?.slug??suggestEventSlug(eventName));setEditing(true);setError('');setNotice('')}
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(lock.current)return;
  const data=new FormData(e.currentTarget),slug=String(data.get('slug')??'').trim().toLowerCase();
  if(!validEventSlug(slug)){setError(tr('Use 3–64 letters, numbers and single hyphens.'));return}
  lock.current=true;setBusy(true);setError('');setNotice('');
  try{
   const result=readEventPublicLink(await platform<unknown>(path,{slug},'PATCH'));
   if(!result||result.slug!==slug)throw Error('Unable to confirm your event link.');
   setChanged(result);setEditing(false);setNotice(tr('Event link saved.'));
  }catch(e){setError(tr(e instanceof PlatformError&&e.status===409&&e.message==='This item changed or is no longer available. Refresh and try again.'?'Event link could not be saved. Try another link or refresh.':e instanceof Error?e.message:'Unable to save.'))}
  finally{lock.current=false;setBusy(false)}
 }
 async function send(nativeShare:boolean){
  if(!shareUrl||editingLink||busy)return;
  setError('');setNotice('');
  try{
   const action=await shareEventUrl(shareUrl,eventName,nativeShare);
   if(action==='copied')setNotice(tr('Link copied.'));
  }catch{setError(tr('Copy this link manually.'))}
 }
 return <section className="v2-event-public-link" aria-label={tr('Event link')}>
  <div className="overview-heading"><h2>{tr('Event link')}</h2>{link?.slug&&!editing&&<button type="button" className="faji-outline" onClick={begin}>{tr('Edit')}</button>}</div>
  <State loading={resource.loading} error={resource.error||(!resource.loading&&!link?'Event link unavailable.':'')} retry={resource.reload}>
   {link&&<>
   {editingLink?<form className="v2-event-link-form" onSubmit={submit}>
     <label htmlFor={'event-link-'+eventId}>{tr('Customize your event link')}</label>
     <div className="v2-event-link-prefix"><span>{TICKET_LINK_ORIGIN.replace('https://','')}</span><input id={'event-link-'+eventId} name="slug" autoComplete="off" autoCapitalize="none" spellCheck={false} required minLength={3} maxLength={64} pattern="[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*" disabled={busy} value={value} onChange={e=>{setInput(e.target.value.toLowerCase());setEditing(true);setError('');setNotice('')}} /></div>
     <small>{tr('Use 3–64 letters, numbers and single hyphens.')}</small>
     <div className="v2-event-link-actions">{link.slug&&<button type="button" className="faji-outline" disabled={busy} onClick={()=>{setEditing(false);setError('');setNotice('')}}>{tr('Cancel')}</button>}<button type="submit" className="faji-primary" disabled={busy}>{tr(busy?'Saving…':'Save link')}</button></div>
    </form>:<>
    <p className="v2-event-link-url">{link.url}</p>
    {shareUrl?<div className="v2-event-link-actions"><button type="button" className="faji-outline" onClick={()=>void send(false)}>{tr('Copy link')}</button><button type="button" className="faji-primary" onClick={()=>void send(true)}>{tr('Share')}</button></div>:<p className="v2-event-link-hint">{tr('Publish your event to share this link.')}</p>}
   </>}
   </>}
  </State>
  {error&&<p role="alert" className="v2-event-link-error">{error}</p>}{notice&&<p role="status">{notice}</p>}
 </section>
}
