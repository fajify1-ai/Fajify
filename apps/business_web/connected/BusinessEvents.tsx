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

type EventItem=MerchantRow & {menu_photo?:string;description?:string;service_paused?:boolean};
type EventConfig={starts_at?:string;ends_at?:string;max_guests?:number};
type Resource=ReturnType<typeof useResource<EventItem[]>>;

function EventHero({item,branch}:{item:EventItem;branch:string}){
 const media=useResource<{data:{items:{url:string;alt:string}[]}}>(item.menu_photo?null:branch+'/catalogue/'+item.id+'/media');
 const src=item.menu_photo||media.data?.data?.items?.[0]?.url;
 const [failed,setFailed]=useState(false);
 return <div className="v2-event-hero">{src&&!failed&&<img src={src} alt="" onError={()=>setFailed(true)} referrerPolicy="no-referrer"/>}<h2>{item.name}</h2></div>;
}

export default function BusinessEvents({branch,resource,slots,canManage,canTransact,onScan}:{branch:string;resource:Resource;slots:ReturnType<typeof useResource<MerchantRow[]>>;canManage:boolean;canTransact:boolean;onScan:()=>void}){
 const {tr,locale}=useBusinessLanguage();
 const [filter,setFilter]=useState<'published'|'drafts'|'all'>('published');
 const [selected,select]=useState<string>();
 const [editor,setEditor]=useState<{item:EventItem|null}|null>(null);
 const [message,setMessage]=useState('');
 const [section,setSection]=useState<'overview'|'schedule'|'tickets'>('overview');
 const events=(resource.data??[]).filter(item=>item.kind==='event'&&item.active!==false);
 const item=events.find(i=>i.id===selected);
 const config=useScoped<EventConfig>(item&&canManage&&branch?branch+'/events/'+item.id:null);
 const date=(s?:string)=>s&&Number.isFinite(Date.parse(s))?new Date(s).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Lagos'}):tr('Schedule not available');
 const open=(id?:string)=>{select(id);setMessage('');setSection('overview');window.scrollTo(0,0)};
 const displayed=events.filter(i=>filter==='all'||Boolean(i.published)===(filter==='published'));
 return <div className="v2-events">
 {!branch?<p>{tr('Select a branch to manage menu items.')}</p>:
 <State loading={resource.loading} error={resource.error} retry={resource.reload}>
 {item?<section className="v2-event-detail" data-section={section}>
  <button className="v2-back" onClick={()=>open(undefined)}>← {tr('Events')}</button>
  {section==='overview'?<EventHero item={item} branch={branch}/>:<div className="v2-event-detail-title"><p>{item.name}</p><h2>{tr(section==='schedule'?'When and where':'Tickets')}</h2></div>}
  {message&&<p role="status" className="v2-event-notice">{message}</p>}
  {canManage&&<div className="v2-event-tabs" role="group" aria-label={tr('Event setup')} >{(['overview','schedule','tickets'] as const).map((part,i)=><button key={part} aria-pressed={section===part} onClick={()=>setSection(part)}><span>{i+1}</span>{tr(part==='overview'?'Overview':part==='schedule'?'When and where':'Tickets')}</button>)}</div>}
  {section==='overview'&&<><article className="faji-card"><h2>{tr('Event details')}</h2><p>{item.description}</p><strong>{item.price_minor!=null?money(item.price_minor,item.currency):tr('Price unavailable')}</strong>
   {canManage&&<State error={config.errorStatus===404?'':config.error} loading={config.loading} retry={config.reload}>
    <p>{tr('Event start')}: {date(config.data?.starts_at)}</p><p>{tr('Event end')}: {date(config.data?.ends_at)}</p>
    {config.data?.max_guests!=null&&<p>{tr('Maximum guests')}: {config.data.max_guests}</p>}
   </State>}
   <p>{tr(item.published&&!item.service_paused?'Available':item.service_paused?'Paused':'Draft')}</p>
  </article>
  <div className="v2-page-links">{canTransact&&<button onClick={onScan}>{tr('Scan QR')}</button>}{canManage&&<button onClick={()=>setEditor({item})}>{tr('Edit event')}</button>}</div>
  {canManage&&<button type="button" className="v2-event-next" onClick={()=>setSection('schedule')}>{tr('When and where')} <span aria-hidden="true">›</span></button>}</>}
  {canManage&&section==='schedule'&&<State loading={config.loading} error={config.errorStatus===404?'':config.error} retry={config.reload}><EventSchedule key={item.id+JSON.stringify(config.data)} branch={branch} item={item} config={config.data} onSaved={()=>{config.reload();setSection('tickets')}}/></State>}
  {canManage&&section==='tickets'&&<><article className="faji-card v2-ticket-note"><h2>{tr('Tickets')}</h2><p>{tr('Ticket price')}</p><strong>{item.price_minor!=null?money(item.price_minor,item.currency):tr('Price unavailable')}</strong><p>{tr('Set the capacity for this event. Fajify checks existing ticket commitments before saving.')}</p><button type="button" className="faji-outline" onClick={()=>setEditor({item})}>{tr('Edit event')}</button></article><State loading={slots.loading} error={slots.error} retry={slots.reload}><SlotControls expanded branch={branch} canTransact={canTransact} slots={(slots.data??[]).filter(s=>s.catalogue_id===item.id)} items={[item]} reload={slots.reload}/></State><button type="button" className="v2-event-next" onClick={()=>setSection('overview')}>{tr('Review event')} <span aria-hidden="true">›</span></button></>}
 </section>:<>
  <div className="v2-event-actions"><div className="v2-branch-pills" role="group" aria-label={tr('Event list filter')}>{(['published','drafts','all'] as const).map(v=><button key={v} aria-pressed={filter===v} onClick={()=>setFilter(v)}>{tr(v==='published'?'Published':v==='drafts'?'Drafts':'All')} ({events.filter(i=>v==='all'||Boolean(i.published)===(v==='published')).length})</button>)}</div>{canManage&&<button className="faji-primary" onClick={()=>setEditor({item:null})}>＋ {tr('Create event')}</button>}</div>
  {message&&<p role="status">{message}</p>}
  <div className="v2-event-cards">{displayed.map(event=><article key={event.id} className="v2-event-card"><EventHero item={event} branch={branch}/><div className="v2-event-info"><small>{tr(event.published&&!event.service_paused?'Available':event.service_paused?'Paused':'Draft')}</small><strong>{event.price_minor!=null?money(event.price_minor,event.currency):tr('Price unavailable')}</strong><button onClick={()=>open(event.id)}>{tr('Open')} ›</button></div></article>)}</div>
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
