'use client';
import { useBusinessLanguage } from './businessLanguage';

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
  const { tr } = useBusinessLanguage();
 return <button type="button" className="merchant-icon-button merchant-notification-bell" aria-label={tr("Notifications")} aria-describedby="merchant-unread-description" onClick={onOpen}>
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>
  {unread!==null&&unread>0&&<span className="merchant-unread-badge" data-testid="merchant-unread-count" aria-hidden="true">{unread>99?'99+':unread}</span>}
  <span id="merchant-unread-description" className="sr-only">{unread===null?tr("Unread count unavailable"):tr("{count} unread notifications", { count: unread })}</span>
 </button>;
}
export default function BusinessNotifications({onRead,onReview}:{onRead:()=>void;onReview:(row:BusinessNotice)=>void}){
  const { tr, locale } = useBusinessLanguage();
 const filters=['all','unread','read'] as const;
 const [filter,setFilter]=useState<(typeof filters)[number]>('all');
 const [markAllBusy,setMarkAllBusy]=useState(false);
 const [markAllError,setMarkAllError]=useState('');
 const resource=usePages<{items:BusinessNotice[];nextOffset:number|null}>(`${inboxPath}?state=${filter}`,true);
 const [confirmed,setConfirmed]=useState<Set<string>>(()=>new Set());
 const read=async(row:BusinessNotice)=>{
  if(row.read||confirmed.has(row.id))return;
  await journey(inboxPath+'/'+encodeURIComponent(row.id)+'/read',{},'PUT');
  setConfirmed(previous=>new Set([...previous,row.id]));onRead();
 };
 const markAll=async()=>{
  if(markAllBusy)return;
  setMarkAllBusy(true);setMarkAllError('');
  try{
   await journey(inboxPath+'/read-all',{},'PUT');
   setConfirmed(new Set(resource.data?.items.map(row=>row.id)??[]));
   resource.reload();onRead();
  }catch(error){setMarkAllError(error instanceof Error?error.message:tr("Unable to mark notifications as read."));}
  finally{setMarkAllBusy(false);}
 };
 const category=(kind:string)=>{
  if(kind==='account_verification')return {icon:'account',label:"Account",tone:'pending'};
  if(kind==='business_verification')return {icon:'verification',label:"Business",tone:'pending'};
  if(kind==='location')return {icon:'location',label:"Location",tone:'info'};
  if(kind.includes('approved')||kind.includes('verified')||kind.includes('success'))return {icon:'success',label:"Success",tone:'success'};
  if(kind.includes('rejected')||kind.includes('failed')||kind.includes('denied'))return {icon:'alert',label:"Review",tone:'rejected'};
  if(kind==='support')return {icon:'support',label:"Support",tone:'info'};
  return {icon:'info',label:"Update",tone:'info'};
 };
 return <section className="verification-notification-list" aria-label={tr("Business notifications")}>
  <div className="merchant-notification-header">
   <p>{tr("Updates from your account and businesses.")}</p>
   <button type="button" className="merchant-notification-text-button" onClick={()=>{resource.reload();onRead();}}>{tr("Refresh")}</button>
  </div>
  <div className="merchant-notification-toolbar">
   <div className="merchant-notification-filters" role="tablist" aria-label={tr("Notification filter")}>
    {filters.map((value,index)=><button key={value} type="button" role="tab" id={'notice-filter-'+value} aria-controls="notice-panel" tabIndex={filter===value?0:-1} aria-selected={filter===value} className={filter===value?'is-active':''} onKeyDown={event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?filters.length-1:(index+(event.key==='ArrowRight'?1:-1)+filters.length)%filters.length;setFilter(filters[next]);event.currentTarget.parentElement?.querySelector<HTMLButtonElement>('#notice-filter-'+filters[next])?.focus();}} onClick={()=>setFilter(value)}>{tr({all:'All',unread:'Unread',read:'Read'}[value])}</button>)}
   </div>
   <button type="button" className="merchant-notification-text-button" disabled={markAllBusy} onClick={markAll}>{markAllBusy?tr("Marking…"):tr("Mark all as read")}</button>
  </div>
  {markAllError&&<p className="merchant-notification-error" role="alert">{markAllError}</p>}
  <div role="tabpanel" id="notice-panel" aria-labelledby={`notice-filter-${filter}`} tabIndex={0} className="v2-notification-panel"><State loading={resource.loading} error={resource.error} retry={resource.reload}>
   {resource.data?.items.length===0&&<div className="merchant-notification-empty"><span aria-hidden="true">•</span><p>{filter==='unread'?tr("No unread notifications."):filter==='read'?tr("No read notifications yet."):tr("No notifications yet.")}</p></div>}
   {resource.data?.items.map(row=>{
    const isRead=row.read||confirmed.has(row.id);
    const review=row.kind==='account_verification'?tr("Review account KYC"):row.kind==='business_verification'?tr("Review business verification"):row.kind==='location'?tr("Review location"):null;
     const meta=category(row.kind);
     return <article className={`merchant-notice tone-${meta.tone}${isRead?' is-read':' is-unread'}`} key={row.id} data-notification-id={row.id} data-category={meta.label}>
      <div className={`merchant-notice-icon is-${meta.tone}`} aria-hidden="true">
       {meta.icon==='success'?<svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg>:meta.icon==='alert'?<svg viewBox="0 0 24 24"><path d="M12 9v4m0 4h.01M10.3 4.5 3.2 17a2 2 0 0 0 1.7 3h14.2a2 2 0 0 0 1.7-3L13.7 4.5a2 2 0 0 0-3.4 0Z"/></svg>:meta.icon==='location'?<svg viewBox="0 0 24 24"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2"/></svg>:<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></svg>}
      </div>
      <div className="merchant-notice-copy">
       <div className="merchant-notice-title"><strong>{row.title}</strong>{!isRead&&<span className="merchant-unread-dot" aria-label={tr("Unread")}/>}</div>
       {row.description&&<p>{row.description}</p>}
       <p className="merchant-notice-meta"><span>{tr(meta.label)}</span>{row.businessName&&<span>{row.businessName}</span>}<time dateTime={row.created_at}>{new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short'}).format(new Date(row.created_at))}</time></p>
     </div>
     <div className="merchant-notice-actions">
      {review&&(isRead?<button type="button" className="faji-outline" onClick={()=>onReview(row)}>{review}</button>:<Action translate={tr} label={review} run={()=>read(row)} onSuccess={()=>onReview(row)}/>)}
      {isRead?<span className="merchant-read-label">{tr("Read")}</span>:<Action translate={tr} label={tr("Mark as read")} run={()=>read(row)}/>}
     </div>
    </article>;
   })}
  </State><More translate={tr} resource={resource}/></div>
 </section>;
}
