import {validMinor} from './data';
const reQuoteConflicts=new Set(['Price changed. Refresh availability before booking.','Choose an available ticket category','Ticket category sold out','Tickets exhausted','Promo code unavailable for this event','Promo code usage limit reached','Promo code must leave a positive payable amount','Ticket category inventory changed','Paid offering unavailable','Event unavailable','Merchant unavailable','Business sales are paused or unavailable']);
// These exact domain denials follow prior-hold lookup; unknown conflicts preserve the request key.
export function definitiveHoldDenial(status:number,message:string){return status===409&&reQuoteConflicts.has(message)||status===404&&message==='Offering unavailable';}
export function validPaymentStatus(value:unknown,id:string,amount:string){if(!value||typeof value!=='object')return false;const p=value as {paymentIntentId?:unknown;amountMinor?:unknown;currency?:unknown;status?:unknown};return p.paymentIntentId===id&&validMinor(p.amountMinor)&&p.amountMinor===amount&&p.currency==='NGN'&&['pending','succeeded','failed','cancelled'].includes(String(p.status));}
export function terminalHold(status:string){return ['expired','cancelled','late'].includes(status);}
export function holdExpired(expiresAt:string,now:number){const expiry=Date.parse(expiresAt);return !Number.isFinite(expiry)||expiry<=now;}
