import type {MerchantRow} from '@faji/web-ui/types';
import {knownCapacity} from './arrivalDisplay';
import {useEffect,useState} from 'react';
import type {EventInventory} from './merchantEventData';
export type EventTab='upcoming'|'drafts'|'past';
const timestamp=(value?:string)=>value?Date.parse(value):NaN;
export function eventListPhase(item:MerchantRow,slots:MerchantRow[],now:number):EventTab{
 if(item.published!==true)return 'drafts';
 const own=slots.filter(s=>s.catalogue_id===item.id);
 // A missing or malformed schedule isn't evidence that an event ended.
 return own.length>0&&own.every(s=>Number.isFinite(timestamp(s.starts_at))&&timestamp(s.ends_at)>timestamp(s.starts_at)&&timestamp(s.ends_at)<=now)?'past':'upcoming';
}
/** The public inventory count alone is not evidence of live sale eligibility. */
export function eventSaleStatus(item:MerchantRow & {service_paused?:boolean},slots:MerchantRow[],now:number,inventory:EventInventory|null|undefined,referenceReview=false){
 if(item.published!==true)return 'Draft';
 if(eventListPhase(item,slots,now)==='past')return 'Ended';
 if(item.service_paused===true)return 'Paused';
 const slot=eventListSlot(item,slots,now);
 if(slot&&timestamp(slot.starts_at)<=now)return 'In progress';
 if(referenceReview)return 'On sale';
 if(!inventory)return 'Published';
 if((inventory.saleRemaining??inventory.remaining)===0)return inventory.issued===inventory.capacity?'Sold out':'No tickets available';
 const cutoff=timestamp(inventory.saleClosesAt??undefined);
 if(Number.isFinite(cutoff)&&cutoff<=now)return 'Sales closed';
 return inventory.saleEligible===true&&Number.isFinite(cutoff)&&slot&&timestamp(slot.starts_at)>now?'On sale':'Published';
}
export function useEventClock(){
 const [now,setNow]=useState(Date.now);
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer)},[]);
 return now;
}
export function eventListSlot(item:MerchantRow,slots:MerchantRow[],now:number){
 const matching=slots.filter(s=>s.catalogue_id===item.id&&Number.isFinite(timestamp(s.starts_at))&&timestamp(s.ends_at)>timestamp(s.starts_at));
 return matching.filter(s=>timestamp(s.ends_at)>now).sort((a,b)=>timestamp(a.starts_at)-timestamp(b.starts_at))[0]??matching.sort((a,b)=>timestamp(b.ends_at)-timestamp(a.ends_at))[0];
}
export function pastEventCapacity(item:MerchantRow,slots:MerchantRow[],now:number){
 if(eventListPhase(item,slots,now)!=='past')return null;
 const own=slots.filter(s=>s.catalogue_id===item.id);
 if(!own.every(s=>knownCapacity(s.capacity,s.reserved)))return null;
 return {capacity:own.reduce((sum,s)=>sum+s.capacity!,0),reserved:own.reduce((sum,s)=>sum+s.reserved!,0)};
}
const zone='Africa/Lagos';
const dayKey=(date:Date)=>new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
export function eventDateLabel(value:string|undefined,locale:string,now:number,ended=false){
 if(!Number.isFinite(timestamp(value)))return '';
 const date=new Date(value!);
 if(ended)return new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',timeZone:zone}).format(date);
 const day=dayKey(date)===dayKey(new Date(now))?'Today':new Intl.DateTimeFormat(locale,{weekday:'short',day:'numeric',month:'short',timeZone:zone}).format(date).replace(',','');
 const time=new Intl.DateTimeFormat(locale,{hour:'numeric',...(Number(new Intl.DateTimeFormat('en-GB',{minute:'2-digit',timeZone:zone}).format(date))===0?{}:{minute:'2-digit'}),hour12:true,timeZone:zone}).format(date).toUpperCase();
 return day+', '+time;
}
export function compactNaira(minor:bigint){
 const negative=minor<BigInt(0);const n=negative?-minor:minor;
 if(n<BigInt(100000000))return null;
 const rounded=(n+BigInt(500000))/BigInt(1000000);
 return (negative?'−':'')+'₦'+String(rounded/BigInt(100))+(rounded%BigInt(100)?'.'+String(rounded%BigInt(100)).padStart(2,'0').replace(/0$/,''):'')+'M';
}
