'use client';
import {useState} from 'react';
import {useResource} from '@faji/web-ui/client';
import type {BusinessOverview,MerchantRow} from '@faji/web-ui/types';
import {useBusinessLanguage} from './businessLanguage';
import {BusinessLoading,BusinessState as State} from './BusinessLoading';
import DashboardIcon from './DashboardIcon';
import {formatPayoutMinor,readPayoutMinor} from './payoutAmounts';
import {validRating,validScore,knownCapacity} from './arrivalDisplay';

type Resource<T>={data:T|null;loading:boolean;error:string;reload:()=>void};
type Finance={payableMinor:string;recoveryDebtMinor:string};
type EventItem=MerchantRow & {menu_photo?:string;service_paused?:boolean};
type EventEntry={item:EventItem;slot?:MerchantRow;phase:'current'|'upcoming'|'unscheduled';sessions:number;capacity?:number;reserved?:number};
function time(value?:string){return value?Date.parse(value):NaN;}
export function eventOverviewEntries(items:EventItem[],slots:MerchantRow[],now:number):EventEntry[]{
 return items.filter(item=>item.kind==='event'&&item.active!==false).map<EventEntry>(item=>{
  const available=slots.filter(slot=>slot.catalogue_id===item.id&&slot.active!==false&&Number.isFinite(time(slot.starts_at))&&time(slot.ends_at)>now&&time(slot.ends_at)>time(slot.starts_at))
   .sort((a,b)=>time(a.starts_at)-time(b.starts_at));
  const slot=available[0];
  const complete=available.length>0&&available.every(s=>knownCapacity(s.capacity,s.reserved));
  return {item,slot,phase:slot?(time(slot.starts_at)<=now?'current':'upcoming'):'unscheduled',sessions:available.length,...(complete?{capacity:available.reduce((sum,s)=>sum+s.capacity!,0),reserved:available.reduce((sum,s)=>sum+s.reserved!,0)}:{})};
 }).sort((a,b)=>(a.slot?time(a.slot.starts_at):Infinity)-(b.slot?time(b.slot.starts_at):Infinity));
}
function EventImage({item,branch}:{item:EventItem;branch:string}){
 const media=useResource<{data:{items:{url:string}[]}}>(!item.menu_photo&&branch?branch+'/catalogue/'+item.id+'/media':null);
 const src=item.menu_photo||media.data?.data?.items?.[0]?.url;
 const [failed,setFailed]=useState<string|null>(null);
 return src&&failed!==src?<img src={src} alt="" onError={()=>setFailed(src)} referrerPolicy="no-referrer"/>:<span className="v2-event-placeholder" aria-hidden="true"><DashboardIcon name="order"/></span>;
}
export default function EventOverview({overview,finance,slots,catalogue,branch,approved,canManage,stale,onRefresh,onEvent,onCreate,onHealth,onFinance,onScan,onEvents,loading}:{overview:Resource<BusinessOverview>;finance:Resource<Finance>;slots:Resource<MerchantRow[]>;catalogue:Resource<MerchantRow[]>;branch:string;approved:boolean;canManage:boolean;stale:boolean;onRefresh:()=>void;onEvent:(id:string)=>void;onCreate:()=>void;onHealth:()=>void;onFinance:()=>void;onScan:()=>void;onEvents:()=>void;loading:boolean}){
 const {tr,locale}=useBusinessLanguage();
 const now=Date.now();
 const entries=eventOverviewEntries(catalogue.data??[],slots.data??[],now);
 const featured=entries.find(e=>e.item.published&&e.item.service_paused!==true&&e.slot)??entries.find(e=>e.item.published&&e.item.service_paused!==true);
 const score=validScore(overview.data?.health_score),rating=validRating(overview.data?.customer_rating);
 const ledger=readPayoutMinor(finance.data?.payableMinor,true);
 const date=(s?:string)=>Number.isFinite(time(s))?new Intl.DateTimeFormat(locale,{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZone:'Africa/Lagos'}).format(new Date(s!)):tr('Schedule not available');
 const ticketCount=(entry:EventEntry)=>entry.reserved!=null?tr(entry.sessions>1?'{count} booked · all remaining sessions':'{count} booked',{count:entry.reserved}):tr(entry.item.published?'Published':'Draft');
 const percent=featured?.capacity?Math.min(100,Math.round((featured.reserved??0)/featured.capacity*100)):0;
 if(loading)return <BusinessLoading variant="dashboard" label={tr('Loading dashboard…')}/>;
 return <section className="v2-event-home" aria-label={tr('Business overview')}>
  {stale&&<div className="overview-stale"><p role="status">{tr('Some dashboard data could not be refreshed. Showing the last verified results.')}</p><button className="overview-link" onClick={onRefresh}>{tr('Retry dashboard refresh')}</button></div>}
  <div className="v2-event-home-main">
   <State loading={catalogue.loading||slots.loading} error={catalogue.error||slots.error} retry={()=>{catalogue.reload();slots.reload()}}>
    {featured?<article className="v2-featured-event overview-card">
     <button className="v2-featured-cover" onClick={()=>onEvent(featured.item.id)} aria-label={tr('Open')+' '+featured.item.name}>
      <EventImage key={featured.item.id} item={featured.item} branch={branch}/><span className="v2-featured-badge">{tr(featured.phase==='current'?'In progress':featured.phase==='upcoming'?'Upcoming':'Published')}</span><span className="v2-featured-title"><strong>{featured.item.name}</strong><small>{featured.slot?.starts_at?tr(featured.phase==='current'?'Current availability':'Next availability')+' · '+date(featured.slot.starts_at):date(undefined)}</small></span>
     </button>
     <div className="v2-featured-content">
      {featured.capacity!=null&&featured.reserved!=null?<><div className="overview-capacity" role="progressbar" aria-label={tr('Reserved capacity')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{width:percent+'%'}}/></div><div className="v2-featured-capacity"><span>{tr(featured.sessions>1?'Capacity · remaining sessions':'Ticket capacity · this branch')}</span><strong>{featured.reserved} / {featured.capacity}</strong></div></>:<p className="overview-caption">{tr(featured.sessions?'Capacity unavailable.':'No upcoming ticket availability.')}</p>}
      {approved&&<button className="faji-primary" onClick={onScan}><DashboardIcon name="QR"/>{tr('Scan QR')}</button>}
     </div>
    </article>:<article className="faji-card v2-featured-empty"><h2>{tr('Your events')}</h2><p>{tr('No events in this view.')}</p><button className="faji-outline" onClick={onEvents}>{tr('View all')}</button></article>}
   </State>
   <div className="v2-event-home-side">
    {canManage&&<article className="overview-card overview-health">
     <div className="overview-health-ring" aria-label={score==null?tr('Score unavailable'):tr('{score} out of 100',{score})}><svg aria-hidden="true" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28"/>{score!=null&&<circle cx="32" cy="32" r="28" pathLength="100" strokeDasharray={score+' 100'} stroke={score>=85?'#20b66a':score>=70?'#e6a32b':'#ef4444'}/>}</svg><span>{score??'—'}</span></div>
     <div><h2>{tr('Business health')}{score!=null?': '+tr(score>=85?'Excellent':score>=70?'Good':'Needs attention'):''}</h2><p className="overview-caption">{score!=null?tr('Based on customer reviews and order completion over the last 30 days.'):tr('Requires at least five recent reviews and five completed or cancelled orders.')}</p>{canManage&&<button className="v2-health-link" onClick={onHealth}>{tr('View business health')} ›</button>}</div>
    </article>}
    {canManage&&<button className="v2-event-create" onClick={onCreate}><DashboardIcon name="Menu"/>{tr('Create event')}</button>}
    {canManage&&<div className="v2-event-home-stats">
     {canManage&&<button className="overview-card overview-metric" onClick={onFinance}><span className="overview-eyebrow">{tr('Available balance')}</span><strong className="overview-value">{approved&&ledger!==null?formatPayoutMinor(ledger).replace(/\.00$/,''):'—'}</strong><span className="overview-caption">{tr(approved?finance.error?'Financial balances unavailable.':'Across all branches':'Financial balances become available after your business is approved.')}</span></button>}
     <article className="overview-card overview-metric"><span className="overview-eyebrow">{tr('Customer rating')}</span><strong className="overview-value">{rating!=null?rating.toFixed(1):'—'}{rating!=null&&<span className="v2-rating-star"> ★</span>}</strong><span className="overview-caption">{overview.data?.review_count!=null?tr('{count} reviews',{count:overview.data.review_count}):tr('Score unavailable')}</span></article>
    </div>}
   </div>
  </div>
  <section className="v2-event-home-list"><div className="overview-heading"><h2>{tr('Your events')}</h2><button className="overview-link" onClick={onEvents}>{tr('View all')}</button></div>
   <State loading={catalogue.loading} error={catalogue.error} retry={catalogue.reload}>
    <div className="v2-event-home-rows">{entries.length?entries.slice(0,5).map(entry=><button key={entry.item.id} onClick={()=>onEvent(entry.item.id)}><span className="v2-event-thumb"><EventImage item={entry.item} branch={branch}/></span><span><strong>{entry.item.name}</strong><small>{entry.slot?.starts_at?tr(entry.phase==='current'?'Current availability':'Next availability')+' · '+date(entry.slot.starts_at):date(undefined)}</small></span><span className="v2-event-count">{ticketCount(entry)}</span></button>):<p className="overview-empty">{tr('No events in this view.')}</p>}</div>
   </State>
  </section>
 </section>;
}
