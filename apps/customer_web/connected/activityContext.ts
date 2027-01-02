export type ActivityContext={kind:'reservation'|'order';id:string};
export type NotificationFilter='all'|'unread'|'read';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const validResourceId=(id:string)=>uuid.test(id);
export function activityContext(kind:string,id:string):ActivityContext|null {
 return (kind==='reservation'||kind==='order')&&validResourceId(id)?{kind,id}:null;
}
export function activityToken(value:ActivityContext):string{return value.kind+'~'+value.id;}
export function parseActivityToken(token:string):ActivityContext|null{
 const parts=token.split('~');
 return parts.length===2?activityContext(parts[0],parts[1]):null;
}
export function activityPath(value:ActivityContext){
 if(!activityContext(value.kind,value.id))throw Error('Invalid activity record.');
 return 'customer/'+(value.kind==='reservation'?'reservations':'orders')+'/'+value.id;
}
export function notificationPath(filter:NotificationFilter){
 return 'customer/notifications?state='+filter;
}
