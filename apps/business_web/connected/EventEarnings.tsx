import {useState,type ReactNode} from 'react';
import {useBusinessLanguage} from './businessLanguage';
import {formatPayoutMinor,readPayoutMinor} from './payoutAmounts';
import {validScore} from './arrivalDisplay';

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
function PayoutScore({score}:{score:unknown}){
 const {tr}=useBusinessLanguage();const value=validScore(score);
 return <div className="event-payout-score" role="img" aria-label={tr('Business score')+': '+(value==null?tr('Score unavailable'):value+' / 100')}><svg aria-hidden="true" viewBox="0 0 48 48"><circle cx="24" cy="24" r="21" fill="none" stroke="var(--v2-edge)" strokeWidth="5.5"/>{value!=null&&<circle cx="24" cy="24" r="21" fill="none" stroke="var(--v2-positive)" strokeWidth="5.5" pathLength="100" strokeDasharray={value+' 100'} transform="rotate(-90 24 24)"/>}</svg><strong>{value??'—'}</strong></div>;
}
export function EventEarnings({report,bank,loading=false,score}:{report:EventEarningsReport|null;bank:ReactNode;loading?:boolean;score?:unknown}) {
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
    <div className="event-payout-heading"><h2>{tr('When you get paid')}</h2><PayoutScore score={report?.timing.score??score}/></div>
    {report?<dl className="event-payout-lines event-timing-lines">{report.timing.rows.map(row=><div key={row.label} data-current={row.current||undefined}><dt>{tr(row.label)}</dt><dd>{tr(row.value)}</dd></div>)}</dl>:<p>{tr('Event payout timing unavailable')}</p>}
   </section>
   {bank}
  </div>
 </div>;
}

