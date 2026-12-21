'use client';
import { useEffect, useRef, useState } from 'react';
import { money, platform } from '@faji/web-ui/client';
import type { MerchantRow } from '@faji/web-ui/types';
import { useBusinessLanguage } from './businessLanguage';

export function paymentLabel(row:{payment_state?:string|null;total_minor?:string}, historical = false){
 switch(row.payment_state){
  case 'simulated_paid':return 'Paid in simulation · No cash due';
  case 'paid':return 'Payment confirmed';
  case 'pending':return historical ? 'Payment pending' : 'Payment pending · Wait for confirmation';
  case 'failed':case 'cancelled':return historical ? 'Payment unsuccessful' : 'Payment unsuccessful · Retry before pickup';
  case null:return row.total_minor==='0' ? 'No payment due' : historical ? 'No online payment' : 'No online payment · Confirm collection before handoff';
  default:return historical ? 'Payment unknown' : 'Payment unknown · Check before handoff';
 }
}
type Ready = MerchantRow & { delivery?:boolean; payment_state?:string|null; items?: { name: string; quantity: number }[] };

export function Camera({ result, label='Scan customer pickup QR' }: { label?:string; result: (value: string) => void }) {
  const { tr } = useBusinessLanguage();
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const element = video.current!;
    let stopped = false,
      stream: MediaStream | undefined,
      timer: ReturnType<typeof setTimeout>;
    const stop = () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
      element.srcObject = null;
    };
    async function scan() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Error();
        const { default: decode } = await import('jsqr');
        if (stopped) return;
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) throw Error();
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (stopped) {
          stop();
          return;
        }
        element.srcObject = stream;
        await element.play();
        const frame = () => {
          if (stopped) return;
          try {
            const scale = Math.min(
              1,
              800 / Math.max(element.videoWidth, element.videoHeight),
            );
            canvas.width = Math.round(element.videoWidth * scale);
            canvas.height = Math.round(element.videoHeight * scale);
            ctx.drawImage(element, 0, 0, canvas.width, canvas.height);
            const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const qr = decode(image.data, image.width, image.height, {
              inversionAttempts: 'dontInvert',
            });
            if (qr) {
              stop();
              result(qr.data);
              return;
            }
            timer = setTimeout(frame, 250);
          } catch {
            if (!stopped) {
              stop();
              setError('Could not scan. Enter the code below.');
            }
          }
        };
        frame();
      } catch {
        if (!stopped) {
          stop();
          setError('Camera or QR reading unavailable. Enter the code below.');
        }
      }
    }
    void scan();
    return stop;
  }, [result]);
  return error ? (
    <p role="alert">{tr(error)}</p>
  ) : (
    <video ref={video} muted playsInline aria-label={tr(label)} />
  );
}

export default function PickupVerifier({
  branch,
  orders,
  initial,
  close,
  done,
}: {
  branch: string;
  orders: Ready[];
  initial: string;
  close: () => void;
  done: (id: string) => void;
}) {
  const { tr } = useBusinessLanguage();
  const [id, setId] = useState(initial),
    [code, setCode] = useState(''),
    [error, setError] = useState('');
  const [camera, setCamera] = useState(false),
    [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const order = orders.find((o) => o.id === id);
  const [scan, setScan] = useState('');
  useEffect(() => {
    if (!scan) return;
    const match = /^FAJI-ORDER:1:([a-f0-9-]{36}):([A-F0-9]{16})$/.exec(scan);
    setCamera(false);
    setScan('');
    setCode('');
    if (
      !match ||
      !orders.some((o) => o.id === match[1]) ||
      (initial && initial !== match[1])
    ) {
      setError('This QR does not match a ready order here.');
      return;
    }
    setError('');
    setId(match[1]);
    setCode(match[2]);
  }, [scan, orders, initial]);
  async function submit() {
    if (!order || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    setCamera(false);
    try {
      const receipt = await platform<{ id: string; status: string }>(
        branch + '/orders/' + id + '/pickup',
        { code },
      );
      if (receipt.id !== id || receipt.status !== 'fulfilled')
        throw Error('Unable to confirm pickup. Refresh orders.');
      done(id);
    } catch (e) {
      setCode('');
      setError(
        e instanceof Error
          ? e.message
          : 'Verification failed. Refresh orders before retrying.',
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <form
      className={'order-card pickup-verifier'+(!orders.length?' pickup-empty':'')}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="order-heading">
        {!orders.length&&<span className="pickup-clock" aria-hidden="true"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></span>}
        <h2>{tr(orders.length?(order?.delivery?'Verify delivery':'Verify pickup'):'No pickups ready')}</h2>
        <button disabled={busy} type="button" onClick={close} aria-label={tr('Close pickup verification')}>
          {orders.length?tr('Close'):'×'}
        </button>
      </div>
      {!orders.length ? (
        <p role="status">
          {tr('Mark an order ready first. Then scan the customer’s QR code or enter their pickup code.')}
        </p>
      ) : (
        <>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setCamera(!camera);
              setError('');
              setCode('');
            }}
          >
            {tr(camera ? 'Stop camera' : 'Scan customer QR')}
          </button>
          {camera && <Camera result={setScan} />}
          <label>
            {tr('Ready order')}
            <select
              disabled={busy || (!!initial && !!order)}
              value={id}
              required
              onChange={(e) => {
                setId(e.target.value);
                setCode('');
                setError('');
              }}
            >
              <option value="">{tr('Select an order')}</option>
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  #{o.id.slice(-8)} · {money(o.total_minor ?? '0', o.currency)}
                </option>
              ))}
            </select>
          </label>
          {order && (
            <div>
              <strong>
                {order.items
                  ?.map((i) => i.quantity + ' × ' + i.name)
                  .join(', ')}
              </strong>
              <p>{tr('Order #{id}',{id:order.id})}</p>
            </div>
          )}
          <label>
            {tr(order?.delivery?'Delivery code':'Customer pickup code')}
            <input
              required
              disabled={busy}
              autoComplete="off"
              spellCheck={false}
              placeholder={tr('16 characters')}
              value={code}
              onChange={(e) =>
                setCode(
                  e.target.value
                    .toUpperCase()
                    .replace(/[\s-]/g, '')
                    .slice(0, 16),
                )
              }
            />
          </label>
          <p role="status">{order && tr(paymentLabel(order))}</p>
          <p>{tr('Confirming handoff completes the order.')}</p>
          <button
            className="faji-primary"
            disabled={!order || busy || !/^[A-F0-9]{16}$/.test(code)}
          >
            {tr(busy ? 'Verifying…' : 'Verify and complete')}
          </button>
        </>
      )}
      {error && <p role="alert">{tr(error)}</p>}
    </form>
  );
}
