'use client';
import {CustomerMore as More} from './CustomerUI';
import {transactionStatus} from "../webapp/locales/transactionStatus";
import { quantityLabel } from "../webapp/locales/transactionQuantity";
import { useCustomerLanguage } from "../webapp/store/customerLanguage";
import {CustomerState as State} from './LoadingFallback';
import {useState,useEffect,useRef} from 'react';
import {submitPayment} from './SimulatedPayment';
import {isVerifiedPayment,visiblePaymentStatus} from './paymentVerification';
import {directPlanBookingAllowed,matchesPlanOffering,planHoldInput,planRequestKey,revalidatePlanSelection,type PlanBookingSelection} from './planBookingContext';
import CheckoutScreen from '../webapp/screens/CheckoutScreen';
import ReservationScreen from '../webapp/screens/ReservationScreen';
import type {NavigateFn} from '../webapp/App';
import {useResource,usePages,platform,requestKey,money} from '@faji/web-ui/client';
import type {Schema} from '@faji/web-ui/types';
import {metadataAmounts,validPromoCode,validTicketClasses,validTicketQuote,type TicketClasses,type TicketMetadata,type TicketQuote} from './ticketCheckout';
type CheckoutHold=Pick<Schema<'M5HoldResponse'>,'id'|'paymentIntentId'|'expiresAt'|'quantity'|'amountMinor'>&{currency?:string}&TicketMetadata;
export default function BookingFlow({id,mode,navigate,open,planSelection}:{id:string;mode:'reservation'|'checkout';navigate:NavigateFn;open:(screen:string,id?:string)=>void;planSelection?:PlanBookingSelection}){
  const { locale, tr } = useCustomerLanguage();
 const item=useResource<Schema<'OfferingDetail'>>(`discovery/offerings/${id}`),slots=usePages<Schema<'SlotPage'>>(`discovery/offerings/${id}/availability`,false,50),profile=useResource<Schema<'ProfileView'>>('customer/profile');
 const isEvent=item.data?.category==='event';
 const inventory=useResource<{data:Schema<'WebEventAvailability'>}>(isEvent?`discovery/events/${id}/availability`:null);
 const classes=useResource<TicketClasses>(isEvent?'discovery/events/'+id+'/ticket-classes':null);
 const [classId,setClassId]=useState(''),[promoInput,setPromoInput]=useState(''),[promo,setPromo]=useState(''),[promoError,setPromoError]=useState(''),[quoteRevision,setQuoteRevision]=useState(0);
 const [quoteResult,setQuoteResult]=useState<{key:string;quote?:TicketQuote;error?:string}>();
 const submitLock=useRef(false);
 const [selected,setSelected]=useState<string|null>(null),[party,setGuests]=useState(1),[guestName,setGuestName]=useState<string|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[hold,setHold]=useState<CheckoutHold|null>(null),[reservation,setReservation]=useState<Schema<'ReservationView'>|null>(null),[key,setKey]=useState(()=>planSelection?planRequestKey(planSelection):requestKey());
 // A calendar needs later dates too, even when the first day fills a page.
 useEffect(()=>{
  if(slots.hasMore&&!slots.loadingMore&&!slots.error&&
   (planSelection&&!slots.data?.items.some(slot=>slot.id===planSelection.availabilityId) || mode==='reservation'&&Date.parse(slots.data?.items.at(-1)?.startsAt??'')<Date.now()+31*86400000))void slots.loadMore();
 },[mode,slots,planSelection]);
 const limits=item.data?.category==='service'?slots.data?.items[0]:undefined;
 const packageLimits=item.data?.package;
 const minGuests=packageLimits?.minGuests??limits?.minParty??1;
 const tiers=validTicketClasses(classes.data)?classes.data:null;
 const activeClasses=tiers?.items.filter(row=>row.active)??[];
 const selectedClass=activeClasses.find(row=>row.id===classId);
 const maxGuests=Math.min(50,isEvent?Math.min(inventory.data?.data.remaining??0,tiers?.legacy?50:selectedClass?.remaining??0):packageLimits?.maxGuests??limits?.maxParty??50);
 const guests=hold?.quantity??planSelection?.guests??Math.max(minGuests,Math.min(maxGuests,party));
 const selection=planSelection?.availabilityId??selected??slots.data?.items.find(slot=>slot.remaining>=guests)?.id??'',slot=slots.data?.items.find(value=>value.id===selection),name=guestName??profile.data?.displayName??'';
 const payment=useResource<Schema<'PaymentStatusResponse'>>(hold?`customer/payments/${hold.paymentIntentId}`:null);
 const [expiredId,expire]=useState('');
 useEffect(()=>{
  if(!hold)return;
  const timer=setTimeout(()=>expire(hold.id),Math.max(0,Date.parse(hold.expiresAt)-Date.now()));
  return ()=>clearTimeout(timer);
 },[hold]);
 const revise=(next:()=>void)=>{if(hold||reservation||submitLock.current)return;next();setError('');if(!planSelection)setKey(requestKey());};
 const quoteKey=isEvent&&!hold&&!reservation&&tiers&&(tiers.legacy||selectedClass)&&guests<=maxGuests?JSON.stringify({sourceId:id,quantity:guests,...(selectedClass?{ticketClassId:selectedClass.id}:{}),...(promo?{promoCode:promo}:{})}):'';
 const scopedQuote=quoteResult?.key===quoteKey?quoteResult:undefined;
 useEffect(()=>{
  if(!quoteKey)return;
  let live=true;setQuoteResult(undefined);
  void platform<unknown>('customer/paid-holds/ticket-quote',JSON.parse(quoteKey)).then(value=>{
   if(!validTicketQuote(value))throw new Error('Ticket price unavailable.');
   if(live)setQuoteResult({key:quoteKey,quote:value});
  }).catch(reason=>{if(live)setQuoteResult({key:quoteKey,error:reason instanceof Error?reason.message:'Ticket price unavailable.'});});
  return()=>{live=false};
 },[quoteKey,quoteRevision]);
 const quote=scopedQuote?.quote;
 const planMatches=!planSelection||!!item.data&&matchesPlanOffering(planSelection,item.data,slot);
 function applyPromo(){const code=validPromoCode(promoInput);if(!code){setPromoError('Enter a valid promo code.');return;}setPromoError('');revise(()=>{setQuoteResult(undefined);setPromo(code);setPromoInput(code);setQuoteRevision(n=>n+1);});}
 function removePromo(){setPromoError('');revise(()=>{setPromo('');setPromoInput('');});}
 async function submit(){
  if(busy||reservation||submitLock.current||(!hold&&isEvent&&!quote)||(!hold&&!planMatches)||(planSelection&&!directPlanBookingAllowed(planSelection)))return;
  if(!item.data||!name.trim()||name.length>120){setError("Enter a guest name up to 120 characters.");return;}
  submitLock.current=true;setBusy(true);setError('');if(selected===null&&selection)setSelected(selection);
  try{
   if(hold){
    try{await submitPayment(hold.paymentIntentId);}finally{payment.reload();}
    return;
   }
   if(planSelection){
    const currentPlan=await platform<Schema<'CustomerSavedPlanView'>>('plans/'+planSelection.planId);
    const currentRecommendations=await platform<Schema<'CustomerPlanRecommendationPage'>>('plans/'+planSelection.planId+'/recommendations');
    revalidatePlanSelection(planSelection,currentPlan,currentRecommendations);
    const currentOffering=await platform<Schema<'OfferingDetail'>>('discovery/offerings/'+id);
    if(!matchesPlanOffering(planSelection,currentOffering,slot))throw Error('Offering details changed. Open Saved Plans and choose again.');
    // The paid plan API checks revision/slot and amount atomically. Free and
    // free reservation API has a narrower contract; cross-check before using it.
    // Ticket holds are not entered through a plan because they lack a slot/revision.
    if(planSelection.method==='paid_hold'){
      const result=await platform<Schema<'CustomerPlanBookingHoldView'>>('plans/'+planSelection.planId+'/booking-holds',planHoldInput(planSelection,name));
      if(result.catalogueId!==id||result.availabilityId!==selection||result.quantity!==guests||
        result.amountMinor!==planSelection.totalMinor||result.currency!==planSelection.currency)throw Error('Booking details changed. Check My Bookings before trying again.');
      setHold(result);return;
    }
    if(planSelection.method==='free_reservation'){
      const result=await platform<Schema<'ReservationView'>>('customer/reservations',{availabilityId:selection,guests,guestName:name.trim(),requestKey:key});
      if(result.availabilityId!==selection||result.businessId!==planSelection.businessId||result.branchId!==planSelection.branchId||result.guests!==guests)throw Error('Reservation details changed. Check My Bookings before trying again.');
      setReservation(result);return;
    }
   }
   if(!isEvent&&item.data.customerReservationEnabled){setReservation(await platform<Schema<'ReservationView'>>('customer/reservations',{availabilityId:selection,guests,guestName:name,requestKey:key}));}
   else setHold(await platform<Schema<'M5HoldResponse'>&TicketMetadata>('customer/paid-holds',{kind:item.data.category==='event'?'ticket':'reservation',sourceId:item.data.category==='event'?id:selection,quantity:guests,expectedAmountMinor:total,guestName:name,requestKey:key,...(isEvent&&selectedClass?{ticketClassId:selectedClass.id}:{}),...(isEvent&&promo?{promoCode:promo}:{})}));
  }catch(error){setError(error instanceof Error?error.message:"Booking unavailable.");}finally{submitLock.current=false;setBusy(false);}
 }
 if(item.loading||item.error||!item.data)return <State loading={item.loading} error={item.error} retry={item.reload}/>;
 if((mode==='reservation'||planSelection)&&!isEvent&&(slots.loading||!slot&&slots.loadingMore))return <State loading/>;
 if(item.data.category==='package'&&!packageLimits)return <State error="This package is not ready for booking."/>;
 if(planSelection&&!hold&&!reservation&&!planMatches)return <main className="faji-stack p-5"><State error="Your selected experience or time is no longer available at that price." retry={slots.reload}/><button className="faji-outline" onClick={()=>open('savedPlans')}>{tr('My plans')}</button></main>;
 if(!isEvent&&minGuests>maxGuests&&!planSelection)return <State error="The configured guest count is unavailable online."/>;
 if(isEvent&&!hold&&(inventory.loading||inventory.error||!item.data.event)){
  return <State loading={inventory.loading} error={inventory.error||(!item.data.event?'This event has no published schedule.':'')} retry={inventory.reload}/>;
 }
 if(isEvent&&!hold&&(classes.loading||classes.error||!tiers))return <State loading={classes.loading} error={classes.error||(!classes.loading&&!tiers?'Ticket classes unavailable.':'')} retry={classes.reload}/>;
 const detail=item.data,total=hold?.amountMinor??(isEvent?quote?.amountMinor??'0':planSelection?.totalMinor??String(BigInt(detail.category==="service"?(slot?.priceMinor??detail.priceMinor):detail.priceMinor)*BigInt(detail.package?.pricingModel==='per_group'?1:guests))),price=money(total,hold?.currency??detail.currency);
 if(mode==='reservation'&&!isEvent)return <ReservationScreen key={id} venueId={id} navigate={navigate} live={{minGuests,maxGuests,slots:slots.data?.items.map(s=>({...s,fee:detail.category==="service"&&s.priceMinor?money(s.priceMinor,detail.currency):undefined}))??[],selectedSlot:selection,selectSlot:value=>revise(()=>setSelected(value)),guests,setGuests:value=>revise(()=>{setGuests(value);setSelected(slot&&slot.remaining>=value?slot.id:"")}),price,availabilityPending:slots.loadingMore,availabilityHasMore:slots.hasMore,availabilityError:!!slots.error,onBack:()=>open('offering',id),status:<><State loading={slots.loading} error={slots.error} retry={slots.reload}/>{slots.loadingMore?<p role="status">{tr("Loading more dates…")}</p>:<More resource={slots}/>}</>,onContinue:()=>open('checkout',id)}}/>;
 const accepted=payment.data?.status==='succeeded';
 const paid=!!hold&&isVerifiedPayment(payment.data,hold.paymentIntentId);
 const expired=!!hold&&!accepted&&(expiredId===hold.id||Date.parse(hold.expiresAt)<=Date.now());
 const details=hold?metadataAmounts(hold,total):quote?metadataAmounts(quote,total):null;
 const safeTotal=Number(total),baseTotal=Number(details?.subtotal??total),discountTotal=Number(details?.discount??'0');if(![safeTotal,baseTotal,discountTotal].every(Number.isSafeInteger))return <State error="This amount cannot be displayed safely. Contact the venue before continuing."/>;
 const startsAt=isEvent?detail.event?.startsAt:slot?.startsAt;
 const date=startsAt?new Date(startsAt).toLocaleDateString(locale,{timeZone:'Africa/Lagos'}):tr("Date unavailable");
 const time=startsAt?new Date(startsAt).toLocaleTimeString(locale,{timeZone:'Africa/Lagos',timeZoneName:'short',hour:'2-digit',minute:'2-digit'}):tr("Time unavailable");
 const availabilitySelected=(isEvent?!!quote&&guests<=maxGuests:!!slot&&slot.remaining>=guests)&&planMatches;
 return <CheckoutScreen key={id} venueId={id} navigate={navigate} bookingDate={date} bookingTime={time} connected={{
  purchaseLabel:isEvent?tr("Event tickets"):detail.package?tr("Package booking"):tr("Reservation"),
  freeReservation:planSelection?planSelection.method==='free_reservation':!isEvent&&detail.customerReservationEnabled,
  pricePending:isEvent&&!hold&&!quote,
  ticketQuantity:isEvent?{max:maxGuests,disabled:!!planSelection||busy||!!hold||!tiers||(!tiers.legacy&&!selectedClass),onChange:value=>revise(()=>setGuests(value))}:undefined,
  venue:{
   name:detail.name,location:detail.branchName,image:detail.media[0]?.url??'',date,time,
   inclusions:detail.package?detail.package.components.map(component=>({icon:'✓',label:`${component.quantity} × ${component.name}`})):[{icon:'✓',label:detail.name}],
   guests:quantityLabel(tr,guests,isEvent?"ticket":"guest"),basePrice:baseTotal/100,discount:discountTotal/100,
  },
  guests,
  canEdit:!planSelection&&!hold&&!reservation&&!busy,
  onBack:()=>planSelection?open('savedPlans'):open(isEvent?'eventDetail':hold?'offering':'reservation',id),
  onEdit:()=>planSelection?open('savedPlans'):open('reservation',id),
  onPay:()=>void submit(),
  busy,
  canPay:!reservation&&!expired&&(hold?payment.data?.status==='pending':availabilitySelected),
  confirmed:reservation?.status==='confirmed',
  actionLabel:reservation?tr("Reservation submitted"):paid?tr("Paid"):accepted?tr("Payment pending"):expired?tr("Hold expired"):hold?tr("Pay now"):(planSelection?planSelection.method==='free_reservation':!isEvent&&detail.customerReservationEnabled)?tr("Reserve a place"):tr("Hold a place"),
  payment:<div className="connected-adapter faji-stack">
   {planSelection&&<p>{tr('My plans')} · {tr('{count} guests',{count:planSelection.guests})} · {tr('View current availability')}</p>}
   {planSelection?.method==='free_reservation'&&<p>{tr('This free reservation uses the selected time and group. Availability and price must still be confirmed by the server.')}</p>}
   {isEvent&&<>
     {hold?<>{hold.ticketClassName&&<p>{tr('Ticket class')}: <strong>{hold.ticketClassName}</strong></p>}{hold.promoCode&&<p>{tr('Promo code')}: <strong>{hold.promoCode}</strong></p>}</>:<>
      {!tiers?.legacy&&<label>{tr('Ticket class')}<select aria-label={tr('Ticket class')} value={classId} disabled={busy} onChange={event=>revise(()=>{setClassId(event.target.value);setGuests(1)})}><option value="">{tr('Choose ticket class')}</option>{activeClasses.map(row=><option key={row.id} value={row.id} disabled={row.remaining<1}>{row.name} · {money(row.priceMinor,'NGN')} · {row.remaining} {tr('left')}</option>)}</select></label>}
      {(tiers?.legacy||selectedClass)&&maxGuests>0&&<div className="customer-ticket-promo"><label>{tr('Promo code')}<input value={promoInput} maxLength={32} autoCapitalize="characters" autoComplete="off" spellCheck={false} disabled={busy} onChange={event=>{setPromoInput(event.target.value);setPromoError('')}}/></label><button className="faji-outline" type="button" disabled={busy||!promoInput.trim()} onClick={applyPromo}>{tr('Apply')}</button>{promo&&<button className="faji-outline" type="button" disabled={busy} onClick={removePromo}>{tr('Remove')}</button>}</div>}
      {promoError&&<p role="alert">{tr(promoError)}</p>}
      {promo&&quote&&<p role="status">{tr('Promo code applied')}: {promo}</p>}
      {quoteKey&&!scopedQuote&&<p role="status">{tr('Checking ticket price…')}</p>}
      {scopedQuote?.error&&<><p role="alert">{tr(scopedQuote.error)}</p><button className="faji-outline" type="button" onClick={()=>{setQuoteResult(undefined);setQuoteRevision(n=>n+1)}}>{tr('Try again')}</button></>}
     </>}
   </>}
   <label>{tr("Guest name")}<input required maxLength={120} disabled={!!hold||!!reservation} value={name} onChange={event=>setGuestName(event.target.value)}/></label>
   <p>{paid?tr("Payment confirmed. View your booking or ticket below."):accepted?tr("Refresh payment status"):expired?tr("Start a new booking to try again."):hold?tr("Pay before your hold expires to confirm."):(planSelection?planSelection.method==='free_reservation':!isEvent&&detail.customerReservationEnabled)?tr("The server confirms availability when you submit."):isEvent&&maxGuests<1&&(tiers?.legacy||selectedClass||activeClasses.every(row=>row.remaining<1))?tr("There are no tickets available."):isEvent&&!tiers?.legacy&&!selectedClass?tr('Choose ticket class'):tr("Capacity and final price are determined by the server when you request a hold.")}</p>
   {(planSelection?planSelection.method!=='free_reservation':isEvent||!detail.customerReservationEnabled)&&<p>{tr("Simulation only · Your receipt is saved to your account.")}</p>}
  </div>,
  status:<>
   <State error={error}/>
   {reservation&&<p role="status">{tr("Reservation {id}: {status}",{id:reservation.id,status:tr(transactionStatus(reservation.status))})}</p>}
   {hold&&<>
    {!accepted&&<p role="status">{tr('Hold expires {date}',{date:new Date(hold.expiresAt).toLocaleString(locale,{timeZone:'Africa/Lagos'})})}</p>}
    <State loading={payment.loading} error={payment.error} retry={payment.reload}/>
    {payment.data&&<p>{tr('Simulated payment: {status}',{status:tr(transactionStatus(visiblePaymentStatus(payment.data,hold.paymentIntentId)))})}</p>}
    <button className="faji-outline" onClick={payment.reload}>{tr("Refresh payment status")}</button>
    {paid&&<a href={`/receipts/${hold.paymentIntentId}`}>{tr("View payment receipt")}</a>}
   </>}
   <button className="faji-outline" onClick={()=>open('myTickets')}>{tr("Bookings & tickets")}</button>
  </>,
 }}/>;
}
