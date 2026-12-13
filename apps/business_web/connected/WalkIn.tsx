'use client';
import { useRef, useState } from 'react';
import { money, platform, requestKey } from '@faji/web-ui/client';
import type { MerchantRow } from '@faji/web-ui/types';

export default function WalkIn({
  branch,
  items,
  done,
}: {
  branch: string;
  items: MerchantRow[];
  done: (id: string) => void;
}) {
  const products = items.filter(
    (i) => i.published && i.active && i.kind === 'product',
  );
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
        className="menu-save"
        disabled={busy}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? 'Close' : '+ Add order'}
      </button>
      {open && (
        <form
          className="order-card"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <h2>Walk-in order</h2>
          <p>
            For customers at this branch. This creates an order without charging
            a customer account.
          </p>
          {!products.length && <p>Publish a product in Menu first.</p>}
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
          {error && <p role="alert">{error}</p>}
          {products.length > 0 && (
            <button
              className="menu-save"
              disabled={
                busy ||
                !lines.length ||
                lines.length > 100 ||
                !Number.isSafeInteger(total) ||
                lines.some((p) => p.currency !== lines[0].currency)
              }
            >
              {busy
                ? 'Saving…'
                : 'Create order · ' + money(total, lines[0]?.currency)}
            </button>
          )}
        </form>
      )}
    </div>
  );
}
