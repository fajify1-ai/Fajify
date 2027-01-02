import type { Coordinates } from '@faji/web-ui/location';
import {validResourceId} from './activityContext';

export type RideRoute={pickup:Coordinates;destination:Coordinates;category:'standard'};
export type RideQuote={id:string;amountMinor:string;currency:'NGN';expiresAt:string;pricingVersion:string;distanceBasis:'straight_line_estimate'};
export type RideRecord={id:string;status:string;category:string;amount_minor:string;currency:string;created_at:string;updated_at?:string;assigned_driver_id:string|null};
export type RidePage={items:RideRecord[];nextOffset:number|null};
export const customerRideEnabled=(flag:string|undefined)=>flag==='1';
export function coordinateInput(latitude:string,longitude:string):Coordinates|null {
 if(!latitude.trim()||!longitude.trim())return null;
 const a=Number(latitude),b=Number(longitude);
 return Number.isFinite(a)&&Math.abs(a)<=90&&Number.isFinite(b)&&Math.abs(b)<=180?{latitude:a,longitude:b}:null;
}
export function routeInput(pickup:Coordinates|null,destination:Coordinates|null):RideRoute|null{
 if(!pickup||!destination||Math.abs(pickup.latitude-destination.latitude)<0.000001&&Math.abs(pickup.longitude-destination.longitude)<0.000001)return null;
 return {pickup,destination,category:'standard'};
}
export function validQuote(value:unknown):value is RideQuote{
 if(!value||typeof value!=='object')return false;
 const q=value as Partial<RideQuote>;
 return typeof q.id==='string'&&validResourceId(q.id)&&typeof q.amountMinor==='string'&&/^\d+$/.test(q.amountMinor)&&Number.isSafeInteger(Number(q.amountMinor))&&Number(q.amountMinor)>0&&q.currency==='NGN'&&typeof q.expiresAt==='string'&&Number.isFinite(Date.parse(q.expiresAt))&&typeof q.pricingVersion==='string'&&q.distanceBasis==='straight_line_estimate';
}
export const quoteExpired=(quote:RideQuote,now=Date.now())=>Date.parse(quote.expiresAt)<=now;
export const rideKey=(quote:RideQuote)=>'ride-'+quote.id;
export const cancellable=(status:string)=>['requested','offered','assigned','driver_arriving'].includes(status);
export const activeRide=(status:string)=>['requested','offered','assigned','driver_arriving','driver_arrived','in_progress'].includes(status);
export function rideLabel(status:string){
 const labels:Record<string,string>={requested:'Requested',offered:'Finding a driver',assigned:'Driver assigned',driver_arriving:'Driver on the way',driver_arrived:'Driver arrived',in_progress:'In progress',completed:'Completed',cancelled:'Cancelled'};
 return labels[status]??'Status unavailable';
}
