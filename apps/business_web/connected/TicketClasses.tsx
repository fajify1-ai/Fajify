'use client';
import {useRef,useState,type FormEvent,type ReactNode} from 'react';
import {money,platform} from '@faji/web-ui/client';
import {useBusinessLanguage} from './businessLanguage';
import {useScoped} from './workspace';
import {BusinessState as State} from './BusinessLoading';

import {classInput,validTicketClassList,type TicketClass} from './ticketManagement';
const priceInput=(value:string)=>{const digits=value.padStart(3,'0');return digits.slice(0,-2)+'.'+digits.slice(-2)};
export function TicketClassPrice({branch,eventId,legacyPrice,currency,referenceReview}:{branch:string;eventId:string;legacyPrice?:string|number;currency?:string;referenceReview:boolean}){
 const {tr}=useBusinessLanguage();const resource=useScoped<{items:TicketClass[]}>(referenceReview?null:branch+'/events/'+eventId+'/ticket-classes');
 const valid=validTicketClassList(resource.data),rows=valid&&resource.data?resource.data.items:[];
 return <State loading={!referenceReview&&resource.loading} error={!referenceReview?(resource.error||(!resource.loading&&!valid?'Ticket classes unavailable.':'')):''} retry={resource.reload}>
  {rows.length?rows.map(row=><div key={row.id} className="v2-event-data-row"><span>{row.name}</span><strong>{money(row.priceMinor,currency)}</strong></div>):(referenceReview||valid)&&<div className="v2-event-data-row"><span>{tr('Ticket price')}</span><strong>{legacyPrice!=null?money(legacyPrice,currency):tr('Price unavailable')}</strong></div>}
 </State>
}
export default function TicketClasses({branch,eventId,legacyPrice,currency,referenceReview,onEditEvent,onChanged,legacyControls}:{branch:string;eventId:string;legacyPrice?:string|number;currency?:string;referenceReview:boolean;onEditEvent:()=>void;onChanged:()=>void;legacyControls:ReactNode}){
 const {tr}=useBusinessLanguage();
 const path=branch+'/events/'+eventId+'/ticket-classes';
 const resource=useScoped<{items:TicketClass[]}>(referenceReview?null:path);
 const [editing,setEditing]=useState<TicketClass|null|undefined>();
 const [saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const lock=useRef(false);
 const valid=validTicketClassList(resource.data),rows=valid&&resource.data?resource.data.items:[];
 function edit(value:TicketClass|null){setEditing(value);setError('');setNotice('');}
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(lock.current||editing===undefined)return;
  const form=new FormData(e.currentTarget),input=classInput(String(form.get('name')??''),String(form.get('price')??''),Number(form.get('capacity')));
  if(!input){setError(tr('Enter a name, valid ticket price and capacity.'));return}
  lock.current=true;setSaving(true);setError('');setNotice('');
  try{
   if(editing)await platform<TicketClass>(path+'/'+encodeURIComponent(editing.id),{...input,active:form.get('active')==='on'},'PATCH');
   else await platform<TicketClass>(path,input);
   setEditing(undefined);setNotice(tr('Ticket class saved.'));resource.reload();onChanged();
  }catch(e){setError(e instanceof Error?tr(e.message):tr('Unable to save.'));}
  finally{lock.current=false;setSaving(false);}
 }
 const legacy=referenceReview||(!resource.loading&&!resource.error&&valid&&!rows.length);
 return <><article className="faji-card v2-ticket-note v2-ticket-classes">
  <div className="overview-heading"><h2>{tr('Tickets')}</h2>{!referenceReview&&!resource.error&&valid&&editing===undefined&&<button type="button" className="faji-outline" onClick={()=>edit(null)}>{tr('Add ticket class')}</button>}</div>
  <State loading={!referenceReview&&resource.loading} error={!referenceReview?(resource.error||(!resource.loading&&!valid?'Ticket classes unavailable.':'')):''} retry={resource.reload}>
   {legacy&&<><p>{tr('Ticket price')}</p><strong>{legacyPrice!=null?money(legacyPrice,currency):tr('Price unavailable')}</strong><p>{tr('Set the capacity for this event. Fajify checks existing ticket commitments before saving.')}</p><button type="button" className="faji-outline" onClick={onEditEvent}>{tr('Edit event')}</button></>}
   {rows.map(row=><div className="v2-ticket-class-row" key={row.id}><div><strong>{row.name}</strong><p>{money(row.priceMinor,currency)} · {tr('{count} left',{count:row.remaining})}</p><small>{tr('{count} sold',{count:row.issued})} · {tr('{count} held',{count:row.held})}{!row.active?' · '+tr('Paused'):''}</small></div><button type="button" className="faji-outline" disabled={saving||editing!==undefined} onClick={()=>edit(row)}>{tr('Edit')}</button></div>)}
  </State>
  {editing!==undefined&&<form key={editing?.id??'new'} className="v2-event-schedule v2-ticket-class-form" onSubmit={submit}>
   <h3>{tr(editing?'Edit ticket class':'New ticket class')}</h3>
   <label>{tr('Name')}<input name="name" required maxLength={80} placeholder="Regular / VIP" defaultValue={editing?.name??''} disabled={saving}/></label>
   <div className="v2-promo-two">
    <label>{tr('Price (₦)')}<input name="price" inputMode="decimal" required min="0.01" step="0.01" type="number" defaultValue={editing?priceInput(editing.priceMinor):''} disabled={saving}/></label>
    <label>{tr('Capacity')}<input name="capacity" type="number" required min={Math.max(1,(editing?.held??0)+(editing?.issued??0))} max={1000000} defaultValue={editing?.capacity} disabled={saving}/></label>
   </div>
   {editing&&<label className="v2-ticket-class-active"><input type="checkbox" name="active" defaultChecked={editing.active} disabled={saving}/>{tr('Available for sale')}</label>}
   {error&&<p role="alert">{error}</p>}
   <div className="v2-promo-two"><button type="button" className="faji-outline" disabled={saving} onClick={()=>{setEditing(undefined);setError('')}}>{tr('Cancel')}</button><button type="submit" className="faji-primary" disabled={saving}>{tr(saving?'Saving…':'Save ticket class')}</button></div>
  </form>}
  {notice&&<p role="status">{notice}</p>}
 </article>{legacy&&legacyControls}</>
}
