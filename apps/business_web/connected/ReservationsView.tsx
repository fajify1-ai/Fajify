'use client';
import { useBusinessLanguage } from './businessLanguage';
import { useState, useEffect } from 'react';
import { Action, platform } from '@faji/web-ui/client';
import type { MerchantRow } from '@faji/web-ui/types';
import { BusinessState } from './BusinessLoading';
import {knownCapacity,reservationArrivalDisplay} from './arrivalDisplay';
import {formatPayoutMinor,readPayoutMinor} from './payoutAmounts';
type Resource = {
  data: MerchantRow[] | null;
  loading: boolean;
  error: string;
  reload: () => void;
};
type Reservation = MerchantRow & {
  availability_id?: string;
  checked_in_at?:string;
  guest_name?: string | null;
  paid?: boolean;
};
function Chevron({direction='right'}:{direction?:'left'|'right'|'down'}) {
  return <svg aria-hidden="true" className={'booking-chevron '+direction} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="m9 5 7 7-7 7"/></svg>;
}
const zone = 'Africa/Lagos';
const dateKey = (date: string | Date) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(typeof date === 'string' ? date : date.getTime()));
  return ['year', 'month', 'day']
    .map((type) => parts.find((p) => p.type === type)?.value)
    .join('-');
};
const statuses = [
  'All',
  'pending',
  'confirmed',
  'checked_in',
  'missed_order',
  'completed',
  'cancelled',
] as const;
const statusLabel = (status: string) =>
  status === 'missed_order' ? 'Missed Order' : status === 'checked_in'
    ? 'Checked in'
    : status.charAt(0).toUpperCase() + status.slice(1);
