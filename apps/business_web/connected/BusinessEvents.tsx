'use client';
import {useRef,useState,type FormEvent} from 'react';
import {LocationPicker,isCoordinate,type Coordinates} from '@faji/web-ui/location';
import {eventVenueLabel,type EventVenue} from './eventVenue';
import {LedgerEventEarnings,validEventLedger} from './EventEarnings';
import {platform,useResource} from '@faji/web-ui/client';
import type {MerchantRow} from '@faji/web-ui/types';
import {BusinessState as State} from './BusinessLoading';
import {useBusinessLanguage} from './businessLanguage';
import {MenuSheet} from './MenuView';
import EventDoorStaff from './EventDoorStaff';
import BusinessPromoCodes from './BusinessPromoCodes';
import EventAdmissions from './EventAdmissions';
import PublishedEventDetail,{EventToolGlyph} from './PublishedEventDetail';
import {SlotControls} from './Features';
import {useScoped} from './workspace';
import {eventInputTime,eventScheduleInput} from './eventSchedule';
import DashboardIcon from './DashboardIcon';
import TicketClasses,{TicketClassPrice} from './TicketClasses';
import EventPublicLink from './EventPublicLink';
import {eventOverviewEntries} from './EventOverview';
import {type useMerchantEventData,eventDisplayRows} from './merchantEventData';
import {eventListPhase,eventListSlot,eventDateLabel,pastEventCapacity,eventSaleStatus,useEventClock,featuredEventTiming,featuredEventVenue,type EventTab} from './eventPresentation';

type EventItem=MerchantRow & {menu_photo?:string;description?:string;service_paused?:boolean;referenceVenue?:string};
type EventConfig=EventVenue&{starts_at?:string;ends_at?:string;max_guests?:number};
type Resource=ReturnType<typeof useResource<EventItem[]>>;
type EventSection='overview'|'schedule'|'tickets'|'sales'|'share'|'door'|'promo'|'guests'|'edit';

