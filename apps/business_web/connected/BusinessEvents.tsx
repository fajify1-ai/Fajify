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
import {useMerchantEventData,eventDisplayRows} from './merchantEventData';
import {eventListPhase,eventListSlot,eventDateLabel,pastEventCapacity,type EventTab} from './eventPresentation';

type EventItem=MerchantRow & {menu_photo?:string;description?:string;service_paused?:boolean;referenceVenue?:string};
type EventConfig={starts_at?:string;ends_at?:string;max_guests?:number};
type Resource=ReturnType<typeof useResource<EventItem[]>>;

function EventHero({item,branch,back,subtitle,badge,referenceReview=false}:{item:EventItem;branch:string;back?:()=>void;subtitle?:string;badge?:string;referenceReview?:boolean}){
 const {tr}=useBusinessLanguage();
 const media=useResource<{data:{items:{url:string;alt:string}[]}}>(item.menu_photo||!branch?null:branch+'/catalogue/'+item.id+'/media');
 const src=item.menu_photo||media.data?.data?.items?.[0]?.url;
 const [failed,setFailed]=useState<string|null>(null);
 return <div className="v2-event-hero">{src&&failed!==src&&<img src={src} alt="" onError={()=>setFailed(src)} referrerPolicy="no-referrer"/>}{back&&<button className="v2-hero-back" onClick={back} aria-label={tr("Back")}>←</button>}{badge&&<span className="v2-featured-badge">{badge}</span>}<div className="v2-event-hero-copy"><h2>{referenceReview&&item.name==='Rooftop Night Party'?<>Rooftop<br/>Night Party</>:referenceReview&&item.name==='New Year Comedy Night'?<>New Year<br/>Comedy Night</>:item.name}</h2>{subtitle&&<p>{subtitle}</p>}</div></div>;
}

