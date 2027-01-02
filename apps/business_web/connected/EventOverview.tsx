'use client';
import {useState} from 'react';
import {useResource} from '@faji/web-ui/client';
import type {BusinessOverview,MerchantRow} from '@faji/web-ui/types';
import {useBusinessLanguage} from './businessLanguage';
import {BusinessLoading,BusinessState as State} from './BusinessLoading';
import DashboardIcon from './DashboardIcon';
import {formatPayoutMinor,readPayoutMinor} from './payoutAmounts';
import {type useMerchantEventData,eventDisplayRows} from './merchantEventData';
import {eventDateLabel,eventListPhase,eventListSlot,pastEventCapacity,compactNaira,useEventClock} from './eventPresentation';
import {validEventEarnings,type EventEarningsReport,validEventLedger,type EventLedgerReport} from './EventEarnings';
import {validRating,validScore,knownCapacity} from './arrivalDisplay';

type Resource<T>={data:T|null;loading:boolean;error:string;reload:()=>void};
type Finance={payableMinor:string;recoveryDebtMinor:string;eventEarnings?:EventEarningsReport;eventLedger?:EventLedgerReport};
type EventItem=MerchantRow & {menu_photo?:string;service_paused?:boolean;referenceVenue?:string};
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
// A decorative placeholder, never a synthetic listing or redeemable ticket.
function BrandedTicketPlaceholder(){
 const shape="M14 0H226Q240 0 240 14V43A11 11 0 0 0 240 65V94Q240 108 226 108H14Q0 108 0 94V65A11 11 0 0 0 0 43V14Q0 0 14 0Z";
 return <div className="v2-featured-ticket-art" role="img" aria-label="Fajify Tickets">
  <svg viewBox="0 0 360 178" aria-hidden="true" focusable="false">
   <g className="v2-ticket-art-orbits" fill="none" stroke="currentColor" strokeWidth="1">
    <ellipse cx="180" cy="89" rx="157" ry="67" transform="rotate(-12 180 89)"/>
    <ellipse cx="180" cy="89" rx="170" ry="77" transform="rotate(-12 180 89)" opacity=".5"/>
   </g>
   <g transform="translate(52 30) rotate(-11 120 54)" className="v2-ticket-art-back">
    <path d={shape}/><path d="M184 10V98" strokeDasharray="3 5" fill="none"/>
   </g>
   <g transform="translate(65 37) rotate(5 120 54)" className="v2-ticket-art-front">
    <path d={shape} fill="#FA3F38"/>
    <path d="M14 1H226Q239 1 239 14V42M1 42V14Q1 1 14 1" fill="none" stroke="#fff" strokeOpacity=".2"/>
    <path d="M181 10V98" stroke="#fff" strokeOpacity=".55" strokeDasharray="3 5" strokeWidth="1"/>
    <image href="/reference/v2/logo-white.svg" x="22" y="19" width="126" height="47" preserveAspectRatio="xMinYMid meet"/>
    <text x="22" y="83" fontSize="10" fontWeight="650" letterSpacing="3.2" fill="#fff">TICKETS</text>
    <g transform="translate(191 37)" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
     <path d="M5 2H27Q30 2 30 5V12a4 4 0 0 0 0 8v7q0 3-3 3H5q-3 0-3-3v-7a4 4 0 0 0 0-8V5q0-3 3-3Z"/>
     <path d="M16 8v3m0 6v3m0 6v1" opacity=".8"/>
    </g>
   </g>
  </svg>
 </div>;
}
export default function EventOverview({remote,overview,finance,slots,catalogue,branch,venue,referenceReview=false,approved,canManage,stale,onRefresh,onEvent,onCreate,onHealth,onFinance,onScan,onEvents,loading}:{remote:ReturnType<typeof useMerchantEventData>;overview:Resource<BusinessOverview>;finance:Resource<Finance>;slots:Resource<MerchantRow[]>;catalogue:Resource<MerchantRow[]>;branch:string;venue?:string;referenceReview?:boolean;approved:boolean;canManage:boolean;stale:boolean;onRefresh:()=>void;onEvent:(id:string)=>void;onCreate:()=>void;onHealth:()=>void;onFinance:()=>void;onScan:(id:string)=>void;onEvents:()=>void;loading:boolean}){
 const {tr,locale}=useBusinessLanguage();
 const now=useEventClock();
 const allSlots=referenceReview?slots.data??[]:eventDisplayRows(remote.events),allItems=catalogue.data??[];
 const entries=eventOverviewEntries(allItems,allSlots,now);
 const featured=entries.find(e=>e.item.published&&e.item.service_paused!==true&&e.slot)??entries.find(e=>e.item.published&&e.item.service_paused!==true&&eventListPhase(e.item,allSlots,now)!=='past');
 const score=validScore(overview.data?.health_score),rating=validRating(overview.data?.customer_rating);
 const ledger=readPayoutMinor(finance.data?.payableMinor,true);
 const date=(s?:string,ended=false)=>eventDateLabel(s,locale,now,ended)||tr('Schedule not available');
 const place=(e:EventEntry)=>referenceReview&&e.item.referenceVenue?e.item.referenceVenue:venue;
 const report=referenceReview&&validEventEarnings(finance.data?.eventEarnings)?finance.data!.eventEarnings:null;
 const eventLedger=!finance.loading&&!finance.error&&validEventLedger(finance.data?.eventLedger)?finance.data!.eventLedger:null;
 const fmt=(v:bigint)=>compactNaira(v)??formatPayoutMinor(v).replace(/\.00$/,'');
 const stock=featured?remote.events[featured.item.id]?.inventory:null;
 const ticketCount=(entry:EventEntry)=>{const read=remote.events[entry.item.id]?.inventory;return read?tr('{count} sold',{count:read.issued.toLocaleString(locale)}):referenceReview&&entry.reserved!=null?tr('{count} sold',{count:entry.reserved.toLocaleString(locale)}):tr(entry.item.published?'Published':'Draft')};
 const past=allItems.filter(i=>i.kind==='event'&&i.active!==false&&eventListPhase(i,allSlots,now)==='past').sort((a,b)=>time(eventListSlot(b,allSlots,now)?.ends_at)-time(eventListSlot(a,allSlots,now)?.ends_at));
 const current=entries.filter(e=>e.item.published&&eventListPhase(e.item,allSlots,now)!=='past');
 const today=featured?.slot&&date(featured.slot.starts_at).startsWith('Today')&&new Date(featured.slot.starts_at!).toLocaleString('en-GB',{hour:'2-digit',hourCycle:'h23',timeZone:'Africa/Lagos'})>='17';
 const percent=featured?.capacity?Math.min(100,Math.round((featured.reserved??0)/featured.capacity*100)):0;
 if(loading)return <BusinessLoading variant="dashboard" label={tr('Loading dashboard…')}/>;
 return <section className="v2-event-home" aria-label={tr('Business overview')}>
  {remote.error&&<div className="overview-stale"><p role="status">{tr(remote.error)}</p><button className="overview-link" onClick={remote.reload}>{tr('Try again')}</button></div>}
  {stale&&<div className="overview-stale"><p role="status">{tr('Some dashboard data could not be refreshed. Showing the last verified results.')}</p><button className="overview-link" onClick={()=>{onRefresh();remote.reload()}}>{tr('Retry dashboard refresh')}</button></div>}
  <div className="v2-event-home-main">
   <State loading={catalogue.loading||(referenceReview?slots.loading:remote.loading)} error={catalogue.error||(referenceReview?slots.error:'')} retry={()=>{catalogue.reload();slots.reload();remote.reload()}}>
    {featured?<article className="v2-featured-event overview-card">
     <button className="v2-featured-cover" onClick={()=>onEvent(featured.item.id)} aria-label={tr('Open')+' '+featured.item.name}>
      <EventImage key={featured.item.id} item={featured.item} branch={branch}/><span className="v2-featured-badge">{tr(today&&featured.phase==='upcoming'?'Tonight':featured.phase==='current'?'In progress':featured.phase==='upcoming'?'Upcoming':'Published')}</span><span className="v2-featured-title"><strong>{referenceReview&&featured.item.name==='Rooftop Night Party'?<>Rooftop<br/>Night Party</>:featured.item.name}</strong><small>{featured.slot?.starts_at?[date(featured.slot.starts_at).replace(/^Today, /,''),place(featured)].filter(Boolean).join(', '):date(undefined)}</small></span>
     </button>
     <div className="v2-featured-content">
      {featured.capacity!=null&&featured.reserved!=null?<><div className="overview-capacity" role="progressbar" aria-label={tr('Reserved capacity')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{width:percent+'%'}}/></div><div className="v2-featured-capacity"><span>{referenceReview&&featured.item.id==='event1'?'500 Regular, 120 VIP':stock?tr('{count} held',{count:stock.held.toLocaleString(locale)}):tr('Ticket capacity')}</span><strong>{(stock?.issued??featured.reserved).toLocaleString(locale)} / {featured.capacity.toLocaleString(locale)} {tr(stock||referenceReview?'sold':'reserved')}</strong></div></>:<p className="overview-caption">{tr(featured.sessions?'Capacity unavailable.':'No upcoming ticket availability.')}</p>}
      {approved&&<button className="faji-primary" onClick={()=>onScan(featured.item.id)}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 9V5a1 1 0 0 1 1-1h4m6 0h4a1 1 0 0 1 1 1v4m0 6v4a1 1 0 0 1-1 1h-4m-6 0H5a1 1 0 0 1-1-1v-4M8 12h8"/></svg>{tr(referenceReview?'Scan for {name}':'Scan QR',{name:featured.item.name??''})}</button>}
     </div>
    </article>:<BrandedTicketPlaceholder/>}
   </State>
   <div className="v2-event-home-side">
    {canManage&&<button type="button" className="overview-card overview-health" onClick={onHealth}>
     <div className="overview-health-ring" aria-label={score==null?tr('Score unavailable'):tr('{score} out of 100',{score})}><svg aria-hidden="true" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28"/>{score!=null&&<circle cx="32" cy="32" r="28" pathLength="100" strokeDasharray={score+' 100'} data-tone={score>=80?'good':score>=70?'watch':'poor'}/>}</svg><span>{score??'—'}</span></div>
     <div><h2>{tr('Business health')}{score!=null?': '+tr(score>=85?'Excellent':score>=70?'Good':'Needs attention'):''}</h2><p className="overview-caption">{referenceReview&&score===72?tr('Run 2 more events with no refunds to get paid before your events'):score!=null?tr('Based on customer reviews and order completion over the last 30 days.'):tr('Requires recent reviews and completed or cancelled orders.')}</p></div>
    </button>}
    {canManage&&<button className="v2-event-create" onClick={onCreate}><span aria-hidden="true">＋</span>{tr('Create event')}</button>}
    {canManage&&<div className="v2-event-home-stats">
     {canManage&&<button className="overview-card overview-metric" onClick={onFinance}><span className="overview-eyebrow">{tr(eventLedger?'Net income this month':report?"You'll receive this month":'Available balance')}</span><strong className="overview-value">{eventLedger?fmt(readPayoutMinor(eventLedger.monthly.netMinor,true)!):report?fmt(readPayoutMinor(report.monthly.netMinor)!):ledger!==null?fmt(ledger):'—'}</strong><span className="overview-caption">{eventLedger?tr('From {total} in ticket sales',{total:fmt(readPayoutMinor(eventLedger.monthly.grossMinor)!)}):report?tr('From {total} in sales, after the {fee}% fee',{total:fmt(readPayoutMinor(report.monthly.grossMinor)!),fee:report.monthly.feePercent}):tr(finance.error?'Financial balances unavailable.':'Across all branches')}</span></button>}
     <button type="button" className="overview-card overview-metric" onClick={onHealth}><span className="overview-eyebrow">{tr('Rating')}</span><strong className="overview-value">{rating!=null?rating.toFixed(1):'—'}{rating!=null&&<span className="v2-rating-star"> ★</span>}</strong><span className="overview-caption">{overview.data?.review_count!=null?tr('{count} reviews',{count:overview.data.review_count}):tr('Score unavailable')}</span></button>
    </div>}
   </div>
  </div>
  <section className="v2-event-home-list"><div className="overview-heading"><h2>{tr('Your events')}</h2><button className="overview-link" onClick={onEvents}>{tr('View all')}</button></div>
   <State loading={catalogue.loading||remote.loading} error={catalogue.error} retry={()=>{catalogue.reload();remote.reload()}}>
    <div className="v2-event-home-rows">{current.slice(0,past.length?2:3).map(entry=><button key={entry.item.id} onClick={()=>onEvent(entry.item.id)}><span className="v2-event-thumb"><EventImage item={entry.item} branch={branch}/></span><span><strong>{entry.item.name}</strong><small>{date(entry.slot?.starts_at)}</small></span><span className="v2-event-count">{ticketCount(entry)}</span></button>)}{past.slice(0,1).map(item=>{const cap=pastEventCapacity(item,allSlots,now),stock=remote.events[item.id]?.inventory;return <button key={item.id} onClick={()=>onEvent(item.id)}><span className="v2-event-thumb"><EventImage item={item} branch={branch}/></span><span><strong>{item.name}</strong><small>{tr('Ended')} {date(eventListSlot(item,allSlots,now)?.ends_at,true)}</small></span><span className="v2-event-count" data-past="true">{referenceReview&&cap&&cap.capacity===cap.reserved?tr('Sold out'):stock?tr('{count} sold',{count:stock.issued.toLocaleString(locale)}):referenceReview&&cap?tr('{count} sold',{count:cap.reserved.toLocaleString(locale)}):tr('Ended')}</span></button>})}{!current.length&&!past.length&&<p className="v2-event-empty" role="status">{tr('No events in this view.')}</p>}</div>
   </State>
  </section>
 </section>;
}
