'use client';
import {useEffect,useRef,useState} from 'react';
import {platform,money,PlatformError} from '@faji/web-ui/client';
import type {Schema} from '@faji/web-ui/types';
import {QRCodeSVG} from 'qrcode.react';
import {TicketAuth} from './TicketAuth';
export function TicketReceipt({id}:{id:string}){
 const qr=useRef<SVGSVGElement>(null);const [downloadError,setDownloadError]=useState(''),[downloading,setDownloading]=useState(false);
 const [receipt,setData]=useState<Schema<'WebReceipt'>>(),[error,setError]=useState(''),[signedOut,setSignedOut]=useState(false),[rev,setRev]=useState(0),[origin,setOrigin]=useState('');
 const data=receipt?.id===id?receipt:undefined;
 useEffect(()=>{setOrigin(window.location.origin);setData(undefined);setSignedOut(false);setError('');setDownloadError('');let live=true;void platform<{data:Schema<'WebReceipt'>}>('customer/payments/'+id+'/receipt').then(result=>{if(result.data?.id!==id)throw Error('Receipt unavailable.');if(live){setData(result.data);setSignedOut(false)}}).catch(e=>{if(live){setData(undefined);setError(e instanceof Error?e.message:'Receipt unavailable.');setSignedOut(e instanceof PlatformError&&e.status===401)}});return ()=>{live=false}},[id,rev]);
 async function download(){if(!data||!qr.current||downloading)return;setDownloading(true);setDownloadError('');try{const {downloadReceiptPdf}=await import('../lib/receiptPdf');await downloadReceiptPdf(data,qr.current)}catch{setDownloadError('Could not download the receipt. Please try again.')}finally{setDownloading(false)}}

 if(signedOut)return <main className="ticket-shell"><TicketAuth onDone={()=>setRev(n=>n+1)}/></main>;
 return <main className="ticket-shell"><section className="ticket-panel"><h1>Payment receipt</h1>{data?<><h2>{money(data.amount_minor,data.currency)}</h2><p>{data.payment_mode==='simulated'||data.payment_mode==='test'?'Simulated payment · No real charge':'Verified payment'}</p><dl className="ticket-totals"><div><dt>Confirmed</dt><dd>{new Date(data.verified_at).toLocaleString('en-NG',{timeZone:'Africa/Lagos'})}</dd></div>{data.ticketClassName&&<div><dt>Ticket category</dt><dd>{data.ticketClassName}</dd></div>}{data.promoCode&&<div><dt>Promo code</dt><dd>{data.promoCode}</dd></div>}<div><dt>Reference</dt><dd>{data.id}</dd></div></dl>{origin&&<figure><QRCodeSVG ref={qr} title="Scan to open payment receipt" value={origin+'/receipts/'+id} size={160} marginSize={4}/><figcaption>Scan to open your receipt. Sign in with your purchasing account.</figcaption></figure>}<button className="ticket-primary" disabled={!origin||downloading} onClick={()=>void download()}>{downloading?'Preparing receipt…':'Download receipt (PDF)'}</button>{downloadError&&<p role="alert">{downloadError}</p>}<a href="/my-tickets">View tickets</a></>:error?<p role="alert">{error}</p>:<p role="status">Loading receipt…</p>}</section></main>
}
