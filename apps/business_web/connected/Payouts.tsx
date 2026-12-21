import { useBusinessLanguage } from './businessLanguage';
import { useState } from 'react';
import { money, platform, requestKey } from '@faji/web-ui/client';
import { useScoped } from './workspace';
import { BusinessState } from './BusinessLoading';
export type Finance = {
  payableMinor: string;
  recoveryDebtMinor: string;
  payments: {
    id: string;
    amount_minor: string;
    status: string;
    merchant_minor: string | null;
  }[];
  batches: { id: string; status: string; amountMinor: string }[];
};
export function Payouts({
  root,
  owner,
  finance,
}: {
  root: string;
  owner: boolean;
  finance: ReturnType<typeof useScoped<Finance>>;
}) {
  const { tr, locale } = useBusinessLanguage();
  const summary = useScoped<{
    recipient: boolean;
    eligibleMinor: string;
    environment: string | null;
  }>(root + '/settlement-summary');
  const requests = useScoped<{
    data: {
      items: {
        id: string;
        title: string;
        status: string;
        created_at: string;
      }[];
    };
  }>(owner ? root + '/support?limit=50&offset=0' : null);
  const [custom, setCustom] = useState(false),
    [value, setValue] = useState(''),
    [review, setReview] = useState(''),
    [busy, setBusy] = useState(false),
    [sent, setSent] = useState(''),
    [error, setError] = useState('');
  const data = finance.data,
    s = summary.data;
  const [key,setKey]=useState('');
  const simulated=s?.environment==='simulated';
  const available =
    s && simulated ? s.eligibleMinor : '0';
  const amount =
    custom && /^[0-9]{1,13}(\.[0-9]{1,2})?$/.test(value)
      ? (
          BigInt(value.split('.')[0]) * BigInt(100) +
          BigInt((value.split('.')[1] ?? '').padEnd(2, '0'))
        ).toString()
      : custom
        ? '0'
        : available;
  async function request() {
    setBusy(true);
    setError('');
    try {
      if(simulated && review!=='bank'){
        const receipt=await platform<{amountMinor:string;id:string}>(root+'/simulated-payouts',{requestKey:key,amountMinor:review});
        setSent(tr("Simulated payout completed · {amount} · {reference}. No real funds moved.", { amount: money(receipt.amountMinor), reference: receipt.id.slice(-8) }));
        setReview('');
        setValue('');
        finance.reload();
        summary.reload();
        return;
      }
      await platform(root + '/support', {
        title:'Settlement account review',
        message:'Please review the settlement account setup.',
      });
      requests.reload();
      setSent(tr("Request sent to support for review. No transfer has been made."));
      setReview('');
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("Unable to send request."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <BusinessState
      loading={finance.loading || summary.loading}
      error={finance.error || summary.error}
      retry={() => {
        finance.reload();
        summary.reload();
      }}
    >
      {data && s && (
        <article className="brand-panel">
          <small>{tr("Eligible for payout")}</small>
          <h2>{money(available)}</h2>
          <p>
            {tr("Payable balance") + " "} {money(data.payableMinor)} {" " + tr("· Recovery debt")}{' '}
            {money(data.recoveryDebtMinor)}
          </p>
          <div className="venue-row">
            <h3>{tr("Settlement account")}</h3>
            <span>
              {simulated ? tr("Simulation account") : s.environment === 'live'
                ? s.recipient
                  ? tr("Verified recipient ✓")
                  : tr("Setup required")
                : tr("Live payouts unavailable")}
            </span>
          </div>
          <p>
            {simulated?tr("Simulation only. No bank transfer will be sent."):tr("Payout simulation is disabled. Contact support for account setup.")}
          </p>
          {sent ? (
            <><p role="status">{sent}</p><button onClick={()=>setSent('')}>{tr("Done")}</button></>
          ) : !owner ? (
            <p>{tr("Only the owner can withdraw here.")}</p>
          ) : review ? (
            <>
              <h3>
                {review === 'bank'
                  ? tr("Request bank setup or update?")
                  : tr("Simulate withdrawal of {amount}?", { amount: money(review) })}
              </h3>
              <p>
                {simulated?tr("This deducts the amount from your simulated balance. No real money moves."):tr("This sends a support request.")}
              </p>
              <button disabled={busy} onClick={() => setReview('')}>
                {tr("Cancel")}
              </button>
              <button className="venue-save" disabled={busy} onClick={request}>
                {simulated?tr("Confirm simulated payout"):tr("Confirm request")}
              </button>
            </>
          ) : (
            <>
              {!simulated && <button onClick={() => setReview('bank')}>
                {tr("Request settlement account review")}
              </button>}
              {BigInt(available) > BigInt(0) && (
                <>
                  <div className="venue-row">
                    {['Full amount', 'Enter amount'].map((label, i) => (
                      <button
                        key={tr(label)}
                        aria-pressed={custom === !!i}
                        onClick={() => setCustom(!!i)}
                      >
                        {tr(label)}
                      </button>
                    ))}
                  </div>
                  {custom && (
                    <label>
                      {tr("Requested amount (₦)")}
                      <input
                        inputMode="decimal"
                        value={value}
                        onChange={(e) => setValue(e.target.value)}
                      />
                    </label>
                  )}
                  <button
                    className="venue-save"
                    disabled={
                      BigInt(amount) <= BigInt(0) ||
                      BigInt(amount) > BigInt(available)
                    }
                    onClick={() => {setKey(requestKey());setReview(amount)}}
                  >
                    {tr("Continue")}
                  </button>
                </>
              )}
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <details>
            <summary>{tr("How settlements work")}</summary>
            <p>
              {tr("Fulfilled orders, completed visits and events are subject to settlement delays, refunds, fees, disputes and recovery debt.")}
            </p>
          </details>
          {owner && (
            <details>
              <summary>{tr("Recent review requests")}</summary>
              <BusinessState
                loading={requests.loading}
                error={requests.error}
                retry={requests.reload}
              >
                {requests.data?.data.items
                  .filter((row) =>
                    ['Settlement account review', 'Payout review'].includes(
                      row.title,
                    ),
                  )
                  .map((row) => (
                    <p key={row.id}>
                      {tr(row.title)} · {row.status} ·{' '}
                      {new Date(row.created_at).toLocaleDateString(locale)}
                    </p>
                  ))}
                <p>{tr("Requests are reviewed through business support.")}</p>
              </BusinessState>
            </details>
          )}
          <h3>{tr("Recent settlements")}</h3>
          {!data.batches.length && <p>{tr("No settlements yet.")}</p>}
          {data.batches.map((b) => (
            <p key={b.id}>
              {b.status} · {money(b.amountMinor)}
            </p>
          ))}
          <details>
            <summary>{tr("Transactions")}</summary>
            {data.payments.map((p) => (
              <p key={p.id}>
                {p.id} · {p.status} · {money(p.amount_minor)} {" " + tr("· Merchant share")}{' '}
                {p.merchant_minor ? money(p.merchant_minor) : tr("Pending")}
              </p>
            ))}
          </details>
          <button
            onClick={() => {
              finance.reload();
              summary.reload();
              setReview('');
            }}
          >
            {tr("Refresh balances")}
          </button>
        </article>
      )}
    </BusinessState>
  );
}
