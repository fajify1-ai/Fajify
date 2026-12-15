'use client';
import OrderPickup from './OrderPickup';
import type {ReactNode} from 'react';
import MyTicketsScreen,{type HistoryCard} from '../webapp/screens/MyTicketsScreen';
import type {NavigateFn} from '../webapp/App';
import {State,More,usePages,Action,platform,money} from '@faji/web-ui/client';
import type {Schema} from '@faji/web-ui/types';
export default function History({navigate,payment,review}:{navigate:NavigateFn;payment:(hold:Schema<'M5HoldResponse'>,refresh:()=>void)=>ReactNode;review:(resource:string)=>ReactNode}){
 const reservations=usePages<Schema<'ReservationPage'>>('customer/reservations'),orders=usePages<Schema<'OrderPage'>>('customer/orders'),holds=usePages<Schema<'M5HoldPage'>>('customer/paid-holds'),tickets=usePages<Schema<'M5TicketPage'>>('customer/tickets');
 const items:HistoryCard[]=[
  ...(reservations.data?.items??[]).filter(row=>!holds.data?.items.some(hold=>hold.reservationId===row.id)).map(row=>({id:row.id,name:`Reservation · ${row.guests} guests`,venue:`Branch ${row.branchId}`,date:`Created ${new Date(row.createdAt).toLocaleString()}`,price:'See reservation record',status:row.status,type:'reservation',group:row.status==='completed'?'Completed' as const:row.status==='cancelled'?'Cancelled' as const:'Upcoming' as const,reference:row.id,qrToken:row.status==='confirmed'?'fajify:reservation:'+row.id:undefined,actions:<>{row.status==='confirmed'&&<small>Check in from 30 minutes before your visit until the booking ends.</small>}{row.status==='confirmed'&&<Action label="Cancel reservation" run={()=>platform(`customer/reservations/${row.id}/cancellation`,{})} onSuccess={reservations.reload}/ >}{row.status==='completed'&&review(`reservations/${row.id}`)}</>})),
  ...(orders.data?.items??[]).map(row=>({id:row.id,name:'Order',venue:`Branch ${row.branchId}`,date:`Created ${new Date(row.createdAt).toLocaleString()}`,price:money(row.totalMinor,row.currency),status:row.status,type:'food',group:'Orders' as const,reference:row.id,actions:<>{row.status==='fulfilled'&&review(`orders/${row.id}`)}<OrderPickup total={money(row.totalMinor,row.currency)} key={row.id} id={row.id} status={row.status}/></>})),
  ...(holds.data?.items??[]).map((row):HistoryCard=>{
   const status=row.reservationStatus??row.status;
   const cancelled=['expired','cancelled','late'].includes(status);
   const refresh=()=>{holds.reload();reservations.reload();tickets.reload();};
   const time=(instant:string)=>new Date(instant).toLocaleTimeString('en-NG',{timeZone:'Africa/Lagos',hour:'2-digit',minute:'2-digit'});
   const date=row.startsAt?new Date(row.startsAt).toLocaleDateString('en-NG',{timeZone:'Africa/Lagos',dateStyle:'medium'})+
    ' · '+time(row.startsAt)+(row.endsAt?' – '+time(row.endsAt):'')+' (Lagos)':new Date(row.createdAt).toLocaleString();
   return {
    id:row.id,name:(row.offeringName??(row.kind==='ticket'?'Event ticket':'Reservation'))+' · '+row.quantity+(row.kind==='ticket'?' tickets':row.quantity===1?' guest':' guests'),
    venue:row.branchName??'Branch '+row.branchId,date,price:row.amountMinor?money(row.amountMinor,row.currency):'View payment status',
    status:status==='checked_in'?'Checked in':status,type:row.reservationId?'reservation':'hold',
    group:cancelled?'Cancelled':status==='completed'?'Completed':'Upcoming',reference:row.reservationId??row.id,
    qrToken:status==='confirmed'&&row.reservationId?'fajify:reservation:'+row.reservationId:undefined,
    actions:<>
     {status==='confirmed'&&row.reservationId&&<p>Check-in opens 30 minutes before your visit and closes at the end of your seating.</p>}
     {payment(row,refresh)}
     {row.kind==='reservation'&&['held','confirmed'].includes(status)&&<Action label={status==='held'?'Release hold':'Cancel reservation'} run={async()=>{
      if(window.confirm(status==='held'?'Release these seats?':'Cancel this reservation and request a refund under the booking terms?')){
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
 return <MyTicketsScreen navigate={navigate} liveItems={items} status={<><button className="faji-outline" onClick={()=>{reservations.reload();orders.reload();holds.reload();tickets.reload();}}>Refresh bookings & tickets</button><State loading={reservations.loading||orders.loading||holds.loading||tickets.loading} error={reservations.error||orders.error||holds.error||tickets.error} retry={()=>{reservations.reload();orders.reload();holds.reload();tickets.reload();}}/></>} pagination={<><More resource={reservations}/><More resource={orders}/><More resource={holds}/><More resource={tickets}/></>}/>;
}
