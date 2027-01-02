import { useEffect, useRef, useState } from 'react';
import { platform, requestKey } from '@faji/web-ui/client';
import { useBusinessLanguage } from './businessLanguage';
import { useScoped } from './workspace';
import { BusinessState } from './BusinessLoading';
import DashboardIcon from './DashboardIcon';
import './payouts.css';
import {EventEarnings,validEventEarnings,type EventEarningsReport,LedgerEventEarnings,validEventLedger,type EventLedgerReport} from './EventEarnings';
import { formatPayoutMinor, parseWithdrawalAmount, readPayoutMinor } from './payoutAmounts';
import {LiveSettlementControls,hasPendingWithdrawal,type LiveSettlement} from './LiveSettlementControls';
import { payoutPolicyCopy } from './payoutPolicyCopy';

export type Finance = {
  eventEarnings?: EventEarningsReport;
  eventLedger?: EventLedgerReport;
  payableMinor: string;
  recoveryDebtMinor: string;
  policy?: {
    settlementDelayHours?: number;
    holdMinutes?: number;
  } | null;
  payments: {
    id: string;
    amount_minor: string;
    status: string;
    merchant_minor: string | null;
    gateway_fee_minor?: string | null;
    created_at?: string;
  }[];
  batches: { id: string; status: string; amountMinor: string; createdAt?: string; recoveredMinor?: string }[];
};
type Summary = { recipient: boolean; eligibleMinor: string; environment: string | null };
type Review = { kind: 'bank' } | { kind: 'payout'; amount: string; key: string };
type Receipt = { kind: Review['kind']; message: string };
const statusLabels = new Map([
  ['created', 'Created'], ['approved', 'Approved'], ['pending', 'Pending'],
  ['submitting', 'Submitting'], ['otp', 'Awaiting verification'], ['uncertain', 'Under review'],
  ['succeeded', 'Succeeded'], ['failed', 'Failed'],
  ['cancelled', 'Cancelled'], ['canceled', 'Cancelled'], ['reversed', 'Reversed'],
]);
function statusLabel(value: string) { return statusLabels.get(value) ?? value; }
function statusTone(value: string) {
  if (value === 'succeeded') return 'success';
  if (['failed', 'cancelled', 'canceled', 'reversed'].includes(value)) return 'danger';
  if (['pending', 'approved', 'submitting', 'created', 'otp', 'uncertain'].includes(value)) return 'pending';
  return 'neutral';
}
function formatValue(minor: string) {
  const value = readPayoutMinor(minor, true);
  return value === null ? '—' : formatPayoutMinor(value);
}
function headingAmount(value: bigint) {
  return formatPayoutMinor(value).replace(/\.00$/, '');
}
function PayoutIcon({name}:{name:'bank'|'lock'}) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    {name==='bank'?<path d="M3 9 12 3l9 6H3Zm1 12h16M5 18V12m5 6V12m4 6V12m5 6V12"/>:<path d="M6 11h12a1 1 0 0 1 1 1v8H5v-8a1 1 0 0 1 1-1Zm2 0V7a4 4 0 1 1 8 0v4"/>}
  </svg>;
}
function History({finance,eventFocused}: {finance:ReturnType<typeof useScoped<Finance>>;eventFocused:boolean}) {
  const {tr,locale} = useBusinessLanguage();
  const data=finance.data;
  // The business finance endpoint supplies independent, bounded lists. A chronological
  // union preserves each returned record, without claiming complete period totals.
  const rows=[...(data?.payments??[]).map(row=>({kind:'payment' as const,row,date:row.created_at})),
    ...(data?.batches??[]).map(row=>({kind:'payout' as const,row,date:row.createdAt}))].sort((a,b)=>{
      const date=(value?:string)=>value&&Number.isFinite(Date.parse(value))?Date.parse(value):0;
      return date(b.date)-date(a.date);
    });
  return <section className="payout-history" aria-labelledby="bank-history">
    <h2 id="bank-history" className="payout-label">{tr(eventFocused?'Transactions':'Recent money in')}</h2>
    <div className="payout-card payout-history-surface">
      <BusinessState loading={finance.loading} error={finance.error} retry={finance.reload} label="Loading transaction history…">
        {rows.length?<ol className="payout-history-list">
          {rows.map(({kind,row,date})=>{
            const payment=kind==='payment'&&'amount_minor' in row?row:null;
            const payout=kind==='payout'&&'amountMinor' in row?row:null;
            const gross=payment?readPayoutMinor(payment.amount_minor):null;
            const share=payment?readPayoutMinor(payment.merchant_minor,true):null;
            const fee=payment?readPayoutMinor(payment.gateway_fee_minor):null;
            const recovered=payout?readPayoutMinor(payout.recoveredMinor):null;
            const withdrawal=payout?readPayoutMinor(payout.amountMinor):null;
            const completed=row.status==='succeeded',amount=payment?share:withdrawal;
            const incoming=!!payment&&completed&&share!==null&&share>BigInt(0);
            return <li key={kind+':'+row.id} className="payout-history-row">
              <div className="payout-history-reference">
                <strong className="payout-history-entry-name">{tr(kind==='payment'?'Payment':'Withdrawal')} <span className="payout-history-id" title={row.id} aria-hidden="true">· {row.id.slice(-8)}</span><span className="sr-only">{tr('Reference')}: {row.id}</span></strong>
                <span className="payout-history-context">
                  {payment&&gross!==null&&<span>{tr(completed?'Paid':'Payment amount')} {headingAmount(gross)}</span>}
                  {date&&Number.isFinite(Date.parse(date))&&<time dateTime={date}>
                    {new Date(date).toLocaleDateString(locale,{day:'numeric',month:'short',year:'numeric',timeZone:'Africa/Lagos'})}
                  </time>}
                  {fee!==null&&fee>BigInt(0)&&<span>{tr('Gateway fee')}: {headingAmount(fee)}</span>}
                  {recovered!==null&&recovered>BigInt(0)&&<span>{tr('Recovered amount')}: {headingAmount(recovered)}</span>}
                </span>
              </div>
              <div className="payout-history-value">
                <strong data-incoming={incoming||undefined} aria-label={payment?tr('Merchant share')+': '+(amount===null?tr('Pending'):formatPayoutMinor(amount)):undefined}>{amount===null?'—':(incoming?'+':payout&&completed?'−':'')+headingAmount(amount)}</strong>
                <span className="payout-tag" data-tone={statusTone(row.status)}>{tr(statusLabel(row.status))}</span>
              </div>
            </li>;
          })}
        </ol>:data&&<p className="payout-history-empty">{tr('No payments or withdrawals yet.')}</p>}
      </BusinessState>
    </div>
  </section>;
}

