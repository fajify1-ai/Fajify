'use client';
import { useBusinessLanguage } from './businessLanguage';
import DashboardIcon from './DashboardIcon';
import {money} from '@faji/web-ui/client';
import {BusinessState as State,BusinessLoading} from './BusinessLoading';
import type {BusinessOverview,MerchantRow} from '@faji/web-ui/types';
import {formatPayoutMinor,readPayoutMinor} from './payoutAmounts';
import {knownCapacity,validRating,validScore} from './arrivalDisplay';

type Resource<T>={data:T|null;loading:boolean;error:string;reload:()=>void};
type Finance={payableMinor:string;recoveryDebtMinor:string};
type Tab='Reservations'|'Orders'|'Menu'|'Events'|'Health'|'QR'|'Finance';

type Booking=MerchantRow & {availability_id?:string;guest_name?:string|null};
const zone='Africa/Lagos';
const dayKey=(date:Date)=>new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
const amount=(minor:string)=>{const parsed=readPayoutMinor(minor,true);return parsed===null?'—':formatPayoutMinor(parsed).replace(/\.00$/,'');};


function newestFirst(items:MerchantRow[]){
 return [...items].sort((a,b)=>{
  const aTime=a.created_at?new Date(a.created_at).getTime():Number.NEGATIVE_INFINITY;
  const bTime=b.created_at?new Date(b.created_at).getTime():Number.NEGATIVE_INFINITY;
  return (Number.isNaN(bTime)?Number.NEGATIVE_INFINITY:bTime)-(Number.isNaN(aTime)?Number.NEGATIVE_INFINITY:aTime);
 });
}

