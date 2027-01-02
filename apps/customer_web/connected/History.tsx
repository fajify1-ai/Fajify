'use client';
import {CustomerAction as Action,CustomerMore as More} from './CustomerUI';
import { quantityLabel } from "../webapp/locales/transactionQuantity";
import { useCustomerLanguage } from "../webapp/store/customerLanguage";
import {CustomerState as State} from './LoadingFallback';
import {beforeCutoff,canChangeBooking} from './booking-window';
import {useCallback,useEffect,useState} from 'react';
import OrderPickup from './OrderPickup';
import type {ReactNode} from 'react';
import MyTicketsScreen,{type HistoryCard} from '../webapp/screens/MyTicketsScreen';
import type {NavigateFn} from '../webapp/App';
import {useResource,usePages,platform,money} from '@faji/web-ui/client';
import type {Schema} from '@faji/web-ui/types';
import type {TicketMetadata} from './ticketCheckout';
import {activityContext,activityToken} from './activityContext';
export default function History({navigate,payment,review,openSupport}:{navigate:NavigateFn;payment:(hold:Schema<'M5HoldResponse'>,refresh:()=>void)=>ReactNode;review:(resource:string)=>ReactNode;openSupport?:(token:string)=>void}){
  const { locale, tr } = useCustomerLanguage();
 const reservations=usePages<Schema<'ReservationPage'>>('customer/reservations'),orders=usePages<Schema<'OrderPage'>>('customer/orders'),holds=usePages<Schema<'M5HoldPage'>>('customer/paid-holds'),tickets=usePages<Schema<'M5TicketPage'>>('customer/tickets');
 const [now,setNow]=useState(Date.now);
 const [terminalOrders,setTerminalOrders]=useState<Partial<Record<string,'fulfilled'|'cancelled'>>>({});
 const syncOrder=useCallback((id:string,status:string)=>{
  if(status==='fulfilled'||status==='cancelled') setTerminalOrders(previous=>previous[id]===status?previous:{...previous,[id]:status});
 },[]);
 useEffect(()=>{
  const tick=()=>setNow(Date.now());
  const timer=setInterval(tick,1000);
  const onFocus=()=>{tick();tickets.reload();};
  window.addEventListener('focus',onFocus);
  return ()=>{clearInterval(timer);window.removeEventListener('focus',onFocus);};
 },[tickets.reload]);
 const support=(kind:string,id:string)=>{const context=activityContext(kind,id);return openSupport&&context?<button className="faji-outline" onClick={()=>openSupport(activityToken(context))}>{tr('Contact support')}</button>:null;};
 const items:HistoryCard[]=[
  ...(reservations.data?.items??[]).filter(row=>!holds.data?.items.some(hold=>hold.reservationId===row.id)).map(row=>({id:row.id,name:tr("Reservation")+" · "+quantityLabel(tr,row.guests,"guest"),venue:tr("Branch {id}",{id:row.branchId}),date:tr("Created {date}",{date:new Date(row.createdAt).toLocaleString(locale,{timeZone:"Africa/Lagos"})}),price:tr("See reservation record"),status:row.status,type:'reservation',group:row.status==='missed_order'?'Missed' as const:row.status==='completed'?'Completed' as const:row.status==='cancelled'?'Cancelled' as const:'Upcoming' as const,reference:row.id,actions:<>{row.status==='confirmed'&&<small>{tr("Check in from 30 minutes before your visit until the booking ends.")}</small>}{row.status==='confirmed'&&<Action label="Cancel reservation" run={()=>platform(`customer/reservations/${row.id}/cancellation`,{})} onSuccess={reservations.reload}/ >}{row.status==='completed'&&review(`reservations/${row.id}`)}{support('reservation',row.id)}</>})),
  ...(orders.data?.items??[]).map((row):HistoryCard=>{
   const latest={...row,status:terminalOrders[row.id]??row.status};
   const date=new Date(row.createdAt).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Lagos'})+' (Lagos)';
   return {id:row.id,name:tr("Order"),venue:'',date,price:money(row.totalMinor,row.currency),status:latest.status,type:'food',group:'Orders',reference:row.id,actions:<>{latest.status==='fulfilled'&&review(`orders/${row.id}`)}<OrderCancellation order={latest} refresh={orders.reload}/><OrderPickup total={money(row.totalMinor,row.currency)} key={row.id} id={row.id} status={latest.status} onStatus={syncOrder}/>{support('order',row.id)}</>};
  }),
  ...(holds.data?.items??[]).map((row:Schema<'M5HoldResponse'>&TicketMetadata):HistoryCard=>{
   const status=row.reservationStatus??row.status;
   const eligible=canChangeBooking(row,now);
   const missed=status==='missed_order';
   const quote=row.penaltyMinor!=null&&row.refundMinor!=null?
    tr("Penalty {penalty} · Refund {refund}",{penalty:money(row.penaltyMinor,row.currency),refund:money(row.refundMinor,row.currency)}):null;
   const cancelled=['expired','cancelled','late'].includes(status);
   const refresh=()=>{holds.reload();reservations.reload();tickets.reload();};
   const time=(instant:string)=>new Date(instant).toLocaleTimeString(locale,{timeZone:'Africa/Lagos',hour:'2-digit',minute:'2-digit'});
   const date=row.startsAt?new Date(row.startsAt).toLocaleDateString(locale,{timeZone:'Africa/Lagos',dateStyle:'medium'})+
    ' · '+time(row.startsAt)+(row.endsAt?' – '+time(row.endsAt):'')+' (Lagos)':new Date(row.createdAt).toLocaleString(locale,{timeZone:'Africa/Lagos'});
   return {
    id:row.id,name:(row.offeringName??(row.kind==='ticket'?tr("Event ticket"):tr("Reservation")))+(row.ticketClassName?' · '+row.ticketClassName:'')+' · '+quantityLabel(tr,row.quantity,row.kind==='ticket'?'ticket':'guest'),
    venue:row.branchName??tr("Branch {id}",{id:row.branchId}),date,price:row.amountMinor?money(row.amountMinor,row.currency):tr("View payment status"),
    status,type:row.reservationId?'reservation':'hold',
    group:cancelled?"Cancelled":missed?"Missed":status==="completed"?"Completed":"Upcoming",reference:row.reservationId??row.id,
    actions:<>
     {status==='confirmed'&&row.reservationId&&<p>{tr("Check-in opens 30 minutes before your visit and closes at the end of your seating.")}</p>}
      {payment(row,refresh)}
     {missed&&<p>{tr("Your payment is on hold. Reschedule at the same price with no penalty, or cancel under the terms below.")}</p>}
     {row.cancellationKind&&<p>{tr("Simulated cancellation processed · {quote}",{quote:quote??""})}</p>}
     {eligible&&row.reservationId&&row.kind==='reservation'&&<MoveBooking now={now} row={row} refresh={refresh}/>}
     {eligible&&quote&&<p>{tr("If you cancel · {quote}",{quote})}</p>}
     {(status==='held'||(eligible&&quote))&&<Action label={status==='held'?"Release hold":"Cancel and refund"} run={async()=>{
      if(window.confirm(status==='held'?tr("Release these seats?"):tr("Cancel this purchase? {quote}",{quote:quote??""}))){
       if(status!=='held'&&!canChangeBooking(row,Date.now())){refresh();return;}
       await platform('customer/paid-holds/'+row.id+'/cancellation',{});
       refresh();
      }
     }}/>}
     {status==='completed'&&row.reservationId&&review('reservations/'+row.reservationId)}
     {row.reservationId&&support('reservation',row.reservationId)}
     <button className="faji-outline" onClick={refresh}>{tr("Refresh booking")}</button>
    </>,
   };
  }),
  ...(tickets.data?.items??[]).map((row:Schema<'M5TicketPage'>['items'][number]&TicketMetadata)=>({id:row.id,name:tr("Event ticket")+(row.ticketClassName?' · '+row.ticketClassName:''),venue:tr("Event {id}",{id:row.eventId}),date:new Date(row.startsAt).toLocaleString(locale,{timeZone:'Africa/Lagos',timeZoneName:'short'}),price:tr("See payment receipt"),status:row.status,type:'ticket',group:row.status==='redeemed'?'Completed' as const:row.status==='revoked'?'Cancelled' as const:'Upcoming' as const,reference:row.id,qrToken:row.status==='issued'?row.qrToken:undefined,actions:<button className="faji-outline" onClick={tickets.reload}>{tr("Refresh booking")}</button>})),
 ];
 const loading=reservations.loading||orders.loading||holds.loading||tickets.loading;
 const error=reservations.error||orders.error||holds.error||tickets.error;
 const refresh=()=>{reservations.reload();orders.reload();holds.reload();tickets.reload();};
 return <MyTicketsScreen navigate={navigate} liveItems={items} liveLoading={loading} liveError={!!error}
  status={loading||error?<State loading={loading} loadingLabel={tr("Checking bookings and orders")} error={error} retry={refresh}/>:undefined}
  pagination={<><More resource={reservations}/><More resource={orders}/><More resource={holds}/><More resource={tickets}/></>}/>;
}