export default function ReservationsView({
  reservations,
  slots,
  catalogue,
  branch,
  onCheckIn,
  canManage=false,
  initialReservationId,
}: {
  reservations: Resource;
  slots: Resource;
  catalogue: MerchantRow[];
  branch: string;
  onCheckIn: () => void;
  canManage?:boolean;
  initialReservationId?:string;
}) {
  const { tr, locale } = useBusinessLanguage();
  const format=(date:string,options:Intl.DateTimeFormatOptions)=>new Intl.DateTimeFormat(locale,{timeZone:zone,...options}).format(new Date(date));
  const today = dateKey(new Date());
  const weekdays=Array.from({length:7},(_,i)=>new Date(Date.UTC(2026,0,4+i,12)));
  const [selected, setSelected] = useState(today),
    [month, setMonth] = useState(today.slice(0, 7)),
    [view, setView] = useState<'calendar' | 'all'>('calendar'),
    [filter, setFilter] = useState<string>('All');
  const rows = (reservations.data ?? []) as Reservation[];
  const slotIndex = new Map((slots.data ?? []).map((slot) => [slot.id, slot]));
  const slotFor = (row: Reservation) =>
    slotIndex.get(row.availability_id ?? '');
  const days = new Map<string, Reservation[]>();
  const totals = new Map<
    string,
    { total: number; reserved: number; known: boolean }
  >();
  for (const slot of slots.data ?? []) {
    if (!slot.active || !slot.starts_at||!Number.isFinite(Date.parse(slot.starts_at))) continue;
    const key = dateKey(slot.starts_at),
      c = totals.get(key) ?? { total: 0, reserved: 0, known: true };
    if(knownCapacity(slot.capacity,slot.reserved)){c.total += slot.capacity!;c.reserved += slot.reserved!;}else c.known=false;
    totals.set(key, c);
  }
  for (const row of rows) {
    const start = slotFor(row)?.starts_at;
    if (!start||!Number.isFinite(Date.parse(start))) continue;
    const key = dateKey(start),
      list = days.get(key) ?? [];
    list.push(row);
    days.set(key, list);
  }
  const dayRows = (day: string) => days.get(day) ?? [];
  const capacity = (day: string) =>
    totals.get(day) ?? { total: 0, reserved: 0, known: false };
  const [expanded, setExpanded] = useState(false);
  const [detailId,setDetailId]=useState<string|null>(initialReservationId??null);
  const detailRow=rows.find(row=>row.id===detailId);
  const { reload: reloadRows } = reservations,
    { reload: reloadSlots } = slots;
  useEffect(() => {
    if (!branch) return;
    const update = () => {
      if (!document.hidden) {
        reloadRows();
        reloadSlots();
      }
    };
    update();
    window.addEventListener('focus', update);
    const timer = setInterval(update, 60000);
    return () => {
      window.removeEventListener('focus', update);
      clearInterval(timer);
    };
  }, [branch, reloadRows, reloadSlots]);
  const [year, m] = month.split('-').map(Number),
    offset = new Date(Date.UTC(year, m - 1, 1)).getUTCDay(),
    length = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const move = (delta: number) => {
    const next = new Date(Date.UTC(year, m - 1 + delta, 1))
      .toISOString()
      .slice(0, 7);
    setMonth(next);
    setSelected(next === today.slice(0, 7) ? today : next + '-01');
    setExpanded(false);
  };
  const refresh = () => {
    reservations.reload();
    slots.reload();
  };
  const card = (row: Reservation, detail=false) => {
    const slot = slotFor(row),
      item = catalogue.find((item) => item.id === slot?.catalogue_id),
      status = row.status ?? 'unknown',
      name = row.guest_name?.trim() || tr('Guest reservation');
    const arrival=reservationArrivalDisplay(slot?.starts_at,slot?.ends_at);
    const ended=arrival==='ended';
    const bookingMinor=readPayoutMinor(row.total_minor);
    const bookingAmount=bookingMinor===null?'—':row.currency&&row.currency!=='NGN'?row.currency+' '+(bookingMinor/BigInt(100)).toString()+'.'+(bookingMinor%BigInt(100)).toString().padStart(2,'0'):formatPayoutMinor(bookingMinor);
    const late=!!slot?.starts_at&&Date.parse(slot.starts_at)<(row.checked_in_at?Date.parse(row.checked_in_at):Date.now());
    return (
      <article className={"reservation-card reservation-booking"+(detail?" v2-booking-detail-card":"")} key={row.id}>
        <div className="reservation-heading">
          <span className="reservation-avatar" aria-hidden="true">
            {Array.from(name)[0].toUpperCase()}
          </span>
          <div>
            <h3>{name}</h3>
            <p>{item?.name ?? tr("Booking details unavailable")}</p>
            <small>REF #{row.id}</small>
            {status==='confirmed'&&late&&<p>{ended?tr("Seating ended · Verify attendance"):tr("Late arrival · Check-in still open")}</p>}
            {row.checked_in_at&&Number.isFinite(Date.parse(row.checked_in_at))&&<p>{late?tr("Arrived late"):tr("Checked in")} · {format(row.checked_in_at,{hour:'2-digit',minute:'2-digit'})}</p>}
            {!detail&&row.paid&&<p>{status==='missed_order'?tr("Payment held · Awaiting customer decision"):status==='cancelled'?tr("Cancelled · Check refund status"):tr("Payment confirmed")}</p>}
          </div>
          <span className={'reservation-status is-' + status}>
            {tr(statusLabel(status))}
          </span>
        </div>
        <div className="reservation-details">
          <div>
            <small>{tr("Date")}</small>
            <strong>
              {slot?.starts_at&&Number.isFinite(Date.parse(slot.starts_at))
                ? format(slot.starts_at, {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                  })
                : 'Unavailable'}
            </strong>
          </div>
          <div>
            <small>{tr("Time")}</small>
            <strong>
              {slot?.starts_at&&Number.isFinite(Date.parse(slot.starts_at))
                ? format(slot.starts_at, { hour: '2-digit', minute: '2-digit', hour12:true })
                : '—'}
            </strong>
          </div>
          <div>
            <small>{tr("Guests")}</small>
            <strong>{row.guests ?? '—'}</strong>
          </div>
        </div>
        {detail&&<div className="v2-booking-money"><small>{tr("Booking total")}</small><strong>{bookingAmount}</strong><p>{row.paid?tr(status==="cancelled"?"Cancelled · Check refund status":status==="missed_order"?"Payment held · Awaiting customer decision":"Payment confirmed"):tr("Payment status unavailable")}</p></div>}
        {status==='confirmed'&&arrival==='early'&&<p className="v2-arrival-note" role="status">{tr("Check-in opens 30 minutes before the reservation and closes at the end of the slot.")}</p>}
        <div className="reservation-actions">
          {!detail&&bookingMinor!==null&&<strong>{bookingAmount.replace(/\.00$/,'')}</strong>}
          {(status === 'confirmed'
            ? ended ? ['missed_order'] : arrival==='early'?(row.paid?[]:['cancelled']):(row.paid ? ['checked_in'] : ['cancelled', 'checked_in'])
            : status === 'checked_in'
              ? ['completed']
              : []
          ).map((next) => (
            <div key={next} data-transition={next}>
              <Action
                translate={tr}
                label={tr(next==='cancelled'?'Cancel':next==='checked_in'?'Check in':next==='missed_order'?'Mark Missed Order':'Mark done')}
                run={async () => {
                  if(next==='missed_order'&&!window.confirm(tr('Mark {name} as a Missed Order? Paid funds stay on hold until the customer chooses to reschedule or cancel.',{name})))return;
                  if (
                    next === 'cancelled' &&
                    !window.confirm(tr('Cancel the reservation for {name}?',{name}))
                  )
                    return;
                  return platform(
                    `${branch}/reservations/${row.id}/status`,
                    { status: next },
                    'PATCH',
                  );
                }}
                onSuccess={refresh}
              />
            </div>
          ))}
        </div>
        {!detail&&<button type="button" className="v2-booking-open" onClick={()=>{setDetailId(row.id);window.scrollTo(0,0)}}>{tr("Booking details")} <span aria-hidden="true">›</span></button>}
      </article>
    );
  };
  const summary = (day: string) => {
    const c = capacity(day);
    return (
      <section className="reservation-card">
        <div className="reservation-heading">
          <div>
            <h3>
              {format(day + 'T12:00:00Z', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              })}
            </h3>
            <p>
              {tr(dayRows(day).length===1?'{count} booking':'{count} bookings',{count:dayRows(day).length})}
            </p>
          </div>
          <span>{tr("Guest capacity")}</span>
        </div>
        {c.known ? (
          <>
            <div
              className="reservation-progress"
              role="progressbar"
              aria-label={tr("Guest capacity")}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(100,Math.round(c.reserved/Math.max(1,c.total)*100))}
            >
              <span
                style={{
                  width: `${Math.min(100, (c.reserved / Math.max(1, c.total)) * 100)}%`,
                }}
              />
            </div>
            <div className="reservation-details">
              {[
                [c.total, 'Capacity'],
                [c.reserved, 'Reserved'],
                [Math.max(0, c.total - c.reserved), 'Remaining'],
              ].map(([value, label]) => (
                <div key={label}>
                  <strong>{value}</strong>
                  <small title={label==='Reserved'?tr("Includes temporary holds"):undefined}>{tr(String(label))}</small>
                </div>
              ))}
            </div>
          </>
        ) : (
          <p>{tr(totals.has(day)?"Capacity unavailable.":"No seatings scheduled for this date.")}</p>
        )}
      </section>
    );
  };
  if(detailId)return <section className="v2-booking-detail" aria-label={tr("Booking details")}><button type="button" className="v2-back" onClick={()=>{setDetailId(null);window.scrollTo(0,0)}}>← {tr("Reservations")}</button><h1>{tr("Booking details")}</h1><BusinessState loading={reservations.loading||slots.loading} error={reservations.error||slots.error} retry={refresh}>{detailRow?card(detailRow,true):<p role="status">{tr("Booking details unavailable")}</p>}</BusinessState><button type="button" className="faji-outline" disabled={!branch} onClick={onCheckIn}>{tr("Scan guest QR to check in")}</button></section>;
  return (
    <section className="reservation-page" data-view={view}>
      <button
        className="reservation-checkin"
        disabled={!branch}
        onClick={onCheckIn}
      >
        <span className="reservation-avatar" aria-hidden="true">
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path strokeLinejoin="round" d="M3 3h5v5H3zM16 3h5v5h-5zM3 16h5v5H3zM16 21v-5h5v5" />
          </svg>
        </span>
        <span>
          <strong>{tr("Scan guest QR to check in")}</strong>
          <small>{tr("Check their booking at the door")}</small>
        </span>
        <span aria-hidden="true"><Chevron/></span>
      </button>
      <div
        className="reservation-tabs"
        role="group"
        aria-label={tr("Reservation view")}
      >
        <button
          aria-pressed={view === 'calendar'}
          onClick={() => setView('calendar')}
        >
          {tr('Calendar')}
        </button>
        <button aria-pressed={view === 'all'} onClick={() => setView('all')}>
          {tr('All reservations')}
        </button>
      </div>
      {!branch ? (
        <p>{tr("Select a branch to view reservations.")}</p>
      ) : (
        <BusinessState
          loading={reservations.loading || slots.loading}
          error={reservations.error || slots.error}
          retry={refresh}
        >
          {reservations.data && slots.data && (
            <>
              {view === 'calendar' ? (
                <>
                  <section className="reservation-card month-card">
                    <div className="reservation-month">
                      <button
                        aria-label={tr("Previous month")}
                        onClick={() => move(-1)}
                      >
                        <Chevron direction="left"/>
                      </button>
                      <div>
                        <h2 aria-live="polite">
                          {format(month + '-01T12:00:00Z', {
                            month: 'long',
                            year: 'numeric',
                          })}
                        </h2>
                        <p>{tr("Tap a day to see bookings")}</p>
                      </div>
                      <button aria-label={tr("Next month")} onClick={() => move(1)}>
                        <Chevron/>
                      </button>
                    </div>
                    <div className="reservation-calendar">
                      {weekdays.map(d=>(
                        <small key={d.getUTCDay()} title={format(d.toISOString(),{weekday:'long'})}>{format(d.toISOString(),{weekday:'narrow'})}</small>
                      ))}
                      {Array.from({ length: offset }, (_, i) => (
                        <span key={'blank' + i} />
                      ))}
                      {Array.from({ length }, (_, i) => {
                        const day =
                            month + '-' + String(i + 1).padStart(2, '0'),
                          count = dayRows(day).length,
                          c = capacity(day);
                        return (
                          <button
                            key={day}
                            aria-pressed={selected === day}
                            aria-current={day === today ? 'date' : undefined}
                            data-load={
                              !c.known
                                ? 'none'
                                : c.reserved >= c.total * 0.9
                                  ? 'near'
                                  : c.reserved >= c.total * 0.6
                                    ? 'filling'
                                    : 'available'
                            }
                            aria-label={
                              [locale==='en-NG'?day:format(day+'T12:00:00Z',{dateStyle:'full'}),
                               tr(count===1?'{count} booking':'{count} bookings',{count}),
                               ...(c.known?[tr('{count} of {total} reserved',{count:c.reserved,total:c.total})]:[])].join(', ')
                            }
                            className={count ? 'has-bookings' : ''}
                            onClick={() => {
                              setSelected(day);
                              setExpanded(false);
                            }}
                          >
                            <strong>{i + 1}</strong>
                            {count > 0 && <small>{tr('{count} bk',{count})}</small>}
                            {c.known && (
                              <small>
                                {c.reserved}/{c.total}
                              </small>
                            )}
                          </button>
                        );
                      })}
                    </div>
                    <div className="capacity-key">
                      <span data-load="available">{tr("Available")}</span>
                      <span data-load="filling">{tr("Filling up")}</span>
                      <span data-load="near">{tr("Near full")}</span>
                    </div>
                  </section>
                  <div className="day-agenda">
                    {summary(selected)}
                    <div className="table-seats" aria-label={tr("Remaining seats by time")}>
                      {slots.data.filter(s=>s.starts_at&&Number.isFinite(Date.parse(s.starts_at))&&dateKey(s.starts_at)===selected&&Date.parse(s.starts_at)>Date.now()).map(s=>{
                        const item=catalogue.find(i=>i.id===s.catalogue_id);
                        const clock={hour:'2-digit',minute:'2-digit'} as const;
                        return <div className="seating" key={s.id}>
                          <div><strong>{format(s.starts_at!,clock)}{s.ends_at?' – '+format(s.ends_at,clock):''}</strong>
                           <p>{item?.name} · {s.active?tr('{count} of {total} left',{count:Math.max(0,Number(s.capacity)-Number(s.reserved)),total:Number(s.capacity)}):tr("Closed")}</p>
                          </div>
                          {canManage&&(s as MerchantRow & {in_schedule?:boolean}).in_schedule!==false&&
                           <Action translate={tr} label={s.active?tr("Close"):tr("Reopen")} run={()=>platform(branch+'/availability/'+s.id,{active:!s.active},'PATCH')} onSuccess={reloadSlots}/>}
                        </div>;
                      })}
                    </div>
                    {dayRows(selected).length > 0 ? (
                      <>
                        <button
                          className="reservation-card disclosure"
                          aria-expanded={expanded}
                          aria-controls="day-bookings"
                          onClick={() => setExpanded(!expanded)}
                        >
                          <Chevron direction="down"/>
                          {tr(expanded
                            ? dayRows(selected).length===1?'Hide {count} reservation':'Hide {count} reservations'
                            : dayRows(selected).length===1?'View {count} reservation':'View {count} reservations',
                            {count:dayRows(selected).length})}
                          <small>{tr("Guest details and actions")}</small>
                        </button>
                        <div id="day-bookings" hidden={!expanded}>
                          {dayRows(selected).map(row=>card(row))}
                        </div>
                      </>
                    ) : (
                      <p role="status">{tr("No reservations for this date.")}</p>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <section className="reservation-card reservation-heading">
                    <div>
                      <h3>{tr("Today at a glance")}</h3>
                      <p>{tr("Guest capacity")}</p>
                    </div>
                    <strong>
                      {capacity(today).known
                        ? capacity(today).reserved +
                          ' / ' +
                          capacity(today).total
                        : tr("No active slots")}
                    </strong>
                  </section>
                  <div
                    className="reservation-filters"
                    role="group"
                    aria-label={tr("Filter reservations")}
                  >
                    {statuses.filter(status=>status!=='pending'||filter==='pending'||rows.some(row=>row.status==='pending')).map((status) => (
                      <button
                        key={status}
                        aria-pressed={filter === status}
                        onClick={() => setFilter(status)}
                      >
                        {tr(statusLabel(status))}{' '}
                        {status === 'All'
                          ? rows.length
                          : rows.filter((r) => r.status === status).length}
                      </button>
                    ))}
                  </div>
                  {rows
                    .filter((r) => filter === 'All' || r.status === filter)
                    .map(row=>card(row))}
                  {!rows.some(
                    (r) => filter === 'All' || r.status === filter,
                  ) && <p>{tr("No reservations in this view.")}</p>}
                </>
              )}
            </>
          )}
        </BusinessState>
      )}
    </section>
  );
}
