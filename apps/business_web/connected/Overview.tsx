'use client';
import { useBusinessLanguage } from './businessLanguage';
import DashboardIcon from './DashboardIcon';
import {money} from '@faji/web-ui/client';
import {BusinessState as State,BusinessLoading} from './BusinessLoading';
import type {BusinessOverview,MerchantRow} from '@faji/web-ui/types';

type Resource<T>={data:T|null;loading:boolean;error:string;reload:()=>void};
type Finance={payableMinor:string;recoveryDebtMinor:string};
type Tab='Reservations'|'Orders'|'Menu'|'QR'|'Finance';

type Booking=MerchantRow & {availability_id?:string;guest_name?:string|null};
const zone='Africa/Lagos';
const dayKey=(date:Date)=>new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
const amount=(minor:string)=>money(minor).replace(/\.00$/,'');
function rowDate(value?:string){
 if(!value)return 'Date not provided';
 const date=new Date(value);
 return Number.isNaN(date.getTime())?'Date not provided':new Intl.DateTimeFormat('en-NG',{day:'numeric',month:'short'}).format(date);
}

function newestFirst(items:MerchantRow[]){
 return [...items].sort((a,b)=>{
  const aTime=a.created_at?new Date(a.created_at).getTime():Number.NEGATIVE_INFINITY;
  const bTime=b.created_at?new Date(b.created_at).getTime():Number.NEGATIVE_INFINITY;
  return (Number.isNaN(bTime)?Number.NEGATIVE_INFINITY:bTime)-(Number.isNaN(aTime)?Number.NEGATIVE_INFINITY:aTime);
 });
}

