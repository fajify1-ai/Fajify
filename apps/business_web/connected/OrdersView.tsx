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
const emptyByFilter:Record<string,string>={Active:'No active orders.',New:'No new orders.',Preparing:'No preparing orders.',Ready:'No ready orders.',Completed:'No completed orders.',Cancelled:'No cancelled orders.'};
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
  highlighted=false,
}: {
  verify: () => void;
  highlighted?:boolean;
  order: Order;
  branch: string;
  reload: () => void;
  canTransact: boolean;
}) {
  const { tr, locale } = useBusinessLanguage();
  const [open, setOpen] = useState(highlighted),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const lock = useRef(false),
    status = order.status ?? '',
    action = canTransact ? next[status] : undefined;
  const paymentBlocked=waitsForOrderPayment(order.payment_state);
  const terminal=status==='fulfilled'||status==='cancelled';
  const showPaymentBlock=paymentBlocked&&!terminal;
  const paymentNoteId='order-payment-'+order.id;
  const title = order.items?.map((i) => i.name).join(' + ') || tr('Order');
  const minutes = Math.max(0, Math.floor((Date.now()-Date.parse(order.created_at??''))/60000));
  const date = order.created_at
    ? new Intl.DateTimeFormat(locale, {
        timeZone: 'Africa/Lagos',
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(order.created_at))
    : tr('Time unavailable');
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
    <article className={'order-card is-' + status} data-notification-order={highlighted||undefined}>
      <div className="order-heading">
        <div>
          <h2>{title}</h2>
          <p>{order.walk_in_name && order.walk_in_name+' · '}<time dateTime={order.created_at} title={date}>{minutes<1?tr("Just now"):minutes<60?tr('{count} min ago',{count:minutes}):minutes<1440?tr('{count} hr ago',{count:Math.floor(minutes/60)}):date}</time></p>
          <small>ORD#{order.id.slice(0,12)}</small>
        </div>
        <span className="order-status">{tr(labels[status] ?? 'Unknown')}</span>
      </div>
      {order.delivery&&<p><strong>{tr("Branch delivery")}</strong> {order.delivery_address}</p>}
      {showPaymentBlock&&<p id={paymentNoteId} className="order-payment-note">{tr(paymentLabel(order))}</p>}
      <div className="order-footer">
        <strong>
          {order.total_minor != null
            ? money(order.total_minor, order.currency).replace(/\.00$/, '')
            : tr("Amount unavailable")}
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
              {order.pickup_verified_at ? order.delivery?tr("Delivery verified ✓"):tr("Pickup verified ✓") : tr("Completed ✓")}
            </span>
          )}
        </div>
      </div>
      {open && (
        <div className="order-details">
          {!showPaymentBlock&&<p>{tr(paymentLabel(order, terminal))}</p>}
          <p>{tr('Order reference: {id}',{id:order.id})}</p>
          <p>{tr('Placed: {date}',{date})}</p>
          {order.items?.length ? (
            <ul>
              {order.items.map((item, i) => (
                <li key={i}>
                  {item.quantity} × {item.name} ·{' '}
                  {money(item.unit_price_minor, order.currency)} {tr("each")}
                </li>
              ))}
            </ul>
          ) : (
            <p>{tr("Item details unavailable.")}</p>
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
      {error && <p role="alert">{tr(error)}</p>}
    </article>
  );
}
export default function OrdersView({
  catalogue = [],
  branch,
  resource,
  canTransact,
  initialOrderId,initialOrderStatus,
}: {
  branch: string;
  canTransact: boolean;
  catalogue?: MerchantRow[];
  resource: ReturnType<typeof useResource<Order[]>>;
  initialOrderId?: string; initialOrderStatus?:string;
}) {
  const { tr } = useBusinessLanguage();
  const [filter, setFilter] = useState(initialOrderStatus==='fulfilled'?'Completed':initialOrderStatus==='cancelled'?'Cancelled':'Active');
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
  const scrolledTarget=useRef<string|null>(null);
  useEffect(()=>{if(initialOrderId&&resource.data&&scrolledTarget.current!==initialOrderId){const target=document.querySelector('[data-notification-order=true]');if(target){target.scrollIntoView({block:'center'});scrolledTarget.current=initialOrderId;}}},[initialOrderId,resource.data]);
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
          {tr('Walk-in order #{id} created',{id:created})}
        </p>
      )}
      {!canTransact && (
        <p role="status">{tr("Order actions require business approval.")}</p>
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
            {tr('Pickup verified · Order #{id} completed',{id:receipt})}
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
        <p>{tr("Select a branch to view orders.")}</p>
      ) : (
        <BusinessState
          loading={resource.loading || (!resource.data && !resource.error)}
          error={resource.error}
          retry={resource.reload}
        >
          <div
            className="order-filters"
            role="group"
            aria-label={tr("Filter orders")}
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
            <OrderCard key={order.id} highlighted={order.id===initialOrderId}
              verify={() => {
                setReceipt('');
                setVerify(order.id);
              }}
              order={order}
              branch={branch}
              reload={resource.reload}
              canTransact={canTransact}
            />
          ))}
          {!visible.length && (
            <p className="order-empty">{tr(emptyByFilter[filter]??'No active orders.')}</p>
          )}
        </BusinessState>
      )}
    </section>
  );
}
