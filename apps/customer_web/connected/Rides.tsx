'use client';
import {useEffect,useRef,useState} from 'react';
import {money,platform,usePages,useResource,State,More,PlatformError} from '@faji/web-ui/client';
import {LocationMap,type Coordinates} from '@faji/web-ui/location';
import type {Schema} from '@faji/web-ui/types';
import {useCustomerLanguage} from '../webapp/store/customerLanguage';
import {useDarkMode} from '../webapp/store/darkMode';
import {isVerifiedPayment,visiblePaymentStatus} from './paymentVerification';
import {validResourceId} from './activityContext';
import {coordinateInput,routeInput,validQuote,quoteExpired,rideKey,cancellable,activeRide,rideLabel,type RidePage,type RideQuote,type RideRecord,type RideRoute} from './rideContract';

type PointInput={latitude:string;longitude:string};
type QuoteSelection={quote:RideQuote;route:RideRoute};
const blankPoint=()=>({latitude:'',longitude:''});
const pointInput=(p:Coordinates):PointInput=>({latitude:String(p.latitude),longitude:String(p.longitude)});
export default function Rides(){
 const {locale,tr}=useCustomerLanguage();
 const {dark}=useDarkMode();
 const history=usePages<RidePage>('customer/rides');
 const [pickup,start]=useState<PointInput>(blankPoint),[destination,end]=useState<PointInput>(blankPoint);
 const [select,choose]=useState<'pickup'|'destination'>('pickup'),[selection,setSelection]=useState<QuoteSelection|null>(null);
 const [busy,setBusy]=useState(false),[message,notify]=useState(''),[error,setError]=useState(''),[uncertain,setUncertain]=useState(false),[selected,setSelected]=useState<string|null>(null),[now,setNow]=useState(Date.now);
 const lock=useRef(false);
 const p=coordinateInput(pickup.latitude,pickup.longitude),d=coordinateInput(destination.latitude,destination.longitude),route=routeInput(p,d);
 const blocked=busy||uncertain;
 const row=history.data?.items.find(t=>t.id===selected);
 const active=history.data?.items.some(t=>activeRide(t.status))??false;
 // Refresh authoritative status when online or returning from another app; no invented timeline.
 useEffect(()=>{const refresh=()=>{if(!document.hidden&&navigator.onLine)history.reload()};
  window.addEventListener('online',refresh);document.addEventListener('visibilitychange',refresh);
  return()=>{window.removeEventListener('online',refresh);document.removeEventListener('visibilitychange',refresh)};
 },[history.reload]);
 useEffect(()=>{if(!active)return;const timer=window.setInterval(()=>{if(!document.hidden&&navigator.onLine)history.reload()},15000);return()=>window.clearInterval(timer)},[active,history.reload]);
 useEffect(()=>{if(!selection)return;const timer=window.setInterval(()=>setNow(Date.now()),1000);return()=>window.clearInterval(timer)},[selection]);
 function edit(key:'pickup'|'destination',value:PointInput){if(lock.current||uncertain)return;setSelection(null);notify('');setError('');if(key==='pickup')start(value);else end(value)}
 function pick(point:Coordinates){edit(select,pointInput(point));if(select==='pickup')choose('destination')}
 async function run(action:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setError('');notify('');try{await action()}catch(e){setError(e instanceof Error?e.message:'Unable to update your ride. Please retry.')}finally{lock.current=false;setBusy(false)}}
 async function requestRide(){
  if(!selection||(!uncertain&&quoteExpired(selection.quote)))return;
  await run(async()=>{
   // Replays preserve the exact quoted route and key, including after an ambiguous network loss.
   try{
    const result=await platform<{id?:string;replayed?:boolean}>('customer/rides',{...selection.route,quoteId:selection.quote.id,idempotencyKey:rideKey(selection.quote)});
    if(!result.id||!validResourceId(result.id)){setUncertain(true);throw Error('Request result unavailable. Retry the same request or check your ride history.')}
    setUncertain(false);setSelection(null);setSelected(result.id);history.reload();notify('Ride requested. Check your ride history for the latest status.');
   }catch(e){if(e instanceof PlatformError&&e.status===409&&e.message==='Quote expired'){setUncertain(false);setSelection(null)}else if(!(e instanceof PlatformError)||e.status>=500||e.status===409){setUncertain(true);history.reload()}else if(!uncertain){setUncertain(false)}throw e}
  })
 }
 function locate(){if(blocked)return;if(!navigator.geolocation){setError('Location is unavailable. Enter coordinates or choose your pickup on the map.');return}
  void run(()=>new Promise<void>((resolve,reject)=>navigator.geolocation.getCurrentPosition(position=>{
   start(pointInput({latitude:position.coords.latitude,longitude:position.coords.longitude}));setSelection(null);choose('destination');resolve()
  },()=>reject(Error('Location permission or signal unavailable. Choose the pickup manually.')),{timeout:10000,maximumAge:0})))
 }
 return <main className="connected customer-shell"><section className="faji-stack mx-auto max-w-[680px] p-5">
  <a className="faji-outline self-start" href="/customer#home">{tr('Back to home')}</a>
  <header className="relative overflow-hidden rounded-[20px] min-h-[164px] text-white bg-[#101827]">
   <div aria-hidden="true" className="absolute inset-0 bg-cover bg-center opacity-20" style={{backgroundImage:'url(/reference/a9678cfec86c3be1.jpg)'}}/>
   <div className="relative p-5"><p className="text-xs font-bold uppercase tracking-widest text-white/75">{tr('Transportation')}</p><h1 className="mt-2 text-2xl font-black">{tr('Book a ride')}</h1><p className="text-sm">{tr('QA ride booking · no real payment. Fare and ride availability are confirmed by the server.')}</p></div>
  </header>
  <section className="faji-card faji-stack rounded-[18px]" style={{background:dark?'#151d2b':undefined}}>
   <h2 className="text-lg font-bold">{tr('Your route')}</h2>
   {(['pickup','destination'] as const).map(key=><fieldset key={key} disabled={blocked} className="grid gap-2 min-w-0"><legend className="font-bold">{tr(key==='pickup'?'Pickup':'Destination')}</legend>
    <button type="button" className={select===key?'faji-primary':'faji-outline'} aria-pressed={select===key} onClick={()=>choose(key)}>{tr(key==='pickup'?'Choose pickup on map':'Choose destination on map')}</button>
    <div className="grid grid-cols-2 gap-2">{(['latitude','longitude'] as const).map(axis=><label className="min-w-0 text-sm" key={axis}>{tr(axis==='latitude'?'Latitude':'Longitude')}<input className="w-full min-w-0 rounded-xl" type="text" inputMode="decimal" value={(key==='pickup'?pickup:destination)[axis]} onChange={e=>edit(key,{...(key==='pickup'?pickup:destination),[axis]:e.target.value})}/></label>)}</div>
   </fieldset>)}
   <button disabled={blocked} className="faji-outline" onClick={locate}>{tr('Use my location for pickup')}</button>
   <LocationMap center={p??{latitude:6.5244,longitude:3.3792}} onPick={blocked?undefined:pick} pins={[...(p?[{...p,id:'pickup',name:tr('Pickup')}]:[]),...(d?[{...d,id:'destination',name:tr('Destination')}]:[])]} fallbackText={tr('Enter the coordinates above if the map is unavailable.')} translate={tr}/>
   <p>{tr('Standard ride · straight-line fare estimate')}</p>
   <button className="faji-primary" disabled={blocked||!route} onClick={()=>void run(async()=>{if(!route)return;setSelection(null);const result=await platform<unknown>('customer/rides/quotes',route);if(!validQuote(result)||quoteExpired(result))throw Error('A valid fare quote is unavailable. Try again.');setSelection({quote:result,route});setNow(Date.now())})}>{tr('Get fare')}</button>
   {selection&&<article className="faji-card faji-stack"><h3 className="text-lg font-bold">{money(selection.quote.amountMinor,selection.quote.currency)}</h3><p>{tr('Valid until {time}',{time:new Date(selection.quote.expiresAt).toLocaleTimeString(locale,{timeZone:'Africa/Lagos'})})}</p>
    {quoteExpired(selection.quote,now)&&<p role="status">{tr('This fare has expired.')}</p>}
    {uncertain&&<p role="alert">{tr('The outcome is not confirmed. Check your ride history and retry the same request; do not request another ride until this is resolved.')}</p>}
    <button disabled={busy||(!uncertain&&quoteExpired(selection.quote,now))} className="faji-primary" onClick={()=>void requestRide()}>{tr(uncertain?'Retry the same request':'Request ride')}</button>
   </article>}
   {message&&<p role="status">{tr(message)}</p>}{error&&<p role="alert">{tr(error)}</p>}
  </section>
  <section className="faji-stack"><div className="flex flex-wrap items-center justify-between gap-2"><h2>{tr('Your rides')}</h2><button className="faji-outline" onClick={history.reload}>{tr('Refresh rides')}</button></div>
   <State loading={history.loading} error={history.error} retry={history.reload} empty={history.data?.items.length===0}>
    {history.data?.items.filter(t=>validResourceId(t.id)).map(t=><article className="faji-card rounded-[18px]" key={t.id}><h3>{tr(rideLabel(t.status))}</h3><p>{money(t.amount_minor,t.currency)} · {tr(t.category)}</p><small>{new Date(t.created_at).toLocaleString(locale,{timeZone:'Africa/Lagos'})}</small><button className="faji-outline mt-3" onClick={()=>setSelected(t.id)}>{tr('View ride')}</button></article>)}
   </State><More resource={history} translate={tr}/>
   {row&&<RideDetail key={row.id} record={row} reload={history.reload} close={()=>setSelected(null)}/>}
   {selected&&!row&&!history.loading&&!history.error&&<p role="status">{tr('Ride details will appear when the ride is available in your history. Refresh or load more rides.')}</p>}
  </section>
 </section></main>
}
function RideDetail({record,reload,close}:{record:RideRecord;reload:()=>void;close:()=>void}){
 const {tr}=useCustomerLanguage();const [paymentId,setPaymentId]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const lock=useRef(false);
 const payment=useResource<Schema<'PaymentStatusResponse'>>(paymentId?'customer/payments/'+paymentId:null);
 const verified=!!paymentId&&isVerifiedPayment(payment.data,paymentId);
 async function run(action:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setError('');setMessage('');try{await action()}catch(e){setError(e instanceof Error?e.message:'Unable to update this ride.')}finally{setBusy(false);lock.current=false}}
 return <article className="faji-card faji-stack rounded-[18px]" aria-label={tr('Ride details')}>
  <div className="flex justify-between gap-3"><h2>{tr('Ride details')}</h2><button className="faji-outline" onClick={close}>{tr('Close')}</button></div>
  <p>{tr(rideLabel(record.status))} · {money(record.amount_minor,record.currency)}</p><p className="text-sm [overflow-wrap:anywhere]">{tr('Reference')}: {record.id}</p>
  <p>{tr('Driver location and detailed timeline are not available in this review. Status is refreshed from your ride history.')}</p>
  {cancellable(record.status)&&<button disabled={busy} className="faji-outline" onClick={()=>{if(window.confirm(tr('Cancel this ride?')))void run(async()=>{await platform('customer/rides/'+record.id+'/cancellation',{});reload();setMessage('Cancellation request accepted. Refresh to see the confirmed status.')})}}>{tr('Cancel ride')}</button>}
  {record.status==='completed'&&!paymentId&&<button className="faji-outline" disabled={busy} onClick={()=>void run(async()=>{const result=await platform<{rideId?:string;paymentIntentId?:string}>('customer/rides/'+record.id+'/payment-intent',undefined,'POST');if(result.rideId!==record.id||!result.paymentIntentId||!validResourceId(result.paymentIntentId))throw Error('Payment intent unavailable.');setPaymentId(result.paymentIntentId)})}>{tr('Review simulated payment')}</button>}
  {paymentId&&<><p>{tr('Simulation only · No real charge')}</p><State loading={payment.loading} error={payment.error} retry={payment.reload}>
    {payment.data&&<p>{tr(visiblePaymentStatus(payment.data,paymentId))}</p>}
    {record.status==='completed'&&payment.data?.paymentIntentId===paymentId&&payment.data.status==='pending'&&<button className="faji-primary" disabled={busy} onClick={()=>void run(async()=>{try{const checkout=await platform<Schema<'M5CheckoutResponse'>>('customer/payments/'+paymentId+'/checkout',{});if(checkout.paymentIntentId!==paymentId||checkout.mode!=='simulated')throw Error('Simulated checkout result could not be verified.')}finally{payment.reload()}})}>{tr('Submit simulated payment')}</button>}
    {verified&&<a className="faji-outline" href={'/receipts/'+paymentId}>{tr('View payment receipt')}</a>}
    <button className="faji-outline" onClick={payment.reload}>{tr('Refresh payment status')}</button>
  </State></>}
  {message&&<p role="status">{tr(message)}</p>}{error&&<p role="alert">{tr(error)}</p>}
 </article>
}
