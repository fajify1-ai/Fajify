'use client';

import {useEffect,useRef,useState,type FormEvent} from 'react';
import {money,platform} from '@faji/web-ui/client';
import type {MerchantRow} from '@faji/web-ui/types';
import {useBusinessLanguage} from './businessLanguage';
import {useScoped} from './workspace';
import {BusinessState as State} from './BusinessLoading';

import {promoInput,validPromoList,type PromoCode} from './ticketManagement';

const referenceRows:PromoCode[]=[
 {id:'ref-1',code:'EARLYBIRD',discountKind:'percent',discountValue:'20',expiresAt:'2027-01-03T22:59:59.999Z',usageLimit:100,perPersonLimit:1,eventIds:[],active:true,used:48,held:0},
 {id:'ref-2',code:'VIBES500',discountKind:'fixed',discountValue:'50000',expiresAt:'2026-12-26T22:59:59.999Z',usageLimit:100,perPersonLimit:1,eventIds:[],active:false,used:30,held:0},
 {id:'ref-3',code:'COMEDY10',discountKind:'percent',discountValue:'10',expiresAt:'2027-12-31T22:59:59.999Z',usageLimit:50,perPersonLimit:1,eventIds:[],active:true,used:12,held:0}
];
export default function BusinessPromoCodes({branch,events,referenceReview=false,focusForm=false,onBack}:{branch:string;events:readonly MerchantRow[];referenceReview?:boolean;focusForm?:boolean;onBack:()=>void}){
 const {tr,locale}=useBusinessLanguage();
 const path=branch+'/promo-codes';
 const resource=useScoped<{items:PromoCode[]}>(branch&&!referenceReview?path:null);
 const [rows,setRows]=useState<PromoCode[]>(()=>referenceReview?referenceRows:[]);
 const [scope,setScope]=useState<'all'|'selected'>('all');
 const [picked,setPicked]=useState<string[]>([]);
 const [error,setError]=useState(''),[saving,setSaving]=useState(false),[notice,setNotice]=useState('');
 const locked=useRef(false);
 const newCode=useRef<HTMLFormElement>(null),heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{
  if(focusForm)newCode.current?.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  else heading.current?.focus({preventScroll:true});
 },[focusForm]);
 const selectable=events.filter(item=>item.kind==='event'&&item.active!==false&&item.name?.trim());
 const valid=validPromoList(resource.data);
 const invalid=!referenceReview&&!resource.loading&&!resource.error&&!valid;
 const visibleRows=referenceReview?rows:valid&&resource.data?resource.data.items:[];
 const unavailable=!referenceReview&&(resource.loading||!!resource.error||!valid);
 const disabled=saving||unavailable;
 async function create(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(locked.current||disabled)return;
  const form=e.currentTarget,d=new FormData(form);
  const validPicked=selectable.filter(item=>picked.includes(item.id)).map(item=>item.id);
  const input=promoInput(String(d.get('code')??''),String(d.get('off')??''),String(d.get('end')??''),Number(d.get('uses')),Number(d.get('per')),scope==='all'?[]:validPicked);
  if(!input||scope==='selected'&&!validPicked.length||visibleRows.some(r=>r.code===input.code)){
   setError(tr('Enter a valid code, discount, date, usage limits and scope.'));return;
  }
  locked.current=true;setSaving(true);setError('');setNotice('');
  try{
   if(referenceReview)setRows(old=>[...old,{...input,id:input.code,active:true,used:0,held:0}]);
   else{await platform<PromoCode>(path,input);resource.reload();}
   form.reset();setScope('all');setPicked([]);setNotice(tr('Promo code created.'));
  }catch(e){setError(e instanceof Error?tr(e.message):tr('Unable to save.'));}
  finally{locked.current=false;setSaving(false);}
 }
 async function toggle(row:PromoCode){
  if(locked.current||disabled)return;
  locked.current=true;setSaving(true);setError('');setNotice('');
  try{
   if(referenceReview)setRows(old=>old.map(r=>r.id===row.id?{...r,active:!r.active}:r));
   else{await platform(path+'/'+encodeURIComponent(row.id),{active:!row.active},'PATCH');resource.reload();}
  }catch(e){setError(e instanceof Error?tr(e.message):tr('Unable to save.'));}
  finally{locked.current=false;setSaving(false);}
 }
 function describe(row:PromoCode){
  const discount=row.discountKind==='percent'?row.discountValue+'%':money(row.discountValue,'NGN');
  const date=new Date(row.expiresAt).toLocaleDateString(locale,{day:'numeric',month:'short',timeZone:'Africa/Lagos'});
  const eventScope=row.eventIds.length?row.eventIds.map(id=>events.find(i=>i.id===id)?.name??tr('Selected event')).join(', '):tr('All events');
  return tr('{discount} off · {used} of {total} used · {per} per person · ends {date} · {scope}',{discount,used:row.used,total:row.usageLimit,per:row.perPersonLimit,date,scope:eventScope});
 }
 return <section className="v2-promo-page" aria-labelledby="promo-title">
  <p className="v2-promo-eyebrow">{tr('All events')}</p>
  <header className="v2-promo-heading"><button type="button" className="v2-promo-back" onClick={onBack} aria-label={tr('Back')}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m14 5-7 7 7 7M7 12h14"/></svg></button><h1 ref={heading} tabIndex={-1} id="promo-title">{tr('Promo codes')}</h1></header>
  <section className="v2-promo-card v2-promo-list" aria-label={tr('Promo codes')}>
   <State loading={!referenceReview&&resource.loading} error={!referenceReview?(resource.error||(invalid?'Promo codes are unavailable.':'')):''} retry={resource.reload}>
    {visibleRows.length?visibleRows.map(row=><article key={row.id} className="v2-promo-row"><div><strong>{row.code}</strong><p>{describe(row)}{row.held>0?' · '+tr('{count} held',{count:row.held}):''}</p></div><button type="button" className="v2-promo-switch" role="switch" aria-checked={row.active} aria-label={tr('{code} on',{code:row.code})} disabled={disabled||Date.parse(row.expiresAt)<=Date.now()} onClick={()=>void toggle(row)}><span/></button></article>):<div className="v2-promo-row"><p role="status">{tr('No promo codes yet.')}</p></div>}
   </State>
  </section>
  <form ref={newCode} className="v2-promo-card v2-promo-form" onSubmit={create} aria-labelledby="promo-form-title">
   <h2 id="promo-form-title">{tr('New code')}</h2>
   <label><span>{tr('Code')}</span><input name="code" placeholder={tr('e.g. NEWYEAR')} maxLength={32} disabled={disabled} required /></label>
   <div className="v2-promo-two">
    <label><span>{tr('How much off')}</span><input name="off" placeholder="10% or ₦1,000" disabled={disabled} required /></label>
    <label><span>{tr('Ends on')}</span><input name="end" type="date" disabled={disabled} required /></label>
   </div>
   <div className="v2-promo-two">
    <label><span>{tr('Total uses')}</span><input name="uses" type="number" inputMode="numeric" min={1} placeholder="50" disabled={disabled} required /></label>
    <label><span>{tr('Uses per person')}</span><input name="per" type="number" inputMode="numeric" min={1} defaultValue={1} disabled={disabled} required /></label>
   </div>
   <fieldset className="v2-promo-scope"><legend>{tr('Works on')}</legend><div className="v2-promo-chips" role="group" aria-label={tr('Works on')}>
    <button type="button" disabled={disabled} aria-pressed={scope==='all'} onClick={()=>setScope('all')}>{tr('All events and tickets')}</button>
    <button type="button" disabled={disabled} aria-pressed={scope==='selected'} onClick={()=>setScope('selected')}>{tr('Only the ones I pick')}</button>
   </div>
   {scope==='selected'&&<div className="v2-promo-pick">{selectable.length?selectable.map(item=><label key={item.id}><input type="checkbox" disabled={disabled} checked={picked.includes(item.id)} onChange={e=>setPicked(old=>e.target.checked?[...old,item.id]:old.filter(id=>id!==item.id))}/><span><strong>{item.name}</strong> · {tr('All tickets')}</span></label>):<p>{tr('No events in this view.')}</p>}</div>}
   </fieldset>
   {error&&<p role="alert" className="v2-promo-error">{error}</p>}
   {notice&&<p role="status">{notice}</p>}
   <button className="v2-promo-create" disabled={disabled} type="submit">{tr(saving?'Saving…':'Create code')}</button>
  </form>
 </section>;
}
