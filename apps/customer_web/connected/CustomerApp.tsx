"use client";
import {transactionStatus} from '../webapp/locales/transactionStatus';
import {CustomerState as State} from './LoadingFallback';
import { useEffect, useRef, useState } from 'react';
import { money, platform, requestKey, useResource, usePages } from '@faji/web-ui/client';
import {CustomerAction as Action,CustomerComingSoon as ComingSoon,CustomerMore as More} from './CustomerUI';
import {useCustomerLanguage} from '../webapp/store/customerLanguage';
import type { Schema } from '@faji/web-ui/types';
import LandingScreen from '../webapp/screens/LandingScreen';
import HomeScreen from '../webapp/screens/HomeScreen';
import PlanForMeScreen, { type PlanningAnswers } from '../webapp/screens/PlanForMeScreen';
import BrowsePlansScreen from '../webapp/screens/BrowsePlansScreen';
import RestaurantScreen from '../webapp/screens/RestaurantScreen';
import type {VenueConfig} from '../webapp/screens/RestaurantScreen';
import Notifications from './Notifications';
import Wishlist from './Wishlist';
import Promotions from './Promotions';
import BookingFlow from './BookingFlow';
import PlanBookingReview from './PlanBookingReview';
import {encodePlanSelection,selectionFromRecommendation} from './planBookingContext';
import {validTicketClasses,type TicketClasses} from './ticketCheckout';
import Event from './Event';
import History,{OrderCancellation} from './History';
import SimulatedPayment from './SimulatedPayment';
import {isVerifiedPayment,visiblePaymentStatus} from './paymentVerification';
import OrderPickup from './OrderPickup';
import Cart,{AddToCart} from './Cart';
import {Events,Gathering,Invitations} from './Events';
import {PlanFilters,PlanQuote,SavedPlanEditor,ReviewHistory} from './Planning';
import ProfileScreen from '../webapp/screens/ProfileScreen';
import SettingsScreen from '../webapp/screens/SettingsScreen';
import {CustomerHelp,CustomerSupportCase} from './CustomerSupport';
import CustomerActivityDetail from './CustomerActivityDetail';
import OnboardingScreen from '../webapp/screens/OnboardingScreen';
import {authClient} from '@faji/web-auth/client';
import FajifyLogo from '../webapp/components/FajifyLogo';
import CustomerCover from '../webapp/components/CustomerCover';
import {discoveryVenueCover} from '../webapp/venue-cover';
import {planningWindow} from '../webapp/planning-window';
import type { Screen } from '../webapp/App';
import { QRCodeSVG } from 'qrcode.react';
import { SignOut } from '@faji/web-auth/form';

