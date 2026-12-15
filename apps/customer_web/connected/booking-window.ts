export function beforeCutoff(start:string|null|undefined,minutes:number|undefined,now:number){
 return !!start&&minutes!=null&&minutes>=0&&Date.parse(start)>now+minutes*60000;
}
export function canChangeBooking(row:{status:string;reservationStatus?:string|null;startsAt?:string|null;cancellationCutoffMinutes?:number;hasRedeemedTicket?:boolean;kind:string},now:number){
 if(row.status!=='confirmed'||row.hasRedeemedTicket)return false;
 if(row.kind==='reservation'&&row.reservationStatus==='missed_order')return true;
 if(row.kind==='ticket'?row.hasRedeemedTicket!==false:row.reservationStatus!=='confirmed')return false;
 return beforeCutoff(row.startsAt,row.cancellationCutoffMinutes,now);
}
