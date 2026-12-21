'use client';
import {CustomerAction as Action} from './CustomerUI';
import { useCustomerLanguage } from "../webapp/store/customerLanguage";
import {CustomerState as State} from './LoadingFallback';
import { useRef, useState } from 'react';
import OrderPickup from './OrderPickup';
import GlobalCartScreen from '../webapp/screens/GlobalCartScreen';
import type { NavigateFn } from '../webapp/App';
import type { CartItem } from '../webapp/store/cart';
import {money,platform,useResource} from '@faji/web-ui/client';
import type { Schema } from '@faji/web-ui/types';
type Cart = Schema<'WebCart'>;
async function savedCart(body?: { revision: number; items: Cart['items'] }) {
  return (
    await platform<{ data: Cart }>('customer/cart', body, body ? 'PUT' : 'GET')
  ).data;
}
export function AddToCart({
  id,
  quantity = 1,
  open,
}: {
  id: string;
  quantity?: number;
  open?: () => void;
}) {
  return (
    <Action
      label="Save item to cart"
      disabled={!Number.isInteger(quantity) || quantity < 1 || quantity > 100}
      run={async () => {
        const current = await savedCart(),
          existing = current.items.find((item) => item.catalogueId === id);
        if ((existing?.quantity ?? 0) + quantity > 100)
          throw Error('A cart can contain up to 100 of this item.');
        await savedCart({
          revision: current.revision,
          items: existing
            ? current.items.map((item) =>
                item.catalogueId === id
                  ? { ...item, quantity: item.quantity + quantity }
                  : item,
              )
            : [...current.items, { catalogueId: id, quantity }],
        });
      }}
      onSuccess={open}
    />
  );
}
export default function Cart({ navigate }: { navigate: NavigateFn }) {
  const { tr } = useCustomerLanguage();
  const [addresses,setAddresses]=useState<Record<string,string>>({});
  const resource = useResource<{ data: Cart }>('customer/cart'),
    [updated, setUpdated] = useState<Cart | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const data =
    updated && updated.revision >= (resource.data?.data.revision ?? 0)
      ? updated
      : resource.data?.data;
  async function change(reduce: (items: Cart['items']) => Cart['items']) {
    if (pending.current || !data) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      setUpdated(
        await savedCart({ revision: data.revision, items: reduce(data.items) }),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Cart could not be saved.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  const items: CartItem[] = (data?.items ?? []).map((line) => {
    const quote = data?.quotes.find((item) => item.id === line.catalogueId);
    const business=quote?.business_name.trim()??'';
    const branch=quote?.branch_name.trim()??'';
    const venueName=business.toLowerCase()===branch.toLowerCase()?business:[business,branch].filter(Boolean).join(' · ');
    return {
      key: line.catalogueId,
      itemId: line.catalogueId,
      venueId: quote?.branch_id ?? 'unavailable',
      venueName: venueName || tr("Unavailable item"),
      venueImage: quote?.media[0]?.url ?? '',
      name: quote?.name ?? tr("Item no longer available"),
      price: quote ? Number(quote.price_minor) / 100 : 0,
      image: quote?.media[0]?.url ?? '',
      qty: line.quantity,
    };
  });
  const mutate = (operation: (items: Cart['items']) => Cart['items']) => {
    void change(operation);
  };
  const state = {
    items,
    totalQty: items.reduce((sum, item) => sum + item.qty, 0),
    totalPrice: items.reduce((sum, item) => sum + item.price * item.qty, 0),
    addItem: (item: Omit<CartItem, 'key' | 'qty'>) =>
      mutate((lines) =>
        lines.map((line) =>
          line.catalogueId === item.itemId
            ? { ...line, quantity: Math.min(100, line.quantity + 1) }
            : line,
        ),
      ),
    removeItem: (key: string) =>
      mutate((lines) =>
        lines.flatMap((line) =>
          line.catalogueId === key
            ? line.quantity > 1
              ? [{ ...line, quantity: line.quantity - 1 }]
              : []
            : [line],
        ),
      ),
    deleteItem: (key: string) =>
      mutate((lines) => lines.filter((line) => line.catalogueId !== key)),
    clear: () => mutate(() => []),
    clearVenue: (venue: string) =>
      mutate((lines) =>
        lines.filter(
          (line) =>
            !items.some(
              (item) =>
                item.itemId === line.catalogueId && item.venueId === venue,
            ),
        ),
      ),
    venueItems: (venue: string) =>
      items.filter((item) => item.venueId === venue),
  };
  const [placed, setPlaced] = useState<Schema<'OrderDetail'>[]>([]);
  async function checkout(branchId: string) {
    if (!data || pending.current) return;
    const lines = data.quotes
      .filter((q) => q.branch_id === branchId)
      .map((q) => ({
        catalogueId: q.id,
        quantity: data.items.find((i) => i.catalogueId === q.id)!.quantity,
        expectedPriceMinor: q.price_minor,
      }));
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await platform<Schema<'OrderDetail'>>(
        'customer/cart/' + data.revision + '/orders',
        {
          branchId,
          ...(addresses[branchId]!==undefined?{deliveryAddress:addresses[branchId].trim()}:{}),
          items: lines,
          requestKey: 'cart-' + data.revision + '-' + branchId,
        },
      );
      setPlaced((old) => [result, ...old]);
      setUpdated(null);
      resource.reload();
      window.scrollTo(0, 0);
    } catch {
      setError(
        'Check your orders and refresh the cart. An item, price or cart may have changed.',
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  const branches = Array.from(new Set(data?.quotes.map((q) => q.branch_id)));
  return (
    <GlobalCartScreen
      navigate={navigate}
      connected={{
        cart: state,
        busy,
        showEmpty: !!data && !resource.loading && !resource.error && placed.length===0,
        status: (
          <>
            {placed.map((order) => (
              <div key={order.id} className="cart-receipt">
                <p role="status">
                  {tr("Order #{id} placed · {total}",{id:order.id,total:money(order.totalMinor,order.currency)})}
                </p>
                <OrderPickup total={money(order.totalMinor,order.currency)} id={order.id} status={order.status} />
              </div>
            ))}
            <State
              loading={resource.loading}
              error={error || resource.error}
              retry={() => {
                setUpdated(null);
                resource.reload();
              }}
            />
            {data && data.quotes.length < data.items.length && (
              <p role="status" className="connection-state">
                Some items are unavailable and are excluded from the displayed
                estimate. Remove them before ordering.
              </p>
            )}
          </>
        ),
        payment: (
          <div className="connected-adapter">
            <p>
              {tr("Pickup is standard. Participating branches can deliver at no extra charge. Simulated payment is available after placing your order.")}
            </p>
            {branches.map((branch) => {
              const quotes = data!.quotes.filter((q) => q.branch_id === branch);
              const total = quotes.reduce(
                (n, q) =>
                  n +
                  Number(q.price_minor) *
                    data!.items.find((i) => i.catalogueId === q.id)!.quantity,
                0,
              );
              const delivery=addresses[branch]!==undefined;
              return (
               <div className="faji-stack" key={branch}>
                {quotes[0].merchant_delivery&&<label><input type="checkbox" checked={delivery} disabled={busy} onChange={e=>{
                  const next={...addresses};if(e.target.checked)next[branch]='';else delete next[branch];setAddresses(next);
                }}/>{tr("Delivery by {branch}",{branch:quotes[0].branch_name})}</label>}
                {delivery&&<label>{tr("Delivery address")}<textarea maxLength={300} value={addresses[branch]} disabled={busy} onChange={e=>setAddresses({...addresses,[branch]:e.target.value})}/></label>}
                <button
                  className="faji-primary"
                  disabled={
                    busy ||
                    (delivery&&(!quotes[0].merchant_delivery||addresses[branch].trim().length<8))||
                    !data?.checkoutEnabled ||
                    !Number.isSafeInteger(total) ||
                    quotes.some((q) => q.currency !== quotes[0].currency)
                  }
                  onClick={() => void checkout(branch)}
                >
                  {tr("Place order · {branch} · {total}",{branch:quotes[0].branch_name,total:money(total,quotes[0].currency)})}
                </button>
               </div>
              );
            })}
          </div>
        ),
      }}
    />
  );
}
