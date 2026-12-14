import { useState, type FormEvent } from 'react';
import { platform } from '@faji/web-ui/client';
import { LocationPicker, type Coordinates } from '@faji/web-ui/location';
import type { MerchantRow } from '@faji/web-ui/types';
import { BranchLocation } from './BranchLocation';

type Branch = MerchantRow & {
  is_default?: boolean;
  location_required?: boolean;
};
type Props = { root: string; refresh: () => void };
export function BranchEditor({ root, refresh }: Props) {
  const [point, setPoint] = useState<Coordinates | null>(null),
    [pending, setPending] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [address, setAddress] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !point || pending) return;
    setBusy(true);
    setError('');
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await platform(root + '/branches/located', { ...values, ...point });
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Branch could not be saved.');
      setBusy(false);
    }
  }
  return (
    <form className="branch-form" onSubmit={submit}>
      <h2>New branch</h2>
      <p>
        Confirm the location of this branch. It will become active after
        location review.
      </p>
      <label>
        Branch name
        <input name="name" required minLength={2} maxLength={120} />
      </label>
      <label>
        Contact email
        <input type="email" name="contactEmail" required maxLength={254} />
      </label>
      <label>
        Address
        <input
          name="address"
          required
          maxLength={1000}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
      </label>
      <div className="branch-fields">
        <label>
          City
          <input required name="city" maxLength={120} />
        </label>
        <label>
          LGA / Area
          <input required name="area" maxLength={120} />
        </label>
      </div>
      <label>
        Closest landmark
        <input name="landmark" maxLength={300} />
      </label>
      <LocationPicker
        address={address}
        value={point}
        onPending={setPending}
        onChange={setPoint}
        lookup={(input) =>
          platform('business/onboarding/location-search', input)
        }
      />
      {error && <p role="alert">{error}</p>}
      <button
        type="submit"
        disabled={!point || pending || busy}
        className="branch-primary"
      >
        {busy ? 'Submitting…' : 'Create branch and submit location'}
      </button>
    </form>
  );
}

export function Branches({
  root,
  rows,
  manage,
  owner,
  refresh,
  add,
}: {
  rows: Branch[];
  manage: boolean;
  owner: boolean;
  add: () => void;
} & Props) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  async function change(
    b: Branch,
    input: Record<string, unknown>,
    remove = false,
  ) {
    if (busy) return;
    if (
      remove &&
      !window.confirm(
        'Delete ' +
          b.name +
          '? It will be removed from this business. Past transactions will be retained.',
      )
    )
      return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await platform(
        root + '/branches/' + b.id + (remove ? '/archive' : ''),
        input,
        remove ? 'POST' : 'PATCH',
      );
      setNotice(remove ? 'Branch deleted.' : 'Branch updated.');
      refresh();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Could not update this branch.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="branch-list">
      {manage && (
        <button className="branch-primary" onClick={add}>
          + Add branch
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!rows.some(b=>manage||b.active)&&<p role="status">{manage?'No branches yet. Add your first location.':'No active branches are assigned to you.'}</p>}
      {rows
        .filter((b) => manage || b.active)
        .map((b) => (
          <article key={b.id}>
            <h2>{b.name}</h2>
            <p>
              {b.is_default ? 'Default branch · ' : ''}
              {b.location_required
                ? 'Location review required'
                : b.active
                  ? 'Active'
                  : 'Inactive'}
            </p>
            {b.address && <p>{b.address}</p>}
            {manage && (
              <>
                <details>
                  <summary>Edit branch</summary>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void change(
                        b,
                        Object.fromEntries(new FormData(e.currentTarget)),
                      );
                    }}
                  >
                    <label>
                      Branch display name
                      <input
                        name="name"
                        required
                        minLength={2}
                        maxLength={120}
                        defaultValue={b.name}
                      />
                    </label>
                    <label>
                      Branch contact email
                      <input
                        name="contactEmail"
                        type="email"
                        required
                        defaultValue={b.contact_email}
                      />
                    </label>
                    <button disabled={busy}>Save changes</button>
                  </form>
                </details>
                {b.location_required && (
                  <Review branch={root + '/branches/' + b.id} />
                )}
                <div className="branch-actions">
                  {!b.location_required && (
                    <button
                      disabled={busy}
                      onClick={() => change(b, { active: !b.active })}
                    >
                      {b.active ? 'Deactivate' : 'Activate'}
                    </button>
                  )}
                  {owner && rows.length > 1 && b.is_default === false && (
                    <button
                      className="branch-delete"
                      disabled={busy}
                      onClick={() => change(b, { confirmed: true }, true)}
                    >
                      Delete branch
                    </button>
                  )}
                </div>
              </>
            )}
          </article>
        ))}
    </section>
  );
}
function Review({ branch }: { branch: string }) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Review location status</summary>
      {open && <BranchLocation branch={branch} />}
    </details>
  );
}
