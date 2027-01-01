'use client';
import {useState,type FormEvent} from 'react';
import {useBusinessLanguage} from './businessLanguage';
import {useScoped} from './workspace';
import type {MerchantRow} from '@faji/web-ui/types';

export type ReferenceTableForm={name:string;tables:string;seats:string;weekday:string;weekend:string;duration:string;days:string};
const initial:ReferenceTableForm={name:'Table reservation',tables:'4',seats:'4',weekday:'₦5,000',weekend:'₦5,000',duration:'120',days:'10'};
/* Deliberately isolated browser-memory state. The shared reservation API does not
   yet model tables, per-table pricing or the prototype cancellation contract. */
const reviewSettings=new Map<string,ReferenceTableForm>();
const money=new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',maximumFractionDigits:2,minimumFractionDigits:0});
export function parseReferenceTableFee(raw:string):number|null{
 const value=raw.trim().replace(/^₦\s*/,'');
 if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(value))return null;
 const amount=Number(value.replace(/,/g,''));
 return Number.isFinite(amount)&&amount>0&&amount<=100000000?Math.round(amount*100):null;
}
const validWhole=(value:string,min:number,max:number)=>/^\d+$/.test(value.trim())&&Number.isSafeInteger(Number(value))&&Number(value)>=min&&Number(value)<=max;
export function validReferenceTableForm(value:ReferenceTableForm):boolean{
 return value.name.trim().length>=2&&value.name.trim().length<=160&&validWhole(value.tables,1,1000000)&&validWhole(value.seats,1,50)&&Number(value.tables)*Number(value.seats)<=1000000&&validWhole(value.duration,15,720)&&validWhole(value.days,1,90)&&parseReferenceTableFee(value.weekday)!==null&&parseReferenceTableFee(value.weekend)!==null;
}
export function SetupIcon({id}:{id:'hours'|'food'|'next'}){
 return <svg aria-hidden="true" viewBox="0 0 24 24" width={id==='next'?16:20} height={id==='next'?16:20} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
 {id==='hours'?<><circle cx="12" cy="12" r="9.5"/><path d="M12 6v6l4 2"/></>:id==='food'?<path d="M4 3v7m3-7v7m3-7v7M4 7v3a3 3 0 0 0 6 0V7M7 13v9M19 3c-3 1-5 4-5 8v3h5m0-11v19"/>:<path d="m9 6 6 6-6 6"/>}</svg>;
}
export function SetupLink({icon,label,tail,onClick}:{icon:'hours'|'food';label:string;tail?:string;onClick:()=>void}){
 return <button type="button" onClick={onClick}><SetupIcon id={icon}/><span className="setup-link-text">{label}</span><span className="setup-link-tail">{tail}</span><SetupIcon id="next"/></button>;
}
export function ReferenceReservationSetup({branch,items,hours,menu,onSaved}:{branch:string;items:MerchantRow[];hours:()=>void;menu:()=>void;onSaved:()=>void}){
 const {tr}=useBusinessLanguage();
 const [draft,setDraft]=useState<ReferenceTableForm>(()=>({... (reviewSettings.get(branch)??initial)}));
 const [error,setError]=useState('');
 const opening=useScoped<{weekday:number}[]>(branch+'/hours');
 const openDays=Array.from(new Set(opening.data?.map(row=>row.weekday)??[])).sort((a,b)=>a-b);
 const hoursTail=opening.loading||opening.error?'':openDays.join(',')==='1,2,3,4,5,6'?tr('Mon to Sat'):openDays.length===7?tr('Every day'):openDays.length?tr('{count} days',{count:openDays.length}):tr('Closed');
 const hasMenu=items.some(row=>row.kind==='product'&&row.published===true&&row.active!==false);
 const update=(key:keyof ReferenceTableForm,value:string)=>{setDraft(old=>({...old,[key]:value}));setError('');};
 const fee=parseReferenceTableFee(draft.weekday);
 const share=fee===null?'—':money.format(Math.floor(fee*.7)/100);
 const field=(label:string,key:keyof ReferenceTableForm,mode:'text'|'numeric'|'decimal'='text',wide=false)=><label className={wide?'setup-wide':undefined}><span>{tr(label)}</span><input name={key} inputMode={mode} required value={draft[key]} maxLength={key==='name'?160:32} onChange={e=>update(key,e.target.value)} onBlur={()=>{if(key==='weekday'||key==='weekend'){const cents=parseReferenceTableFee(draft[key]);if(cents!==null)update(key,money.format(cents/100));}}}/></label>;
 function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(!validReferenceTableForm(draft)){setError(tr('Enter valid table counts, fees and booking times.'));return;}
  // Only the static private review opts into this component. Never send per-table
  // terms to the live per-guest endpoint, nor change existing booking fixtures.
  reviewSettings.set(branch,{...draft,name:draft.name.trim()});
  onSaved();
 }
 return <form className="v2-reservation-setup" onSubmit={save}>
  <section className="setup-reference-card"><h2>{tr('Seats and tables')}</h2>{field('Booking name','name','text',true)}<div className="setup-pair">{field('Tables','tables','numeric')}{field('Seats per table','seats','numeric')}</div></section>
  <section className="setup-reference-card"><h2>{tr('Table fee')}</h2><div className="setup-pair">{field('Weekdays','weekday','decimal')}{field('Weekends','weekend','decimal')}</div><p className="setup-reference-caption">{tr('For up to {count} people. You get 70%, {amount} a table.',{count:draft.seats,amount:share})}</p></section>
  <section className="setup-reference-card"><h2>{tr('Booking times')}</h2><div className="setup-pair">{field('Minutes per table','duration','numeric')}{field('Book ahead (days)','days','numeric')}</div></section>
  <div className="setup-reference-links"><SetupLink icon="hours" label={tr('Opening hours')} tail={hoursTail} onClick={hours}/><SetupLink icon="food" label={tr('Food add-ons')} tail={tr(hasMenu?'On':'Off')} onClick={menu}/></div>
  <section className="setup-reference-card setup-cancel"><h2>{tr('Cancel rules (same for every place)')}</h2>
   <dl><dt>{tr('Within 30 minutes of booking')}</dt><dd>{tr('Free')}</dd><dt>{tr('More than 24 hours before')}</dt><dd>{tr('90% back')}</dd><dt>{tr('Less than 24 hours, or no-show')}</dt><dd>{tr('No refund on the table fee')}</dd><dt>{tr('Food they pre-ordered')}</dt><dd>{tr('Theirs to pick up')}</dd></dl>
  </section>
  {error&&<p role="alert">{error}</p>}
  <button type="submit" className="setup-reference-save">{tr('Save changes')}</button>
 </form>;
}
