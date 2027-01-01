'use client';
import {useEffect,useState,useRef} from 'react';
import {platform,money,PlatformError,requestKey} from '@faji/web-ui/client';
import type {Schema} from '@faji/web-ui/types';
import type {TicketStoreEvent} from '@faji/web-ui/ticket-storefront';
import {validQuote,parsePromo,type TicketQuote,type Hold,validMinor} from '../lib/data';
import {TicketAuth} from './TicketAuth';

interface Selection{classId:string;name:string;quantity:number}
interface Attempt{key:string;sourceId:string;classId:string;quantity:number;expectedAmountMinor:string;guestName:string;promoCode?:string;hold?:Hold}
const keyFor=(event:string,subject:string)=>'faji:ticket:checkout:'+encodeURIComponent(subject)+':'+event;
function readAttempt(event:string,subject:string):Attempt|null{
 try{const raw=sessionStorage.getItem(keyFor(event,subject));if(!raw)return null;const a=JSON.parse(raw) as Attempt;return a.sourceId===event&&typeof a.key==='string'&&typeof a.classId==='string'&&Number.isInteger(a.quantity)&&a.quantity>0&&a.quantity<=50&&validMinor(a.expectedAmountMinor)&&typeof a.guestName==='string'?a:null}catch{return null}
}
function writeAttempt(event:string,subject:string,a:Attempt|null){if(a)sessionStorage.setItem(keyFor(event,subject),JSON.stringify(a));else sessionStorage.removeItem(keyFor(event,subject));}
export function TicketCheckout({event,quantities,theme,onBack}:{event:TicketStoreEvent;quantities:Record<string,number>;theme:'dark'|'light';onBack:()=>void}){
 const [selection]=useState<Selection[]>(()=>event.classes.filter(c=>(quantities[c.id]??0)>0).map(c=>({classId:c.id,name:c.name,quantity:quantities[c.id]})));
 const [index,setIndex]=useState(0),[attempt,setAttempt]=useState<Attempt|null>(null),[payment,setPayment]=useState<Schema<'PaymentStatusResponse'>>(),[finished,setFinished]=useState<string[]>([]);
 const [subject,setSubject]=useState('');const [auth,setAuth]=useState<'checking'|'signedout'|'ready'|'wrong'>('checking'),[guest,setGuest]=useState(''),[promo,setPromo]=useState(''),[promoInput,setPromoInput]=useState(''),[quoteResult,setQuoteResult]=useState<{key:string,quote:TicketQuote}>(),[error,setError]=useState(''),[busy,setBusy]=useState(false),[revision,setRevision]=useState(0),[loaded,setLoaded]=useState(false);
 const lock=useRef(false),current=selection[index],active=attempt?.hold;
 const resumed=attempt&&(!current||attempt.classId!==current.classId||attempt.quantity!==current.quantity);
 const classId=attempt?.classId??current?.classId,qty=attempt?.quantity??current?.quantity,category=event.classes.find(c=>c.id===classId)?.name??current?.name??'Ticket category';
 const qkey=current?JSON.stringify([current.classId,current.quantity,promo,revision]):'';const quote=quoteResult?.key===qkey?quoteResult.quote:undefined;
 const selected=!!classId&&!!qty,complete=index>=selection.length&&!attempt;
 function persist(a:Attempt|null){if(!subject)throw Error('Sign in to continue.');writeAttempt(event.id,subject,a);setAttempt(a);}
 function checkAuth(){setAuth('checking');setSubject('');setAttempt(null);setPayment(undefined);setGuest('');setFinished([]);void platform<{accountType?:string;subject?:string}>('auth/me').then(async identity=>{if(identity.accountType!=='customer'||typeof identity.subject!=='string'||!identity.subject){setAuth('wrong');return}setSubject(identity.subject);setAttempt(readAttempt(event.id,identity.subject));setAuth('ready');const profile=await platform<Schema<'ProfileView'>>('customer/profile').catch(()=>null);if(profile?.displayName)setGuest(g=>g||profile.displayName)}).catch(error=>{setAuth(error instanceof PlatformError&&error.status===401?'signedout':'wrong');setError(error instanceof Error?error.message:'Sign in to continue.')})}
 useEffect(()=>{setLoaded(true);checkAuth()},[event.id]);
 useEffect(()=>{if(auth!=='ready'||!loaded||!current||attempt)return;let live=true;setQuoteResult(undefined);setError('');void platform<unknown>('customer/paid-holds/ticket-quote',{sourceId:event.id,quantity:current.quantity,...(current.classId==='legacy'?{}:{ticketClassId:current.classId}),...(promo?{promoCode:promo}:{})}).then(q=>{if(!validQuote(q))throw Error('Ticket price unavailable.');if(live)setQuoteResult({key:qkey,quote:q})}).catch(e=>{if(live)setError(e instanceof Error?e.message:'Ticket price unavailable.')});return ()=>{live=false}},[auth,loaded,event.id,current,attempt,promo,revision,qkey]);
 async function refresh(id:string){try{const response=await platform<Schema<'PaymentStatusResponse'>>('customer/payments/'+id);if(response.paymentIntentId!==id||!validMinor(response.amountMinor))throw Error('Payment status unavailable.');setPayment(response);return response;}catch(error){setError(error instanceof Error?error.message:'Payment status unavailable.');return null}}
 useEffect(()=>{if(auth==='ready'&&active)void refresh(active.paymentIntentId)},[active?.paymentIntentId,auth]);
 async function hold(){
  if(lock.current||!selected||(!attempt&&!quote))return;setError('');if(!attempt&&(!guest.trim()||guest.length>120)){setError('Enter a guest name up to 120 characters.');return}
  lock.current=true;setBusy(true);const a=attempt??{key:requestKey(),sourceId:event.id,classId:classId!,quantity:qty!,expectedAmountMinor:quote!.amountMinor,guestName:guest.trim(),...(promo?{promoCode:promo}:{})};
  try{persist(a);const result=await platform<Hold>('customer/paid-holds',{kind:'ticket',sourceId:a.sourceId,quantity:a.quantity,requestKey:a.key,expectedAmountMinor:a.expectedAmountMinor,guestName:a.guestName,...(a.classId==='legacy'?{}:{ticketClassId:a.classId}),...(a.promoCode?{promoCode:a.promoCode}:{})});
   if(result.kind!=='ticket'||result.catalogueId!==a.sourceId||result.quantity!==a.quantity||result.amountMinor!==a.expectedAmountMinor||!result.paymentIntentId||(a.classId==='legacy'?!!result.ticketClassId:result.ticketClassId!==a.classId))throw Error('Hold response unavailable. Refresh or retry the same hold.');
   persist({...a,hold:result});await refresh(result.paymentIntentId);
  }catch(error){setError(error instanceof Error?error.message:'Could not confirm hold. Retry the same request.');if(error instanceof PlatformError&&[400,403,404,409].includes(error.status)){/* An explicit API denial can still be ambiguous on a retry; preserve until user confirms restart. */}}
  finally{lock.current=false;setBusy(false)}
 }
 async function pay(){if(lock.current||!active||!attempt||payment?.status!=='pending'||Date.parse(active.expiresAt)<=Date.now())return;lock.current=true;setBusy(true);setError('');try{
  const result=await platform<Schema<'M5CheckoutResponse'>>('customer/payments/'+active.paymentIntentId+'/checkout',{});if(result.paymentIntentId!==active.paymentIntentId||result.mode!=='simulated'||result.status!=='succeeded')throw Error('Payment was not confirmed. Refresh its status.');
 }catch(e){setError(e instanceof Error?e.message:'Payment unavailable.')}finally{await refresh(active.paymentIntentId);lock.current=false;setBusy(false)}}
 function next(){if(payment?.status!=='succeeded'||!active)return;setFinished(v=>[...new Set([...v,active.paymentIntentId])]);persist(null);setPayment(undefined);setPromo('');setPromoInput('');setQuoteResult(undefined);if(!resumed)setIndex(i=>i+1)}
 if(auth==='checking'||!loaded)return <main className="ticket-shell" data-theme={theme}><p role="status">Checking account…</p></main>;
 if(auth==='signedout')return <main className="ticket-shell" data-theme={theme}><TicketAuth onDone={checkAuth} onBack={onBack}/></main>;
 if(auth==='wrong')return <main className="ticket-shell" data-theme={theme}><section className="ticket-panel"><h1>Customer account required</h1><p role="alert">{error||'Sign in with your customer account.'}</p><button className="ticket-primary" onClick={async()=>{await fetch('/api/auth/sign-out',{method:'POST',headers:{'content-type':'application/json','x-faji-auth-audience':'customer'},body:'{}'});setAuth('signedout')}}>Sign out</button><button className="ticket-text" onClick={onBack}>Back</button></section></main>;
 return <main className="ticket-shell" data-theme={theme}><section className="ticket-panel"><button className="ticket-text" onClick={onBack}>← Back to event</button><h1>{complete?'Your ticket purchases':'Get tickets'}</h1><h2>{event.name}</h2>
 {selection.length>1&&!complete&&<p>Each ticket category is paid separately. {index+1} of {selection.length} categories.</p>}
 {resumed&&<p>Finish or check your previous ticket purchase before starting a new one.</p>}
 {finished.length>0&&<ul className="ticket-receipt-links">{finished.map(id=><li key={id}><a href={'/receipts/'+id}>View payment receipt</a></li>)}</ul>}
 {complete?<a className="ticket-primary" href="/my-tickets">My tickets</a>:selected?<>
 <div className="ticket-summary"><strong>{category}</strong><span>{qty} {qty===1?'ticket':'tickets'}</span></div>
 {!attempt&&<div className="ticket-fields"><label>Guest name<input value={guest} onChange={e=>setGuest(e.target.value)} required maxLength={120} autoComplete="name"/></label><label>Promo code (optional)<span className="ticket-inline"><input value={promoInput} maxLength={32} onChange={e=>setPromoInput(e.target.value)} autoComplete="off"/><button className="ticket-secondary" onClick={()=>{const code=parsePromo(promoInput);if(!code){setError('Enter a valid promo code.');return;}setPromo(code);setRevision(v=>v+1)}}>Apply</button>{promo&&<button className="ticket-text" onClick={()=>{setPromo('');setPromoInput('')}}>Remove</button>}</span></label></div>}
 {(quote||attempt)&&<dl className="ticket-totals">{quote&&<><div><dt>Subtotal</dt><dd>{money(quote.subtotalMinor)}</dd></div>{Number(quote.discountMinor)>0&&<div><dt>Discount</dt><dd>−{money(quote.discountMinor)}</dd></div>}</>}<div><dt>Total</dt><dd>{money(attempt?.expectedAmountMinor??quote!.amountMinor)}</dd></div></dl>}
 {active&&<p>Hold expires {new Date(active.expiresAt).toLocaleString('en-NG',{timeZone:'Africa/Lagos'})}</p>}
 {payment?.status==='succeeded'?<><p role="status">Payment confirmed. Your receipt and ticket are saved to your account.</p><a href={'/receipts/'+active!.paymentIntentId}>View payment receipt</a><a href="/my-tickets">View your tickets and QR codes</a><button className="ticket-primary" onClick={next}>{resumed?'Continue with new selection':index+1<selection.length?'Next category':'Finish'}</button></>:active?<><p role="status">Payment status: {payment?.status??'checking'}</p><button className="ticket-primary" onClick={()=>void pay()} disabled={busy||payment?.status!=='pending'||Date.parse(active.expiresAt)<=Date.now()}>{busy?'Please wait…':'Pay '+money(attempt!.expectedAmountMinor)}</button><button className="ticket-secondary" disabled={busy} onClick={()=>void refresh(active.paymentIntentId)}>Refresh payment status</button>{payment&&(['failed','cancelled'].includes(payment.status)||payment.status==='pending'&&Date.parse(active.expiresAt)<=Date.now())&&<button className="ticket-text" onClick={()=>{persist(null);setPayment(undefined);setRevision(v=>v+1)}}>Start a new hold</button>}</>:<><button className="ticket-primary" disabled={busy||!attempt&&!quote} onClick={()=>void hold()}>{busy?'Please wait…':attempt?'Retry the same hold':quote?'Hold tickets':'Checking ticket price…'}</button>{!attempt&&!quote&&<button className="ticket-secondary" onClick={()=>setRevision(v=>v+1)}>Refresh ticket price</button>}</>}
 <p className="ticket-muted">Simulated payments only. No real charge.</p>
 </>:<p>No tickets selected.</p>}
 {error&&<p role="alert" className="ticket-error">{error}</p>}
 </section></main>
}
