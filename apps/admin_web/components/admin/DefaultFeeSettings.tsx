'use client';
import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import {adminRequest} from '../../lib/admin-api';
import {Button} from '../ui/button';
import {Input} from '../ui/input';
import {confirmProviderAccess,ProviderReauthFields} from './ProviderReauth';

const path='admin/finance/default-fees';
const categories=[
 {kind:'ticket',label:'Tickets',description:'Event tickets and admissions'},
 {kind:'reservation',label:'Reservations',description:'Table and venue bookings'},
 {kind:'order',label:'Orders',description:'Direct food and product orders'},
 {kind:'package',label:'Packages',description:'Bundled services and experiences'},
 {kind:'other',label:'Other services',description:'Services without a separate default'}
] as const;
type Kind=typeof categories[number]['kind'];
type Fee={commissionBps:number;version:number};
type Fees=Record<Kind,Fee>;
const validRate=(rate:unknown):rate is Fee=>{
 if(!rate||typeof rate!=='object')return false;
 const value=rate as Fee;
 return Number.isSafeInteger(value.commissionBps)&&value.commissionBps>=0&&value.commissionBps<=10000&&Number.isSafeInteger(value.version)&&value.version>=1;
};
function ratesFrom(value:unknown):Fees{
 if(!value||typeof value!=='object'||!('data'in value)||!value.data||typeof value.data!=='object')throw Error('Invalid fee response');
 const data=value.data as Record<string,unknown>;
 if(categories.some(category=>!validRate(data[category.kind])))throw Error('Invalid fee response');
 return data as Fees;
}
function percent(value:number){return (value/100).toLocaleString('en-NG',{maximumFractionDigits:2})+'%';}
function parsePercent(value:string):number|null{
 // Convert the decimal text to whole basis points, without floating-point rounding.
 if(!/^(?:\d{1,3}(?:\.\d{1,2})?|\.\d{1,2})$/.test(value))return null;
 const [whole,fraction='']=value.split('.'),bps=Number(whole||0)*100+Number(fraction.padEnd(2,'0'));
 return Number.isInteger(bps)&&bps>=0&&bps<=10000?bps:null;
}
export default function DefaultFeeSettings(){
 const [fees,setFees]=useState<Fees|null>(null),[selected,setSelected]=useState<Kind|null>(null),[draft,setDraft]=useState('');
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[needsRefresh,setNeedsRefresh]=useState(false);
 const [error,setError]=useState(''),[message,setMessage]=useState('');
 const inputRef=useRef<HTMLInputElement>(null),requestLock=useRef(false),loadSequence=useRef(0);
 const refresh=useCallback(async()=>{
  const sequence=++loadSequence.current;
  setLoading(true);setError('');setMessage('');
  try{
   const result=ratesFrom(await adminRequest<unknown>(path));
   if(sequence===loadSequence.current){setFees(result);setSelected(null);setDraft('');setNeedsRefresh(false);}
  }catch{
   if(sequence===loadSequence.current){setFees(null);setSelected(null);setNeedsRefresh(true);setError('Unable to load platform fees. Confirm your Head Administrator access and try again.');}
  }finally{if(sequence===loadSequence.current)setLoading(false);}
 },[]);
 useEffect(()=>{void refresh();return ()=>{loadSequence.current++;};},[refresh]);
 useEffect(()=>{if(selected)inputRef.current?.focus();},[selected]);
 function edit(kind:Kind){
  if(!fees||busy||loading||needsRefresh)return;
  setSelected(kind);setDraft(String(fees[kind].commissionBps/100));setError('');setMessage('');
 }
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!selected||!fees||busy||requestLock.current||needsRefresh)return;
  const kind=selected,current=fees[kind],commissionBps=parsePercent(draft.trim());
  if(commissionBps===null){setError('Enter a percentage from 0 to 100 with no more than two decimal places.');return;}
  if(commissionBps===current.commissionBps){setError('Enter a different rate before saving.');return;}
  const form=event.currentTarget,data=new FormData(form);
  requestLock.current=true;setBusy(true);setError('');setMessage('');
  let writeStarted=false;
  try{
   await confirmProviderAccess(data);
   writeStarted=true;
   const response=await adminRequest<unknown>(path+'/'+kind,{commissionBps,expectedVersion:current.version});
   if(!response||typeof response!=='object'||!('data'in response)||!validRate(response.data)||!('kind'in response.data)||response.data.kind!==kind||response.data.commissionBps!==commissionBps||response.data.version!==current.version+1)throw Error('Unexpected fee response');
   const updated={commissionBps:response.data.commissionBps,version:response.data.version};
   setFees(previous=>previous?{...previous,[kind]:updated}:previous);
   setSelected(null);setDraft('');
   setMessage(categories.find(category=>category.kind===kind)!.label+' default saved · '+percent(updated.commissionBps)+' · Version '+updated.version+'.');
  }catch{
   if(writeStarted){setNeedsRefresh(true);setError('The change could not be confirmed. Refresh current fees before trying again.');}
   else setError('Unable to confirm Head Administrator access. Check your password and authenticator or recovery code.');
  }finally{
   form.reset();requestLock.current=false;setBusy(false);
  }
 }
 const parsed=parsePercent(draft.trim());
 const category=categories.find(item=>item.kind===selected);
 return <section aria-labelledby="default-fees-title" className="mx-auto grid w-full max-w-3xl min-w-0 gap-4 rounded-2xl border bg-card p-5 sm:p-7">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div className="min-w-0"><h2 id="default-fees-title" className="text-xl font-semibold">Default platform fees</h2><p className="mt-1 text-sm text-muted-foreground">Set a separate commission for each service category.</p></div>
   <Button variant="outline" size="sm" onClick={()=>void refresh()} disabled={busy||loading} type="button">{loading?'Refreshing…':'Refresh fees'}</Button>
  </div>
  <div className="rounded-xl border bg-muted/50 p-3 text-sm leading-relaxed">These defaults apply to new payment terms where a business has no custom payment policy. Existing bookings, transactions and approved payment terms are not changed.</div>
  {loading?<p role="status" className="text-sm text-muted-foreground">Loading current fees…</p>:fees?<div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
   {categories.map(({kind,label,description})=><div key={kind} className="grid min-w-0 gap-2 rounded-xl border bg-background p-4">
    <h3 className="font-semibold">{label}</h3>
    <p className="min-h-8 text-xs text-muted-foreground">{description}</p>
    <p className="text-3xl font-semibold tabular-nums">{percent(fees[kind].commissionBps)}</p>
    <p className="text-xs text-muted-foreground">Version {fees[kind].version}</p>
    <Button size="sm" type="button" variant={selected===kind?'default':'outline'} aria-pressed={selected===kind} onClick={()=>edit(kind)} disabled={busy||needsRefresh}>Edit {label.toLowerCase()}</Button>
   </div>)}
  </div>:null}
  {fees&&selected&&category&&!loading&&<form key={selected+':'+fees[selected].version} className="grid min-w-0 gap-4 rounded-xl border p-4 sm:p-5" onSubmit={submit} autoComplete="off" aria-label={'Edit '+category.label.toLowerCase()+' default fee'}>
   <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{category.label} default commission</h3><span className="rounded-full border px-2 py-1 text-xs text-muted-foreground">Current: {percent(fees[selected].commissionBps)}</span></div>
   <label className="grid gap-2 text-sm font-medium">Commission percentage<Input ref={inputRef} inputMode="decimal" type="number" min="0" max="100" step="0.01" required value={draft} onChange={event=>setDraft(event.target.value)} disabled={busy||needsRefresh}/></label>
   <p className="text-xs text-muted-foreground">Use a percentage from 0 to 100, to two decimal places.</p>
   <ProviderReauthFields busy={busy||needsRefresh} purpose="changing platform fees"/>
   <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" disabled={busy} onClick={()=>{setSelected(null);setDraft('');if(!needsRefresh)setError('');}}>Cancel</Button><Button type="submit" disabled={busy||needsRefresh||parsed===null||parsed===fees[selected].commissionBps}>{busy?'Saving…':'Save '+category.label.toLowerCase()+' fee'}</Button></div>
  </form>}
  {message&&<p role="status" className="text-sm font-medium">{message}</p>}
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
 </section>;
}
