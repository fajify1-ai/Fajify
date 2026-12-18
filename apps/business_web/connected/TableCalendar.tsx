'use client';
import {useState} from 'react';
import {platform} from '@faji/web-ui/client';
import type {MerchantRow} from '@faji/web-ui/types';

type ExceptionDay={date:string;closed:boolean;priceMinor?:number;open?:number;close?:number};
export type TableItem=MerchantRow & {
 min_party?:number;max_party?:number;advance_days?:number;weekend_minor?:string;
 special_dates?:Record<string,ExceptionDay>;
 reservation_capacity?:number;
 reservation_open?:number;
 reservation_close?:number;
 reservation_minutes?:number;
 service_paused?:boolean;
};
const clock=(minutes:number)=>[Math.floor(minutes/60),minutes%60].map(n=>String(n).padStart(2,'0')).join(':');
function minute(value:FormDataEntryValue|null){
 const [h,m]=String(value).split(':').map(Number);
 return h*60+m;
}

export default function TableCalendar({branch,item,refresh,hours}:{
 branch:string;item?:TableItem;refresh:()=>void;hours:()=>void;
}){
 const [dates,setDates]=useState(()=>Object.values(item?.special_dates??{}).map(value=>({...value,key:crypto.randomUUID()})));
 const [expanded,setExpanded]=useState(false);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [error,setError]=useState('');
 return <details className="reservation-card table-calendar" open={expanded} onToggle={event=>setExpanded(event.currentTarget.open)}>
  <summary><span>Reservation setup<small>Manage seating, pricing and booking times</small></span>
   <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 9 7 7 7-7" fill="none" stroke="currentColor" strokeWidth="2"/></svg>
  </summary>
  <p>Your booking window rolls forward daily. Saved branch hours limit which days and times are available.</p>
  <button type="button" className="faji-outline" onClick={hours}>Review opening hours</button>
  {item?.service_paused&&<p role="alert">Table reservations are paused. Enable them in Services to appear to customers.</p>}
  <form onSubmit={async event=>{
   event.preventDefault();
   if(busy)return;
   const form=new FormData(event.currentTarget);
   const name=String(form.get('name')).trim();
   const capacity=Number(form.get('capacity'));
   const minParty=Number(form.get('minParty'));
   const maxParty=Number(form.get('maxParty'))||Math.min(50,capacity);
   const opensMinute=minute(form.get('open'));
   const closesMinute=minute(form.get('close'))||1440;
   const duration=Number(form.get('duration'));
   setMessage('');
   setError('');
   if(name.length<2){setError('Enter a reservation name with at least two characters.');return;}
   if(minParty>maxParty||maxParty>capacity){
    setError('Set the minimum guests at or below the maximum, and the maximum at or below seats per seating.');
    return;
   }
   if(opensMinute+duration>closesMinute){setError('Choose a time window long enough for one seating.');return;}
   const specialDates=dates.map(({key})=>{
    const date=String(form.get(key+'date')),closed=form.has(key+'closed');
    if(closed)return {date,closed};
    return {date,closed,...(form.get(key+'price')?{priceMinor:Math.round(Number(form.get(key+'price'))*100)}:{}),
     ...(form.get(key+'open')?{open:minute(form.get(key+'open'))}:{}),
     ...(form.get(key+'close')?{close:minute(form.get(key+'close'))||1440}:{})};
   });
   if(new Set(specialDates.map(day=>day.date)).size!==specialDates.length){
    setError('Enter each special date only once.');
    return;
   }
   const shortDay=specialDates.find(day=>!day.closed&&(day.open??opensMinute)+duration>(day.close??closesMinute));
   if(shortDay){setError(`Choose hours on ${shortDay.date} that allow at least one complete seating.`);return;}

   setBusy(true);
   try{
    await platform(branch+'/reservation-calendar',{name,capacity,minParty,maxParty,
     advanceDays:Number(form.get('days')),specialDates,...(form.get('weekend')?{weekendMinor:Math.round(Number(form.get('weekend'))*100)}:{}),
     priceMinor:Math.round(Number(form.get('price'))*100),opensMinute,closesMinute,duration});
    setMessage('Reservation calendar saved. Select a date to review available seats.');
    refresh();
   }catch(e){setError(e instanceof Error?e.message:'Unable to save reservation hours.');}
   finally{setBusy(false);}
  }}>
   <label className="wide">Reservation name<input name="name" required minLength={2} maxLength={160} defaultValue={item?.name??'Table reservation'}/></label>
   <label>Seats per seating<input name="capacity" type="number" required min={1} max={1000000} defaultValue={item?.reservation_capacity}/></label>
   <label>Fee per guest (₦)<input name="price" type="number" min="0.01" step="0.01" required defaultValue={item?Number(item.price_minor)/100:undefined}/></label>
   <label>Minimum guests<input type="number" required name="minParty" min={1} max={50} defaultValue={item?.min_party??1}/></label>
   <label>Maximum guests<input type="number" name="maxParty" min={1} max={50} placeholder="Up to capacity" defaultValue={item?.max_party?Math.min(item.max_party,item.reservation_capacity??50):undefined}/></label>
   <label>Booking window (days)<input type="number" required name="days" min={1} max={90} defaultValue={item?.advance_days??31}/></label>
   <label>Weekend fee per guest (₦)<input name="weekend" type="number" min="0.01" step="0.01" placeholder="Use standard fee" defaultValue={item?.weekend_minor?Number(item.weekend_minor)/100:undefined}/></label>
   <label>First seating<input type="time" name="open" required defaultValue={clock(item?.reservation_open??540)}/></label>
   <label>Closing time<input type="time" name="close" required defaultValue={clock((item?.reservation_close??1260)%1440)}/></label>
   <label className="wide">Minutes per seating<input name="duration" type="number" min={15} max={720} required defaultValue={item?.reservation_minutes??60}/></label>
   <small className="wide">Lagos time · Only complete seatings are offered. A closing time of 00:00 means midnight.</small>
   <h3 className="wide">Special dates and closures</h3>
   <small className="wide">Saturday and Sunday use the weekend fee. A special date takes priority. Blank fields use the usual hours and price.</small>
   {dates.map(d=><fieldset key={d.key} className="wide special-day">
    <label>Date<input name={d.key+'date'} type="date" required defaultValue={d.date}/></label>
    <label>Closed all day<input type="checkbox" name={d.key+'closed'} checked={d.closed} onChange={e=>setDates(dates.map(row=>row.key===d.key?{...row,closed:e.target.checked}:row))}/></label>
    {!d.closed&&<>
     <label>First seating<input type="time" name={d.key+'open'} defaultValue={d.open!=null?clock(d.open):''}/></label>
     <label>Closing time<input type="time" name={d.key+'close'} defaultValue={d.close!=null?clock(d.close%1440):''}/></label>
     <label>Fee per guest (₦)<input type="number" min="0.01" step="0.01" name={d.key+'price'} defaultValue={d.priceMinor?d.priceMinor/100:undefined}/></label>
    </>}
    <button type="button" className="faji-outline" onClick={()=>setDates(dates.filter(row=>row.key!==d.key))}>Remove date</button>
   </fieldset>)}
   <button type="button" className="wide faji-outline" onClick={()=>setDates([...dates,{key:crypto.randomUUID(),date:'',closed:false}])}>Add special date</button>
   <button className="wide faji-primary"  disabled={busy}>{busy?'Saving…':item?'Save reservation hours':'Publish table reservations'}</button>
  </form>
  {error&&<p role="alert">{error}</p>}
  {message&&<p role="status">{message}</p>}
 </details>;
}
