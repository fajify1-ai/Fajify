"use client";
import { useEffect, useState } from 'react';
import { Action, ComingSoon, State, money, platform, requestKey, useResource, usePages, More } from '@faji/web-ui/client';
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
import Event from './Event';
import History from './History';
import OrderPickup from './OrderPickup';
import Cart,{AddToCart} from './Cart';
import {Events,Gathering,Invitations} from './Events';
import {PlanFilters,PlanQuote,SavedPlanEditor,ReviewHistory} from './Planning';
import ProfileScreen from '../webapp/screens/ProfileScreen';
import SettingsScreen from '../webapp/screens/SettingsScreen';
import HelpScreen from '../webapp/screens/HelpScreen';
import OnboardingScreen from '../webapp/screens/OnboardingScreen';
import {authClient} from '@faji/web-auth/client';
import FajifyLogo from '../webapp/components/FajifyLogo';
import type { Screen } from '../webapp/App';
import { QRCodeSVG } from 'qrcode.react';
import { SignOut } from '@faji/web-auth/form';

type View={name:string;id?:string};
const illustration='/reference/ec7238b7cf1876f2.jpg';
export default function CustomerApp({initial='landing'}:{initial?:string}) {
 const [view,setView]=useState<View>(()=>{const parts=window.location.hash.slice(1).split('/');return {name:parts[0]||initial,id:parts[1]};});
 useEffect(()=>{const restore=()=>{const [name,id]=window.location.hash.slice(1).split('/');setView({name:name||initial,id});};window.addEventListener('hashchange',restore);restore();return()=>window.removeEventListener('hashchange',restore);},[initial]);
 const [query,setQuery]=useState(''),[category,setCategory]=useState('All'),[searchFilters,setSearchFilters]=useState<Record<string,string>>({}),[planFilters,setPlanFilters]=useState<Record<string,string>>({maxBudgetMinor:'10000000'}),[activePlanBudget,setActivePlanBudget]=useState('Under ₦100k');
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
  if(screen.name==='transportation'){location.assign('/ride');return;}
  if(screen.name==='orderTracking'){go('myTickets');return;}
  if(screen.name==='deliveryRestaurant'){go('restaurant',screen.id);return;}
  if(screen.name==='deliveryCart'){go('cart');return;}
  if('id' in screen)go(screen.name,screen.id);else if('venueId' in screen)go(screen.name,screen.venueId);else go(screen.name);
 };
 async function recommend(answers:PlanningAnswers){

  const start=new Date();if(answers.date==='Tomorrow')start.setDate(start.getDate()+1);else if(answers.date==='This Weekend')start.setDate(start.getDate()+((6-start.getDay()+7)%7));else if(answers.date!=='Today'){const parsed=new Date(answers.date);if(Number.isNaN(parsed.getTime()))throw Error('Choose a valid planning date.');start.setFullYear(parsed.getFullYear(),parsed.getMonth(),parsed.getDate());}start.setHours(answers.time==='Morning'?9:answers.time==='Afternoon'?14:answers.time==='Night'?21:18,0,0,0);if(start.getTime()<Date.now())throw Error('Choose a future date and time.');
  const budget=!answers.budget?0:answers.budget.includes('200k')?200000:answers.budget.includes('100k')?100000:answers.budget.includes('50k')?50000:20000;
  const saved=await platform<Schema<'CustomerSavedPlanView'>>('plans',{occasion:answers.occasion,guests:Math.min(50,answers.guests),location:answers.location,budgetMinor:String(budget*100),currency:'NGN',startsAfter:start.toISOString(),startsBefore:new Date(start.getTime()+6*3600000).toISOString(),categories:['service','package','event']});
  const results=await platform<Schema<'CustomerPlanRecommendationPage'>>(`plans/${saved.id}/recommendations`);
  return results.items.map(item=>({id:item.id,name:item.name,location:answers.location,desc:'Recommended from current availability',people:`${answers.guests} guests`,price:money(item.totalMinor,item.currency),image:illustration,tag:'Best Match'}));
 }
 const liveVenues=(venues.data?.items??[]).map(venue=>({id:venue.id,name:venue.name,address:venue.address,latitude:venue.latitude,longitude:venue.longitude,distanceKm:venue.distanceKm,cat:'Experience',location:venue.city||venue.address||'Location not published',tag:venue.businessName,rating:Number(venue.rating),reviewCount:venue.reviewCount,summary:venue.summary,price:'View prices',open:false,image:illustration}));
 const homeVenues=liveVenues.map(venue=>({...venue,image:''}));
 return <div className="connected">
 {view.name==='landing'?<LandingScreen live venues={liveVenues} onExplore={()=>go('home')} onSearch={value=>{setQuery(value);go('home');}} onGetStarted={()=>location.assign('/register')} onSignIn={()=>location.assign('/login')} onBusiness={()=>location.assign('/business')} onRide={()=>go('comingSoon')} onVenue={id=>go('restaurant',id)} onPlan={()=>go('planForMe')}/>:null}
 {view.name==='home'?<><HomeScreen live initialSearch={query} initialCategory={category} venues={homeVenues} profileName={profile.data?.displayName} profileError={profile.error} loading={venues.loading} error={venues.error} onRetry={venues.reload} searchFilters={searchFilters} onFilters={setSearchFilters} categoryOptions={[{id:'All',name:'All'},...(categories.data?.items??[])]} onQuery={(value,category)=>{setQuery(value);setCategory(category);}} navigate={navigate}/><More resource={venues}/></>:null}
 {view.name==='planForMe'?<PlanForMeScreen navigate={navigate} recommend={recommend} onBook={id=>go('offering',id)}/>:null}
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
 {view.name==='myTickets'?<History navigate={navigate} payment={hold=><Payment hold={hold}/>} review={resource=><Review resource={resource}/>}/>:null}
 {view.name==='reviewHistory'?<main><h1>Review history</h1><ReviewHistory/></main>:null}
 {view.name==='savedPlans'?<SavedPlans open={id=>go('offering',id)}/>:null}
 {view.name==='restaurant'?<Venue id={view.id??''} navigate={navigate} open={id=>go('offering',id)}/>:null}
 {view.name==='eventDetail'?<Event id={view.id??''} navigate={navigate} open={go}/>:null}
 {view.name==='offering'?<Offering key={view.id} id={view.id??''} open={go}/>:null}
 {view.name==='reservation'||view.name==='checkout'?<BookingFlow key={view.id} id={view.id??''} mode={view.name} navigate={navigate} open={go}/>:null}
 {view.name==='profile'?<Profile navigate={navigate}/>:null}
 {view.name==='offers'?<Promotions navigate={navigate}/>:null}
 {view.name==='wishlist'?<Wishlist navigate={navigate} open={id=>go('offering',id)}/>:null}
 {view.name==='notifications'?<Notifications navigate={navigate}/>:null}
 {view.name==='settings'?<SettingsScreen navigate={navigate} onPersonalInformation={()=>go('profile')} onSecurity={()=>location.assign('/account-security')}/>:null}
 {view.name==='help'?<HelpScreen navigate={navigate}/>:null}
 {view.name==='comingSoon'?<ComingSoon onBack={()=>go('home')}/>:null}
 </div>;
}
function Venue({id,open,navigate}:{id:string;open:(id:string)=>void;navigate:(screen:Screen)=>void}){
 const venue=useResource<Schema<'VenueDetail'>>(`discovery/venues/${id}`);
 const catalogue=usePages<Schema<'OfferingPage'>>(`discovery/offerings?branchId=${encodeURIComponent(id)}`);
 const reviews=useResource<Schema<'ReviewPage'>>(`discovery/venues/${id}/reviews`);
 const [saveMessage,setSaveMessage]=useState('');
 const detail=venue.data as (Schema<'VenueDetail'>&{brandImages?:Record<string,string>;instagram?:string;publicEmail?:string;establishedYear?:number})|null;
 const photos=detail?.brandImages??{};
 const gallery=[photos.cover,...Object.keys(photos).filter(k=>k.startsWith('photo')).sort().map(k=>photos[k]),...(detail?.media??[]).map(m=>m.url)].filter(Boolean);
 const hour=(m:number)=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
 const offers=(catalogue.data?.items??[]) as (Schema<'OfferingView'>&{menuCategory?:string;menuPhoto?:string})[];
 const live:VenueConfig|undefined=detail?{
  id:detail.id,name:detail.name,subtitle:detail.summary,location:[detail.address,detail.city].filter(Boolean).join(', '),
  heroImage:gallery[0]??illustration,avatarImage:photos.logo??gallery[0]??illustration,galleryImages:gallery,
  verified:true,openHours:detail.hours.length?'See opening hours below':'No opening hours listed',rating:detail.rating,reviewCount:String(detail.reviewCount),
  stat2Label:'Timezone',stat2Value:detail.timezone,stat3Label:'Phone',stat3Value:detail.publicPhone??'Not published',ctaLabel:offers[0]?.category==='product'?'View item':'View availability',
  promoTitle:'Published experiences',promoDesc:detail.summary,categories:['All',...new Set(offers.map(item=>item.menuCategory||item.category))],orderable:false,
  offerings:offers.map(item=>({id:item.id,name:item.name,desc:item.description??'',tag:item.menuCategory||item.category,tagColor:'#FA3F38',price:Number(item.priceMinor)/100,rating:'—',reviews:'—',image:item.menuPhoto||detail.media[0]?.url||illustration,category:item.menuCategory||item.category,product:item.category==="product"}))
 }:undefined;
 return <><State loading={venue.loading||catalogue.loading} error={venue.error||catalogue.error} retry={()=>{venue.reload();catalogue.reload();}}/>
 <More resource={catalogue}/>
 {live&&<RestaurantScreen id={id} navigate={navigate} liveVenue={live} onBook={open} onSaveOffering={async offering=>{try{await platform(`customer/wishlist/${offering}`,{},'PUT');setSaveMessage('Experience saved to your wishlist.');}catch(error){setSaveMessage(error instanceof Error?error.message:'Unable to save.');}}}/>}
 {saveMessage&&<p className="connection-state" role="status">{saveMessage}</p>}
 {detail&&<section className="content" style={{overflowWrap:'anywhere'}}><h2>Venue information</h2>
 {detail.latitude!=null&&detail.longitude!=null&&<p><a href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(detail.latitude+','+detail.longitude)} target="_blank" rel="noopener noreferrer">View location in Google Maps ↗</a></p>}
 {detail.establishedYear&&<p>Established {detail.establishedYear}</p>}{detail.publicEmail&&<p><a href={'mailto:'+detail.publicEmail}>{detail.publicEmail}</a></p>}{detail.instagram&&<a href={'https://www.instagram.com/'+detail.instagram+'/'}>@{detail.instagram}</a>}
 <h3>Opening hours · {detail.timezone}</h3>{[1,2,3,4,5,6,0].map(d=><p key={d}>{['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][d]} · {detail.hours.filter(h=>h.weekday===d).map(h=>hour(h.opensMinute)+' – '+hour(h.closesMinute)).join(', ')||'Closed'}</p>)}</section>}
 <section className="content"><h2>Verified customer reviews</h2><State loading={reviews.loading} error={reviews.error} empty={reviews.data?.items.length===0}>{reviews.data?.items.map(review=><article className="faji-card" key={review.id}><h3>{review.author} · {review.rating}/5</h3><p>{review.body}</p></article>)}</State></section></>;

}
function Offering({id,open}:{id:string;open:(screen:string,id?:string)=>void}){
 const item=useResource<Schema<'OfferingDetail'>>(`discovery/offerings/${id}`),slots=useResource<Schema<'SlotPage'>>(item.data&&item.data.category!=='product'?`discovery/offerings/${id}/availability`:null);
 const [slot,setSlot]=useState(''),[guests,setGuests]=useState(1),[guestName,setGuestName]=useState(''),[email,setEmail]=useState(''),[hold,setHold]=useState<Schema<'M5HoldResponse'>|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[order,setOrder]=useState<Schema<'OrderDetail'>|null>(null),[orderPayment,setOrderPayment]=useState<Schema<'PreparedOrderIntentResponse'>|null>(null),[reservation,setReservation]=useState<Schema<'ReservationView'>|null>(null),[key]=useState(requestKey);
 const payment=useResource<Schema<'PaymentStatusResponse'>>(hold?`customer/payments/${hold.paymentIntentId}`:null);
 const orderPaymentStatus=useResource<Schema<'PaymentStatusResponse'>>(orderPayment?`customer/payments/${orderPayment.paymentIntentId}`:null);
 async function book(){if(!item.data)return;setBusy(true);setError('');try{if(item.data.customerReservationEnabled){setReservation(await platform<Schema<'ReservationView'>>('customer/reservations',{availabilityId:slot,guests,guestName,requestKey:key}));slots.reload();return;}setHold(await platform<Schema<'M5HoldResponse'>>('customer/paid-holds',{kind:item.data.category==='event'?'ticket':'reservation',sourceId:item.data.category==='event'?id:slot,quantity:guests,guestName,requestKey:key}));}catch(e){setError(e instanceof Error?e.message:'Booking unavailable.');}finally{setBusy(false);}}
 async function checkout(){if(!hold)return;setBusy(true);setError('');try{await platform<Schema<'M5CheckoutResponse'>>(`customer/payments/${hold.paymentIntentId}/checkout`,{email});payment.reload();}catch(e){setError(e instanceof Error?e.message:'Checkout unavailable.');}finally{setBusy(false);}}
 async function orderCheckout(){if(!order)return;if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){setError('Enter your receipt email before continuing.');return;}setBusy(true);setError('');try{const prepared=await platform<Schema<'PreparedOrderIntentResponse'>>(`customer/orders/${order.id}/payment-intent`,{requestKey:key});setOrderPayment(prepared);await platform<Schema<'M5CheckoutResponse'>>(`customer/payments/${prepared.paymentIntentId}/checkout`,{email});}catch(e){setError(e instanceof Error?e.message:'Order checkout unavailable.');}finally{setBusy(false);}}
 return <main className={item.data?.category==='product'?'product-order':undefined}><State loading={item.loading} error={item.error} retry={item.reload}>{item.data&&<div className="faji-grid"><article className="faji-card"><img src={item.data.media[0]?.url??illustration} alt={item.data.media[0]?.alt??'Illustrative experience'}/><h1>{item.data.name}</h1><p>{item.data.description}</p><p className="faji-price">{money(item.data.priceMinor,item.data.currency)}</p><p>{item.data.branchName}</p><Action label="Save to wishlist" run={()=>platform(`customer/wishlist/${id}`,{},'PUT')}/></article><section className="faji-card">{item.data.category==='product'?<><h2>Order for pickup</h2><p>{item.data.branchName}</p>
 {!order&&<><label>Quantity<input type="number" min="1" max="100" value={guests||''} onChange={e=>setGuests(Number(e.target.value))}/></label>
 <strong>{money(Number(item.data.priceMinor)*guests,item.data.currency)}</strong>
 <AddToCart id={id} quantity={guests} open={()=>open('cart')}/></>}</>:<><h2>Availability & checkout</h2>{item.data.category==='event'&&<button className="faji-outline" onClick={()=>open('eventDetail',id)}>View event details</button>}<PlanQuote id={id} detail={item.data}/><button className="faji-primary" onClick={()=>open(item.data?.category==='event'?'checkout':'reservation',id)}>Choose date and time</button><State loading={slots.loading} error={slots.error} retry={slots.reload}/><form onSubmit={event=>{event.preventDefault();void book();}}><label>Guest name<input required maxLength={120} value={guestName} onChange={event=>setGuestName(event.target.value)}/></label><label>Guests<input type="number" min={1} max={50} required value={guests} onChange={event=>setGuests(Number(event.target.value))}/></label><label>Available time<select required={item.data.category!=='event'} value={slot} onChange={event=>setSlot(event.target.value)}><option value="">Choose an available time</option>{slots.data?.items.map(value=><option key={value.id} value={value.id} disabled={value.remaining<guests}>{new Date(value.startsAt).toLocaleString()} · {value.remaining} available</option>)}</select></label><button className="faji-primary" disabled={busy||(!slot&&item.data.category!=='event')}>{item.data.customerReservationEnabled?'Reserve a place':'Hold a place'}</button></form><p className="faji-muted">A hold is not a confirmed booking. In the payment simulation, only an authorized finance administrator can record its outcome; no provider is contacted and no money is taken.</p>{error&&<p role="alert">{error}</p>}{reservation&&<p role="status">Reservation {reservation.id}: {reservation.status}</p>}{hold&&<div className="faji-stack"><p role="status">Hold status: {hold.status}. Expires {new Date(hold.expiresAt).toLocaleString()}.</p>{hold.amountMinor&&<p className="faji-price">Server-priced total: {money(hold.amountMinor,hold.currency)}</p>}<form onSubmit={event=>{event.preventDefault();void checkout();}}><label>Receipt email<input type="email" required value={email} onChange={event=>setEmail(event.target.value)}/></label><button className="faji-primary" disabled={busy}>Start simulated payment</button></form><State loading={payment.loading} error={payment.error} retry={payment.reload}>{payment.data&&<><p>Simulated payment status: {payment.data.status}</p><button className="faji-outline" onClick={payment.reload}>Refresh status</button></>}</State></div>}</>}{item.data.category==='product'&&error&&<p role='alert'>{error}</p>}{item.data.customerOrderEnabled&&!order&&<Action disabled={!Number.isInteger(guests)||guests<1||guests>100} label="Place order for this item" run={async()=>{const value=await platform<Schema<'OrderDetail'>>('customer/orders',{branchId:item.data!.branchId,requestKey:key,items:[{catalogueId:id,quantity:guests,expectedPriceMinor:item.data!.priceMinor}]});setOrder(value);}}/>}{order&&<div className="faji-stack"><p>Order {order.id}: {order.status} · {money(order.totalMinor,order.currency)}</p><p>Order placement does not prove payment.</p><OrderPickup key={order.id} id={order.id} status={order.status}/><form onSubmit={event=>{event.preventDefault();void orderCheckout();}}><label>Receipt email<input type="email" required value={email} onChange={event=>setEmail(event.target.value)}/></label><button className="faji-primary" disabled={busy}>{orderPayment?'Start simulated checkout':'Prepare simulated checkout'}</button></form>{orderPayment&&<><p>Server-priced payment intent {money(orderPayment.amountMinor,orderPayment.currency)} · {orderPayment.status}</p><State loading={orderPaymentStatus.loading} error={orderPaymentStatus.error} retry={orderPaymentStatus.reload}>{orderPaymentStatus.data&&<><p role="status">Simulated payment status: {orderPaymentStatus.data.status}</p><button className="faji-outline" onClick={orderPaymentStatus.reload}>Refresh payment status</button></>}</State></>}<p className="faji-muted">No provider is contacted and no money is taken. Only an authorized finance administrator can record a simulated payment outcome.</p></div>}<ComingSoon title="Transport & courier services"/></section></div>}</State></main>;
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
 {screen==='myTickets'?<><h2 className="mt-8">Orders</h2><State loading={orders.loading} error={orders.error} empty={orders.data?.items.length===0} retry={orders.reload}>{orders.data?.items.map(order=><article className="faji-card" key={order.id}><p>{order.id} · {order.status}</p><p>{money(order.totalMinor,order.currency)}</p>{order.status==='fulfilled'&&<Review resource={`orders/${order.id}`}/>} {!['cancelled','fulfilled'].includes(order.status)&&<Action label="Cancel order" run={()=>platform(`customer/orders/${order.id}/cancellation`,{})} onSuccess={orders.reload}/>}</article>)}</State><h2 className="mt-8">Payments & holds</h2><State loading={holds.loading} error={holds.error} empty={holds.data?.items.length===0} retry={holds.reload}>{holds.data?.items.map(hold=><Payment key={hold.id} hold={hold}/>)}</State><h2 className="mt-8">Tickets</h2><State loading={tickets.loading} error={tickets.error} empty={tickets.data?.items.length===0}>{tickets.data?.items.map(ticket=><article className="faji-card" key={ticket.id}><h2>Event ticket</h2><p>{ticket.status} · {new Date(ticket.startsAt).toLocaleString()}</p><p>{ticket.id}</p>{ticket.qrToken?<QRCodeSVG value={ticket.qrToken} title="Server-issued ticket QR code" size={192}/>:<p>QR access is unavailable for this ticket.</p>}</article>)}</State></>:null}
 {!path&&<State error="This feature is not available yet. You can discover venues and book available experiences from the navigation."/>}{message&&<p role="status">{message}</p>}</main>;
}
function Payment({hold}:{hold:Schema<'M5HoldResponse'>}){const status=useResource<Schema<'PaymentStatusResponse'>>(`customer/payments/${hold.paymentIntentId}`);return <article className="faji-card"><p>Hold {hold.status}</p><State loading={status.loading} error={status.error} retry={status.reload}>{status.data&&<><p>Simulated payment: {status.data.status} · {money(status.data.amountMinor,status.data.currency)}</p><p>Recorded: {status.data.verifiedAt??'Awaiting simulated outcome'}</p><button className="faji-outline" onClick={status.reload}>Refresh payment status</button>{status.data.status==='succeeded'&&<><a className="faji-outline" href={`/receipts/${hold.paymentIntentId}`}>View payment receipt</a><Refunds paymentId={hold.paymentIntentId} amount={status.data.amountMinor}/></>}<p className="faji-muted">This is a persisted application-level simulation; no external provider or real money is involved.</p></>}</State></article>;}
function Review({resource}:{resource:string}){const [body,setBody]=useState(''),[rating,setRating]=useState(5),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);return <details className="mt-5"><summary>Write or update a verified review</summary><form onSubmit={async event=>{event.preventDefault();setBusy(true);try{await platform(`customer/${resource}/review`,{rating,body},'PUT');setMessage('Review saved.');}catch(e){setMessage(e instanceof Error?e.message:'Review unavailable.');}finally{setBusy(false);}}}><label>Rating<input type="number" min={1} max={5} required value={rating} onChange={event=>setRating(Number(event.target.value))}/></label><label>Your review<textarea required maxLength={2000} value={body} onChange={event=>setBody(event.target.value)}/></label><button disabled={busy} className="faji-outline">Save review</button></form>{message&&<p role="status">{message}</p>}</details>;}
function Refunds({paymentId,amount}:{paymentId:string;amount:string}){
 const refunds=useResource<Schema<'M5RefundPage'>>(`customer/payments/${paymentId}/refunds`);const [value,setValue]=useState(''),[reason,setReason]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[key,setKey]=useState(requestKey);
 return <details className="mt-5"><summary>Refund requests</summary><State loading={refunds.loading} error={refunds.error} retry={refunds.reload}>{refunds.data?.items.map(refund=><p key={refund.id}>{money(refund.amountMinor)} · {refund.status}</p>)}</State><form onSubmit={async event=>{event.preventDefault();setBusy(true);setMessage('');try{await platform(`customer/payments/${paymentId}/refunds`,{requestKey:key,amountMinor:String(Math.round(Number(value)*100)),reason});refunds.reload();setMessage('Refund requested. Processing and eligibility are determined by the server.');}catch(e){setMessage(e instanceof Error?e.message:'Unable to request refund.');}finally{setBusy(false);}}}><label>Refund amount (NGN)<input required type="number" min="0.01" max={Number(amount)/100} step="0.01" value={value} onChange={event=>{setValue(event.target.value);setKey(requestKey());}}/></label><label>Reason<textarea required minLength={5} maxLength={500} value={reason} onChange={event=>{setReason(event.target.value);setKey(requestKey());}}/></label><button disabled={busy} className="faji-outline">Request refund</button></form>{message&&<p role="status">{message}</p>}</details>;
}
function SavedPlans({open}:{open:(id:string)=>void}){const plans=usePages<Schema<'CustomerSavedPlanPage'>>('plans');return <main><h1>My plans</h1><State loading={plans.loading} error={plans.error} empty={plans.data?.items.length===0} retry={plans.reload}>{plans.data?.items.map(plan=><article className="faji-card mt-5" key={plan.id}><h2>{plan.occasion}</h2><p>{plan.guests} guests · {plan.location} · {new Date(plan.startsAfter).toLocaleString()}</p><p>{plan.budgetMinor==='0'?'Flexible budget':money(plan.budgetMinor,plan.currency)} · {plan.status}</p>{plan.status!=='archived'&&<><SavedPlanEditor key={plan.revision} plan={plan} reload={plans.reload}/><PlanRecommendations id={plan.id} open={open}/><Action label="Archive plan" run={()=>platform(`plans/${plan.id}/archive`,{})} onSuccess={plans.reload}/></>}</article>)}</State><More resource={plans}/></main>;}
function PlanRecommendations({id,open}:{id:string;open:(id:string)=>void}){const recommendations=useResource<Schema<'CustomerPlanRecommendationPage'>>(`plans/${id}/recommendations`);return <State loading={recommendations.loading} error={recommendations.error} empty={recommendations.data?.items.length===0} retry={recommendations.reload}>{recommendations.data?.items.map(item=><div className="faji-row" key={item.id}><p>{item.name} · {money(item.totalMinor,item.currency)}</p><button className="faji-outline" onClick={()=>open(item.id)}>View current availability</button></div>)}</State>;}
function SupportThread({id}:{id:string}){const messages=useResource<Schema<'SupportMessagePage'>>(`customer/support/${id}/messages`);const [body,setBody]=useState(''),[error,setError]=useState('');return <div><State loading={messages.loading} error={messages.error}>{messages.data?.items.map(message=><p key={message.id}>{message.body}</p>)}</State><form onSubmit={async event=>{event.preventDefault();try{await platform(`customer/support/${id}/messages`,{requestKey:requestKey(),message:body});setBody('');messages.reload();}catch(e){setError(e instanceof Error?e.message:'Unable to send reply.');}}}><label>Reply<textarea required maxLength={4000} value={body} onChange={event=>setBody(event.target.value)}/></label><button className="faji-outline">Send reply</button></form>{error&&<p role="alert">{error}</p>}<Action label="Close case" run={()=>platform(`customer/support/${id}/closure`,{},'PUT')}/></div>;}
