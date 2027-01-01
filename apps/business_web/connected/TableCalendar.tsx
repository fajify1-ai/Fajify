'use client';
import {useState,useRef} from 'react';
import {platform} from '@faji/web-ui/client';
import type {MerchantRow} from '@faji/web-ui/types';
import {SetupLink} from './ReferenceReservationSetup';
import {useBusinessLanguage} from './businessLanguage';

import type {ReservationPreferences} from './registrationConnection';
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

function TimeSelect({name,minutes}:{name:string;minutes:number}){
 const times=Array.from({length:96},(_,index)=>index*15);
 if(!times.includes(minutes))times.push(minutes);
 return <span className="setup-time"><select name={name} defaultValue={clock(minutes)}>
  {times.sort((a,b)=>a-b).map(time=>{
   const hour=Math.floor(time/60);
   return <option key={time} value={clock(time)}>{String(hour%12||12).padStart(2,'0')}:{clock(time).slice(-2)} {hour<12?'AM':'PM'}</option>;
  })}
 </select></span>;
}

export default function TableCalendar({branch,item,refresh,hours,menu,initialExpanded=false,dedicated=false,draft}:{
 branch:string;item?:TableItem;refresh:()=>void;hours:()=>void;menu?:()=>void;initialExpanded?:boolean;dedicated?:boolean;draft?:ReservationPreferences&{opensMinute?:number;closesMinute?:number};
}){
 const {tr}=useBusinessLanguage();
 const [dates,setDates]=useState(()=>Object.values(item?.special_dates??{}).map((value,index)=>({...value,key:String(index)})));
 const nextKey=useRef(dates.length);
 const [weekday,setWeekday]=useState(item?.price_minor?String(Number(item.price_minor)/100):"");
 const [expanded,setExpanded]=useState(initialExpanded);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [error,setError]=useState('');
 return <details className={dedicated?"reservation-card table-calendar v2-flat-reservation-setup":"reservation-card table-calendar"} open={expanded} onToggle={event=>setExpanded(event.currentTarget.open)}>
  <summary><span>Reservation setup<small>Manage seating, pricing and booking times</small></span>
   <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 9 7 7 7-7" fill="none" stroke="currentColor" strokeWidth="2"/></svg>
  </summary>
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
   if(maxParty>capacity){setError('Guests per seating cannot exceed venue capacity.');return;}
   if(minParty>maxParty){
    setError('Min. guests per booking cannot exceed guests per seating or venue capacity.');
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
    setMessage('Changes saved.');
    refresh();
   }catch(e){setError(e instanceof Error?e.message:'Unable to save reservation hours.');}
   finally{setBusy(false);}
  }}>
   <section>
    <h3>{dedicated?tr("Seating capacity"):tr("Seating & capacity")}</h3>
    <label className="wide">{dedicated?tr("Booking name"):"Reservation name"}<input name="name" required minLength={2} maxLength={160} defaultValue={item?.name??'Table reservation'}/></label>
    <label>Guests per seating<input type="number" name="maxParty" required min={1} max={50} defaultValue={Math.min(item?.max_party??draft?.seats??(item?50:4),item?.reservation_capacity??50)}/></label>
    <label>Min. guests per booking<input type="number" required name="minParty" min={1} max={50} defaultValue={item?.min_party??1}/></label>
    <label className="wide">Venue capacity (guests)<input name="capacity" type="number" required min={1} max={1000000} defaultValue={item?.reservation_capacity??(draft?draft.tables*draft.seats:40)}/></label>
   </section>
   <section>
    <h3>{tr("Fees per guest")}</h3>
    <label>Weekday (₦)<input name="price" type="number" min="0.01" step="0.01" required placeholder="0" value={weekday} onChange={e=>setWeekday(e.target.value)}/></label>
    <label>Weekend (₦)<input name="weekend" type="number" min="0.01" step="0.01" placeholder={weekday||"0"} defaultValue={item?.weekend_minor?Number(item.weekend_minor)/100:undefined}/></label>
   </section>
   <section>
   {dedicated&&<h3>{tr("Booking times")}</h3>}
   <details className="date-options" onInvalid={event=>{event.currentTarget.open=true;}}>
    <summary>Booking schedule</summary>
    <h3>Special dates and closures</h3>
    {!dedicated&&<button type="button" className="faji-outline" onClick={hours}>Review opening hours</button>}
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
   <button type="button" className="wide faji-outline" onClick={()=>setDates([...dates,{key:String(nextKey.current++),date:'',closed:false}])}>Add special date</button>
   </details>
    <label>First seating<TimeSelect name="open" minutes={item?.reservation_open??draft?.opensMinute??720}/></label>
    <label>Closing time<TimeSelect name="close" minutes={(item?.reservation_close??draft?.closesMinute??1320)%1440}/></label>
    <label>Minutes per seat<input name="duration" type="number" min={15} max={720} required defaultValue={item?.reservation_minutes??draft?.duration??90}/></label>
    <label>Book ahead (days)<input type="number" required name="days" min={1} max={90} defaultValue={item?.advance_days??draft?.ahead??30}/></label>
    <small className="wide">Minutes per seat is how long a seat is held for a booking.</small>
   </section>
   {dedicated&&<div className="setup-reference-links"><SetupLink icon="hours" label={tr("Opening hours")} onClick={hours}/>{menu&&<SetupLink icon="food" label={tr("Menu")} onClick={menu}/>}</div>}
   <footer><button className="setup-save" disabled={busy}>{busy?'Saving…':'Save changes'}</button></footer>
  </form>
  {error&&<p role="alert">{error}</p>}
  {message&&<p role="status">{message}</p>}
 </details>;
}
