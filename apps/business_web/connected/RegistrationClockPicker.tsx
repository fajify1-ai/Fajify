'use client';
import {useId,useLayoutEffect,useRef,useState,type KeyboardEvent} from 'react';

const HOURS=Array.from({length:12},(_,i)=>String(i+1));
const MINUTES=Array.from({length:12},(_,i)=>String(i*5).padStart(2,'0'));
const PERIODS=['AM','PM'];
const ROW=44;

function TimeWheel({label,options,value,onChange}:{label:string;options:string[];value:string;onChange:(value:string)=>void}){
 const id=useId(),ref=useRef<HTMLDivElement>(null);
 const selected=Math.max(0,options.indexOf(value));
 const select=(index:number)=>{
  const next=Math.max(0,Math.min(options.length-1,index));
  onChange(options[next]);
  if(ref.current)ref.current.scrollTop=next*ROW;
 };
 function onKey(event:KeyboardEvent<HTMLDivElement>){
  const next=({ArrowUp:selected-1,ArrowDown:selected+1,Home:0,End:options.length-1,PageUp:selected-3,PageDown:selected+3} as Record<string,number>)[event.key];
  if(next===undefined)return;
  event.preventDefault();select(next);
 }
 return <div className="reg-clock-column">
  <span className="reg-clock-wheel-label">{label}</span>
  <div className="reg-clock-wheel-frame">
   <div ref={ref} className="reg-clock-wheel" role="listbox" tabIndex={0} aria-label={label} aria-activedescendant={id+'-'+selected} onKeyDown={onKey}
    onScroll={event=>{const index=Math.max(0,Math.min(options.length-1,Math.round(event.currentTarget.scrollTop/ROW)));if(index!==selected)onChange(options[index]);}}>
    {options.map((option,i)=><div key={option} id={id+'-'+i} role="option" aria-selected={i===selected} className="reg-clock-option" onClick={()=>{select(i);ref.current?.focus({preventScroll:true});}}>{label==='Hour'?option.padStart(2,'0'):option}</div>)}
   </div>
  </div>
 </div>;
}

export function ClockTimeButton({label,value,onClick,disabled=false}:{label:string;value:string[];onClick:()=>void;disabled?:boolean}){
 const time=value[0].padStart(2,'0')+':'+value[1];
 return <button type="button" className="reg-clock-trigger" aria-label={label+' time, '+time+' '+value[2]} aria-haspopup="dialog" onClick={onClick} disabled={disabled}>
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
  <span className="reg-clock-trigger-value">{time}</span><span className="reg-clock-trigger-period">{value[2]}</span>
 </button>;
}

export default function RegistrationClockPicker({day,field,value,onCancel,onSave}:{day:string;field:'from'|'to';value:string[];onCancel:()=>void;onSave:(value:string[])=>void}){
 const [draft,setDraft]=useState(()=>[...value]),dialog=useRef<HTMLDialogElement>(null),title=useId(),description=useId();
 useLayoutEffect(()=>{
  const node=dialog.current;if(!node)return;
  const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
  const bodyOverflow=document.body.style.overflow;
  node.showModal();document.body.style.overflow='hidden';
  // A hidden dialog cannot scroll its wheels. Center them only after opening.
  node.querySelectorAll<HTMLElement>('.reg-clock-wheel').forEach(wheel=>{const index=Array.from(wheel.children).findIndex(option=>option.getAttribute('aria-selected')==='true');wheel.scrollTop=Math.max(0,index)*ROW;});
  node.querySelector<HTMLElement>('[role=listbox]')?.focus({preventScroll:true});
  return ()=>{if(node.open)node.close();document.body.style.overflow=bodyOverflow;previous?.focus({preventScroll:true});};
 },[]);
 const set=(index:number)=>(next:string)=>setDraft(old=>old[index]===next?old:old.map((item,i)=>i===index?next:item));
 return <dialog ref={dialog} className="reg-clock-dialog" aria-labelledby={title} aria-describedby={description}
  onCancel={event=>{event.preventDefault();onCancel();}} onClick={event=>{if(event.target===event.currentTarget)onCancel();}}>
  <div className="reg-clock-panel">
   <div className="reg-clock-grabber" aria-hidden="true"/>
   <header className="reg-clock-header"><div><p className="reg-clock-day">{day}</p><h2 id={title}>{field==='from'?'Set opening time':'Set closing time'}</h2></div><button className="reg-clock-dismiss" type="button" aria-label="Close time picker" onClick={onCancel}>×</button></header>
   <p id={description} className="reg-clock-description">Scroll to choose a time.</p>
   <div className="reg-clock-reading" aria-hidden="true">{draft[0].padStart(2,'0')}<span>:</span>{draft[1]} <small>{draft[2]}</small></div>
   <div className="reg-clock-wheels"><TimeWheel label="Hour" options={HOURS} value={draft[0]} onChange={set(0)}/><TimeWheel label="Minutes" options={MINUTES} value={draft[1]} onChange={set(1)}/><TimeWheel label="AM or PM" options={PERIODS} value={draft[2]} onChange={set(2)}/></div>
   <div className="reg-clock-actions"><button type="button" className="reg-clock-cancel" onClick={onCancel}>Cancel</button><button type="button" className="reg-clock-confirm" onClick={()=>onSave(draft)}>Set time</button></div>
  </div>
 </dialog>;
}
