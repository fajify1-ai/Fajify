import type {Schema} from '@faji/web-ui/types';

export function storeReviewStats(venue:Schema<'VenueDetail'>|null,branchId:string){
 if(venue?.id!==branchId||!Number.isSafeInteger(venue.reviewCount)||venue.reviewCount<0)return null;
 const rating=typeof venue.rating==='string'&&/^\d(?:\.\d{1,2})?$/.test(venue.rating)?Number(venue.rating):NaN;
 return {count:venue.reviewCount,rating:venue.reviewCount&&Number.isFinite(rating)&&rating>=0&&rating<=5?rating:null};
}
export function storeHours(venue:Schema<'VenueDetail'>|null,branchId:string,now:Date,locale:string){
 if(venue?.id!==branchId||!Array.isArray(venue.hours))return null;
 try{
  const parts=new Intl.DateTimeFormat('en-US',{timeZone:venue.timezone,weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);
  const day=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(parts.find(x=>x.type==='weekday')?.value??'');
  const minute=Number(parts.find(x=>x.type==='hour')?.value)*60+Number(parts.find(x=>x.type==='minute')?.value);
  const days=venue.hours.filter(x=>Number.isSafeInteger(x.weekday)&&x.weekday>=0&&x.weekday<=6&&Number.isSafeInteger(x.opensMinute)&&Number.isSafeInteger(x.closesMinute)&&x.opensMinute>=0&&x.closesMinute<=1440&&x.opensMinute<x.closesMinute);
  if(!days.length||day<0||!Number.isFinite(minute))return null;
  const current=days.find(x=>x.weekday===day&&x.opensMinute<=minute&&minute<x.closesMinute);
  return current?{open:true,until:new Intl.DateTimeFormat(locale,{timeZone:'UTC',hour:'numeric',minute:'2-digit',hour12:true}).format(new Date(Date.UTC(2020,0,1,Math.floor(current.closesMinute/60)%24,current.closesMinute%60)))}:{open:false,until:null};
 }catch{return null}
}
export function currentPromotion(items:Schema<'WebPromotion'>[]|undefined,businessId:string,now:number){
 return items?.find(p=>p.business_id===businessId&&typeof p.title==='string'&&typeof p.description==='string'&&Date.parse(p.expires_at)>now)??null;
}
