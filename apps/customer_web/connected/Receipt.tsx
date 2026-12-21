'use client';
import {CustomerAction as Action} from './CustomerUI';
import { useCustomerLanguage } from "../webapp/store/customerLanguage";
import {CustomerState as State} from './LoadingFallback';
import {useResource,platform,money} from '@faji/web-ui/client';
import type {Schema} from '@faji/web-ui/types';

type Receipt=Schema<'WebReceipt'>;

function ReceiptDownload({payment}:{payment:string}){
 return <Action label="Download payment receipt" run={async()=>{
  const receipt=(await platform<{data:Receipt}>(`customer/payments/${payment}/receipt`)).data;
  const url=URL.createObjectURL(new Blob([receipt.content],{type:'text/plain'}));
  const anchor=document.createElement('a');anchor.href=url;anchor.download=receipt.filename;anchor.click();URL.revokeObjectURL(url);
 }}/>;
}

export function ReceiptDetails({receipt}:{receipt:Receipt}){
  const { locale, tr } = useCustomerLanguage();
 const simulated=receipt.content.includes('\nSimulated at:');
 const instant=new Date(receipt.verified_at);
 const time=Number.isNaN(instant.getTime())?tr("Time unavailable"):instant.toLocaleString(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Lagos'})+' (Lagos)';
 return <div className="customer-receipt-details">
  <p className="customer-receipt-total">{money(receipt.amount_minor,receipt.currency)}</p>
  <p>{simulated?tr("Simulated payment · No real charge"):tr("Verified payment")}</p>
  <dl><div><dt>{simulated?tr("Simulated on"):tr("Verified on")}</dt><dd>{time}</dd></div><div><dt>{tr("Payment reference")}</dt><dd>{receipt.id}</dd></div></dl>
 </div>;
}

export function ReceiptPage({payment}:{payment:string}){
  const { tr } = useCustomerLanguage();
 const receipt=useResource<{data:Receipt}>(`customer/payments/${payment}/receipt`);
 return <main className="connected customer-shell customer-receipt"><section className="connection-state">
  <h1>{tr("Payment receipt")}</h1>
  <State loading={receipt.loading} error={receipt.error} retry={receipt.reload}>{receipt.data&&<><ReceiptDetails receipt={receipt.data.data}/><ReceiptDownload payment={payment}/></>}</State>
  <a className="faji-outline" href="/customer#myTickets">{tr("Back to bookings & payments")}</a>
 </section></main>;
}
