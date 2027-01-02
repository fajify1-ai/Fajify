'use client';
import {useEffect,useState,useCallback} from 'react';
import {platform,PlatformError} from '@faji/web-ui/client';
import type {MerchantRow} from '@faji/web-ui/types';
import {useScoped} from './workspace';

export type EventInventory={capacity:number;issued:number;held:number;remaining:number;startsAt:string;endsAt:string;saleEligible?:boolean;saleRemaining?:number;saleClosesAt?:string|null};
type EventConfig={starts_at?:string;ends_at?:string;max_guests?:number;inventory?:unknown};
export type EventRead={id:string;start?:string;end?:string;inventory:EventInventory|null};
const validWindow=(start:unknown,end:unknown):start is string=>typeof start==='string'&&typeof end==='string'&&Number.isFinite(Date.parse(start))&&Date.parse(end)>Date.parse(start);
export function readInventory(value:unknown):EventInventory|null{
 if(!value||typeof value!=='object')return null;
 const v=value as EventInventory;
 if(![v.capacity,v.issued,v.held,v.remaining].every(x=>Number.isSafeInteger(x)&&x>=0)||v.capacity===0||v.issued+v.held+v.remaining!==v.capacity||!validWindow(v.startsAt,v.endsAt))return null;
 if(v.saleRemaining!==undefined&&(!Number.isSafeInteger(v.saleRemaining)||v.saleRemaining<0||v.saleRemaining>v.remaining))return null;
 if(v.saleEligible!==undefined&&typeof v.saleEligible!=='boolean'||v.saleClosesAt!=null&&(typeof v.saleClosesAt!=='string'||!Number.isFinite(Date.parse(v.saleClosesAt))||Date.parse(v.saleClosesAt)>Date.parse(v.startsAt)))return null;
 return v;
}
export function readEvent(id:string,config:EventConfig|null,stock:unknown):EventRead{
 const scoped=config?.inventory;
 // An explicit null means the authoritative merchant query found no inventory.
 // Older backends without the field may still supply public current-event stock.
 const inventory=readInventory(scoped!==undefined?scoped:stock);
 if(inventory&&(!validWindow(config?.starts_at,config?.ends_at)||Date.parse(config!.starts_at!)===Date.parse(inventory.startsAt)&&Date.parse(config!.ends_at!)===Date.parse(inventory.endsAt)))return {id,start:inventory.startsAt,end:inventory.endsAt,inventory};
 return {id,start:validWindow(config?.starts_at,config?.ends_at)?config?.starts_at:undefined,end:validWindow(config?.starts_at,config?.ends_at)?config?.ends_at:undefined,inventory:null};
}
export function eventDisplayRows(events:Record<string,EventRead>):MerchantRow[]{
 return Object.values(events).flatMap(e=>e.start&&e.end?[{id:'display:'+e.id,catalogue_id:e.id,starts_at:e.start,ends_at:e.end,active:true,...(e.inventory?{capacity:e.inventory.capacity,reserved:e.inventory.issued+e.inventory.held}:{})}]:[]);
}
/** These projections are display-only, never availability IDs for mutations. The
 * business-scoped configuration includes current and historical inventory; the
 * existing public projection is only a fallback for non-manager roles or older API builds. No paid-sales number is inferred
 * from temporary holds or a reservation slot. */
export function useMerchantEventData(branch:string,items:MerchantRow[],canManage:boolean,enabled=true,scope?:string){
 const key=enabled&&branch?JSON.stringify([branch,canManage,items.filter(x=>x.kind==='event'&&x.active!==false).map(x=>[x.id,x.published===true]),scope]):'';
 const source=items.length?items:null;
 const [revision,setRevision]=useState(0);
 const [result,setResult]=useState<{key:string;revision:number;receivedAt:number;events:Record<string,EventRead>;error:string}>();
 useEffect(()=>{
  let live=true;
  setResult(previous=>previous?.key===key?previous:undefined);
  if(!key)return;
  const controller=new AbortController();
  const [path,manage,ids]=JSON.parse(key) as [string,boolean,[string,boolean][]];
  void(async()=>{
   const events:Record<string,EventRead>={};let missing=false;
   // Limit concurrency and do not let a branch switch publish stale results.
   for(let n=0;n<ids.length&&live;n+=8){
    await Promise.all(ids.slice(n,n+8).map(async([id,published])=>{
     try{
      const config=manage?await platform<EventConfig>(path+'/events/'+encodeURIComponent(id),undefined,'GET',controller.signal):null;
      const fallback=published&&config?.inventory===undefined?await platform<{data:unknown}>('discovery/events/'+encodeURIComponent(id)+'/availability',undefined,'GET',controller.signal).catch(error=>{if(error instanceof PlatformError&&error.status===404)return null;throw error}):null;
      events[id]=readEvent(id,config,fallback?.data??null);
      if(config?.inventory!=null&&!events[id].inventory)missing=true;
     }catch(error){
      if(!(error instanceof PlatformError&&error.status===404))missing=true;
      events[id]=readEvent(id,null,null);
     }
    }));
   }
   if(live)setResult({key,revision,receivedAt:performance.now(),events,error:missing?'Some event details could not be loaded.':''});
  })();
  return ()=>{live=false;controller.abort()};
 },[key,revision,source]);
 const data=result?.key===key?result:null;
 // Keep the featured class projection in the parent workspace when Home
 // and Events are toggled. It is scoped to the same identity/branch and
 // refreshes only with an authoritative event inventory read.
 const [selection,setSelection]=useState<{scope:string;id:string}|null>(null);
 const selectFeatured=useCallback((id:string|null)=>{
  setSelection(previous=>id&&scope?(previous?.scope===scope&&previous.id===id?previous:{scope,id}):null);
 },[scope]);
 const featuredId=scope&&selection&&selection.scope===scope?selection.id:undefined;
 const categoryPath=key&&featuredId&&data?.events[featuredId]?.inventory&&
  items.some(item=>item.id===featuredId&&item.active!==false&&item.published===true)
   ?(canManage?branch+'/events/'+encodeURIComponent(featuredId)+'/ticket-classes':'discovery/events/'+encodeURIComponent(featuredId)+'/ticket-classes'):null;
 const classes=useScoped<unknown>(categoryPath,data?.receivedAt??0,scope);
 return {events:data?.events??{},featuredClasses:{eventId:categoryPath?featuredId:undefined,data:classes.error?null:classes.data},selectFeatured,loading:!!key&&!data,error:data?.error??'',reload:useCallback(()=>setRevision(n=>n+1),[])};
}
