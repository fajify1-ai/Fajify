'use client';
import {useRef,useState} from 'react';
import {platform} from '@faji/web-ui/client';
import type {MerchantRow} from '@faji/web-ui/types';
import {useBusinessLanguage} from './businessLanguage';
import {reservationArrivalDisplay} from './arrivalDisplay';
import {formatPayoutMinor,readPayoutMinor} from './payoutAmounts';

export type BookingRecord=MerchantRow & {
 availability_id?:string;checked_in_at?:string;guest_name?:string|null;paid?:boolean;can_cancel_with_simulated_refund?:boolean;
 payment_breakdown?:{amount_minor?:string;platform_penalty_minor?:string|null;business_penalty_minor?:string|null;cancellation_refund_minor?:string|null;refunded_minor?:string|null}|null;
 referenceBooking?:unknown;
};
export type ReferenceFood={name:string;quantity:number;unitMinor:string};
type ReferenceBreakdown={phone:string;tableMinor:bigint;foodMinor:bigint;tableNet:bigint;foodNet:bigint;paid:bigint;food:ReferenceFood[]};
export function readReferenceBooking(row:BookingRecord,review=false):ReferenceBreakdown|null{
 if(!review||!row.referenceBooking||typeof row.referenceBooking!=='object'||row.currency!=='NGN'||row.paid!==true)return null;
 const data=row.referenceBooking as {phone?:unknown;tableMinor?:unknown;tableNet?:unknown;foodNet?:unknown;food?:unknown};
 if(typeof data.phone!=='string'||!/^\d{4} \*{3} \d{4}$/.test(data.phone)||!Array.isArray(data.food)||data.food.length>20)return null;
 const tableMinor=readPayoutMinor(data.tableMinor),tableNet=readPayoutMinor(data.tableNet),foodNet=readPayoutMinor(data.foodNet),paid=readPayoutMinor(row.total_minor);
 if(tableMinor===null||tableNet===null||foodNet===null||paid===null||tableNet>tableMinor)return null;
 let foodMinor=BigInt(0);const food:ReferenceFood[]=[];
 for(const value of data.food){if(!value||typeof value!=='object'||typeof value.name!=='string'||!value.name.trim()||!Number.isSafeInteger(value.quantity)||value.quantity<1||value.quantity>100||typeof value.unitMinor!=='string')return null;
  const price=readPayoutMinor(value.unitMinor);if(price===null)return null;foodMinor+=price*BigInt(value.quantity);food.push({name:value.name,quantity:value.quantity,unitMinor:value.unitMinor});}
 if(tableMinor+foodMinor!==paid||foodNet>foodMinor)return null;
 return {phone:data.phone,tableMinor,foodMinor,tableNet,foodNet,paid,food};
}
const zone='Africa/Lagos';
export function DetailHeading({venue,title,back}:{venue?:string;title:string;back:()=>void}){
 const {tr}=useBusinessLanguage();
 return <header className="reference-detail-heading">{venue&&<p>{venue}</p>}<div><button type="button" aria-label={tr('Back')} onClick={back}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m12 5-7 7 7 7M5 12h15"/></svg></button><h1>{title}</h1></div></header>;
}
function QRIcon(){return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"><path d="M3 3h6v6H3zm12 0h6v6h-6zM3 15h6v6H3zm12 0h3v3h3v3h-6zm6 0v1"/></svg>}
function amount(minor:bigint|null,currency?:string){return minor===null?'—':currency&&currency!=='NGN'?currency+' '+(minor/BigInt(100))+'.'+(minor%BigInt(100)).toString().padStart(2,'0'):formatPayoutMinor(minor).replace(/\.00$/,'');}
export function BookingDetail({row,slot,item,branch,venue,canManage,canTransact=true,referenceReview,onCheckIn,onBack,refresh}:{row:BookingRecord;slot?:MerchantRow;item?:MerchantRow;branch:string;venue:string;canManage:boolean;canTransact?:boolean;referenceReview:boolean;onCheckIn:(id:string)=>void;onBack:()=>void;refresh:()=>void}){
 const {tr,locale}=useBusinessLanguage();
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[cancelling,setCancelling]=useState(false);
 const lock=useRef(false);
 const status=row.status??'unknown',name=row.guest_name?.trim()||tr('Guest reservation'),arrival=reservationArrivalDisplay(slot?.starts_at,slot?.ends_at);
 const isConfirmed=status==='confirmed',ended=arrival==='ended',eligibleCheck=canTransact&&isConfirmed&&arrival==='open'&&!!branch;
 const eligibleMiss=canTransact&&isConfirmed&&ended&&!!branch;
 const eligibleCancel=canTransact&&isConfirmed&&!ended&&!!branch&&(row.paid===false||(canManage&&row.can_cancel_with_simulated_refund===true&&row.paid===true));
 const reference=readReferenceBooking(row,referenceReview);
 const paidMinor=readPayoutMinor(row.payment_breakdown?.amount_minor),total=readPayoutMinor(row.total_minor);
 const bookingPaid=reference?.paid??paidMinor??(row.paid===true?total:null);
 const validStart=!!slot?.starts_at&&Number.isFinite(Date.parse(slot.starts_at));
 const fmt=(value:string,options:Intl.DateTimeFormatOptions)=>new Intl.DateTimeFormat(locale,{timeZone:zone,...options}).format(new Date(value));
 const date=validStart?fmt(slot!.starts_at!,{weekday:'short',day:'numeric',month:'short'}):tr('Unavailable');
 const rawTime=validStart?fmt(slot!.starts_at!,{hour:'numeric',minute:'2-digit',hour12:true}):'—',time=locale==='en-NG'?rawTime.toUpperCase():rawTime;
 const late=validStart&&Date.parse(slot!.starts_at!)<(row.checked_in_at?Date.parse(row.checked_in_at):Date.now());
 const statusLabel=status==='missed_order'?'No-show':status==='checked_in'?'Checked in':status[0].toUpperCase()+status.slice(1);
 const money=(value:bigint|null)=>amount(value,row.currency);
 async function transition(next:'checked_in'|'completed'|'missed_order'|'cancelled'){
  if(lock.current||!branch||!canTransact||next==='checked_in'&&!eligibleCheck||next==='missed_order'&&!eligibleMiss||next==='cancelled'&&!eligibleCancel||next==='completed'&&status!=='checked_in')return;
  lock.current=true;setBusy(true);setError('');
  try{
   await platform(branch+'/reservations/'+row.id+'/status',{status:next,...(next==='cancelled'&&row.paid===true?{fullSimulatedRefund:true}:{})},'PATCH');
   setCancelling(false);refresh();
  }catch(e){setError(e instanceof Error?e.message:tr('Unable to update booking.'));}finally{lock.current=false;setBusy(false);}
 }
 if(cancelling)return <section className="v2-booking-detail booking-reference-detail">
  <DetailHeading title={tr('Cancel {name}’s booking?',{name:name.split(' ')[0]})} back={()=>setCancelling(false)}/>
  <article className="booking-reference-card"><h2>{tr('Cancel the reservation for {name}?',{name})}</h2>
   {row.paid===true?<><p><strong>{money(bookingPaid)}</strong></p><p>{tr('This cancels the reservation and records a full simulated refund. No real transfer will be sent.')}</p></>:<p>{tr('This will cancel the unpaid reservation.')}</p>}
   {referenceReview&&<label>{tr('Reason (guest sees this)')}<select defaultValue="closed"><option value="closed">{tr("We're closed tonight")}</option><option value="kitchen">{tr('Kitchen problem')}</option><option value="double">{tr('Double booking')}</option><option value="other">{tr('Other')}</option></select></label>}
  </article>
  {error&&<p role="alert">{tr(error)}</p>}
  <button type="button" className="booking-ref-primary booking-ref-cancel" disabled={busy||!eligibleCancel} onClick={()=>void transition('cancelled')}>{tr(row.paid===true?'Yes, cancel and refund':'Yes, cancel booking')}</button>
  <button type="button" className="booking-ref-secondary" disabled={busy} onClick={()=>setCancelling(false)}>{tr('Keep the booking')}</button>
 </section>;
 return <section className="v2-booking-detail booking-reference-detail" aria-label={tr('Booking details')}>
  <DetailHeading venue={venue} title={tr('Booking details')} back={onBack}/>
  <article className="booking-reference-card booking-reference-identity">
   <div className="booking-ref-profile"><span className="booking-ref-avatar" data-status={status} aria-hidden="true">{Array.from(name)[0].toUpperCase()}</span><div><h2>{name}</h2><p>{reference?.phone??item?.name??tr('Booking details unavailable')}</p></div><span className="booking-ref-pill" data-status={status}>{tr(statusLabel)}</span></div>
   <p className="booking-ref-id" title={row.id}>REF {row.id}</p>
   <div className="booking-ref-metrics">{[['Date',date],['Time',time],['Guests',row.guests??'—']].map(([label,value])=><div key={label}><small>{tr(String(label))}</small><strong>{value}</strong></div>)}</div>
   {isConfirmed&&arrival==='early'&&<p className="booking-ref-arrival" role="status">{tr('Check-in opens 30 minutes before the reservation and closes at the end of the slot.')}</p>}
   {isConfirmed&&late&&<p className="booking-ref-arrival">{tr(ended?'Seating ended · Verify attendance':'Late arrival · Check-in still open')}</p>}
   {row.checked_in_at&&Number.isFinite(Date.parse(row.checked_in_at))&&<p className="booking-ref-arrival">{tr(late?'Arrived late':'Checked in')} · {fmt(row.checked_in_at,{hour:'2-digit',minute:'2-digit'})}</p>}
  </article>
  <article className="booking-reference-card booking-ref-food"><h2>{tr('Food pre-order')}</h2>{reference?.food.length?<>{reference.food.map((food,i)=><div className="booking-ref-money-row" key={i}><span>{food.name} × {food.quantity}</span><span>{money(BigInt(food.unitMinor)*BigInt(food.quantity))}</span></div>)}<div className="booking-ref-total"><span>{tr('Have it ready by {time}',{time})}</span><strong>{money(reference.foodMinor)}</strong></div></>:<p>{tr(reference?'No food pre-order':'Food pre-order details unavailable.')}</p>}</article>
  <article className="booking-reference-card booking-ref-finance"><h2>{tr('Money')}</h2>
   <div className="booking-ref-money-row"><span>{tr(row.paid===true?'Guest paid':'Booking total')}</span><span>{money(row.paid===true?bookingPaid:total)}</span></div>
   <div className="booking-ref-money-row"><span>{tr('Table, you get')}</span><span>{money(reference?.tableNet??null)}</span></div>
   <div className="booking-ref-money-row"><span>{tr('Food, you get')}</span><span>{money(reference?.foodNet??null)}</span></div>
   <div className="booking-ref-total"><span>{tr('You get')}</span><strong className="booking-ref-net">{money(reference?reference.tableNet+reference.foodNet:null)}</strong></div>
   {reference?reference.foodMinor>BigInt(1000000)&&<p>{tr('With food over ₦10,000, Fajify takes only 10% of the table and 10% of the food.')}</p>:<p>{tr('Settlement breakdown unavailable.')}</p>}
   {row.paid===true&&['cancelled','missed_order'].includes(status)&&<p>{tr(status==='cancelled'?'Cancelled · Check refund status':'Payment held · Awaiting customer decision')}{readPayoutMinor(row.payment_breakdown?.refunded_minor)!==null?' · '+money(readPayoutMinor(row.payment_breakdown?.refunded_minor)):''}</p>}
  </article>
  {error&&<p role="alert">{tr(error)}</p>}
  {isConfirmed&&<div className="booking-ref-actions"><button type="button" className="booking-ref-primary" disabled={!eligibleCheck||busy} onClick={()=>onCheckIn(row.id)}><QRIcon/>{tr('Check in guest')}</button><div className="booking-ref-action-pair"><button type="button" className="booking-ref-secondary" disabled={!eligibleMiss||busy} onClick={()=>{if(window.confirm(tr('Mark {name} as a Missed Order? Paid funds stay on hold until the customer chooses to reschedule or cancel.',{name})))void transition('missed_order');}}>{tr('Mark no-show')}</button><button type="button" className="booking-ref-secondary booking-ref-danger" disabled={!eligibleCancel||busy} onClick={()=>setCancelling(true)}>{tr('Cancel booking')}</button></div></div>}
  {status==='checked_in'&&<button className="booking-ref-primary" disabled={busy||!canTransact} onClick={()=>void transition('completed')}>{tr('Mark done')}</button>}
 </section>;
}