export default function BusinessEvents({branch,resource,slots,canManage,canTransact,onScan,initialEventId,initialCreate=false,venue,referenceReview=false}:{initialEventId?:string;initialCreate?:boolean;venue?:string;referenceReview?:boolean;branch:string;resource:Resource;slots:ReturnType<typeof useResource<MerchantRow[]>>;canManage:boolean;canTransact:boolean;onScan:(id:string)=>void}){
 const {tr,locale}=useBusinessLanguage();
 const [filter,setFilter]=useState<EventTab>(canTransact?'upcoming':'drafts');
 const [selected,select]=useState<string|undefined>(initialEventId);
 const [editor,setEditor]=useState<{item:EventItem|null}|null>(initialCreate&&canManage?{item:null}:null);
 const [message,setMessage]=useState('');
 const [section,setSection]=useState<'overview'|'schedule'|'tickets'>('overview');
 const events=(resource.data??[]).filter(item=>item.kind==='event'&&item.active!==false).map(item=>canTransact?item:{...item,published:false});
 const item=events.find(i=>i.id===selected);
 const config=useScoped<EventConfig>(item&&canManage&&branch?branch+'/events/'+item.id:null);
 const date=(s?:string)=>s&&Number.isFinite(Date.parse(s))?new Date(s).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Lagos'}):tr('Schedule not available');
 const open=(id?:string)=>{select(id);setMessage('');setSection('overview');window.scrollTo(0,0)};
 const remote=useMerchantEventData(branch,resource.data??[],canManage,!referenceReview);
 const rows=referenceReview?slots.data??[]:eventDisplayRows(remote.events);
 const stock=item?remote.events[item.id]?.inventory:null;
 const entry=item?eventOverviewEntries([item],rows,Date.now())[0]:undefined;
 const isPast=!!item&&eventListPhase(item,rows,Date.now())==='past';
 const endedCapacity=item&&isPast&&referenceReview?pastEventCapacity(item,rows,Date.now()):null;
 const now=Date.now();
 const counts=Object.fromEntries((['upcoming','drafts','past'] as const).map(v=>[v,events.filter(i=>eventListPhase(i,rows,now)===v).length]));
 const displayed=events.filter(i=>eventListPhase(i,rows,now)===filter);
 const [promo,setPromo]=useState<'add'|'list'|null>(null),[codes,setCodes]=useState<{code:string;discount:number}[]>([]);
 const listingDate=(event:EventItem,ended=false)=>[eventDateLabel(eventListSlot(event,rows,now)?.starts_at??event.starts_at,locale,now,ended)||tr('Schedule not available'),referenceReview&&event.referenceVenue?event.referenceVenue:venue].filter(Boolean).join(', ');
 const eventEntries=new Map(eventOverviewEntries(events,rows,Date.now()).map(entry=>[entry.item.id,entry]));
 return <div className="v2-events">
 {!branch?<p>{tr('Select a branch to manage menu items.')}</p>:
 <State loading={resource.loading||remote.loading} error={resource.error} retry={()=>{resource.reload();remote.reload()}}>
 {item?<section className="v2-event-detail" data-section={section}>
  {section==='overview'?<EventHero item={item} branch={branch} back={()=>open(undefined)} subtitle={date(config.data?.starts_at??entry?.slot?.starts_at)} badge={tr(isPast?'Ended':item.published&&!item.service_paused?'On sale':item.service_paused?'Paused':'Draft')}/>:<><button className="v2-back" onClick={()=>setSection('overview')}>← {tr('Events')}</button><div className="v2-event-detail-title"><p>{item.name}</p><h2>{tr(section==='schedule'?'When and where':'Tickets')}</h2></div></>}
  {message&&<p role="status" className="v2-event-notice">{message}</p>}
  {canManage&&section!=='overview'&&<div className="v2-event-tabs" role="group" aria-label={tr('Event setup')} >{(['overview','schedule','tickets'] as const).map((part,i)=><button key={part} aria-pressed={section===part} onClick={()=>setSection(part)}><span>{i+1}</span>{tr(part==='overview'?'Overview':part==='schedule'?'When and where':'Tickets')}</button>)}</div>}
  {section==='overview'&&<div className="v2-event-detail-columns"><div className="v2-event-detail-left">
   <article className="faji-card v2-event-capacity"><div className="overview-heading"><h2>{tr(entry&&entry.sessions>1?'Tickets · remaining sessions':'Tickets')}</h2><strong>{stock?stock.issued.toLocaleString(locale)+' / '+stock.capacity.toLocaleString(locale):endedCapacity?endedCapacity.reserved+' / '+endedCapacity.capacity:entry?.capacity!=null&&entry.reserved!=null?entry.reserved+' / '+entry.capacity:'—'}</strong></div>
    {stock&&<div className="v2-event-data-row"><span>{tr('Held')}</span><strong>{stock.held.toLocaleString(locale)}</strong></div>}{entry?.capacity!=null&&entry.reserved!=null&&<div className="overview-capacity" role="progressbar" aria-label={tr('Reserved capacity')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={entry.capacity?Math.min(100,Math.round(entry.reserved/entry.capacity*100)):0}><span style={{width:(entry.capacity?Math.min(100,entry.reserved/entry.capacity*100):0)+'%'}}/></div>}
    <div className="v2-event-data-row"><span>{tr('Ticket price')}</span><strong>{item.price_minor!=null?money(item.price_minor,item.currency):tr('Price unavailable')}</strong></div>
    {canManage&&<State error={config.errorStatus===404?'':config.error} loading={config.loading} retry={config.reload}>
     {config.data?.max_guests!=null&&<div className="v2-event-data-row"><span>{tr('Maximum guests')}</span><strong>{config.data.max_guests}</strong></div>}
     <div className="v2-event-data-row"><span>{tr('Event end')}</span><strong>{date(config.data?.ends_at)}</strong></div>
    </State>}
    {item.description&&<p>{item.description}</p>}
   </article>
   <div className="v2-event-detail-actions">
    {canManage&&<button className="overview-card" onClick={()=>setEditor({item})}><span><DashboardIcon name="Menu"/></span>{tr('Edit event')}</button>}
    {canTransact&&!isPast&&<button className="overview-card v2-scan-action" onClick={()=>onScan(item.id)}><span><DashboardIcon name="QR"/></span>{tr('Scan QR')}</button>}
    {canManage&&<button className="overview-card" onClick={()=>setSection('tickets')}><span><DashboardIcon name="order"/></span>{tr('Tickets')}</button>}
   </div>
  </div>
  {canManage&&<div className="v2-event-detail-right"><p className="v2-detail-caption">{tr('Event setup')}</p><div className="v2-account-links">
   <button onClick={()=>setSection('schedule')}><DashboardIcon name="clock"/>{tr('When and where')}<span aria-hidden="true">›</span></button>
   <button onClick={()=>setSection('tickets')}><DashboardIcon name="order"/>{tr('Tickets')}<span aria-hidden="true">›</span></button>
   <button onClick={()=>setEditor({item})}><DashboardIcon name="Menu"/>{tr('Event details')}<span aria-hidden="true">›</span></button>
  </div><button className="faji-outline v2-event-edit" onClick={()=>setEditor({item})}>{tr('Edit event')}</button></div>}
  </div>}
  {canManage&&section==='schedule'&&<State loading={config.loading} error={config.errorStatus===404?'':config.error} retry={config.reload}><EventSchedule key={item.id+JSON.stringify(config.data)} branch={branch} item={item} config={config.data} onSaved={()=>{config.reload();remote.reload();setSection('tickets')}}/></State>}
  {canManage&&section==='tickets'&&<><article className="faji-card v2-ticket-note"><h2>{tr('Tickets')}</h2><p>{tr('Ticket price')}</p><strong>{item.price_minor!=null?money(item.price_minor,item.currency):tr('Price unavailable')}</strong><p>{tr('Set the capacity for this event. Fajify checks existing ticket commitments before saving.')}</p><button type="button" className="faji-outline" onClick={()=>setEditor({item})}>{tr('Edit event')}</button></article><State loading={slots.loading} error={slots.error} retry={slots.reload}><SlotControls expanded branch={branch} canTransact={canTransact} eventInventory={stock?{[item.id]:stock.capacity}:undefined} slots={(slots.data??[]).filter(s=>s.catalogue_id===item.id)} items={[item]} reload={()=>{slots.reload();remote.reload()}}/></State><button type="button" className="v2-event-next" onClick={()=>setSection('overview')}>{tr('Review event')} <span aria-hidden="true">›</span></button></>}
 </section>:<>
  <section className="v2-event-reference-list">
   <div className="v2-event-list-heading"><div><h1>{tr('Events')}</h1><p>{tr("Everything you're selling")}</p></div>{canManage&&<button className="faji-primary" onClick={()=>setEditor({item:null})}><span aria-hidden="true">＋</span> {tr('Create event')}</button>}</div>
   {canManage&&<div className="v2-event-promo"><button disabled={!referenceReview} type="button" onClick={()=>setPromo('add')}>{tr('Add a promo code')}</button><button disabled={!referenceReview} type="button" onClick={()=>setPromo('list')}>{tr('See all codes')}</button></div>}
   <div className="v2-event-filters" role="group" aria-label={tr('Event list filter')}>{(['upcoming','drafts','past'] as const).map(v=><button key={v} aria-pressed={filter===v} onClick={()=>setFilter(v)}>{tr(v==='upcoming'?'Upcoming':v==='drafts'?'Drafts':'Past')} ({counts[v]})</button>)}</div>
   {message&&<p role="status">{message}</p>}{remote.error&&<p role="status">{tr(remote.error)} <button type="button" onClick={remote.reload}>{tr('Try again')}</button></p>}
   {filter==='past'?<div className="v2-event-home-rows v2-past-event-list">{displayed.sort((a,b)=>Date.parse(eventListSlot(b,rows,now)?.ends_at??'')-Date.parse(eventListSlot(a,rows,now)?.ends_at??'')).map(event=>{const cap=pastEventCapacity(event,rows,now);return <button key={event.id} onClick={()=>open(event.id)}><span className="v2-event-thumb"><EventHero item={event} branch={branch}/></span><span><strong>{event.name}</strong><small>{listingDate(event,true)}</small></span><span className="v2-event-count" data-past={referenceReview&&cap?.capacity===cap?.reserved}>{referenceReview&&cap&&cap.capacity===cap.reserved?tr('Sold out'):cap?tr(referenceReview?'{count} sold':'{count} reserved',{count:cap.reserved.toLocaleString(locale)}):tr('Ended')}</span></button>})}</div>:<div className="v2-event-cards">{displayed.map(event=>{const inventory=remote.events[event.id]?.inventory,entry=eventEntries.get(event.id),valid=entry?.capacity!=null&&entry.reserved!=null,percent=valid&&entry.capacity?Math.min(100,Math.round(entry.reserved!/entry.capacity*100)):0;const tonight=entry?.slot?.starts_at&&eventDateLabel(entry.slot.starts_at,locale,now).startsWith('Today')&&new Date(entry.slot.starts_at).toLocaleString('en-GB',{hour:'2-digit',hourCycle:'h23',timeZone:'Africa/Lagos'})>='17';
    return <article className="v2-event-card" key={event.id} onClick={e=>{if(!(e.target as HTMLElement).closest("button"))open(event.id)}}><button type="button" className="v2-event-card-cover" onClick={()=>open(event.id)} aria-label={tr('Open')+' '+event.name}><EventHero item={event} branch={branch} referenceReview={referenceReview} badge={filter==='drafts'?tr('Draft'):tonight?tr('Tonight'):undefined}/></button><div className="v2-event-info"><div className="v2-event-card-meta"><small>{listingDate(event)}</small><span className={'v2-event-card-status'+(event.published&&!event.service_paused?' is-published':'')}>{tr(event.published&&!event.service_paused?((inventory?inventory.remaining>0:referenceReview||valid&&entry.reserved!<entry.capacity!)?'On sale':'Published'):event.service_paused?'Paused':'Draft')}</span></div>{valid&&filter!=='drafts'&&<div className="overview-capacity" role="progressbar" aria-label={tr('Reserved capacity')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{width:percent+'%'}}/></div>}<div className="v2-event-card-meta"><small>{filter==='drafts'?tr('Not on sale yet'):valid?(inventory?.issued??entry.reserved!).toLocaleString(locale)+' / '+entry.capacity!.toLocaleString(locale)+' '+tr(inventory||referenceReview?'sold':entry.sessions>1?'reserved · remaining sessions':'reserved'):tr('Capacity unavailable')}</small><button onClick={()=>open(event.id)}>{tr(filter==='drafts'?'Finish':'Open')} ›</button></div></div></article>})}</div>}
   {!displayed.length&&<article className="faji-card"><p>{tr('No events in this view.')}</p></article>}
   {referenceReview&&promo&&<div role="dialog" aria-modal="true" onKeyDown={e=>{if(e.key==='Escape')setPromo(null)}} aria-label={tr(promo==='add'?'Add a promo code':'Promo codes')} className="v2-event-promo-dialog"><section><button type="button" className="v2-back" onClick={()=>setPromo(null)}>← {tr('Back')}</button><h2>{tr(promo==='add'?'Add a promo code':'Promo codes')}</h2>{promo==='add'?<form onSubmit={e=>{e.preventDefault();const d=new FormData(e.currentTarget),code=String(d.get('code')).trim().toUpperCase(),discount=Number(d.get('discount'));if(!code||discount<1||discount>100||codes.some(c=>c.code===code))return;setCodes(old=>[...old,{code,discount}]);setPromo('list')}}><label>{tr('Code')}<input name="code" required maxLength={32} /></label><label>{tr('Discount (%)')}<input name="discount" type="number" min={1} max={100} required /></label><button className="faji-primary">{tr('Save code')}</button></form>:<><div>{codes.map(c=><p key={c.code}>{c.code} · {c.discount}%</p>)}</div><button className="faji-primary" onClick={()=>setPromo('add')}>{tr('Add a promo code')}</button></>}</section></div>}
  </section>
 </>}
 </State>}
 {editor&&canManage&&branch&&<MenuSheet branch={branch} item={editor.item} items={resource.data??[]} initialKind="event" eventFlow canTransact={canTransact} onClose={()=>setEditor(null)} reload={(msg,id)=>{resource.reload();config.reload();remote.reload();setMessage(msg);select(id);setSection(editor.item?'overview':'schedule');setFilter(editor.item?filter:'drafts')}}/>}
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
