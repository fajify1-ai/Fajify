'use client';
import {useRef,useState,type FormEvent} from 'react';
import {money,platform,useResource} from '@faji/web-ui/client';
import type {MerchantRow} from '@faji/web-ui/types';
import {BusinessState as State} from './BusinessLoading';
import {useBusinessLanguage} from './businessLanguage';
import {MenuSheet} from './MenuView';
import {SlotControls} from './Features';
import {useScoped} from './workspace';
import {eventInputTime,eventScheduleInput} from './eventSchedule';
import DashboardIcon from './DashboardIcon';
import {eventOverviewEntries} from './EventOverview';

type EventItem=MerchantRow & {menu_photo?:string;description?:string;service_paused?:boolean};
type EventConfig={starts_at?:string;ends_at?:string;max_guests?:number};
type Resource=ReturnType<typeof useResource<EventItem[]>>;

function EventHero({item,branch,back,subtitle,badge}:{item:EventItem;branch:string;back?:()=>void;subtitle?:string;badge?:string}){
 const {tr}=useBusinessLanguage();
 const media=useResource<{data:{items:{url:string;alt:string}[]}}>(item.menu_photo||!branch?null:branch+'/catalogue/'+item.id+'/media');
 const src=item.menu_photo||media.data?.data?.items?.[0]?.url;
 const [failed,setFailed]=useState<string|null>(null);
 return <div className="v2-event-hero">{src&&failed!==src&&<img src={src} alt="" onError={()=>setFailed(src)} referrerPolicy="no-referrer"/>}{back&&<button className="v2-hero-back" onClick={back} aria-label={tr("Back")}>←</button>}{badge&&<span className="v2-featured-badge">{badge}</span>}<div className="v2-event-hero-copy"><h2>{item.name}</h2>{subtitle&&<p>{subtitle}</p>}</div></div>;
}

