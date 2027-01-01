'use client';
import {useEffect,useState,useCallback} from 'react';
import {platform,PlatformError} from '@faji/web-ui/client';
import type {MerchantRow} from '@faji/web-ui/types';

export type EventInventory={capacity:number;issued:number;held:number;remaining:number;startsAt:string;endsAt:string};
type EventConfig={starts_at?:string;ends_at?:string;max_guests?:number;inventory?:unknown};
export type EventRead={id:string;start?:string;end?:string;inventory:EventInventory|null};
const validWindow=(start:unknown,end:unknown):start is string=>typeof start==='string'&&typeof end==='string'&&Number.isFinite(Date.parse(start))&&Date.parse(end)>Date.parse(start);
export function readInventory(value:unknown):EventInventory|null{
 if(!value||typeof value!=='object')return null;
 const v=value as EventInventory;
 if(![v.capacity,v.issued,v.held,v.remaining].every(x=>Number.isSafeInteger(x)&&x>=0)||v.issued+v.held+v.remaining!==v.capacity||!validWindow(v.startsAt,v.endsAt))return null;
 return v;
}
export function readEvent(id:string,config:EventConfig|null,stock:unknown):EventRead{
 const inventory=readInventory(config?.inventory!==undefined?config.inventory:stock);
 if(inventory)return {id,start:inventory.startsAt,end:inventory.endsAt,inventory};
 return {id,start:validWindow(config?.starts_at,config?.ends_at)?config?.starts_at:undefined,end:validWindow(config?.starts_at,config?.ends_at)?config?.ends_at:undefined,inventory:null};
}
export function eventDisplayRows(events:Record<string,EventRead>):MerchantRow[]{
 return Object.values(events).flatMap(e=>e.start&&e.end?[{id:'display:'+e.id,catalogue_id:e.id,starts_at:e.start,ends_at:e.end,active:true,...(e.inventory?{capacity:e.inventory.capacity,reserved:e.inventory.issued+e.inventory.held}:{})}]:[]);
}
/** These projections are display-only, never availability IDs for mutations. The
 * business-scoped configuration covers drafts/ended events, the existing public
 * inventory projection covers published events. No paid-sales number is inferred
 * from temporary holds or a reservation slot. */
export function useMerchantEventData(branch:string,items:MerchantRow[],canManage:boolean,enabled=true){
 const key=enabled&&branch?JSON.stringify([branch,canManage,items.filter(x=>x.kind==='event'&&x.active!==false).map(x=>[x.id,x.published===true])]):'';
 const source=items.length?items:null;
 const [revision,setRevision]=useState(0);
 const [result,setResult]=useState<{key:string;revision:number;events:Record<string,EventRead>;error:string}>();
 useEffect(()=>{
  let live=true;if(!key)return;
  const [path,manage,ids]=JSON.parse(key) as [string,boolean,[string,boolean][]];
  void(async()=>{
   const events:Record<string,EventRead>={};let missing=false;
   // Limit concurrency and do not let a branch switch publish stale results.
   for(let n=0;n<ids.length&&live;n+=8){
    await Promise.all(ids.slice(n,n+8).map(async([id,published])=>{
     const [config,inventory]=await Promise.allSettled([
      manage?platform<EventConfig>(path+'/events/'+encodeURIComponent(id)):Promise.resolve(null),
      published?platform<{data:unknown}>('discovery/events/'+encodeURIComponent(id)+'/availability'):Promise.resolve(null)
     ]);
     const errors=[config,inventory].filter(x=>x.status==='rejected') as PromiseRejectedResult[];
     if(errors.some(x=>!(x.reason instanceof PlatformError&&x.reason.status===404)))missing=true;
     events[id]=readEvent(id,config.status==='fulfilled'?config.value:null,inventory.status==='fulfilled'?inventory.value?.data:null);
    }));
   }
   if(live)setResult({key,revision,events,error:missing?'Some event details could not be loaded.':''});
  })();
  return ()=>{live=false};
 },[key,revision,source]);
 const data=result?.key===key&&result.revision===revision?result:null;
 return {events:data?.events??{},loading:!!key&&!data,error:data?.error??'',reload:useCallback(()=>setRevision(n=>n+1),[])};
}
