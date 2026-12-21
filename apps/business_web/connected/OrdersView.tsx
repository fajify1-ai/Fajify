'use client';
import { useBusinessLanguage } from './businessLanguage';
import WalkIn from './WalkIn';
import PickupVerifier, { paymentLabel } from './PickupVerifier';
import { useRef, useState, useEffect } from 'react';
import { money, platform, useResource } from '@faji/web-ui/client';
import type { MerchantRow } from '@faji/web-ui/types';
import { BusinessState } from './BusinessLoading';
const filters = [
  ['Active', ['placed', 'accepted', 'preparing', 'ready']],
  ['New', ['placed']],
  ['Preparing', ['accepted', 'preparing']],
  ['Ready', ['ready']],
  ['Completed', ['fulfilled']],
  ['Cancelled', ['cancelled']],
] as const;
const labels: Record<string, string> = {
  placed: 'New',
  accepted: 'Accepted',
  preparing: 'Preparing',
  ready: 'Ready',
  fulfilled: 'Done',
  cancelled: 'Cancelled',
};
const next: Record<string, [string, string]> = {
  placed: ['accepted', 'Accept'],
  accepted: ['preparing', 'Start preparing'],
  preparing: ['ready', 'Mark Ready'],
  ready: ['fulfilled', 'Complete'],
};
/** The server represents required-but-not-started payment as pending; null is an exempt order. */
export function waitsForOrderPayment(state?: string | null) {
  return state === 'pending' || state === 'failed' || state === 'cancelled';
}
type Order = MerchantRow & {
  walk_in_name?:string|null;
  delivery?:boolean;delivery_address?:string;
  payment_state?:string|null;
  pickup_required?: boolean;
  pickup_verified_at?: string;
  items?: { name: string; quantity: number; unit_price_minor: string }[];
};
function OrderCard({
  order,
  branch,
  reload,
  canTransact,
  verify,
}: {
  verify: () => void;
  order: Order;
  branch: string;
  reload: () => void;
  canTransact: boolean;
}) {
  const { tr } = useBusinessLanguage();
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const lock = useRef(false),
    status = order.status ?? '',
    action = canTransact ? next[status] : undefined;
  const paymentBlocked=waitsForOrderPayment(order.payment_state);
  const terminal=status==='fulfilled'||status==='cancelled';
  const showPaymentBlock=paymentBlocked&&!terminal;
  const paymentNoteId='order-payment-'+order.id;
  const title = order.items?.map((i) => i.name).join(' + ') || 'Order';
  const minutes = Math.max(0, Math.floor((Date.now()-Date.parse(order.created_at??''))/60000));
  const date = order.created_at
    ? new Intl.DateTimeFormat('en-NG', {
        timeZone: 'Africa/Lagos',
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(order.created_at))
    : 'Time unavailable';
  async function update(to: string) {
    if (lock.current || (paymentBlocked&&to!=='cancelled')) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await platform(
        `${branch}/orders/${order.id}/status`,
        { status: to },
        'PATCH',
      );
      reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to update order.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <article className={'order-card is-' + status}>
      <div className="order-heading">
        <div>
          <h2>{title}</h2>
          <p>{order.walk_in_name && order.walk_in_name+' · '}<time dateTime={order.created_at} title={date}>{minutes<1?'Just now':minutes<60?minutes+' min ago':minutes<1440?Math.floor(minutes/60)+' hr ago':date}</time></p>
          <small>ORD#{order.id.slice(0,12)}</small>
        </div>
        <span className="order-status">{tr(labels[status] ?? 'Unknown')}</span>
      </div>
      {order.delivery&&<p><strong>Branch delivery</strong> {order.delivery_address}</p>}
      {showPaymentBlock&&<p id={paymentNoteId} className="order-payment-note">{tr(paymentLabel(order))}</p>}
      <div className="order-footer">
        <strong>
          {order.total_minor != null
            ? money(order.total_minor, order.currency).replace(/\.00$/, '')
            : 'Amount unavailable'}
        </strong>
        <div className="order-actions">
          <button aria-expanded={open} onClick={() => setOpen(!open)}>
            {tr(open ? 'Hide details' : 'View details')}
          </button>
          {action && (
            <button
              className="order-primary"
              disabled={busy||paymentBlocked}
              aria-describedby={showPaymentBlock?paymentNoteId:undefined}
              onClick={() =>
                status === 'ready' && order.pickup_required
                  ? verify()
                  : update(action[0])
              }
            >
              {busy
                ? tr('Updating…')
                : status === 'ready' && order.pickup_required
                  ? tr(order.delivery?'Verify delivery':'Verify pickup')
                  : tr(action[1])}
            </button>
          )}
          {status === 'fulfilled' && (
            <span className="order-completed">
              {order.pickup_verified_at ? order.delivery?'Delivery verified ✓':'Pickup verified ✓' : 'Completed ✓'}
            </span>
          )}
        </div>
      </div>
      {open && (
        <div className="order-details">
          {!showPaymentBlock&&<p>{tr(paymentLabel(order, terminal))}</p>}
          <p>Order reference: {order.id}</p>
          <p>Placed: {date}</p>
          {order.items?.length ? (
            <ul>
              {order.items.map((item, i) => (
                <li key={i}>
                  {item.quantity} × {item.name} ·{' '}
                  {money(item.unit_price_minor, order.currency)} each
                </li>
              ))}
            </ul>
          ) : (
            <p>Item details unavailable.</p>
          )}
          {action && (
            <button
              disabled={busy}
              onClick={() => {
                if (window.confirm(tr('Cancel this order?')))
                  void update('cancelled');
              }}
            >
              {tr('Cancel order')}
            </button>
          )}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </article>
  );
}
export default function OrdersView({
  catalogue = [],
  branch,
  resource,
  canTransact,
}: {
  branch: string;
  canTransact: boolean;
  catalogue?: MerchantRow[];
  resource: ReturnType<typeof useResource<Order[]>>;
}) {
  const { tr } = useBusinessLanguage();
  const [filter, setFilter] = useState('Active');
  const [verify, setVerify] = useState<string | null>(null);
  const [receipt, setReceipt] = useState('');
  const [created, setCreated] = useState('');
  const { reload } = resource;
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!branch) return;
    const refresh = () => {
      if (!document.hidden) reload();
    };
    refresh();
    const timer = setInterval(refresh, 20000);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [branch, reload]);
  useEffect(() => {
    if (verify !== null || receipt)
      panel.current?.scrollIntoView({ block: 'center' });
  }, [verify, receipt]);
  const rows = resource.data ?? [];
  const matches = (row: Order, states: readonly string[]) =>
    states.includes(row.status ?? '');
  const visible = rows.filter((row) =>
    matches(row, filters.find((f) => f[0] === filter)?.[1] ?? []),
  );
  return (
    <section className="orders-page">
      {canTransact && branch && (
        <WalkIn
          branch={branch}
          items={catalogue}
          done={(id) => {
            setCreated(id);
            setReceipt('');
            setVerify(null);
            setFilter('Active');
            reload();
          }}
        />
      )}
      {created && (
        <p role="status" className="order-card">
          Walk-in order #{created} created
        </p>
      )}
      {!canTransact && (
        <p role="status">Order actions require business approval.</p>
      )}
      <button
        className="order-verify"
        disabled={!canTransact || !branch}
        onClick={() => {
          setReceipt('');
          setVerify(verify === null ? '' : null);
        }}
        aria-expanded={verify !== null}
      >
        <svg
          viewBox="0 0 24 24"
          width="14"
          height="14"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <rect x="3" y="3" width="6" height="6" />
          <rect x="15" y="3" width="6" height="6" />
          <rect x="3" y="15" width="6" height="6" />
          <path d="M15 21v-6h6v6" />
        </svg>
        {tr('Scan QR to Verify Order Recipient')}
      </button>
      <div ref={panel} hidden={verify === null && !receipt}>
        {receipt && (
          <p role="status" className="order-card">
            Pickup verified · Order #{receipt} completed
          </p>
        )}
        {verify !== null && canTransact && branch && (
          <PickupVerifier
            key={verify}
            branch={branch}
            orders={rows.filter(
              (row) => row.status === 'ready' && row.pickup_required && !waitsForOrderPayment(row.payment_state),
            )}
            initial={verify}
            close={() => setVerify(null)}
            done={(id) => {
              setReceipt(id);
              setVerify(null);
              reload();
            }}
          />
        )}
      </div>
      {!branch ? (
        <p>Select a branch to view orders.</p>
      ) : (
        <BusinessState
          loading={resource.loading || (!resource.data && !resource.error)}
          error={resource.error}
          retry={resource.reload}
        >
          <div
            className="order-filters"
            role="group"
            aria-label="Filter orders"
          >
            {filters.map(([name, states]) => (
              <button
                key={name}
                aria-pressed={filter === name}
                onClick={event => {setFilter(name);event.currentTarget.scrollIntoView({block:'nearest',inline:'nearest'});}}
              >
                {tr(name)} {rows.filter((row) => matches(row, states)).length}
              </button>
            ))}
          </div>
          {visible.map((order) => (
            <OrderCard
              verify={() => {
                setReceipt('');
                setVerify(order.id);
              }}
              key={order.id}
              order={order}
              branch={branch}
              reload={resource.reload}
              canTransact={canTransact}
            />
          ))}
          {!visible.length && (
            <p className="order-empty">No {filter.toLowerCase()} orders.</p>
          )}
        </BusinessState>
      )}
    </section>
  );
}
