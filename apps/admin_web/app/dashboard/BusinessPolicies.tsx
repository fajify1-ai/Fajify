'use client';
import {useEffect,useState} from 'react';
import {adminRequest,type AdminPage} from '../../lib/admin-api';

type Policy={cancellationBps:number;missedPlatformBps:number;missedBusinessBps:number;version:number;commissionBps:number;fixedCommissionMinor:number|null;holdMinutes:number;
 cancellationCutoffMinutes:number;refundWindowHours:number;settlementDelayHours:number;
 gatewayFeeBearer:string;payoutFeeBearer:string;platformDefaultKind?:string|null;platformDefaultVersion?:number|null};
type Business={id:string;name:string;status:string;policy:Policy|null};
const defaults:Policy={version:0,commissionBps:1000,fixedCommissionMinor:null,holdMinutes:10,
 cancellationBps:1000,missedPlatformBps:500,missedBusinessBps:500,cancellationCutoffMinutes:0,refundWindowHours:0,settlementDelayHours:0,gatewayFeeBearer:'platform',payoutFeeBearer:'platform'};
const input='w-full min-w-0 rounded-lg border bg-background p-2 text-sm';
const penalties=[
 ['cancellationBps','Advance cancellation · Fajify (%)'],
 ['missedPlatformBps','Missed Order · Fajify (%)'],
 ['missedBusinessBps','Missed Order · Business (%)'],
] as const;
const fields=[
 ['holdMinutes','Payment hold (minutes)',1,30],
 ['cancellationCutoffMinutes','Cancellation cutoff (minutes before start)',0,525600],

 ['settlementDelayHours','Delay after fulfilment (hours)',0,8760],
] as const;
function fee(p:Policy){
 return p.fixedCommissionMinor==null?p.commissionBps/100+'%':'₦'+(p.fixedCommissionMinor/100).toLocaleString('en-NG');
}
export default function BusinessPolicies(){
 const [rows,setRows]=useState<Business[]>([]),[search,setSearch]=useState(''),[selected,select]=useState('');
 const [revision,reload]=useState(0),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
 useEffect(()=>{
  let live=true;
  async function load(){
   const list:Business[]=[];
   let offset:number|null=0;
   while(live&&offset!==null){
    const data:AdminPage<Business>=await adminRequest('admin/finance/business-policies?limit=50&offset='+offset);
    list.push(...data.items);offset=data.nextOffset;
   }
   if(live){setRows(list);setLoading(false);}
  }
  void load().catch(e=>{if(live){setLoading(false);setMessage(e.message);}});
  return ()=>{live=false;};
 },[revision]);
 const business=rows.find(b=>b.id===selected),policy=business?.policy??defaults;
 const customPolicy=!!business?.policy&&!business.policy.platformDefaultKind;
 const visible=rows.filter(b=>(b.name+' '+b.id).toLowerCase().includes(search.trim().toLowerCase()));
 return <section className="mb-6 space-y-4 rounded-xl border bg-card p-5">
  <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">Business payment policies</h2>
   <button disabled={busy||loading} onClick={()=>{setMessage('');select('');setLoading(true);reload(v=>v+1);}}>Refresh</button></div>
  <p className="text-sm text-muted-foreground">Businesses without a custom policy use category-specific platform defaults. A business policy overrides those defaults across the business’s services for new payment terms. Existing bookings keep their original terms.</p>
  <input className={input} type="search" placeholder="Search by business or ID" aria-label="Find a business" value={search} onChange={e=>setSearch(e.target.value)}/>
  <div className="grid gap-5 lg:grid-cols-2">
   <div className="max-h-96 overflow-y-auto rounded-xl border">
    {loading?<p className="p-3">Loading businesses…</p>:!visible.length?<p className="p-3">No matching businesses</p>:visible.map(b=>
     <button key={b.id} disabled={busy} aria-pressed={b.id===selected} onClick={()=>{select(b.id);setMessage('');}}
      className="flex w-full items-center justify-between gap-3 border-b p-3 text-left hover:bg-accent aria-pressed:bg-accent">
      <span className="min-w-0 break-words">{b.name}<small className="block break-all text-muted-foreground">{b.status} · {b.id}</small></span>
      <strong>{b.policy&&!b.policy.platformDefaultKind?fee(b.policy):"Category defaults"}</strong>
     </button>)}
   </div>
   {!business?<p>Select a business to review its terms.</p>:business.status!=='approved'?<p>Payment policies can be changed after business approval.</p>:
    <form className="space-y-4" key={business.id+':'+policy.version} onSubmit={async event=>{
     event.preventDefault();if(busy)return;
     const data=new FormData(event.currentTarget),fixed=data.get('method')==='fixed';
     const amount=Math.round(Number(data.get('fee'))*100);
     if(!Number.isSafeInteger(amount)||(!fixed&&amount>10000)){setMessage('Use a valid amount or a percentage between 0 and 100.');return;}
     const rate=(key:string)=>Math.round(Number(data.get(key))*100);
     const missedBusinessBps=rate('missedBusinessBps'),missedPlatformBps=rate('missedPlatformBps');
     if(missedBusinessBps+missedPlatformBps>10000){setMessage('Combined Missed Order shares cannot exceed 100%.');return;}
     const body={refundWindowHours:0,cancellationBps:rate('cancellationBps'),missedBusinessBps,missedPlatformBps,expectedVersion:policy.version,commissionBps:fixed?0:amount,...(fixed?{fixedCommissionMinor:amount}:{}),
      gatewayFeeBearer:policy.gatewayFeeBearer,payoutFeeBearer:policy.payoutFeeBearer,
      ...Object.fromEntries(fields.map(([key])=>[key,Number(data.get(key))]))};
     if(!window.confirm('Save these terms for '+business.name+' with a commission of '+(fixed?'₦'+amount/100:amount/100+'%')+' per payment?'))return;
     setBusy(true);setMessage('');
     try{
      const updated=await adminRequest<Policy>('admin/finance/businesses/'+business.id+'/policies',body);
      setRows(list=>list.map(b=>b.id===business.id?{...b,policy:updated}:b));setMessage('Saved for '+business.name+' · Version '+updated.version);
     }catch(e){setMessage(e instanceof Error?e.message:'Unable to save terms.');}finally{setBusy(false);}
    }}>
     <h3 className="font-semibold">{business.name} · {customPolicy?'Business override · Version '+policy.version:'Category defaults'}</h3>
     <div className="grid gap-3 sm:grid-cols-2">
      <label>Commission method<select className={input} name="method" defaultValue={policy.fixedCommissionMinor==null?'percent':'fixed'}>
       <option value="percent">Percentage (%)</option><option value="fixed">Fixed per payment (₦)</option></select></label>
      <label>Commission<input className={input} name="fee" required type="number" min="0" step="0.01" placeholder={!customPolicy?"Enter a custom rate":undefined} defaultValue={customPolicy?(policy.fixedCommissionMinor??policy.commissionBps)/100:undefined}/></label>
      {penalties.map(([key,label])=><label key={key}>{label}<input className={input} name={key} type="number" required min="0" max="100" step="0.01" defaultValue={policy[key]/100}/></label>)}
      {fields.map(([key,title,min,max])=><label key={key}>{title}<input className={input} type="number" required name={key} min={min} max={max} defaultValue={policy[key]}/></label>)}
     </div>
     <p className="text-sm text-muted-foreground">Each percentage applies to the original payment. Cancellation replaces commission. For a Missed Order, funds stay on hold until the customer reschedules at the same price or cancels. Cancellation returns the balance. Zero cutoff allows cancellation until the scheduled start.</p>
     <p className="text-sm text-muted-foreground">Fixed fees are capped at the payment amount. A settlement delay of zero means immediate eligibility after fulfilment.</p>
     <button className="rounded-lg bg-primary px-4 py-2 text-primary-foreground" disabled={busy}>{busy?'Saving…':'Save policy'}</button>
    </form>}
  </div>
  {message&&<p role="status">{message}</p>}
 </section>;
}
