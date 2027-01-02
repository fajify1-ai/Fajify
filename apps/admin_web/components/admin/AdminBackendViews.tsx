'use client';

import {useEffect,useRef,useState,type FormEvent} from 'react';
import {authPost} from '@faji/web-auth/client';
import {Activity,AlertTriangle,Check,ChevronLeft,ChevronRight,RefreshCw,Search,ShieldAlert} from 'lucide-react';
import {toast} from 'sonner';
import {Badge} from '../ui/badge';
import {Button} from '../ui/button';
import {Card,CardContent,CardDescription,CardHeader,CardTitle} from '../ui/card';
import {Input} from '../ui/input';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '../ui/dialog';
import type {components} from '@faji/web-ui/contracts';
import {Skeleton} from '../ui/skeleton';
import {adminRequest,type AdminPage,useAdminCommand} from '../../lib/admin-api';
import type {AdminView} from './types';
import {DocumentRow} from './BusinessReviewDetails';

type Row=Record<string,unknown>;
type SupportMessage={id:string;body:string;authorKind:string;createdAt:string};
type SupportDetail=Row&{messages:AdminPage<SupportMessage>};
type WaitlistSignup=Row&{id:string;email:string;whatsapp:string;consentVersion:string;consentedAt:string;createdAt:string;businessName?:never;category?:never};
type BusinessWaitlistSignup=Row&{id:string;email:string;whatsapp:string;consentVersion:string;consentedAt:string;createdAt:string;businessName:string;category:string};
type WaitlistRecord=WaitlistSignup|BusinessWaitlistSignup;
type AdminViewWithApi=Exclude<AdminView,'overview'|'applications'|'locations'|'payments'|'settings'>;
type RequestState<T>={data:T|null;loading:boolean;error:string|null};
const nextIncidentStates:Record<string,string[]>={open:['investigating','resolved'],investigating:['mitigated','resolved'],mitigated:['investigating','resolved'],resolved:['investigating']};
const businessWaitlistCategoryLabels:Record<string,string>={
 party_event_organizer:'Party & event organizers',
 restaurant_lounge:'Restaurants & lounges',
 event_venue:'Event venues',
 fun_recreation:'Fun & recreation',
 other:'Others'
};

function useResource<T>(path:string|null){
 const [state,setState]=useState<RequestState<T>&{key:string}>({key:'',data:null,loading:false,error:null});
 const [version,setVersion]=useState(0);
 const key=path?JSON.stringify([path,version]):'';
 useEffect(()=>{
  if(!path){setState({key:'',data:null,loading:false,error:null});return;}
  const controller=new AbortController();
  setState({key,data:null,loading:true,error:null});
  void adminRequest<T>(path,undefined,controller.signal).then(data=>{
   if(!controller.signal.aborted)setState({key,data,loading:false,error:null});
  }).catch(error=>{
   if(!controller.signal.aborted)setState({key,data:null,loading:false,error:error instanceof Error?error.message:'Unable to load administration data.'});
  });
  return ()=>controller.abort();
 },[path,key]);
 // The previous record is never rendered with controls for a new record,
 // filter or refresh revision, even before the effect has run.
 const current=state.key===key?state:{data:null,loading:!!path,error:null};
 return {...current,refresh:()=>setVersion(value=>value+1)};
}

function usePage<T extends Row>(path:string|null){
 const [page,setPage]=useState<AdminPage<T>>({items:[],nextOffset:null});
 const [loading,setLoading]=useState(true);
 const [loadingMore,setLoadingMore]=useState(false);
 const [error,setError]=useState<string|null>(null);
 const [moreError,setMoreError]=useState<string|null>(null);
 const [version,setVersion]=useState(0);
 const key=path?JSON.stringify([path,version]):'';
 const [stateKey,setStateKey]=useState('');
 const latest=useRef(key);
 latest.current=key;
 const moreFlight=useRef<AbortController|null>(null);
 useEffect(()=>{
  if(!path){setStateKey('');setPage({items:[],nextOffset:null});setLoading(false);setLoadingMore(false);setError(null);setMoreError(null);return;}
  const controller=new AbortController();
  setStateKey(key);
  setPage({items:[],nextOffset:null});
  setLoading(true);
  setLoadingMore(false);
  setError(null);
  setMoreError(null);
  void adminRequest<AdminPage<T>>(path,undefined,controller.signal).then(result=>{
   if(!controller.signal.aborted&&latest.current===key){setPage(result);setLoading(false);}
  }).catch(reason=>{
   if(!controller.signal.aborted&&latest.current===key){setError(reason instanceof Error?reason.message:'Unable to load administration data.');setLoading(false);}
  });
  return ()=>{controller.abort();moreFlight.current?.abort();moreFlight.current=null;};
 },[path,key]);
 async function loadMore(){
  if(!path||stateKey!==key||loading||error||page.nextOffset===null||moreFlight.current)return;
  const requestKey=key;
  const [route,query='']=path.split('?');
  const parameters=new URLSearchParams(query);
  parameters.set('offset',String(page.nextOffset));
  const controller=new AbortController();moreFlight.current=controller;
  setLoadingMore(true);
  setMoreError(null);
  try{
   const next=await adminRequest<AdminPage<T>>(`${route}?${parameters.toString()}`,undefined,controller.signal);
   if(controller.signal.aborted||latest.current!==requestKey)return;
   const keyOf=(item:Row)=>String(item.id??(route==='admin/governance/kyc'?item.subject:undefined)??`${String(item.resourceType??'')}:${String(item.resourceId??'')}`);
   setPage(current=>{const known=new Set(current.items.map(keyOf));return {items:[...current.items,...next.items.filter(item=>!known.has(keyOf(item)))],nextOffset:next.nextOffset}});
  }catch(reason){if(!controller.signal.aborted&&latest.current===requestKey)setMoreError(reason instanceof Error?reason.message:'Unable to load additional records.');}
  finally{if(moreFlight.current===controller){moreFlight.current=null;setLoadingMore(false);}}
 }
 const current=stateKey===key&&!!path;
 const visible=current?page:{items:[],nextOffset:null};
 return {page:visible,hasMore:visible.nextOffset!==null,loading:!!path&&(!current||loading),error:current?error:null,moreError:current?moreError:null,loadingMore:current&&loadingMore,loadMore,refresh:()=>setVersion(value=>value+1)};
}

function PageFrame({title,description,loading,error,onRefresh,children,hasMore,loadingMore,moreError,onLoadMore}:{
 title:string;description:string;loading:boolean;error:string|null;onRefresh:()=>void;children:React.ReactNode;
 hasMore?:boolean;loadingMore?:boolean;moreError?:string|null;onLoadMore?:()=>void;
}){
 return <Card>
  <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
   <div><CardTitle>{title}</CardTitle><CardDescription className="mt-1 max-w-3xl">{description}</CardDescription></div>
   <Button type="button" variant="outline" size="sm" onClick={onRefresh} disabled={loading}><RefreshCw className="size-3.5"/>Refresh</Button>
  </CardHeader>
  <CardContent>
   {loading?<div className="space-y-3">{Array.from({length:3},(_,index)=><Skeleton key={index} className="h-16 w-full"/>)}</div>
   :error?<div className="rounded-lg border border-destructive/30 bg-accent/40 p-4 text-sm text-accent-foreground" role="alert">{error}</div>
   :<>{children}{hasMore&&onLoadMore&&<div className="mt-4 border-t pt-4 text-center">{moreError&&<p role="alert" className="mb-2 text-sm text-destructive">{moreError}</p>}<Button type="button" variant="outline" size="sm" onClick={onLoadMore} disabled={loadingMore}>{loadingMore?'Loading…':'Load more records'}<ChevronRight className="size-3.5"/></Button></div>}</>}
  </CardContent>
 </Card>;
}

