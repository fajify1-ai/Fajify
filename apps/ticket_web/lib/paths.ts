export const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const slugPattern=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export function validSlug(value:unknown):value is string{return typeof value==='string'&&value.length>=3&&value.length<=64&&slugPattern.test(value);}
const UUID='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
export function ticketRoute(path:string,method:string):boolean{
 if(method==='GET')return ['auth/me','customer/profile','customer/tickets'].includes(path)||new RegExp('^discovery/(?:offerings/'+UUID+'|venues/'+UUID+'|events/'+UUID+'/(?:availability|ticket-classes))$','i').test(path)||new RegExp('^customer/payments/'+UUID+'(?:/receipt)?$','i').test(path);
 return method==='POST'&&(path==='customer/paid-holds'||path==='customer/paid-holds/ticket-quote'||new RegExp('^customer/payments/'+UUID+'/checkout$','i').test(path));
}
const authPaths:Record<string,string>={'get-session':'GET','sign-in/email':'POST','sign-up/email':'POST','two-factor/verify-totp':'POST','two-factor/verify-backup-code':'POST','sign-out':'POST'};
export function ticketAuthRoute(path:string,method:string){return Object.hasOwn(authPaths,path)&&authPaths[path]===method;}
