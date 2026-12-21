'use client';
import {CustomerState as State} from './LoadingFallback';
import {useState,useEffect} from 'react';
import {submitPayment} from './SimulatedPayment';
import CheckoutScreen from '../webapp/screens/CheckoutScreen';
import ReservationScreen from '../webapp/screens/ReservationScreen';
import type {NavigateFn} from '../webapp/App';
import {More,useResource,usePages,platform,requestKey,money} from '@faji/web-ui/client';
import type {Schema} from '@faji/web-ui/types';
export default function BookingFlow({id,mode,navigate,open}:{id:string;mode:'reservation'|'checkout';navigate:NavigateFn;open:(screen:string,id?:string)=>void}){
 const item=useResource<Schema<'OfferingDetail'>>(`discovery/offerings/${id}`),slots=usePages<Schema<'SlotPage'>>(`discovery/offerings/${id}/availability`,false,50),profile=useResource<Schema<'ProfileView'>>('customer/profile');
 const isEvent=item.data?.category==='event';
 const inventory=useResource<{data:Schema<'WebEventAvailability'>}>(isEvent?`discovery/events/${id}/availability`:null);
 const [selected,setSelected]=useState<string|null>(null),[party,setGuests]=useState(1),[guestName,setGuestName]=useState<string|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[hold,setHold]=useState<Schema<'M5HoldResponse'>|null>(null),[reservation,setReservation]=useState<Schema<'ReservationView'>|null>(null),[key,setKey]=useState(requestKey);
 // A calendar needs later dates too, even when the first day fills a page.
 useEffect(()=>{
  if(mode==='reservation'&&slots.hasMore&&!slots.loadingMore&&!slots.error&&
   Date.parse(slots.data?.items.at(-1)?.startsAt??'')<Date.now()+31*86400000)void slots.loadMore();
 },[mode,slots]);
 const limits=item.data?.category==='service'?slots.data?.items[0]:undefined;
 const packageLimits=item.data?.package;
 const minGuests=packageLimits?.minGuests??limits?.minParty??1;
 const maxGuests=Math.min(50,isEvent?(inventory.data?.data.remaining??0):packageLimits?.maxGuests??limits?.maxParty??50);
 const guests=hold?.quantity??Math.max(minGuests,Math.min(maxGuests,party));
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
  if(busy||reservation)return;
  if(!item.data||!name.trim()||name.length>120){setError('Enter a guest name up to 120 characters.');return;}
  setBusy(true);setError('');if(selected===null&&selection)setSelected(selection);
  try{
   if(hold){
    try{await submitPayment(hold.paymentIntentId);}finally{payment.reload();}
    return;
   }
   if(item.data.customerReservationEnabled){setReservation(await platform<Schema<'ReservationView'>>('customer/reservations',{availabilityId:selection,guests,guestName:name,requestKey:key}));}
   else setHold(await platform<Schema<'M5HoldResponse'>>('customer/paid-holds',{kind:item.data.category==='event'?'ticket':'reservation',sourceId:item.data.category==='event'?id:selection,quantity:guests,expectedAmountMinor:total,guestName:name,requestKey:key}));
  }catch(error){setError(error instanceof Error?error.message:'Booking unavailable.');}finally{setBusy(false);}
 }
 if(item.loading||item.error||!item.data)return <State loading={item.loading} error={item.error} retry={item.reload}/>;
 if(mode==='reservation'&&!isEvent&&slots.loading)return <State loading/>;
 if(item.data.category==='package'&&!packageLimits)return <State error="This package is not ready for booking."/>;
 if(!isEvent&&minGuests>maxGuests)return <State error="The configured guest count is unavailable online."/>;
 if(isEvent&&(inventory.loading||inventory.error||!item.data.event)){
  return <State loading={inventory.loading} error={inventory.error||(!item.data.event?'This event has no published schedule.':'')} retry={inventory.reload}/>;
 }
 const detail=item.data,total=hold?.amountMinor??String(BigInt(detail.category==="service"?(slot?.priceMinor??detail.priceMinor):detail.priceMinor)*BigInt(detail.package?.pricingModel==='per_group'?1:guests)),price=money(total,hold?.currency??detail.currency);
 if(mode==='reservation'&&!isEvent)return <ReservationScreen key={id} venueId={id} navigate={navigate} live={{minGuests,maxGuests,slots:slots.data?.items.map(s=>({...s,fee:detail.category==="service"&&s.priceMinor?money(s.priceMinor,detail.currency):undefined}))??[],selectedSlot:selection,selectSlot:value=>revise(()=>setSelected(value)),guests,setGuests:value=>revise(()=>{setGuests(value);setSelected(slot&&slot.remaining>=value?slot.id:"")}),price,availabilityPending:slots.loadingMore,availabilityHasMore:slots.hasMore,availabilityError:!!slots.error,onBack:()=>open('offering',id),status:<><State loading={slots.loading} error={slots.error} retry={slots.reload}/>{slots.loadingMore?<p role="status">Loading more dates…</p>:<More resource={slots}/>}</>,onContinue:()=>open('checkout',id)}}/>;
 const paid=payment.data?.status==='succeeded';
 const expired=!!hold&&!paid&&(expiredId===hold.id||Date.parse(hold.expiresAt)<=Date.now());
 const safeTotal=Number(total);if(!Number.isSafeInteger(safeTotal))return <State error="This amount cannot be displayed safely. Contact the venue before continuing."/>;
 const startsAt=isEvent?detail.event?.startsAt:slot?.startsAt;
 const date=startsAt?new Date(startsAt).toLocaleDateString('en-NG',{timeZone:'Africa/Lagos'}):'Date unavailable';
 const time=startsAt?new Date(startsAt).toLocaleTimeString('en-NG',{timeZone:'Africa/Lagos',timeZoneName:'short',hour:'2-digit',minute:'2-digit'}):'Time unavailable';
 const availabilitySelected=isEvent?guests<=maxGuests:!!slot&&slot.remaining>=guests;
 return <CheckoutScreen key={id} venueId={id} navigate={navigate} bookingDate={date} bookingTime={time} connected={{
  purchaseLabel:isEvent?'Event tickets':detail.package?'Package booking':'Reservation',
  freeReservation:detail.customerReservationEnabled,
  ticketQuantity:isEvent?{max:maxGuests,disabled:busy||!!hold,onChange:value=>revise(()=>setGuests(value))}:undefined,
  venue:{
   name:detail.name,location:detail.branchName,image:detail.media[0]?.url??'',date,time,
   inclusions:detail.package?detail.package.components.map(component=>({icon:'✓',label:`${component.quantity} × ${component.name}`})):[{icon:'✓',label:detail.name}],
   guests:isEvent?`${guests} tickets`:`${guests} guests`,basePrice:safeTotal/100,discount:0,
  },
  guests,
  canEdit:!hold&&!reservation&&!busy,
  onBack:()=>open(isEvent?'eventDetail':hold?'offering':'reservation',id),
  onEdit:()=>open('reservation',id),
  onPay:()=>void submit(),
  busy,
  canPay:!reservation&&!expired&&(hold?payment.data?.status==='pending':availabilitySelected),
  confirmed:reservation?.status==='confirmed',
  actionLabel:reservation?'Reservation submitted':paid?'Paid':expired?'Hold expired':hold?'Pay now':detail.customerReservationEnabled?'Reserve a place':'Hold a place',
  payment:<div className="connected-adapter faji-stack">
   <label>Guest name<input required maxLength={120} disabled={!!hold||!!reservation} value={name} onChange={event=>setGuestName(event.target.value)}/></label>
   <p>{paid?'Payment confirmed. View your booking or ticket below.':expired?'Start a new booking to try again.':hold?'Pay before your hold expires to confirm.':detail.customerReservationEnabled?'The server confirms availability when you submit.':!availabilitySelected&&isEvent?'There are no tickets available.':'Capacity and final price are determined by the server when you request a hold.'}</p>
   {!detail.customerReservationEnabled&&<p>Simulation only · Your receipt is saved to your account.</p>}
  </div>,
  status:<>
   <State error={error}/>
   {reservation&&<p role="status">Reservation {reservation.id}: {reservation.status}</p>}
   {hold&&<>
    {!paid&&<p role="status">Hold expires {new Date(hold.expiresAt).toLocaleString()}</p>}
    <State loading={payment.loading} error={payment.error} retry={payment.reload}/>
    {payment.data&&<p>Simulated payment: {payment.data.status}</p>}
    <button className="faji-outline" onClick={payment.reload}>Refresh payment status</button>
    {paid&&<a href={`/receipts/${hold.paymentIntentId}`}>View payment receipt</a>}
   </>}
   <button className="faji-outline" onClick={()=>open('myTickets')}>Bookings & tickets</button>
  </>,
 }}/>;
}
