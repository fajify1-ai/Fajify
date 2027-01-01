import {BadRequestException} from '@nestjs/common';
import {z} from 'zod';
const time=z.tuple([z.string().regex(/^(?:[1-9]|1[012])$/),z.string().regex(/^(?:[0-5][05])$/),z.enum(['AM','PM'])]);
const stages=['goals','fees','r-place','r-hours','r-tables','r-rules','r-food','t-place','t-venue','payout','verify','owner-id','cac','location'] as const;
const preferences=z.strictObject({tables:z.number().int().min(1).max(1000),seats:z.number().int().min(1).max(50),duration:z.union([z.literal(60),z.literal(90),z.literal(120),z.literal(180)]),ahead:z.union([z.literal(3),z.literal(10),z.literal(30)]),foodEnabled:z.boolean()});
const setupSchema=z.strictObject({stage:z.enum(stages),kind:z.enum(['restaurant','tickets']),fixed:z.boolean(),categoryLabel:z.string().max(64),
 hours:z.array(z.strictObject({open:z.boolean(),from:time,to:time})).length(7),
 menu:z.array(z.strictObject({name:z.string().trim().min(2).max(160),priceMinor:z.number().int().min(1).max(10000000000),enabled:z.boolean().optional()})).max(10),reservation:preferences.optional(),locationDeferred:z.boolean().optional(),venueCapacity:z.number().int().min(1).max(1000000).optional()});
export type V2Setup=z.infer<typeof setupSchema>;
export function parseV2Setup(raw:unknown):V2Setup{
 if(typeof raw!=='string'||raw.length>4000)throw new BadRequestException('Invalid registration setup');
 let parsed:unknown;try{parsed=JSON.parse(raw);}catch{throw new BadRequestException('Invalid registration setup');}
 const result=setupSchema.safeParse(parsed);
 if(!result.success)throw new BadRequestException('Invalid registration setup');
 if(result.data.venueCapacity!==undefined&&(result.data.kind!=='tickets'||!result.data.fixed))throw new BadRequestException('Venue capacity applies only to a fixed ticketing venue');
 return result.data;
}
const minute=(v:[string,string,'AM'|'PM'])=>(Number(v[0])%12+(v[2]==='PM'?12:0))*60+Number(v[1]);
export function registrationSlots(setup:V2Setup){
 if(setup.kind!=='restaurant')return [];
 const slots:{weekday:number;opensMinute:number;closesMinute:number}[]=[];
 setup.hours.forEach((day,index)=>{
  if(!day.open)return;
  const weekday=(index+1)%7,opensMinute=minute(day.from),closesMinute=minute(day.to);
  if(opensMinute===closesMinute)throw new BadRequestException('Opening and closing time must be different');
  if(closesMinute>opensMinute)slots.push({weekday,opensMinute,closesMinute});
  else {slots.push({weekday,opensMinute,closesMinute:1440});if(closesMinute>0)slots.push({weekday:(weekday+1)%7,opensMinute:0,closesMinute});}
 });
 slots.sort((a,b)=>a.weekday-b.weekday||a.opensMinute-b.opensMinute);
 if(slots.some((row,i)=>i>0&&row.weekday===slots[i-1].weekday&&row.opensMinute<slots[i-1].closesMinute))throw new BadRequestException('Overlapping business hours');
 if(!slots.length)throw new BadRequestException('Set at least one opening day');
 return slots;
}
export function validateV2Submission(setup:V2Setup,services:string[],category?:string){
 const allowed=setup.kind==='restaurant'?['Restaurant','Lounge','Bar','Club','Café','Hotel','Other']:['Concerts and parties','Cinema','Fun park','Comedy and shows','Gallery or museum','Sports and games','Other'];
 const expectedCategory=!setup.categoryLabel?'other':setup.kind==='restaurant'?(setup.categoryLabel==='Hotel'?'hotel':setup.categoryLabel==='Other'?'other':'restaurant'):(setup.categoryLabel==='Cinema'?'cinema':setup.categoryLabel==='Fun park'?'park':setup.categoryLabel==='Other'?'other':'venue');
 const expected=setup.kind==='restaurant'?['reservations',...(setup.menu.some(i=>i.enabled!==false)&&setup.reservation?.foodEnabled!==false?['ordering']:[])]:['tickets'];
 if(setup.stage!=='location'||(setup.categoryLabel!==''&&!allowed.includes(setup.categoryLabel))||(category!==undefined&&category!==expectedCategory)||services.length!==expected.length||expected.some(service=>!services.includes(service))||
  (setup.kind==='tickets'&&(setup.menu.length||setup.reservation!==undefined)))throw new BadRequestException('Complete registration setup');
 const slots=registrationSlots(setup);
 if(setup.reservation&&!slots.some(slot=>slot.closesMinute-slot.opensMinute>=setup.reservation!.duration))throw new BadRequestException('Choose a booking duration that fits your opening hours');
}
