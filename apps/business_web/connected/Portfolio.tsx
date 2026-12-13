import { useEffect, useState } from 'react';
import { platform } from '@faji/web-ui/client';
import type { MerchantRow } from '@faji/web-ui/types';
import { verificationStatusLabel } from './ApplicationRecovery';
import type { Member } from './workspace';

export function Store() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 9l3-5h12l3 5H3zm0 0v2a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0V9M5 14v6h14v-6m-9 6v-4h4v4" />
    </svg>
  );
}
type Destination =
  | 'Home'
  | 'Settings'
  | 'Branches'
  | 'Add branch'
  | 'Verification'
  | 'Business Management';
function count(n: number) {
  return n + ' branch' + (n === 1 ? '' : 'es');
}
function Search({ change }: { change: (value: string) => void }) {
  return (
    <label>
      Search
      <input
        type="search"
        aria-label="Search"
        onChange={(e) => change(e.target.value.trim().toLowerCase())}
      />
    </label>
  );
}
type Card = { member: Member; name: string; status: string; size: number };
export function Portfolio({
  members,
  current,
  open,
  switching,
  register,
  version,
}: {
  members: Member[];
  current: string;
  open: (id: string, page: Destination) => void;
  switching: boolean;
  register: () => void;
  version: number;
}) {
  const [query, search] = useState('');
  const [menu, toggle] = useState('');
  const [cards, setCards] = useState<Card[]>();
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  const key = JSON.stringify(members);
  useEffect(() => {
    let live = true;
    fail(false);
    const list: Member[] = JSON.parse(key);
    Promise.all(
      list.map(async (member) => {
        const id = member.resourceId;
        const [business, rows] = await Promise.all([
          platform<MerchantRow>('business/onboarding/' + id + '/workspace'),
          platform<MerchantRow[]>('businesses/' + id + '/branches'),
        ]);
        if (!business.display_name?.trim())
          throw new Error('Business name unavailable');
        return {
          member,
          name: business.display_name,
          status: business.status ?? member.status,
          size: rows.filter(
            (b) =>
              b.business_id === id && (member.role !== 'staff' || b.active),
          ).length,
        };
      }),
    )
      .then((result) => {
        if (live) setCards(result);
      })
      .catch(() => {
        if (live) {
          setCards(undefined);
          fail(true);
        }
      });
    return () => {
      live = false;
    };
  }, [key, attempt, version]);
  if (failed)
    return (
      <button onClick={() => retry((n) => n + 1)}>
        Portfolio unavailable. Try again
      </button>
    );
  if (!cards) return <p role="status">Loading businesses…</p>;
  return (
    <section className={switching ? "workspace-list" : "workspace-list business-portfolio"}>
      {!switching && (
        <>
          <p>Manage your businesses and locations from one place.</p>
          <div className="workspace-totals">
            <div>
              Businesses<strong>{cards.length}</strong>
            </div>
            <div>
              Total branches
              <strong>{cards.reduce((n, c) => n + c.size, 0)}</strong>
            </div>
          </div>
        </>
      )}
      {switching && cards.length > 5 && <Search change={search} />}
      {cards
        .filter((c) => !switching || c.name.toLowerCase().includes(query))
        .map(({ member, name, status, size }) => {
          const id = member.resourceId,
            manage = member.role !== 'staff';
          const label = (
            <>
              <span className="store-mark">
                <Store />
              </span>
              <span>
                {name}
                <small data-status={status}>
                  {switching && count(size) + ' · '}
                  {verificationStatusLabel(status)}
                </small>
              </span>
            </>
          );
          return switching ? (
            <button
              key={id}
              className="workspace-row"
              aria-pressed={current === id}
              onClick={() => open(id, 'Home')}
            >
              {label}
              {current === id && <b>✓</b>}
            </button>
          ) : (
            <article
              key={id}
              onKeyDown={(e) => {
                if (e.key === 'Escape') toggle('');
              }}
            >
              <div className="workspace-row">
                {label}
                <button
                  aria-label={'Options for ' + name}
                  aria-expanded={menu === id}
                  onClick={() => toggle(menu === id ? '' : id)}
                >
                  •••
                </button>
              </div>
              {menu === id && (
                <div className="workspace-options">
                  {manage && (
                    <button onClick={() => open(id, 'Settings')}>
                      Business settings
                    </button>
                  )}
                  <button onClick={() => open(id, 'Branches')}>
                    Manage branches
                  </button>
                  {manage && (
                    <button onClick={() => open(id, 'Add branch')}>
                      Add another branch
                    </button>
                  )}
                  {member.role === 'owner' && (
                    <button onClick={() => open(id, 'Verification')}>
                      Business verification
                    </button>
                  )}
                </div>
              )}
              <footer>
                {count(size)}
                <button onClick={() => open(id, 'Home')}>
                  Open business <span aria-hidden="true">›</span>
                </button>
              </footer>
            </article>
          );
        })}
      {switching ? (
        <button
          className="workspace-link"
          onClick={() => open(current, 'Business Management')}
        >
          Business Management
        </button>
      ) : (
        <button className="workspace-add" onClick={register}>
          ＋ Register another business
        </button>
      )}
    </section>
  );
}

export function BranchPicker({
  rows,
  current,
  select,
  manage,
}: {
  rows: MerchantRow[];
  current: string;
  select: (id: string) => void;
  manage: () => void;
}) {
  const [query, search] = useState('');
  return (
    <section className="workspace-list">
      {rows.length > 5 && <Search change={search} />}
      {rows
        .filter((b) => (b.name + ' ' + b.address).toLowerCase().includes(query))
        .map((b) => (
          <button
            className="workspace-row"
            key={b.id}
            aria-pressed={current === b.id}
            onClick={() => select(b.id)}
          >
            <span>
              {b.name}
              <small>{b.address}</small>
            </span>
            {current === b.id && <b>✓</b>}
          </button>
        ))}
      <button className="workspace-link" onClick={manage}>
        Manage branches
      </button>
    </section>
  );
}
