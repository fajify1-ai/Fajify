'use client';
import {useEffect,useState,useRef} from 'react';
import {platform,PlatformError} from '@faji/web-ui/client';
import {QRCodeSVG} from 'qrcode.react';
import type {Ticket} from '../lib/data';
import {TicketAuth} from './TicketAuth';
export function TicketHistory(){
 const [items,setItems]=useState<Ticket[]>([]),[offset,setOffset]=useState<number|null>(0),[busy,setBusy]=useState(true),[error,setError]=useState(''),[signedOut,setSignedOut]=useState(false),[rev,setRev]=useState(0);
 const generation=useRef(0);
 async function load(start:number){
  const request=++generation.current;setBusy(true);setError('');if(start===0){setItems([]);setOffset(0);}
  try{const p=await platform<{items:Ticket[],nextOffset:number|null}>('customer/tickets?limit=20&offset='+start);if(request!==generation.current)return;setSignedOut(false);setItems(v=>start?[...v,...p.items.filter(i=>!v.some(j=>j.id===i.id))]:p.items);setOffset(p.nextOffset)}
  catch(e){if(request!==generation.current)return;const denied=e instanceof PlatformError&&(e.status===401||e.status===403);if(denied){setItems([]);setOffset(null);}setSignedOut(e instanceof PlatformError&&e.status===401);setError(e instanceof Error?e.message:'Tickets unavailable.')}
  finally{if(request===generation.current)setBusy(false)}
 }
 useEffect(()=>{void load(0);return()=>{generation.current++}},[rev]);
 return <main className="ticket-shell">{signedOut?<TicketAuth onDone={()=>setRev(v=>v+1)}/>:<section className="ticket-panel"><a href="/">Fajify Tickets</a><h1>My tickets</h1>{busy&&!items.length?<p role="status">Loading your tickets…</p>:!items.length&&!error?<p>No tickets yet.</p>:items.map(i=><article key={i.id} className="ticket-issued"><h2>{i.ticketClassName??'Event ticket'}</h2><p>{new Date(i.startsAt).toLocaleString('en-NG',{timeZone:'Africa/Lagos'})}</p><strong>{i.status}</strong>{i.status==='issued'&&i.qrToken&&<figure><QRCodeSVG value={i.qrToken} size={192} marginSize={4} bgColor="#fff" fgColor="#111" title="Ticket admission code"/><figcaption>Show this code at the event entrance.</figcaption></figure>}<small>Ticket reference: {i.id}</small></article>)}{error&&<p role="alert">{error}</p>}{offset!==null&&<button className="ticket-secondary" disabled={busy} onClick={()=>void load(offset)}>Load more</button>}</section>}</main>
}
