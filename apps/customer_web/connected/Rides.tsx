'use client';
import {useState} from 'react';
import {money,platform,useResource,State} from '@faji/web-ui/client';
import {LocationMap,type Coordinates} from '@faji/web-ui/location';

type Trip={id:string;status:string;amount_minor:string;currency:string};
type Quote={id:string;amountMinor:string;currency:string;expiresAt:string};
export default function Rides(){
 const history=useResource<{items:Trip[]}>('customer/rides');
 const [pickup,start]=useState<Coordinates>(),[destination,end]=useState<Coordinates>();
 const [select,choose]=useState<'pickup'|'destination'>('pickup');
 const [quote,setQuote]=useState<Quote>(),[busy,setBusy]=useState(false);
 const [message,notify]=useState('');
 const route={pickup,destination,category:'standard'};
 function pick(point:Coordinates){
  if(busy)return;
  setQuote(undefined);notify('');
  if(select==='pickup'){start(point);choose('destination')}else end(point);
 }
 async function run(action:()=>Promise<void>){
  if(busy)return;
  setBusy(true);notify('');
  try{await action()}catch(e){notify(e instanceof Error?e.message:'Unable to update your ride. Please retry.')}
  finally{setBusy(false)}
 }
 return <main className="connected"><section className="faji-stack" style={{maxWidth:680,margin:'auto',padding:20}}>
 <a href="/customer#home">← Customer home</a><h1>Fajify Ride</h1>
 <p>Choose a pickup point and destination on the map. Standard fares use a straight-line estimate.</p>
 {(['pickup','destination'] as const).map(key=><button key={key} disabled={busy} className={select===key?'faji-primary':'faji-outline'} aria-pressed={select===key} onClick={()=>choose(key)}>
 {key==='pickup'?'Pickup':'Destination'} · {route[key] ? route[key].latitude.toFixed(5)+', '+route[key].longitude.toFixed(5):'Choose on map'}</button>)}
 <LocationMap center={pickup??{latitude:6.5244,longitude:3.3792}} onPick={pick} pins={Object.entries({pickup,destination}).flatMap(([id,p])=>p?[{...p,id,name:id}]:[])}/>
 <button disabled={busy||!pickup||!destination} className="faji-outline" onClick={()=>run(async()=>setQuote(await platform<Quote>('customer/rides/quotes',route)))}>Get fare</button>
 {quote&&<article className="faji-card"><h2>{money(quote.amountMinor,quote.currency)}</h2><p>Valid until {new Date(quote.expiresAt).toLocaleTimeString()}</p>
 <button disabled={busy} className="faji-primary" onClick={()=>run(async()=>{
  if(Date.parse(quote.expiresAt)<=Date.now()){setQuote(undefined);throw Error('Get a fresh fare before requesting a ride.')}
  await platform('customer/rides',{...route,quoteId:quote.id,idempotencyKey:'ride-'+quote.id});
  setQuote(undefined);history.reload();notify('Ride requested.');
 })}>Request ride</button></article>}
 <p role="status">{message}</p>
 <h2>Your rides</h2><button onClick={history.reload}>Refresh rides</button>
 <State loading={history.loading} error={history.error} retry={history.reload}>
 {history.data?.items.map(t=><article className="faji-card" key={t.id}>
 <h3>{money(t.amount_minor,t.currency)} · {t.status.replaceAll('_',' ')}</h3>
 {['requested','offered','assigned','driver_arriving'].includes(t.status)&&<button disabled={busy} onClick={()=>run(async()=>{
  await platform('customer/rides/'+t.id+'/cancellation',{});history.reload();
 })}>Cancel ride</button>}
 {t.status==='completed'&&<form onSubmit={e=>{
  e.preventDefault();const email=new FormData(e.currentTarget).get('email');
  void run(async()=>{
   const intent=await platform<{paymentIntentId:string}>('customer/rides/'+t.id+'/payment-intent',undefined,'POST');
   const result=await platform<{status:string}>('customer/payments/'+intent.paymentIntentId+'/checkout',{email});
   notify('Simulated payment · '+result.status);
  });
 }}><label>Receipt email<input name="email" type="email" required/></label><button disabled={busy}>Check or submit simulated payment</button></form>}
 </article>)}
 </State></section></main>
}
