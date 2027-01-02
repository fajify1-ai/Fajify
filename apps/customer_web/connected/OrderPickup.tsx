'use client';
import {transactionStatus} from "../webapp/locales/transactionStatus";
import { useCustomerLanguage } from "../webapp/store/customerLanguage";
import {PayButton,submitPayment} from './SimulatedPayment';
import {isVerifiedPayment} from './paymentVerification';
import type {Schema} from '@faji/web-ui/types';
import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {platform} from '@faji/web-ui/client';

type Pickup = { code: string; expiresAt: string };
export default function OrderPickup({
  id,
  status,
  total,
  onStatus,
}: {
  total:string;
  id: string;
  status: string;
  onStatus?: (id:string,status:string)=>void;
}) {
  const { locale, tr } = useCustomerLanguage();
  const [delivery,setDelivery]=useState(false);
  const [state, setState] = useState(status);
  const [proof, setProof] = useState<Pickup>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (state === 'fulfilled' || state === 'cancelled') return;
    let live = true;
    async function check() {
      if (document.hidden) return;
      try {
        const order = await platform<{ status: string }>(
          'customer/orders/' + id,
        );
        if (live) {
          setState(order.status);
          onStatus?.(id,order.status);
          setError((previous)=>previous.startsWith('Could not refresh')?'':previous);
        }
      } catch {
        if (live) setError('Could not refresh this order. Reopen it to retry.');
      }
    }
    void check();
    const timer = setInterval(check, 15000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [id, state, onStatus]);
  useEffect(() => {
    if (!proof) return;
    const timer = setTimeout(
      () => setExpired(true),
      Math.max(0, Date.parse(proof.expiresAt) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [proof]);
  async function issue() {
    setBusy(true);
    setProof(undefined);
    setError('');
    setExpired(false);
    try {
      setProof(
        await platform<Pickup>('customer/orders/' + id + '/pickup-code', {}),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not get a pickup code.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="customer-pickup" aria-label={tr("Order pickup")}>
      <OrderPayment total={total} id={id} onDelivery={setDelivery} placed={state==='placed'}/>
      {delivery&&<p>{tr("Delivery by the branch")}</p>}<h3 aria-live="polite">
        {state === 'fulfilled'
          ? delivery?'Delivered':tr("Order collected")
          : state === 'cancelled'
            ? tr("Order cancelled")
            : state === 'ready'
              ? delivery?tr("Ready for delivery"):tr("Ready for pickup")
              : tr('Order status: {status}',{status:tr(transactionStatus(state))})}
      </h3>
      {state === 'ready' ? (
        <>
          <p>
            {tr("Show this code only when you receive your order. A new code replaces the previous one.")}
          </p>
          {proof && !expired && (
            <>
              <QRCodeSVG
                value={'FAJI-ORDER:1:' + id + ':' + proof.code}
                size={196}
                marginSize={4}
              />
              <strong>{proof.code.match(/.{4}/g)?.join(' ')}</strong>
              <small>
                {tr("Expires at {time}",{time:new Date(proof.expiresAt).toLocaleTimeString(locale,{timeZone:"Africa/Lagos"})})}
              </small>
            </>
          )}
          {expired && <p role="status">{tr("Code expired. Request a new one.")}</p>}
          <button className="faji-primary" disabled={busy} onClick={issue}>
            {busy
              ? tr("Getting code…")
              : proof
                ? delivery?tr("Get new delivery code"):tr("Get new pickup code")
                : delivery?tr("Show delivery code"):tr("Show pickup code")}
          </button>
        </>
      ) : (
        state !== 'cancelled' &&
        state !== 'fulfilled' && (
          <p>{tr(delivery?"Your delivery code will be available when the order is ready.":"Your pickup code will be available when the order is ready.")}</p>
        )
      )}
      {error && <p role="alert">{tr(error)}</p>}
    </section>
  );
}

type PaymentState={delivery:boolean;paymentIntentId:string|null;status:string|null;mode:string|null;submitted:boolean;verified?:boolean};
function OrderPayment({id,placed,onDelivery,total}:{id:string;total:string;placed:boolean;onDelivery:(delivery:boolean)=>void}){
  const { tr } = useCustomerLanguage();
 const [payment,setPayment]=useState<PaymentState>();
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [revision,refresh]=useState(0);
 const root='customer/orders/'+id;
 useEffect(()=>{
  let active=true;
  const check=async()=>{
   try{
    const result=await platform<PaymentState>(root+'/payment-state');
    // The order projection omits verifiedAt. Read the owning payment before showing Paid.
    let verified=false;
    if(result.status==='succeeded'&&result.paymentIntentId){
      try{
        const status=await platform<Schema<'PaymentStatusResponse'>>('customer/payments/'+encodeURIComponent(result.paymentIntentId));
        verified=isVerifiedPayment(status,result.paymentIntentId);
      }catch{/* The order still exists; remain pending confirmation. */}
    }
    if(active){setPayment({...result,verified});onDelivery(result.delivery)}
   }catch{if(active)setPayment(undefined)}
  };
  void check();
  const timer=placed?setInterval(()=>{if(!document.hidden)void check()},10000):undefined;
  return ()=>{active=false;clearInterval(timer)};
 },[root,placed,revision,onDelivery]);
 if(!payment)return <button onClick={()=>refresh(v=>v+1)}>{tr("Refresh payment status")}</button>;
 const retry=payment.status==='failed'||payment.status==='cancelled';
 const submitted=payment.status==='pending'&&payment.submitted;
 const accepted=payment.status==='succeeded';
 const paid=accepted&&payment.verified===true;
 return <section className="checkout-summary">
  <p className="checkout-state" data-paid={paid} aria-live="polite">{paid?(payment.mode==='simulated'?tr("Payment confirmed · Simulation"):tr("Paid")):submitted?tr("Payment incomplete"):retry?tr("Payment unsuccessful"):payment.status?tr("Payment pending"):placed?tr("Awaiting payment"):tr("No online payment")}</p>
  {paid&&payment.paymentIntentId&&<a className="faji-outline" href={`/receipts/${payment.paymentIntentId}`}>{tr("View payment receipt")}</a>}
  {accepted&&!paid&&<button type="button" className="faji-outline" onClick={()=>refresh(v=>v+1)}>{tr("Refresh payment status")}</button>}
  {placed&&!accepted&&(!payment.mode||payment.mode==='simulated')&&<form className="faji-stack" onSubmit={async e=>{
   e.preventDefault();
   if(busy)return;
   setBusy(true);setError('');
   try{
    const intent=retry?await platform<PaymentState>(root+'/payment-retry',{requestKey:'retry-'+payment.paymentIntentId,previousPaymentIntentId:payment.paymentIntentId}):
     payment.paymentIntentId?payment:await platform<PaymentState>(root+'/payment-intent',{requestKey:'pickup-'+id});
    if(!intent.paymentIntentId)throw new Error(tr("Payment unavailable."));
    await submitPayment(intent.paymentIntentId);
    // Do not infer final payment from the POST. Wait for owner-scoped status reads.
    setPayment(undefined);
   }catch(e){setError(e instanceof Error?e.message:"Refresh your payment status and retry.")}
   finally{refresh(v=>v+1);setBusy(false)}
  }}>
   <PayButton total={total} busy={busy} label={retry?tr("Retry"):submitted?tr("Resume payment"):tr("Pay")}/>
  </form>}
  {!paid&&error&&<p role="alert">{tr(error)}</p>}
 </section>
}