function MoveBooking({now,row,refresh}:{now:number;row:Schema<'M5HoldResponse'>;refresh:()=>void}){
  const { locale, tr } = useCustomerLanguage();
 const [expanded,toggle]=useState(false),[target,select]=useState('');
 const offering=useResource<Schema<'OfferingDetail'>>(expanded?'discovery/offerings/'+row.catalogueId:null);
 const slots=usePages<Schema<'SlotPage'>>(expanded&&offering.data?'discovery/offerings/'+row.catalogueId+'/availability':null,false,50);
 const choices=slots.data?.items.filter(slot=>beforeCutoff(slot.startsAt,row.cancellationCutoffMinutes,now)&&slot.id!==row.availabilityId&&slot.remaining>=row.quantity&&slot.priceMinor&&String(BigInt(slot.priceMinor)*BigInt(offering.data?.package?.pricingModel==="per_group"?1:row.quantity))===row.amountMinor)??[];
 return <div className="faji-stack">
  <button className="faji-outline" aria-expanded={expanded} onClick={()=>toggle(!expanded)}>{expanded?tr("Close rescheduling"):tr("Reschedule")}</button>
  {expanded&&<>
   <State loading={offering.loading} error={offering.error} retry={offering.reload}/>
   <p>{tr("For a different price, cancel this booking first and make a new one. The cancellation penalty applies.")}</p>
   {offering.data&&<>
   <State loading={slots.loading} error={slots.error} retry={slots.reload}/>
   <label>{tr("Same-price seating (Lagos)")}
    <select value={target} onChange={event=>select(event.target.value)}>
     <option value="">{tr("Choose another time")}</option>
     {choices.map(slot=><option key={slot.id} value={slot.id}>{new Date(slot.startsAt).toLocaleString(locale,{timeZone:'Africa/Lagos',dateStyle:'medium',timeStyle:'short'})}</option>)}
    </select>
   </label>
   {!choices.length&&!slots.loading&&!slots.error&&<p>{tr("No matching times on the loaded dates.")}</p>}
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
  const { tr } = useCustomerLanguage();
 if(order.cancellationPenaltyMinor==null)return null;
 const refund=String(BigInt(order.totalMinor)-BigInt(order.cancellationPenaltyMinor));
 const quote=tr("Penalty {penalty} · Refund {refund}",{penalty:money(order.cancellationPenaltyMinor,order.currency),refund:money(refund,order.currency)});
 return <div className="faji-stack">
  <p>{tr(order.status==="cancelled"?"Simulated cancellation processed · {quote}":"If you cancel · {quote}",{quote})}</p>
  {order.status==='placed'&&<Action label="Cancel and refund" run={async()=>{
   if(!window.confirm(tr("Cancel this order? {quote}",{quote})))return;
   await platform('customer/orders/'+order.id+'/cancellation',{});refresh();
  }}/>}
 </div>;
}
