'use client';
import {CustomerState as State} from './LoadingFallback';
import {beforeCutoff,canChangeBooking} from './booking-window';
import {useCallback,useEffect,useState} from 'react';
import OrderPickup from './OrderPickup';
import type {ReactNode} from 'react';
import MyTicketsScreen,{type HistoryCard} from '../webapp/screens/MyTicketsScreen';
import type {NavigateFn} from '../webapp/App';
import {More,useResource,usePages,Action,platform,money} from '@faji/web-ui/client';
import type {Schema} from '@faji/web-ui/types';
export default function History({navigate,payment,review}:{navigate:NavigateFn;payment:(hold:Schema<'M5HoldResponse'>,refresh:()=>void)=>ReactNode;review:(resource:string)=>ReactNode}){
 const reservations=usePages<Schema<'ReservationPage'>>('customer/reservations'),orders=usePages<Schema<'OrderPage'>>('customer/orders'),holds=usePages<Schema<'M5HoldPage'>>('customer/paid-holds'),tickets=usePages<Schema<'M5TicketPage'>>('customer/tickets');
 const [now,setNow]=useState(Date.now);
 const [terminalOrders,setTerminalOrders]=useState<Partial<Record<string,'fulfilled'|'cancelled'>>>({});
 const syncOrder=useCallback((id:string,status:string)=>{
  if(status==='fulfilled'||status==='cancelled') setTerminalOrders(previous=>previous[id]===status?previous:{...previous,[id]:status});
 },[]);
 useEffect(()=>{
  const tick=()=>setNow(Date.now());
  const timer=setInterval(tick,1000);
  window.addEventListener('focus',tick);
  return ()=>{clearInterval(timer);window.removeEventListener('focus',tick);};
 },[]);
 const items:HistoryCard[]=[
  ...(reservations.data?.items??[]).filter(row=>!holds.data?.items.some(hold=>hold.reservationId===row.id)).map(row=>({id:row.id,name:`Reservation · ${row.guests} guests`,venue:`Branch ${row.branchId}`,date:`Created ${new Date(row.createdAt).toLocaleString()}`,price:'See reservation record',status:row.status==='missed_order'?'Missed Order':row.status,type:'reservation',group:row.status==='missed_order'?'Missed' as const:row.status==='completed'?'Completed' as const:row.status==='cancelled'?'Cancelled' as const:'Upcoming' as const,reference:row.id,qrToken:row.status==='confirmed'?'fajify:reservation:'+row.id:undefined,actions:<>{row.status==='confirmed'&&<small>Check in from 30 minutes before your visit until the booking ends.</small>}{row.status==='confirmed'&&<Action label="Cancel reservation" run={()=>platform(`customer/reservations/${row.id}/cancellation`,{})} onSuccess={reservations.reload}/ >}{row.status==='completed'&&review(`reservations/${row.id}`)}</>})),
  ...(orders.data?.items??[]).map((row):HistoryCard=>{
   const latest={...row,status:terminalOrders[row.id]??row.status};
   const labels:Record<string,string>={placed:'Placed',accepted:'Accepted',preparing:'Preparing',ready:'Ready',fulfilled:'Completed',cancelled:'Cancelled'};
   const date=new Date(row.createdAt).toLocaleString('en-NG',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Lagos'})+' (Lagos)';
   return {id:row.id,name:'Order',venue:'',date,price:money(row.totalMinor,row.currency),status:labels[latest.status]??'Status unavailable',type:'food',group:'Orders',reference:row.id,actions:<>{latest.status==='fulfilled'&&review(`orders/${row.id}`)}<OrderCancellation order={latest} refresh={orders.reload}/><OrderPickup total={money(row.totalMinor,row.currency)} key={row.id} id={row.id} status={latest.status} onStatus={syncOrder}/></>};
  }),
  ...(holds.data?.items??[]).map((row):HistoryCard=>{
   const status=row.reservationStatus??row.status;
   const eligible=canChangeBooking(row,now);
   const missed=status==='missed_order';
   const quote=row.penaltyMinor!=null&&row.refundMinor!=null?
    'Penalty '+money(row.penaltyMinor,row.currency)+' · Refund '+money(row.refundMinor,row.currency):null;
   const cancelled=['expired','cancelled','late'].includes(status);
   const refresh=()=>{holds.reload();reservations.reload();tickets.reload();};
   const time=(instant:string)=>new Date(instant).toLocaleTimeString('en-NG',{timeZone:'Africa/Lagos',hour:'2-digit',minute:'2-digit'});
   const date=row.startsAt?new Date(row.startsAt).toLocaleDateString('en-NG',{timeZone:'Africa/Lagos',dateStyle:'medium'})+
    ' · '+time(row.startsAt)+(row.endsAt?' – '+time(row.endsAt):'')+' (Lagos)':new Date(row.createdAt).toLocaleString();
   return {
    id:row.id,name:(row.offeringName??(row.kind==='ticket'?'Event ticket':'Reservation'))+' · '+row.quantity+(row.kind==='ticket'?' tickets':row.quantity===1?' guest':' guests'),
    venue:row.branchName??'Branch '+row.branchId,date,price:row.amountMinor?money(row.amountMinor,row.currency):'View payment status',
    status:status==='missed_order'?'Missed Order':status==='checked_in'?'Checked in':status,type:row.reservationId?'reservation':'hold',
    group:cancelled?'Cancelled':missed?'Missed':status==='completed'?'Completed':'Upcoming',reference:row.reservationId??row.id,
    qrToken:status==='confirmed'&&row.reservationId?'fajify:reservation:'+row.reservationId:undefined,
    actions:<>
     {status==='confirmed'&&row.reservationId&&<p>Check-in opens 30 minutes before your visit and closes at the end of your seating.</p>}
      {payment(row,refresh)}
     {missed&&<p>Your payment is on hold. Reschedule at the same price with no penalty, or cancel under the terms below.</p>}
     {row.cancellationKind&&<p>Simulated cancellation processed · {quote}</p>}
     {eligible&&row.reservationId&&row.kind==='reservation'&&<MoveBooking now={now} row={row} refresh={refresh}/>}
     {eligible&&quote&&<p>If you cancel · {quote}</p>}
     {(status==='held'||(eligible&&quote))&&<Action label={status==='held'?'Release hold':'Cancel and refund'} run={async()=>{
      if(window.confirm(status==='held'?'Release these seats?':'Cancel this purchase? '+quote)){
       if(status!=='held'&&!canChangeBooking(row,Date.now())){refresh();return;}
       await platform('customer/paid-holds/'+row.id+'/cancellation',{});
       refresh();
      }
     }}/>}
     {status==='completed'&&row.reservationId&&review('reservations/'+row.reservationId)}
     <button className="faji-outline" onClick={refresh}>Refresh booking</button>
    </>,
   };
  }),
  ...(tickets.data?.items??[]).map(row=>({id:row.id,name:'Event ticket',venue:`Event ${row.eventId}`,date:new Date(row.startsAt).toLocaleString('en-NG',{timeZone:'Africa/Lagos',timeZoneName:'short'}),price:'See payment receipt',status:row.status,type:'ticket',group:row.status==='redeemed'?'Completed' as const:row.status==='revoked'?'Cancelled' as const:'Upcoming' as const,reference:row.id,qrToken:row.status==='issued'?row.qrToken:undefined})),
 ];
 const loading=reservations.loading||orders.loading||holds.loading||tickets.loading;
 const error=reservations.error||orders.error||holds.error||tickets.error;
 const refresh=()=>{reservations.reload();orders.reload();holds.reload();tickets.reload();};
 return <MyTicketsScreen navigate={navigate} liveItems={items} liveLoading={loading} liveError={!!error}
  status={loading||error?<State loading={loading} loadingLabel="Checking bookings and orders" error={error} retry={refresh}/>:undefined}
  pagination={<><More resource={reservations}/><More resource={orders}/><More resource={holds}/><More resource={tickets}/></>}/>;
}

function MoveBooking({now,row,refresh}:{now:number;row:Schema<'M5HoldResponse'>;refresh:()=>void}){
 const [expanded,toggle]=useState(false),[target,select]=useState('');
 const offering=useResource<Schema<'OfferingDetail'>>(expanded?'discovery/offerings/'+row.catalogueId:null);
 const slots=usePages<Schema<'SlotPage'>>(expanded&&offering.data?'discovery/offerings/'+row.catalogueId+'/availability':null,false,50);
 const choices=slots.data?.items.filter(slot=>beforeCutoff(slot.startsAt,row.cancellationCutoffMinutes,now)&&slot.id!==row.availabilityId&&slot.remaining>=row.quantity&&slot.priceMinor&&String(BigInt(slot.priceMinor)*BigInt(offering.data?.package?.pricingModel==="per_group"?1:row.quantity))===row.amountMinor)??[];
 return <div className="faji-stack">
  <button className="faji-outline" aria-expanded={expanded} onClick={()=>toggle(!expanded)}>{expanded?'Close rescheduling':'Reschedule'}</button>
  {expanded&&<>
   <State loading={offering.loading} error={offering.error} retry={offering.reload}/>
   <p>For a different price, cancel this booking first and make a new one. The cancellation penalty applies.</p>
   {offering.data&&<>
   <State loading={slots.loading} error={slots.error} retry={slots.reload}/>
   <label>Same-price seating (Lagos)
    <select value={target} onChange={event=>select(event.target.value)}>
     <option value="">Choose another time</option>
     {choices.map(slot=><option key={slot.id} value={slot.id}>{new Date(slot.startsAt).toLocaleString('en-NG',{timeZone:'Africa/Lagos',dateStyle:'medium',timeStyle:'short'})}</option>)}
    </select>
   </label>
   {!choices.length&&!slots.loading&&!slots.error&&<p>No matching times on the loaded dates.</p>}
   <More resource={slots}/>
   <Action label="Confirm new time" disabled={!choices.some(slot=>slot.id===target)} run={async()=>{
    const next=choices.find(slot=>slot.id===target);
    if(!canChangeBooking(row,Date.now())||!beforeCutoff(next?.startsAt,row.cancellationCutoffMinutes,Date.now())){refresh();select('');return;}
    await platform('customer/paid-holds/'+row.id+'/reschedule',{availabilityId:target});
    toggle(false);select('');refresh();
   }}/>
   </>}
  </>}
 </div>;
}

export function OrderCancellation({order,refresh}:{order:Schema<'OrderView'>;refresh:()=>void}){
 if(order.cancellationPenaltyMinor==null)return null;
 const refund=String(BigInt(order.totalMinor)-BigInt(order.cancellationPenaltyMinor));
 const quote='Penalty '+money(order.cancellationPenaltyMinor,order.currency)+' · Refund '+money(refund,order.currency);
 return <div className="faji-stack">
  <p>{order.status==='cancelled'?'Simulated cancellation processed':'If you cancel'} · {quote}</p>
  {order.status==='placed'&&<Action label="Cancel and refund" run={async()=>{
   if(!window.confirm('Cancel this order? '+quote))return;
   await platform('customer/orders/'+order.id+'/cancellation',{});refresh();
  }}/>}
 </div>;
}