export default function Overview({owner=false,overview,finance,businessStatus,businessStatusLoading,workspaceLoading=false,slots,reservations,orders,onTab}:{owner?:boolean;overview:Resource<BusinessOverview>;finance:Resource<Finance>;businessStatus?:string;businessStatusLoading:boolean;workspaceLoading?:boolean;slots:Resource<MerchantRow[]>;reservations:Resource<MerchantRow[]>;orders:Resource<MerchantRow[]>;onTab:(tab:Tab)=>void}){
const { tr } = useBusinessLanguage();
   const pending=workspaceLoading||overview.loading;
 const tasksPending=workspaceLoading||reservations.loading||orders.loading;
 const tasksUnavailable=Boolean(reservations.error||orders.error)||!reservations.data||!orders.data;
 const data=overview.data;
 const now=new Date();
 const today=dayKey(now);
 const monday=new Date(today+'T00:00:00Z');
 monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);
 const payments=new Map((data?.collections_available?data.daily_collections??[]:[]).map(d=>[d.date,d.amount_minor]));
 const days=Array.from({length:7},(_,i)=>{
  const date=new Date(monday.getTime()+i*86400000).toISOString().slice(0,10);
  return {date,amount_minor:payments.get(date)??'0'};
 });
 const weekAvailable=days.every(d=>d.date>today||payments.has(d.date));
 const total=days.reduce((sum,day)=>sum+BigInt(day.amount_minor),BigInt(0));
 const max=days.reduce((highest,day)=>BigInt(day.amount_minor)>highest?BigInt(day.amount_minor):highest,BigInt(0));
 const score=data?.health_score;
 const activeSlots=(slots.data??[]).filter(slot=>slot.active!==false&&!!slot.starts_at&&Number.isFinite(Date.parse(slot.starts_at))&&dayKey(new Date(slot.starts_at))===today);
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

 const breakdown=['placed','accepted','preparing','ready'].flatMap((status,i)=>{
  const count=activeOrders.filter(order=>order.status===status).length;
  return count?[count+' '+['new','accepted','preparing','ready'][i]]:[];
 }).join(' · ');
 if(pending)return <BusinessLoading variant="dashboard" label="Loading dashboard…"/>;
 return <section className="merchant-overview" aria-label="Business overview">
  <article className="overview-card overview-revenue">
   <div className="overview-heading">
    <div>
     <p className="overview-eyebrow">{tr('Today’s revenue')}</p>
     <State variant="metric" loading={overview.loading} error={overview.error} retry={overview.reload}>
      {overview.data&&<p className="overview-value">{payments.has(today)?amount(payments.get(today)!):'—'}</p>}
     </State>
     <p className="overview-caption">{payments.has(today)?'Before refunds and fees · all branches':'Daily collections unavailable'}</p>
    </div>
    <button className="overview-link" onClick={()=>onTab('Finance')}>{tr('View balance')}</button>
   </div>
   {businessStatusLoading?<p className="overview-finance-note" role="status">Checking business verification status…</p>
    :businessStatus!=='approved'?<p className="overview-finance-note" role="status">Financial balances become available after your business is approved.</p>
    :finance.error?<State error={finance.error} retry={finance.reload}/>
    :<div className="overview-pair overview-balances">
      <div><p className="overview-caption">{tr('Available balance')}</p><State variant="metric" loading={finance.loading}>{finance.data&&<strong>{amount(finance.data.payableMinor)}</strong>}</State></div>
      <div><p className="overview-caption">{tr('Customer rating')}</p><strong>{data?.customer_rating!=null?<>{data.customer_rating.toFixed(1)} <DashboardIcon name="star"/></>:'—'}</strong></div>
     </div>}
  </article>

  <article className="overview-card overview-health">
   <div className="overview-health-ring" aria-label={score==null?'Score unavailable':score+' out of 100'}>
    <svg aria-hidden="true" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28"/>{score!=null&&<circle cx="32" cy="32" r="28" pathLength="100" strokeDasharray={score+' 100'} stroke={score>=85?'#20b66a':score>=70?'#e6a32b':'#ef4444'}/>}</svg>
    <span>{score??'—'}{score!=null&&<small>/100</small>}</span>
   </div>
   <div><div className="overview-heading"><h2>{tr('Business health')}</h2>{score!=null&&<span className={'overview-status'+(score<85?' overview-order-status':'')}>{score>=85?'Excellent':score>=70?'Good':'Needs attention'}</span>}</div>
    <p className="overview-caption">{score!=null?'Based on customer reviews and order completion over the last 30 days.':'Requires at least five recent reviews and five completed or cancelled orders.'}</p>
   </div>
  </article>

  <article className="overview-card overview-capacity-card">
   <div className="overview-heading">
    <div><h2>Today’s capacity</h2><p className="overview-caption">Seating capacity · this branch</p></div>
    <span className="overview-accent">{slots.data?`${reserved} / ${capacity}`:'—'}</span>
   </div>
   <State loading={slots.loading} error={slots.error} retry={slots.reload}>
    {!slots.data?<div className="overview-empty">Capacity unavailable.</div>:activeSlots.length===0
     ? <div className="overview-empty">No seatings scheduled today.</div>
     : <>
        <div className="overview-capacity" role="progressbar" aria-label="Reserved capacity" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{width:`${percent}%`}}/></div>
        <div className="overview-heading overview-caption"><span>{percent}% booked</span><strong>{Math.max(0,capacity-reserved)} places available</strong></div>
       </>}
   </State>
  </article>

  <section className="overview-panel overview-metrics" aria-label="Operational totals">
   <button className="overview-card overview-metric" onClick={()=>onTab('Reservations')}>
    <span className="overview-eyebrow">{tr('Reservations')}</span><strong className="overview-value">{overview.loading?'—':overview.data?.reservations??'—'}</strong><span className="overview-caption">Across all branches</span>
   </button>
   <button className="overview-card overview-metric" onClick={()=>onTab('Orders')}>
    <span className="overview-eyebrow">{tr('Orders')}</span><strong className="overview-value">{overview.loading?'—':overview.data?.orders??'—'}</strong><span className="overview-caption">Across all branches</span>
   </button>
  </section>

  <section className="overview-panel overview-tasks">
   <div className="overview-heading"><div><h2>{tr('Next tasks')}</h2><p className="overview-caption">Work through these to keep operations moving</p></div><span className="overview-count">{tasksPending||tasksUnavailable?'—':confirmed.length+activeOrders.length}</span></div>
   <State loading={tasksPending} error={reservations.error||orders.error} retry={()=>{reservations.reload();orders.reload();}}>
    {tasksUnavailable?<div className="overview-empty">Branch tasks unavailable.</div>:confirmed.length+activeOrders.length===0
     ? <div className="overview-empty">You’re all caught up. New reservations and orders will appear here.</div>
     : <>
        {confirmed.length>0&&<button className="overview-task" onClick={()=>onTab('Reservations')}><span className="overview-task-mark arrival" aria-hidden="true"><DashboardIcon name="clock"/></span><span><strong>{confirmed.length} confirmed {confirmed.length===1?'reservation':'reservations'}</strong><small>Review guest arrivals and check-ins</small></span><span aria-hidden="true"><DashboardIcon name="next"/></span></button>}
        {activeOrders.length>0&&<button className="overview-task" onClick={()=>onTab('Orders')}><span className="overview-task-mark" aria-hidden="true"><DashboardIcon name="order"/></span><span><strong>{activeOrders.length} active {activeOrders.length===1?'order':'orders'}</strong><small>{breakdown}</small></span><span aria-hidden="true"><DashboardIcon name="next"/></span></button>}
       </>}
   </State>
  </section>

  <section className="overview-panel overview-quick-actions">
   <h2>{tr('Quick actions')}</h2>
   <div className="overview-actions">
    {([{tab:'QR',label:'Scan QR'},{tab:'Menu',label:'Add item'},{tab:'Finance',label:owner?'Withdraw':'View finances'}] as {tab:'QR'|'Menu'|'Finance';label:string}[]).map(item=><button className="overview-card" key={item.tab} onClick={()=>onTab(item.tab)}><span aria-hidden="true"><DashboardIcon name={item.tab}/></span>{tr(item.label)}</button>)}
   </div>
  </section>

  <section className="overview-card overview-week">
   <h2>{tr('Revenue this week')}</h2>
   <p className="overview-value">{weekAvailable?amount(total.toString()):'—'}</p>
   {!weekAvailable?<p className="overview-caption">Daily collections unavailable</p>:
    <div className="overview-week-days">{days.map(day=>
     <div key={day.date} className="overview-day" aria-current={day.date===today?'date':undefined}>
      <div className="overview-bar-track"><span style={{height:(max?Number(BigInt(day.amount_minor)*BigInt(100)/max):0)+'%'}}/></div>
      <span>{new Intl.DateTimeFormat('en-NG',{weekday:'short',timeZone:'UTC'}).format(new Date(day.date))}</span>
      <span className="sr-only">{day.date>today?'Upcoming':amount(day.amount_minor)}</span>
     </div>)}</div>}
  </section>

  <section className="overview-panel overview-list-panel">
   <div className="overview-heading"><div><h2>{tr('Upcoming')}</h2><p className="overview-caption">Your next confirmed bookings</p></div><button className="overview-link" onClick={()=>onTab('Reservations')}>{tr('View all')}</button></div>
   <State loading={reservations.loading} error={reservations.error} retry={reservations.reload}>
    {!reservations.data?<div className="overview-empty">Reservations unavailable.</div>:recentReservations.length===0
     ? <div className="overview-empty">No upcoming bookings for this branch.</div>
     : recentReservations.map(item=>{
       const date=Number.isFinite(item.time)?new Date(item.time):null;
       const format=(options:Intl.DateTimeFormatOptions)=>date?.toLocaleString('en-NG',{...options,timeZone:zone});
       return <div className="overview-task overview-list-row" key={item.id}>
        <span className="overview-task-mark booking-date">{date?<><small>{format({weekday:'short'})}</small>{format({day:'numeric'})}</>:<DashboardIcon name="clock"/>}</span>
        <span><strong>{item.guest_name?.trim()||'Guest reservation'}</strong><small>{date?format({hour:'2-digit',minute:'2-digit',hour12:true}):'Received '+rowDate(item.created_at)} · {item.guests??1} {item.guests===1?'guest':'guests'}</small></span>
        <span className="overview-status">Confirmed</span>
       </div>;
      })}
   </State>
  </section>

  <section className="overview-panel overview-list-panel">
   <div className="overview-heading"><div><h2>Orders in progress</h2><p className="overview-caption">Selected branch</p></div><button className="overview-link" onClick={()=>onTab('Orders')}>{tr('View all')}</button></div>
   <State loading={orders.loading} error={orders.error} retry={orders.reload}>
    {!orders.data?<div className="overview-empty">Orders unavailable.</div>:recentOrders.length===0
     ? <div className="overview-empty">No active orders for this branch right now.</div>
     : recentOrders.map(item=><div className="overview-task overview-list-row" key={item.id}><span className="overview-task-mark" aria-hidden="true"><DashboardIcon name="order"/></span><span><strong>Order #{item.id.slice(0,8)}</strong><small>{item.total_minor?money(item.total_minor,item.currency):'Amount unavailable'}</small></span><span className="overview-status overview-order-status">{item.status?.replaceAll('_',' ')}</span></div>)}
   </State>
  </section>
 </section>;
}
