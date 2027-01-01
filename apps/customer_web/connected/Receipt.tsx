'use client';

import {useEffect, useState} from 'react';
import {QRCodeSVG} from 'qrcode.react';
import {PlatformError, money, platform} from '@faji/web-ui/client';
import type {Schema} from '@faji/web-ui/types';
import {useCustomerLanguage} from '../webapp/store/customerLanguage';
import FajifyLogo from '../webapp/components/FajifyLogo';
import {customerReceiptLoginPath, customerReceiptPath} from '../unified/return-to';
import {CustomerAction as Action} from './CustomerUI';
import {CustomerState as State} from './LoadingFallback';

import {metadataAmounts,type TicketMetadata} from './ticketCheckout';
type Receipt = Schema<'WebReceipt'> & TicketMetadata & {payment_mode?: 'simulated' | 'test' | 'live'};
type ReceiptState = {kind: 'loading' | 'signed-out' | 'unavailable' | 'error'} | {kind: 'ready'; receipt: Receipt};

function ReceiptDownload({receipt, qr}: {receipt: Receipt; qr: SVGSVGElement}) {
 return <Action label="Download payment receipt" run={async () => {
  try {
   const {downloadReceiptPdf} = await import('./receiptPdf');
   await downloadReceiptPdf(receipt, qr);
  } catch {
   throw new Error('Could not download the receipt. Please try again.');
  }
 }}/>;
}

function receiptMode(receipt: Receipt) {
 if (receipt.payment_mode === 'simulated' || receipt.payment_mode === 'test' || receipt.payment_mode === 'live') return receipt.payment_mode;
 // Older responses have no structured mode; only recognize explicit simulation/test markers.
 if (/^Simulated at:/m.test(receipt.content)) return 'simulated';
 if (/^Test(?:ed)? at:/m.test(receipt.content)) return 'test';
 return 'verified';
}

export function ReceiptDetails({receipt}: {receipt: Receipt}) {
 const {locale, tr} = useCustomerLanguage();
 const mode = receiptMode(receipt);
 const pricing=metadataAmounts(receipt,receipt.amount_minor);
 const instant = new Date(receipt.verified_at);
 const readableTime = !Number.isNaN(instant.getTime());
 const time = readableTime ? instant.toLocaleString(locale, {dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos'}) + ' (Lagos)' : tr('Time unavailable');
 const status = mode === 'simulated' ? 'Simulated payment · No real charge' : mode === 'test' ? 'Test payment · No real charge' : 'Verified payment';
 const dateLabel = mode === 'simulated' ? 'Simulated on' : mode === 'test' ? 'Tested on' : 'Verified on';
 return <div className="customer-receipt-details">
  <div className="customer-receipt-summary">
   <p className="customer-receipt-total">{money(receipt.amount_minor, receipt.currency)}</p>
   <p className="customer-receipt-badge" data-no-charge={mode === 'simulated' || mode === 'test'}>{tr(status)}</p>
  </div>
  <dl>
   <div><dt>{tr(dateLabel)}</dt><dd>{readableTime ? <time dateTime={instant.toISOString()}>{time}</time> : time}</dd></div>
   <div><dt>{tr('Payment reference')}</dt><dd className="customer-receipt-reference">{receipt.id}</dd></div>
   {receipt.ticketClassName&&<div><dt>{tr('Ticket class')}</dt><dd>{receipt.ticketClassName}</dd></div>}
   {receipt.promoCode&&<div><dt>{tr('Promo code')}</dt><dd>{receipt.promoCode}</dd></div>}
   {pricing&&BigInt(pricing.discount)>BigInt(0)&&<><div><dt>{tr('Subtotal')}</dt><dd>{money(pricing.subtotal,receipt.currency)}</dd></div><div><dt>{tr('Discount')}</dt><dd>−{money(pricing.discount,receipt.currency)}</dd></div></>}
  </dl>
 </div>;
}

export function ReceiptPage({payment}: {payment: string}) {
 const {tr} = useCustomerLanguage();
 const [state, setState] = useState<ReceiptState>({kind: 'loading'});
 const [revision, setRevision] = useState(0);
 const [origin, setOrigin] = useState('');
 const [qr, setQr] = useState<SVGSVGElement | null>(null);
 const path = customerReceiptPath(payment);

 useEffect(() => {setOrigin(window.location.origin);}, []);
 useEffect(() => {
  let active = true;
  if (!path) return;
  void platform<{data: Receipt}>(`customer/payments/${payment}/receipt`).then(({data}) => {
   if (!active) return;
   if (typeof data?.id !== 'string' || data.id.toLowerCase() !== payment.toLowerCase()) {
    setState({kind: 'unavailable'});
    return;
   }
   setState({kind: 'ready', receipt: data});
  }).catch((error: unknown) => {
   if (!active) return;
   setState({kind: error instanceof PlatformError && error.status === 401 ? 'signed-out'
    : error instanceof PlatformError && [403, 404].includes(error.status) ? 'unavailable' : 'error'});
  });
  return () => {active = false;};
 }, [path, payment, revision]);

 return <main className="connected customer-shell customer-receipt">
  <section className="customer-receipt-paper" aria-labelledby="receipt-title">
   <div className="customer-receipt-header">
    <FajifyLogo/>
    <h1 id="receipt-title">{tr('Payment receipt')}</h1>
   </div>
   {state.kind === 'ready' ? <>
    <div className="customer-receipt-body">
     <ReceiptDetails receipt={state.receipt}/>
     {origin && path && <figure className="customer-receipt-scan">
      <QRCodeSVG value={origin + path} title={tr('Scan to open receipt')} size={160} level="M" marginSize={4} bgColor="#ffffff" fgColor="#181418" ref={setQr}/>
      <figcaption>
       <strong>{tr('Scan to open receipt')}</strong>
       <span>{tr('Sign in with the account that made this payment.')}</span>
      </figcaption>
     </figure>}
    </div>
    {qr && <div className="customer-receipt-download"><ReceiptDownload receipt={state.receipt} qr={qr}/></div>}
   </> : state.kind === 'loading' ? <State loading/>
    : state.kind === 'signed-out' && path ? <div className="customer-receipt-message" role="alert">
     <p>{tr('Sign in with the account that made this payment.')}</p>
     <a className="faji-outline" href={customerReceiptLoginPath(path)}>{tr('Sign in')}</a>
    </div> : state.kind === 'unavailable' ? <div className="customer-receipt-message" role="alert">
     <p>{tr('This receipt is unavailable for this account.')}</p>
     <p>{tr('Sign in with the account that made this payment.')}</p>
    </div> : <State error="Could not load this receipt." retry={() => {
     setState({kind: 'loading'});
     setRevision(value => value + 1);
    }}/>}
   <a className="customer-receipt-back faji-outline" href="/customer#myTickets">{tr('Back to bookings & payments')}</a>
  </section>
 </main>;
}