type LedgerMonthly = {grossMinor:string;netMinor:string;feeMinor:string;unallocatedMinor:string};
type LedgerEvent = LedgerMonthly & {id:string;name:string;allGrossMinor:string;allNetMinor:string;paidMinor:string;pendingMinor:string;uncertainMinor:string;eligibleMinor:string;heldMinor:string;reviewMinor:string;nextEligibleAt:string|null;estimatedEligibleAt:string|null};
export type EventLedgerReport = {month:string;asOf:string;monthly:LedgerMonthly;events:LedgerEvent[];payouts:{id:string;eventId:string;title:string;amountMinor:string;status:string;date:string;environment:string}[]};
const validTimestamp=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v));
export function validEventLedger(value:unknown):value is EventLedgerReport {
 if(!value||typeof value!=='object')return false;
 const r=value as EventLedgerReport;
 const monthly=(v:LedgerMonthly)=>!!v&&readPayoutMinor(v.grossMinor)!==null&&readPayoutMinor(v.netMinor,true)!==null&&readPayoutMinor(v.feeMinor,true)!==null&&readPayoutMinor(v.unallocatedMinor)!==null;
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(r.month)||!validTimestamp(r.asOf)||!monthly(r.monthly)||!Array.isArray(r.events)||!Array.isArray(r.payouts))return false;
 const ids=new Set<string>();
 for(const e of r.events){
  if(!e||!nonblank(e.id)||ids.has(e.id)||!nonblank(e.name)||!monthly(e)||readPayoutMinor(e.allNetMinor,true)===null||
   [e.allGrossMinor,e.paidMinor,e.pendingMinor,e.uncertainMinor,e.eligibleMinor,e.heldMinor,e.reviewMinor].some(v=>readPayoutMinor(v)===null)||
   e.nextEligibleAt!==null&&!validTimestamp(e.nextEligibleAt)||e.estimatedEligibleAt!==null&&!validTimestamp(e.estimatedEligibleAt))return false;
  ids.add(e.id);
 }
 for(const k of ['grossMinor','netMinor','feeMinor','unallocatedMinor'] as const)if(r.events.reduce((n,e)=>n+BigInt(e[k]),BigInt(0))!==BigInt(r.monthly[k]))return false;
 const seen=new Set<string>();
 for(const p of r.payouts){
  if(!p||!nonblank(p.id)||seen.has(p.id)||!ids.has(p.eventId)||!nonblank(p.title)||readPayoutMinor(p.amountMinor)===null||!validTimestamp(p.date)||!['test','live'].includes(p.environment)||!['approved','submitting','pending','otp','succeeded','failed','reversed','uncertain','recovered'].includes(p.status))return false;
  seen.add(p.id);
 }
 return true;
}
export function LedgerEventEarnings({report,bank,score,detailed=false,initialEventId=''}:{report:EventLedgerReport;bank:ReactNode;score?:unknown;detailed?:boolean;initialEventId?:string}){
 const {tr,locale}=useBusinessLanguage();
 const [selected,select]=useState(initialEventId);
 const event=detailed?report.events.find(e=>e.id===selected):undefined,m=event??report.monthly,scope=event?[event]:report.events;
 const sum=(key:'paidMinor'|'pendingMinor'|'uncertainMinor'|'eligibleMinor'|'heldMinor'|'reviewMinor')=>scope.reduce((n,e)=>n+BigInt(e[key]),BigInt(0));
 const money=(v:string|bigint)=>formatPayoutMinor(BigInt(v)).replace(/\.00$/,'');
 const date=(v:string)=>new Date(v).toLocaleDateString(locale,{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'Africa/Lagos'});
 const next=scope.flatMap(e=>e.nextEligibleAt?[e.nextEligibleAt]:[]).sort()[0];
 const estimate=scope.flatMap(e=>e.estimatedEligibleAt?[e.estimatedEligibleAt]:[]).sort()[0];
 const payouts=report.payouts.filter(p=>!event||p.eventId===event.id);
 const status=(s:string)=>(({succeeded:'Paid',approved:'Approved',submitting:'Processing',pending:'Pending',otp:'Awaiting verification',uncertain:'Under review',failed:'Failed',reversed:'Reversed',recovered:'Recovered'} as Record<string,string>)[s]??s);
 return <div className="payout-page payout-reference event-earnings-reference" data-event-earnings>
  <div className="event-earnings-column">
   <section className="payout-card event-monthly-card" aria-label={tr('Ticket sales this month')}>
    {detailed&&<><label className="payout-label" htmlFor="event-ledger-scope">{tr('Event')}</label><select id="event-ledger-scope" className="event-ledger-scope" value={event?.id??''} onChange={e=>select(e.target.value)}><option value="">{tr('All events')}</option>{report.events.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select></>}
    <span className="payout-label">{tr('Net income this month')}</span><strong className="payout-figure">{money(m.netMinor)}</strong>
    <dl className="event-payout-lines"><div><dt>{tr('Ticket sales')}</dt><dd>{money(m.grossMinor)}</dd></div><div><dt>{tr('Fajify fee')}</dt><dd>{BigInt(m.feeMinor)>BigInt(0)?'− '+money(m.feeMinor):BigInt(m.feeMinor)<BigInt(0)?'+ '+money(-BigInt(m.feeMinor)):money(m.feeMinor)}</dd></div>{BigInt(m.unallocatedMinor)>BigInt(0)&&<div><dt>{tr('Unallocated sales')}</dt><dd>{money(m.unallocatedMinor)}</dd></div>}{event&&<div><dt>{tr('Total recorded net')}</dt><dd>{money(event.allNetMinor)}</dd></div>}</dl>
    <div className="event-monthly-split"><div><span>{tr('Paid to you (all time)')}</span><strong>{money(sum('paidMinor'))}</strong></div><div><span>{tr('Processing')}</span><strong>{money(sum('pendingMinor'))}</strong></div></div>
   </section>
   <section className="payout-card event-next-payout" aria-label={tr('Next payout')}>
    <div className="event-payout-heading"><h2>{tr('Next payout')}</h2></div>
    <strong className="payout-figure">—</strong>
    <p>{tr('Payout schedule unavailable')}</p>
   </section>
   <section className="payout-history event-payout-history" aria-label={tr('Recent event payouts')}>
    <h2 className="payout-label">{tr('Payouts')}</h2>
    <div className="payout-card payout-history-surface">
     {payouts.length?<ol className="payout-history-list">{payouts.map(p=><li key={p.id} className="payout-history-row"><div className="payout-history-reference"><strong>{p.title}</strong><time dateTime={p.date}>{tr('Updated {date}',{date:date(p.date)})}{p.environment==='test'?' · '+tr('Test payment'):''}</time></div><div className="payout-history-value"><strong>{money(p.amountMinor)}</strong><span className="payout-tag" data-tone={p.status==='succeeded'?'success':['failed','reversed'].includes(p.status)?'danger':'pending'}>{tr(status(p.status))}</span></div></li>)}</ol>:<p className="payout-history-empty">{tr('No recent payouts.')}</p>}
    </div>
   </section>
  </div>
  <div className="event-earnings-column">
   <section className="payout-card event-payout-timing" aria-label={tr('When you get paid')}>
    <div className="event-payout-heading"><h2>{tr('When you get paid')}</h2><PayoutScore score={score}/></div>
    <dl className="event-payout-lines event-timing-lines"><div><dt>{tr('Sale funds eligible')}</dt><dd>{money(sum('eligibleMinor'))}</dd></div><div data-current={sum('heldMinor')>BigInt(0)||undefined}><dt>{tr('Held until eligible')}</dt><dd>{money(sum('heldMinor'))}</dd></div><div><dt>{tr('Under review')}</dt><dd>{money(sum('reviewMinor')+sum('uncertainMinor'))}</dd></div>{next&&<div><dt>{tr('Next recorded eligibility')}</dt><dd>{date(next)}</dd></div>}{estimate&&<div><dt>{tr('Earliest estimated eligibility')}</dt><dd>{date(estimate)}</dd></div>}</dl>
   </section>
   {bank}
  </div>
 </div>;
}
