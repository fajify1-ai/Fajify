'use client';
import {useEffect,useState,useRef} from 'react';
import {platform,money,PlatformError,requestKey} from '@faji/web-ui/client';
import type {Schema} from '@faji/web-ui/types';
import type {TicketStoreEvent} from '@faji/web-ui/ticket-storefront';
import {validQuote,parsePromo,type TicketQuote,type Hold,validMinor} from '../lib/data';
import {TicketAuth} from './TicketAuth';
import {uuidPattern} from '../lib/paths';
import {definitiveHoldDenial,validPaymentStatus,terminalHold,holdExpired} from '../lib/checkoutSafety';

interface Selection{classId:string;name:string;quantity:number}
interface Attempt{key:string;sourceId:string;classId:string;quantity:number;expectedAmountMinor:string;guestName:string;promoCode?:string;hold?:Hold}
const keyFor=(event:string,subject:string)=>'faji:ticket:checkout:'+encodeURIComponent(subject)+':'+event;
type PreviousPayment={id:string;amountMinor:string;requestKey:string};
function readPrevious(event:string,subject:string):PreviousPayment[]{
 const raw=sessionStorage.getItem(keyFor(event,subject)+':previous');if(!raw)return [];
 const data=JSON.parse(raw) as unknown;if(!Array.isArray(data)||data.some(p=>!p||typeof p.id!=='string'||!uuidPattern.test(p.id)||!validMinor(p.amountMinor)||typeof p.requestKey!=='string'))throw Error('Saved payment history is unavailable.');
 return data as PreviousPayment[];
}
function PreviousPaymentCheck({previous}:{previous:PreviousPayment}){
 const [status,setStatus]=useState<Schema<'PaymentStatusResponse'>['status']>(),[error,setError]=useState(''),[busy,setBusy]=useState(false);const lock=useRef(false);
 async function check(){if(lock.current)return;lock.current=true;setBusy(true);setError('');try{const value=await platform<Schema<'PaymentStatusResponse'>>('customer/payments/'+previous.id);if(!validPaymentStatus(value,previous.id,previous.amountMinor))throw Error('Payment status unavailable.');setStatus(value.status)}catch(e){setStatus(undefined);setError(e instanceof Error?e.message:'Payment status unavailable.')}finally{setBusy(false);lock.current=false}}
 return <li><span>Previous expired hold</span>{status&&<p role="status">Payment status: {status}</p>}{status==='succeeded'&&<a href={'/receipts/'+previous.id}>View previous payment receipt</a>}<button type="button" className="ticket-text" disabled={busy} onClick={()=>void check()}>{busy?'Checking…':'Check previous payment'}</button>{error&&<p role="alert">{error}</p>}</li>
}
function matchesHold(value:Hold|undefined,a:Attempt):value is Hold{
 return !!value&&value.kind==='ticket'&&value.catalogueId===a.sourceId&&value.quantity===a.quantity&&value.amountMinor===a.expectedAmountMinor&&(!value.currency||value.currency==='NGN')&&typeof value.id==='string'&&uuidPattern.test(value.id)&&typeof value.paymentIntentId==='string'&&uuidPattern.test(value.paymentIntentId)&&Number.isFinite(Date.parse(value.expiresAt))&&['held','confirmed','expired','cancelled','late'].includes(value.status)&&(a.classId==='legacy'?!value.ticketClassId:value.ticketClassId===a.classId)&&(!a.hold||value.id===a.hold.id&&value.paymentIntentId===a.hold.paymentIntentId);
}
function readAttempt(event:string,subject:string):Attempt|null{
 try{const raw=sessionStorage.getItem(keyFor(event,subject));if(!raw)return null;const a=JSON.parse(raw) as Attempt;if(a.sourceId!==event||typeof a.key!=='string'||typeof a.classId!=='string'||!Number.isInteger(a.quantity)||a.quantity<=0||a.quantity>50||!validMinor(a.expectedAmountMinor)||typeof a.guestName!=='string')return null;return a.hold&&!matchesHold(a.hold,a)?{...a,hold:undefined}:a}catch{return null}
}
function writeAttempt(event:string,subject:string,a:Attempt|null){if(a)sessionStorage.setItem(keyFor(event,subject),JSON.stringify(a));else sessionStorage.removeItem(keyFor(event,subject));}
export function TicketCheckout({event,quantities,theme,onBack}:{event:TicketStoreEvent;quantities:Record<string,number>;theme:'dark'|'light';onBack:()=>void}){
 const [selection]=useState<Selection[]>(()=>event.classes.filter(c=>(quantities[c.id]??0)>0).map(c=>({classId:c.id,name:c.name,quantity:quantities[c.id]})));
 const [index,setIndex]=useState(0),[attempt,setAttempt]=useState<Attempt|null>(null),[paymentResult,setPayment]=useState<Schema<'PaymentStatusResponse'>>(),[finished,setFinished]=useState<string[]>([]);
 const [subject,setSubject]=useState('');const [auth,setAuth]=useState<'checking'|'signedout'|'ready'|'wrong'>('checking'),[guest,setGuest]=useState(''),[promo,setPromo]=useState(''),[promoInput,setPromoInput]=useState(''),[quoteResult,setQuoteResult]=useState<{key:string,quote:TicketQuote}>(),[error,setError]=useState(''),[busy,setBusy]=useState(false),[revision,setRevision]=useState(0),[loaded,setLoaded]=useState(false);
 const [denied,setDenied]=useState(false),[terminalId,setTerminalId]=useState(''),[previous,setPrevious]=useState<PreviousPayment[]>([]),[now,setNow]=useState(Date.now);
 const lock=useRef(false),authRead=useRef(0),paymentRead=useRef(0),current=selection[index],active=attempt?.hold;
 const payment=active&&attempt&&validPaymentStatus(paymentResult,active.paymentIntentId,attempt.expectedAmountMinor)?paymentResult:undefined;
 const expired=!!active&&holdExpired(active.expiresAt,now);
 const mayRestart=!!active&&!!payment&&payment.status!=='succeeded'&&(payment.status==='failed'||payment.status==='cancelled'||terminalId===active.id&&terminalHold(active.status));
 const resumed=attempt&&(!current||attempt.classId!==current.classId||attempt.quantity!==current.quantity);
 const classId=attempt?.classId??current?.classId,qty=attempt?.quantity??current?.quantity,category=event.classes.find(c=>c.id===classId)?.name??current?.name??'Ticket category';
 const qkey=current?JSON.stringify([current.classId,current.quantity,promo,revision]):'';const quote=quoteResult?.key===qkey?quoteResult.quote:undefined;
 const selected=!!classId&&!!qty,complete=index>=selection.length&&!attempt;
 function persist(a:Attempt|null){if(!subject)throw Error('Sign in to continue.');writeAttempt(event.id,subject,a);if(a?.hold?.paymentIntentId!==active?.paymentIntentId){paymentRead.current++;setPayment(undefined)}setAttempt(a);}
 function checkAuth(){
  const generation=++authRead.current;paymentRead.current++;setAuth('checking');setSubject('');setAttempt(null);setPayment(undefined);setGuest('');setFinished([]);setPrevious([]);setDenied(false);setTerminalId('');setQuoteResult(undefined);setError('');
  void platform<{accountType?:string;subject?:string}>('auth/me').then(async identity=>{
   if(generation!==authRead.current)return;if(identity.accountType!=='customer'||typeof identity.subject!=='string'||!identity.subject){setAuth('wrong');return}
   setSubject(identity.subject);setAttempt(readAttempt(event.id,identity.subject));try{setPrevious(readPrevious(event.id,identity.subject))}catch{setError('Saved payment history is unavailable.')}setAuth('ready');
   const profile=await platform<Schema<'ProfileView'>>('customer/profile').catch(()=>null);if(generation===authRead.current&&profile?.displayName)setGuest(g=>g||profile.displayName)
  }).catch(error=>{if(generation!==authRead.current)return;setAuth(error instanceof PlatformError&&error.status===401?'signedout':'wrong');setError(error instanceof Error?error.message:'Sign in to continue.')});
 }
 useEffect(()=>{setLoaded(true);checkAuth();return()=>{authRead.current++;paymentRead.current++}},[event.id]);
 useEffect(()=>{if(!active)return;const tick=()=>setNow(Date.now());tick();const timer=window.setInterval(tick,1000);return()=>window.clearInterval(timer)},[active?.expiresAt]);
 useEffect(()=>{if(auth!=='ready'||!loaded||!current||attempt)return;let live=true;setQuoteResult(undefined);setError('');void platform<unknown>('customer/paid-holds/ticket-quote',{sourceId:event.id,quantity:current.quantity,...(current.classId==='legacy'?{}:{ticketClassId:current.classId}),...(promo?{promoCode:promo}:{})}).then(q=>{if(!validQuote(q))throw Error('Ticket price unavailable.');if(live)setQuoteResult({key:qkey,quote:q})}).catch(e=>{if(live)setError(e instanceof Error?e.message:'Ticket price unavailable.')});return ()=>{live=false}},[auth,loaded,event.id,current,attempt,promo,revision,qkey]);
 async function refresh(id:string,amount:string){
  const generation=++paymentRead.current;
  try{const response=await platform<Schema<'PaymentStatusResponse'>>('customer/payments/'+id);
   if(!validPaymentStatus(response,id,amount))throw Error('Payment status unavailable.');if(generation!==paymentRead.current)return null;
   setPayment(response);return response;
  }catch(error){if(generation===paymentRead.current){setPayment(undefined);setError(error instanceof Error?error.message:'Payment status unavailable.')}return null}
 }
 useEffect(()=>{if(auth==='ready'&&active&&attempt)void refresh(active.paymentIntentId,attempt.expectedAmountMinor);return()=>{paymentRead.current++}},[active?.paymentIntentId,auth,subject]);
 async function hold(){
  if(lock.current||!selected||(!attempt&&!quote))return;setError('');setDenied(false);if(!attempt&&(!guest.trim()||guest.length>120)){setError('Enter a guest name up to 120 characters.');return}
  lock.current=true;setBusy(true);const a=attempt??{key:requestKey(),sourceId:event.id,classId:classId!,quantity:qty!,expectedAmountMinor:quote!.amountMinor,guestName:guest.trim(),...(promo?{promoCode:promo}:{})};
  try{persist(a);const result=await platform<Hold>('customer/paid-holds',{kind:'ticket',sourceId:a.sourceId,quantity:a.quantity,requestKey:a.key,expectedAmountMinor:a.expectedAmountMinor,guestName:a.guestName,...(a.classId==='legacy'?{}:{ticketClassId:a.classId}),...(a.promoCode?{promoCode:a.promoCode}:{})});
   if(!matchesHold(result,a))throw Error('Hold response unavailable. Refresh or retry the same hold.');
   persist({...a,hold:result});setTerminalId(terminalHold(result.status)?result.id:'');if(a.hold)await refresh(result.paymentIntentId,a.expectedAmountMinor);
  }catch(error){setError(error instanceof Error?error.message:'Could not confirm hold. Retry the same request.');if(!a.hold&&error instanceof PlatformError&&definitiveHoldDenial(error.status,error.message))setDenied(true);}
  finally{lock.current=false;setBusy(false)}
 }
 async function pay(){if(lock.current||!active||!attempt||payment?.status!=='pending')return;if(active.status!=='held'||holdExpired(active.expiresAt,Date.now())){setNow(Date.now());setError('This hold is no longer payable. Check its current status.');return}lock.current=true;paymentRead.current++;setBusy(true);setError('');try{
  const result=await platform<Schema<'M5CheckoutResponse'>>('customer/payments/'+active.paymentIntentId+'/checkout',{});if(result.paymentIntentId!==active.paymentIntentId||result.mode!=='simulated'||result.status!=='succeeded')throw Error('Payment was not confirmed. Refresh its status.');
 }catch(e){setError(e instanceof Error?e.message:'Payment unavailable.')}finally{await refresh(active.paymentIntentId,attempt.expectedAmountMinor);lock.current=false;setBusy(false)}}
 function next(){if(payment?.status!=='succeeded'||!active)return;try{persist(null);setFinished(v=>[...new Set([...v,active.paymentIntentId])]);setPromo('');setPromoInput('');setQuoteResult(undefined);if(!resumed)setIndex(i=>i+1)}catch(e){setError(e instanceof Error?e.message:'Unable to continue. Your receipt is still saved.')}}
 function restart(){
  if(lock.current||!attempt||(!active&&!denied)||(active&&!mayRestart))return;
  try{
   if(active&&payment?.status==='pending'){
    const prior=readPrevious(event.id,subject);
    const history=prior.some(p=>p.id===active.paymentIntentId)?prior:[...prior,{id:active.paymentIntentId,amountMinor:attempt.expectedAmountMinor,requestKey:attempt.key}];
    sessionStorage.setItem(keyFor(event.id,subject)+':previous',JSON.stringify(history));setPrevious(history);
   }
   persist(null);setDenied(false);setTerminalId('');setQuoteResult(undefined);setError('');setRevision(v=>v+1)
  }catch(e){setError(e instanceof Error?e.message:'Unable to restart. Your previous hold is preserved.')}
 }
 if(auth==='checking'||!loaded)return <main className="ticket-shell" data-theme={theme}><p role="status">Checking account…</p></main>;
 if(auth==='signedout')return <main className="ticket-shell" data-theme={theme}><TicketAuth onDone={checkAuth} onBack={onBack}/></main>;
 if(auth==='wrong')return <main className="ticket-shell" data-theme={theme}><section className="ticket-panel"><h1>Customer account required</h1><p role="alert">{error||'Sign in with your customer account.'}</p><button className="ticket-primary" onClick={async()=>{await fetch('/api/auth/sign-out',{method:'POST',headers:{'content-type':'application/json','x-faji-auth-audience':'customer'},body:'{}'});setAuth('signedout')}}>Sign out</button><button className="ticket-text" onClick={onBack}>Back</button></section></main>;
 return <main className="ticket-shell" data-theme={theme}><section className="ticket-panel"><button className="ticket-text" onClick={onBack}>← Back to event</button><h1>{complete?'Your ticket purchases':'Get tickets'}</h1><h2>{event.name}</h2>
 {selection.length>1&&!complete&&<p>Each ticket category is paid separately. {index+1} of {selection.length} categories.</p>}
 {resumed&&<p>Finish or check your previous ticket purchase before starting a new one.</p>}
 {finished.length>0&&<ul className="ticket-receipt-links">{finished.map(id=><li key={id}><a href={'/receipts/'+id}>View payment receipt</a></li>)}</ul>}
 {previous.length>0&&<ul className="ticket-receipt-links">{previous.map(p=><PreviousPaymentCheck key={subject+':'+p.id} previous={p}/>)}</ul>}
 {complete?<a className="ticket-primary" href="/my-tickets">My tickets</a>:selected?<>
 <div className="ticket-summary"><strong>{category}</strong><span>{qty} {qty===1?'ticket':'tickets'}</span></div>
 {!attempt&&<div className="ticket-fields"><label>Guest name<input value={guest} onChange={e=>setGuest(e.target.value)} required maxLength={120} autoComplete="name"/></label><label>Promo code (optional)<span className="ticket-inline"><input value={promoInput} maxLength={32} onChange={e=>setPromoInput(e.target.value)} autoComplete="off"/><button className="ticket-secondary" onClick={()=>{const code=parsePromo(promoInput);if(!code){setError('Enter a valid promo code.');return;}setPromo(code);setRevision(v=>v+1)}}>Apply</button>{promo&&<button className="ticket-text" onClick={()=>{setPromo('');setPromoInput('')}}>Remove</button>}</span></label></div>}
 {(quote||attempt)&&<dl className="ticket-totals">{quote&&<><div><dt>Subtotal</dt><dd>{money(quote.subtotalMinor)}</dd></div>{Number(quote.discountMinor)>0&&<div><dt>Discount</dt><dd>−{money(quote.discountMinor)}</dd></div>}</>}<div><dt>Total</dt><dd>{money(attempt?.expectedAmountMinor??quote!.amountMinor)}</dd></div></dl>}
 {active&&<p>Hold expires {new Date(active.expiresAt).toLocaleString('en-NG',{timeZone:'Africa/Lagos'})}</p>}
 {payment?.status==='succeeded'?<><p role="status">Payment confirmed. Your receipt is saved to your account. View your tickets for admission details.</p><a href={'/receipts/'+active!.paymentIntentId}>View payment receipt</a><a href="/my-tickets">View your tickets and QR codes</a><button className="ticket-primary" onClick={next}>{resumed?'Continue with new selection':index+1<selection.length?'Next category':'Finish'}</button></>:active?<><p role="status">Payment status: {payment?.status??'checking'}</p><button className="ticket-primary" onClick={()=>void pay()} disabled={busy||payment?.status!=='pending'||active.status!=='held'||expired}>{busy?'Please wait…':'Pay '+money(attempt!.expectedAmountMinor)}</button><button className="ticket-secondary" disabled={busy} onClick={()=>void refresh(active.paymentIntentId,attempt!.expectedAmountMinor)}>Refresh payment status</button>{(expired||terminalHold(active.status))&&<><p role="status">This hold is no longer payable.</p><button className="ticket-secondary" disabled={busy} onClick={()=>void hold()}>Check expired hold</button></>}{mayRestart&&<button className="ticket-text" disabled={busy} onClick={restart}>Start a new hold</button>}</>:<><button className="ticket-primary" disabled={busy||!attempt&&!quote} onClick={()=>void hold()}>{busy?'Please wait…':attempt?'Retry the same hold':quote?'Hold tickets':'Checking ticket price…'}</button>{denied&&attempt&&<button className="ticket-secondary" disabled={busy} onClick={restart}>Refresh price and try again</button>}{!attempt&&!quote&&<button className="ticket-secondary" onClick={()=>setRevision(v=>v+1)}>Refresh ticket price</button>}</>}
 <p className="ticket-muted">Simulated payments only. No real charge.</p>
 </>:<p>No tickets selected.</p>}
 {error&&<p role="alert" className="ticket-error">{error}</p>}
 </section></main>
}
