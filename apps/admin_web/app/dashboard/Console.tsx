'use client';
import dynamic from 'next/dynamic';
const BusinessPolicies=dynamic(()=>import('./BusinessPolicies'),{loading:LoadingRows});
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {zodResolver} from '@hookform/resolvers/zod';
import {
 ArrowDownRight,
 ArrowUpRight,
 Building2,
 CheckCircle2,
 ChevronRight,
 Clock3,
 CreditCard,
 RefreshCw,
 TriangleAlert
} from 'lucide-react';
import {useForm,type UseFormRegisterReturn} from 'react-hook-form';
import {toast} from 'sonner';
import {z} from 'zod';
import {AdminShell} from '../../components/admin/AdminShell';
const AdminBackendViews=dynamic(()=>import('../../components/admin/AdminBackendViews'),{loading:LoadingRows});
import {availableAdminViews} from '../../components/admin/view-access';
import {AdminAttention,attentionQueues,useAttentionQueues} from '../../components/admin/AdminAttention';
const AdminAccessWorkspace=dynamic(()=>import('../../components/admin/AdminAccessWorkspace'),{loading:LoadingRows});
import {DataTable,StatusBadge,type TableColumn} from '../../components/admin/DataTable';
import {adminView,type AdminView,type Application,type ApplicationDetails,type Payment} from '../../components/admin/types';
import {Badge} from '../../components/ui/badge';
import {Button} from '../../components/ui/button';
import {Card,CardContent,CardDescription,CardHeader,CardTitle} from '../../components/ui/card';
import {Checkbox} from '../../components/ui/checkbox';
const EmailSettings=dynamic(()=>import('../../components/admin/EmailSettings'),{loading:LoadingRows});
const FirebaseSettings=dynamic(()=>import('../../components/admin/FirebaseSettings'),{loading:LoadingRows});
const MapSettings=dynamic(()=>import('../../components/admin/MapSettings'),{loading:LoadingRows});
const ProviderSettings=dynamic(()=>import('../../components/admin/ProviderSettings'),{loading:LoadingRows});
const DefaultFeeSettings=dynamic(()=>import('../../components/admin/DefaultFeeSettings'),{loading:LoadingRows});
const LocationReviews=dynamic(()=>import('../../components/admin/LocationReviews'),{loading:LoadingRows});
import {BusinessReviewDetails,approvalRequirements} from '../../components/admin/BusinessReviewDetails';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '../../components/ui/dialog';
import {Skeleton} from '../../components/ui/skeleton';
import {DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuLabel,DropdownMenuSeparator,DropdownMenuTrigger} from '../../components/ui/dropdown-menu';
import {cn} from '../../lib/cn';
import {adminRequest} from '../../lib/admin-api';

export type DashboardAccess={canManageAdmins:boolean;managerSubject:string|null;scopes:string[]};
type Page<T>={items:T[];nextOffset:number|null};
type QueueState<T>={items:T[];nextOffset:number|null;loading:boolean;loadingMore:boolean;error:string|null};
type SelectedApplication={row:Application;detail:ApplicationDetails|null;loading:boolean;error:string|null;following:Application[]};
type Decision='approved'|'rejected';
type SimulationOutcome='succeeded'|'failed'|'cancelled';
type Acknowledgement={acknowledged:boolean};

const acknowledgementSchema=z.object({
 acknowledged:z.boolean().refine(value=>value,'Please confirm that you have reviewed the request.')
});

