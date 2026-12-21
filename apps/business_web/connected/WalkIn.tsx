'use client';
import { useRef, useState } from 'react';
import { money, platform, requestKey } from '@faji/web-ui/client';
import type { MerchantRow } from '@faji/web-ui/types';
import { useBusinessLanguage } from './businessLanguage';

export default function WalkIn({
  branch,
  items,
  done,
}: {
  branch: string;
  items: MerchantRow[];
  done: (id: string) => void;
}) {
  const { tr, locale } = useBusinessLanguage();
  const products = items.filter(
    (i) => i.published && i.active && i.kind === 'product',
  );
  const [customer,setCustomer]=useState('');
  const [open, setOpen] = useState(false),
    [counts, setCounts] = useState<Record<string, number>>({}),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const key = useRef(''),
    lock = useRef(false);
  const lines = products.filter((p) => counts[p.id] > 0);
  const total = lines.reduce(
    (sum, p) => sum + counts[p.id] * Number(p.price_minor),
    0,
  );
  async function save() {
    if (!lines.length || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    key.current ||= requestKey();
    try {
      const result = await platform<{ id: string }>(branch + '/orders', {
        ...(customer.trim()?{customerName:customer.trim()}:{}),
        customerSubject: 'walk-in:' + key.current,
        requestKey: key.current,
        items: lines.map((p) => ({
          catalogueId: p.id,
          quantity: counts[p.id],
        })),
      });
      done(result.id);
      setOpen(false);
      setCounts({});
      setCustomer('');
      key.current = '';
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create order.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="counter-sale">
      <button
        className="manual-toggle"
        disabled={busy}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {tr('Add order manually')} <span aria-hidden="true">{open?'−':'+'}</span>
      </button>
      {open && (
        <form
          className="order-card"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <p>{tr("Log a walk-in or phone order and track it here. This doesn’t collect payment.")}</p>
          <label>{tr("Customer name (optional)")}
            <input maxLength={100} value={customer} disabled={busy} onChange={e=>{key.current='';setCustomer(e.target.value);}}/>
          </label>
          <div>{tr("Items and quantities")}
           <details className="manual-items">
            <summary>{lines.length?lines.map(p=>counts[p.id]+' × '+p.name).join(', '):tr("e.g. 2 × Jollof Rice")}</summary>
            {!products.length && <p>{tr("Publish a product in Menu first.")}</p>}
          {products.map((p) => (
            <label key={p.id}>
              <span>
                {p.name}
                <small>{money(p.price_minor ?? 0, p.currency)}</small>
              </span>
              <input
                type="number"
                min={0}
                max={100}
                disabled={busy}
                placeholder="0"
                value={counts[p.id] || ''}
                onChange={(e) => {
                  key.current = '';
                  setCounts({ ...counts, [p.id]: Number(e.target.value) });
                }}
              />
            </label>
          ))}
           </details>
          </div>
          <label>{tr("Order total (₦)")}
            <input readOnly value={lines.length?(total/100).toLocaleString(locale,{maximumFractionDigits:2}):''}/>
          </label>
          {error && <p role="alert">{tr(error)}</p>}
          {products.length > 0 && (
            <button
              className="manual-submit"
              disabled={
                busy ||
                !lines.length ||
                lines.length > 100 ||
                !Number.isSafeInteger(total) ||
                lines.some((p) => p.currency !== lines[0].currency)
              }
            >
              {busy
                ? tr("Saving…")
                : tr("Add order")}
            </button>
          )}
        </form>
      )}
    </div>
  );
}
