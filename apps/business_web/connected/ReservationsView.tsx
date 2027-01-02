'use client';
import {HistoryList} from './HistoryList';
import {useScoped} from './workspace';
import {readRecord} from './branchHistory';
import { useBusinessLanguage } from './businessLanguage';
import { useState, useEffect, useRef } from 'react';
import { platform } from '@faji/web-ui/client';
import type { MerchantRow } from '@faji/web-ui/types';
import { BusinessState } from './BusinessLoading';
import {knownCapacity,reservationArrivalDisplay} from './arrivalDisplay';
import {BookingDetail,type BookingRecord} from './BookingDetail';
type Resource = {
  data: MerchantRow[] | null;
  loading: boolean;
  error: string;
  reload: () => void;revision?:number;
};
type Reservation=BookingRecord;
function Chevron({direction='right'}:{direction?:'left'|'right'|'down'}) {
  return <svg aria-hidden="true" className={'booking-chevron '+direction} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="m9 5 7 7-7 7"/></svg>;
}
const zone = 'Africa/Lagos';
const dayFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
const dateKey = (date: string | Date) => {
  const parts=dayFormatter.formatToParts(new Date(typeof date === 'string' ? date : date.getTime()));
  return ['year', 'month', 'day']
    .map((type) => parts.find((p) => p.type === type)?.value)
    .join('-');
};
const statuses = [
  'All',
  'confirmed',
  'checked_in',
  'missed_order',
  'cancelled',
] as const;
const statusLabel = (status: string) =>
  status === 'missed_order' ? 'Missed Order' : status === 'checked_in'
    ? 'Checked in'
    : status.charAt(0).toUpperCase() + status.slice(1);
