export type TicketClass={id:string;name:string;priceMinor:string;capacity:number;held:number;issued:number;remaining:number;active:boolean};
export type TicketClasses={items:TicketClass[];legacy:boolean};
export type TicketQuote={amountMinor:string;subtotalMinor:string;discountMinor:string;currency:'NGN';ticketClassName?:string;promoCode?:string};
export type TicketMetadata={ticketClassId?:string;ticketClassName?:string;promoCode?:string;subtotalMinor?:string;discountMinor?:string};
const minor=(value:unknown):value is string=>typeof value==='string'&&/^\d{1,16}$/.test(value)&&Number.isSafeInteger(Number(value));
export function validTicketQuote(value:unknown):value is TicketQuote {
 if(!value||typeof value!=='object')return false;
 const q=value as TicketQuote;
 return q.currency==='NGN'&&minor(q.amountMinor)&&minor(q.subtotalMinor)&&minor(q.discountMinor)&&BigInt(q.amountMinor)>BigInt(0)&&BigInt(q.subtotalMinor)-BigInt(q.discountMinor)===BigInt(q.amountMinor);
}
export function validTicketClasses(value:unknown):value is TicketClasses{
 if(!value||typeof value!=='object')return false;
 const v=value as TicketClasses;
 return typeof v.legacy==='boolean'&&Array.isArray(v.items)&&(!v.legacy||v.items.length===0)&&v.items.every(row=>row&&typeof row.id==='string'&&typeof row.name==='string'&&minor(row.priceMinor)&&Number(row.priceMinor)>0&&typeof row.active==='boolean'&&[row.capacity,row.held,row.issued,row.remaining].every(n=>Number.isSafeInteger(n)&&n>=0)&&row.held+row.issued+row.remaining<=row.capacity);
}
export function validPromoCode(input:string):string|null{
 const code=input.trim().toUpperCase();
 return /^[A-Z0-9_-]{2,32}$/.test(code)?code:null;
}
export function metadataAmounts(meta:TicketMetadata,total:string){
 if(!minor(meta.subtotalMinor)||!minor(meta.discountMinor)||!minor(total)||BigInt(meta.subtotalMinor)-BigInt(meta.discountMinor)!==BigInt(total))return null;
 return {subtotal:meta.subtotalMinor,discount:meta.discountMinor};
}