function formatMoney(amountMinor:string,currency:string){
 const amount=Number(amountMinor)/100;
 if(!Number.isFinite(amount))return `${currency} ${amountMinor}`;
 if(!/^[A-Z]{3}$/.test(currency))return `${currency} ${amount.toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
 return new Intl.NumberFormat('en-NG',{style:'currency',currency,maximumFractionDigits:2}).format(amount);
}

const mediumDate=new Intl.DateTimeFormat('en-GB',{dateStyle:'medium'});
const mediumDateTime=new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short'});
function formatDate(value:string|null|undefined,includeTime=false){
 if(!value)return 'Not provided';
 const date=new Date(value);
 return Number.isNaN(date.valueOf())?'Date unavailable':(includeTime?mediumDateTime:mediumDate).format(date);
}

function LoadingRows(){
 return <div aria-label="Loading queue" className="space-y-3">
  {Array.from({length:5},(_,index)=><div key={index} className="flex items-center gap-4 rounded-lg border bg-card p-4">
   <Skeleton className="size-4 rounded"/>
   <Skeleton className="h-4 w-44"/>
   <Skeleton className="ml-auto h-4 w-24"/>
   <Skeleton className="h-8 w-20"/>
  </div>)}
 </div>;
}

function QueueError({message,onRetry}:{message:string;onRetry:()=>void}){
 return <div role="alert" className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-accent/50 p-5 sm:flex-row sm:items-center">
  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground"><TriangleAlert className="size-5"/></span>
  <div className="min-w-0 flex-1"><p className="text-sm font-semibold">This queue could not be loaded</p><p className="mt-1 break-words text-sm text-muted-foreground">{message}</p></div>
  <Button type="button" variant="outline" size="sm" onClick={onRetry}><RefreshCw className="size-3.5"/>Retry</Button>
 </div>;
}

export default function Console({initialView,access}:{initialView:AdminView;access:DashboardAccess|null}){
 const [requestedView,setRequestedView]=useState<AdminView>(initialView);
 const [searchOpen,setSearchOpen]=useState(false);
 const accessError=!access;
 const allowedViews=useMemo(()=>availableAdminViews(access?.scopes??[],access?.canManageAdmins??false),[access]);
 const activeView=allowedViews.has(requestedView)?requestedView:'overview';
 const queueState=useAttentionQueues(activeView==='overview',!!access);
 const attention={...queueState,queues:queueState.queues.filter(queue=>allowedViews.has(attentionQueues[queue.queue].view))};
 const canReadApplications=allowedViews.has('applications');
 const canReadPayments=allowedViews.has('payments');
 const [wideReview,setWideReview]=useState(false);
 useEffect(()=>{
  const media=window.matchMedia('(min-width: 1280px)');
  const update=()=>setWideReview(media.matches);
  update();
  media.addEventListener('change',update);
  return ()=>media.removeEventListener('change',update);
 },[]);
 useEffect(()=>{
  function restoreView(){
   setSelectedApplication(null);
   setRequestedView(adminView(new URLSearchParams(window.location.search).get('view')));
  }
  window.addEventListener('popstate',restoreView);
  return ()=>window.removeEventListener('popstate',restoreView);
 },[]);

 function navigate(view:AdminView){
  if(!allowedViews.has(view))return;
  const url=new URL(window.location.href);
  if(view==='overview')url.searchParams.delete('view');
  else url.searchParams.set('view',view);
  if(url.href!==window.location.href)window.history.pushState(null,'',url);
  if(view==='applications'&&view!==activeView)setApplicationMode('pending');
  if(view!==activeView)setSelectedApplication(null);
  setRequestedView(view);
  if(view!==activeView)window.scrollTo({top:0,behavior:'instant'});
 }

 const [applications,setApplications]=useState<QueueState<Application>>({items:[],nextOffset:null,loading:true,loadingMore:false,error:null});
 const applicationReadVersion=useRef(0);
 const applicationRequested=useRef(0),paymentsRequested=useRef(0);
 const applicationReceived=useRef(0),paymentReceived=useRef(0);
 const paymentReadVersion=useRef(0),historyReadVersion=useRef(0);
 const [applicationMode,setApplicationMode]=useState<'pending'|'history'>('pending');
 const [applicationHistory,setApplicationHistory]=useState<QueueState<Application>>({items:[],nextOffset:null,loading:false,loadingMore:false,error:null});
 const [payments,setPayments]=useState<QueueState<Payment>>({items:[],nextOffset:null,loading:true,loadingMore:false,error:null});
 const [selectedApplication,setSelectedApplication]=useState<SelectedApplication|null>(null);
 const [nextApplications,setNextApplications]=useState<Application[]>([]);
 const selectedCanApprove=!!selectedApplication?.detail&&approvalRequirements(selectedApplication.detail).every(item=>item.met);
 const [reviewAction,setReviewAction]=useState<{application:Application;decision:Decision;reviewRevision:number}|null>(null);
 const [reviewReason,setReviewReason]=useState('');
 const [paymentAction,setPaymentAction]=useState<{payment:Payment;outcome:SimulationOutcome}|null>(null);
 const [busy,setBusy]=useState<string|null>(null);
 const decisionForm=useForm<Acknowledgement>({resolver:zodResolver(acknowledgementSchema),defaultValues:{acknowledged:false}});
 const paymentForm=useForm<Acknowledgement>({resolver:zodResolver(acknowledgementSchema),defaultValues:{acknowledged:false}});

 const refreshApplications=useCallback(async(limit=50)=>{
  applicationRequested.current=limit;
  applicationReceived.current=0;
  const version=++applicationReadVersion.current;
  setApplications(current=>({...current,loading:true,error:null}));
  try{
   const result=await adminRequest<Page<Application>>(`admin/governance/approvals?limit=${limit}&offset=0`);
   if(version!==applicationReadVersion.current)return;
   applicationReceived.current=performance.now();
   if(result.nextOffset===null)applicationRequested.current=50;
   setApplications({items:result.items,nextOffset:result.nextOffset,loading:false,loadingMore:false,error:null});
  }catch(error){
   if(version!==applicationReadVersion.current)return;
   const message=error instanceof Error?error.message:'Unable to load business applications.';
   applicationRequested.current=0;
   setApplications({items:[],nextOffset:null,loading:false,loadingMore:false,error:message});
  }
 },[]);

 const refreshApplicationHistory=useCallback(async()=>{
  const version=++historyReadVersion.current;
  setApplicationHistory(current=>({...current,loading:true,error:null}));
  try{
   const result=await adminRequest<Page<Application>>('admin/governance/approvals/history?limit=50&offset=0');
   if(version!==historyReadVersion.current)return;
   setApplicationHistory({items:result.items,nextOffset:result.nextOffset,loading:false,loadingMore:false,error:null});
  }catch(error){
   if(version!==historyReadVersion.current)return;
   setApplicationHistory(current=>({...current,loading:false,error:error instanceof Error?error.message:'Unable to load application history.'}));
  }
 },[]);

 const refreshPayments=useCallback(async(limit=50)=>{
  paymentsRequested.current=limit;
  paymentReceived.current=0;
  const version=++paymentReadVersion.current;
  setPayments(current=>({...current,loading:true,error:null}));
  try{
   const result=await adminRequest<Page<Payment>>(`admin/finance/simulations?limit=${limit}&offset=0`);
   if(version!==paymentReadVersion.current)return;
   paymentReceived.current=performance.now();
   if(result.nextOffset===null)paymentsRequested.current=50;
   setPayments({items:result.items,nextOffset:result.nextOffset,loading:false,loadingMore:false,error:null});
  }catch(error){
   if(version!==paymentReadVersion.current)return;
   const message=error instanceof Error?error.message:'Unable to load simulated payments.';
   paymentsRequested.current=0;
   setPayments({items:[],nextOffset:null,loading:false,loadingMore:false,error:message});
  }
 },[]);

 // A preview needs five rows. Upgrade to a full page only when opening the
 // queue or search. Reuse complete responses within this permission scope.
 useEffect(()=>{
  const applicationLimit=activeView==='applications'||searchOpen?50:activeView==='overview'?5:0;
  const paymentLimit=activeView==='payments'||searchOpen?50:activeView==='overview'?5:0;
  const expired=(received:number)=>received>0&&performance.now()-received>=30000;
  if(canReadApplications&&applicationLimit&&(applicationRequested.current<applicationLimit||expired(applicationReceived.current)))
   void refreshApplications(applicationLimit);
  if(canReadPayments&&paymentLimit&&(paymentsRequested.current<paymentLimit||expired(paymentReceived.current)))
   void refreshPayments(paymentLimit);
 },[activeView,searchOpen,canReadApplications,canReadPayments,refreshApplications,refreshPayments]);
 useEffect(()=>{
  if(activeView==='applications'&&applicationMode==='history')void refreshApplicationHistory();
 },[activeView,applicationMode,refreshApplicationHistory]);

 async function loadMoreApplicationHistory(){
  const offset=applicationHistory.nextOffset;
  if(offset===null||applicationHistory.loadingMore||applicationHistory.loading)return;
  const version=historyReadVersion.current;
  setApplicationHistory(current=>({...current,loadingMore:true,error:null}));
  try{
   const result=await adminRequest<Page<Application>>(`admin/governance/approvals/history?limit=50&offset=${offset}`);
   if(version!==historyReadVersion.current)return;
   setApplicationHistory(current=>({items:appendUnique(current.items,result.items),nextOffset:result.nextOffset,loading:false,loadingMore:false,error:null}));
  }catch(error){
   if(version!==historyReadVersion.current)return;
   setApplicationHistory(current=>({...current,loadingMore:false,error:error instanceof Error?error.message:'Unable to load more application history.'}));
  }
 }

 async function loadMoreApplications(){
  const offset=applications.nextOffset;
  if(offset===null||applications.loadingMore||applications.loading)return;
  const version=applicationReadVersion.current;
  setApplications(current=>({...current,loadingMore:true,error:null}));
  try{
   const result=await adminRequest<Page<Application>>(`admin/governance/approvals?limit=50&offset=${offset}`);
   if(version!==applicationReadVersion.current)return;
   setApplications(current=>({items:appendUnique(current.items,result.items),nextOffset:result.nextOffset,loading:false,loadingMore:false,error:null}));
  }catch(error){
   if(version!==applicationReadVersion.current)return;
   setApplications(current=>({...current,loadingMore:false,error:error instanceof Error?error.message:'Unable to load more applications.'}));
  }
 }

 async function loadMorePayments(){
  const offset=payments.nextOffset;
  if(offset===null||payments.loadingMore||payments.loading)return;
  const version=paymentReadVersion.current;
  setPayments(current=>({...current,loadingMore:true,error:null}));
  try{
   const result=await adminRequest<Page<Payment>>(`admin/finance/simulations?limit=50&offset=${offset}`);
   if(version!==paymentReadVersion.current)return;
   setPayments(current=>({items:appendUnique(current.items,result.items),nextOffset:result.nextOffset,loading:false,loadingMore:false,error:null}));
  }catch(error){
   if(version!==paymentReadVersion.current)return;
   setPayments(current=>({...current,loadingMore:false,error:error instanceof Error?error.message:'Unable to load more payment simulations.'}));
  }
 }

 async function inspect(application:Application,following:Application[]=[]){
  setNextApplications([]);
  const selection:SelectedApplication={row:application,detail:null,loading:true,error:null,following};
  setSelectedApplication(selection);
  try{
   const detail=await adminRequest<ApplicationDetails>(`admin/governance/approvals/${application.id}`);
   setSelectedApplication(current=>current===selection?{...current,detail,loading:false,error:null}:current);
  }catch(error){
   setSelectedApplication(current=>current===selection?{...current,loading:false,error:error instanceof Error?error.message:'Unable to inspect this application.'}:current);
  }
 }

 function openReview(application:Application,decision:Decision){
  if(!selectedApplication?.detail)return;
  setReviewAction({application,decision,reviewRevision:selectedApplication.detail.reviewRevision});
  setReviewReason('');
  decisionForm.reset({acknowledged:false});
 }

 async function submitReview(values:Acknowledgement){
  if(!reviewAction||!values.acknowledged)return;
  const {application,decision}=reviewAction;
  setBusy(application.id);
  try{
   if(decision==='rejected'&&reviewReason.trim().length<8)throw new Error('Provide a rejection reason of at least 8 characters.');
   await adminRequest(`business/onboarding/${application.id}/review`,{decision,reviewRevision:reviewAction.reviewRevision,...(reviewReason.trim()?{reason:reviewReason.trim()}: {})});
   toast.success(decision==='approved'?'Business application approved.':'Business application rejected.');
   setReviewAction(null);
   const position=applications.items.findIndex(row=>row.id===application.id);
   setNextApplications(position>=0?applications.items.slice(position+1):selectedApplication?.following??[]);
   setSelectedApplication(null);
   applicationReadVersion.current++;
   setApplications(current=>{
    const items=current.items.filter(row=>row.id!==application.id);
    const removed=items.length!==current.items.length;
    return {...current,items,loading:false,loadingMore:false,nextOffset:current.nextOffset!==null&&removed?Math.max(0,current.nextOffset-1):current.nextOffset};
   });
   attention.refresh();
  }catch(error){
   toast.error(error instanceof Error?error.message:'Unable to record the application decision.');
  }finally{
   setBusy(null);
  }
 }

 function openPaymentAction(payment:Payment,outcome:SimulationOutcome){
  setPaymentAction({payment,outcome});
  paymentForm.reset({acknowledged:false});
 }

 async function submitPaymentAction(values:Acknowledgement){
  if(!paymentAction||!values.acknowledged)return;
  const {payment,outcome}=paymentAction;
  setBusy(payment.id);
  try{
   await adminRequest(`admin/finance/payments/${payment.id}/simulation`,{outcome});
   toast.success(`Simulation outcome recorded: ${outcome}. No money moved.`);
   setPaymentAction(null);
   await refreshPayments();
  }catch(error){
   toast.error(error instanceof Error?error.message:'Unable to record the simulated outcome.');
  }finally{
   setBusy(null);
  }
 }

 const applicationColumns=useMemo<TableColumn<Application>[]>(()=>[
  {id:'business',header:'Business',sortValue:row=>row.displayName,exportValue:row=>row.displayName,cell:row=><div className="flex min-w-0 items-center gap-3">
   <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground"><Building2 className="size-4"/></span>
   <span className="min-w-0"><span className="block truncate font-medium">{row.displayName}</span><span className="mt-0.5 block max-w-48 truncate font-mono text-[10px] text-muted-foreground">{row.id}</span></span>
  </div>},
  {id:'created',header:'Created',sortValue:row=>new Date(row.createdAt).getTime(),exportValue:row=>row.createdAt,cell:row=><span className="whitespace-nowrap text-sm text-muted-foreground">{formatDate(row.createdAt,true)}</span>},
  {id:'status',header:'Status',sortValue:row=>row.status,exportValue:row=>row.status,cell:row=><StatusBadge status={row.status}/>}
 ],[]);
 const paymentColumns=useMemo<TableColumn<Payment>[]>(()=>[
  {id:'payment',header:'Payment simulation',sortValue:row=>row.id,exportValue:row=>row.id,cell:row=><div className="flex min-w-0 items-center gap-3">
   <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-foreground"><CreditCard className="size-4"/></span>
   <span className="min-w-0"><span className="block font-medium">{formatMoney(row.amountMinor,row.currency)}</span><span className="mt-0.5 block max-w-48 truncate font-mono text-[10px] text-muted-foreground">{row.id}</span></span>
  </div>},
  {id:'created',header:'Created',sortValue:row=>new Date(row.createdAt).getTime(),exportValue:row=>row.createdAt,cell:row=><span className="whitespace-nowrap text-sm text-muted-foreground">{formatDate(row.createdAt,true)}</span>},
  {id:'status',header:'Status',exportValue:()=>'pending simulation',cell:()=><Badge variant="warning"><Clock3 className="size-3.5"/>Pending simulation</Badge>}
 ],[]);

 const searchApplications=useMemo(()=>applications.items.slice(0,50),[applications.items]);

 const inlineReview=activeView==='applications'&&wideReview;
 const nextApplication=nextApplications[0];
 const detailsTitle=selectedApplication?.detail?.displayName??selectedApplication?.row.displayName??'Application details';
 const reviewContent=selectedApplication?.loading?<div role="status" aria-label="Loading application" className="space-y-3"><Skeleton className="h-5 w-48"/><Skeleton className="h-24 w-full"/><Skeleton className="h-24 w-full"/></div>
  :selectedApplication?.error?<QueueError message={selectedApplication.error} onRetry={()=>void inspect(selectedApplication.row,selectedApplication.following)}/>
  :selectedApplication?.detail&&<>
   <BusinessReviewDetails key={selectedApplication.detail.id} detail={selectedApplication.detail} retrieve={id=>adminRequest(`admin/governance/approvals/${selectedApplication.detail!.id}/documents/${id}`)}/>
   {selectedApplication.detail.status==='pending'&&<div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
    <Button type="button" variant="outline" onClick={()=>openReview(selectedApplication.row,'rejected')}>Request corrections</Button>
    <Button type="button" disabled={!selectedCanApprove} onClick={()=>openReview(selectedApplication.row,'approved')}><CheckCircle2 className="size-4"/>Approve business</Button>
   </div>}
  </>;

 return <AdminShell activeView={activeView} onNavigate={navigate} attention={attention} applications={searchApplications} payments={payments.items} allowedViews={allowedViews} onInspectApplication={inspect} searchOpen={searchOpen} setSearchOpen={setSearchOpen} searchLoading={(canReadApplications&&applications.loading)||(canReadPayments&&payments.loading)} searchError={!!((canReadApplications&&applications.error)||(canReadPayments&&payments.error))}>
  {accessError&&<p role="alert" className="mb-5 rounded-xl border bg-card p-4 text-sm">Dashboard permissions could not be verified. Reload the page to try again.</p>}
  {access&&requestedView!==activeView&&<p role="status" className="mb-5 rounded-xl border bg-card p-4 text-sm">You do not have permission to open this workspace.</p>}
  {activeView==='overview'&&<div className="space-y-6">
   <AdminAttention state={attention} onNavigate={navigate}/>
   <section aria-label="Queue previews" className="grid grid-cols-1 gap-5 xl:grid-cols-2">
    {attention.queues.some(queue=>queue.queue==='business_approvals')&&<QueuePreview title="Business approvals" description="The first five applications awaiting review." icon={Building2} loading={applications.loading} error={applications.error} rows={applications.items.slice(0,5).map(row=>({id:row.id,title:row.displayName,detail:formatDate(row.createdAt),status:row.status}))} emptyTitle="No applications are awaiting review" onViewAll={()=>{setApplicationMode('pending');navigate('applications');}} onOpen={id=>{const position=applications.items.findIndex(item=>item.id===id);if(position>=0){navigate('applications');void inspect(applications.items[position],applications.items.slice(position+1));}}}/>}
    {canReadPayments&&!payments.loading&&!payments.error&&<QueuePreview title="Payment simulations" description="Pending test outcomes." icon={CreditCard} loading={false} error={null} rows={payments.items.slice(0,5).map(row=>({id:row.id,title:formatMoney(row.amountMinor,row.currency),detail:formatDate(row.createdAt),status:'pending'}))} emptyTitle="No payment simulations are pending" onViewAll={()=>navigate('payments')} onOpen={()=>navigate('payments')}/>}
   </section>
  </div>}

  {activeView==='locations'&&<LocationReviews/>}
  {activeView==='applications'&&<>
   <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Business approvals view">
    <Button type="button" size="sm" aria-pressed={applicationMode==='pending'} variant={applicationMode==='pending'?'default':'outline'} onClick={()=>{setApplicationMode('pending');setSelectedApplication(null);}}>Pending queue</Button>
    <Button type="button" size="sm" aria-pressed={applicationMode==='history'} variant={applicationMode==='history'?'default':'outline'} onClick={()=>{setApplicationMode('history');setSelectedApplication(null);}}>Activity history</Button>
   </div>
   {nextApplication&&applicationMode==='pending'&&<div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3">
    <p className="text-sm">Next in your queue <span className="font-semibold">{nextApplication.displayName}</span></p>
    <Button type="button" size="sm" variant="outline" onClick={()=>void inspect(nextApplication,nextApplications.slice(1))}>Open next application<ChevronRight className="size-4"/></Button>
   </div>}
   <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)]">
    <div className="min-w-0">
   {applicationMode==='pending'?<QueueSection title="Business application queue" description="Applications returned by the platform review endpoint. Decisions are recorded individually and require explicit confirmation." loading={applications.loading} error={applications.error} onRetry={()=>void refreshApplications()} onLoadMore={loadMoreApplications} loadingMore={applications.loadingMore} hasMore={applications.nextOffset!==null} loadedCount={applications.items.length}>
    <DataTable rows={applications.items} columns={applicationColumns} rowKey={row=>row.id} searchText={row=>`${row.displayName} ${row.id} ${row.status}`} emptyTitle="No business applications awaiting review" emptyDescription="New submissions will appear here when the governance service returns them." filter={{label:'Filter by status',options:[...new Set(applications.items.map(row=>row.status))].map(status=>({label:capitalize(status),value:status})),getValue:row=>row.status}} actions={(row,following)=><Button type="button" size="sm" variant="outline" aria-label={`Review ${row.displayName}`} onClick={()=>void inspect(row,following())}>Review<ChevronRight className="size-3.5"/></Button>}/>
   </QueueSection>:<QueueSection title="Business application activity history" description="Current application states and stored prior review decisions. Historical approvals are not the current business authorization status." loading={applicationHistory.loading} error={applicationHistory.error} onRetry={()=>void refreshApplicationHistory()} onLoadMore={loadMoreApplicationHistory} loadingMore={applicationHistory.loadingMore} hasMore={applicationHistory.nextOffset!==null} loadedCount={applicationHistory.items.length}>
    <DataTable<Application> rows={applicationHistory.items} columns={[{id:'displayName',header:'Business',cell:(row:Application)=><span className="font-semibold">{row.displayName}</span>},{id:'status',header:'Current status',cell:(row:Application)=><StatusBadge status={row.status}/>},{id:'createdAt',header:'Submitted',cell:(row:Application)=>formatDate(row.createdAt,true)},{id:'id',header:'Reference',cell:(row:Application)=><span className="font-mono text-xs">{row.id}</span>}]} rowKey={row=>row.id} searchText={row=>`${row.displayName} ${row.id} ${row.status}`} emptyTitle="No application history" emptyDescription="Completed and submitted application events will appear here." actions={row=><Button type="button" size="sm" variant="outline" onClick={()=>void inspect(row)}>View<ChevronRight className="size-3.5"/></Button>}/>
   </QueueSection>}
    </div>
    {inlineReview&&<aside aria-label="Application review" className="min-w-0 self-start rounded-xl border bg-card p-4 xl:sticky xl:top-24">
     {selectedApplication?.detail&&<StatusBadge status={selectedApplication.detail.status}/>}
     <div className="mt-2 flex flex-wrap items-start justify-between gap-2">
      <h2 className="break-words text-lg font-semibold">{detailsTitle}</h2>
      {selectedApplication&&<Button type="button" size="sm" variant="ghost" onClick={()=>setSelectedApplication(null)}>Close details</Button>}
     </div>
     {selectedApplication?<div key={selectedApplication.row.id} data-review-body tabIndex={0} aria-label="Application details" role="region"
      className="mt-4 max-h-[calc(100dvh-220px)] space-y-5 overflow-y-auto pr-2">{reviewContent}</div>
      :<p className="mt-2 text-sm text-muted-foreground">Select an application to review its details and documents.</p>}
    </aside>}
   </div>
  </>}

  {activeView==='payments'&&<BusinessPolicies/>}
  {activeView==='payments'&&<QueueSection title="Pending payment simulations" description="Synthetic outcomes are for acceptance and testing only. No provider is contacted and no real money moves." loading={payments.loading} error={payments.error} onRetry={()=>void refreshPayments()} onLoadMore={loadMorePayments} loadingMore={payments.loadingMore} hasMore={payments.nextOffset!==null} loadedCount={payments.items.length}>
   <div className="mb-4 flex gap-3 rounded-xl border border-warning-foreground/15 bg-warning p-4 text-sm text-warning-foreground">
    <TriangleAlert className="mt-0.5 size-4 shrink-0"/>
    <p><strong className="font-semibold">Simulation-only controls.</strong> Recording an outcome changes a test payment record and does not contact a payment provider.</p>
   </div>
   <DataTable rows={payments.items} columns={paymentColumns} rowKey={row=>row.id} searchText={row=>`${row.id} ${row.amountMinor} ${row.currency} ${row.createdAt}`} emptyTitle="No pending payment simulations" emptyDescription="The finance simulation endpoint currently has no pending test outcomes." filter={{label:'Filter by status',options:[{label:'Pending simulation',value:'pending'}],getValue:()=> 'pending'}} actions={payment=><PaymentActions onChoose={outcome=>openPaymentAction(payment,outcome)}/>}/>
  </QueueSection>}

  {isBackendView(activeView)&&<AdminBackendViews view={activeView} canReadReports={allowedViews.has('reports')} canSuspendBusiness={access?.scopes.includes('governance.write')??false}/>}
  {activeView==='access'&&<AdminAccessWorkspace managerSubject={access?.managerSubject??null}/>}
  {activeView==='settings'&&allowedViews.has('settings')&&<div className="grid gap-6"><DefaultFeeSettings/><EmailSettings/><MapSettings canWrite/><FirebaseSettings canWrite/><ProviderSettings/></div>}


  <Dialog open={selectedApplication!==null&&!inlineReview} onOpenChange={open=>{if(!open)setSelectedApplication(null);}}>
   <DialogContent className={cn('flex flex-col gap-4 overflow-hidden sm:max-w-4xl',
    activeView==='applications'&&'left-0 top-0 h-dvh max-h-dvh w-full max-w-none translate-x-0 translate-y-0 rounded-none border-0 sm:max-w-none')}>
    <DialogHeader className="shrink-0 pr-7">
     <div className="mb-1 flex items-center gap-2">{selectedApplication?.detail&&<StatusBadge status={selectedApplication.detail.status}/>}</div>
     <DialogTitle>{detailsTitle}</DialogTitle>
     <DialogDescription>Review the submitted information before recording a decision.</DialogDescription>
    </DialogHeader>
    <div key={selectedApplication?.row.id} data-review-body role="region" aria-label="Application details" tabIndex={0}
     className="min-h-0 space-y-5 overflow-y-auto pr-2">{reviewContent}</div>
   </DialogContent>
  </Dialog>

  <Dialog open={reviewAction!==null} onOpenChange={open=>{if(!open&&!busy){setReviewAction(null);decisionForm.reset({acknowledged:false});}}}>
   <DialogContent>
    <DialogHeader>
     <div className={cn('mb-1 grid size-10 place-items-center rounded-xl',reviewAction?.decision==='approved'?'bg-success text-success-foreground':'bg-accent text-accent-foreground')}>{reviewAction?.decision==='approved'?<CheckCircle2 className="size-5"/>:<TriangleAlert className="size-5"/>}</div>
     <DialogTitle>{reviewAction?.decision==='approved'?'Approve this business?':'Request corrections for this application?'}</DialogTitle>
     <DialogDescription>{reviewAction?.application.displayName} will be recorded as {reviewAction?.decision}. The API retains its existing platform-admin authorization and review safeguards.</DialogDescription>
    </DialogHeader>
    <form className="mt-5 space-y-5" onSubmit={decisionForm.handleSubmit(submitReview)}>
     <label className="block text-sm">{reviewAction?.decision==='rejected'?'Corrections required':'Review notes (optional, visible to applicant)'}<textarea className="mt-1 min-h-24 w-full rounded-md border bg-background p-2" required={reviewAction?.decision==='rejected'} minLength={8} maxLength={500} value={reviewReason} onChange={event=>setReviewReason(event.target.value)} /></label>
     <AcknowledgementControl register={decisionForm.register('acknowledged')} error={decisionForm.formState.errors.acknowledged?.message} text="I have reviewed the submitted application and confirm this decision."/>
     <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <Button type="button" variant="outline" disabled={!!busy} onClick={()=>setReviewAction(null)}>Cancel</Button>
      <Button type="submit" variant={reviewAction?.decision==='approved'?'default':'destructive'} disabled={!!busy||(reviewAction?.decision==='approved'&&!selectedCanApprove)}>{busy?'Recording decision…':reviewAction?.decision==='approved'?'Confirm approval':'Confirm rejection'}</Button>
     </div>
    </form>
   </DialogContent>
  </Dialog>

  <Dialog open={paymentAction!==null} onOpenChange={open=>{if(!open&&!busy){setPaymentAction(null);paymentForm.reset({acknowledged:false});}}}>
   <DialogContent>
    <DialogHeader>
     <div className="mb-1 grid size-10 place-items-center rounded-xl bg-warning text-warning-foreground"><CreditCard className="size-5"/></div>
     <DialogTitle>Record simulated outcome</DialogTitle>
     <DialogDescription>Set <strong>{paymentAction?.outcome}</strong> for {paymentAction?formatMoney(paymentAction.payment.amountMinor,paymentAction.payment.currency):'this payment'}.</DialogDescription>
    </DialogHeader>
    <div className="mt-4 rounded-lg border border-warning-foreground/20 bg-warning p-3 text-sm leading-5 text-warning-foreground">This is a test-only record. No payment provider will be contacted and no money will move.</div>
    <form className="mt-5 space-y-5" onSubmit={paymentForm.handleSubmit(submitPaymentAction)}>
     <AcknowledgementControl register={paymentForm.register('acknowledged')} error={paymentForm.formState.errors.acknowledged?.message} text="I understand this records a simulated result only."/>
     <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <Button type="button" variant="outline" disabled={!!busy} onClick={()=>setPaymentAction(null)}>Cancel</Button>
      <Button type="submit" disabled={!!busy}>{busy?'Recording outcome…':'Confirm simulation'}</Button>
     </div>
    </form>
   </DialogContent>
  </Dialog>
 </AdminShell>;
}

function appendUnique<T extends {id:string}>(current:T[],incoming:T[]){
 const known=new Set(current.map(item=>item.id));
 return [...current,...incoming.filter(item=>!known.has(item.id))];
}

function capitalize(value:string){
 return value.length?value[0].toLocaleUpperCase()+value.slice(1).replaceAll('_',' '):value;
}

function QueuePreview({title,description,icon:Icon,loading,error,rows,emptyTitle,onViewAll,onOpen}:{
 title:string;description:string;icon:typeof Building2;loading:boolean;error:string|null;
 rows:{id:string;title:string;detail:string;status:string}[];emptyTitle:string;
 onViewAll:()=>void;onOpen:(id:string)=>void;
}){
 return <Card>
  <CardHeader className="flex-row items-start justify-between gap-3">
   <div className="flex items-start gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted"><Icon className="size-4"/></span><div><CardTitle>{title}</CardTitle><CardDescription className="mt-1">{description}</CardDescription></div></div>
   <Button type="button" variant="ghost" size="sm" onClick={onViewAll}>View queue<ChevronRight className="size-3.5"/></Button>
  </CardHeader>
  <CardContent>
   {loading?<div className="space-y-3">{Array.from({length:3},(_,index)=><div key={index} className="flex items-center gap-3"><Skeleton className="size-8"/><Skeleton className="h-4 flex-1"/><Skeleton className="h-4 w-16"/></div>)}</div>
   :error?<div role="alert" className="rounded-lg border border-destructive/30 bg-accent/40 p-3 text-sm text-accent-foreground">{error}</div>
   :!rows.length?<div className="grid min-h-32 place-items-center rounded-lg border border-dashed bg-muted/20 p-5 text-center"><p className="text-sm font-medium">{emptyTitle}</p></div>
   :<div className="divide-y">
    {rows.map(row=><button type="button" key={row.id} onClick={()=>onOpen(row.id)} className="flex w-full items-center gap-3 py-3 text-left first:pt-0 last:pb-0">
     <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"><Icon className="size-4"/></span>
     <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{row.title}</span><span className="mt-0.5 block text-xs text-muted-foreground">{row.detail}</span></span>
     <StatusBadge status={row.status}/>
    </button>)}
   </div>}
  </CardContent>
 </Card>;
}

function QueueSection({title,description,loading,error,onRetry,children,onLoadMore,loadingMore,hasMore,loadedCount}:{
 title:string;description:string;loading:boolean;error:string|null;onRetry:()=>void;children:React.ReactNode;
 onLoadMore:()=>void;loadingMore:boolean;hasMore:boolean;loadedCount:number;
}){
 return <Card>
  <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
   <div><CardTitle>{title}</CardTitle><CardDescription className="mt-1 max-w-3xl">{description}</CardDescription></div>
   <Button type="button" variant="outline" size="sm" onClick={onRetry} disabled={loading}><RefreshCw className={cn('size-3.5',loading&&'animate-spin')}/>Refresh</Button>
  </CardHeader>
  <CardContent>
   {loading&&!loadedCount?<LoadingRows/>:error&&!loadedCount?<QueueError message={error} onRetry={onRetry}/>:<>
     {error&&<div className="mb-4"><QueueError message={error} onRetry={onRetry}/></div>}
     {children}
     {hasMore&&<div className="mt-5 flex flex-col items-center gap-2 border-t pt-4">
     <p className="text-xs text-muted-foreground">{loadedCount} records loaded. Additional records are available.</p>
     <Button type="button" variant="outline" size="sm" disabled={loadingMore} onClick={onLoadMore}>{loadingMore?'Loading…':'Load more records'}<ChevronRight className="size-3.5"/></Button>
    </div>}
   </>}
  </CardContent>
 </Card>;
}

function AcknowledgementControl({register,error,text}:{
 register:UseFormRegisterReturn<'acknowledged'>;
 error?:string;text:string;
}){
 return <div>
  <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm leading-5">
   <Checkbox {...register} aria-invalid={!!error} className="mt-0.5"/>
   <span>{text}</span>
  </label>
  {error&&<p role="alert" className="mt-2 text-xs font-medium text-destructive">{error}</p>}
 </div>;
}

function PaymentActions({onChoose}:{onChoose:(outcome:SimulationOutcome)=>void}){
 return <DropdownMenu>
  <DropdownMenuTrigger asChild><Button type="button" variant="outline" size="sm">Record outcome<ChevronRight className="size-3.5"/></Button></DropdownMenuTrigger>
  <DropdownMenuContent align="end">
   <DropdownMenuLabel>Simulation only</DropdownMenuLabel>
   <DropdownMenuSeparator/>
   <DropdownMenuItem onSelect={()=>onChoose('succeeded')}><CheckCircle2 className="size-4 text-success-foreground"/>Record success</DropdownMenuItem>
   <DropdownMenuItem onSelect={()=>onChoose('failed')}><ArrowDownRight className="size-4 text-destructive"/>Record failure</DropdownMenuItem>
   <DropdownMenuItem onSelect={()=>onChoose('cancelled')}><ArrowUpRight className="size-4 text-muted-foreground"/>Cancel simulation</DropdownMenuItem>
  </DropdownMenuContent>
 </DropdownMenu>;
}

function isBackendView(view:AdminView):view is Exclude<AdminView,'overview'|'applications'|'locations'|'payments'|'access'|'settings'>{
 return !['overview','applications','locations','payments','access','settings'].includes(view);
}