function RecordFields({record,fields}:{record:Row;fields:string[]}){
 return <dl className="grid min-w-0 grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2">
  {fields.map(key=>{
   const value=record[key];
   return <div key={key} className="min-w-0">
    <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{key.replace(/[A-Z]/g,letter=>' '+letter).replaceAll('_',' ')}</dt>
    <dd className="mt-1 break-words text-sm">{value===null||value===undefined||value===''?<span className="text-muted-foreground">Not provided</span>:typeof value==='object'?<pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words text-xs">{JSON.stringify(value,null,2)}</pre>:/Minor$/.test(key)&&Number.isFinite(Number(value))?new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN'}).format(Number(value)/100):/(At|Date)$/.test(key)&&typeof value==='string'&&!Number.isNaN(Date.parse(value))?new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value)):String(value)}</dd>
   </div>;
  })}
 </dl>;
}

function Empty({children}:{children:React.ReactNode}){
 return <div className="rounded-lg border border-dashed bg-muted/20 p-8 text-center text-sm text-muted-foreground">{children}</div>;
}

function CommandForm({children,onSubmit,submitLabel='Save changes'}:{children:React.ReactNode;onSubmit:(form:HTMLFormElement)=>Promise<void>;submitLabel?:string}){
 const [busy,setBusy]=useState(false);
 return <form className="space-y-3" onSubmit={async event=>{
  event.preventDefault();
  if(busy)return;
  setBusy(true);
  try{await onSubmit(event.currentTarget);}finally{setBusy(false);}
 }}>
  {children}
  <Button type="submit" size="sm" disabled={busy}>{busy?'Saving…':submitLabel}</Button>
 </form>;
}

function GovernanceWorkspace({view}:{view:'reviews'|'restrictions'}){
 const isReviews=view==='reviews';
 const path=isReviews?'admin/governance/reviews?limit=30&offset=0':'admin/governance/restrictions?limit=30&offset=0';
 const {page,loading,error,refresh,hasMore,loadingMore,moreError,loadMore}=usePage<Row>(path);
 const run=useAdminCommand();
 async function moderate(form:HTMLFormElement,id:string){
  const values=new FormData(form);
  try{
   const result=await run<{changed:boolean;moderationStatus:string}>(`admin/governance/reviews/${id}/moderation`,{
    visibility:String(values.get('visibility')),reason:String(values.get('reason'))
   });
   toast.success(result.changed?'Review moderation saved.':'The review already has that visibility.');
   form.reset();
   refresh();
  }catch(reason){toast.error(reason instanceof Error?reason.message:'Unable to moderate this review.');}
 }
 async function restrict(form:HTMLFormElement){
  const values=new FormData(form),type=String(values.get('resourceType'));
  const id=String(values.get('resourceId')).trim();
  try{
   const result=await run<{changed:boolean;restricted:boolean}>(`admin/governance/${type}/${id}/restriction`,{
    restricted:values.get('restricted')==='true',reason:String(values.get('reason'))
   });
   toast.success(result.changed?'Marketplace restriction updated.':'No restriction change was needed.');
   form.reset();
   refresh();
  }catch(reason){toast.error(reason instanceof Error?reason.message:'Unable to update this restriction.');}
 }
 return <div className="space-y-5">
  {isReviews?<PageFrame title="Customer reviews" description="Moderate customer reviews using the audited governance workflow. Each change requires a reason." loading={loading} error={error} onRefresh={refresh} hasMore={hasMore} loadingMore={loadingMore} moreError={moreError} onLoadMore={()=>void loadMore()}>
   {page.items.length?<div className="space-y-3">{page.items.map(review=><article key={String(review.id)} className="rounded-xl border p-4">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><Badge variant={review.moderationStatus==='hidden'?'warning':'outline'}>{String(review.moderationStatus)}</Badge><span className="font-mono text-[11px] text-muted-foreground">{String(review.id)}</span></div>
    <RecordFields record={review} fields={['businessId','branchId','rating','body','createdAt']}/>
    <div className="mt-4 border-t pt-4">
     <CommandForm onSubmit={form=>moderate(form,String(review.id))} submitLabel="Record moderation">
      <div className="grid gap-3 sm:grid-cols-2">
       <label className="space-y-1 text-xs font-medium">Visibility<select name="visibility" defaultValue={review.moderationStatus==='hidden'?'visible':'hidden'} className="h-10 w-full rounded-md border bg-background px-3 text-sm text-foreground"><option value="hidden">Hide review</option><option value="visible">Show review</option></select></label>
       <label className="space-y-1 text-xs font-medium">Reason<Input name="reason" minLength={8} maxLength={500} required placeholder="Explain the moderation decision"/></label>
      </div>
     </CommandForm>
    </div>
   </article>)}</div>:<Empty>No customer reviews were returned.</Empty>}
  </PageFrame>:<>
   <Card>
    <CardHeader><CardTitle>Restrict a marketplace resource</CardTitle><CardDescription>Restriction and restoration commands are audited. Only branch and catalogue resource IDs are accepted.</CardDescription></CardHeader>
    <CardContent><CommandForm onSubmit={restrict} submitLabel="Apply restriction change">
     <div className="grid gap-3 sm:grid-cols-3">
      <label className="space-y-1 text-xs font-medium">Resource type<select name="resourceType" className="h-10 w-full rounded-md border bg-background px-3 text-sm text-foreground"><option value="branches">Business branch</option><option value="catalogue">Catalogue item</option></select></label>
      <label className="space-y-1 text-xs font-medium">Resource ID<Input name="resourceId" required pattern="[A-Fa-f0-9-]{36}" placeholder="UUID"/></label>
      <label className="space-y-1 text-xs font-medium">Action<select name="restricted" className="h-10 w-full rounded-md border bg-background px-3 text-sm text-foreground"><option value="true">Restrict</option><option value="false">Restore prior state</option></select></label>
     </div>
     <label className="block space-y-1 text-xs font-medium">Reason<Input name="reason" minLength={8} maxLength={500} required placeholder="Explain the governance decision"/></label>
    </CommandForm></CardContent>
   </Card>
   <PageFrame title="Active marketplace restrictions" description="Currently restricted marketplace resources and the recorded reasons." loading={loading} error={error} onRefresh={refresh} hasMore={hasMore} loadingMore={loadingMore} moreError={moreError} onLoadMore={()=>void loadMore()}>
    {page.items.length?<div className="space-y-3">{page.items.map(item=><article key={String(item.resourceId)} className="rounded-xl border p-4"><div className="mb-3 flex flex-wrap items-center gap-2"><Badge variant="warning">{String(item.resourceType)}</Badge><span className="font-mono text-xs">{String(item.resourceId)}</span></div><RecordFields record={item} fields={['reason','changedBy','updatedAt']}/></article>)}</div>:<Empty>There are no active marketplace restrictions.</Empty>}
   </PageFrame>
  </>}
 </div>;
}

function SupportWorkspace(){
 const [state,setState]=useState<'open'|'closed'>('open');
 const {page,loading,error,refresh,hasMore,loadingMore,moreError,loadMore}=usePage<Row>(`admin/support/cases?state=${state}&limit=30&offset=0`);
 const [selected,setSelected]=useState<string|null>(null);
 const detail=useResource<SupportDetail>(selected?`admin/support/cases/${selected}?limit=30&offset=0`:null);
 const run=useAdminCommand();
 async function command(form:HTMLFormElement,path:string,payload:Record<string,unknown>,success:string){
  try{await run(path,payload);toast.success(success);form.reset();refresh();if(selected)detail.refresh();}
  catch(error){toast.error(error instanceof Error?error.message:'Unable to update the support case.');}
 }
 return <div className="space-y-5">
  <Card>
   <CardHeader className="flex-row items-center justify-between gap-4"><div><CardTitle>Support cases</CardTitle><CardDescription className="mt-1">Review cases, inspect their message history, and use audited replies and status changes.</CardDescription></div><select aria-label="Case status" value={state} onChange={event=>{setState(event.target.value as 'open'|'closed');setSelected(null);}} className="h-9 rounded-md border bg-background px-2 text-sm"><option value="open">Open</option><option value="closed">Closed</option></select></CardHeader>
   <CardContent>{loading?<Skeleton className="h-24 w-full"/>:error?<p role="alert" className="text-sm text-destructive">{error}</p>:page.items.length?<><div className="grid gap-3 lg:grid-cols-2">{page.items.map(item=><button type="button" key={String(item.id)} onClick={()=>setSelected(String(item.id))} className="rounded-xl border p-4 text-left transition-colors hover:bg-muted/40">
    <div className="mb-2 flex items-center justify-between gap-2"><span className="truncate font-medium">{String(item.subject)}</span><Badge variant={item.status==='open'?'success':'outline'}>{String(item.status)}</Badge></div><RecordFields record={item} fields={['id','customerSubject','category','priority','assignedTo','updatedAt']}/>
   </button>)}</div>{hasMore&&<div className="mt-4 border-t pt-4 text-center">{moreError&&<p role="alert" className="mb-2 text-sm text-destructive">{moreError}</p>}<Button type="button" variant="outline" size="sm" onClick={()=>void loadMore()} disabled={loadingMore}>{loadingMore?'Loading…':'Load more cases'}<ChevronRight className="size-3.5"/></Button></div>}</>:<Empty>No {state} support cases were returned.</Empty>}</CardContent>
  </Card>
  {selected&&<Card>
   <CardHeader><CardTitle>Case details</CardTitle><CardDescription className="font-mono">{selected}</CardDescription></CardHeader>
   <CardContent className="space-y-5">
    {detail.loading?<Skeleton className="h-28 w-full"/>:detail.error?<p role="alert" className="text-sm text-destructive">{detail.error}</p>:detail.data&&<>
     <RecordFields record={detail.data} fields={['customerSubject','category','resourceId','subject','status','assignedTo','priority','createdAt','updatedAt']}/>
     <div className="space-y-2 border-t pt-4"><h3 className="text-sm font-semibold">Messages</h3>{detail.data.messages.items.length?detail.data.messages.items.map(message=><div key={message.id} className="rounded-lg bg-muted/40 p-3"><p className="whitespace-pre-wrap text-sm">{message.body}</p><p className="mt-2 text-[11px] text-muted-foreground">{message.authorKind} · {message.createdAt}</p></div>):<Empty>No case messages were returned.</Empty>}</div>
     {detail.data.status==='open'&&<div className="grid gap-5 border-t pt-4 lg:grid-cols-2">
      <CommandForm onSubmit={form=>command(form,`admin/support/cases/${selected}/messages`,{message:String(new FormData(form).get('message'))},'Support reply sent.')} submitLabel="Send reply"><label className="block space-y-1 text-xs font-medium">Reply<Input name="message" minLength={1} maxLength={4000} required placeholder="Write a customer-facing reply"/></label></CommandForm>
      <CommandForm onSubmit={form=>{const values=new FormData(form);return command(form,`admin/support/cases/${selected}/assignment`,{assignee:String(values.get('assignee')).trim()||null,priority:String(values.get('priority')),reason:String(values.get('reason'))},'Support case assignment saved.');}} submitLabel="Save assignment">
       <div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-xs font-medium">Admin assignee subject<Input name="assignee" maxLength={255} placeholder="Optional subject ID"/></label><label className="space-y-1 text-xs font-medium">Priority<select name="priority" defaultValue={String(detail.data.priority)} className="h-10 w-full rounded-md border bg-background px-3 text-sm"><option>low</option><option>normal</option><option>high</option><option>urgent</option></select></label></div>
       <label className="block space-y-1 text-xs font-medium">Reason<Input name="reason" minLength={8} maxLength={500} required placeholder="Reason for assignment or priority"/></label>
      </CommandForm>
      <CommandForm onSubmit={form=>command(form,`admin/support/cases/${selected}/status`,{status:'closed',reason:String(new FormData(form).get('reason'))},'Support case closed.')} submitLabel="Close case"><label className="block space-y-1 text-xs font-medium">Closure reason<Input name="reason" minLength={8} maxLength={500} required placeholder="Explain why the case is being closed"/></label></CommandForm>
     </div>}
     {detail.data.status==='closed'&&<CommandForm onSubmit={form=>command(form,`admin/support/cases/${selected}/status`,{status:'open',reason:String(new FormData(form).get('reason'))},'Support case reopened.')} submitLabel="Reopen case"><label className="block space-y-1 text-xs font-medium">Reopen reason<Input name="reason" minLength={8} maxLength={500} required placeholder="Explain why the case is being reopened"/></label></CommandForm>}
    </>}
   </CardContent>
  </Card>}
 </div>;
}

function IncidentsWorkspace(){
 const {page,loading,error,refresh,hasMore,loadingMore,moreError,loadMore}=usePage<Row>('admin/incidents?limit=30&offset=0');
 const run=useAdminCommand();
 async function create(form:HTMLFormElement){
  const values=new FormData(form),resourceId=String(values.get('resourceId')).trim();
  try{await run('admin/incidents',{incidentType:String(values.get('incidentType')),resourceId:resourceId||undefined,summary:String(values.get('summary')),severity:String(values.get('severity'))});toast.success('Incident created.');form.reset();refresh();}
  catch(error){toast.error(error instanceof Error?error.message:'Unable to create the incident.');}
 }
 async function transition(form:HTMLFormElement,id:string){
  const values=new FormData(form);
  try{await run(`admin/incidents/${id}/status`,{state:String(values.get('state')),reason:String(values.get('reason'))});toast.success('Incident state updated.');form.reset();refresh();}
  catch(error){toast.error(error instanceof Error?error.message:'Unable to update the incident.');}
 }
 return <div className="space-y-5">
  <Card><CardHeader><CardTitle>Record an incident</CardTitle><CardDescription>Incident commands are audited; external-resource linkage is limited by the API to verified order, booking, and ride records.</CardDescription></CardHeader>
   <CardContent><CommandForm onSubmit={create} submitLabel="Create incident">
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
     <label className="space-y-1 text-xs font-medium">Incident type<select name="incidentType" className="h-10 w-full rounded-md border bg-background px-3 text-sm"><option>platform</option><option>security</option><option>provider</option><option>booking</option><option>order</option><option>ride</option></select></label>
     <label className="space-y-1 text-xs font-medium">Severity<select name="severity" className="h-10 w-full rounded-md border bg-background px-3 text-sm"><option>low</option><option>medium</option><option>high</option><option>critical</option></select></label>
     <label className="space-y-1 text-xs font-medium">Resource ID (optional)<Input name="resourceId" pattern="[A-Fa-f0-9-]{36}" placeholder="Verified resource UUID"/></label>
     <label className="space-y-1 text-xs font-medium">Summary<Input name="summary" minLength={8} maxLength={200} required placeholder="Concise incident summary"/></label>
    </div>
   </CommandForm></CardContent>
  </Card>
  <PageFrame title="Incident register" description="Track platform incidents and move them through API-enforced state transitions." loading={loading} error={error} onRefresh={refresh} hasMore={hasMore} loadingMore={loadingMore} moreError={moreError} onLoadMore={()=>void loadMore()}>
   {page.items.length?<div className="space-y-3">{page.items.map(item=>{const choices=nextIncidentStates[String(item.state)]??[];return <article key={String(item.id)} className="rounded-xl border p-4"><div className="mb-3 flex flex-wrap items-center gap-2"><Badge variant={item.severity==='critical'||item.severity==='high'?'warning':'outline'}>{String(item.severity)}</Badge><Badge variant="outline">{String(item.state)}</Badge><span className="font-mono text-[11px] text-muted-foreground">{String(item.id)}</span></div><RecordFields record={item} fields={['incidentType','resourceId','summary','assignedTo','createdAt','updatedAt']}/>{choices.length>0&&<CommandForm onSubmit={form=>transition(form,String(item.id))} submitLabel="Update incident state"><div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-xs font-medium">Next state<select name="state" defaultValue={choices[0]} className="h-10 w-full rounded-md border bg-background px-3 text-sm">{choices.map(next=><option key={next}>{next}</option>)}</select></label><label className="space-y-1 text-xs font-medium">Reason<Input name="reason" minLength={8} maxLength={500} required placeholder="Reason for the state change"/></label></div></CommandForm>}</article>;})}</div>:<Empty>No incidents were returned.</Empty>}
  </PageFrame>
 </div>;
}

function MonitoringWorkspace(){
 const status=useResource<Row>('admin/monitoring/status');
 const {page,loading,error,refresh,hasMore,loadingMore,moreError,loadMore}=usePage<Row>('admin/monitoring/alerts?limit=30&offset=0');
 const [checking,setChecking]=useState(false);
 const run=useAdminCommand();
 async function check(){
  if(checking)return;
  setChecking(true);
  try{const result=await adminRequest<{opened:string[];cleared:string[]}>('admin/monitoring/check',{});toast.success(`Monitoring check completed. ${result.opened.length} opened, ${result.cleared.length} cleared.`);status.refresh();refresh();}
  catch(error){toast.error(error instanceof Error?error.message:'Monitoring check failed.');}
  finally{setChecking(false);}
 }
 async function acknowledge(id:string){
  try{await run(`admin/monitoring/alerts/${id}/acknowledgement`,{});toast.success('Alert acknowledged.');refresh();}
  catch(error){toast.error(error instanceof Error?error.message:'Unable to acknowledge the alert.');}
 }
 return <div className="space-y-5">
  <Card><CardHeader className="flex-row items-start justify-between"><div><CardTitle>Platform health signals</CardTitle><CardDescription className="mt-1">Database-derived operational signals only; provider health remains explicitly unverified.</CardDescription></div><Button type="button" variant="outline" size="sm" onClick={check} disabled={checking}><Activity className="size-3.5"/>{checking?'Checking…':'Run check'}</Button></CardHeader>
   <CardContent>{status.loading?<Skeleton className="h-24 w-full"/>:status.error?<p role="alert" className="text-sm text-destructive">{status.error}</p>:status.data?<><RecordFields record={status.data} fields={['deadFinanceJobs','expiredFinanceLeases','overdueFinanceJobs','openFinanceExceptions','staleOutboxEvents','openUrgentRideIncidents','providerHealth','checkedAt']}/></>:<Empty>No monitoring status was returned.</Empty>}</CardContent>
  </Card>
  <PageFrame title="Monitoring alerts" description="Acknowledge alerts after reviewing them. Acknowledgement is an audited command and does not resolve an incident." loading={loading} error={error} onRefresh={refresh} hasMore={hasMore} loadingMore={loadingMore} moreError={moreError} onLoadMore={()=>void loadMore()}>
   {page.items.length?<div className="space-y-3">{page.items.map(item=><article key={String(item.id)} className="flex flex-col gap-4 rounded-xl border p-4 sm:flex-row sm:items-center"><div className="grid size-10 shrink-0 place-items-center rounded-lg bg-warning text-warning-foreground"><ShieldAlert className="size-5"/></div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><Badge variant="warning">{String(item.severity)}</Badge><Badge variant="outline">{String(item.state)}</Badge><span className="font-mono text-[10px] text-muted-foreground">{String(item.id)}</span></div><p className="mt-2 text-sm font-medium">{String(item.summary)}</p><p className="mt-1 text-xs text-muted-foreground">{String(item.createdAt)} · {item.acknowledgedAt?`Acknowledged ${String(item.acknowledgedAt)}`:'Not acknowledged'}</p></div>{!item.acknowledgedAt&&<Button type="button" size="sm" variant="outline" onClick={()=>void acknowledge(String(item.id))}><Check className="size-3.5"/>Acknowledge</Button>}</article>)}</div>:<Empty>No monitoring alerts were returned.</Empty>}
  </PageFrame>
 </div>;
}

function csvCell(value:string){
 const safe=/^[=+\-@]/.test(value)?`'${value}`:value;
 return `"${safe.replaceAll('"','""')}"`;
}

function isBusinessWaitlistSignup(item:WaitlistRecord):item is BusinessWaitlistSignup{
 return typeof item.businessName==='string'&&typeof item.category==='string';
}

function WaitlistWorkspace({business=false}:{business?:boolean}){
 const [search,setSearch]=useState('');
 const [submitted,setSubmitted]=useState('');
 const query=new URLSearchParams({limit:'50',offset:'0'});
 if(submitted)query.set('search',submitted);
 const path=`admin/waitlist${business?'/business':''}?${query.toString()}`;
 const {page,loading,error,refresh,hasMore,loadingMore,moreError,loadMore}=usePage<WaitlistRecord>(path);
 function submit(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();
  const value=search.trim();
  if(value===submitted)refresh();
  else setSubmitted(value);
 }
 function exportCsv(){
  const headings=business?['Business name','Category','Email','WhatsApp','Consent version','Consented at','Joined at']:['Email','WhatsApp','Consent version','Consented at','Joined at'];
  const lines=[headings,...page.items.map(item=>business&&isBusinessWaitlistSignup(item)
   ?[item.businessName,businessWaitlistCategoryLabels[item.category]??item.category,item.email,item.whatsapp,item.consentVersion,item.consentedAt,item.createdAt]
   :[item.email,item.whatsapp,item.consentVersion,item.consentedAt,item.createdAt])]
   .map(row=>row.map(csvCell).join(','));
  const file=new Blob([`\uFEFF${lines.join('\r\n')}`],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(file),link=document.createElement('a');
  link.href=url;
  link.download=business?'fajify-business-waitlist-signups.csv':'fajify-customer-waitlist-signups.csv';
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
 }
 const heading=business?'Business waitlist signups':'Customer waitlist signups';
 return <div className="space-y-5">
  <Card><CardHeader><CardTitle>{heading}</CardTitle><CardDescription>{business?'Business interest is stored separately from account registration and formal business applications.':'Only visitors who consented to early-access contact are stored.'} Email and WhatsApp numbers are personal data; handle exports securely.</CardDescription></CardHeader>
   <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-end">
    <form className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row" onSubmit={submit}>
     <label className="min-w-0 flex-1 space-y-1 text-xs font-medium">Search {business?'business, category, email or WhatsApp':'email or WhatsApp'}<Input value={search} onChange={event=>setSearch(event.target.value)} maxLength={120} placeholder="Search signups" aria-label={`Search ${business?'business':'customer'} waitlist signups`}/></label>
     <Button type="submit" variant="outline">Search</Button>
     {submitted&&<Button type="button" variant="ghost" onClick={()=>{setSearch('');setSubmitted('');}}>Clear</Button>}
    </form>
    <Button type="button" onClick={exportCsv} disabled={!page.items.length||loading||!!error}>Export loaded rows</Button>
   </CardContent>
  </Card>
  <PageFrame title="Consented contact list" description={`${page.items.length} signup${page.items.length===1?'':'s'} currently loaded${submitted?` for “${submitted}”`:''}. CSV export includes only loaded rows; load further pages to include more.`} loading={loading} error={error} onRefresh={refresh} hasMore={hasMore} loadingMore={loadingMore} moreError={moreError} onLoadMore={()=>void loadMore()}>
   {page.items.length?<div className="space-y-3">{page.items.map(item=><article key={item.id} className={`grid gap-3 rounded-xl border p-4 ${business?'sm:grid-cols-2 xl:grid-cols-6':'sm:grid-cols-2 xl:grid-cols-5'}`}>
    {business&&isBusinessWaitlistSignup(item)&&<><div className="min-w-0"><p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Business</p><p className="mt-1 break-words text-sm font-medium">{item.businessName}</p></div><div><p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Category</p><p className="mt-1 text-sm">{businessWaitlistCategoryLabels[item.category]??item.category}</p></div></>}
    <div className="min-w-0"><p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Email</p><p className="mt-1 break-all text-sm font-medium">{item.email}</p></div>
    <div><p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">WhatsApp</p><p className="mt-1 text-sm font-medium">{item.whatsapp}</p></div>
    <div><p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Consent</p><p className="mt-1 text-sm">{item.consentVersion}</p></div>
    <div><p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Consented</p><p className="mt-1 text-sm">{new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short'}).format(new Date(item.consentedAt))}</p></div>
    <div><p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Joined</p><p className="mt-1 text-sm">{new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short'}).format(new Date(item.createdAt))}</p></div>
   </article>)}</div>:<Empty>{submitted?'No signups match this search.':'No waitlist signups have been recorded yet.'}</Empty>}
  </PageFrame>
 </div>;
}

type DirectoryView='customers'|'businesses';
type DirectoryEntry=components['schemas']['CustomerDirectoryEntry']|components['schemas']['BusinessDirectoryEntry'];
type DirectoryPage=components['schemas']['CustomerDirectoryPage']|components['schemas']['BusinessDirectoryPage'];

const customerDirectoryStatuses={active:'Active',suspended:'Suspended'};
const businessDirectoryStatuses={approved:'Approved',pending:'Pending review',rejected:'Rejected',inactive:'Inactive',deleted:'Deleted',suspended:'Sales paused'};

const directoryNumber=new Intl.NumberFormat('en-NG');
const directoryDate=new Intl.DateTimeFormat('en-NG',{dateStyle:'medium',timeZone:'Africa/Lagos'});

function DirectoryWorkspace({view,canReadReports,canSuspendBusiness}:{view:DirectoryView;canReadReports:boolean;canSuspendBusiness:boolean}){
 const isCustomer=view==='customers';
 const statuses=isCustomer?customerDirectoryStatuses:businessDirectoryStatuses;
 const [mode,setMode]=useState<'directory'|'report'>('directory');
 const [search,setSearch]=useState('');
 const [submitted,setSubmitted]=useState('');
 const [status,setStatus]=useState('');
 const [cursors,setCursors]=useState<string[]>([]);
 const [selected,setSelected]=useState<DirectoryEntry|null>(null);
 const [revision,setRevision]=useState(0);
 const parameters=new URLSearchParams();
 if(submitted)parameters.set('q',submitted);
 if(status)parameters.set('status',status);
 const cursor=cursors.at(-1);
 if(cursor)parameters.set('cursor',cursor);
 const path='admin/directory/'+view+'?'+parameters.toString();
 const resetSearch=()=>{setSearch('');setSubmitted('');setStatus('');setCursors([]);};

 return <div className="space-y-5">
  {!isCustomer&&canReadReports&&<div className="flex flex-wrap gap-2" role="group" aria-label="Business views">
   <Button type="button" aria-pressed={mode==='directory'} variant={mode==='directory'?'default':'outline'} onClick={()=>setMode('directory')}>Directory</Button>
   <Button type="button" aria-pressed={mode==='report'} variant={mode==='report'?'default':'outline'} onClick={()=>setMode('report')}>Performance reports</Button>
  </div>}
  {canReadReports&&mode==='report'?<BusinessReportLookup/>:<>
   <Card>
    <CardContent className="pt-5">
     <form className="flex flex-wrap items-end gap-3" onSubmit={event=>{
      event.preventDefault();setSubmitted(search.trim());setCursors([]);
     }}>
      <label className="min-w-0 flex-1 basis-56 space-y-1 text-sm font-medium">
       {isCustomer?'Search customers':'Search businesses'}
       <Input value={search} onChange={event=>setSearch(event.target.value)} maxLength={120}
        placeholder={isCustomer?'Name, email, or customer ID':'Business name or ID'}/>
      </label>
      <div className="min-w-32 space-y-1">
       <label htmlFor="directory-status" className="block text-sm font-medium">Status</label>
       <select id="directory-status" value={status} onChange={event=>{setStatus(event.target.value);setCursors([]);}}
        className="block h-10 w-full rounded-md border bg-background px-3 text-sm text-foreground">
        <option value="">All statuses</option>
        {Object.entries(statuses).map(([value,label])=><option key={value} value={value}>{label}</option>)}
       </select>
      </div>
      <Button type="submit"><Search className="size-4"/>Search</Button>
      {(search||status||submitted)&&<Button type="button" variant="ghost" onClick={resetSearch}>Clear</Button>}
     </form>
    </CardContent>
   </Card>
   <DirectoryResults key={path+':'+revision} path={path} view={view} statuses={statuses} pageNumber={cursors.length+1}
    select={setSelected} previous={()=>setCursors(current=>current.slice(0,-1))}
    next={value=>setCursors(current=>[...current,value])}/>
  </>}
  <Dialog open={selected!==null} onOpenChange={open=>{if(!open)setSelected(null);}}>
   {selected&&<DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
    <DialogHeader>
     <DialogTitle>{selected.name}</DialogTitle>
     <DialogDescription>{'email'in selected?selected.email:selected.id}</DialogDescription>
    </DialogHeader>
    {!isCustomer&&canSuspendBusiness&&['approved','suspended'].includes(selected.status)&&
     <BusinessSuspension key={selected.id} id={selected.id} onChanged={()=>{setSelected(null);setCursors([]);setRevision(value=>value+1);}}/>}
    {!isCustomer&&selected.status==='suspended'&&<p className="text-sm text-muted-foreground">New sales are paused; existing paid and confirmed commitments remain available at eligible branches.</p>}
    <DirectoryActivity key={selected.id} entry={selected} view={view}/>
   </DialogContent>}
  </Dialog>
 </div>;
}

function BusinessSuspension({id,onChanged}:{id:string;onChanged:()=>void}){
 const path='admin/directory/businesses/'+encodeURIComponent(id)+'/suspension';
 const state=useResource<components['schemas']['BusinessSuspensionPreview']>(path);
 const command=useAdminCommand();
 const [reason,setReason]=useState('');
 const [ack,setAck]=useState(false);
 const [busy,setBusy]=useState(false);
 const [useRecovery,setUseRecovery]=useState(false);
 const [error,setError]=useState('');
 const preview=state.data;
 async function decide(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  const form=event.currentTarget,values=new FormData(form);
  if(!preview||state.loading||state.error||busy||!ack||reason.trim().length<8)return;
  setBusy(true);setError('');
  try{
   const password=String(values.get('password')??''),code=String(values.get('code')??'').trim();
   await authPost('faji/step-up',{password,...(useRecovery?{backupCode:code}:{code})});
   await command<components['schemas']['BusinessSuspensionResult']>(path,{suspended:!preview.suspended,preview:preview.preview,reason:reason.trim()});
   toast.success(preview.suspended?'Business sales restored':'Business sales paused');
   onChanged();
  }catch(e){
   setError(e instanceof Error?e.message:'Could not update business sales.');
   setAck(false);state.refresh();
  }finally{for(const input of form.querySelectorAll<HTMLInputElement>('input[name=password],input[name=code]'))input.value='';setBusy(false);}
 }
 return <section className="grid gap-3 rounded-xl border bg-card p-4">
  <h3 className="font-semibold">Business-wide sales pause</h3>
  <p className="text-sm text-muted-foreground">Pause new orders, bookings and unpaid checkout without disabling branches, changing approval, or blocking existing eligible tickets and reservations. Restoration preserves individual branch restrictions.</p>
  {state.error?<p role="alert" className="text-sm text-destructive">{state.error}</p>:state.loading?<p className="text-sm">Reviewing current impact…</p>:null}
  {preview&&<form className="grid gap-3" onSubmit={decide}><p className="text-sm font-medium">{preview.suspended?'Sales are paused':'Sales are not paused'}</p>
   <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
    {([['Branches',preview.branches],['Active branches',preview.activeBranches],['Open orders',preview.openOrders],['Open reservations',preview.openReservations],['Unpaid holds',preview.unpaidHolds],['Issued unused tickets',preview.issuedTickets]] as const).map(([label,count])=><div key={label} className="rounded border p-2"><dt className="text-muted-foreground">{label}</dt><dd className="font-semibold">{directoryNumber.format(count)}</dd></div>)}
   </dl>
   <label className="grid gap-1 text-sm font-medium">Audit reason
    <textarea value={reason} onChange={event=>{setReason(event.target.value);setAck(false);}} maxLength={500} className="min-h-20 rounded border bg-background p-2" placeholder="Explain the decision (at least eight characters)" disabled={busy}/>
   </label>
   <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={ack} onChange={event=>setAck(event.target.checked)} disabled={busy||state.loading||!!state.error}/>I reviewed the impact and understand {preview.suspended?'only otherwise eligible offerings can accept new sales':'existing eligible commitments remain accessible and unpaid checkout is blocked'}.</label>
   <label className="grid gap-1 text-sm font-medium">Confirm your password<Input name="password" required type="password" autoComplete="current-password" disabled={busy}/></label>
   <label className="grid gap-1 text-sm font-medium">{useRecovery?'Recovery code':'Authenticator code'}<Input name="code" required type="password" autoComplete="one-time-code" maxLength={useRecovery?128:6} minLength={6} disabled={busy}/></label>
   <label className="flex gap-2 text-sm"><input type="checkbox" checked={useRecovery} onChange={event=>setUseRecovery(event.target.checked)} disabled={busy}/>Use recovery code instead</label>
   <Button type="submit" variant={preview.suspended?'default':'destructive'} disabled={busy||state.loading||!!state.error||!ack||reason.trim().length<8}>{busy?'Saving…':preview.suspended?'Restore business sales':'Pause business sales'}</Button>
  </form>}
  {error&&<p role="alert" className="text-sm text-destructive">{error} Review the refreshed impact before retrying.</p>}
  <Button type="button" variant="outline" size="sm" disabled={busy||state.loading} onClick={()=>{setAck(false);state.refresh();}}>Refresh impact</Button>
 </section>;
}

function DirectoryResults({path,view,statuses,pageNumber,select,previous,next}:{
 path:string;view:DirectoryView;statuses:Record<string,string>;pageNumber:number;select:(entry:DirectoryEntry)=>void;
 previous:()=>void;next:(cursor:string)=>void;
}){
 const state=useResource<DirectoryPage>(path);
 const data=state.data;
 const title=view==='customers'?'Customer accounts':'Registered businesses';
 const nextCursor=data?.nextCursor;
 const noun=view==='customers'?'customer':'business';
 return <PageFrame title={title} description={`Platform totals and matching ${view}.`}
  loading={state.loading||(!data&&!state.error)} error={state.error} onRefresh={state.refresh}>
  {data&&<>
   <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
    {[['total','Total'],...Object.entries(statuses)].map(([key,label])=><div key={key} className="rounded-lg border bg-muted/20 px-3 py-2">
     <dt className="text-xs text-muted-foreground">{label}</dt>
     <dd className="mt-1 text-xl font-semibold tabular-nums">{directoryNumber.format((data.totals as Record<string,number>)[key])}</dd>
    </div>)}
   </dl>
   <p className="mb-2 mt-5 text-sm text-muted-foreground" role="status">{directoryNumber.format(data.matchingTotal)} matching {data.matchingTotal===1?noun:view}</p>
   {data.items.length?<div className="divide-y rounded-lg border">
    {data.items.map(entry=><article key={entry.id} className="flex flex-wrap items-center justify-between gap-3 p-3 sm:p-4">
     <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
       <h3 className="break-words text-sm font-semibold">{entry.name}</h3>
       <Badge variant={entry.status==='active'||entry.status==='approved'?'success':entry.status==='pending'||entry.status==='suspended'?'warning':'outline'}>
        {statuses[entry.status]}
       </Badge>
       {'emailVerified'in entry&&!entry.emailVerified&&<Badge variant="outline">Email unverified</Badge>}
      </div>
      {'email'in entry&&<p className="mt-1 break-all text-sm text-muted-foreground">{entry.email}</p>}
      <p className="mt-1 text-xs text-muted-foreground">Registered {directoryDate.format(new Date(entry.createdAt))}</p>
     </div>
     <Button type="button" variant="outline" size="sm" aria-label={`View activity for ${entry.name}`} onClick={()=>select(entry)}>
      View activity<ChevronRight className="size-3.5"/>
     </Button>
    </article>)}
   </div>:<Empty>No {view} match your filters.</Empty>}
   {(pageNumber>1||nextCursor)&&<div className="mt-4 flex flex-wrap items-center justify-between gap-2">
    <Button type="button" size="sm" variant="outline" onClick={previous} disabled={pageNumber===1}><ChevronLeft className="size-4"/>Previous</Button>
    <span className="text-sm text-muted-foreground">Page {pageNumber}</span>
    <Button type="button" size="sm" variant="outline" onClick={()=>{if(nextCursor)next(nextCursor);}} disabled={!nextCursor}>Next<ChevronRight className="size-4"/></Button>
   </div>}
  </>}
 </PageFrame>;
}

function DirectoryActivity({entry,view}:{entry:DirectoryEntry;view:DirectoryView}){
 const customer=view==='customers',id=encodeURIComponent(entry.id);
 const activity=usePage<Row>((customer?`admin/integrations/customers/${id}/activity`:`admin/directory/businesses/${id}/activity`)+'?limit=25');
 return <PageFrame title="Recent activity" description={customer?'Orders, reservations, and other account events.':'Orders and reservations across this business’s branches.'}
  loading={activity.loading} error={activity.error} onRefresh={activity.refresh} hasMore={activity.hasMore}
  loadingMore={activity.loadingMore} moreError={activity.moreError} onLoadMore={activity.loadMore}>
  {activity.page.items.length?<div className="space-y-2">{activity.page.items.map(item=>
   <article key={String(item.kind)+':'+String(item.id)} className="rounded-lg border p-3">
    <RecordFields record={item} fields={customer?['kind','status','createdAt','id']:['kind','status','branchName','createdAt','id']}/>
   </article>)}</div>:<Empty>No activity recorded for this {customer?'customer':'business'}.</Empty>}
 </PageFrame>;
}

function BusinessReportLookup(){
 const [lookup,setLookup]=useState('');
 const [submitted,setSubmitted]=useState('');
 const business=useResource<Row>(submitted?`admin/reports/businesses/${encodeURIComponent(submitted)}`:null);
 return <div className="space-y-5">
  <Card>
   <CardHeader><CardTitle>Business performance lookup</CardTitle><CardDescription>View financial and operational figures for a business.</CardDescription></CardHeader>
   <CardContent><form className="flex flex-col gap-3 sm:flex-row" onSubmit={event=>{event.preventDefault();setSubmitted(lookup.trim());}}>
    <Input value={lookup} onChange={event=>setLookup(event.target.value)} required pattern="[A-Fa-f0-9-]{36}" placeholder="Business UUID" aria-label="Business UUID"/>
    <Button type="submit">Load report</Button>
   </form></CardContent>
  </Card>
  <InsightCard title="Business report" description={submitted||'Enter a business UUID to retrieve its verified report.'}
   state={business} refresh={business.refresh} fields={['id','displayName','status','activeBranches','deletedBranches','serviceRequests','pausedServices','fulfilledOrders','completedReservations','linkedCustomerRides','verifiedCapturedMinor','processedRefundMinor','settledMinor','currency']}/>
 </div>;
}

function InsightsWorkspace({view}:{view:'rides'|'reports'|'audit'|'integrations'}){
 const [days,setDays]=useState('30');
 const [appliedDays,setAppliedDays]=useState('30');
 const report=useResource<Row>(view==='reports'||view==='rides'?`admin/reports/overview?days=${view==='reports'?appliedDays:30}`:null);
 const finance=useResource<Row>(view==='reports'?'admin/finance/summary':null);
 const consistency=useResource<Row>(view==='integrations'?'admin/integrations/consistency':null);
 const [auditMode,setAuditMode]=useState<'security'|'commands'>('security');
 const audit=usePage<Row>(view==='audit'?`admin/operations/${auditMode==='security'?'audit':'command-audit'}?limit=30&offset=0`:null);
 if(view==='reports'||view==='rides')return <div className="space-y-5">
  {view==='reports'&&<Card><CardHeader><CardTitle>Reporting period</CardTitle><CardDescription>Counts use each source record’s creation or verification time as defined by the reporting API.</CardDescription></CardHeader><CardContent><form className="flex flex-wrap items-end gap-3" onSubmit={event=>{event.preventDefault();setAppliedDays(days);if(days===appliedDays)report.refresh();finance.refresh();}}><label className="space-y-1 text-xs font-medium">Lookback days (1–90)<Input type="number" min={1} max={90} value={days} onChange={event=>setDays(event.target.value)} required/></label><Button type="submit" variant="outline">Refresh range</Button></form></CardContent></Card>}
  <div className="grid gap-5 xl:grid-cols-2">
   <InsightCard title={view==='rides'?'Ride activity (30 days)':'Platform activity'} description="Live, API-calculated reporting data." state={report} refresh={report.refresh} fields={view==='rides'?['requestedRides','completedRides','verifiedRideGrossMinor','currency']:['days','customers','approvedBusinesses','createdOrders','createdReservations','issuedTickets','requestedRides','completedRides','verifiedRideGrossMinor','verifiedCaptureMinor','ledgerPlatformRevenueMinor','currency']}/>
   {view==='reports'&&<InsightCard title="Finance summary" description="Totals include simulated payments and payouts. Simulation moves no real funds." state={finance} refresh={finance.refresh} fields={['capturedMinor','refundedMinor','settledMinor','openReconciliationCases','openDisputes','uncertainRefunds','reconciledRideDriverPayoutMinor']}/>}
  </div>
 </div>;
 if(view==='audit')return <PageFrame title="Administrative audit history" description="Review security events and audited privileged commands. Sensitive payloads are not returned." loading={audit.loading} error={audit.error} onRefresh={audit.refresh} hasMore={audit.page.nextOffset!==null} loadingMore={audit.loadingMore} moreError={audit.moreError} onLoadMore={()=>void audit.loadMore()}>
  <div className="mb-4 flex gap-2"><Button type="button" size="sm" variant={auditMode==='security'?'default':'outline'} onClick={()=>setAuditMode('security')}>Security events</Button><Button type="button" size="sm" variant={auditMode==='commands'?'default':'outline'} onClick={()=>setAuditMode('commands')}>Admin commands</Button></div>
  {audit.page.items.length?<div className="space-y-3">{audit.page.items.map(item=><article key={String(item.id)} className="rounded-lg border p-4"><RecordFields record={item} fields={Object.keys(item)}/></article>)}</div>:<Empty>No audit events were returned.</Empty>}
 </PageFrame>;
 if(view==='integrations')return <InsightCard title="Cross-domain consistency" description="Read-only checks identify inconsistencies; they do not repair financial, reservation, or planning records." state={consistency} refresh={consistency.refresh} fields={['confirmedUnverifiedHolds','unpostedVerifiedCaptures','orphanPlanHolds','packageHoldsMissingComponents','linksWithCancelledRides','linksWithCancelledReservations']}/>;
 return null;
}

function InsightCard({title,description,state,refresh,fields}:{title:string;description:string;state:RequestState<Row>;refresh:()=>void;fields:string[]}){
 return <PageFrame title={title} description={description} loading={state.loading} error={state.error} onRefresh={refresh}>{state.data?<RecordFields record={state.data} fields={fields}/>:<Empty>{description}</Empty>}</PageFrame>;
}

function AccountKycWorkspace(){
 const [history,showHistory]=useState(false);
 return <div className="space-y-4">
  <div className="flex flex-wrap gap-2" role="group" aria-label="Account KYC views">
   <Button type="button" aria-pressed={!history} variant={history?'outline':'default'} onClick={()=>showHistory(false)}>Pending reviews</Button>
   <Button type="button" aria-pressed={history} variant={history?'default':'outline'} onClick={()=>showHistory(true)}>KYC history</Button>
  </div>
  {history?<KycHistory/>:<PendingKyc/>}
 </div>;
}

function KycHistory(){
 const {page,loading,error,refresh,hasMore,loadingMore,moreError,loadMore}=usePage<Row>('admin/governance/kyc/history?limit=30&offset=0');
 return <PageFrame title="KYC history" description="Account verification decisions, most recent first. Times are shown in Lagos time." loading={loading} error={error} onRefresh={refresh} hasMore={hasMore} loadingMore={loadingMore} moreError={moreError} onLoadMore={loadMore}>
  {!page.items.length?<Empty>No identity decisions yet.</Empty>:<div className="space-y-3">{page.items.map(row=>
   <article key={String(row.id)} className="space-y-2 break-words rounded-xl border bg-card p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
     <h3 className="font-semibold">{String(row.account_name??row.subject)}</h3>
     <Badge variant="outline">{row.status==='verified'?'Verified':'Rejected'}</Badge>
    </div>
    <p className="break-all text-sm">{String(row.email??row.subject)}</p>
    <p className="text-sm text-muted-foreground">{row.reviewed_at?new Date(String(row.reviewed_at)).toLocaleString('en-NG',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Lagos'}):'Date unavailable'} · Reviewed by {String(row.reviewer_name??row.reviewer??'Unknown')}</p>
    {row.status==='rejected'&&<p className="rounded-lg bg-muted p-3 text-sm">{String(row.rejection_reason??'No reason recorded')}</p>}
   </article>)}</div>}
 </PageFrame>;
}

function PendingKyc(){
 const {page,loading,error,refresh,hasMore,loadingMore,moreError,loadMore}=usePage<Row>('admin/governance/kyc?limit=30&offset=0');
 const run=useAdminCommand(),[selected,setSelected]=useState<Row|null>(null),[docs,setDocs]=useState<{status:string;rejectionReason:string|null;documents:{id:string;name:string;mime:string}[]}|null>(null),[reason,setReason]=useState('');
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const inspection=useRef(0);
 async function inspect(row:Row){const revision=++inspection.current;setSelected(row);setDocs(null);setReason('');setMessage('');try{const result=await adminRequest<{status:string;rejectionReason:string|null;documents:{id:string;name:string;mime:string}[]}>(`admin/governance/kyc/${encodeURIComponent(String(row.subject))}/documents`);if(revision===inspection.current)setDocs(result);}catch(error){if(revision===inspection.current)setMessage(error instanceof Error?error.message:'Unable to load identity documents.');}}
 async function decide(decision:'verified'|'rejected'){if(!selected)return;if(decision==='rejected'&&reason.trim().length<8){setMessage('Enter a rejection reason of at least 8 characters.');return;}setBusy(true);setMessage('');try{await run(`admin/governance/kyc/${encodeURIComponent(String(selected.subject))}/review`,{decision,...(decision==='rejected'?{reason:reason.trim()}: {})});setMessage(`Account KYC ${decision}.`);setSelected(null);setDocs(null);setReason('');refresh();}catch(error){setMessage(error instanceof Error?error.message:'Unable to record the KYC decision.');}finally{setBusy(false);}}
 return <PageFrame title="Account KYC" description="Account-wide government-ID verification. A KYC decision does not approve any business for listing or transactions." loading={loading} error={error} onRefresh={refresh} hasMore={hasMore} loadingMore={loadingMore} moreError={moreError} onLoadMore={loadMore}>
  {message&&<p role="status" className="mb-3 text-sm">{message}</p>}
  {page.items.length===0?<Empty>No account identity reviews are waiting.</Empty>:<div className="space-y-3">{page.items.map(row=><article key={String(row.subject)} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-4 shadow-sm"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{String(row.account_name??'Account')}</h3><Badge variant={row.status==='verified'?'success':row.status==='rejected'?'warning':'outline'}>{String(row.status)}</Badge></div><p className="mt-1 break-all text-sm text-muted-foreground">{String(row.email)}</p><p className="mt-2 text-xs text-muted-foreground">Account-wide government ID · business approval is reviewed separately</p></div><Button type="button" size="sm" variant="outline" onClick={()=>void inspect(row)}>Review identity<ChevronRight className="size-3.5"/></Button></article>)}</div>}
  {selected&&<section className="mt-5 space-y-4 rounded-xl border bg-muted/20 p-4 sm:p-5"><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">Identity documents · {String(selected.account_name)}</h3><Badge variant="outline">{String(selected.email)}</Badge></div><p className="mt-1 text-sm text-muted-foreground">This decision applies to the account, not to any individual business.</p></div>{message&&<p role="alert" className="text-sm text-destructive">{message}</p>}{docs?.documents.length===0&&<p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">No identity documents were submitted.</p>}{docs?.documents.map(file=><DocumentRow key={`${String(selected.subject)}:${file.id}`} file={{...file,documentType:'account_identity',createdAt:''}} status={docs.status==='verified'?'approved':docs.status} retrieve={id=>adminRequest(`admin/governance/kyc/${encodeURIComponent(String(selected.subject))}/documents/${id}`)}/>)}{docs?.status==='pending'&&<><label className="block text-sm font-medium">Rejection reason <span className="font-normal text-muted-foreground">(required when rejecting)</span><textarea className="mt-2 min-h-24 w-full resize-y rounded-md border bg-background p-3 text-sm" maxLength={500} value={reason} onChange={event=>setReason(event.target.value)} placeholder="Explain what needs to be corrected"/></label><div className="flex flex-wrap gap-2 border-t pt-4"><Button type="button" disabled={busy} onClick={()=>void decide('verified')}><Check className="size-4"/>{busy?'Saving…':'Verify account'}</Button><Button type="button" variant="destructive" disabled={busy} onClick={()=>void decide('rejected')}>Reject KYC</Button><Button type="button" variant="outline" disabled={busy} onClick={()=>{inspection.current++;setSelected(null);setDocs(null);}}>Close</Button></div></>}</section>}
 </PageFrame>;
}

export default function AdminBackendViews({view,canReadReports,canSuspendBusiness}:{view:AdminViewWithApi;canReadReports:boolean;canSuspendBusiness:boolean}){
 if(view==='waitlist')return <WaitlistWorkspace/>;
 if(view==='business-waitlist')return <WaitlistWorkspace business/>;
 if(view==='reviews'||view==='restrictions')return <GovernanceWorkspace view={view}/>;
 if(view==='account-kyc')return <AccountKycWorkspace/>;
 if(view==='support')return <SupportWorkspace/>;
 if(view==='incidents')return <IncidentsWorkspace/>;
 if(view==='monitoring')return <MonitoringWorkspace/>;
 if(view==='customers'||view==='businesses')return <DirectoryWorkspace key={view} view={view} canReadReports={canReadReports} canSuspendBusiness={canSuspendBusiness}/>;
 if(view==='rides'||view==='reports'||view==='audit'||view==='integrations')return <InsightsWorkspace view={view}/>;
 return <Card><CardContent className="p-6"><AlertTriangle className="size-5 text-muted-foreground"/><p className="mt-2 text-sm text-muted-foreground">No admin API is connected to this section yet.</p></CardContent></Card>;
}
