'use client';
import { useBusinessLanguage } from './businessLanguage';

import {useCallback,useEffect,useRef,useState,type ReactNode} from 'react';
import {More,usePages} from '@faji/web-ui/client';
import {BusinessState as State} from './BusinessLoading';
import {journey} from './journeys';
import {notificationPage} from './notificationDestination';

const inboxPath='business/onboarding/account/notifications';
export type BusinessNotice={id:string;businessId:string|null;businessName:string|null;kind:string;title:string;description:string|null;created_at:string;read:boolean;branchId?:string|null;resourceId?:string|null};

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
  let last=performance.now();
  const visible=()=>{
   if(document.hidden||performance.now()-last<3000)return;
   last=performance.now();void refresh();
  };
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
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M10 21a2 2 0 0 0 4 0"/></svg>
  {unread!==null&&unread>0&&<span className="merchant-unread-badge" data-testid="merchant-unread-count" aria-hidden="true">{unread>99?'99+':unread}</span>}
  <span id="merchant-unread-description" className="sr-only">{unread===null?tr("Unread count unavailable"):tr("{count} unread notifications", { count: unread })}</span>
 </button>;
}
function NoticeIcon({kind}:{kind:string}){
 const page=notificationPage(kind);
 return <span className="merchant-notice-icon" aria-hidden="true"><svg viewBox="0 0 24 24">
 {page==='Events'?<path d="M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4V7Zm8 0v2m0 6v2"/>:page==='Reservations'?<><rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 3v4m8-4v4M4 10h16"/></>:page==='Orders'?<><path d="M6 7h12l1 14H5L6 7Zm3 0V5a3 3 0 0 1 6 0v2"/></>:page==='Health'?<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>:page==='Verification'||page==='Identity verification'?<><path d="M12 3l8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6l8-3Z"/><path d="m8 12 3 3 5-6"/></>:page==='Finance'?<><rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 8h15m3 3h-6a3 3 0 0 0 0 6h6m-6-3h.01"/></>:page==='Location'?<><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2"/></>:page==='Support'?<path d="M4 5h16v12H9l-5 4V5Z"/>:<><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></>}
 </svg></span>;
}
export default function BusinessNotifications({onRead,onReview,actions}:{onRead:()=>void;onReview:(row:BusinessNotice)=>Promise<boolean>|boolean;actions?:ReactNode}){
 const { tr,locale }=useBusinessLanguage();
 const filters=['all','unread','read'] as const;
 const [filter,setFilter]=useState<(typeof filters)[number]>('all');
 const [busy,setBusy]=useState<string|null>(null),busyRef=useRef(false);
 const [error,setError]=useState('');
 const [detail,setDetail]=useState<BusinessNotice|null>(null);
 const resource=usePages<{items:BusinessNotice[];nextOffset:number|null}>(`${inboxPath}?state=${filter}`,true);
 const [confirmed,setConfirmed]=useState<Set<string>>(()=>new Set());
 const read=async(row:BusinessNotice)=>{
  if(row.read||confirmed.has(row.id))return;
  await journey(inboxPath+'/'+encodeURIComponent(row.id)+'/read',{},'PUT');
  setConfirmed(previous=>new Set([...previous,row.id]));onRead();
 };
 const run=async(id:string,action:()=>Promise<void>)=>{
  if(busyRef.current)return;
  busyRef.current=true;setBusy(id);setError('');
  try{await action();}catch(reason){setError(reason instanceof Error?reason.message:tr('Unable to mark notifications as read.'));}
  finally{busyRef.current=false;setBusy(null);}
 };
 const markAll=()=>run('all',async()=>{
  await journey(inboxPath+'/read-all',{},'PUT');
  setConfirmed(new Set(resource.data?.items.map(row=>row.id)??[]));resource.reload();onRead();
 });
 const open=(row:BusinessNotice)=>run(row.id,async()=>{
  await read(row);
  if(!notificationPage(row.kind)||!await onReview(row)){setDetail(row);resource.reload();}
 });
 const mark=(row:BusinessNotice)=>run(row.id,async()=>{await read(row);resource.reload();});
 const items=(resource.data?.items??[]).filter(row=>filter==='all'||(filter==='unread'?!row.read&&!confirmed.has(row.id):row.read||confirmed.has(row.id)));
 const date=(raw:string)=>{
  const d=new Date(raw);if(!Number.isFinite(d.getTime()))return '';
  const opts={timeZone:'Africa/Lagos'} as const;
  const day=new Intl.DateTimeFormat('en-CA',{...opts,year:'numeric',month:'2-digit',day:'2-digit'});
  if(day.format(d)===day.format(new Date()))return new Intl.DateTimeFormat(locale,{...opts,hour:'numeric',minute:'2-digit'}).format(d);
  if(day.format(d)===day.format(new Date(Date.now()-86400000)))return tr('Yesterday');
  return new Intl.DateTimeFormat(locale,{...opts,day:'numeric',month:'short'}).format(d);
 };
 return <section className="verification-notification-list v2-notifications" aria-label={tr("Business notifications")}>
  <div className="merchant-notification-header"><p>{tr("Updates from your account and businesses.")}</p><button type="button" className="merchant-notification-text-button" disabled={busy!==null} onClick={markAll}>{busy==='all'?tr("Marking…"):tr("Mark all as read")}</button></div>
  {actions}
  <div className="merchant-notification-toolbar"><div className="merchant-notification-filters" role="tablist" aria-label={tr("Notification filter")}>
    {filters.map((value,index)=><button key={value} type="button" role="tab" id={'notice-filter-'+value} aria-controls="notice-panel" tabIndex={filter===value?0:-1} aria-selected={filter===value} className={filter===value?'is-active':''} onKeyDown={event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?filters.length-1:(index+(event.key==='ArrowRight'?1:-1)+filters.length)%filters.length;setFilter(filters[next]);event.currentTarget.parentElement?.querySelector<HTMLButtonElement>('#notice-filter-'+filters[next])?.focus();}} onClick={()=>setFilter(value)}>{tr({all:'All',unread:'Unread',read:'Read'}[value])}</button>)}
  </div></div>
  {error&&<p className="merchant-notification-error" role="alert">{error}</p>}
  <div role="tabpanel" id="notice-panel" aria-labelledby={`notice-filter-${filter}`} tabIndex={0} className="v2-notification-panel"><State loading={resource.loading} error={resource.error} retry={resource.reload}>
   {resource.data&&items.length===0&&<p className="merchant-notification-empty">{filter==='unread'?tr("No unread notifications."):filter==='read'?tr("No read notifications yet."):tr("No notifications yet.")}</p>}
   {items.map(row=>{
    const isRead=row.read||confirmed.has(row.id);
    return <article className={`merchant-notice${isRead?' is-read':' is-unread'}`} key={row.id} data-notification-id={row.id}>
     <button type="button" className="merchant-notice-open" disabled={busy!==null} onClick={()=>open(row)} aria-label={row.title} aria-describedby={'notice-meta-'+row.id}/>
     <NoticeIcon kind={row.kind}/>
     <div className="merchant-notice-copy"><strong className="merchant-notice-title">{row.title}</strong>
      <p className="merchant-notice-meta" id={'notice-meta-'+row.id}>{[row.description,row.businessName].filter(Boolean).join(' · ')}{(row.description||row.businessName)&&date(row.created_at)?' · ':''}<time dateTime={row.created_at}>{date(row.created_at)}</time></p>
     </div>
     {!isRead&&<button type="button" className="merchant-notice-mark" disabled={busy!==null} onClick={()=>mark(row)}>{busy===row.id?tr("Marking…"):tr("Mark as read")}</button>}
     <span className="merchant-notice-chevron" aria-hidden="true">›</span>
    </article>;
   })}
  </State><More translate={tr} resource={resource}/></div>
  {detail&&<div className="faji-card merchant-notice-detail" role="status"><strong>{detail.title}</strong>{detail.description&&<p>{detail.description}</p>}<p>{tr('Notification destination unavailable')}</p><button type="button" className="faji-outline" onClick={()=>setDetail(null)}>{tr('Done')}</button></div>}
 </section>;
}
