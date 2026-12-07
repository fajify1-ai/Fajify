'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Action,More,usePages} from '@faji/web-ui/client';
import {BusinessState as State} from './BusinessLoading';
import {journey} from './journeys';

const inboxPath='business/onboarding/account/notifications';
export type BusinessNotice={id:string;businessId:string|null;businessName:string|null;kind:string;title:string;description:string|null;created_at:string;read:boolean};

/** Keep the last confirmed count while refreshing; discard obsolete requests. */
export function useUnreadNotifications(subject:string){
 const [snapshot,setSnapshot]=useState<{subject:string;unread:number}|null>(null);
 const request=useRef(0);
 const refresh=useCallback(async()=>{
  const generation=++request.current;
  try{
   const result=await journey<{unread:number}>(inboxPath+'/unread-count');
   if(generation===request.current)setSnapshot({subject,unread:result.unread});
  }catch{/* A failed request must not erase the last confirmed count. */}
 },[subject]);
 useEffect(()=>{
  void refresh();
  const visible=()=>{if(!document.hidden)void refresh();};
  const timer=window.setInterval(visible,30000);
  window.addEventListener('focus',visible);
  document.addEventListener('visibilitychange',visible);
  return()=>{request.current++;window.clearInterval(timer);window.removeEventListener('focus',visible);document.removeEventListener('visibilitychange',visible);};
 },[refresh]);
 return {unread:snapshot?.subject===subject?snapshot.unread:null,refresh};
}
export function NotificationBell({unread,onOpen}:{unread:number|null;onOpen:()=>void}){
 return <button type="button" className="merchant-icon-button merchant-notification-bell" aria-label="Notifications" aria-describedby="merchant-unread-description" onClick={onOpen}>
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>
  {unread!==null&&unread>0&&<span className="merchant-unread-badge" data-testid="merchant-unread-count" aria-hidden="true">{unread>99?'99+':unread}</span>}
  <span id="merchant-unread-description" className="sr-only">{unread===null?'Unread count unavailable':`${unread} unread notifications`}</span>
 </button>;
}
export default function BusinessNotifications({onRead,onReview}:{onRead:()=>void;onReview:(row:BusinessNotice)=>void}){
 const resource=usePages<{items:BusinessNotice[];nextOffset:number|null}>(inboxPath,true);
 const [confirmed,setConfirmed]=useState<Set<string>>(()=>new Set());
 const read=async(row:BusinessNotice)=>{
  if(row.read||confirmed.has(row.id))return;
  await journey(inboxPath+'/'+encodeURIComponent(row.id)+'/read',{},'PUT');
  setConfirmed(previous=>new Set([...previous,row.id]));onRead();
 };
 return <section className="verification-notification-list" aria-label="Business notifications">
  <div className="merchant-notification-header"><p>Notifications from your account and businesses.</p><button type="button" className="faji-outline" onClick={()=>{resource.reload();onRead();}}>Refresh</button></div>
  <State loading={resource.loading} error={resource.error} retry={resource.reload}>
   {resource.data?.items.length===0&&<div className="connection-state"><p>No notifications yet.</p></div>}
   {resource.data?.items.map(row=>{
    const isRead=row.read||confirmed.has(row.id);
    const review=row.kind==='account_verification'?'Review account KYC':row.kind==='business_verification'?'Review business verification':row.kind==='location'?'Review location':null;
    return <article className={`verification-banner merchant-notice${isRead?' is-read':' is-unread'}`} key={row.id} data-notification-id={row.id}>
     <div className="merchant-notice-copy">
      <div className="merchant-notice-title"><strong>{row.title}</strong>{!isRead&&<span className="merchant-unread-dot" aria-label="Unread"/>}</div>
      {row.description&&<p>{row.description}</p>}
      <p className="merchant-notice-meta">{[row.businessName,new Intl.DateTimeFormat('en-NG',{dateStyle:'medium',timeStyle:'short'}).format(new Date(row.created_at))].filter(Boolean).join(' · ')}</p>
     </div>
     <div className="merchant-notice-actions">
      {review&&(isRead?<button type="button" className="faji-outline" onClick={()=>onReview(row)}>{review}</button>:<Action label={review} run={()=>read(row)} onSuccess={()=>onReview(row)}/>)}
      {isRead?<span className="merchant-read-label">Read</span>:<Action label="Mark as read" run={()=>read(row)}/>}
     </div>
    </article>;
   })}
  </State><More resource={resource}/>
 </section>;
}
