'use client';
import { useBusinessLanguage } from './businessLanguage';
import { useState, type CSSProperties } from 'react';
import { platform } from '@faji/web-ui/client';
import { useScoped } from './workspace';
import type { DraftKind } from './MenuView';
import { BusinessState } from './BusinessLoading';
type Destination = 'Reservations' | 'Orders' | 'Packages' | 'QR';
type Stats = {
  bookings: number;
  orders: number;
  tickets: number;
  packages: number;
  rides: number;
  extras: number;
};
type Settings = Stats & {
  name: string;
  merchant_delivery?:boolean;
  paused: string[];
  requested: string[];
  listings: Record<string, number> | null;
};
type Tool = {
  id: string;
  name: string;
  description: string;
  color: string;
  metric?: keyof Stats;
  label?: string;
  tab?: Destination;
};
const tools: Tool[] = [
  {
    id: 'service',
    name: 'Table & Seat Reservations',
    description: 'Let guests book in advance',
    color: '#fa3f38',
    metric: 'bookings',
    label: 'Bookings · 30 days',
    tab: 'Reservations',
  },
  {
    id: 'product',
    name: 'In-Venue Ordering',
    description: 'Accept customer orders for pickup',
    color: '#f59e0b',
    metric: 'orders',
    label: 'Orders · 7 days',
    tab: 'Orders',
  },
  {
    id: 'event',
    name: 'Event Tickets',
    description: 'Sell tickets for scheduled events',
    color: '#9868ff',
    metric: 'tickets',
    label: 'Tickets issued',
    tab: 'Packages',
  },
  {
    id:'merchant_delivery',name:'Deliver with your own team',
    description:'Offer delivery at no extra charge. Your team handles delivery and verifies the recipient code.',
    color:'#13865d',metric:'orders',label:'All orders this week',tab:'Orders',
  },
  {
    id: 'delivery',
    name: 'Platform courier access',
    description: 'Request delivery access. Pickup uses In-Venue Ordering.',
    color: '#22c55e',
  },
  {
    id: 'loyalty',
    name: 'Loyalty & Rewards',
    description: 'Register interest in rewards for returning guests',
    color: '#f97316',
  },
  {
    id: 'package',
    name: 'Curated Date Packages',
    description: 'Offer bookable experiences with available components',
    color: '#ec4899',
    metric: 'packages',
    label: 'Package bookings',
    tab: 'Packages',
  },
  {
    id: 'addons',
    name: 'Package Add-ons',
    description: 'Include optional extras in customer package quotes',
    color: '#14b8a6',
    metric: 'extras',
    label: 'Configured extras',
    tab: 'Packages',
  },
];
export default function ServicesView({
  branch,
  editable,
  businessName,
  onTab,
  onPrepareDraft,
}: {
  branch: string;
  editable: boolean;
  businessName: string;
  onTab: (tab: Destination) => void;
  onPrepareDraft?: (kind: DraftKind) => void;
}) {
  const { tr } = useBusinessLanguage();
  const path = branch + '/services';
  const resource = useScoped<Settings>(branch ? path : null);
  const [saved, setSaved] = useState<Settings>();
  const [busy, setBusy] = useState('');
  const [changed, setChanged] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const data = saved ?? resource.data;
  async function change(tool: Tool, enabled: boolean) {
    if (busy || !editable) return;
    setBusy(tool.id);
    setChanged(tool.id);
    setNotice('');
    setError('');
    try {
      setSaved(
        await platform<Settings>(path, { key: tool.id, enabled }, 'PATCH'),
      );
      setNotice(
        tr(tool.metric
          ? enabled?'{name} enabled.':'{name} paused.'
          : enabled?'{name} requested for admin review.':'{name} request withdrawn.',{name:tr(tool.name)}),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save. Try again.');
    } finally {
      setBusy('');
    }
  }
  return (
    <section className="services-page">
      {!branch ? (
        <p>{tr("Select a branch to view services.")}</p>
      ) : (
        <BusinessState
          loading={resource.loading}
          error={resource.error}
          retry={resource.reload}
        >
          {data && (
            <>
              <article className="services-summary">
                <div>
                  <p>{tr("FAJIFY BUSINESS SUITE")}</p>
                  <h2>
                    {onPrepareDraft
                      ? tr("Prepare services")
                      : tr('{count} of {total} enabled',{count:tools.filter((t) => t.id==='merchant_delivery'?data.merchant_delivery:t.metric&&!data.paused.includes(t.id)).length,total:tools.length})}
                  </h2>
                  <small>
                    {data.name || businessName} ·{' '}
                    {editable
                      ? tr("Pausing affects new customer activity. Existing orders and bookings remain available.")
                      : onPrepareDraft
                        ? tr("Prepare drafts while your business is under review. Customer availability starts after approval.")
                        : tr("Only owners and managers of approved businesses can change services.")}
                  </small>
                </div>
                <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"><path d="m12 2 3.1 6.4 7 .9-5.1 5 1.2 7L12 18l-6.2 3.3 1.2-7-5.1-5 7-.9Z"/></svg>
              </article>
              {tools.map((t) => {
                const active = t.id==='merchant_delivery'?!!data.merchant_delivery:t.metric
                  ? !data.paused.includes(t.id)
                  : data.requested.includes(t.id);
                const pending = busy === t.id;
                const draftKind = t.id === 'product' || t.id === 'service' || t.id === 'event' || t.id === 'package' ? t.id : null;
                return (
                  <article
                    key={t.id}
                    className={
                      'service-card' + (active && t.metric ? ' has-tool' : '')
                    }
                    style={{ '--accent': t.color } as CSSProperties}
                  >
                    <header>
                      <div>
                        <h2>{tr(t.name)}</h2>
                        <p>{tr(t.description)}</p>
                      </div>
                      {onPrepareDraft ? (
                        <span className="service-status">{draftKind ? tr("Draft available") : tr("After approval")}</span>
                      ) : t.metric ? (
                        <div className="service-toggle">
                          <span className="service-status">
                            {active ? tr("Enabled") : t.id === 'merchant_delivery' ? tr("Disabled") : tr("Paused")}
                          </span>
                          <button
                            type="button"
                            className="service-switch"
                            role="switch"
                            aria-label={tr(t.name)}
                            aria-checked={active}
                            disabled={!editable || !!busy}
                            onClick={() => change(t, !active)}
                          />
                        </div>
                      ) : (
                        <span className="service-status">
                          {active ? tr("Requested") : tr("By request")}
                        </span>
                      )}
                    </header>
                    <div className="service-body" aria-busy={pending}>
                      {changed === t.id && notice && (
                        <p role="status">{notice}</p>
                      )}
                      {changed === t.id && error && <p role="alert">{tr(error)}</p>}
                      {onPrepareDraft ? null : t.metric && active ? (
                        <div className="service-metrics">
                          <div>
                            <small>{t.label&&tr(t.label)}</small>
                            <strong>{data[t.metric]}</strong>
                          </div>
                          {t.id !== 'merchant_delivery' && t.id !== 'ride' && t.id !== 'addons' && (
                            <div>
                              <small>{tr("Published items")}</small>
                              <strong>{data.listings?.[t.id] ?? 0}</strong>
                            </div>
                          )}
                        </div>
                      ) : editable ? (
                        <button
                          disabled={!!busy}
                          onClick={() => change(t, !active)}
                        >
                          {pending
                            ? tr("Saving…")
                            : t.metric
                              ? tr('Enable {name}',{name:tr(t.name)})+' →'
                              : active
                                ? tr("Withdraw request")
                                : tr('Request access')+' →'}
                        </button>
                      ) : (
                        <small>
                          {t.metric ? tr("Paused") : tr("Contact a business manager")}
                        </small>
                      )}
                      {onPrepareDraft && draftKind && (
                        <button onClick={() => onPrepareDraft(draftKind)}>{tr("Create draft")}</button>
                      )}
                      {t.tab && (editable || (onPrepareDraft ? t.tab === 'Packages' : t.tab !== 'Packages')) && (
                        <button onClick={() => onTab(t.tab!)}>
                          {t.tab === 'Packages'
                            ? tr('Configure {name}',{name:tr(t.name)})
                            : tr('Manage {name}',{name:tr(t.tab)})}{' '}
                          →
                        </button>
                      )}
                      {t.id === 'event' && (
                        <button onClick={() => onTab('QR')}>
                          {tr('Redeem ticket')+' →'}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </>
          )}
        </BusinessState>
      )}
    </section>
  );
}
