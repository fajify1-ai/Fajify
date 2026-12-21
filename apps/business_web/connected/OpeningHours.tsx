import { useBusinessLanguage } from './businessLanguage';
import { useState } from 'react';
import { platform } from '@faji/web-ui/client';
import { useScoped } from './workspace';
import { BusinessState } from './BusinessLoading';
const days = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
const format = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, '0') +
  ':' +
  String(n % 60).padStart(2, '0');
const minutes = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3));
type Row = { weekday: number; opens_minute: number; closes_minute: number };
export function OpeningHours({ branch }: { branch: string }) {
  const { tr, code } = useBusinessLanguage();
  const path = branch + '/hours',
    resource = useScoped<Row[]>(path);
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState('');
  const [draft, setDraft] = useState<
    Record<number, { open: string; close: string }[]>
  >({});
  const slots = (d: number) =>
    draft[d] ??
    resource.data
      ?.filter((r) => r.weekday === d)
      .map((r) => ({
        open: format(r.opens_minute),
        close: format(r.closes_minute),
      })) ??
    [];
  function edit(d: number, rows: { open: string; close: string }[]) {
    setStatus('');
    setDraft({ ...draft, [d]: rows });
  }
  return (
    <BusinessState
      loading={resource.loading}
      error={resource.error}
      retry={resource.reload}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setStatus('');
          try {
            await platform(
              path,
              {
                slots: days.flatMap((_, weekday) =>
                  slots(weekday).map((r) => ({
                    weekday,
                    opensMinute: minutes(r.open),
                    closesMinute: minutes(r.close),
                  })),
                ),
              },
              'PATCH',
            );
            setStatus(tr("Opening hours saved."));
            resource.reload();
          } catch (e) {
            setStatus(e instanceof Error ? e.message : tr("Unable to save hours."));
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy}>
          {[1, 2, 3, 4, 5, 6, 0].map((d) => {
            const rows = slots(d),
              name = tr(days[d]);
            return (
              <div key={d} className="day-row">
                <div className="venue-row">
                  <strong>{name}</strong>
                  <button
                    type="button"
                    role="switch"
                    aria-label={name}
                    aria-checked={!!rows.length}
                    onClick={() =>
                      edit(
                        d,
                        rows.length ? [] : [{ open: '09:00', close: '17:00' }],
                      )
                    }
                  />
                </div>
                {!rows.length ? (
                  <small>{tr("Closed")}</small>
                ) : (
                  <details>
                    <summary>
                      {rows.map((r) => r.open + ' – ' + r.close).join(', ')}
                    </summary>
                    {rows.map((row, index) => (
                      <div key={index} className="interval">
                        {(['open', 'close'] as const).map((key) => (
                          <label key={key}>
                            {key === 'open' ? tr("Open") : tr("Close")}
                            <input
                              aria-label={tr("{day} {field} {count}", { day: name, field: code === "en" ? key : tr(key === "open" ? "Open" : "Close"), count: index + 1 })}
                              placeholder="HH:MM"
                              required
                              pattern={
                                key === 'open'
                                  ? '([01][0-9]|2[0-3]):[0-5][0-9]'
                                  : '([01][0-9]|2[0-3]):[0-5][0-9]|24:00'
                              }
                              value={row[key]}
                              onChange={(e) =>
                                edit(
                                  d,
                                  rows.map((r, i) =>
                                    i === index
                                      ? { ...r, [key]: e.target.value }
                                      : r,
                                  ),
                                )
                              }
                            />
                          </label>
                        ))}
                        <button
                          type="button"
                          aria-label={tr("Remove interval {count}", { count: index + 1 })}
                          onClick={() =>
                            edit(
                              d,
                              rows.filter((_, i) => i !== index),
                            )
                          }
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        edit(d, [...rows, { open: '18:00', close: '22:00' }])
                      }
                    >
                      {tr("+ Add interval")}
                    </button>
                  </details>
                )}
              </div>
            );
          })}
        </fieldset>
        <p>
          {tr("Saving limits table reservations to open days and hours in Lagos. Days switched off are closed. Split overnight hours at 24:00 and start the next day at 00:00.")}
        </p>
        {status && <p role="status">{status}</p>}
        <button className="venue-save" disabled={busy}>
          {tr("Save changes")}
        </button>
      </form>
    </BusinessState>
  );
}
