'use client';
import {useState} from 'react';
import {platform} from '@faji/web-ui/client';
import type {Schema} from '@faji/web-ui/types';

export async function submitPayment(id:string,email:string){
 const result=await platform<Schema<'M5CheckoutResponse'>>('customer/payments/'+id+'/checkout',{email:email.trim()});
 if(result.paymentIntentId!==id||result.status!=='succeeded'){
  throw new Error('Payment was not confirmed. Refresh the status before trying again.');
 }
}

export default function SimulatedPayment({id,reload}:{id:string;reload:()=>void}){
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 return <form className="faji-stack" onSubmit={async event=>{
  event.preventDefault();
  if(busy)return;
  const email=String(new FormData(event.currentTarget).get('email'));
  setBusy(true);
  setError('');
  try{await submitPayment(id,email);reload();}
  catch(e){setError(e instanceof Error?e.message:'Unable to confirm payment.');}
  finally{setBusy(false);}
 }}>
  <label>Receipt email<input type="email" name="email" required maxLength={254} autoComplete="email"/></label>
  <p>Simulated payment · No money will be taken.</p>
  <button className="faji-primary" disabled={busy}>{busy?'Processing…':'Pay in simulation'}</button>
  {error&&<p role="alert">{error}</p>}
 </form>;
}
