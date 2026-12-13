'use client';
import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { platform } from '@faji/web-ui/client';

type Pickup = { code: string; expiresAt: string };
export default function OrderPickup({
  id,
  status,
}: {
  id: string;
  status: string;
}) {
  const [state, setState] = useState(status);
  const [proof, setProof] = useState<Pickup>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (state === 'fulfilled' || state === 'cancelled') return;
    let live = true;
    async function check() {
      if (document.hidden) return;
      try {
        const order = await platform<{ status: string }>(
          'customer/orders/' + id,
        );
        if (live) {
          setState(order.status);
          setError((previous)=>previous.startsWith('Could not refresh')?'':previous);
        }
      } catch {
        if (live) setError('Could not refresh this order. Reopen it to retry.');
      }
    }
    void check();
    const timer = setInterval(check, 15000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [id, state]);
  useEffect(() => {
    if (!proof) return;
    const timer = setTimeout(
      () => setExpired(true),
      Math.max(0, Date.parse(proof.expiresAt) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [proof]);
  async function issue() {
    setBusy(true);
    setProof(undefined);
    setError('');
    setExpired(false);
    try {
      setProof(
        await platform<Pickup>('customer/orders/' + id + '/pickup-code', {}),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not get a pickup code.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="customer-pickup" aria-label="Order pickup">
      <h3 aria-live="polite">
        {state === 'fulfilled'
          ? 'Order collected'
          : state === 'cancelled'
            ? 'Order cancelled'
            : state === 'ready'
              ? 'Ready for pickup'
              : 'Order ' + state}
      </h3>
      {state === 'ready' ? (
        <>
          <p>
            Show this code to staff only when collecting your order. A new code
            replaces the previous one.
          </p>
          {proof && !expired && (
            <>
              <QRCodeSVG
                value={'FAJI-ORDER:1:' + id + ':' + proof.code}
                size={196}
                marginSize={4}
              />
              <strong>{proof.code.match(/.{4}/g)?.join(' ')}</strong>
              <small>
                Expires at {new Date(proof.expiresAt).toLocaleTimeString()}
              </small>
            </>
          )}
          {expired && <p role="status">Code expired. Request a new one.</p>}
          <button className="faji-primary" disabled={busy} onClick={issue}>
            {busy
              ? 'Getting code…'
              : proof
                ? 'Get new pickup code'
                : 'Show pickup code'}
          </button>
        </>
      ) : (
        state !== 'cancelled' &&
        state !== 'fulfilled' && (
          <p>Your pickup code will be available when the order is ready.</p>
        )
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
