'use client';
import {useCallback,useRef,useState} from 'react';
import {platform,PlatformError} from '@faji/web-ui/client';
import {Camera} from './PickupVerifier';
import {admissionPayload} from './eventScannerScope';
import {useBusinessLanguage} from './businessLanguage';

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const prefix='fajify:reservation:';
type Entry={id:string;status:'checked_in'|'redeemed'};
export default function GuestScanner({branch,close,onSuccess,initialId,eventId}:{branch:string;close:()=>void;onSuccess:()=>void;initialId?:string;eventId?:string}){
 const {tr}=useBusinessLanguage();
 const [camera,setCamera]=useState(true),[value,setValue]=useState(initialId&&uuid.test(initialId)?initialId:''),[token,setToken]=useState('');
 const [busy,setBusy]=useState(false),lock=useRef(false);
 const [error,setError]=useState(''),[recent,setRecent]=useState<Entry[]>([]);
 const scan=useCallback((raw:string)=>{
  setCamera(false);
  const code=raw.trim(),id=code.startsWith(prefix)?code.slice(prefix.length):code.split('.')[0];
  const signed=uuid.test(id)&&/^[a-f\d-]{36}\.[a-f\d]{48}\.[\w-]{1,80}\.[a-f\d]{64}$/.test(code);
  if(!uuid.test(id)||(!signed&&code!==prefix+id)){
   setError('This QR code is not a Fajify guest ticket. Scan again or enter the ticket ID.');
   return;
  }
  setToken(signed?code:'');setValue(id);setError('');
 },[]);
 async function submit(){
  if(lock.current)return;
  const id=value.trim().toLowerCase();
  if(!uuid.test(id)){setError('Enter the full ticket ID shown below the guest’s QR code.');return}
  lock.current=true;setBusy(true);setCamera(false);setError('');
  try{
   const entry=await platform<Entry>(branch+'/tickets/'+(token?'redemption':'check-in'),admissionPayload(id,token,eventId));
   if(entry.id!==id||(eventId?entry.status!=='redeemed':!['checked_in','redeemed'].includes(entry.status)))throw Error();
   setRecent(rows=>[entry,...rows].slice(0,5));onSuccess();
  }catch(e){
   const status=e instanceof PlatformError?e.status:0;
   setError(status===404?(eventId?'No matching ticket for this event.':'No matching ticket at this branch.'):status===409?'Already used, cancelled or outside the admission window.':status===403?(eventId?'You do not have active door access for this event.':'You do not have access to this branch.'):status===401?'Invalid ticket or expired session. Check the ticket and your sign-in.':'Could not confirm entry. Check the guest record before retrying.');
  }finally{setToken('');setValue('');setBusy(false);lock.current=false}
 }
 return <section className="guest-scanner">
  <div className="scan-toolbar"><strong>{tr("QR scanner")}</strong><button type="button" aria-label={tr("Close scanner")} disabled={busy} onClick={close}>×</button></div>
  <p>{tr(eventId?"Only tickets for this event can be redeemed here.":"Reservation check-in opens 30 minutes before the visit and closes when the slot ends.")}</p>
  {camera&&<div className="scan-window"><Camera label={tr("Scan guest ticket")} result={scan}/></div>}
  <p>{tr(camera?'Centre the guest’s QR code in the frame.':'Check the ticket ID before admitting the guest.')}</p>
  <button className="camera-switch" disabled={busy} onClick={()=>{setError('');setValue('');setToken('');setCamera(!camera)}}>{tr(camera?'Stop camera':'Scan another QR code')}</button>
  <form onSubmit={e=>{e.preventDefault();void submit()}}>
   <label>{tr("Ticket ID")}<input required autoComplete="off" spellCheck={false} disabled={busy} placeholder={tr("Enter or paste ticket ID")} value={value} onFocus={()=>setCamera(false)} onChange={e=>{setValue(e.target.value);setToken('');setError('')}}/></label>
   <button className="branch-primary" disabled={!value.trim()||busy}>{tr(busy?'Verifying…':'Verify and check in')}</button>
  </form>
  {error&&<p role="alert">{tr(error)}</p>}
  {!!recent.length&&<div className="guest-history"><h2>{tr("Recent check-ins")}</h2>{recent.map(row=><div className="v2-verified-ticket" key={row.id} role="status"><span aria-hidden="true">✓</span><div><strong>{tr(row.status==='redeemed'?'Ticket redeemed':'Guest checked in')}</strong><small>{row.id.slice(-8)}</small></div></div>)}</div>}
 </section>
}
