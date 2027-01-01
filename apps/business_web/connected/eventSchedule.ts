// The merchant form always speaks Lagos wall-clock time, not the device zone.
const watOffsetMs=60*60*1000;
const localPattern=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?$/;
export function eventInputTime(value?:string){
 if(!value||!Number.isFinite(Date.parse(value)))return '';
 const local=new Date(Date.parse(value)+watOffsetMs).toISOString();
 // Preserve stored seconds and milliseconds, if any, so a capacity-only edit
 // cannot silently modify an existing schedule.
 return local.endsWith(':00.000Z')?local.slice(0,16):local.endsWith('.000Z')?local.slice(0,19):local.slice(0,-1);
}
function localInstant(local:string){
 if(!localPattern.test(local))return NaN;
 const instant=Date.parse(local+'+01:00');
 if(!Number.isFinite(instant))return NaN;
 // Date.parse normalizes impossible dates, e.g. 2030-02-30.
 const expected=local.slice(0,16);
 return eventInputTime(new Date(instant).toISOString()).slice(0,16)===expected?instant:NaN;
}
export function eventScheduleInput(start:string,end:string,guestCount:string){
 const starts=localInstant(start),ends=localInstant(end),maxGuests=Number(guestCount);
 if(!Number.isFinite(starts)||!Number.isFinite(ends)||ends<=starts||!/^\d+$/.test(guestCount)||!Number.isSafeInteger(maxGuests)||maxGuests<1||maxGuests>1000000)return null;
 return {startsAt:new Date(starts).toISOString(),endsAt:new Date(ends).toISOString(),maxGuests};
}