export default function Overview({owner=false,overview,finance,businessStatus,businessStatusLoading,workspaceLoading=false,slots,reservations,orders,onTab,stale=false,onRefresh,eventFocused=false,eventItems=[],canViewHealth=false,canManage=true,branchSelected=true}:{canManage?:boolean;branchSelected?:boolean;owner?:boolean;canViewHealth?:boolean;eventFocused?:boolean;eventItems?:MerchantRow[];overview:Resource<BusinessOverview>;finance:Resource<Finance>;businessStatus?:string;businessStatusLoading:boolean;workspaceLoading?:boolean;slots:Resource<MerchantRow[]>;reservations:Resource<MerchantRow[]>;orders:Resource<MerchantRow[]>;onTab:(tab:Tab)=>void;stale?:boolean;onRefresh?:()=>void}){
const { tr, locale } = useBusinessLanguage();
 const rowDate=(value?:string)=>{
  const date=value?new Date(value):undefined;
  return !date||Number.isNaN(date.getTime())?tr('Date not provided'):new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',timeZone:zone}).format(date);
 };
 const activeLabels={placed:'New',accepted:'Accepted',preparing:'Preparing',ready:'Ready'} as const;
   const pending=workspaceLoading||overview.loading;
 const tasksPending=workspaceLoading||reservations.loading||orders.loading;
 const tasksUnavailable=Boolean(reservations.error||orders.error)||!reservations.data||!orders.data;
 const data=overview.data;
 const now=new Date();
 const today=dayKey(now);
 const monday=new Date(today+'T00:00:00Z');
 monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);
 const payments=new Map((data?.collections_available?data.daily_collections??[]:[]).filter(d=>typeof d.date==='string'&&d.date<=today&&readPayoutMinor(d.amount_minor)!==null).map(d=>[d.date,d.amount_minor]));
 const days=Array.from({length:7},(_,i)=>{
  const date=new Date(monday.getTime()+i*86400000).toISOString().slice(0,10);
  return {date,amount_minor:payments.get(date)??'0'};
 });
 const weekAvailable=days.every(d=>d.date>today||payments.has(d.date));
 const total=days.reduce((sum,day)=>sum+BigInt(day.amount_minor),BigInt(0));
 const max=days.reduce((highest,day)=>BigInt(day.amount_minor)>highest?BigInt(day.amount_minor):highest,BigInt(0));
 const score=validScore(data?.health_score);
 const rating=validRating(data?.customer_rating);
 const activeEventIds=new Set(eventItems.filter(item=>item.kind==='event'&&item.active!==false).map(item=>item.id));
 const activeSlots=(slots.data??[]).filter(slot=>(!eventFocused||activeEventIds.has(slot.catalogue_id??''))&&slot.active!==false&&!!slot.starts_at&&Number.isFinite(Date.parse(slot.starts_at))&&dayKey(new Date(slot.starts_at))===today);
 const capacityKnown=activeSlots.length>0&&activeSlots.every(slot=>knownCapacity(slot.capacity,slot.reserved));
 const capacity=activeSlots.reduce((total,slot)=>total+(Number.isFinite(slot.capacity)?Math.max(0,slot.capacity??0):0),0);
 const reserved=activeSlots.reduce((total,slot)=>total+(Number.isFinite(slot.reserved)?Math.max(0,slot.reserved??0):0),0);
 const percent=capacity?Math.min(100,Math.round(reserved/capacity*100)):0;
 const byId=new Map(slots.data?.map(slot=>[slot.id,slot]));
 const confirmed=((reservations.data??[]) as Booking[]).filter(item=>item.status==='confirmed').map(item=>{
  const slot=byId.get(item.availability_id??'');
  const time=Date.parse(slot?.starts_at??item.starts_at??'');
  return {...item,time,end:Date.parse(slot?.ends_at??item.ends_at??'')};
 }).filter(row=>!Number.isFinite(row.end)||row.end>now.getTime());
 const activeOrders=(orders.data??[]).filter(item=>['placed','accepted','preparing','ready'].includes(item.status??''));
 const recentReservations=[...confirmed].sort((a,b)=>(Number.isFinite(a.time)?a.time:Infinity)-(Number.isFinite(b.time)?b.time:Infinity)||Date.parse(b.created_at??'')-Date.parse(a.created_at??'')).slice(0,3);
 const recentOrders=newestFirst(activeOrders).slice(0,3);

 const breakdown=(Object.keys(activeLabels) as (keyof typeof activeLabels)[]).flatMap(status=>{
  const count=activeOrders.filter(order=>order.status===status).length;
  return count?[count+' '+(locale==='en-NG'?activeLabels[status].toLowerCase():tr(activeLabels[status]))]:[];
 }).join(' · ');
 if(pending)return <BusinessLoading variant="dashboard" label={tr("Loading dashboard…")}/>;
 return <section className="merchant-overview" aria-label={tr("Business overview")}>
  {stale&&<div className="overview-stale"><p role="status">{tr('Some dashboard data could not be refreshed. Showing the last verified results.')}</p>
   <button className="overview-link" type="button" onClick={onRefresh}>{tr('Retry dashboard refresh')}</button></div>}
  <div className="v2-restaurant-columns"><div className="v2-restaurant-column">
  {canManage&&<article className="overview-card overview-revenue">
   <div className="overview-heading">
    <div>
     <p className="overview-eyebrow">{tr('Today’s revenue')}</p>
     <State variant="metric" loading={overview.loading} error={overview.error} retry={overview.reload}>
      {overview.data&&<p className="overview-value">{payments.has(today)?amount(payments.get(today)!):'—'}</p>}
     </State>
     <p className="overview-caption">{payments.has(today)?tr("Before refunds and fees · all branches"):tr("Daily collections unavailable")}</p>
    </div>
    <button className="overview-link" onClick={()=>onTab('Finance')}>{tr('View balance')}</button>
   </div>
   {businessStatusLoading?<p className="overview-finance-note" role="status">{tr("Checking business verification status…")}</p>
    :businessStatus!=='approved'?<p className="overview-finance-note" role="status">{tr("Financial balances become available after your business is approved.")}</p>
    :finance.error?<State error={finance.error} retry={finance.reload}/>
    :<div className="overview-pair overview-balances">
      <div><p className="overview-caption">{tr('Available balance')}</p><State variant="metric" loading={finance.loading}><strong>{finance.data?amount(finance.data.payableMinor):'—'}</strong></State></div>
      <div><p className="overview-caption">{tr('Customer rating')}</p><strong>{rating!=null?<>{rating.toFixed(1)} <DashboardIcon name="star"/></>:'—'}</strong></div>
     </div>}
  </article>}

  {canManage&&<article className="overview-card overview-health">
   <div className="overview-health-ring" aria-label={score==null?tr('Score unavailable'):tr('{score} out of 100',{score})}>
    <svg aria-hidden="true" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28"/>{score!=null&&<circle cx="32" cy="32" r="28" pathLength="100" strokeDasharray={score+' 100'} stroke={score>=85?'#20b66a':score>=70?'#e6a32b':'#ef4444'}/>}</svg>
    <span>{score??'—'}{score!=null&&<small>/100</small>}</span>
   </div>
   <div><div className="overview-heading"><h2>{tr('Business health')}</h2>{score!=null&&<span className={'overview-status'+(score<85?' overview-order-status':'')}>{score>=85?tr("Excellent"):score>=70?tr("Good"):tr("Needs attention")}</span>}</div>
    <p className="overview-caption">{score!=null?tr("Based on customer reviews and order completion over the last 30 days."):tr("Requires at least five recent reviews and five completed or cancelled orders.")}</p>
    {canViewHealth&&<button type="button" className="v2-health-link" onClick={()=>onTab('Health')}>{tr('View business health')} <span aria-hidden="true">›</span></button>}
   </div>
  </article>}

  <article className="overview-card overview-capacity-card">
   <div className="overview-heading">
    <div><h2>{tr("Today’s capacity")}</h2><p className="overview-caption">{tr(eventFocused?'Ticket capacity · this branch':'Seating capacity · this branch')}</p></div>
    <span className="overview-accent">{capacityKnown?`${reserved} / ${capacity}`:'—'}</span>
   </div>
   <State loading={slots.loading} error={slots.error} retry={slots.reload}>
    {!slots.data?<div className="overview-empty">{tr("Capacity unavailable.")}</div>:activeSlots.length===0
     ? <div className="overview-empty">{tr(eventFocused?'No ticket availability scheduled today.':'No seatings scheduled today.')}</div>
     : !capacityKnown?<div className="overview-empty">{tr("Capacity unavailable.")}</div>: <>
        <div className="overview-capacity" role="progressbar" aria-label={tr("Reserved capacity")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{width:`${percent}%`}}/></div>
        <div className="overview-heading overview-caption"><span>{tr('{count}% booked',{count:percent})}</span><strong>{tr('{count} places available',{count:Math.max(0,capacity-reserved)})}</strong></div>
       </>}
   </State>
  </article>

  </div><div className="v2-restaurant-column">
  <section className="overview-panel overview-metrics" aria-label={tr("Operational totals")}>
   <button className="overview-card overview-metric" onClick={()=>onTab(eventFocused?'Events':'Reservations')}>
    <span className="overview-eyebrow">{tr(eventFocused?'Events':'Reservations')}</span><strong className="overview-value">{eventFocused?activeEventIds.size:overview.loading?'—':(canManage?overview.data?.reservations:reservations.data?.length)??'—'}</strong><span className="overview-caption">{tr(eventFocused||!canManage?'Selected branch':'Across all branches')}</span>
   </button>
   <button className="overview-card overview-metric" onClick={()=>onTab('Orders')}>
    <span className="overview-eyebrow">{tr('Orders')}</span><strong className="overview-value">{overview.loading?'—':(canManage?overview.data?.orders:orders.data?.length)??'—'}</strong><span className="overview-caption">{tr(canManage?"Across all branches":"Selected branch")}</span>
   </button>
  </section>

  <section className="overview-panel overview-tasks">
   <div className="overview-heading v2-task-heading"><div><h2>{tr('Next tasks')}</h2><p className="overview-caption">{tr("Work through these to keep operations moving")}</p></div><span className="overview-count">{tasksPending||tasksUnavailable?'—':confirmed.length+activeOrders.length}</span></div>
   <State loading={tasksPending} error={reservations.error||orders.error} retry={()=>{reservations.reload();orders.reload();}}>
    {tasksUnavailable?<div className="overview-empty">{tr("Branch tasks unavailable.")}</div>:confirmed.length+activeOrders.length===0
     ? <div className="overview-empty">{tr("You’re all caught up. New reservations and orders will appear here.")}</div>
     : <>
        {confirmed.length>0&&<button className="overview-task" onClick={()=>onTab('Reservations')}><span className="overview-task-mark arrival" aria-hidden="true"><DashboardIcon name="clock"/></span><span><strong>{tr(confirmed.length===1?'{count} confirmed reservation':'{count} confirmed reservations',{count:confirmed.length})}</strong><small>{tr("Review guest arrivals and check-ins")}</small></span><span aria-hidden="true"><DashboardIcon name="next"/></span></button>}
        {activeOrders.length>0&&<button className="overview-task" onClick={()=>onTab('Orders')}><span className="overview-task-mark" aria-hidden="true"><DashboardIcon name="order"/></span><span><strong>{tr(activeOrders.length===1?'{count} active order':'{count} active orders',{count:activeOrders.length})}</strong><small>{breakdown}</small></span><span aria-hidden="true"><DashboardIcon name="next"/></span></button>}
       </>}
   </State>
  </section>

  {(canManage||branchSelected&&businessStatus==='approved')&&<section className="overview-panel overview-quick-actions">
   <h2>{tr('Quick actions')}</h2>
   <div className="overview-actions">
    {([{tab:'QR',label:'Scan QR'},{tab:'Menu',label:eventFocused?'Create event':'Add item'},{tab:'Finance',label:owner?'Withdraw':'View finances'}] as {tab:'QR'|'Menu'|'Finance';label:string}[]).filter(item=>item.tab==='Finance'?canManage:item.tab==='Menu'?canManage&&branchSelected:branchSelected&&businessStatus==='approved').map(item=><button className="overview-card" key={item.tab} onClick={()=>onTab(item.tab)}><span aria-hidden="true"><DashboardIcon name={item.tab}/></span>{tr(item.label)}</button>)}
   </div>
  </section>}

  </div></div>
  {canManage&&<section className="overview-card overview-week">
   <h2>{tr('Revenue this week')}</h2>
   <p className="overview-value">{weekAvailable?amount(total.toString()):'—'}</p>
   {!weekAvailable?<p className="overview-caption">{tr("Daily collections unavailable")}</p>:
    <div className="overview-week-days">{days.map(day=>
     <div key={day.date} className="overview-day" aria-current={day.date===today?'date':undefined}>
      <div className="overview-bar-track"><span style={{height:(max?Number(BigInt(day.amount_minor)*BigInt(100)/max):0)+'%'}}/></div>
      <span>{new Intl.DateTimeFormat(locale,{weekday:'short',timeZone:'UTC'}).format(new Date(day.date))}</span>
      <span className="sr-only">{day.date>today?tr("Upcoming"):amount(day.amount_minor)}</span>
     </div>)}</div>}
  </section>}

  <section className="overview-panel overview-list-panel">
   <div className="overview-heading"><div><h2>{tr('Upcoming')}</h2><p className="overview-caption">{tr("Your next confirmed bookings")}</p></div><button className="overview-link" onClick={()=>onTab('Reservations')}>{tr('View all')}</button></div>
   <State loading={reservations.loading} error={reservations.error} retry={reservations.reload}>
    {!reservations.data?<div className="overview-empty">{tr("Reservations unavailable.")}</div>:recentReservations.length===0
     ? <div className="overview-empty">{tr("No upcoming bookings for this branch.")}</div>
     : recentReservations.map(item=>{
       const date=Number.isFinite(item.time)?new Date(item.time):null;
       const format=(options:Intl.DateTimeFormatOptions)=>date?.toLocaleString(locale,{...options,timeZone:zone});
       return <div className="overview-task overview-list-row" key={item.id}>
        <span className="overview-task-mark booking-avatar" aria-hidden="true">{item.guest_name?.trim().charAt(0).toUpperCase()||<DashboardIcon name="clock"/>}</span>
        <span><strong>{item.guest_name?.trim()||tr("Guest reservation")}</strong><small>{date?format({weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hour12:true}):tr('Received {date}',{date:rowDate(item.created_at)})} · {tr(item.guests===1?'{count} guest':'{count} guests',{count:item.guests??1})}</small></span>
        <span className="overview-status">{tr("Confirmed")}</span>
       </div>;
      })}
   </State>
  </section>

  <section className="overview-panel overview-list-panel">
   <div className="overview-heading"><div><h2>{tr("Orders in progress")}</h2><p className="overview-caption">{tr("Selected branch")}</p></div><button className="overview-link" onClick={()=>onTab('Orders')}>{tr('View all')}</button></div>
   <State loading={orders.loading} error={orders.error} retry={orders.reload}>
    {!orders.data?<div className="overview-empty">{tr("Orders unavailable.")}</div>:recentOrders.length===0
     ? <div className="overview-empty">{tr("No active orders for this branch right now.")}</div>
     : recentOrders.map(item=><div className="overview-task overview-list-row" key={item.id}><span className="overview-task-mark" aria-hidden="true"><DashboardIcon name="order"/></span><span><strong>{tr('Order #{id}',{id:item.id.slice(0,8)})}</strong><small>{item.total_minor?money(item.total_minor,item.currency):tr("Amount unavailable")}</small></span><span className="overview-status overview-order-status">{locale==='en-NG'?item.status?.replaceAll('_',' '):tr(activeLabels[item.status as keyof typeof activeLabels]??'Unknown')}</span></div>)}
   </State>
  </section>
 </section>;
}
