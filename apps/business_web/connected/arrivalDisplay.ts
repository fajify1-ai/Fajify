// This is UI guidance only: the API's transaction-time database clock remains authoritative.
export function reservationArrivalDisplay(startsAt?:string,endsAt?:string,now=Date.now()){
 const start=startsAt?Date.parse(startsAt):NaN;
 const end=endsAt?Date.parse(endsAt):NaN;
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return 'unknown' as const;
 if(now>=end)return 'ended' as const;
 if(now<start-30*60*1000)return 'early' as const;
 return 'open' as const;
}
export function knownCapacity(capacity:unknown,reserved:unknown){
 return typeof capacity==='number'&&Number.isSafeInteger(capacity)&&capacity>=0&&
 typeof reserved==='number'&&Number.isSafeInteger(reserved)&&reserved>=0;
}
export function validScore(value:unknown):number|null{
 return typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=100?value:null;
}
export function validRating(value:unknown):number|null{
 return typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=5?value:null;
}
