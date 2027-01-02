'use client';
import {useCallback,useEffect,useState} from 'react';
import {TicketStorefront,type TicketStoreData} from '@faji/web-ui/ticket-storefront';
import {platform,PlatformError} from '@faji/web-ui/client';
import type {Schema} from '@faji/web-ui/types';
import {makeStore,toStoreEvent,type SlugLookup,type TicketClasses} from '../lib/data';
import {validSlug,uuidPattern} from '../lib/paths';
import {TicketCheckout} from './TicketCheckout';
type Loaded={store:TicketStoreData;eventImages:Record<string,string[]>;eventId:string;slug:string};
async function fetchEvent(id:string,slug:string){
 const [detail,availability,classes]=await Promise.all([platform<Schema<'OfferingDetail'>>('discovery/offerings/'+id),platform<{data:Schema<'WebEventAvailability'>}>('discovery/events/'+id+'/availability'),platform<TicketClasses>('discovery/events/'+id+'/ticket-classes')]);
 if(detail.id!==id||!availability?.data)throw Error('Event unavailable.');
 return {detail,event:toStoreEvent(detail,availability.data,classes,slug)};
}
export function PublicTicketStore({slug}:{slug:string}){
 const [loaded,setLoaded]=useState<Loaded>(),[error,setError]=useState(''),[loading,setLoading]=useState(true),[retry,setRetry]=useState(0);
 const [selected,setSelected]=useState(''),[quantities,setQuantities]=useState<Record<string,number>>({}),[checkout,setCheckout]=useState(false),[theme,setTheme]=useState<'light'|'dark'>('dark'),[saved,setSaved]=useState(false),[notice,setNotice]=useState('');
 useEffect(()=>{const mq=matchMedia('(prefers-color-scheme: dark)');const apply=()=>setTheme(mq.matches?'dark':'light');apply();mq.addEventListener('change',apply);return ()=>mq.removeEventListener('change',apply)},[]);
 useEffect(()=>{let active=true;setLoading(true);setError('');setLoaded(undefined);
  void(async()=>{
   const result=await platform<SlugLookup>('discovery/events/by-slug/'+slug);
   if(!validSlug(result.slug)||!uuidPattern.test(result.eventId))throw Error('Event unavailable.');
   const primary=await fetchEvent(result.eventId,result.slug);const venue=await platform<Schema<'VenueDetail'>>('discovery/venues/'+primary.detail.branchId).catch(()=>null);
   const related=Array.isArray(result.relatedEvents)?result.relatedEvents.slice(0,12):[];
   const others=await Promise.all(related.filter(row=>row.eventId!==result.eventId&&validSlug(row.slug)&&uuidPattern.test(row.eventId)).map(async row=>{try{const secondary=await fetchEvent(row.eventId,row.slug);return secondary.detail.branchId===primary.detail.branchId&&secondary.detail.businessId===primary.detail.businessId?secondary:null;}catch{return null}}));
   if(!active)return;
   const records=[primary,...others.filter((row):row is NonNullable<typeof row>=>row!==null)];
   const events=records.map(row=>row.event);
   const store=makeStore(primary.detail,venue,events);
   const eventImages=Object.fromEntries(records.map(row=>[row.event.id,makeStore(row.detail,venue,events).images??[]]));
   setLoaded({store,eventImages,eventId:primary.event.id,slug:result.slug});setSelected(primary.event.id);
   if(window.location.pathname!== '/'+result.slug)window.history.replaceState(null,'','/'+result.slug);
  })().catch(error=>{if(active)setError(error instanceof PlatformError&&error.status===404?'Event not found.':error instanceof Error?error.message:'Could not load this event.')}).finally(()=>{if(active)setLoading(false)});
 return ()=>{active=false}},[slug,retry]);
 const event=loaded?.store.events.find(e=>e.id===selected);
 useEffect(()=>{if(event)try{setSaved(localStorage.getItem('fajify:ticket:saved:'+event.id)==='1')}catch{}},[event]);
 const choose=useCallback((id:string)=>{const next=loaded?.store.events.find(e=>e.id===id);if(!next)return;setSelected(id);setQuantities({});setNotice('');setCheckout(false);if(next.slug)window.history.replaceState(null,'','/'+next.slug)},[loaded]);
 async function share(){if(!event?.slug)return;const url=window.location.origin+'/'+event.slug;try{if(navigator.share){await navigator.share({title:event.name,url});return;}await navigator.clipboard.writeText(url);setNotice('Link copied.')}catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))setNotice('Could not share the event link.')}}
 if(loading)return <main className="ticket-shell" data-theme={theme}><p role="status">Loading event…</p></main>;
 if(error||!loaded||!event)return <main className="ticket-shell" data-theme={theme}><div className="ticket-panel"><h1>{error==='Event not found.'?'Event not found':'Event unavailable'}</h1><p role="alert">{error||'Could not load this event.'}</p><button className="ticket-primary" onClick={()=>setRetry(v=>v+1)}>Try again</button></div></main>;
 if(checkout)return <TicketCheckout event={event} quantities={quantities} theme={theme} onBack={()=>{setCheckout(false);setQuantities({})}}/>;
 return <main className="ticket-public"><TicketStorefront store={{...loaded.store,images:loaded.eventImages[selected]??[]}} selectedEventId={selected} onSelectEvent={choose} quantities={quantities} onQuantityChange={(id,qty)=>{const c=event.classes.find(v=>v.id===id);if(!c||!Number.isInteger(qty)||qty<0||qty>Math.min(50,c.remaining))return;setQuantities(q=>{const total=Object.values(q).reduce((a,b)=>a+b,0)-(q[id]??0)+qty;return event.aggregateRemaining!==undefined&&total>event.aggregateRemaining?q:{...q,[id]:qty}})}} onCheckout={()=>{if(Object.values(quantities).some(n=>n>0))setCheckout(true)}} onBack={()=>window.location.assign('/')} onShare={()=>void share()} onSave={()=>{try{const next=!saved;if(next)localStorage.setItem('fajify:ticket:saved:'+event.id,'1');else localStorage.removeItem('fajify:ticket:saved:'+event.id);setSaved(next);setNotice(next?'Event saved on this device.':'Event removed from saved events.')}catch{setNotice('Could not save this event.')}}} saved={saved} theme={theme}/>{notice&&<div className="ticket-toast" role="status">{notice}<button aria-label="Close notification" onClick={()=>setNotice('')}>×</button></div>}</main>
}