type CalendarSlot=MerchantRow & {in_schedule?:boolean};
type CalendarItem=MerchantRow & {service_paused?:boolean};
function SeatingSwitch({slot,item,branch,canManage,canTransact=true,reload,range}:{slot:CalendarSlot;item?:CalendarItem;branch:string;canManage:boolean;canTransact?:boolean;reload:()=>void;range:string}){
  const {tr}=useBusinessLanguage();
  const lock=useRef(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const active=slot.active===true,known=typeof slot.active==='boolean';
  const available=knownCapacity(slot.capacity,slot.reserved)&&Number(slot.reserved)<Number(slot.capacity);
  const eligible=canTransact&&!!item?.published&&!item.service_paused&&available;
  async function toggle(){
    if(lock.current||!known||!canManage||slot.in_schedule===false||!branch)return;
    lock.current=true;setBusy(true);setError('');
    try{await platform(branch+'/availability/'+slot.id,{active:!active},'PATCH');reload();}
    catch(e){setError(e instanceof Error?e.message:tr("Unable to save."));}
    finally{lock.current=false;setBusy(false);}
  }
  const title=item?.name?item.name+' · '+range:range;
  return <div className="v2-calendar-seating">
    <div><h3>{title}</h3><p>{tr(!known?"Availability unavailable":!active?"Closed. Guests cannot book this time.":!canTransact||!item?.published?"Draft availability":eligible?"Open. Guests can book this time.":"Availability on. Check remaining seats and service settings.")}</p></div>
    <div className="v2-calendar-switch-wrap">
      <button type="button" role="switch" aria-label={tr('Take bookings for {time}',{time:title})} aria-checked={active} disabled={!known||!canManage||busy||slot.in_schedule===false} onClick={()=>void toggle()}><span/></button>
      <small data-open={active&&eligible}>{tr(busy?"Saving…":!known?"Availability unavailable":active?(eligible?"Taking bookings":!canTransact||!item?.published?"Draft":"Availability on"):"Not taking bookings")}</small>
    </div>
    {error&&<p role="alert" className="v2-calendar-slot-error">{tr(error)}</p>}
  </div>;
}
export default function ReservationsView({
  reservations,
  slots,
  catalogue,
  branch,
  onCheckIn,
  onSetup,
  canManage=false,canTransact=true,
  initialReservationId,scope,
  venueName="",referenceReview=false,
}: {
  reservations: Resource;
  slots: Resource;
  catalogue: MerchantRow[];
  branch: string;
  onCheckIn: (id?:string) => void;
  onSetup?: () => void;
  canManage?:boolean;canTransact?:boolean;
  initialReservationId?:string;scope?:string;
  venueName?:string;referenceReview?:boolean;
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
  const slotDays=new Map<string,string>();
  const days = new Map<string, Reservation[]>();
  const totals = new Map<
    string,
    { total: number; reserved: number; known: boolean }
  >();
  for (const slot of slots.data ?? []) {
    if (!slot.starts_at||!Number.isFinite(Date.parse(slot.starts_at))) continue;
    slotDays.set(slot.id,dateKey(slot.starts_at));
    // Closed times stop new bookings, not already committed guests.
    if(slot.active!==true && !(typeof slot.reserved==='number'&&slot.reserved>0))continue;
    const key = dateKey(slot.starts_at),
      c = totals.get(key) ?? { total: 0, reserved: 0, known: true };
    if(knownCapacity(slot.capacity,slot.reserved)){
      c.total += slot.active===true?slot.capacity!:slot.reserved!;
      c.reserved += slot.reserved!;
    }else c.known=false;
    totals.set(key, c);
  }
  for (const row of rows) {
    const key=slotDays.get(row.availability_id??'');
    if(!key)continue;
    const list=days.get(key)??[];
    list.push(row);
    days.set(key, list);
  }
  const dayRows = (day: string) => days.get(day) ?? [];
  const capacity = (day: string) =>
    totals.get(day) ?? { total: 0, reserved: 0, known: false };
  const [confirmGuest,setConfirmGuest]=useState<string|null>(null);
  const [detailId,setDetailId]=useState<string|null>(initialReservationId??null);
  const detail=useScoped(branch&&detailId?`${branch}/reservations/page?record=${encodeURIComponent(detailId)}`:null,reservations.revision,scope,readRecord);
  const detailRow=detail.data?.find(row=>row.id===detailId) as Reservation|undefined;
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
    setConfirmGuest(null);
  };
  const refresh = () => {
    reservations.reload();
    slots.reload();
  };
  // The prototype uses a single compact, actionable card per booking. Financial
  // information and status-changing controls remain on the existing details page.
  const listCard=(row:Reservation)=>{
    const slot=slotFor(row),item=catalogue.find(candidate=>candidate.id===slot?.catalogue_id);
    const status=row.status??'unknown',name=row.guest_name?.trim()||tr("Guest reservation");
    const isTable=!!(item as (MerchantRow & {reservation_capacity?:number})|undefined)?.reservation_capacity||item?.name?.trim().toLowerCase()==='table reservation';
    const description=isTable&&row.guests!=null?tr('Table for {count}',{count:row.guests}):item?.name??tr("Booking details unavailable");
    const validStart=!!slot?.starts_at&&Number.isFinite(Date.parse(slot.starts_at));
    const date=validStart?format(slot!.starts_at!,{weekday:'short',day:'numeric',month:'short'}):tr("Unavailable");
    const formattedTime=validStart?format(slot!.starts_at!,{hour:'numeric',minute:'2-digit',hour12:true}):'—';
    const time=locale==='en-NG'?formattedTime.toUpperCase():formattedTime;
    return <button type="button" className="reservation-card v2-booking-summary" key={row.id} data-status={status} onClick={()=>{setDetailId(row.id);window.scrollTo(0,0)}}>
      <span className="sr-only">{tr("Booking details")} · </span>
      <span className="v2-booking-summary-heading">
        <span className="v2-booking-summary-identity"><span className="v2-booking-summary-avatar" aria-hidden="true">{Array.from(name)[0].toUpperCase()}</span>
          <span className="v2-booking-summary-name"><strong>{name}</strong><small>{description}</small></span>
        </span>
        <span className="v2-booking-summary-status">{tr(status==='missed_order'?"No-show":statusLabel(status))}</span>
      </span>
      <span className="v2-booking-summary-ref" title={row.id}>REF {row.id}</span>
      <span className="v2-booking-summary-metrics">
        {[[tr("Date"),date],[tr("Time"),time],[tr("Guests"),row.guests??'—']].map(([label,value])=><span key={label}><small>{label}</small><span>{value}</span></span>)}
      </span>
    </button>;
  };
  const summary = (day: string) => {
    const c = capacity(day);
    return (
      <section className="reservation-card v2-day-summary">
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
          <span>{tr("Seats")}</span>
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
                [c.total, 'Seats'],
                [c.reserved, 'Booked'],
                [Math.max(0, c.total - c.reserved), 'Free'],
              ].map(([value, label]) => (
                <div key={label}>
                  <strong>{value}</strong>
                  <small title={label==='Booked'?tr("Includes temporary holds"):label==='Seats'?tr("Open seating capacity plus existing reservations in closed times."):undefined}>{tr(String(label))}</small>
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
  if(detailId)return <BusinessState loading={reservations.loading||slots.loading||detail.loading} error={reservations.error||slots.error||detail.error} retry={refresh}>{detailRow?<BookingDetail key={detailRow.id} row={detailRow} slot={slotFor(detailRow)} item={catalogue.find(item=>item.id===slotFor(detailRow)?.catalogue_id)} branch={branch} venue={venueName} canManage={canManage} canTransact={canTransact} referenceReview={referenceReview} onCheckIn={onCheckIn} onBack={()=>{setDetailId(null);window.scrollTo(0,0)}} refresh={refresh}/>:<section className="v2-booking-detail"><button type="button" aria-label={tr("Back")} onClick={()=>setDetailId(null)}>←</button><p role="status">{tr("Booking details unavailable")}</p></section>}</BusinessState>;
  return (
    <section className="reservation-page" data-view={view} data-setup={view==='calendar'&&canManage&&!!onSetup&&!!branch}>
      {view==='calendar'&&canManage&&onSetup&&branch&&<button type="button" className="reservation-card v2-calendar-setup" onClick={onSetup}><span><strong>{tr("Reservation setup")}</strong><small>{tr("Tables, price and booking times")}</small></span><Chevron/></button>}
      <button
        className="reservation-checkin"
        disabled={!branch||!canTransact}
        onClick={()=>{if(canTransact)onCheckIn()}}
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
                              !c.known||!count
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
                              setConfirmGuest(null);
                            }}
                          >
                            <strong>{i + 1}</strong>
                            {count > 0 && <small>{tr('{count} bk',{count})}</small>}

                          </button>
                        );
                      })}
                    </div>
                    <div className="capacity-key">
                      <span data-load="available">{tr("Free")}</span>
                      <span data-load="filling">{tr("Filling up")}</span>
                      <span data-load="near">{tr("Almost full")}</span>
                    </div>
                  </section>
                  <div className="day-agenda">
                    {summary(selected)}
                    <section className="reservation-card v2-calendar-availability">
                      <h2>{tr("Take bookings on this day")}</h2>
                      <p>{tr("Switch a time off when you're full or closed, for example a private event. Guests can't book that time, and people who already booked keep their table.")}</p>
                      <div className="v2-calendar-seating-list">
                        {slots.data.filter(s=>s.starts_at&&Number.isFinite(Date.parse(s.starts_at))&&dateKey(s.starts_at)===selected&&Date.parse(s.starts_at)>Date.now()).sort((a,b)=>Date.parse(a.starts_at!)-Date.parse(b.starts_at!)).map(s=>{
                          const item=catalogue.find(i=>i.id===s.catalogue_id);
                          const clock={hour:'2-digit',minute:'2-digit',hourCycle:'h23'} as const;
                          const end=s.ends_at&&Number.isFinite(Date.parse(s.ends_at))?' – '+format(s.ends_at,clock):'';
                          return <SeatingSwitch key={branch+s.id} slot={s} item={item} branch={branch} canManage={canManage&&(canTransact||item?.published===false)} canTransact={canTransact} reload={reloadSlots} range={format(s.starts_at!,clock)+end}/>;
                        })}
                      </div>
                      {!slots.data.some(s=>s.starts_at&&Number.isFinite(Date.parse(s.starts_at))&&dateKey(s.starts_at)===selected&&Date.parse(s.starts_at)>Date.now())&&<p className="v2-calendar-empty">{tr("No upcoming seatings on this date.")}</p>}
                    </section>
                    <section className="v2-calendar-upcoming" aria-label={tr("Upcoming reservations")}>
                      <h2>{tr(selected<today?"Reservations":"Upcoming reservations")}</h2>
                      <p>{tr("Confirm the guest, then scan their QR")}</p>
                      {dayRows(selected).length>0?<div className="reservation-card v2-calendar-guests">
                        {[...dayRows(selected)].sort((a,b)=>Date.parse(slotFor(a)?.starts_at??'')-Date.parse(slotFor(b)?.starts_at??'')).map((row,index)=>{
                          const slot=slotFor(row),name=row.guest_name?.trim()||tr("Guest reservation");
                          const arrival=reservationArrivalDisplay(slot?.starts_at,slot?.ends_at);
                          const canCheckIn=canTransact&&row.status==='confirmed'&&arrival==='open';
                          const time=slot?.starts_at&&Number.isFinite(Date.parse(slot.starts_at))?format(slot.starts_at,{hour:'numeric',minute:'2-digit',hour12:true}):'—';
                          return <article className="v2-calendar-guest" key={row.id}>
                            <span className="reservation-avatar" data-avatar={index%3} aria-hidden="true">{Array.from(name)[0].toUpperCase()}</span>
                            <div><h3>{name}</h3><p>{time} · {row.guests!=null?tr('{count} guests',{count:row.guests}):tr("Guests unavailable")}{row.status!=='confirmed'?' · '+tr(statusLabel(row.status??'unknown')):''}</p>
                              {row.status==='confirmed'&&arrival==='early'&&<small className="v2-calendar-arrival">{tr("Check-in opens 30 minutes before the reservation")}</small>}
                            </div>
                            <button type="button" className="v2-calendar-guest-action" onClick={()=>canCheckIn?setConfirmGuest(row.id):(setDetailId(row.id),window.scrollTo(0,0))}>{tr(canCheckIn?"Check in":"Booking details")}</button>
                            {confirmGuest===row.id&&canCheckIn&&<div className="v2-calendar-confirm"><strong>{tr("Are you {name}?",{name})}</strong><p>{tr("Confirm the guest before scanning their QR.")}</p><button type="button" onClick={()=>{setConfirmGuest(null);onCheckIn();}}>{tr("Yes, scan their QR")}</button><button type="button" onClick={()=>setConfirmGuest(null)}>{tr("Not them")}</button></div>}
                          </article>;
                        })}
                      </div>:<p role="status" className="v2-calendar-empty">{tr("No reservations for this date.")}</p>}
                    </section>
                  </div>
                </>
              ) : (
                <>
                  <div
                    className="reservation-filters"
                    role="group"
                    aria-label={tr("Filter reservations")}
                  >
                    {statuses.map((status) => (
                      <button
                        key={status}
                        aria-pressed={filter === status}
                        onClick={() => setFilter(status)}
                      >
                        {tr(status==='missed_order'?'No-show':statusLabel(status))}{' '}
                        {status === 'All'
                          ? rows.length
                          : rows.filter((r) => r.status === status).length}
                      </button>
                    ))}
                  </div>
                  <div className="v2-booking-list">
                    <HistoryList key={filter} rows={rows.filter((row)=>filter==='All'||row.status===filter)} render={listCard}/>
                  </div>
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
