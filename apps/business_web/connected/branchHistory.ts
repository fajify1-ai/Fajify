import {platform} from '@faji/web-ui/client';
import type {MerchantRow} from '@faji/web-ui/types';

export type Page<T>={items:T[];nextCursor:string|null};
export type OrderTotals={fulfilled:number;cancelled:number};
export type BranchTasks={
 orderCount:number;reservationCount:number;confirmedCount:number;
 active:Record<'placed'|'accepted'|'preparing'|'ready',number>;
 recent:(MerchantRow & {guest_name?:string|null;paid:boolean})[];
};

export async function readIndex(path:string,signal:AbortSignal,
 read=(url:string)=>platform<Page<MerchantRow>>(url,undefined,'GET',signal)){
 // Publish only complete indexes so calendar totals and pickup choices never
 // depend on a single page. Scope changes abort the entire cursor walk.
 const rows:MerchantRow[]=[];
 const seen=new Set<string>();
 let url=path;
 for(;;){
  signal.throwIfAborted();
  const page=await read(url);
  rows.push(...page.items);
  if(page.nextCursor===null)return rows;
  if(!page.nextCursor||seen.has(page.nextCursor))throw Error('Invalid history cursor');
  seen.add(page.nextCursor);
  url=path+(path.includes('?')?'&':'?')+'before='+encodeURIComponent(page.nextCursor);
 }
}

export async function readOrders(path:string,signal:AbortSignal){
 const [items,counts]=await Promise.all([
  readIndex(path+'/page?active=true&limit=100',signal),
  platform<OrderTotals>(path+'/counts',undefined,'GET',signal),
 ]);
 return {items,counts};
}
export async function readRecord(path:string,signal?:AbortSignal){
 const page=await platform<Page<MerchantRow>>(path,undefined,'GET',signal);
 return page.items;
}
