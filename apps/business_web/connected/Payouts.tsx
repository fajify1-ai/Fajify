import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { money, platform, requestKey } from '@faji/web-ui/client';
import { useBusinessLanguage } from './businessLanguage';
import { useScoped } from './workspace';
import { BusinessState } from './BusinessLoading';
import './payouts.css';
import { formatPayoutMinor, parseWithdrawalAmount, readPayoutMinor } from './payoutAmounts';

export type Finance = {
  payableMinor: string;
  recoveryDebtMinor: string;
  payments: {
    id: string;
    amount_minor: string;
    status: string;
    merchant_minor: string | null;
    gateway_fee_minor?: string | null;
  }[];
  batches: { id: string; status: string; amountMinor: string; createdAt?: string; recoveredMinor?: string }[];
};
type Summary = { recipient: boolean; eligibleMinor: string; environment: string | null };
type HistoryTab = 'Payments' | 'Withdrawals';
type Review = { kind: 'bank' } | { kind: 'payout'; amount: string; key: string };
const historyTabs = ['Payments', 'Withdrawals'] as const;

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
  return 'neutral';
}

function History({finance}: {finance:ReturnType<typeof useScoped<Finance>>}) {
  const {tr,locale} = useBusinessLanguage();
  const [tab,setTab] = useState<HistoryTab>('Payments');
  const [status,setStatus] = useState('');
  const data=finance.data;
  const rows=tab==='Payments'?(data?.payments??[]):(data?.batches??[]);
  const options=[...new Set(rows.map(row=>row.status))];
  // Keep the selected status on refresh; it may now have no matching rows.
  if (status&&!options.includes(status)) options.push(status);
  const matching=status?rows.filter(row=>row.status===status):rows;
  function selectTab(next:HistoryTab) {if(next!==tab){setTab(next);setStatus('');}}
  function onTabKey(event:KeyboardEvent<HTMLButtonElement>) {
    if (!['ArrowRight','ArrowLeft','Home','End'].includes(event.key)) return;
    event.preventDefault();
    const next=event.key==='Home'?'Payments':event.key==='End'?'Withdrawals':tab==='Payments'?'Withdrawals':'Payments';
    selectTab(next);
    event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`#bank-history-${next}`)?.focus();
  }
  return <section className="payout-card payout-history" aria-labelledby="bank-history">
    <h2 id="bank-history">{tr('Transaction history')}</h2>
    <div className="payout-history-controls">
      <div className="payout-tabs" role="tablist" aria-label={tr('Transaction history')}>
        {historyTabs.map(item=><button type="button" key={item} id={`bank-history-${item}`}
          role="tab" aria-selected={item===tab} aria-controls={`bank-history-panel-${item}`}
          tabIndex={item===tab?0:-1} onKeyDown={onTabKey} onClick={()=>selectTab(item)}>{tr(item)}</button>)}
      </div>
      <div className="payout-status-filter">
        <label htmlFor="bank-history-status">{tr('Status')}</label>
        <select id="bank-history-status" value={status} disabled={!data||(!rows.length&&!status)} onChange={event=>setStatus(event.target.value)}>
          <option value="">{tr('All statuses')}</option>
          {options.map(value=><option key={value} value={value}>{tr(statusLabel(value))}</option>)}
        </select>
      </div>
    </div>
    {historyTabs.map(item=><div key={item} role="tabpanel" id={`bank-history-panel-${item}`}
      aria-labelledby={`bank-history-${item}`} tabIndex={0} hidden={item!==tab}>
      {item===tab&&<BusinessState loading={finance.loading} error={finance.error} retry={finance.reload} label="Loading transaction history…">
        {matching.length?<ol className="payout-history-list">
          {matching.map(row=><li key={row.id} className="payout-history-row">
            <div className="payout-history-reference">
              <strong>{tr('Reference')}</strong>
              <span>{row.id}</span>
              {'createdAt' in row&&row.createdAt&&Number.isFinite(Date.parse(row.createdAt))&&<time dateTime={row.createdAt}>
                {new Date(row.createdAt).toLocaleDateString(locale,{day:'numeric',month:'short',year:'numeric',timeZone:'Africa/Lagos'})}
              </time>}
            </div>
            <div className="payout-history-value">
              <strong>{money('amount_minor' in row?row.amount_minor:row.amountMinor)}</strong>
              <span className="payout-tag" data-tone={statusTone(row.status)}>{tr(statusLabel(row.status))}</span>
            </div>
            {'merchant_minor' in row?<p className="payout-row-detail">
              {tr('Merchant share')}: {row.merchant_minor!=null?money(row.merchant_minor):tr('Pending')}
              {row.gateway_fee_minor!=null&&<>{' · '}{tr('Gateway fee')}: {money(row.gateway_fee_minor)}</>}
            </p>:row.recoveredMinor&&row.recoveredMinor!=='0'?<p className="payout-row-detail">{tr('Recovered amount')}: {money(row.recoveredMinor)}</p>:null}
          </li>)}
        </ol>:data&&<p className="payout-history-empty">{tr(status?'No transactions match this status.':tab==='Payments'?'No payments yet.':'No withdrawals yet.')}</p>}
      </BusinessState>}
    </div>)}
  </section>;
}

