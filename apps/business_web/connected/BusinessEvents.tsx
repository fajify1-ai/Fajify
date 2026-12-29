'use client';
import {useState} from 'react';
import {money,useResource} from '@faji/web-ui/client';
import type {MerchantRow} from '@faji/web-ui/types';
import {BusinessState as State} from './BusinessLoading';
import {useBusinessLanguage} from './businessLanguage';
import {MenuSheet} from './MenuView';
import {ExperienceSettings,SlotControls} from './Features';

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
 const events=(resource.data??[]).filter(item=>item.kind==='event'&&item.active!==false);
 const item=events.find(i=>i.id===selected);
 const config=useResource<EventConfig>(item&&canManage&&branch?branch+'/events/'+item.id:null);
 const date=(s?:string)=>s&&Number.isFinite(Date.parse(s))?new Date(s).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Lagos'}):tr('Schedule not available');
 const displayed=events.filter(i=>filter==='all'||Boolean(i.published)===(filter==='published'));
 return <div className="v2-events">
 {!branch?<p>{tr('Select a branch to manage menu items.')}</p>:
 <State loading={resource.loading} error={resource.error} retry={resource.reload}>
 {item?<section className="v2-event-detail">
  <button className="v2-back" onClick={()=>select(undefined)}>← {tr('Events')}</button>
  <EventHero item={item} branch={branch}/>
  <article className="faji-card"><h2>{tr('Event details')}</h2><p>{item.description}</p><strong>{item.price_minor!=null?money(item.price_minor,item.currency):tr('Price unavailable')}</strong>
   {canManage&&<State error={config.error} loading={config.loading} retry={config.reload}>
    <p>{tr('Event start')}: {date(config.data?.starts_at)}</p><p>{tr('Event end')}: {date(config.data?.ends_at)}</p>
    {config.data?.max_guests!=null&&<p>{tr('Maximum guests')}: {config.data.max_guests}</p>}
   </State>}
   <p>{tr(item.published&&!item.service_paused?'Available':item.service_paused?'Paused':'Draft')}</p>
  </article>
  <div className="v2-page-links">{canTransact&&<button onClick={onScan}>{tr('Scan QR')}</button>}{canManage&&<button onClick={()=>setEditor({item})}>{tr('Edit event')}</button>}</div>
  {canManage&&<><ExperienceSettings branch={branch} items={[item]}/><State loading={slots.loading} error={slots.error} retry={slots.reload}><SlotControls branch={branch} canTransact={canTransact} slots={(slots.data??[]).filter(s=>s.catalogue_id===item.id)} items={[item]} reload={slots.reload}/></State></>}
 </section>:<>
  <div className="v2-event-actions"><div className="v2-branch-pills" role="group" aria-label={tr('Event list filter')}>{(['published','drafts','all'] as const).map(v=><button key={v} aria-pressed={filter===v} onClick={()=>setFilter(v)}>{tr(v==='published'?'Published':v==='drafts'?'Drafts':'All')} ({events.filter(i=>v==='all'||Boolean(i.published)===(v==='published')).length})</button>)}</div>{canManage&&<button className="faji-primary" onClick={()=>setEditor({item:null})}>＋ {tr('Create event')}</button>}</div>
  {message&&<p role="status">{message}</p>}
  <div className="v2-event-cards">{displayed.map(event=><article key={event.id} className="v2-event-card"><EventHero item={event} branch={branch}/><div className="v2-event-info"><small>{tr(event.published&&!event.service_paused?'Available':event.service_paused?'Paused':'Draft')}</small><strong>{event.price_minor!=null?money(event.price_minor,event.currency):tr('Price unavailable')}</strong><button onClick={()=>select(event.id)}>{tr('Open')} ›</button></div></article>)}</div>
  {!displayed.length&&<article className="faji-card"><p>{tr('No events in this view.')}</p></article>}
 </>}
 </State>}
 {editor&&canManage&&branch&&<MenuSheet branch={branch} item={editor.item} items={resource.data??[]} initialKind="event" canTransact={canTransact} onClose={()=>setEditor(null)} reload={(msg,id)=>{resource.reload();config.reload();setMessage(msg);select(id);setFilter('all')}}/>}
 </div>;
}
