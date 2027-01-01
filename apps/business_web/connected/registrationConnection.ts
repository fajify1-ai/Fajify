/** Data shared with the existing onboarding API. Only business configuration is persisted. */
import type {Hours} from './RegistrationJourney';
export type V2Stage='goals'|'fees'|'r-place'|'r-hours'|'r-tables'|'r-rules'|'r-food'|'t-place'|'t-venue'|'payout'|'verify'|'owner-id'|'cac'|'location';
export const v2Stages:readonly V2Stage[]=['goals','fees','r-place','r-hours','r-tables','r-rules','r-food','t-place','t-venue','payout','verify','owner-id','cac','location'];
export type ReservationPreferences={tables:number;seats:number;duration:number;ahead:number;foodEnabled:boolean};
export const defaultReservationPreferences:ReservationPreferences={tables:4,seats:4,duration:120,ahead:10,foodEnabled:true};
export type Setup={stage:V2Stage;kind:'restaurant'|'tickets';fixed:boolean;categoryLabel:string;hours:Hours[];menu:{name:string;priceMinor:number;enabled?:boolean}[];reservation?:ReservationPreferences;locationDeferred?:boolean;venueCapacity?:number};
export type DraftFields={category:string;services:string[];scale:string;fullName:string;email:string;phone:string;regNum:string;certificateName?:string;bizAddr:string;city:string;lga:string;landmark:string;idType:string;latitude?:number;longitude?:number;v2?:string};
export type SavedDraft={revision:number;resumeApplicationId?:string;data:{step:number;businessName:string;fields?:string}};
/** Blank is optional; null represents an invalid entry and must never be submitted. */
export function parseVenueCapacity(raw:string):number|undefined|null{
 const value=raw.trim();if(!value)return undefined;
 if(!/^\d+$/.test(value))return null;
 const n=Number(value);return Number.isSafeInteger(n)&&n>=1&&n<=1000000?n:null;
}
export function normalizePhone(raw:string){const v=raw.replace(/[\s()-]/g,'');return /^0[1-9]\d{9}$/.test(v)?'+234'+v.slice(1):v;}
export function validPhone(raw:string){return /^(?:\+234[1-9]\d{9}|\+(?!234)[1-9]\d{7,14})$/.test(normalizePhone(raw));}
export function toMinute(value:string[]){return (Number(value[0])%12+(value[2]==='PM'?12:0))*60+Number(value[1]);}
/** Split midnight/overnight at the calendar-day boundary without losing Sunday→Monday. */
export function weeklySlots(hours:Hours[]){
 const slots:{weekday:number;opensMinute:number;closesMinute:number}[]=[];
 hours.forEach((hour,index)=>{
  if(!hour.open)return;
  const weekday=(index+1)%7,opensMinute=toMinute(hour.from),closesMinute=toMinute(hour.to);
  if(opensMinute===closesMinute)throw Error('Opening and closing time must be different.');
  if(closesMinute>opensMinute)slots.push({weekday,opensMinute,closesMinute});
  else {slots.push({weekday,opensMinute,closesMinute:1440});if(closesMinute>0)slots.push({weekday:(weekday+1)%7,opensMinute:0,closesMinute});}
 });
 slots.sort((a,b)=>a.weekday-b.weekday||a.opensMinute-b.opensMinute);
 if(slots.some((s,i)=>i>0&&s.weekday===slots[i-1].weekday&&s.opensMinute<slots[i-1].closesMinute))throw Error('Opening hours overlap with the previous day.');
 return slots;
}
export function legacyCategory(kind:Setup['kind'],label:string){
 if(!label)return 'other'; // No subtype supplied; do not guess one.
 if(kind==='restaurant')return label==='Hotel'?'hotel':label==='Other'?'other':'restaurant';
 return label==='Cinema'?'cinema':label==='Fun park'?'park':label==='Other'?'other':'venue';
}
export function stageStep(stage:V2Stage){return ({goals:1,fees:2,'r-place':3,'r-hours':4,'r-tables':4,'r-rules':5,'r-food':5,'t-place':3,'t-venue':4,payout:6,verify:7,'owner-id':7,cac:7,location:7})[stage];}
export function buildDraft(revision:number,businessName:string,fields:DraftFields,setup:Setup,complete=false){
 // Raw passwords, codes, account numbers, identity files and PINs are never serialized.
 const {category,services,scale,fullName,email,phone,regNum,certificateName,bizAddr,city,lga,landmark,idType,latitude,longitude}=fields;
 return {revision,step:complete?8:stageStep(setup.stage),businessName:businessName.trim(),fields:JSON.stringify({category,services,scale,fullName,email,phone,regNum,...(certificateName?{certificateName}:{}),bizAddr,city,lga,landmark,idType,latitude,longitude,v2:JSON.stringify(setup)})};
}