function AmountMetric({label,help,children,primary=false}:{label:string;help?:string;children:ReactNode;primary?:boolean}){
  const {tr}=useBusinessLanguage();
  return <div className={`payout-metric${primary?' is-primary':''}`}>
    <span>{tr(label)}</span>
    {children}
    {help&&<p>{tr(help)}</p>}
  </div>;
}

export function Payouts({ root, owner, finance }: {
  root: string; owner: boolean; finance: ReturnType<typeof useScoped<Finance>>;
}) {
  const { tr, locale } = useBusinessLanguage();
  const summary = useScoped<Summary>(root + '/settlement-summary');
  const requests = useScoped<{ data: { items: { id: string; title: string; status: string; created_at: string }[] } }>(
    owner ? root + '/support?limit=50&offset=0' : null,
  );
  const [custom,setCustom]=useState(false),[value,setValue]=useState('');
  const [review,setReview]=useState<Review|null>(null);
  const [busy,setBusy]=useState(false),[sent,setSent]=useState(''),[error,setError]=useState('');
  const reviewHeading=useRef<HTMLHeadingElement>(null);
  const bankTrigger=useRef<HTMLButtonElement>(null), payoutTrigger=useRef<HTMLButtonElement>(null);
  const [restoreFocus,setRestoreFocus]=useState<Review['kind']|null>(null);
  useEffect(()=>{
    if (review) reviewHeading.current?.focus();
    else if (restoreFocus) {
      (restoreFocus==='bank'?bankTrigger:payoutTrigger).current?.focus();
      setRestoreFocus(null);
    }
  },[review,restoreFocus]);
  const data=finance.data,s=summary.data;
  const simulated=s?.environment==='simulated';
  const eligible=readPayoutMinor(s?.eligibleMinor);
  const ledger=readPayoutMinor(data?.payableMinor,true), debt=readPayoutMinor(data?.recoveryDebtMinor);
  const financeReady=!!data&&!finance.loading&&!finance.error;
  const canSimulate=financeReady&&owner&&simulated&&eligible!==null&&eligible>BigInt(0);
  const amount=custom?parseWithdrawalAmount(value):eligible?.toString()??null;
  const amountValid=amount!==null&&eligible!==null&&BigInt(amount)>BigInt(0)&&BigInt(amount)<=eligible;
  const bankStatus=simulated?'Simulation account':s?.environment==='live'&&s.recipient?'Verified recipient ✓':s?.environment==='live'?'Setup required':'Live payouts unavailable';
  const recent=requests.data?.data?.items?.filter(row=>['Settlement account review','Payout review'].includes(row.title))??[];
  const openReview=(next:Review|null)=>{setError('');setReview(next);};
  async function submitReview() {
    if (!owner||busy||!review||!s||!financeReady) return;
    if (review.kind==='payout'&&(!simulated||eligible===null||BigInt(review.amount)>eligible)) {
      setError('Balance changed. Refresh before withdrawing.');
      return;
    }
    if (review.kind==='bank'&&simulated) return;
    setBusy(true);setError('');
    try {
      if (review.kind==='payout') {
        const receipt=await platform<{amountMinor:string;id:string}>(root+'/simulated-payouts',{requestKey:review.key,amountMinor:review.amount});
        setSent(tr('Simulated payout completed · {amount} · {reference}. No real funds moved.',{amount:money(receipt.amountMinor),reference:receipt.id.slice(-8)}));
        setValue('');finance.reload();summary.reload();
      } else {
        await platform(root+'/support',{title:'Settlement account review',message:'Please review the settlement account setup.'});
        requests.reload();
        setSent(tr('Request sent to support for review. No transfer has been made.'));
      }
      setReview(null);
    } catch(reason) {
      setError(reason instanceof Error?reason.message:'Unable to send request.');
    } finally {
      setBusy(false);
    }
  }
  return <div className="payout-page">
    <section className="payout-card payout-summary" aria-labelledby="payout-summary">
      <div className="payout-card-heading">
        <div><h2 id="payout-summary">{tr('Payout summary')}</h2><p>{tr('Balances for the whole business, across all branches.')}</p></div>
        <button className="payout-button" type="button" disabled={busy} onClick={()=>{finance.reload();summary.reload();openReview(null);}}>{tr('Refresh balances')}</button>
      </div>
      <div className="payout-metrics">
        <AmountMetric label="Ledger payable" help="The balance recorded in your business ledger.">
          <BusinessState variant="metric" loading={finance.loading} error={finance.error} retry={finance.reload}>
            {ledger!==null?<strong>{formatPayoutMinor(ledger)}</strong>:<p>{tr('Balance unavailable')}</p>}
          </BusinessState>
        </AmountMetric>
        <AmountMetric label="Eligible for payout" help="The portion that meets current settlement rules." primary>
          <BusinessState variant="metric" loading={summary.loading} error={summary.error} retry={summary.reload}>
            {eligible!==null?<strong>{formatPayoutMinor(eligible)}</strong>:<p>{tr('Balance unavailable')}</p>}
          </BusinessState>
        </AmountMetric>
        <AmountMetric label="Recovery debt">
          <BusinessState variant="metric" loading={finance.loading}>
            {debt!==null?<strong>{formatPayoutMinor(debt)}</strong>:<p>{tr('Balance unavailable')}</p>}
          </BusinessState>
        </AmountMetric>
      </div>
    </section>
    <div className="payout-accounts">
      <section className="payout-card" aria-labelledby="bank-details">
        <h2 id="bank-details">{tr('Bank details')}</h2>
        <BusinessState loading={summary.loading} error={summary.error} retry={summary.reload}>
          {s&&<div className="payout-account-line">
            <span>{tr('Settlement account')}</span>
            <span className="payout-tag" data-tone={s.environment==='live'&&s.recipient?'success':'neutral'}>{tr(bankStatus)}</span>
          </div>}
          {s&&simulated&&<p>{tr('Simulation only. No bank transfer will be sent.')}</p>}
          {s&&!simulated&&<>
            <p>{tr('Payout simulation is disabled. Contact support for account setup.')}</p>
            {owner&&financeReady&&!sent&&review?.kind!=='bank'&&<button className="payout-button" type="button" ref={bankTrigger} onClick={()=>openReview({kind:'bank'})}>{tr('Request settlement account review')}</button>}
          </>}
        </BusinessState>
        {owner&&<details className="payout-disclosure"><summary>{tr('Recent review requests')}</summary>
          <BusinessState loading={requests.loading} error={requests.error} retry={requests.reload}>
            {recent.length>0?<ul className="payout-request-list">
              {recent.map(row=><li key={row.id}>{tr(row.title)} · {tr(statusLabel(row.status))} · {new Date(row.created_at).toLocaleDateString(locale)}</li>)}
            </ul>:requests.data&&<p>{tr('No review requests yet.')}</p>}
            <p>{tr('Requests are reviewed through business support.')}</p>
          </BusinessState>
        </details>}
      </section>
      <section className="payout-card" aria-labelledby="payout-controls">
        <h2 id="payout-controls">{tr('Payout controls')}</h2>
        <BusinessState loading={summary.loading||finance.loading} error={summary.error||finance.error} retry={()=>{summary.reload();finance.reload();}}>
          {simulated&&<p className="payout-warning">{tr('Simulation only. No bank transfer will be sent.')}</p>}
          {sent?<div className="payout-review"><p role="status">{sent}</p><button className="payout-button" type="button" onClick={()=>setSent('')}>{tr('Done')}</button></div>
            :!owner?<p>{tr('Only the owner can withdraw here.')}</p>
            :review?<div className="payout-review">
              <h3 ref={reviewHeading} tabIndex={-1}>{review.kind==='bank'?tr('Request bank setup or update?'):tr('Simulate withdrawal of {amount}?',{amount:money(review.amount)})}</h3>
              <p>{tr(review.kind==='bank'?'This sends a support request.':'This deducts the amount from your simulated balance. No real money moves.')}</p>
              <div className="payout-review-actions">
                <button className="payout-button" type="button" disabled={busy} onClick={()=>{setRestoreFocus(review.kind);openReview(null);}}>{tr('Cancel')}</button>
                <button className="payout-button payout-primary" type="button" disabled={busy||(!simulated&&review.kind==='payout')||(simulated&&review.kind==='bank')} onClick={submitReview}>
                  {tr(review.kind==='bank'?'Confirm request':'Confirm simulated payout')}
                </button>
              </div>
            </div>
            :canSimulate?<div className="payout-amount">
              <div className="payout-tabs" role="group" aria-label={tr('Requested amount (₦)')}>
                {(['Full amount','Enter amount'] as const).map((label,i)=><button type="button" key={label} aria-pressed={custom===Boolean(i)} onClick={()=>setCustom(Boolean(i))}>{tr(label)}</button>)}
              </div>
              {custom&&<label>{tr('Requested amount (₦)')}<input inputMode="decimal" value={value} onChange={event=>setValue(event.target.value)}/></label>}
              <button className="payout-button payout-primary" type="button" disabled={!amountValid||!canSimulate} ref={payoutTrigger}
                onClick={()=>{if(amount&&amountValid&&canSimulate)openReview({kind:'payout',amount,key:requestKey()});}}>{tr('Continue')}</button>
            </div>
            :s&&<p>{tr(simulated?'No balance is eligible for payout yet.':'Live withdrawals cannot be started here.')}</p>}
          {error&&<p role="alert">{tr(error)}</p>}
        </BusinessState>
        <details className="payout-disclosure"><summary>{tr('How settlements work')}</summary>
          <p>{tr('Fulfilled orders, completed visits and events are subject to settlement delays, refunds, fees, disputes and recovery debt.')}</p>
        </details>
      </section>
    </div>
    <History finance={finance}/>
  </div>;
}