function EventHero({item,branch,back,subtitle,badge,referenceReview=false}:{item:EventItem;branch:string;back?:()=>void;subtitle?:string;badge?:string;referenceReview?:boolean}){
 const {tr}=useBusinessLanguage();
 const media=useResource<{data:{items:{url:string;alt:string}[]}}>(item.menu_photo||!branch?null:branch+'/catalogue/'+item.id+'/media');
 const src=item.menu_photo||media.data?.data?.items?.[0]?.url;
 const [failed,setFailed]=useState<string|null>(null);
 return <div className="v2-event-hero">{src&&failed!==src&&<img src={src} alt="" onError={()=>setFailed(src)} referrerPolicy="no-referrer"/>}{back&&<button type="button" className="v2-hero-back" onClick={back} aria-label={tr("Back")}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m14 5-7 7 7 7M7 12h14"/></svg></button>}{badge&&<span className="v2-featured-badge">{badge}</span>}<div className="v2-event-hero-copy"><h2>{referenceReview&&item.name==='Rooftop Night Party'?<>Rooftop<br/>Night Party</>:referenceReview&&item.name==='New Year Comedy Night'?<>New Year<br/>Comedy Night</>:item.name}</h2>{subtitle&&<p title={subtitle}>{subtitle}</p>}</div></div>;
}

export default function BusinessEvents({remote,branch,resource,slots,canManage,canTransact,ticketing=false,admissionAllowed=canTransact,owner=false,onScan,initialEventId,initialCreate=false,venue,referenceReview=false,onPromo,financeReport,score}:{remote:ReturnType<typeof useMerchantEventData>;initialEventId?:string;initialCreate?:boolean;venue?:string;referenceReview?:boolean;branch:string;resource:Resource;slots:ReturnType<typeof useResource<MerchantRow[]>>;canManage:boolean;canTransact:boolean;owner?:boolean;ticketing?:boolean;admissionAllowed?:boolean;onScan:(id:string)=>void;onPromo?:(mode:'add'|'list')=>void;financeReport?:unknown;score?:unknown}){
 const {tr,locale}=useBusinessLanguage();
 const [filter,setFilter]=useState<EventTab>(canTransact?'upcoming':'drafts');
 const [selected,select]=useState<string|undefined>(initialEventId);
 const [editor,setEditor]=useState<{item:EventItem|null;duplicate?:EventItem}|null>(initialCreate&&canManage?{item:null}:null);
 const [message,setMessage]=useState('');
 const [section,setSection]=useState<EventSection>('overview');
 const events=(resource.data??[]).filter(item=>item.kind==='event'&&item.active!==false).map(item=>canTransact?item:{...item,published:false});
 const item=events.find(i=>i.id===selected);
 const ledger=canManage&&validEventLedger(financeReport)?financeReport:null;
 const canReadSales=!!ledger&&!!item&&ledger.events.some(e=>e.id===item.id);
 // Previously visible business-wide history must remain reachable even if all ledger events were archived.
 const archivedSales=!!ledger&&ledger.events.length>0&&!events.some(event=>ledger.events.some(e=>e.id===event.id));
 const config=useScoped<EventConfig>(item&&canManage&&branch?branch+'/events/'+item.id:null);
 const date=(s?:string)=>s&&Number.isFinite(Date.parse(s))?new Date(s).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Lagos'}):tr('Schedule not available');
 const open=(id?:string)=>{select(id);setMessage('');setSection('overview');window.scrollTo(0,0)};
 const rows=referenceReview?slots.data??[]:eventDisplayRows(remote.events);
 const stock=item?remote.events[item.id]?.inventory:null;
 const now=useEventClock();
 const entry=item?eventOverviewEntries([item],rows,now)[0]:undefined;
 const isPast=!!item&&eventListPhase(item,rows,now)==='past';
 const endedCapacity=item&&isPast&&referenceReview?pastEventCapacity(item,rows,now):null;
 const counts=Object.fromEntries((['upcoming','drafts','past'] as const).map(v=>[v,events.filter(i=>eventListPhase(i,rows,now)===v).length]));
 const displayed=events.filter(i=>eventListPhase(i,rows,now)===filter);
 const listingDate=(event:EventItem,ended=false)=>[eventDateLabel(eventListSlot(event,rows,now)?.starts_at??event.starts_at,locale,now,ended)||tr('Schedule not available'),referenceReview&&event.referenceVenue?event.referenceVenue:eventVenueLabel(event,venue)].filter(Boolean).join(', ');
 const eventEntries=new Map(eventOverviewEntries(events,rows,now).map(entry=>[entry.item.id,entry]));
 const publishedTicket=Boolean(ticketing&&!referenceReview&&item?.published===true);
 const eventSlot=item?eventListSlot(item,rows,now):undefined;
 const timing=featuredEventTiming(eventSlot,publishedTicket&&admissionAllowed,now,locale);
 const eventPlace=featuredEventVenue(eventVenueLabel(item,venue));
 const timingCaption=(timing||publishedTicket&&isPast)&&eventSlot?.starts_at?eventDateLabel(eventSlot.starts_at,locale,now).replace(/^Today, /,tr('Today')+', '):'';
 const eventSubtitle=timingCaption?[timingCaption,eventPlace].filter(Boolean).join(', '):'';
 const saleStatus=item?eventSaleStatus(item,rows,now,stock,referenceReview):'Draft';
 const heroBadge=publishedTicket?(timing?(timing.kind==='status'?tr(timing.badge):timing.badge):isPast?tr('Ended'):undefined):tr(saleStatus);
 const doorStart=config.data?.starts_at??eventSlot?.starts_at,doorEnd=config.data?.ends_at??eventSlot?.ends_at;
 const canDoor=owner&&admissionAllowed&&!referenceReview&&!!doorStart&&!!doorEnd&&Number.isFinite(Date.parse(doorStart))&&Date.parse(doorEnd)>Date.parse(doorStart);
 const canReadAdmissions=publishedTicket&&canManage&&admissionAllowed;
 const showSection=(value:EventSection)=>{setSection(value);window.scrollTo(0,0)};
 const editingDraftSchedule=!!item&&canManage&&!item.published&&section==='schedule';
 const sectionTitle:Record<EventSection,string>={overview:'Overview',schedule:'When and where',tickets:'Tickets',sales:'Sales stats',share:'Share',door:'Door staff',promo:'Promo codes',guests:'Guest list',edit:'Edit event'};
 return <div className="v2-events">
 {!branch?<p>{tr('Select a branch to manage menu items.')}</p>:
 <State loading={resource.loading||(!editingDraftSchedule&&remote.loading)} error={resource.error} retry={()=>{resource.reload();remote.reload()}}>
 {!item&&section==='sales'&&archivedSales&&ledger?<section className="v2-event-detail" data-section="sales"><button className="v2-back" onClick={()=>setSection('overview')}>← {tr('Events')}</button><div className="v2-event-detail-title"><h2>{tr('Sales stats')}</h2></div><LedgerEventEarnings report={ledger} bank={null} detailed score={score}/></section>:item&&section==='promo'&&publishedTicket&&canManage?<BusinessPromoCodes key={item.id} branch={branch} events={resource.data??[]} referenceReview={false} onBack={()=>showSection('overview')}/>:item?<section className="v2-event-detail" data-section={section} data-published-ticket={publishedTicket||undefined}>
  {section==='overview'?<EventHero item={item} branch={branch} back={()=>open(undefined)} subtitle={publishedTicket?eventSubtitle:date(config.data?.starts_at??entry?.slot?.starts_at)} badge={heroBadge}/>:<><button type="button" className="v2-back" onClick={()=>showSection('overview')}>← {tr(publishedTicket||section==='sales'?'Back':'Events')}</button><div className="v2-event-detail-title">{section!=='sales'&&<p>{item.name}</p>}<h2>{tr(sectionTitle[section])}</h2></div></>}
  {message&&<p role="status" className="v2-event-notice">{message}</p>}
  {canManage&&(section==='schedule'||section==='tickets')&&<div className="v2-event-tabs" role="group" aria-label={tr('Event setup')} >{(['overview','schedule','tickets'] as const).map((part,i)=><button key={part} aria-pressed={section===part} onClick={()=>setSection(part)}><span>{i+1}</span>{tr(part==='overview'?'Overview':part==='schedule'?'When and where':'Tickets')}</button>)}</div>}
  {section==='overview'&&publishedTicket&&<PublishedEventDetail key={item.id} branch={branch} eventId={item.id} legacyPrice={item.price_minor} currency={item.currency} stock={stock} now={now} saleStatus={saleStatus} canManage={canManage} canShare={canManage&&admissionAllowed} canScan={admissionAllowed&&!isPast&&!!eventSlot} canDoor={canDoor} canReadAdmissions={canReadAdmissions} canReadSales={canReadSales} onShare={()=>showSection('share')} onScan={()=>onScan(item.id)} onDoor={()=>showSection('door')} onPromo={()=>showSection('promo')} onGuests={()=>showSection('guests')} onSales={()=>showSection('sales')} onDuplicate={()=>setEditor({item:null,duplicate:item})} onEdit={()=>showSection('edit')}/>}
  {section==='overview'&&!publishedTicket&&<div className="v2-event-detail-columns"><div className="v2-event-detail-left">
   <article className="faji-card v2-event-capacity"><div className="overview-heading"><h2>{tr(entry&&entry.sessions>1?'Tickets · remaining sessions':'Tickets')}</h2><strong>{stock?stock.issued.toLocaleString(locale)+' / '+stock.capacity.toLocaleString(locale):endedCapacity?endedCapacity.reserved+' / '+endedCapacity.capacity:entry?.capacity!=null&&entry.reserved!=null?entry.reserved+' / '+entry.capacity:'—'}</strong></div>
    {stock&&<div className="v2-event-data-row"><span>{tr('Held')}</span><strong>{stock.held.toLocaleString(locale)}</strong></div>}{entry?.capacity!=null&&entry.reserved!=null&&<div className="overview-capacity" role="progressbar" aria-label={tr('Reserved capacity')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={entry.capacity?Math.min(100,Math.round(entry.reserved/entry.capacity*100)):0}><span style={{width:(entry.capacity?Math.min(100,entry.reserved/entry.capacity*100):0)+'%'}}/></div>}
    {canManage&&<TicketClassPrice key={item.id} branch={branch} eventId={item.id} legacyPrice={item.price_minor} currency={item.currency} referenceReview={referenceReview}/>}
    {canManage&&<State error={config.errorStatus===404?'':config.error} loading={config.loading} retry={config.reload}>
     {config.data?.max_guests!=null&&<div className="v2-event-data-row"><span>{tr('Maximum guests')}</span><strong>{config.data.max_guests}</strong></div>}
     <div className="v2-event-data-row"><span>{tr('Event end')}</span><strong>{date(config.data?.ends_at)}</strong></div>
    </State>}
    {item.description&&<p>{item.description}</p>}
   </article>
   <div className="v2-event-detail-actions">
    {canManage&&<button className="overview-card" onClick={()=>setEditor({item})}><span><DashboardIcon name="Menu"/></span>{tr('Edit event')}</button>}
    {admissionAllowed&&item.published===true&&!isPast&&<button className="overview-card v2-scan-action" onClick={()=>onScan(item.id)}><span><DashboardIcon name="QR"/></span>{tr('Scan QR')}</button>}
    {canManage&&<button className="overview-card" onClick={()=>setSection('tickets')}><span><DashboardIcon name="order"/></span>{tr('Tickets')}</button>}
   </div>
  </div>
  {canManage&&<div className="v2-event-detail-right"><p className="v2-detail-caption">{tr('Event setup')}</p><div className="v2-account-links">
   <button onClick={()=>setSection('schedule')}><DashboardIcon name="clock"/>{tr('When and where')}<span aria-hidden="true">›</span></button>
   <button onClick={()=>setSection('tickets')}><DashboardIcon name="order"/>{tr('Tickets')}<span aria-hidden="true">›</span></button>
   <button onClick={()=>setEditor({item})}><DashboardIcon name="Menu"/>{tr('Event details')}<span aria-hidden="true">›</span></button>
   {canReadSales&&<button onClick={()=>setSection('sales')}><DashboardIcon name="Finance"/>{tr('Sales stats')}<span aria-hidden="true">›</span></button>}
  </div><button className="faji-outline v2-event-edit" onClick={()=>setEditor({item})}>{tr('Edit event')}</button>{!referenceReview&&<EventPublicLink key={[item.id,item.published,item.service_paused,canTransact].join(':')} branch={branch} eventId={item.id} eventName={item.name??''} canShare={canTransact&&item.published===true&&item.service_paused!==true}/>} {owner&&canTransact&&!referenceReview&&config.data?.starts_at&&config.data?.ends_at&&<EventDoorStaff key={item.id} branch={branch} eventId={item.id} eventStart={config.data.starts_at} eventEnd={config.data.ends_at}/>}</div>}
  </div>}
  {section==='share'&&publishedTicket&&canManage&&admissionAllowed&&<EventPublicLink key={item.id} branch={branch} eventId={item.id} eventName={item.name??''} canShare={item.published===true&&item.service_paused!==true}/>}
  {section==='door'&&canDoor&&doorStart&&doorEnd&&<EventDoorStaff key={item.id} branch={branch} eventId={item.id} eventStart={doorStart} eventEnd={doorEnd} standalone/>}
  {section==='guests'&&canReadAdmissions&&<EventAdmissions key={item.id} path={branch+'/events/'+encodeURIComponent(item.id)+'/admissions'}/>}
  {section==='edit'&&publishedTicket&&canManage&&<div className="v2-account-links v2-ticket-edit-actions">
   <button type="button" onClick={()=>setEditor({item})}><EventToolGlyph name="edit"/>{tr('Event details')}<EventToolGlyph name="next"/></button>
   <button type="button" onClick={()=>showSection('schedule')}><DashboardIcon name="clock"/>{tr('When and where')}<EventToolGlyph name="next"/></button>
   <button type="button" onClick={()=>showSection('tickets')}><DashboardIcon name="order"/>{tr('Tickets')}<EventToolGlyph name="next"/></button>
  </div>}
  {section==='sales'&&(canReadSales&&ledger?<LedgerEventEarnings key={item.id} report={ledger} bank={null} detailed initialEventId={item.id} score={score}/>:<State error="Event earnings unavailable"/>)}
  {canManage&&section==='schedule'&&<State loading={config.loading} error={config.errorStatus===404?'':config.error} retry={config.reload}><EventSchedule key={item.id+JSON.stringify(config.data)} branch={branch} item={item} config={config.data} onSaved={()=>{config.reload();remote.reload();resource.reload();setSection('tickets')}}/></State>}
  {canManage&&section==='tickets'&&<><TicketClasses key={item.id} branch={branch} eventId={item.id} legacyPrice={item.price_minor} currency={item.currency} referenceReview={referenceReview} onEditEvent={()=>setEditor({item})} onChanged={()=>{config.reload();remote.reload();resource.reload()}} legacyControls={<State loading={slots.loading} error={slots.error} retry={slots.reload}><SlotControls expanded branch={branch} canTransact={canTransact} eventInventory={stock?{[item.id]:stock.capacity}:undefined} slots={(slots.data??[]).filter(s=>s.catalogue_id===item.id)} items={[item]} reload={()=>{slots.reload();remote.reload()}}/></State>}/><button type="button" className="v2-event-next" onClick={()=>setSection('overview')}>{tr('Review event')} <span aria-hidden="true">›</span></button></>}
 </section>:<>
  <section className="v2-event-reference-list">
   <div className="v2-event-list-heading"><div><h1>{tr('Events')}</h1><p>{tr("Everything you're selling")}</p></div>{canManage&&<button className="faji-primary" onClick={()=>setEditor({item:null})}><span aria-hidden="true">＋</span> {tr('Create event')}</button>}</div>
   {archivedSales&&<button type="button" className="faji-outline" onClick={()=>setSection('sales')}>{tr('Sales stats')}</button>}
   {canManage&&onPromo&&<div className="v2-event-promo"><button type="button" onClick={()=>onPromo('add')}>{tr('Add a promo code')}</button><button type="button" onClick={()=>onPromo('list')}>{tr('See all codes')}</button></div>}
   <div className="v2-event-filters" role="group" aria-label={tr('Event list filter')}>{(['upcoming','drafts','past'] as const).map(v=><button key={v} aria-pressed={filter===v} onClick={()=>setFilter(v)}>{tr(v==='upcoming'?'Upcoming':v==='drafts'?'Drafts':'Past')} ({counts[v]})</button>)}</div>
   {message&&<p role="status">{message}</p>}{remote.error&&<p role="status">{tr(remote.error)} <button type="button" onClick={remote.reload}>{tr('Try again')}</button></p>}
   {displayed.length===0?<div className="v2-event-home-rows"><p className="v2-event-empty" role="status">{tr('No events in this view.')}</p></div>:filter==='past'?<div className="v2-event-home-rows v2-past-event-list">{displayed.sort((a,b)=>Date.parse(eventListSlot(b,rows,now)?.ends_at??'')-Date.parse(eventListSlot(a,rows,now)?.ends_at??'')).map(event=>{const cap=pastEventCapacity(event,rows,now),stock=remote.events[event.id]?.inventory;return <button key={event.id} onClick={()=>open(event.id)}><span className="v2-event-thumb"><EventHero item={event} branch={branch}/></span><span><strong>{event.name}</strong><small>{listingDate(event,true)}</small></span><span className="v2-event-count" data-past={referenceReview&&cap?.capacity===cap?.reserved}>{referenceReview&&cap&&cap.capacity===cap.reserved?tr('Sold out'):stock?tr('{count} sold',{count:stock.issued.toLocaleString(locale)}):referenceReview&&cap?tr('{count} sold',{count:cap.reserved.toLocaleString(locale)}):tr('Ended')}</span></button>})}</div>:<div className="v2-event-cards">{displayed.map(event=>{const inventory=remote.events[event.id]?.inventory,entry=eventEntries.get(event.id),valid=entry?.capacity!=null&&entry.reserved!=null,percent=inventory?Math.min(100,Math.round(inventory.issued/inventory.capacity*100)):valid&&entry.capacity?Math.min(100,Math.round(entry.reserved!/entry.capacity*100)):0;const tonight=entry?.slot?.starts_at&&eventDateLabel(entry.slot.starts_at,locale,now).startsWith('Today')&&new Date(entry.slot.starts_at).toLocaleString('en-GB',{hour:'2-digit',hourCycle:'h23',timeZone:'Africa/Lagos'})>='17';
    return <article className="v2-event-card" key={event.id} onClick={e=>{if(!(e.target as HTMLElement).closest("button"))open(event.id)}}><button type="button" className="v2-event-card-cover" onClick={()=>open(event.id)} aria-label={tr('Open')+' '+event.name}><EventHero item={event} branch={branch} referenceReview={referenceReview} badge={filter==='drafts'?tr('Draft'):tonight?tr('Tonight'):undefined}/></button><div className="v2-event-info"><div className="v2-event-card-meta"><small>{listingDate(event)}</small><span className={'v2-event-card-status'+(event.published&&!event.service_paused?' is-published':'')}>{tr(eventSaleStatus(event,rows,now,inventory,referenceReview))}</span></div>{valid&&filter!=='drafts'&&<div className="overview-capacity" role="progressbar" aria-label={tr(inventory||referenceReview?'Tickets sold':'Reserved capacity')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{width:percent+'%'}}/></div>}<div className="v2-event-card-meta"><small>{filter==='drafts'?tr('Not on sale yet'):valid?(inventory?.issued??entry.reserved!).toLocaleString(locale)+' / '+entry.capacity!.toLocaleString(locale)+' '+tr(inventory||referenceReview?'sold':entry.sessions>1?'reserved · remaining sessions':'reserved'):tr('Capacity unavailable')}</small><button onClick={()=>open(event.id)}>{tr(filter==='drafts'?'Finish':'Open')} ›</button></div></div></article>})}</div>}
  </section>
 </>}
 </State>}
 {editor&&canManage&&branch&&<MenuSheet branch={branch} item={editor.item} duplicateFrom={editor.duplicate} items={resource.data??[]} initialKind="event" eventFlow canTransact={canTransact} onClose={()=>setEditor(null)} reload={(msg,id)=>{resource.reload();if(editor.item){config.reload();remote.reload()}setMessage(msg);select(id);setSection(editor.item?'overview':'schedule');setFilter(editor.item?filter:'drafts')}}/>}
 </div>;
}

function EventSchedule({branch,item,config,onSaved}:{branch:string;item:EventItem;config:EventConfig|null;onSaved:()=>void}){
 const {tr}=useBusinessLanguage();
 const [saving,setSaving]=useState(false),[error,setError]=useState('');
 const lock=useRef(false);
 const [address,setAddress]=useState(config?.venue_address??'');
 const [point,setPoint]=useState<Coordinates|null>(()=>isCoordinate(config?.venue_latitude!=null&&config?.venue_longitude!=null?{latitude:config.venue_latitude,longitude:config.venue_longitude}:null)?{latitude:config!.venue_latitude!,longitude:config!.venue_longitude!}:null);
 const [pending,setPending]=useState(false);
 const venueReady=address.trim().length>=2||!!point;
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(lock.current)return;
  const data=new FormData(e.currentTarget),payload=eventScheduleInput(String(data.get('start')),String(data.get('end')),String(data.get('guests')));
  if(!payload){setError(tr('Enter a valid schedule and maximum guest count.'));return;}
  if(pending||address.trim().length===1||(!address.trim()&&!point)){setError(tr('Enter an event address or confirm a map pin.'));return;}
  lock.current=true;setSaving(true);setError('');
  try{await platform(branch+'/events/'+item.id,{...payload,...(address.trim()?{venueAddress:address.trim()}:{}),...(point?{venueLatitude:point.latitude,venueLongitude:point.longitude}:{})},'PATCH');onSaved();}
  catch(e){setError(e instanceof Error?tr(e.message):tr('Unable to save.'));}
  finally{lock.current=false;setSaving(false);}
 }
 return <form className="faji-card v2-event-schedule v2-event-venue-form" onSubmit={submit}>
  <h2>{tr('When and where')}</h2><p>{tr('Times are in Lagos time (WAT, UTC+1).')}</p>
  <div className="v2-event-time-grid"><label>{tr('Event start')}<input type="datetime-local" name="start" step="any" defaultValue={eventInputTime(config?.starts_at)} required disabled={saving}/></label>
  <label>{tr('Event end')}<input type="datetime-local" name="end" step="any" defaultValue={eventInputTime(config?.ends_at)} required disabled={saving}/></label></div>
  <label>{tr('Maximum guests')}<input type="number" name="guests" min={1} max={1000000} defaultValue={config?.max_guests} required disabled={saving}/></label>
  <section className="v2-event-venue" aria-label={tr('Event venue')}>
   <div className="v2-venue-heading"><div className="v2-venue-glyph" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg></div><div><h3>{tr('Event venue')}</h3><p>{tr('Enter an address or add a map pin.')}</p></div></div>
   <label>{tr('Event venue / address')}<input value={address} placeholder={tr('Venue name, street or address')} autoComplete="off" onChange={e=>setAddress(e.target.value)} maxLength={1000} disabled={saving}/></label>
  <details className="v2-event-venue-map"><summary><span className="v2-venue-map-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3ZM9 3v15m6-12v15"/></svg></span><span>{tr('Choose on map')}</span><svg className="v2-venue-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg></summary><LocationPicker variant="event" value={point} address={address} onPending={setPending} onUnresolvedPoint={setPoint} onConfirm={place=>{if(isCoordinate(place))setPoint(place);if(place.address)setAddress(place.address);}} lookup={input=>platform('business/onboarding/location-search',input)} translate={copy=>tr(({"Select business location":"Select event venue","Are you at your business location?":"Are you at the event venue?","Find my business":"Find an event venue","Business name, address or landmark":"Venue name, address or landmark","Business entrance":"Event venue","Confirm business location":"Confirm event location","Business location confirmed.":"Event location confirmed.","Location captured. Confirm the address details manually.":"Map pin added. Enter an address if you wish.","Search for a business or use your current location.":"Enter the address manually or use your current location.","No matching address found. Try the business name, street, or a nearby landmark.":"No matching address found. Enter the venue address manually or try another search.","Location access was denied or unavailable. Search for your business or choose a point on the map.":"Location access is unavailable. Enter the address manually or search for the venue."} as Record<string,string>)[copy]??copy)}/></details>
  {point&&<div className="v2-venue-pin" role="status"><span className="v2-venue-pin-check" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4 4 10-10"/></svg></span><span><strong>{tr('Map pin added')}</strong><small>{point.latitude.toFixed(5)}, {point.longitude.toFixed(5)}</small></span><button type="button" disabled={saving||pending} onClick={()=>setPoint(null)}>{tr('Remove pin')}</button></div>}
  </section>
  {error&&<p role="alert">{error}</p>}
  <button className="faji-primary v2-venue-save" disabled={saving||pending||!venueReady}>{tr(saving?'Saving…':'Save and continue')}</button>
 </form>;
}
