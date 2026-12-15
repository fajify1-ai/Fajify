'use client';
import {useState} from 'react';
import {platform} from '@faji/web-ui/client';
import type {Schema} from '@faji/web-ui/types';

export async function submitPayment(id:string){
 const result=await platform<Schema<'M5CheckoutResponse'>>('customer/payments/'+id+'/checkout',{});
 if(result.paymentIntentId!==id||result.status!=='succeeded'){
  throw new Error('Payment was not confirmed. Refresh the status before trying again.');
 }
}

export default function SimulatedPayment({id,total,reload}:{id:string;total:string;reload:()=>void}){
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 return <form className="checkout-summary" onSubmit={async event=>{
  event.preventDefault();
  if(busy)return;
  setBusy(true);
  setError('');
  try{await submitPayment(id);reload();}
  catch(e){setError(e instanceof Error?e.message:'Unable to confirm payment.');}
  finally{setBusy(false);}
 }}>
  <PayButton total={total} busy={busy}/>
  {error&&<p role="alert">{error}</p>}
 </form>;
}

export function PayButton({total,busy,label='Pay'}:{total:string;busy:boolean;label?:string}){
 return <>
  <button type="submit" className="faji-primary checkout-pay" disabled={busy} aria-busy={busy}>
   <span>{busy?'Processing…':label}</span><span>{total}</span>
  </button>
  <p className="faji-muted">Simulation only · No real charge<br/>Your receipt is saved to your account.</p>
 </>;
}
