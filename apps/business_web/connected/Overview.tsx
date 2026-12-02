'use client';
import {money} from '@faji/web-ui/client';
import {BusinessState as State,BusinessLoading} from './BusinessLoading';
import type {BusinessOverview,MerchantRow} from '@faji/web-ui/types';

type Resource<T>={data:T|null;loading:boolean;error:string;reload:()=>void};
type Finance={payableMinor:string;recoveryDebtMinor:string};
type Tab='Reservations'|'Orders'|'Menu'|'QR'|'Finance';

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

export default function Overview({overview,finance,businessStatus,businessStatusLoading,workspaceLoading=false,slots,reservations,orders,onTab}:{overview:Resource<BusinessOverview>;finance:Resource<Finance>;businessStatus?:string;businessStatusLoading:boolean;workspaceLoading?:boolean;slots:Resource<MerchantRow[]>;reservations:Resource<MerchantRow[]>;orders:Resource<MerchantRow[]>;onTab:(tab:Tab)=>void}){
 const pending=workspaceLoading||overview.loading;
 const tasksPending=workspaceLoading||reservations.loading||orders.loading;
 const tasksUnavailable=Boolean(reservations.error||orders.error)||!reservations.data||!orders.data;
 const data=overview.data;
 const days=data?.collections_available?data.daily_collections??[]:[];
 const total=days.reduce((sum,day)=>sum+BigInt(day.amount_minor),BigInt(0));
 const max=days.reduce((highest,day)=>BigInt(day.amount_minor)>highest?BigInt(day.amount_minor):highest,BigInt(0));
 const score=data?.health_score;
 const activeSlots=(slots.data??[]).filter(slot=>slot.active!==false&&(!slot.ends_at||new Date(slot.ends_at).getTime()>Date.now()));
 const capacity=activeSlots.reduce((total,slot)=>total+(Number.isFinite(slot.capacity)?Math.max(0,slot.capacity??0):0),0);
 const reserved=activeSlots.reduce((total,slot)=>total+(Number.isFinite(slot.reserved)?Math.max(0,slot.reserved??0):0),0);
 const percent=capacity?Math.min(100,Math.round(reserved/capacity*100)):0;
 const confirmed=(reservations.data??[]).filter(item=>item.status==='confirmed');
 const activeOrders=(orders.data??[]).filter(item=>['placed','accepted','preparing','ready'].includes(item.status??''));
 const recentReservations=newestFirst(confirmed).slice(0,3);
 const recentOrders=newestFirst(activeOrders).slice(0,3);

 if(pending)return <BusinessLoading variant="dashboard" label="Loading dashboard…"/>;
 return <section className="merchant-overview" aria-label="Business overview">
  <article className="overview-card overview-revenue">
   <div className="overview-heading">
    <div>
     <p className="overview-eyebrow">{days.length?"Today’s gross collections":"Fulfilled order value"}</p>
     <State variant="metric" loading={overview.loading} error={overview.error} retry={overview.reload}>
      {overview.data&&<p className="overview-value">{money(days.at(-1)?.amount_minor??overview.data.fulfilled_order_total_minor)}</p>}
     </State>
     <p className="overview-caption">{days.length?"Verified payments before refunds and fees · all branches":"Total completed order value · all branches"}</p>
    </div>
    <button className="overview-link" onClick={()=>onTab('Finance')}>View balance <span aria-hidden="true">→</span></button>
   </div>
   {businessStatusLoading?<p className="overview-finance-note" role="status">Checking business verification status…</p>
    :businessStatus!=='approved'?<p className="overview-finance-note" role="status">Financial balances become available after your business is approved. You can continue using your dashboard while verification is pending.</p>
    :finance.error?<State error={finance.error} retry={finance.reload}/>
    :<div className="overview-pair overview-balances">
      <div><p className="overview-caption">Available balance</p><State variant="metric" loading={finance.loading}>{finance.data&&<strong>{money(finance.data.payableMinor)}</strong>}</State></div>
      <div><p className="overview-caption">Customer rating</p><strong>{data?.customer_rating!=null?`${data.customer_rating.toFixed(1)} ★ (${data.review_count} reviews)`:'—'}</strong></div>
     </div>}
  </article>

  <article className="overview-card overview-health"><div className="overview-health-ring" aria-hidden="true" style={score!=null?{borderColor:score>=85?'#16a34a':score>=70?'#f59e0b':'#ef4444'}:undefined}>{score??'—'}</div><div><h2>Business health {score!=null&&<span className="overview-status">{score>=85?'Excellent':score>=70?'Good':'Needs attention'}</span>}</h2><p className="overview-caption">{score!=null?`${score}/100 · 30-day review satisfaction and order completion rate`:'Requires at least five recent reviews and five completed or cancelled orders.'}</p></div></article>

  <article className="overview-card overview-capacity-card">
   <div className="overview-heading">
    <div><h2>Scheduled capacity</h2><p className="overview-caption">Active upcoming slots · selected branch</p></div>
    <span className="overview-accent">{slots.data?`${reserved} / ${capacity}`:'—'}</span>
   </div>
   <State loading={slots.loading} error={slots.error} retry={slots.reload}>
    {!slots.data?<div className="overview-empty">Capacity unavailable.</div>:activeSlots.length===0
     ? <div className="overview-empty">No active capacity is scheduled for this branch.</div>
     : <>
        <div className="overview-capacity" role="progressbar" aria-label="Reserved capacity" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{width:`${percent}%`}}/></div>
        <div className="overview-heading overview-caption"><span>{percent}% booked</span><strong>{Math.max(0,capacity-reserved)} places available</strong></div>
       </>}
   </State>
  </article>

  <section className="overview-panel overview-metrics" aria-label="Operational totals">
   <button className="overview-card overview-metric" onClick={()=>onTab('Reservations')}>
    <span className="overview-eyebrow">Reservations</span><strong className="overview-value">{overview.loading?'—':overview.data?.reservations??'—'}</strong><span className="overview-caption">Across all branches <span aria-hidden="true">→</span></span>
   </button>
   <button className="overview-card overview-metric" onClick={()=>onTab('Orders')}>
    <span className="overview-eyebrow">Orders</span><strong className="overview-value">{overview.loading?'—':overview.data?.orders??'—'}</strong><span className="overview-caption">Across all branches <span aria-hidden="true">→</span></span>
   </button>
  </section>

  <section className="overview-panel overview-tasks">
   <div className="overview-heading"><div><h2>Next tasks</h2><p className="overview-caption">Keep your branch operations moving.</p></div><span className="overview-count">{tasksPending||tasksUnavailable?'—':confirmed.length+activeOrders.length}</span></div>
   <State loading={tasksPending} error={reservations.error||orders.error} retry={()=>{reservations.reload();orders.reload();}}>
    {tasksUnavailable?<div className="overview-empty">Branch tasks unavailable.</div>:confirmed.length+activeOrders.length===0
     ? <div className="overview-empty">You’re all caught up. New reservations and orders will appear here.</div>
     : <>
        {confirmed.length>0&&<button className="overview-task" onClick={()=>onTab('Reservations')}><span className="overview-task-mark" aria-hidden="true">◷</span><span><strong>{confirmed.length} confirmed {confirmed.length===1?'reservation':'reservations'}</strong><small>Review guest arrivals and check-ins</small></span><span aria-hidden="true">›</span></button>}
        {activeOrders.length>0&&<button className="overview-task" onClick={()=>onTab('Orders')}><span className="overview-task-mark" aria-hidden="true">▣</span><span><strong>{activeOrders.length} active {activeOrders.length===1?'order':'orders'}</strong><small>Review preparation and fulfilment</small></span><span aria-hidden="true">›</span></button>}
       </>}
   </State>
  </section>

  <section className="overview-panel overview-quick-actions">
   <h2>Quick actions</h2>
   <div className="overview-actions">
    {([{tab:'QR',icon:'▦',label:'Scan QR'},{tab:'Menu',icon:'+',label:'Add item'},{tab:'Finance',icon:'₦',label:'View finances'}] as {tab:Tab;icon:string;label:string}[]).map(item=><button className="overview-card" key={item.tab} onClick={()=>onTab(item.tab)}><span aria-hidden="true">{item.icon}</span>{item.label}</button>)}
   </div>
  </section>

  <section className="overview-card overview-week"><div className="overview-heading"><h2>Gross collections · last 7 days</h2></div><p className="overview-value">{days.length?money(total.toString()):'—'}</p><p className="overview-caption">{days.length?'Verified payments before refunds and fees':'Daily collections unavailable'}</p>{days.length>0&&<div className="overview-week-days">{days.map(day=><div key={day.date} className="overview-day"><div className="overview-bar-track"><span style={{height:`${max?Number(BigInt(day.amount_minor)*BigInt(100)/max):0}%`}}/></div><span>{new Intl.DateTimeFormat('en-NG',{weekday:'short',timeZone:'UTC'}).format(new Date(day.date))}</span><span className="sr-only">{money(day.amount_minor)}</span></div>)}</div>}</section>

  <section className="overview-panel overview-list-panel">
   <div className="overview-heading"><div><h2>Recent reservations</h2><p className="overview-caption">Confirmed reservations · selected branch</p></div><button className="overview-link" onClick={()=>onTab('Reservations')}>View all <span aria-hidden="true">→</span></button></div>
   <State loading={reservations.loading} error={reservations.error} retry={reservations.reload}>
    {!reservations.data?<div className="overview-empty">Reservations unavailable.</div>:recentReservations.length===0
     ? <div className="overview-empty">No confirmed reservations for this branch yet.</div>
     : recentReservations.map(item=><div className="overview-task overview-list-row" key={item.id}><span className="overview-task-mark" aria-hidden="true">◷</span><span><strong>{item.guests??1} {item.guests===1?'guest':'guests'}</strong><small>Received {rowDate(item.created_at)} · {item.id.slice(0,8)}</small></span><span className="overview-status">Confirmed</span></div>)}
   </State>
  </section>

  <section className="overview-panel overview-list-panel">
   <div className="overview-heading"><div><h2>Orders in progress</h2><p className="overview-caption">Selected branch</p></div><button className="overview-link" onClick={()=>onTab('Orders')}>View all <span aria-hidden="true">→</span></button></div>
   <State loading={orders.loading} error={orders.error} retry={orders.reload}>
    {!orders.data?<div className="overview-empty">Orders unavailable.</div>:recentOrders.length===0
     ? <div className="overview-empty">No active orders for this branch right now.</div>
     : recentOrders.map(item=><div className="overview-task overview-list-row" key={item.id}><span className="overview-task-mark" aria-hidden="true">▣</span><span><strong>{item.status?.replaceAll('_',' ')}</strong><small>{item.id.slice(0,8)} · {item.total_minor?money(item.total_minor,item.currency):'Amount unavailable'}</small></span><span className="overview-status overview-order-status">{item.status?.replaceAll('_',' ')}</span></div>)}
   </State>
  </section>
 </section>;
}
