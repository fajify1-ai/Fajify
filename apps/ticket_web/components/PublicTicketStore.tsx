'use client';
import {useCallback,useEffect,useState} from 'react';
import dynamic from 'next/dynamic';
import {TicketStorefront} from '@faji/web-ui/ticket-storefront';
import {platform,PlatformError} from '@faji/web-ui/client';
import type {Schema} from '@faji/web-ui/types';
import {loadPrimaryStore,loadRelatedStoreEvents,withRelatedStoreEvents,withStoreVenue,type LoadedStore,type PublicRead} from '../lib/storefrontLoad';

// Payment and sign-in code is fetched only when the visitor starts checkout.
const TicketCheckout=dynamic(()=>import('./TicketCheckout').then(module=>module.TicketCheckout),{loading:()=> <main className="ticket-shell"><p role="status">Opening checkout…</p></main>});

export function PublicTicketStore({slug,initial,initialError}:{slug:string;initial?:LoadedStore;initialError?:string}){
 const [loaded,setLoaded]=useState<LoadedStore|undefined>(initial),[error,setError]=useState(initialError??''),[loading,setLoading]=useState(!initial&&!initialError),[retry,setRetry]=useState(0);
 const [selected,setSelected]=useState(initial?.eventId??''),[quantities,setQuantities]=useState<Record<string,number>>({}),[checkout,setCheckout]=useState(false),[theme,setTheme]=useState<'light'|'dark'>('dark'),[saved,setSaved]=useState(false),[notice,setNotice]=useState('');
 useEffect(()=>{const mq=matchMedia('(prefers-color-scheme: dark)');const apply=()=>setTheme(mq.matches?'dark':'light');apply();mq.addEventListener('change',apply);return ()=>mq.removeEventListener('change',apply)},[]);
 useEffect(()=>{
  const controller=new AbortController();
  const read:PublicRead=<T,>(path:string)=>platform<T>(path,undefined,'GET',controller.signal);
  const apply=(fn:(previous:LoadedStore)=>LoadedStore)=>{
   if(!controller.signal.aborted)setLoaded(previous=>previous&&!controller.signal.aborted?fn(previous):previous);
  };
  const enrich=(seed:LoadedStore)=>{
   // Critical ticket info is already painted. Venue reviews/photos and other
   // listings may arrive independently, without resetting the user's choices.
   void read<Schema<'VenueDetail'>>('discovery/venues/'+seed.branchId).then(venue=>apply(previous=>previous.eventId===seed.eventId?withStoreVenue(previous,venue):previous)).catch(()=>{});
   if(seed.related.length)void loadRelatedStoreEvents(read,seed).then(records=>apply(previous=>previous.eventId===seed.eventId?withRelatedStoreEvents(previous,records):previous)).catch(()=>{});
  };
  const canonicalize=(seed:LoadedStore)=>{
   if(window.location.pathname!== '/'+seed.slug)window.history.replaceState(null,'','/'+seed.slug);
  };
  if(retry===0&&initial){
   canonicalize(initial);enrich(initial);
  }else if(retry>0||!initialError){
   setLoading(true);setError('');setLoaded(undefined);
   void loadPrimaryStore(read,slug).then(seed=>{
    if(controller.signal.aborted)return;
    setLoaded(seed);setSelected(seed.eventId);setLoading(false);
    canonicalize(seed);enrich(seed);
   }).catch(error=>{
    if(controller.signal.aborted)return;
    setError(error instanceof PlatformError&&error.status===404?'Event not found.':'Event unavailable.');setLoading(false);
   });
  }
  return ()=>controller.abort();
 },[slug,retry,initial,initialError]);
 const event=loaded?.store.events.find(e=>e.id===selected);
 useEffect(()=>{if(event)try{setSaved(localStorage.getItem('fajify:ticket:saved:'+event.id)==='1')}catch{}},[event]);
 const choose=useCallback((id:string)=>{const next=loaded?.store.events.find(e=>e.id===id);if(!next)return;setSelected(id);setQuantities({});setNotice('');setCheckout(false);if(next.slug)window.history.replaceState(null,'','/'+next.slug)},[loaded]);
 async function share(){if(!event?.slug)return;const url=window.location.origin+'/'+event.slug;try{if(navigator.share){await navigator.share({title:event.name,url});return;}await navigator.clipboard.writeText(url);setNotice('Link copied.')}catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))setNotice('Could not share the event link.')}}
 if(loading)return <main className="ticket-shell" data-theme={theme}><p role="status">Loading event…</p></main>;
 if(error||!loaded||!event)return <main className="ticket-shell" data-theme={theme}><div className="ticket-panel"><h1>{error==='Event not found.'?'Event not found':'Event unavailable'}</h1><p role="alert">{error||'Could not load this event.'}</p><button className="ticket-primary" onClick={()=>setRetry(v=>v+1)}>Try again</button></div></main>;
 if(checkout)return <TicketCheckout event={event} quantities={quantities} theme={theme} onBack={()=>{setCheckout(false);setQuantities({})}}/>;
 return <main className="ticket-public"><TicketStorefront store={{...loaded.store,images:[...(loaded.eventImages[selected]??[]),...loaded.venueImages]}} selectedEventId={selected} onSelectEvent={choose} quantities={quantities} onQuantityChange={(id,qty)=>{const c=event.classes.find(v=>v.id===id);if(!c||!Number.isInteger(qty)||qty<0||qty>Math.min(50,c.remaining))return;setQuantities(q=>{const total=Object.values(q).reduce((a,b)=>a+b,0)-(q[id]??0)+qty;return event.aggregateRemaining!==undefined&&total>event.aggregateRemaining?q:{...q,[id]:qty}})}} onCheckout={()=>{if(Object.values(quantities).some(n=>n>0))setCheckout(true)}} onBack={()=>window.location.assign('/')} onShare={()=>void share()} onSave={()=>{try{const next=!saved;if(next)localStorage.setItem('fajify:ticket:saved:'+event.id,'1');else localStorage.removeItem('fajify:ticket:saved:'+event.id);setSaved(next);setNotice(next?'Event saved on this device.':'Event removed from saved events.')}catch{setNotice('Could not save this event.')}}} saved={saved} theme={theme}/>{notice&&<div className="ticket-toast" role="status">{notice}<button aria-label="Close notification" onClick={()=>setNotice('')}>×</button></div>}</main>
}
