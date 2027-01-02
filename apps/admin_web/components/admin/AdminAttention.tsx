'use client';

import {useEffect,useRef,useState} from 'react';
import {Building2,ChevronRight,CircleHelp,MapPin,RefreshCw,ShieldCheck,TriangleAlert} from 'lucide-react';
import type {components} from '@faji/web-ui/contracts';
import {adminRequest} from '../../lib/admin-api';
import {Badge} from '../ui/badge';
import {Button} from '../ui/button';
import {Skeleton} from '../ui/skeleton';
import type {AdminView} from './types';

type QueueSummary=components['schemas']['AdminAttentionQueueView'];
export const attentionQueues={
 business_approvals:{label:'Business approvals',view:'applications',icon:Building2},
 account_kyc:{label:'Account KYC',view:'account-kyc',icon:ShieldCheck},
 location_reviews:{label:'Location reviews',view:'locations',icon:MapPin},
 support_cases:{label:'Open support cases',view:'support',icon:CircleHelp},
 incidents:{label:'Unresolved incidents',view:'incidents',icon:TriangleAlert}
} as const;

const dateFormat=new Intl.DateTimeFormat('en-NG',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Lagos'});
const numberFormat=new Intl.NumberFormat('en-NG');
const waitingSince=(queue:QueueSummary)=>(queue.oldestAt?Date.parse(queue.oldestAt):Infinity);

export function useAttentionQueues(onOverview:boolean,enabled:boolean){
 const [queues,setQueues]=useState<QueueSummary[]>([]);
 const [failure,setFailure]=useState(false);
 const [loading,setLoading]=useState(true);
 const [version,setVersion]=useState(0);
 const wasOverview=useRef(onOverview);
 const lastRead=useRef(0);
 // The overview is live while visible. Navigation and explicit refresh
 // still revalidate immediately, regardless of the foreground interval.
 useEffect(()=>{
  if(!enabled||!onOverview||loading)return;
  const update=()=>{
   if(document.hidden||performance.now()-lastRead.current<15000)return;
   lastRead.current=performance.now();
   setVersion(value=>value+1);
  };
  const timer=window.setInterval(update,30000);
  window.addEventListener('focus',update);
  document.addEventListener('visibilitychange',update);
  return ()=>{
   window.clearInterval(timer);
   window.removeEventListener('focus',update);
   document.removeEventListener('visibilitychange',update);
  };
 },[enabled,onOverview,loading]);
 // Entering Overview refreshes the counts; leaving it doesn't dispatch another read.
 useEffect(()=>{if(onOverview&&!wasOverview.current)setVersion(value=>value+1);wasOverview.current=onOverview;},[onOverview]);
 useEffect(()=>{
  if(!enabled){setQueues([]);setLoading(false);setFailure(false);return;}
  const controller=new AbortController();let active=true;
  lastRead.current=performance.now();
  setLoading(true);
  setFailure(false);
  void adminRequest<QueueSummary[]>('admin/operations/attention',undefined,controller.signal).then(data=>{
   if(!active)return;
   setQueues([...data].sort((a,b)=>Number(b.urgentCount>0)-Number(a.urgentCount>0)
    ||Number(b.count>0)-Number(a.count>0)||waitingSince(a)-waitingSince(b)));
  }).catch(()=>{
   if(active){setFailure(true);setQueues([]);}
  }).finally(()=>{if(active)setLoading(false);});
  return ()=>{active=false;controller.abort();};
 },[version,enabled]);
 return {queues,failure,loading,refresh:()=>setVersion(value=>value+1)};
}
export type AttentionState=ReturnType<typeof useAttentionQueues>;

export function AdminAttention({state,onNavigate}:{state:AttentionState;onNavigate:(view:AdminView)=>void}){
 return <section aria-labelledby="attention-heading" aria-busy={state.loading}>
  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
   <div>
    <h2 id="attention-heading" className="text-lg font-semibold tracking-tight">Needs attention</h2>
    <p className="mt-0.5 text-sm text-muted-foreground">Current queues you can access</p>
   </div>
   <Button type="button" variant="outline" size="sm" disabled={state.loading} onClick={state.refresh}><RefreshCw className="size-3.5"/>Refresh queues</Button>
  </div>
  {state.loading&&!state.queues.length?<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
   {[1,2,3].map(value=><Skeleton key={value} className="h-28 w-full rounded-xl"/>)}
  </div>:state.failure?<p role="alert" className="rounded-xl border bg-card p-4 text-sm text-destructive">Could not load the priority queues. Refresh to try again.</p>
   :!state.queues.length?<p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">Your assigned permissions do not include any of these queues.</p>
   :<ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
    {state.queues.map(queue=>{
     const meta=attentionQueues[queue.queue],Icon=meta.icon;
     return <li key={queue.queue} className="min-w-0">
      <button type="button" onClick={()=>onNavigate(meta.view)} className="admin-attention-card group flex h-full min-h-32 w-full flex-col rounded-xl border bg-card p-4 text-left hover:border-ring/55 hover:bg-muted/30">
       <span className="flex w-full items-center gap-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-primary"><Icon className="size-4"/></span>
        <span className="min-w-0 flex-1 text-sm font-semibold">{meta.label}</span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground group-hover:text-primary"/>
       </span>
       <span className="my-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-2xl font-semibold tabular-nums tracking-tight">{numberFormat.format(queue.count)}</span>
        {queue.urgentCount>0&&<Badge variant="destructive">{numberFormat.format(queue.urgentCount)} high priority</Badge>}
       </span>
       <span className="mt-auto text-xs leading-5 text-muted-foreground">
        {queue.oldestAt?<>{queue.queue==='incidents'?'Oldest unresolved':'Oldest waiting'} <time dateTime={queue.oldestAt}>{dateFormat.format(new Date(queue.oldestAt))}</time></>:queue.count?'Oldest date unavailable':'Nothing waiting'}
       </span>
      </button>
     </li>;
    })}
   </ul>}
 </section>;
}
