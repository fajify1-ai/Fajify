'use client';
import {useState} from 'react';
import {platform} from '@faji/web-ui/client';
import type {MerchantRow} from '@faji/web-ui/types';

export type TableItem=MerchantRow & {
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
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 return <details className="reservation-card table-calendar" open={!item}>
  <summary>{item?item.name+' · '+item.reservation_capacity+' seats per seating':'Set up table reservations'}</summary>
  <p>Every day opens automatically for the next 31 days. Saved branch hours limit which days and times are available.</p>
  <button type="button" className="faji-outline" onClick={hours}>Review opening hours</button>
  {item?.service_paused&&<p role="alert">Table reservations are paused. Enable them in Services to appear to customers.</p>}
  <form onSubmit={async event=>{
   event.preventDefault();
   if(busy)return;
   const form=new FormData(event.currentTarget);
   const opensMinute=minute(form.get('open')),closesMinute=minute(form.get('close'))||1440,duration=Number(form.get('duration'));
   if(opensMinute+duration>closesMinute){setMessage('Choose a time window long enough for one seating.');return;}
   setBusy(true);setMessage('');
   try{
    await platform(branch+'/reservation-calendar',{name:String(form.get('name')).trim(),capacity:Number(form.get('capacity')),
     priceMinor:Math.round(Number(form.get('price'))*100),opensMinute,closesMinute,duration});
    setMessage('Reservation calendar saved. Select a date to review available seats.');
    refresh();
   }catch(e){setMessage(e instanceof Error?e.message:'Unable to save reservation hours.');}
   finally{setBusy(false);}
  }}>
   <label className="wide">Reservation name<input name="name" required minLength={2} maxLength={160} defaultValue={item?.name??'Table reservation'}/></label>
   <label>Seats per seating<input name="capacity" type="number" required min={1} max={1000000} defaultValue={item?.reservation_capacity}/></label>
   <label>Fee per guest (₦)<input name="price" type="number" min="0.01" step="0.01" required defaultValue={item?Number(item.price_minor)/100:undefined}/></label>
   <label>First seating<input type="time" name="open" required defaultValue={clock(item?.reservation_open??540)}/></label>
   <label>Closing time<input type="time" name="close" required defaultValue={clock((item?.reservation_close??1260)%1440)}/></label>
   <label className="wide">Minutes per seating<input name="duration" type="number" min={15} max={720} required defaultValue={item?.reservation_minutes??60}/></label>
   <small className="wide">Lagos time · Only complete seatings are offered. A closing time of 00:00 means midnight.</small>
   <button className="wide faji-primary" disabled={busy}>{busy?'Saving…':item?'Save reservation hours':'Publish table reservations'}</button>
  </form>
  {message&&<p role="status">{message}</p>}
 </details>;
}