type View={name:string;id?:string};
function ConnectedPlanWizard({navigate,onBook}:{navigate:(screen:Screen)=>void;onBook:(id:string,selectionToken?:string)=>void}) {
 const {tr,locale}=useCustomerLanguage();
 // Scoped to this wizard visit so exiting and starting over creates a new plan.
 const pending=useRef<{key:string;plan:Schema<'CustomerSavedPlanView'>}|null>(null);
 async function recommend(answers:PlanningAnswers){
  const window=planningWindow(answers.date,answers.time);
  if(!window)throw Error(tr('That time has passed in Lagos. Choose a later time.'));
  const ceilings:Record<string,number>={'Under ₦20k':20000,'₦20k – ₦50k':50000,'₦50k – ₦100k':100000,'₦100k – ₦200k':200000};
  const budget=ceilings[answers.budget]??0;
  // Resolve relative dates on each submission, but don't compare startsAfter:
  // it moves with the clock when the chosen period is already underway.
  const key=JSON.stringify([
   answers.occasion,answers.guests,answers.location,budget,answers.date,answers.time,
   window.startsBefore,[...answers.vibes].sort(),
  ]);
  let saved=pending.current?.key===key?pending.current.plan:undefined;
  if(!saved){
   pending.current=null;
   saved=await platform<Schema<'CustomerSavedPlanView'>>('plans',{
    occasion:answers.occasion,guests:Math.min(50,answers.guests),...(answers.location?{location:answers.location}:{}),budgetMinor:String(budget*100),
    currency:'NGN',...window,categories:['service','package','event'],attributes:answers.vibes
   });
   // Save succeeded independently of the recommendations request. Keep its
   // ID through a suggestions failure instead of creating a second draft.
   pending.current={key,plan:saved};
  }
  const results=await platform<Schema<'CustomerPlanRecommendationPage'>>(`plans/${encodeURIComponent(saved.id)}/recommendations`);
  const acceptedPlan=saved;
  const verified=await Promise.all(results.items.map(async item=>{
   if(item.category!=='event'&&item.bookingMethod!=='ticket')return item;
   try{
    const classes=await platform<TicketClasses>('discovery/events/'+encodeURIComponent(item.id)+'/ticket-classes');
    if(!validTicketClasses(classes))return null;
    if(classes.legacy)return item;
    const min=classes.items.filter(c=>c.active&&c.remaining>=answers.guests).reduce<bigint|null>((n,c)=>n===null||BigInt(c.priceMinor)<n?BigInt(c.priceMinor):n,null);
    if(min===null)return null;
    const total=min*BigInt(answers.guests);
    return (budget>0&&total>BigInt(budget*100))||total.toString()!==item.totalMinor?null:item;
   }catch{return null;}
  }));
  const cards=verified.filter((item):item is NonNullable<typeof item>=>item!==null).map((item,index)=>({
   id:item.id,matchKey:item.availabilityId,selectionToken:((selection)=>selection?encodePlanSelection(selection):undefined)(selectionFromRecommendation(acceptedPlan,item)),name:item.name,location:answers.location||'Lagos',
   desc:tr('{date} Lagos time',{date:new Intl.DateTimeFormat(locale,{timeZone:'Africa/Lagos',dateStyle:'medium',timeStyle:'short'}).format(new Date(item.startsAt))}),
   people:tr('{count} guests',{count:answers.guests}),price:money(item.totalMinor,item.currency),image:'',tag:index===0?'Best Match':'More'
  }));
  pending.current=null;
  return cards;
 }
 return <PlanForMeScreen navigate={navigate} recommend={recommend} onBook={onBook}/>;
}
export default function CustomerApp({initial='landing',rideEnabled=false}:{initial?:string;rideEnabled?:boolean}) {
 const {tr}=useCustomerLanguage();
 const [view,setView]=useState<View>(()=>{const parts=window.location.hash.slice(1).split('/');return {name:parts[0]||initial,id:parts[1]};});
 useEffect(()=>{const restore=()=>{const [name,id]=window.location.hash.slice(1).split('/');setView({name:name||initial,id});};window.addEventListener('hashchange',restore);restore();return()=>window.removeEventListener('hashchange',restore);},[initial]);
 const [query,setQuery]=useState(''),[category,setCategory]=useState('All'),[searchFilters,setSearchFilters]=useState<Record<string,string>>({}),[planFilters,setPlanFilters]=useState<Record<string,string>>({}),[activePlanBudget,setActivePlanBudget]=useState('All Plans');
 const categories=useResource<{items:{id:string;name:string}[]}>(['landing','home'].includes(view.name)?'discovery/categories':null);
 const venues=usePages<Schema<'VenuePage'>>(['landing','home'].includes(view.name)?'discovery/venues?'+new URLSearchParams({...searchFilters,...(query?{q:query}:{}),...(category==='All'?{}:{category})}):null);
 const profile=useResource<{displayName:string}>(view.name==='home'?'customer/profile':null);
 const plans=usePages<Schema<'PlanPage'>>(view.name==='browsePlans'?'discovery/plans?'+new URLSearchParams(planFilters):null);
 const go=(name:string,id?:string)=>{window.scrollTo(0,0);window.location.hash=name+(id?'/'+encodeURIComponent(id):'');setView({name,id});};
 const choosePlanBudget=(budget:string)=>{
  setActivePlanBudget(budget);
  setPlanFilters(previous=>{
   const next={...previous};
   delete next.minBudgetMinor;
   delete next.maxBudgetMinor;
   const limits:Record<string,string>={'Under ₦50k':'5000000','Under ₦100k':'10000000','Under ₦500k':'50000000','Under ₦1M':'100000000'};
   if(limits[budget])next.maxBudgetMinor=limits[budget];
   return next;
  });
 };
 const applyPlanFilters=(filters:Record<string,string>)=>{
  setPlanFilters(filters);
  const budget=Object.entries({'Under ₦50k':'5000000','Under ₦100k':'10000000','Under ₦500k':'50000000','Under ₦1M':'100000000'})
   .find(([,limit])=>filters.maxBudgetMinor===limit&&!filters.minBudgetMinor)?.[0]??'All Plans';
  setActivePlanBudget(budget);
 };
 const navigate=(screen:Screen)=>{
  if(screen.name==='transportation'){if(rideEnabled)window.location.assign('/ride');else go('comingSoon');return;}
  if(screen.name==='orderTracking'){go('myTickets');return;}
  if(screen.name==='deliveryRestaurant'){go('restaurant',screen.id);return;}
  if(screen.name==='deliveryCart'){go('cart');return;}
  if('id' in screen)go(screen.name,screen.id);else if('venueId' in screen)go(screen.name,screen.venueId);else go(screen.name);
 };
 const liveVenues=(venues.data?.items??[]).map(venue=>({id:venue.id,name:venue.name,address:venue.address,latitude:venue.latitude,longitude:venue.longitude,distanceKm:venue.distanceKm,cat:'Experience',location:venue.city||venue.address||tr('Location not published'),tag:venue.businessName,rating:Number(venue.rating),reviewCount:venue.reviewCount,summary:venue.summary,price:tr('View prices'),open:false,...discoveryVenueCover(venue)}));
 return <div className="connected customer-shell">
 {view.name==='landing'?<LandingScreen live venues={liveVenues} onExplore={()=>go('home')} onSearch={value=>{setQuery(value);go('home');}} onGetStarted={()=>location.assign('/register')} onSignIn={()=>location.assign('/login')} onBusiness={()=>location.assign('https://business.fajify.com/')} onRide={()=>rideEnabled?window.location.assign('/ride'):go('comingSoon')} onVenue={id=>go('restaurant',id)} onPlan={()=>go('planForMe')}/>:null}
 {view.name==='home'?<><HomeScreen live initialSearch={query} initialCategory={category} venues={liveVenues} profileName={profile.data?.displayName} profileError={profile.error} loading={venues.loading} error={venues.error} onRetry={venues.reload} searchFilters={searchFilters} onFilters={setSearchFilters} categoryOptions={[{id:'All',name:'All'},...(categories.data?.items??[])]} onQuery={(value,category)=>{setQuery(value);setCategory(category);}} navigate={navigate} pagination={<More resource={venues}/>}/></>:null}
 {view.name==='planForMe'?<ConnectedPlanWizard navigate={navigate} onBook={(_,token)=>go('planBooking',token??'invalid')}/>:null}
 {view.name==='browsePlans'?<BrowsePlansScreen
  navigate={navigate}
  onBook={id=>go('offering',id)}
  onPlanForMe={()=>go('planForMe')}
  activeBudget={activePlanBudget}
  onBudgetChange={choosePlanBudget}
  hasAppliedFilters={Object.keys(planFilters).length>0}
  onClearFilters={()=>applyPlanFilters({})}
  filters={<PlanFilters apply={applyPlanFilters}/>}
  loading={plans.loading}
  error={plans.error}
  onRetry={plans.reload}
  pagination={<More resource={plans}/>}
  livePlans={(plans.data?.items??[]).map(plan=>({
   id:plan.id,
   name:plan.name,
   image:'',
   inclusions:[plan.description??''].filter(Boolean),
   price:Number(plan.groupTotalMinor)/100,
   priceLabel:plan.category==='event'?tr('View ticket prices'):undefined,
   currency:plan.currency,
   minPeople:plan.minGuests,
   maxPeople:plan.maxGuests,
   category:plan.category,
   businessName:plan.businessName,
   location:plan.branchName,
  }))}
 />:null}
 {view.name==='createEvent'?<Events navigate={navigate} open={go}/>:null}
 {view.name==='gathering'?<Gathering id={view.id??''} navigate={navigate} open={go}/>:null}
 {view.name==='inviteFriends'?<Invitations token={view.id} navigate={navigate} open={go}/>:null}
 {view.name==='globalCart'?<Cart navigate={navigate}/>:null}
 {view.name==='cart'?<Cart navigate={navigate}/>:null}
 {view.name==='onboarding'?<OnboardingScreen navigate={navigate}/>:null}
 {view.name==='myTickets'?<History navigate={navigate} payment={(hold,refresh)=><Payment hold={hold} refresh={refresh}/>} review={resource=><Review resource={resource}/>} openSupport={token=>go('help',token)}/>:null}
 {view.name==='reviewHistory'?<main><h1>{tr('Review history')}</h1><ReviewHistory/></main>:null}
 {view.name==='savedPlans'?<SavedPlans open={token=>go('planBooking',token)}/>:null}
 {view.name==='planBooking'?<PlanBookingReview key={view.id} token={view.id??''} navigate={navigate} open={go}/>:null}
 {view.name==='restaurant'?<Venue id={view.id??''} navigate={navigate} open={id=>go('offering',id)}/>:null}
 {view.name==='eventDetail'?<Event id={view.id??''} navigate={navigate} open={go}/>:null}
 {view.name==='offering'?<Offering key={view.id} id={view.id??''} open={go}/>:null}
 {view.name==='reservation'||view.name==='checkout'?<BookingFlow key={view.id} id={view.id??''} mode={view.name} navigate={navigate} open={go}/>:null}
 {view.name==='profile'?<Profile navigate={navigate}/>:null}
 {view.name==='offers'?<Promotions navigate={navigate}/>:null}
 {view.name==='wishlist'?<Wishlist navigate={navigate} open={id=>go('offering',id)}/>:null}
 {view.name==='notifications'?<Notifications navigate={navigate} open={go}/>:null}
 {view.name==='settings'?<SettingsScreen navigate={navigate} onPersonalInformation={()=>go('profile')} onSecurity={()=>location.assign('/account-security')}/>:null}
 {view.name==='help'?<CustomerHelp key={view.id??'support'} token={view.id} navigate={navigate} open={go}/>:null}
 {view.name==='supportCase'?<CustomerSupportCase key={view.id} id={view.id??''} open={go}/>:null}
 {view.name==='activityDetail'?<CustomerActivityDetail key={view.id} token={view.id??''} open={go}/>:null}
 {view.name==='comingSoon'?<ComingSoon onBack={()=>go('home')}/>:null}
 </div>;
}
function Venue({id,open,navigate}:{id:string;open:(id:string)=>void;navigate:(screen:Screen)=>void}){const {tr}=useCustomerLanguage();
 const venue=useResource<Schema<'VenueDetail'>>(`discovery/venues/${id}`);
 const catalogue=usePages<Schema<'OfferingPage'>>(`discovery/offerings?branchId=${encodeURIComponent(id)}`);
 const reviews=useResource<Schema<'ReviewPage'>>(`discovery/venues/${id}/reviews`);
 const detail=venue.data as (Schema<'VenueDetail'>&{brandImages?:Record<string,string>;instagram?:string;publicEmail?:string;establishedYear?:number})|null;
 const photos=detail?.brandImages??{};
 const gallery=[photos.cover,...Object.keys(photos).filter(k=>k.startsWith('photo')).sort().map(k=>photos[k]),...(detail?.media??[]).map(m=>m.url)].filter(Boolean);
 const hour=(m:number)=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
 const offers=(catalogue.data?.items??[]) as (Schema<'OfferingView'>&{menuCategory?:string;menuPhoto?:string})[];
 const live:VenueConfig|undefined=detail?{
  id:detail.id,name:detail.name,subtitle:detail.summary,location:[detail.address,detail.city].filter(Boolean).join(', '),
  heroImage:gallery[0]??'',avatarImage:photos.logo??'',galleryImages:gallery,
  verified:true,openHours:tr(detail.hours.length?'See opening hours below':'No opening hours listed'),rating:detail.rating,reviewCount:String(detail.reviewCount),
  stat2Label:tr('Timezone'),stat2Value:detail.timezone,stat3Label:tr('Phone'),stat3Value:detail.publicPhone??tr('Not published'),ctaLabel:tr(offers[0]?.category==='service'?'Reserve a table':offers[0]?.category==='product'?'View item':'View availability'),
  promoTitle:tr('Published experiences'),promoDesc:detail.summary,categories:['All',...new Set(offers.map(item=>item.menuCategory||(item.category==='service'?'Reservations':item.category)))],orderable:false,
  offerings:offers.map(item=>({id:item.id,name:item.name,desc:item.description??'',tag:item.menuCategory||(item.category==='service'?'Reservations':item.category),tagColor:'#FA3F38',price:Number(item.priceMinor)/100,priceLabel:item.category==='event'?tr('View ticket prices'):undefined,rating:'—',reviews:'—',image:item.menuPhoto||'',category:item.menuCategory||(item.category==='service'?'Reservations':item.category),product:item.category==="product"}))
 }:undefined;
 return <><State loading={venue.loading||catalogue.loading} error={venue.error||catalogue.error} retry={()=>{venue.reload();catalogue.reload();}}/>
 <More resource={catalogue}/>
 {live&&<RestaurantScreen key={id} id={id} navigate={navigate} liveVenue={live} onBook={itemId=>offers.find(item=>item.id===itemId)?.category==='service'?navigate({name:'reservation',venueId:itemId}):open(itemId)} onSaveOffering={async offering=>{await platform(`customer/wishlist/${offering}`,{},'PUT');}}/>}
 {detail&&<section className="content" style={{overflowWrap:'anywhere'}}><h2>{tr('Venue information')}</h2>
 {detail.latitude!=null&&detail.longitude!=null&&<p><a href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(detail.latitude+','+detail.longitude)} target="_blank" rel="noopener noreferrer">{tr('View location in Google Maps ↗')}</a></p>}
 {detail.establishedYear&&<p>{tr('Established {year}',{year:detail.establishedYear})}</p>}{detail.publicEmail&&<p><a href={'mailto:'+detail.publicEmail}>{detail.publicEmail}</a></p>}{detail.instagram&&<a href={'https://www.instagram.com/'+detail.instagram+'/'}>@{detail.instagram}</a>}
 <h3>{tr('Opening hours · {zone}',{zone:detail.timezone})}</h3>{[1,2,3,4,5,6,0].map(d=><p key={d}>{tr(['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][d])} · {detail.hours.filter(h=>h.weekday===d).map(h=>hour(h.opensMinute)+' – '+hour(h.closesMinute)).join(', ')||tr(detail.hours.length?'Closed':'Hours not listed')}</p>)}</section>}
 <section className="content"><h2>{tr('Verified customer reviews')}</h2><State loading={reviews.loading} error={reviews.error} empty={reviews.data?.items.length===0}>{reviews.data?.items.map(review=><article className="faji-card" key={review.id}><h3>{review.author} · {review.rating}/5</h3><p>{review.body}</p></article>)}</State></section></>;

}
function Offering({id,open}:{id:string;open:(screen:string,id?:string)=>void}){const {tr,locale}=useCustomerLanguage();
 const item=useResource<Schema<'OfferingDetail'>>(`discovery/offerings/${id}`),slots=useResource<Schema<'SlotPage'>>(item.data&&item.data.category!=='product'?`discovery/offerings/${id}/availability`:null);
 const [saved,setSaved]=useState(false);
 const [slot,setSlot]=useState(''),[guests,setGuests]=useState(1),[guestName,setGuestName]=useState(''),[hold,setHold]=useState<Schema<'M5HoldResponse'>|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[order,setOrder]=useState<Schema<'OrderDetail'>|null>(null),[reservation,setReservation]=useState<Schema<'ReservationView'>|null>(null),[key]=useState(requestKey);
 async function book(){if(!item.data)return;if(item.data.category==='event'){open('checkout',id);return;}setBusy(true);setError('');try{if(item.data.customerReservationEnabled){setReservation(await platform<Schema<'ReservationView'>>('customer/reservations',{availabilityId:slot,guests,guestName,requestKey:key}));slots.reload();return;}setHold(await platform<Schema<'M5HoldResponse'>>('customer/paid-holds',{kind:'reservation',sourceId:slot,quantity:guests,guestName,requestKey:key}));}catch(e){setError(e instanceof Error?e.message:'Booking unavailable.');}finally{setBusy(false);}}
 return <main className={item.data?.category==='product'?'product-order':undefined}><State loading={item.loading} error={item.error} retry={item.reload}>{item.data&&<div className="faji-grid"><article className="faji-card"><CustomerCover name={item.data.name} src={item.data.media[0]?.url} alt={item.data.media[0]?.alt}/><h1>{item.data.name}</h1><p>{item.data.description}</p><p className="faji-price">{item.data.category==='event'?tr('View ticket prices'):money(item.data.priceMinor,item.data.currency)}</p><p>{item.data.branchName}</p>{saved?<p role="status">{tr('Saved to your wishlist.')} <button type="button" className="faji-outline" onClick={()=>open('wishlist')}>{tr('View wishlist')}</button></p>:<Action label="Save to wishlist" run={()=>platform(`customer/wishlist/${id}`,{},'PUT')} onSuccess={()=>setSaved(true)}/>}</article><section className="faji-card">{item.data.category==='product'?<><h2>{tr('Order for pickup')}</h2><p>{item.data.branchName}</p>
 {!order&&<><label>{tr('Quantity')}<input type="number" min="1" max="100" value={guests||''} onChange={e=>setGuests(Number(e.target.value))}/></label>
 <strong>{money(Number(item.data.priceMinor)*guests,item.data.currency)}</strong>
 <AddToCart id={id} quantity={guests} open={()=>open('cart')}/></>}</>:<><h2>{tr('Availability & checkout')}</h2>{item.data.category==='event'&&<button className="faji-outline" onClick={()=>open('eventDetail',id)}>{tr('View event details')}</button>}<PlanQuote id={id} detail={item.data}/><button className="faji-primary" onClick={()=>open(item.data?.category==='event'?'checkout':'reservation',id)}>{tr(item.data.category==='event'?'Get tickets':'Choose date and time')}</button>{item.data.category!=="service"&&item.data.category!=='event'&&<><State loading={slots.loading} error={slots.error} retry={slots.reload}/><form onSubmit={event=>{event.preventDefault();void book();}}><label>{tr('Guest name')}<input required maxLength={120} value={guestName} onChange={event=>setGuestName(event.target.value)}/></label><label>{tr('Guests')}<input type="number" min={1} max={50} required value={guests} onChange={event=>setGuests(Number(event.target.value))}/></label><label>{tr('Available time')}<select required value={slot} onChange={event=>setSlot(event.target.value)}><option value="">{tr('Choose an available time')}</option>{slots.data?.items.map(value=><option key={value.id} value={value.id} disabled={value.remaining<guests}>{new Date(value.startsAt).toLocaleString(locale,{timeZone:'Africa/Lagos',timeZoneName:'short'})} · {tr('{count} available',{count:value.remaining})}</option>)}</select></label><button className="faji-primary" disabled={busy||!!hold||!!reservation||!slot}>{tr(item.data.customerReservationEnabled?'Reserve a place':'Hold a place')}</button></form></>}<p className="faji-muted">{tr('Payment confirms your booking. No real money will be taken.')}</p>{error&&<p role="alert">{tr(error)}</p>}{reservation&&<p role="status">{tr('Reservation {reference}: {status}',{reference:reservation.id,status:tr(transactionStatus(reservation.status))})}</p>}{hold&&<Payment hold={hold}/>}</>}{item.data.category==='product'&&error&&<p role='alert'>{tr(error)}</p>}{item.data.customerOrderEnabled&&!order&&<Action disabled={!Number.isInteger(guests)||guests<1||guests>100} label="Place order for this item" run={async()=>{const value=await platform<Schema<'OrderDetail'>>('customer/orders',{branchId:item.data!.branchId,requestKey:key,items:[{catalogueId:id,quantity:guests,expectedPriceMinor:item.data!.priceMinor}]});setOrder(value);}}/>}{order&&<div className="faji-stack"><p>{tr('Order {reference}: {status}',{reference:order.id,status:tr(transactionStatus(order.status))})} · {money(order.totalMinor,order.currency)}</p><p>{tr('Order placement does not prove payment.')}</p><OrderPickup total={money(order.totalMinor,order.currency)} key={order.id} id={order.id} status={order.status}/></div>}</section></div>}</State></main>;
}
function Profile({navigate}:{navigate:(screen:Screen)=>void}){
 const profile=useResource<Schema<'ProfileView'>>('customer/profile');
 const session=authClient.useSession();
 const [logoutError,setLogoutError]=useState('');
 const bookings=usePages<Schema<'ReservationPage'>>('customer/reservations');
 const events=usePages<Schema<'WebHostedEvents'>>('customer/events',true);
 const reviews=usePages<Schema<'PrivateReviewPage'>>('customer/reviews');
 const retry=()=>{profile.reload();bookings.reload();events.reload();reviews.reload();};
 const profileError=profile.error||session.error?.message;
 const profileLoading=profile.loading||session.isPending;
 return <ProfileScreen navigate={navigate} loading={profileLoading} error={profileError||(!profileLoading&&!profile.data?'Profile information is unavailable.':undefined)} logoutError={logoutError} onRetry={retry} profile={profile.data?{...profile.data,email:session.data?.user?.email}:undefined} activity={{bookings:bookings.error?null:bookings.data?.items.length??null,bookingsMore:bookings.hasMore,events:events.error?null:events.data?.items.length??null,eventsMore:events.hasMore,reviews:reviews.error?null:reviews.data?.items.filter(review=>!review.withdrawn).length??null,reviewsMore:reviews.hasMore,loading:bookings.loading||events.loading||reviews.loading,error:[bookings.error,events.error,reviews.error].filter(Boolean).join(' ')||undefined}} onLogout={async()=>{setLogoutError('');try{const result=await authClient.signOut();if(result.error){setLogoutError('Sign out failed. Please retry.');return;}location.assign('/');}catch{setLogoutError('Sign out failed. Please retry.');}}}/>;
}
function _Account({screen,open}:{screen:string;open:(name:string,id?:string)=>void}){
 const path=screen==='profile'||screen==='settings'?'customer/profile':screen==='myTickets'?'customer/reservations':screen==='wishlist'?'customer/wishlist':screen==='notifications'?'customer/notifications':screen==='help'?'customer/support':null;
 const profile=useResource<Schema<'ProfileView'>>(screen==='profile'||screen==='settings'?path:null);
 const rows=useResource<{items:Record<string,unknown>[];nextOffset?:number|null}>(screen!=='profile'&&screen!=='settings'?path:null);
 const orders=useResource<Schema<'OrderPage'>>(screen==='myTickets'?'customer/orders':null),holds=useResource<Schema<'M5HoldPage'>>(screen==='myTickets'?'customer/paid-holds':null),tickets=useResource<Schema<'M5TicketPage'>>(screen==='myTickets'?'customer/tickets':null);
 const [message,setMessage]=useState(''),[name,setName]=useState(''),[subject,setSubject]=useState(''),[body,setBody]=useState('');
 const title=screen==='myTickets'?'Bookings, orders & tickets':screen==='help'?'Help & support':screen==='notifications'?'Notifications':screen==='wishlist'?'Wishlist':'My account';
 return <main><h1>{title}</h1><nav className="faji-tabs"><button className="faji-outline" onClick={()=>open('notifications')}>Notifications</button><button className="faji-outline" onClick={()=>open('help')}>Support</button><button className="faji-outline" onClick={()=>open('wishlist')}>Wishlist</button><a className="faji-outline" href="/account-security">Account security & optional MFA</a><button className="faji-outline" onClick={()=>open('savedPlans')}>My plans</button><SignOut/></nav>{['profile','settings'].includes(screen)?<State loading={profile.loading} error={profile.error} retry={profile.reload}>{profile.data&&<form className="faji-card" onSubmit={async event=>{event.preventDefault();setMessage('');try{await platform('customer/profile',{displayName:name},'PATCH');setMessage('Profile saved.');profile.reload();}catch(e){setMessage(e instanceof Error?e.message:'Unable to save.');}}}><FajifyLogo/><p>{profile.data.displayName}</p><label>Display name<input required maxLength={120} value={name} onChange={event=>setName(event.target.value)}/></label><button className="faji-primary">Save profile</button></form>}</State>:<State loading={rows.loading} error={rows.error} empty={rows.data?.items.length===0} retry={rows.reload}><div className="faji-stack">{rows.data?.items.map(row=><article className="faji-card" key={String(row.id)}><h2>{String(row.title??row.subject??row.name??'Reservation')}</h2><p>{String(row.status??row.description??'')}</p><p className="faji-muted">Reference: {String(row.id)}</p>{screen==='notifications'?<Action label="Mark as read" run={()=>platform(`customer/notifications/${row.id}/read`,{},'PUT')} onSuccess={rows.reload}/>:null}{screen==='myTickets'&&row.status==='completed'?<Review resource={`reservations/${row.id}`}/>:null}{screen==='myTickets'&&row.status==='confirmed'?<Action label="Cancel reservation" run={()=>platform(`customer/reservations/${row.id}/cancellation`,{})} onSuccess={rows.reload}/>:null}{screen==='wishlist'?<><button className="faji-primary" onClick={()=>open('offering',String(row.id))}>View experience</button><Action label="Remove" run={()=>platform(`customer/wishlist/${row.id}`,undefined,'DELETE')} onSuccess={rows.reload}/></>:null}{screen==='help'?<SupportThread id={String(row.id)}/>:null}</article>)}</div></State>}
 {screen==='help'?<form className="faji-card mt-6" onSubmit={async event=>{event.preventDefault();setMessage('');try{await platform('customer/support',{requestKey:requestKey(),category:'account',subject,message:body});setBody('');rows.reload();setMessage('Support request received.');}catch(e){setMessage(e instanceof Error?e.message:'Unable to contact support.');}}}><label>Subject<input required maxLength={160} value={subject} onChange={event=>setSubject(event.target.value)}/></label><label>Message<textarea required maxLength={4000} value={body} onChange={event=>setBody(event.target.value)}/></label><button className="faji-primary">Send support request</button></form>:null}
 {screen==='myTickets'?<><h2 className="mt-8">Orders</h2><State loading={orders.loading} error={orders.error} empty={orders.data?.items.length===0} retry={orders.reload}>{orders.data?.items.map(order=><article className="faji-card" key={order.id}><p>{order.id} · {order.status}</p><p>{money(order.totalMinor,order.currency)}</p>{order.status==='fulfilled'&&<Review resource={`orders/${order.id}`}/>} <OrderCancellation order={order} refresh={orders.reload}/></article>)}</State><h2 className="mt-8">Payments & holds</h2><State loading={holds.loading} error={holds.error} empty={holds.data?.items.length===0} retry={holds.reload}>{holds.data?.items.map(hold=><Payment key={hold.id} hold={hold}/>)}</State><h2 className="mt-8">Tickets</h2><State loading={tickets.loading} error={tickets.error} empty={tickets.data?.items.length===0}>{tickets.data?.items.map(ticket=><article className="faji-card" key={ticket.id}><h2>Event ticket</h2><p>{ticket.status} · {new Date(ticket.startsAt).toLocaleString()}</p><p>{ticket.id}</p>{ticket.qrToken?<QRCodeSVG value={ticket.qrToken} title="Server-issued ticket QR code" size={192}/>:<p>QR access is unavailable for this ticket.</p>}</article>)}</State></>:null}
 {!path&&<State error="This feature is not available yet. You can discover venues and book available experiences from the navigation."/>}{message&&<p role="status">{message}</p>}</main>;
}
function Payment({hold,refresh}:{hold:Schema<'M5HoldResponse'>;refresh?:()=>void}){const {tr,locale}=useCustomerLanguage();const status=useResource<Schema<'PaymentStatusResponse'>>(`customer/payments/${hold.paymentIntentId}`);return <article className="faji-card"><p>{isVerifiedPayment(status.data,hold.paymentIntentId)&&hold.status==='held'?tr('Payment confirmed'):hold.reservationStatus?tr(transactionStatus(hold.reservationStatus)):tr('Hold: {status}',{status:tr(transactionStatus(hold.status))})}</p><State loading={status.loading} error={status.error} retry={status.reload}>{status.data&&<><p>{tr('Simulated payment: {status}',{status:tr(transactionStatus(visiblePaymentStatus(status.data,hold.paymentIntentId)))})} · {money(status.data.amountMinor,status.data.currency)}</p>{isVerifiedPayment(status.data,hold.paymentIntentId)&&status.data.verifiedAt&&<p>{tr('Paid {date}',{date:new Date(status.data.verifiedAt).toLocaleString(locale,{timeZone:'Africa/Lagos'})})}</p>}
 {status.data.status==='pending'&&hold.status==='held'&&Date.parse(hold.expiresAt)>Date.now()&&<SimulatedPayment total={money(status.data.amountMinor,status.data.currency)} id={hold.paymentIntentId} reload={()=>{status.reload();refresh?.();}}/>}
 <button className="faji-outline" onClick={status.reload}>{tr('Refresh payment status')}</button>{isVerifiedPayment(status.data,hold.paymentIntentId)&&<><a className="faji-outline" href={`/receipts/${hold.paymentIntentId}`}>{tr('View payment receipt')}</a></>}</>}</State></article>;}
function Review({resource}:{resource:string}){const {tr}=useCustomerLanguage();const [body,setBody]=useState(''),[rating,setRating]=useState(5),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);return <details className="mt-5"><summary>{tr('Write or update a verified review')}</summary><form onSubmit={async event=>{event.preventDefault();setBusy(true);try{await platform(`customer/${resource}/review`,{rating,body},'PUT');setMessage('Review saved.');}catch(e){setMessage(e instanceof Error?e.message:'Review unavailable.');}finally{setBusy(false);}}}><label>{tr('Rating')}<input type="number" min={1} max={5} required value={rating} onChange={event=>setRating(Number(event.target.value))}/></label><label>{tr('Your review')}<textarea required maxLength={2000} value={body} onChange={event=>setBody(event.target.value)}/></label><button disabled={busy} className="faji-outline">{tr('Save review')}</button></form>{message&&<p role="status">{tr(message)}</p>}</details>;}
function SavedPlans({open}:{open:(id:string)=>void}){const {tr,locale}=useCustomerLanguage();const plans=usePages<Schema<'CustomerSavedPlanPage'>>('plans');return <main><h1>{tr('My plans')}</h1><State loading={plans.loading} error={plans.error} empty={plans.data?.items.length===0} retry={plans.reload}>{plans.data?.items.map(plan=><article className="faji-card mt-5" key={plan.id}><h2>{plan.occasion}</h2><p>{tr('{count} guests',{count:plan.guests})} · {plan.location} · {new Date(plan.startsAfter).toLocaleString(locale,{timeZone:'Africa/Lagos'})}</p><p>{plan.budgetMinor==='0'?tr('Flexible budget'):money(plan.budgetMinor,plan.currency)} · {tr(plan.status)}</p>{plan.status!=='archived'&&<><SavedPlanEditor key={plan.revision} plan={plan} reload={plans.reload}/><PlanRecommendations plan={plan} open={open}/><Action label="Archive plan" run={()=>platform(`plans/${plan.id}/archive`,{})} onSuccess={plans.reload}/></>}</article>)}</State><More resource={plans}/></main>;}
function PlanRecommendations({plan,open}:{plan:Schema<'CustomerSavedPlanView'>;open:(token:string)=>void}){const {tr}=useCustomerLanguage();const recommendations=useResource<Schema<'CustomerPlanRecommendationPage'>>(`plans/${plan.id}/recommendations`);return <State loading={recommendations.loading} error={recommendations.error} empty={recommendations.data?.items.length===0} retry={recommendations.reload}>{recommendations.data?.items.map(item=><div className="faji-row" key={item.id}><p>{item.name} · {item.category==='event'||item.bookingMethod==='ticket'?tr('View ticket prices'):money(item.totalMinor,item.currency)}</p><button className="faji-outline" onClick={()=>{const selection=selectionFromRecommendation(plan,item);open(selection?encodePlanSelection(selection):'invalid');}}>{tr('View current availability')}</button></div>)}</State>;}
function SupportThread({id}:{id:string}){const messages=useResource<Schema<'SupportMessagePage'>>(`customer/support/${id}/messages`);const [body,setBody]=useState(''),[error,setError]=useState('');return <div><State loading={messages.loading} error={messages.error}>{messages.data?.items.map(message=><p key={message.id}>{message.body}</p>)}</State><form onSubmit={async event=>{event.preventDefault();try{await platform(`customer/support/${id}/messages`,{requestKey:requestKey(),message:body});setBody('');messages.reload();}catch(e){setError(e instanceof Error?e.message:'Unable to send reply.');}}}><label>Reply<textarea required maxLength={4000} value={body} onChange={event=>setBody(event.target.value)}/></label><button className="faji-outline">Send reply</button></form>{error&&<p role="alert">{error}</p>}<Action label="Close case" run={()=>platform(`customer/support/${id}/closure`,{},'PUT')}/></div>;}
