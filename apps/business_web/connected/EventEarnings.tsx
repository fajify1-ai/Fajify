import type {ReactNode} from 'react';
import {useBusinessLanguage} from './businessLanguage';
import {formatPayoutMinor,readPayoutMinor} from './payoutAmounts';

/** Optional event-specific reporting contract. Do not derive these figures from
 * paginated payments or assume the prototype's payout policy applies to live accounts. */
export type EventEarningsReport = {
 monthly: {grossMinor:string;feeMinor:string;netMinor:string;paidMinor:string;comingMinor:string;feePercent:number;buyerPaysCardFee:boolean};
 next: {title:string;amountMinor:string;date:string;caption:string}|null;
 payouts: {id:string;title:string;amountMinor:string;date:string;status:'coming'|'paid'}[];
 timing: {score:number;rows:{label:string;value:string;current?:boolean}[]};
 bank?: {name:string;lastFour:string;accountName:string}|null;
};
function validDate(value:unknown):value is string {
 return typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
}
function nonblank(value:unknown):value is string {return typeof value==='string'&&value.trim().length>0;}
export function validEventEarnings(value:unknown):value is EventEarningsReport {
 if(!value||typeof value!=='object')return false;
 const r=value as EventEarningsReport,m=r.monthly,t=r.timing;
 if(!m||!t||!Array.isArray(r.payouts)||!Array.isArray(t.rows))return false;
 const amounts=[m.grossMinor,m.feeMinor,m.netMinor,m.paidMinor,m.comingMinor].map(x=>readPayoutMinor(x));
 if(amounts.some(x=>x===null))return false;
 const [gross,fee,net,paid,coming]=amounts as bigint[];
 if(gross-fee!==net||paid+coming!==net||!Number.isFinite(m.feePercent)||m.feePercent<0||m.feePercent>100||typeof m.buyerPaysCardFee!=='boolean')return false;
 const ids=new Set<string>();
 for(const p of r.payouts){
  if(!p||!nonblank(p.id)||ids.has(p.id)||!nonblank(p.title)||!validDate(p.date)||readPayoutMinor(p.amountMinor)===null||!['coming','paid'].includes(p.status))return false;
  ids.add(p.id);
 }
 if(r.next!==null&&(!r.next||!nonblank(r.next.title)||!nonblank(r.next.caption)||!validDate(r.next.date)||readPayoutMinor(r.next.amountMinor)===null||!r.payouts.some(p=>p.status==='coming'&&p.title===r.next?.title&&p.date===r.next.date&&p.amountMinor===r.next.amountMinor)))return false;
 if(!Number.isInteger(t.score)||t.score<0||t.score>100||!t.rows.length||t.rows.some(row=>!row||!nonblank(row.label)||!nonblank(row.value)||(row.current!==undefined&&typeof row.current!=='boolean'))||t.rows.filter(row=>row.current).length>1)return false;
 if(r.bank&&(!nonblank(r.bank.name)||!/^\d{4}$/.test(r.bank.lastFour)||!nonblank(r.bank.accountName)))return false;
 return true;
}
export function EventEarnings({report,bank,loading=false}:{report:EventEarningsReport|null;bank:ReactNode;loading?:boolean}) {
 const {tr,locale}=useBusinessLanguage();
 const money=(value:string|undefined)=>{const minor=readPayoutMinor(value);return minor===null?'—':formatPayoutMinor(minor).replace(/\.00$/,'');};
 const date=(value:string)=>new Date(value+'T12:00:00Z').toLocaleDateString(locale,{weekday:'short',day:'numeric',month:'short',timeZone:'Africa/Lagos'}).replace(',', '');
 const m=report?.monthly,next=report?.next;
 return <div className="payout-page payout-reference event-earnings-reference" data-event-earnings>
  <div className="event-earnings-column">
   <section className="payout-card event-monthly-card" aria-label={tr("You'll receive this month")}>
    <span className="payout-label">{tr("You'll receive this month")}</span>
    <strong className="payout-figure">{money(m?.netMinor)}</strong>
    <dl className="event-payout-lines"><div><dt>{tr('Ticket sales')}</dt><dd>{money(m?.grossMinor)}</dd></div><div><dt>{m?tr('Fajify fee ({rate}%)',{rate:m.feePercent}):tr('Fajify fee')}</dt><dd>{m?'− '+money(m.feeMinor):'—'}</dd></div></dl>
    {m?.buyerPaysCardFee&&<p>{tr('Buyers pay the card fee on top, so it never comes out of your share.')}</p>}
    {!m&&<p>{tr(loading?'Loading…':'Monthly figures unavailable')}</p>}
    <div className="event-monthly-split"><div><span>{tr('Paid to you')}</span><strong>{money(m?.paidMinor)}</strong></div><div><span>{tr('Coming')}</span><strong>{money(m?.comingMinor)}</strong></div></div>
   </section>
   <section className="payout-card event-next-payout" aria-label={tr('Next payout')}>
    <div className="event-payout-heading"><h2>{tr('Next payout')}</h2>{next&&<span className="event-payout-date">{date(next.date)}</span>}</div>
    <strong className="payout-figure">{money(next?.amountMinor)}</strong>
    <p>{next?tr(next.caption):tr(report?'No upcoming payout':'Payout schedule unavailable')}</p>
   </section>
   <section className="payout-history event-payout-history" aria-label={tr('Payouts')}>
    <h2 className="payout-label">{tr('Payouts')}</h2>
    <div className="payout-card payout-history-surface">
     {report?.payouts.length?<ol className="payout-history-list">{report.payouts.map(p=><li key={p.id} className="payout-history-row">
      <div className="payout-history-reference"><strong>{p.title}</strong><time dateTime={p.date}>{date(p.date)}</time></div>
      <div className="payout-history-value"><strong>{money(p.amountMinor)}</strong><span className="payout-tag" data-tone={p.status==='coming'?'pending':'success'}>{tr(p.status==='coming'?'Coming':'Paid')}</span></div>
     </li>)}</ol>:<p className="payout-history-empty">{tr(report?'No payouts yet.':'Event payout history unavailable')}</p>}
    </div>
   </section>
  </div>
  <div className="event-earnings-column">
   <section className="payout-card event-payout-timing" aria-label={tr('When you get paid')}>
    <div className="event-payout-heading"><h2>{tr('When you get paid')}</h2>{report&&<div className="event-payout-score" role="img" aria-label={tr('Business score')+': '+report.timing.score+' / 100'}>
     <svg aria-hidden="true" viewBox="0 0 48 48"><circle cx="24" cy="24" r="21" fill="none" stroke="var(--v2-edge)" strokeWidth="6"/><circle cx="24" cy="24" r="21" fill="none" stroke="var(--v2-positive)" strokeWidth="6" pathLength="100" strokeDasharray={report.timing.score+' 100'} transform="rotate(-90 24 24)"/></svg><strong>{report.timing.score}</strong>
    </div>}</div>
    {report?<dl className="event-payout-lines event-timing-lines">{report.timing.rows.map(row=><div key={row.label} data-current={row.current||undefined}><dt>{tr(row.label)}</dt><dd>{tr(row.value)}</dd></div>)}</dl>:<p>{tr('Event payout timing unavailable')}</p>}
   </section>
   {bank}
  </div>
 </div>;
}
