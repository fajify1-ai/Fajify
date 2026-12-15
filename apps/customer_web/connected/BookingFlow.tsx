'use client';
import {useState,useEffect} from 'react';
import {submitPayment} from './SimulatedPayment';
import CheckoutScreen from '../webapp/screens/CheckoutScreen';
import ReservationScreen from '../webapp/screens/ReservationScreen';
import type {NavigateFn} from '../webapp/App';
import {State,More,useResource,usePages,platform,requestKey,money} from '@faji/web-ui/client';
import type {Schema} from '@faji/web-ui/types';
export default function BookingFlow({id,mode,navigate,open}:{id:string;mode:'reservation'|'checkout';navigate:NavigateFn;open:(screen:string,id?:string)=>void}){
 const item=useResource<Schema<'OfferingDetail'>>(`discovery/offerings/${id}`),slots=usePages<Schema<'SlotPage'>>(`discovery/offerings/${id}/availability`,false,50),profile=useResource<Schema<'ProfileView'>>('customer/profile');
 const [selected,setSelected]=useState<string|null>(null),[party,setGuests]=useState(1),[guestName,setGuestName]=useState<string|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[hold,setHold]=useState<Schema<'M5HoldResponse'>|null>(null),[reservation,setReservation]=useState<Schema<'ReservationView'>|null>(null),[key,setKey]=useState(requestKey);
 // A calendar needs later dates too, even when the first day fills a page.
 useEffect(()=>{
  if(mode==='reservation'&&slots.hasMore&&!slots.loadingMore&&!slots.error&&
   Date.parse(slots.data?.items.at(-1)?.startsAt??'')<Date.now()+31*86400000)void slots.loadMore();
 },[mode,slots]);
 const limits=item.data?.category==='service'?slots.data?.items[0]:undefined;
 const minGuests=limits?.minParty??1,maxGuests=limits?.maxParty??50,guests=Math.max(minGuests,Math.min(maxGuests,party));
 const selection=selected??slots.data?.items.find(slot=>slot.remaining>=guests)?.id??'',slot=slots.data?.items.find(value=>value.id===selection),name=guestName??profile.data?.displayName??'';
 const payment=useResource<Schema<'PaymentStatusResponse'>>(hold?`customer/payments/${hold.paymentIntentId}`:null);
 const [expiredId,expire]=useState('');
 useEffect(()=>{
  if(!hold)return;
  const timer=setTimeout(()=>expire(hold.id),Math.max(0,Date.parse(hold.expiresAt)-Date.now()));
  return ()=>clearTimeout(timer);
 },[hold]);
 const revise=(next:()=>void)=>{if(hold||reservation)return;next();setKey(requestKey());};
 async function submit(){
  if(!item.data||!name.trim()||name.length>120){setError('Enter a guest name up to 120 characters.');return;}
  setBusy(true);setError('');if(selected===null&&selection)setSelected(selection);
  try{
   if(hold){
    try{await submitPayment(hold.paymentIntentId);}finally{payment.reload();}
    return;
   }
   if(item.data.customerReservationEnabled){setReservation(await platform<Schema<'ReservationView'>>('customer/reservations',{availabilityId:selection,guests,guestName:name,requestKey:key}));}
   else setHold(await platform<Schema<'M5HoldResponse'>>('customer/paid-holds',{kind:item.data.category==='event'?'ticket':'reservation',sourceId:item.data.category==='event'?id:selection,quantity:guests,expectedAmountMinor:item.data.category==="service"?total:undefined,guestName:name,requestKey:key}));
  }catch(error){setError(error instanceof Error?error.message:'Booking unavailable.');}finally{setBusy(false);}
 }
 if(item.loading||item.error||!item.data)return <State loading={item.loading} error={item.error} retry={item.reload}/>;
 if(mode==='reservation'&&slots.loading)return <State loading/>;
 const detail=item.data,total=hold?.amountMinor??String(BigInt(detail.category==="service"?(slot?.priceMinor??detail.priceMinor):detail.priceMinor)*BigInt(detail.package?.pricingModel==='per_group'?1:guests)),price=money(total,hold?.currency??detail.currency);
 if(mode==='reservation')return <ReservationScreen key={id} venueId={id} navigate={navigate} live={{minGuests,maxGuests,slots:slots.data?.items.map(s=>({...s,fee:detail.category==="service"&&s.priceMinor?money(s.priceMinor,detail.currency):undefined}))??[],selectedSlot:selection,selectSlot:value=>revise(()=>setSelected(value)),guests,setGuests:value=>revise(()=>{setGuests(value);setSelected(slot&&slot.remaining>=value?slot.id:"")}),price,onBack:()=>open('offering',id),status:<><State loading={slots.loading} error={slots.error} retry={slots.reload}/>{slots.data?.items.length===0&&<p role="status">No available times. Check another date or return to the venue.</p>}{slots.loadingMore?<p role="status">Loading more dates…</p>:<More resource={slots}/>}</>,onContinue:()=>open('checkout',id)}}/>;
 const paid=payment.data?.status==='succeeded';
 const expired=!!hold&&!paid&&(expiredId===hold.id||Date.parse(hold.expiresAt)<=Date.now());
 const safeTotal=Number(total);if(!Number.isSafeInteger(safeTotal))return <State error="This amount cannot be displayed safely. Contact the venue before continuing."/>;
 return <CheckoutScreen key={`${id}:${selection}:${guests}`} venueId={id} navigate={navigate} bookingDate={slot?new Date(slot.startsAt).toLocaleDateString('en-NG',{timeZone:'Africa/Lagos'}):undefined} bookingTime={slot?new Date(slot.startsAt).toLocaleTimeString('en-NG',{timeZone:'Africa/Lagos',timeZoneName:'short',hour:'2-digit',minute:'2-digit'}):undefined} connected={{purchaseLabel:detail.category==='event'?'Event tickets':detail.package?'Package booking':'Reservation',venue:{name:detail.name,location:detail.branchName,image:detail.media[0]?.url??'',inclusions:detail.package?detail.package.components.map(component=>({icon:'✓',label:`${component.quantity} × ${component.name}`})):[{icon:'✓',label:detail.name}],date:slot?new Date(slot.startsAt).toLocaleDateString('en-NG',{timeZone:'Africa/Lagos'}):'See event details',time:slot?new Date(slot.startsAt).toLocaleTimeString('en-NG',{timeZone:'Africa/Lagos',timeZoneName:'short'}):'Venue schedule',guests:`${guests} Guests`,basePrice:safeTotal/100,discount:0},guests,onBack:()=>open(detail.category==='event'||hold?'offering':'reservation',id),onEdit:()=>{if(!hold&&!reservation)open('reservation',id);else setError('A submitted hold or reservation cannot be edited here. Start another booking from discovery.');},onPay:()=>void submit(),busy,canPay:!reservation&&!expired&&(!hold||payment.data?.status==='pending')&&(detail.category==='event'||!!hold||!!slot&&slot.remaining>=guests),confirmed:reservation?.status==='confirmed',actionLabel:reservation?'Reservation submitted':paid?'Paid':expired?'Hold expired':hold?'Pay now':detail.customerReservationEnabled?'Reserve a place':'Hold a place',payment:<div className="connected-adapter faji-stack"><label>Guest name<input required maxLength={120} disabled={!!hold||!!reservation} value={name} onChange={event=>setGuestName(event.target.value)}/></label><p>{paid?'Payment confirmed. View your booking or ticket below.':expired?'Start a new booking to try again.':hold?'Pay before your hold expires to confirm.':detail.customerReservationEnabled?'The server confirms availability when you submit.':'Capacity and final price are determined by the server when you request a hold.'}</p><p>Simulation only · Your receipt is saved to your account.</p></div>,status:<><State error={error}/>{reservation&&<p role="status">Reservation {reservation.id}: {reservation.status}</p>}{hold&&<>{!paid&&<p role="status">Hold expires {new Date(hold.expiresAt).toLocaleString()}</p>}<State loading={payment.loading} error={payment.error} retry={payment.reload}/>{payment.data&&<p>Simulated payment: {payment.data.status}</p>}<button className="faji-outline" onClick={payment.reload}>Refresh payment status</button>{payment.data?.status==='succeeded'&&<a href={`/receipts/${hold.paymentIntentId}`}>View payment receipt</a>}</>}<button className="faji-outline" onClick={()=>open('myTickets')}>Bookings & tickets</button></>}}/>;
}
