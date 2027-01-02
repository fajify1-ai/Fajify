import { useBusinessLanguage } from './businessLanguage';
import { useEffect, useRef, useState } from 'react';
import { platform } from '@faji/web-ui/client';
import { useScoped } from './workspace';
import { BusinessState } from './BusinessLoading';
const options = [
  [
    'Branches',
    'Manage branches',
    'M2 21h20M5 21V3l9 3v15m0-11h6v11M9 8v1m0 4v1',
  ],
  [
    'Profile',
    'Business profile',
    'M3 10l3-6h12l3 6H3m2 2v8h14v-8M10 20v-6h4v6',
  ],
  [
    'Verification',
    'Business verification',
    'M12 2l8 4v6q0 6-8 10-8-4-8-10V6z M8 12l3 3 5-6',
  ],
  [
    'Location',
    'Location & contact',
    'M12 22S4 15 4 10a8 8 0 1 1 16 0c0 5-8 12-8 12z M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  ],
  [
    'Hours',
    'Operating hours',
    'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  ],
  [
    'Staff',
    'Staff & permissions',
    'M3 20v-2a6 5 0 0 1 12 0v2 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 4q6 3 0 6m0 4q5 0 5 6',
  ],
  ['Gallery', 'Photos & Gallery', 'M3 3h18v18H3zM3 17l6-6 5 5 3-3 4 4M16 7v2'],
  ['Orders','Orders','M5 3h14v18l-3-2-4 2-4-2-3 2zM8 8h8M8 12h8'],
  ['Events','Events','M3 6h18v12H3zM12 6v12'],
  ['Services','Services','M5 4h14v16H5zM8 8h8M8 12h8'],
  ['Reports','Reports','M4 20h16M7 17v-6M12 17V4M17 17v-9'],
  ['Packages','Packages','M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10'],
  ['Finance', 'Bank and payout', 'M3 6v13h18V7H3q0-3 3-3h12M21 11h-6v4h6'],

] as const;
function refreshPortfolio() {
  history.replaceState(
    null,
    '',
    location.pathname + location.search + '#business-management',
  );
  location.reload();
}
export function BusinessOptions({
  id,
  name,
  owner,
  manage,
  branch,
  ticketing=false,
  open,
}: {
  id: string;
  name: string;
  owner: boolean;
  manage: boolean;
  branch: boolean;
  ticketing?:boolean;
  open: (tab: (typeof options)[number][0]) => void;
}) {
  const { tr } = useBusinessLanguage();
  const modal = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function remove() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await platform('business/onboarding/' + id + '/delete', {
        confirmed: true,
      });
      refreshPortfolio();
    } catch {
      setError(tr("Could not delete this business. Refresh and try again."));
      setBusy(false);
    }
  }
  return (
    <section className="business-options">
      <p>{name}</p>
      {manage && !branch && (
        <p>
          {tr("Create or activate a branch in Manage branches to edit branch settings.")}
        </p>
      )}
      <div>
        {options.map(([tab, label, path]) => {
          if (!manage && tab !== 'Branches') return null;
          return (
            <button
              key={tab}
              disabled={
                (!branch &&
                  ['Profile', 'Hours', 'Gallery', 'Location'].includes(tab))
              }
              onClick={() => open(tab)}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d={path} />
              </svg>
              {tr(ticketing&&tab==='Location'?'Contact details':label)}
              <span aria-hidden="true">›</span>
            </button>
          );
        })}
      </div>
      {owner && (
        <>
          <button className="danger" onClick={() => modal.current?.showModal()}>
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M3 6h18M9 6V3h6v3M5 6l2 15h10l2-15M10 10v7m4-7v7" />
            </svg>
            {tr("Delete business")}
          </button>
          <dialog
            ref={modal}
            aria-labelledby="delete-title"
            onCancel={(e) => {
              if (busy) e.preventDefault();
            }}
          >
            <h2 id="delete-title">{tr("Delete {name}?", { name })}</h2>
            <p>
              {tr("All branches will go inactive immediately. Customers and staff will lose access. You can restore this business from Business Management within 30 days.")}
            </p>
            {error && <p role="alert">{error}</p>}
            <button disabled={busy} onClick={() => modal.current?.close()}>
              {tr("Cancel")}
            </button>
            <button className="danger" disabled={busy} onClick={remove}>
              {busy ? tr("Deleting…") : tr("Confirm deletion")}
            </button>
          </dialog>
        </>
      )}
    </section>
  );
}
type Entry = { id: string; name: string; dueAt: string; serverTime: string };
export function Recoverable({ version }: { version: number }) {
  const { tr, locale } = useBusinessLanguage();
  const list = useScoped<Entry[]>(
    'business/onboarding/portfolio/recoverable',
    version,
  );
  const [busy, setBusy] = useState(''),
    [error, setError] = useState('');
  const [elapsed, tick] = useState(0);
  useEffect(() => {
    tick(0);
    if (!list.data?.length) return;
    const start = Date.now();
    const update = () => tick(Date.now() - start);
    const timer = setInterval(update, 1000);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [list.data]);
  async function restore(id: string) {
    setBusy(id);
    setError('');
    try {
      await platform('business/onboarding/' + id + '/restore', {
        confirmed: true,
      });
      refreshPortfolio();
    } catch {
      setError(tr("Unable to restore. Check the recovery deadline and try again."));
      setBusy('');
      list.reload();
    }
  }
  return (
    <BusinessState error={list.error} retry={list.reload}>
      {list.data?.map((row) => {
        const left =
          Date.parse(row.dueAt) - Date.parse(row.serverTime) - elapsed;
        if (left <= 0) return null;
        const minutes = Math.ceil(left / 60000);
        return (
          <article className="inactive-business" key={row.id}>
            <strong>{row.name}</strong>
            <p>
              {tr("Inactive · {days}d {hours}h {minutes}m left", { days: Math.floor(minutes / 1440), hours: Math.floor(minutes / 60) % 24, minutes: minutes % 60 })}
            </p>
            <small>
              {tr("Restore before {date}", { date: new Date(row.dueAt).toLocaleString(locale) })}
            </small>
            <button disabled={!!busy} onClick={() => restore(row.id)}>
              {busy === row.id ? tr("Restoring…") : tr("Restore")}
            </button>
          </article>
        );
      })}
      {error && <p role="alert">{error}</p>}
    </BusinessState>
  );
}