export function Payouts({ root, owner, finance, eventFocused=false,bankOnly=false,referenceReview=false,canWithdraw=true,onBank,score }: {
  root: string; owner: boolean; finance: ReturnType<typeof useScoped<Finance>>; eventFocused?:boolean; bankOnly?:boolean; referenceReview?:boolean;canWithdraw?:boolean;onBank?:()=>void;score?:unknown;
}) {
  const { tr, locale } = useBusinessLanguage();
  const summary = useScoped<Summary>(root + '/settlement-summary');
  const account=useScoped<{data:{bankName:string;accountName:string;accountLast4:string;verification:'manual'}|null}>(owner&&eventFocused&&!bankOnly&&!referenceReview?'business/onboarding/'+root.split('/')[1]+'/payout-account':null);
  const liveSettlement=useScoped<LiveSettlement>(owner?root+'/live-settlement':null);
  const requests = useScoped<{ data: { items: { id: string; title: string; status: string; created_at: string }[] } }>(
    owner ? root + '/support?limit=50&offset=0' : null,
  );
  const [custom,setCustom]=useState(false),[value,setValue]=useState('');
  const [withdrawOpen,setWithdrawOpen]=useState(false);
  const withdrawSection=useRef<HTMLElement>(null);
  const withdrawTrigger=useRef<HTMLButtonElement>(null);
  useEffect(()=>{if(withdrawOpen)withdrawSection.current?.focus();},[withdrawOpen]);
  const [review,setReview]=useState<Review|null>(null);
  const [busy,setBusy]=useState(false),[sent,setSent]=useState<Receipt|null>(null),[error,setError]=useState('');
  const reviewHeading=useRef<HTMLHeadingElement>(null), receiptStatus=useRef<HTMLParagraphElement>(null);
  useEffect(()=>{if(sent)receiptStatus.current?.focus();},[sent]);
  const bankTrigger=useRef<HTMLButtonElement>(null), payoutTrigger=useRef<HTMLButtonElement>(null);
  const [restoreFocus,setRestoreFocus]=useState<Review['kind']|'withdraw'|null>(null);
  useEffect(()=>{
    if (review) reviewHeading.current?.focus();
    else if (restoreFocus) {
      (restoreFocus==='bank'?bankTrigger:restoreFocus==='payout'?payoutTrigger:withdrawTrigger).current?.focus();
      setRestoreFocus(null);
    }
  },[review,restoreFocus]);
  const data=finance.data,s=summary.data;
  const eventReport=eventFocused&&referenceReview&&!finance.loading&&!finance.error&&validEventEarnings(data?.eventEarnings)?data.eventEarnings:null;
  const simulated=s?.environment==='simulated';
  const live=owner&&!simulated&&!liveSettlement.loading&&!liveSettlement.error&&liveSettlement.data?.available?liveSettlement.data:null;
  const liveChanged=()=>{liveSettlement.reload();finance.reload();summary.reload();};
  const eligible=readPayoutMinor(live?.eligibleMinor??s?.eligibleMinor);
  const ledger=readPayoutMinor(data?.payableMinor,true), debt=readPayoutMinor(data?.recoveryDebtMinor);
  const financeReady=!!data&&!finance.loading&&!finance.error;
  const canSimulate=canWithdraw&&financeReady&&owner&&simulated&&!summary.loading&&!summary.error&&eligible!==null&&eligible>BigInt(0);
  const amount=custom?parseWithdrawalAmount(value):eligible?.toString()??null;
  const amountValid=amount!==null&&eligible!==null&&BigInt(amount)>BigInt(0)&&BigInt(amount)<=eligible;
  const bankStatus=simulated?'Bank transfers unavailable':live?.status==='active'?'Verified settlement account ✓':live?.status==='reviewed'?'Ready to activate':live?.available?'Review required':'Live payouts unavailable';
  const recent=requests.data?.data?.items?.filter(row=>['Settlement account review','Payout review'].includes(row.title))??[];
  const openReview=(next:Review|null)=>{setError('');setReview(next);};
  const closeWithdrawal=()=>{
    setWithdrawOpen(false);setSent(null);setValue('');setCustom(false);setError('');setRestoreFocus('withdraw');
  };
  async function submitReview() {
    if (!canWithdraw||!owner||busy||!review||!s||!financeReady||summary.loading||summary.error) return;
    if (review.kind==='payout'&&(!simulated||eligible===null||BigInt(review.amount)>eligible)) {
      setError('Balance changed. Refresh before withdrawing.');
      return;
    }
    if (review.kind==='bank'&&simulated) return;
    setBusy(true);setError('');
    try {
      if (review.kind==='payout') {
        const receipt=await platform<{amountMinor:string;id:string}>(root+'/simulated-payouts',{requestKey:review.key,amountMinor:review.amount});
        setSent({kind:'payout',message:tr('Withdrawal recorded · {amount} · {reference}. No bank transfer was sent.',{amount:formatValue(receipt.amountMinor),reference:receipt.id.slice(-8)})});
        setValue('');finance.reload();summary.reload();
      } else {
        await platform(root+'/support',{title:'Settlement account review',message:'Please review the settlement account setup.'});
        requests.reload();
        setSent({kind:'bank',message:tr('Request sent to support for review. No transfer has been made.')});
      }
      setReview(null);
    } catch(reason) {
      setError(reason instanceof Error?reason.message:'Unable to send request.');
    } finally {
      setBusy(false);
    }
  }
  function reviewContent(kind:Review['kind']) {
    if(sent?.kind===kind)return <div className="payout-review"><p role="status" ref={receiptStatus} tabIndex={-1}>{sent.message}</p>
      <button className="payout-button" type="button" onClick={()=>{if(kind==='payout')closeWithdrawal();else {setSent(null);setRestoreFocus('bank');}}}>{tr('Done')}</button></div>;
    if(review?.kind!==kind)return null;
    return <div className="payout-review">
      <h3 ref={reviewHeading} tabIndex={-1}>{review.kind==='bank'?tr('Request bank setup or update?'):tr('Withdraw {amount}?',{amount:formatValue(review.amount)})}</h3>
      <p>{tr(review.kind==='bank'?'This sends a support request.':'This records the withdrawal in your balance. No bank transfer will be sent.')}</p>
      <div className="payout-review-actions">
        <button className="payout-button" type="button" disabled={busy} onClick={()=>{setRestoreFocus(review.kind);openReview(null);}}>{tr('Cancel')}</button>
        <button className="payout-button payout-primary" type="button" disabled={busy||!financeReady||summary.loading||!!summary.error||(!simulated&&review.kind==='payout')||(simulated&&review.kind==='bank')} onClick={submitReview}>
          {tr(review.kind==='bank'?'Confirm request':'Confirm withdrawal')}
        </button>
      </div>
      {error&&<p role="alert">{tr(error)}</p>}
    </div>;
  }
  const evidence=owner&&!account.loading&&!account.error?account.data?.data:null;
  const savedBank=evidence&&typeof evidence.bankName==='string'&&evidence.bankName.trim()&&typeof evidence.accountName==='string'&&evidence.accountName.trim()&&/^\d{4}$/.test(evidence.accountLast4)&&(!live?.accountLast4||live.accountLast4===evidence.accountLast4)?evidence:null;
  const bankRow=<>
    <PayoutIcon name="bank"/>
    <span className="payout-bank-copy">
      <strong>{owner&&eventReport?.bank?eventReport.bank.name+' ···· '+eventReport.bank.lastFour:savedBank?savedBank.bankName+' ···· '+savedBank.accountLast4:tr('Settlement account')}</strong>
      <small>{owner&&eventReport?.bank?eventReport.bank.accountName:savedBank?savedBank.accountName:tr(summary.loading?'Loading…':summary.error||!s?'Balance unavailable':bankStatus)}</small>
    </span>
    <span className="payout-owner-lock"><PayoutIcon name="lock"/>{tr('Owner only')}</span>
  </>;
  const bank=<section className="payout-bank" aria-label={tr('Bank details')}>
    {owner?<details className="payout-card payout-bank-card" open={bankOnly||undefined}>
      <summary className="payout-bank-row">{bankRow}</summary>
      <div className="payout-bank-content">
        <BusinessState loading={summary.loading} error={summary.error} retry={summary.reload}>
          {live&&<LiveSettlementControls key={root+':activate'} root={root} state={live} action="activate" canWithdraw={canWithdraw} onChanged={liveChanged}/>}
          {s&&!simulated&&(!live||['not_verified','review_required','disabled'].includes(live.status??''))&&<>
            <p>{tr('Contact support for account setup.')}</p>
            {canWithdraw&&financeReady&&sent?.kind!=='bank'&&review?.kind!=='bank'&&
              <button className="payout-button" type="button" ref={bankTrigger} disabled={busy||withdrawOpen||Boolean(review)} onClick={()=>openReview({kind:'bank'})}>{tr('Request settlement account review')}</button>}
            {reviewContent('bank')}
          </>}
        </BusinessState>
        <details className="payout-disclosure"><summary>{tr('Recent review requests')}</summary>
          <BusinessState loading={requests.loading} error={requests.error} retry={requests.reload}>
            {recent.length>0?<ul className="payout-request-list">
              {recent.map(row=><li key={row.id}>{tr(row.title)} · {tr(statusLabel(row.status))} · {new Date(row.created_at).toLocaleDateString(locale)}</li>)}
            </ul>:requests.data&&<p>{tr('No review requests yet.')}</p>}
            <p>{tr('Requests are reviewed through business support.')}</p>
          </BusinessState>
        </details>
      </div>
    </details>:<div className="payout-card payout-bank-card"><div className="payout-bank-row">{bankRow}</div>{summary.error&&<BusinessState error={summary.error} retry={summary.reload}/>}</div>}
  </section>;
  const simpleBank=<section className="payout-bank" aria-label={tr('Bank details')}><div className="payout-card payout-bank-card">{owner&&onBank?<button type="button" className="payout-bank-row" onClick={onBank}>{bankRow}</button>:<div className="payout-bank-row">{bankRow}</div>}</div></section>;
  const policy=<details className="payout-card payout-disclosure payout-policy" open={referenceReview||undefined}>
    <summary>{tr('How you get paid')}</summary>
    <p>{tr(payoutPolicyCopy(eventFocused,referenceReview))}</p>
    {!(referenceReview&&!eventFocused)&&typeof data?.policy?.settlementDelayHours==='number'&&Number.isSafeInteger(data.policy.settlementDelayHours)&&data.policy.settlementDelayHours>=0&&
      <div className="payout-policy-line"><span>{tr('Settlement delay')}</span><strong>{tr('{count} hours',{count:data.policy.settlementDelayHours})}</strong></div>}
  </details>;
  // Keep settlement operations on the existing payout-account page, not a second Earnings dashboard.
  if(bankOnly&&!eventFocused)return <div className="payout-page payout-reference">{bank}</div>;
  if(eventFocused&&eventReport&&!bankOnly)return <EventEarnings report={eventReport} bank={simpleBank} score={score}/>;
  const balance=<div className="payout-page payout-reference" data-event-earnings={eventFocused||undefined}>
    <div className="payout-summary">
      <section className="payout-card payout-primary-balance" aria-label={tr('Eligible for payout')}>
        <div className="payout-balance-label"><span className="payout-label">{tr('Ready to withdraw')}</span><span className="payout-business-scope">{tr('All branches')}</span></div>
        <BusinessState variant="metric" loading={summary.loading} error={summary.error} retry={summary.reload}>
          {eligible!==null?<strong className="payout-figure">{headingAmount(eligible)}</strong>:<p>{tr('Balance unavailable')}</p>}
        </BusinessState>
        <p>{tr('The portion that meets current settlement rules.')}</p>
        {owner?<button className="payout-button payout-primary payout-withdraw-trigger" type="button" ref={withdrawTrigger} aria-expanded={withdrawOpen} disabled={busy||(!canSimulate&&!(live&&canWithdraw&&financeReady&&live.status==='active'&&(eligible!==null&&eligible>BigInt(0)||hasPendingWithdrawal(root,live.reviewId))))||Boolean(review)||sent!==null||withdrawOpen} onClick={()=>setWithdrawOpen(true)}><DashboardIcon name="Finance"/>{tr('Withdraw')}</button>:
          <p>{tr('Only the owner can withdraw here.')}</p>}
        {owner&&!canWithdraw&&<p>{tr('Withdrawals require business approval.')}</p>}{owner&&canWithdraw&&s&&!simulated&&!live&&<p>{tr('Live withdrawals cannot be started here.')}</p>}
        {owner&&(simulated||live?.status==='active'&&!hasPendingWithdrawal(root,live.reviewId))&&eligible===BigInt(0)&&<p>{tr('No balance is eligible for payout yet.')}</p>}
      </section>
      <div className="payout-reference-secondary">
        <section className="payout-card payout-reference-metric" aria-label={tr('Ledger payable')}>
          <span className="payout-label">{tr('Ledger payable')}</span>
          <BusinessState variant="metric" loading={finance.loading} error={finance.error} retry={finance.reload}>
            {ledger!==null?<strong className="payout-figure">{headingAmount(ledger)}</strong>:<p>{tr('Balance unavailable')}</p>}
          </BusinessState>
          <p>{tr('The balance recorded in your business ledger.')}</p>
        </section>
        <section className="payout-card payout-reference-metric" aria-label={tr('Recovery debt')}>
          <span className="payout-label">{tr('Recovery debt')}</span>
          <BusinessState variant="metric" loading={finance.loading} error={finance.error} retry={finance.reload}>
            {debt!==null?<strong className="payout-figure">{headingAmount(debt)}</strong>:<p>{tr('Balance unavailable')}</p>}
          </BusinessState>
        </section>
      </div>
      {withdrawOpen&&<section className="payout-card payout-withdraw-panel" aria-labelledby="payout-controls" ref={withdrawSection} tabIndex={-1}>
        <h2 id="payout-controls">{tr('Withdraw')}</h2>
        {!sent&&simulated&&<p className="payout-warning">{tr('No bank transfer will be sent.')}</p>}
        <BusinessState loading={summary.loading||finance.loading} error={summary.error||finance.error} retry={()=>{summary.reload();finance.reload();}}>
          {live?<LiveSettlementControls key={root+':withdraw'} root={root} state={live} action="withdraw" canWithdraw={canWithdraw} onChanged={liveChanged} onCancel={closeWithdrawal}/>:sent?.kind==='payout'||review?.kind==='payout'?reviewContent('payout'):
            canSimulate?<div className="payout-amount">
              <div className="payout-tabs" role="group" aria-label={tr('Requested amount (₦)')}>
                {(['Full amount','Enter amount'] as const).map((label,i)=><button type="button" key={label} aria-pressed={custom===Boolean(i)} onClick={()=>setCustom(Boolean(i))}>{tr(label)}</button>)}
              </div>
              {custom&&<label>{tr('Requested amount (₦)')}<input inputMode="decimal" value={value} onChange={event=>setValue(event.target.value)}/></label>}
              <div className="payout-review-actions">
                <button className="payout-button" type="button" onClick={closeWithdrawal}>{tr('Cancel')}</button>
                <button className="payout-button payout-primary" type="button" disabled={!amountValid||!canSimulate} ref={payoutTrigger}
                  onClick={()=>{if(amount&&amountValid&&canSimulate)openReview({kind:'payout',amount,key:requestKey()});}}>{tr('Continue')}</button>
              </div>
            </div>:s&&<><p>{tr(simulated?'No balance is eligible for payout yet.':'Live withdrawals cannot be started here.')}</p><button type="button" className="payout-button" onClick={closeWithdrawal}>{tr('Cancel')}</button></>}
        </BusinessState>
      </section>}
      {!eventFocused&&bank}
      {eventFocused&&<History finance={finance} eventFocused={eventFocused}/>}
    </div>
    <div className="payout-history-column">
      {!eventFocused&&<History finance={finance} eventFocused={eventFocused}/>}
      {!eventFocused&&policy}
    </div>
  </div>;
  const eventLedger=eventFocused&&!finance.loading&&!finance.error&&validEventLedger(data?.eventLedger)?data.eventLedger:null;
  if(bankOnly)return <><div className="payout-page payout-reference">{bank}</div>{balance}{eventLedger&&<LedgerEventEarnings report={eventLedger} bank={null} detailed score={score}/>}</>;
  return eventFocused?(eventLedger?<LedgerEventEarnings report={eventLedger} bank={simpleBank} score={score}/>:<EventEarnings report={null} bank={simpleBank} loading={finance.loading} score={score}/>):balance;
}
