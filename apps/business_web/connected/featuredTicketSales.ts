import type {EventInventory} from './merchantEventData';
import {validTicketClassList} from './ticketManagement';

export type FeaturedTicketSales={capacity:number;issued:number;categories:{id:string;name:string;issued:number}[]};

/** Preserve the authoritative inventory total. Category and inventory reads are
 * independent; don't present a contradictory category breakdown during a sale,
 * refund, concurrent edit, or when a public projection omits paused classes. */
export function featuredTicketSales(stock:EventInventory|null|undefined,value:unknown):FeaturedTicketSales|null{
 if(!stock)return null;
 const {capacity,issued}=stock;
 const items=validTicketClassList(value)?value.items:[];
 const complete=items.length>0&&new Set(items.map(item=>item.id)).size===items.length&&
  items.every(item=>item.issued+item.held+item.remaining===item.capacity)&&
  items.reduce((total,item)=>total+item.capacity,0)===capacity&&
  items.reduce((total,item)=>total+item.issued,0)===issued;
 return {capacity,issued,categories:complete?items.map(({id,name,issued})=>({id,name,issued})):[]};
}
export function soldPercent(sales:FeaturedTicketSales){
 return sales.capacity>0?Math.min(100,Math.round(sales.issued/sales.capacity*10000)/100):0;
}