export default function BusinessEvents({branch,resource,slots,canManage,canTransact,onScan,initialEventId,initialCreate=false}:{initialEventId?:string;initialCreate?:boolean;branch:string;resource:Resource;slots:ReturnType<typeof useResource<MerchantRow[]>>;canManage:boolean;canTransact:boolean;onScan:(id:string)=>void}){
 const {tr,locale}=useBusinessLanguage();
 const [filter,setFilter]=useState<'published'|'drafts'|'all'>('published');
 const [selected,select]=useState<string|undefined>(initialEventId);
 const [editor,setEditor]=useState<{item:EventItem|null}|null>(initialCreate&&canManage?{item:null}:null);
 const [message,setMessage]=useState('');
 const [section,setSection]=useState<'overview'|'schedule'|'tickets'>('overview');
 const events=(resource.data??[]).filter(item=>item.kind==='event'&&item.active!==false);
 const item=events.find(i=>i.id===selected);
 const config=useScoped<EventConfig>(item&&canManage&&branch?branch+'/events/'+item.id:null);
 const date=(s?:string)=>s&&Number.isFinite(Date.parse(s))?new Date(s).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Lagos'}):tr('Schedule not available');
 const open=(id?:string)=>{select(id);setMessage('');setSection('overview');window.scrollTo(0,0)};
 const entry=item?eventOverviewEntries([item],slots.data??[],Date.now())[0]:undefined;
 const displayed=events.filter(i=>filter==='all'||Boolean(i.published)===(filter==='published'));
 const eventEntries=new Map(eventOverviewEntries(events,slots.data??[],Date.now()).map(entry=>[entry.item.id,entry]));
 return <div className="v2-events">
 {!branch?<p>{tr('Select a branch to manage menu items.')}</p>:
 <State loading={resource.loading} error={resource.error} retry={resource.reload}>
 {item?<section className="v2-event-detail" data-section={section}>
  {section==='overview'?<EventHero item={item} branch={branch} back={()=>open(undefined)} subtitle={date(config.data?.starts_at??entry?.slot?.starts_at)} badge={tr(item.published&&!item.service_paused?'Available':item.service_paused?'Paused':'Draft')}/>:<><button className="v2-back" onClick={()=>setSection('overview')}>← {tr('Events')}</button><div className="v2-event-detail-title"><p>{item.name}</p><h2>{tr(section==='schedule'?'When and where':'Tickets')}</h2></div></>}
  {message&&<p role="status" className="v2-event-notice">{message}</p>}
  {canManage&&section!=='overview'&&<div className="v2-event-tabs" role="group" aria-label={tr('Event setup')} >{(['overview','schedule','tickets'] as const).map((part,i)=><button key={part} aria-pressed={section===part} onClick={()=>setSection(part)}><span>{i+1}</span>{tr(part==='overview'?'Overview':part==='schedule'?'When and where':'Tickets')}</button>)}</div>}
  {section==='overview'&&<div className="v2-event-detail-columns"><div className="v2-event-detail-left">
   <article className="faji-card v2-event-capacity"><div className="overview-heading"><h2>{tr(entry&&entry.sessions>1?'Tickets · remaining sessions':'Tickets')}</h2><strong>{entry?.capacity!=null&&entry.reserved!=null?entry.reserved+' / '+entry.capacity:'—'}</strong></div>
    {entry?.capacity!=null&&entry.reserved!=null&&<div className="overview-capacity" role="progressbar" aria-label={tr('Reserved capacity')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={entry.capacity?Math.min(100,Math.round(entry.reserved/entry.capacity*100)):0}><span style={{width:(entry.capacity?Math.min(100,entry.reserved/entry.capacity*100):0)+'%'}}/></div>}
    <div className="v2-event-data-row"><span>{tr('Ticket price')}</span><strong>{item.price_minor!=null?money(item.price_minor,item.currency):tr('Price unavailable')}</strong></div>
    {canManage&&<State error={config.errorStatus===404?'':config.error} loading={config.loading} retry={config.reload}>
     {config.data?.max_guests!=null&&<div className="v2-event-data-row"><span>{tr('Maximum guests')}</span><strong>{config.data.max_guests}</strong></div>}
     <div className="v2-event-data-row"><span>{tr('Event end')}</span><strong>{date(config.data?.ends_at)}</strong></div>
    </State>}
    {item.description&&<p>{item.description}</p>}
   </article>
   <div className="v2-event-detail-actions">
    {canManage&&<button className="overview-card" onClick={()=>setEditor({item})}><span><DashboardIcon name="Menu"/></span>{tr('Edit event')}</button>}
    {canTransact&&<button className="overview-card v2-scan-action" onClick={()=>onScan(item.id)}><span><DashboardIcon name="QR"/></span>{tr('Scan QR')}</button>}
    {canManage&&<button className="overview-card" onClick={()=>setSection('tickets')}><span><DashboardIcon name="order"/></span>{tr('Tickets')}</button>}
   </div>
  </div>
  {canManage&&<div className="v2-event-detail-right"><p className="v2-detail-caption">{tr('Event setup')}</p><div className="v2-account-links">
   <button onClick={()=>setSection('schedule')}><DashboardIcon name="clock"/>{tr('When and where')}<span aria-hidden="true">›</span></button>
   <button onClick={()=>setSection('tickets')}><DashboardIcon name="order"/>{tr('Tickets')}<span aria-hidden="true">›</span></button>
   <button onClick={()=>setEditor({item})}><DashboardIcon name="Menu"/>{tr('Event details')}<span aria-hidden="true">›</span></button>
  </div><button className="faji-outline v2-event-edit" onClick={()=>setEditor({item})}>{tr('Edit event')}</button></div>}
  </div>}
  {canManage&&section==='schedule'&&<State loading={config.loading} error={config.errorStatus===404?'':config.error} retry={config.reload}><EventSchedule key={item.id+JSON.stringify(config.data)} branch={branch} item={item} config={config.data} onSaved={()=>{config.reload();setSection('tickets')}}/></State>}
  {canManage&&section==='tickets'&&<><article className="faji-card v2-ticket-note"><h2>{tr('Tickets')}</h2><p>{tr('Ticket price')}</p><strong>{item.price_minor!=null?money(item.price_minor,item.currency):tr('Price unavailable')}</strong><p>{tr('Set the capacity for this event. Fajify checks existing ticket commitments before saving.')}</p><button type="button" className="faji-outline" onClick={()=>setEditor({item})}>{tr('Edit event')}</button></article><State loading={slots.loading} error={slots.error} retry={slots.reload}><SlotControls expanded branch={branch} canTransact={canTransact} slots={(slots.data??[]).filter(s=>s.catalogue_id===item.id)} items={[item]} reload={slots.reload}/></State><button type="button" className="v2-event-next" onClick={()=>setSection('overview')}>{tr('Review event')} <span aria-hidden="true">›</span></button></>}
 </section>:<>
  <div className="v2-event-actions"><div className="v2-branch-pills" role="group" aria-label={tr('Event list filter')}>{(['published','drafts','all'] as const).map(v=><button key={v} aria-pressed={filter===v} onClick={()=>setFilter(v)}>{tr(v==='published'?'Published':v==='drafts'?'Drafts':'All')} ({events.filter(i=>v==='all'||Boolean(i.published)===(v==='published')).length})</button>)}</div>{canManage&&<button className="faji-primary" onClick={()=>setEditor({item:null})}>＋ {tr('Create event')}</button>}</div>
  {message&&<p role="status">{message}</p>}
  <div className="v2-event-cards">{displayed.map(event=>{const entry=eventEntries.get(event.id);const valid=entry?.capacity!=null&&entry.reserved!=null;const percent=valid&&entry.capacity?Math.min(100,Math.round(entry.reserved!/entry.capacity*100)):0;return <article key={event.id} className="v2-event-card"><button className="v2-event-card-cover" onClick={()=>open(event.id)} aria-label={tr('Open')+' '+event.name}><EventHero item={event} branch={branch}/></button><div className="v2-event-info"><div className="v2-event-card-meta"><small>{entry?.slot?.starts_at?tr(entry.phase==='current'?'Current availability':'Next availability')+' · '+date(entry.slot.starts_at):date(undefined)}</small><span className={'v2-event-card-status'+(event.published&&!event.service_paused?' is-published':'')}>{tr(event.published&&!event.service_paused?'Available':event.service_paused?'Paused':'Draft')}</span></div>{valid&&<div className="overview-capacity" role="progressbar" aria-label={tr('Reserved capacity')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{width:percent+'%'}}/></div>}<div className="v2-event-card-meta"><small>{valid?entry.reserved+' / '+entry.capacity+' '+tr(entry.sessions>1?'Booked · remaining sessions':'Booked'):event.price_minor!=null?money(event.price_minor,event.currency):tr('Price unavailable')}</small><button onClick={()=>open(event.id)}>{tr('Open')} ›</button></div></div></article>})}</div>
  {!displayed.length&&<article className="faji-card"><p>{tr('No events in this view.')}</p></article>}
 </>}
 </State>}
 {editor&&canManage&&branch&&<MenuSheet branch={branch} item={editor.item} items={resource.data??[]} initialKind="event" eventFlow canTransact={canTransact} onClose={()=>setEditor(null)} reload={(msg,id)=>{resource.reload();config.reload();setMessage(msg);select(id);setSection(editor.item?'overview':'schedule');setFilter('all')}}/>}
 </div>;
}

function EventSchedule({branch,item,config,onSaved}:{branch:string;item:EventItem;config:EventConfig|null;onSaved:()=>void}){
 const {tr}=useBusinessLanguage();
 const [saving,setSaving]=useState(false),[error,setError]=useState('');
 const lock=useRef(false);
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(lock.current)return;
  const data=new FormData(e.currentTarget),payload=eventScheduleInput(String(data.get('start')),String(data.get('end')),String(data.get('guests')));
  if(!payload){setError(tr('Enter a valid schedule and maximum guest count.'));return;}
  lock.current=true;setSaving(true);setError('');
  try{await platform(branch+'/events/'+item.id,payload,'PATCH');onSaved();}
  catch(e){setError(e instanceof Error?tr(e.message):tr('Unable to save.'));}
  finally{lock.current=false;setSaving(false);}
 }
 return <form className="faji-card v2-event-schedule" onSubmit={submit}>
  <h2>{tr('When and where')}</h2><p>{tr('Times are in Lagos time (WAT, UTC+1).')}</p>
  <label>{tr('Event start')}<input type="datetime-local" name="start" step="any" defaultValue={eventInputTime(config?.starts_at)} required disabled={saving}/></label>
  <label>{tr('Event end')}<input type="datetime-local" name="end" step="any" defaultValue={eventInputTime(config?.ends_at)} required disabled={saving}/></label>
  <label>{tr('Maximum guests')}<input type="number" name="guests" min={1} max={1000000} defaultValue={config?.max_guests} required disabled={saving}/></label>
  <p>{tr('This event is linked to the selected branch.')}</p>
  {error&&<p role="alert">{error}</p>}
  <button className="faji-primary" disabled={saving}>{tr(saving?'Saving…':'Save and continue')}</button>
 </form>;
}
