'use client';

import {useEffect,useRef,useState,type FormEvent} from 'react';
import type {MerchantRow} from '@faji/web-ui/types';
import {useBusinessLanguage} from './businessLanguage';

type PromoRow={code:string;description:string;active:boolean;ended?:boolean};
const referenceRows:PromoRow[]=[
 {code:'EARLYBIRD',description:'20% off · 48 of 100 used · 1 per person · ends 3 Jan · All events',active:true},
 {code:'VIBES500',description:'₦500 off · ended 26 Dec · Rooftop Night Party only',active:false,ended:true},
 {code:'COMEDY10',description:'10% off · 12 of 50 used · 1 per person · ends 31 Dec · New Year Comedy Night only',active:true}
];

/** Checkout does not yet expose a ticket-code contract. The private reference
 * mode can exercise the prototype locally; production never fabricates a code,
 * records a pretend save, or treats announcement promotions as discounts. */
export default function BusinessPromoCodes({events,referenceReview=false,focusForm=false,onBack}:{events:readonly MerchantRow[];referenceReview?:boolean;focusForm?:boolean;onBack:()=>void}){
 const {tr}=useBusinessLanguage();
 const [rows,setRows]=useState<PromoRow[]>(()=>referenceReview?referenceRows:[]);
 const [scope,setScope]=useState<'all'|'selected'>('all');
 const [picked,setPicked]=useState<string[]>([]);
 const [error,setError]=useState('');
 const newCode=useRef<HTMLFormElement>(null),heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{
  if(focusForm)newCode.current?.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  else heading.current?.focus({preventScroll:true});
 },[focusForm]);
 const selectable=events.filter(item=>item.kind==='event'&&item.active!==false&&item.name?.trim());
 const visibleRows=referenceReview?rows:[];
 function create(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(!referenceReview)return;
  const d=new FormData(e.currentTarget);
  const code=String(d.get('code')??'').trim().toUpperCase(),off=String(d.get('off')??'').trim(),end=String(d.get('end')??'').trim();
  const total=Number(d.get('uses')),per=Number(d.get('per'));
  if(!/^[A-Z0-9_-]{2,32}$/.test(code)||!(/^(?:100|[1-9][0-9]?)%$/.test(off)||/^₦?\s*[1-9][0-9,]*(?:\.\d{1,2})?$/.test(off))||!end||!Number.isSafeInteger(total)||total<1||!Number.isSafeInteger(per)||per<1||per>total||scope==='selected'&&!picked.length||rows.some(r=>r.code===code)){
   setError(tr('Enter a valid code, discount, date, usage limits and scope.'));return;
  }
  const names=selectable.filter(item=>picked.includes(item.id)).map(item=>item.name).join(', ');
  setRows(old=>[...old,{code,description:tr('{discount} off · 0 of {total} used · {per} per person · ends {date} · {scope}',{discount:off,total,per,date:end,scope:scope==='all'?tr('All events'):names}),active:true}]);
  e.currentTarget.reset();setScope('all');setPicked([]);setError('');
 }
 return <section className="v2-promo-page" aria-labelledby="promo-title">
  <p className="v2-promo-eyebrow">{tr('All events')}</p>
  <header className="v2-promo-heading"><button type="button" className="v2-promo-back" onClick={onBack} aria-label={tr('Back')}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m14 5-7 7 7 7M7 12h14"/></svg></button><h1 ref={heading} tabIndex={-1} id="promo-title">{tr('Promo codes')}</h1></header>
  <section className="v2-promo-card v2-promo-list" aria-label={tr('Promo codes')}>
   {visibleRows.length?visibleRows.map(row=><article key={row.code} className="v2-promo-row"><div><strong>{row.code}</strong><p>{row.description}</p></div><button type="button" className="v2-promo-switch" role="switch" aria-checked={row.active} aria-label={tr('{code} on',{code:row.code})} disabled={row.ended} onClick={()=>setRows(old=>old.map(r=>r.code===row.code?{...r,active:!r.active}:r))}><span/></button></article>):<div className="v2-promo-row"><p id="promo-unavailable" role="status">{tr('Promo codes are unavailable.')}</p></div>}
  </section>
  <form ref={newCode} className="v2-promo-card v2-promo-form" onSubmit={create} aria-labelledby="promo-form-title" aria-describedby={!referenceReview?'promo-unavailable':undefined}>
   <h2 id="promo-form-title">{tr('New code')}</h2>
   <label><span>{tr('Code')}</span><input name="code" placeholder={tr('e.g. NEWYEAR')} maxLength={32} disabled={!referenceReview} required /></label>
   <div className="v2-promo-two">
    <label><span>{tr('How much off')}</span><input name="off" placeholder="10% or ₦1,000" disabled={!referenceReview} required /></label>
    <label><span>{tr('Ends on')}</span><input name="end" placeholder={tr('Sun 31 Jan')} disabled={!referenceReview} required /></label>
   </div>
   <div className="v2-promo-two">
    <label><span>{tr('Total uses')}</span><input name="uses" type="number" inputMode="numeric" min={1} placeholder="50" disabled={!referenceReview} required /></label>
    <label><span>{tr('Uses per person')}</span><input name="per" type="number" inputMode="numeric" min={1} defaultValue={1} disabled={!referenceReview} required /></label>
   </div>
   <fieldset className="v2-promo-scope"><legend>{tr('Works on')}</legend><div className="v2-promo-chips" role="group" aria-label={tr('Works on')}>
    <button type="button" aria-pressed={scope==='all'} onClick={()=>setScope('all')}>{tr('All events and tickets')}</button>
    <button type="button" aria-pressed={scope==='selected'} onClick={()=>setScope('selected')}>{tr('Only the ones I pick')}</button>
   </div>
   {scope==='selected'&&<div className="v2-promo-pick">{selectable.length?selectable.map(item=><label key={item.id}><input type="checkbox" disabled={!referenceReview} checked={picked.includes(item.id)} onChange={e=>setPicked(old=>e.target.checked?[...old,item.id]:old.filter(id=>id!==item.id))}/><span><strong>{item.name}</strong> · {tr('All tickets')}</span></label>):<p>{tr('No events in this view.')}</p>}</div>}
   </fieldset>
   {error&&<p role="alert" className="v2-promo-error">{error}</p>}
   <button className="v2-promo-create" disabled={!referenceReview} type="submit">{tr('Create code')}</button>
  </form>
 </section>;
}
