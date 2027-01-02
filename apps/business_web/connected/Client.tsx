"use client";
import dynamic from 'next/dynamic';
import {BusinessLoading} from './BusinessLoading';
import { useBusinessLanguage } from './businessLanguage';
import {save,useWorkspace,useScoped} from './workspace';
import {readIndex,readOrders,readRecord,type BranchTasks} from './branchHistory';
import {subscribeBranchChanges} from './branchChanges';
import {subscribeHomeRefresh} from './homeRefresh';
import {deniesWorkspaceAccess,homeSnapshotView} from './homeRefreshPolicy';
import {SignOut} from '@faji/web-auth/form';
const PayoutAccountSettings=dynamic(()=>import('./PayoutAccountSettings'),{loading:()=> <BusinessLoading variant="form"/>});
import type {ReservationPreferences} from './registrationConnection';
const GuestScanner=dynamic(()=>import('./GuestScanner'),{loading:()=> <BusinessLoading/>});
const DoorWorkspace=dynamic(()=>import('./DoorWorkspace'),{loading:()=> <BusinessLoading variant="form"/>});
const CustomWorkspace=dynamic(()=>import('./CustomWorkspace'),{loading:()=> <BusinessLoading variant="form"/>});
import {eventScanPrefix,eventScannerHash,restoreEventScanner,eventScannerMatches,type EventScannerScope} from './eventScannerScope';
import {Staff} from './Staff';
import {ReferenceTeam} from './ReferenceTeam';
import {ReferenceHealth,ReferenceReviews} from './ReferenceHealth';
import {Branches,BranchEditor} from './Branches';
import {Portfolio,BranchPicker,Store} from './Portfolio';
import BusinessSelector from './BusinessSelector';
import {workspaceInitials,isTicketWorkspace} from './businessSelectorModel';
import {MyAccount,PersonalProfile} from './MyAccount';
import {AccountPortfolio,AccountLink,AccountTeamLink,AccountActivityLog} from './AccountHome';
import {ConnectedReviews} from './ConnectedReviews';
import {AccountStorePreview,AccountVerificationOverview} from './AccountReferencePages';
const TicketAccountStore=dynamic(()=>import('./TicketAccountStore'),{loading:()=> <BusinessLoading variant="form"/>});
import '@faji/web-ui/ticket-storefront.css';
const LocalizedSecurity=dynamic(()=>import('./LocalizedSecurity'),{loading:()=> <BusinessLoading variant="form"/>});
import './workspace.css';
import './reservations.css';
import './orders.css';
import './dashboard.css';
import "./business-brand.css";
import "./business-v2.css";
import {VenueSettings} from './VenueSettings';
import {OpeningHours} from './OpeningHours';
import {Payouts,type Finance} from './Payouts';
import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {platform,useResource} from '@faji/web-ui/client';
import {BusinessPageLoading,BusinessState as State} from './BusinessLoading';
import type {BusinessOverview,Identity,MerchantRow} from '@faji/web-ui/types';
import Overview from './Overview';
const BusinessHealth=dynamic(()=>import('./BusinessHealth'),{loading:()=> <BusinessLoading/>});
const BusinessEvents=dynamic(()=>import('./BusinessEvents'),{loading:()=> <BusinessLoading/>});
const BusinessPromoCodes=dynamic(()=>import('./BusinessPromoCodes'),{loading:()=> <BusinessLoading variant="form"/>});
import {useMerchantEventData} from './merchantEventData';
import EventOverview from './EventOverview';
const OrdersView=dynamic(()=>import('./OrdersView'),{loading:()=> <BusinessLoading/>});
import type {DraftKind} from './MenuView';
const MenuView=dynamic(()=>import('./MenuView'),{loading:()=> <BusinessLoading/>});
const MenuSheet=dynamic(()=>import('./MenuView').then(module=>module.MenuSheet),{loading:()=> <BusinessLoading variant="form"/>});
const ServicesView=dynamic(()=>import('./ServicesView'),{loading:()=> <BusinessLoading variant="form"/>});
import type {TableItem} from './TableCalendar';
const TableCalendar=dynamic(()=>import('./TableCalendar'),{loading:()=> <BusinessLoading variant="form"/>});
import {ReferenceReservationSetup} from './ReferenceReservationSetup';
const ReservationsView=dynamic(()=>import('./ReservationsView'),{loading:()=> <BusinessLoading/>});
import NavIcon from './NavIcon';
import FajifyLogo from '../webapp/components/FajifyLogo';
import {BusinessOptions} from './BusinessOptions';
const DraftOnboarding=dynamic(()=>import('./DraftOnboarding'),{loading:()=> <BusinessLoading/>});
const ConnectedRegistration=dynamic(()=>import('./ConnectedRegistration'),{loading:()=> <BusinessLoading variant="form"/>});
import type {BusinessSubmission} from '../webapp/screens/BusinessOnboardingScreen';
import {journey} from './journeys';
import {verificationUploadPayload} from './verificationUpload';
import {AccountVerification,ApplicationRecovery} from './ApplicationRecovery';
import BusinessNotifications,{NotificationBell,useUnreadNotifications,type BusinessNotice} from './BusinessNotifications';
import {resolveNotification,notificationPermission,type Destination} from './notificationDestination';
import {ExperienceSettings as ExperienceEditor,SlotControls,Reports,MerchantTools} from './Features';

const tabs=['My account','Identity verification','Personal profile','Password and security','Business Management','Switch business','Select branch','Add branch','Home','Health','Reservations','Reservation setup','Orders','Menu','Events','Promo codes','Services','Settings','Finance','Location','Branches','Profile','Gallery','Staff','Hours','Packages','Reports','Notifications','Support','QR','Verification','Activity log','View my store','Payout account','ID and business check','Reviews'] as const;
type Tab=(typeof tabs)[number];
const accountTabs:readonly Tab[]=['My account','Identity verification','Personal profile','Password and security','Business Management','Switch business','Notifications','Support','Settings','ID and business check'];

function replaceDashboardLocation(tab:Tab,hash=''){
 const url=new URL(location.href);
 url.searchParams.set('tab',tab);
 url.hash=hash;
 history.replaceState(history.state,'',url);
}
type ClientProps={identity:Identity;experienceHref?:string;initialTab?:Tab;referenceReview?:boolean;registrationV2?:boolean;firstRegistration?:boolean;canonicalDashboard?:boolean};
export default function BusinessClient(props:ClientProps){
 useLayoutEffect(()=>{
  if(!props.canonicalDashboard)return;
  const url=new URL(location.href);
  if(url.pathname==='/onboarding'&&url.searchParams.get('entry')==='login'){
   url.pathname='/dashboard';url.searchParams.delete('entry');history.replaceState(history.state,'',url);
  }
 },[props.canonicalDashboard]);
 // Re-enter through the server session guard on history restoration.
 useEffect(()=>{
  const hide=(event:PageTransitionEvent)=>{
   if(event.persisted) document.documentElement.style.visibility='hidden';
  };
  const restore=(event:PageTransitionEvent)=>{
   if(event.persisted) location.reload();
  };
  window.addEventListener('pagehide',hide);
  window.addEventListener('pageshow',restore);
  return ()=>{
   window.removeEventListener('pagehide',hide);
   window.removeEventListener('pageshow',restore);
  };
 },[]);
 const [doorMode,setDoorMode]=useState(false);
 const [customMode,setCustomMode]=useState(false);
 const restricted=!props.identity.memberships?.length,hasCustom=Boolean(props.identity.merchantAssignments?.length),hasDoor=Boolean(props.identity.doorEvents?.length);
 const doorOnly=restricted&&hasDoor&&!hasCustom;
 if(!props.referenceReview&&!props.firstRegistration&&!doorMode&&(customMode||restricted&&hasCustom))return <CustomWorkspace identity={props.identity} signInHref={props.experienceHref?'/business/login':'/login'} back={restricted?undefined:()=>setCustomMode(false)} openDoor={hasDoor?()=>setDoorMode(true):undefined}/>;
 if(!props.referenceReview&&!props.firstRegistration&&(doorOnly||doorMode))
  return <DoorWorkspace identity={props.identity} signInHref={props.experienceHref?'/business/login':'/login'} back={doorOnly?undefined:()=>setDoorMode(false)}/>;
 return <MerchantWorkspace key={props.identity.subject} {...props} openDoor={()=>setDoorMode(true)} openCustom={()=>setCustomMode(true)}/>;
}
function MerchantWorkspace({identity:initial,experienceHref,initialTab='Home',referenceReview=false,registrationV2=false,firstRegistration=false,openDoor,openCustom}:ClientProps&{openDoor:()=>void;openCustom:()=>void}){
const { tr, locale } = useBusinessLanguage();
   const {ready,accessLost,invalidateAccess,identity,memberships,selectionRequired,previousBusinessId,businessId,setBusinessId,branches,selectedBranch,available,setBranchId,version,light,theme}=useWorkspace(initial);
 const notificationCount=useUnreadNotifications(identity.subject);
 const [tab,setTab]=useState<Tab>(initialTab),[scannerReturn,setScannerReturn]=useState<Tab>('Reservations'),[register,setRegister]=useState(false),[submitting,setSubmitting]=useState(false);
 // The existing dashboard doesn't use KYC status except in account/registration
 // screens. Load it fresh there rather than add a blocked request to login.
 const needsKyc=firstRegistration||!memberships.length||register||['ID and business check','Identity verification','Business Management','Switch business','Verification'].includes(tab);
 const kyc=useResource<{data:{status:'unverified'|'pending'|'verified'|'rejected';rejection_reason:string|null}}>(needsKyc?'business/onboarding/account/kyc':null);
 const business=useScoped<MerchantRow&{registration_kind?:string|null;reservation_setup?:ReservationPreferences&{opensMinute?:number;closesMinute?:number};registered_branch_id?:string|null;location_deferred?:boolean;location_verified?:boolean;location_photo_added?:boolean}>(businessId?`business/onboarding/${businessId}/workspace`:null,version);
 const selectedBranchData=branches.data?.find(value=>value.id===selectedBranch);
 const businessName=business.data?.display_name??tr(business.error?'Business unavailable':'Loading…');
 const branchName=selectedBranchData?.name?.trim();
 const showBranch=available.length>1;
 const baseName=branchName&&businessName.toLowerCase().endsWith(' '+branchName.toLowerCase())&&showBranch?businessName.slice(0,-branchName.length).trim():businessName;
 const workspaceTitle=baseName;
 const verificationStatus=business.data?.status;
 const v2Setup=business.data?.registration_kind==='restaurant'||business.data?.registration_kind==='tickets';
 const registeredReservationDraft=business.data?.registered_branch_id===selectedBranch?business.data?.reservation_setup:undefined;
 const activeBranch=verificationStatus==='approved'&&selectedBranchData?.active===true;
 const headerStatus=business.loading?'Checking status…'
  :business.error?'Verification status unavailable'
  :verificationStatus==='pending'?'Under review'
  :verificationStatus==='rejected'?'Verification rejected'
  :verificationStatus!=='approved'?'Not verified'
  :branches.loading?'Checking status…'
  :activeBranch?'Open For Business'
  :selectedBranchData?.active===false?'Inactive branch'
  :branches.error?'Branch status unavailable':'No branch selected';
 const root=`businesses/${businessId}`,branch=`${root}/branches/${selectedBranch}`;
 const member=memberships.find(value=>value.resourceId===businessId),canManage=member?.role==='owner'||member?.role==='manager',isOwner=member?.role==='owner';
 const businessScope=businessId&&!deniesWorkspaceAccess(business.errorStatus)?JSON.stringify([identity.subject,businessId,member?.role,member?.status]):undefined;
 const branchScope=businessScope&&business.data?.id===businessId&&selectedBranch?JSON.stringify([businessScope,selectedBranch,verificationStatus]):undefined;
 const overview=useScoped<BusinessOverview>(businessScope&&canManage?`${root}/overview`:null,0,businessScope);
 const finance=useScoped<Finance>(businessScope&&canManage&&(verificationStatus==='approved'||isOwner&&['pending','rejected'].includes(verificationStatus??''))?`${root}/finance`:null,0,businessScope);
 const canTransact=verificationStatus==='approved';
 const accountHours=useScoped<{weekday:number;opens_minute:number;closes_minute:number}[]>(tab==='My account'&&branchScope&&canManage&&activeBranch?branch+'/hours':null,version,branchScope);
 const openStatus=useMemo(()=>{if(!activeBranch||!accountHours.data||accountHours.error||accountHours.loading)return undefined;const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Africa/Lagos',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());const part=(name:string)=>parts.find(p=>p.type===name)?.value;const day=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(part('weekday')??'');const minute=Number(part('hour'))*60+Number(part('minute'));return accountHours.data.some(row=>row.weekday===day&&row.opens_minute<=minute&&minute<row.closes_minute);},[activeBranch,accountHours.data,accountHours.error,accountHours.loading]);
 const catalogue=useScoped<MerchantRow[]>(branchScope?`${branch}/catalogue`:null,0,branchScope);
 // Ticket Home uses catalogue and availability only. Explicit booking routes still read their data.
 const ticketOnly=business.data?.registration_kind==='tickets';
 const tasks=useScoped<BranchTasks>(branchScope&&!ticketOnly&&tab==='Home'?`${branch}/tasks`:null,0,branchScope);
 const reservations=useScoped(branchScope&&tab==='Reservations'?`${branch}/reservations/calendar`:null,0,branchScope,readIndex),
  orders=useScoped(branchScope&&tab==='Orders'?`${branch}/orders`:null,0,branchScope,readOrders),
  slots=useScoped<MerchantRow[]>(branchScope?`${branch}/availability`:null,0,branchScope);
 const homeResources=[overview,finance,tasks,reservations,orders,slots,catalogue];
 const homeCatalogue=homeSnapshotView(catalogue);
 const homeSessionDenied=[business,branches,accountHours,...homeResources].some(resource=>resource.errorStatus===401);
 useEffect(()=>{if(homeSessionDenied)invalidateAccess();},[homeSessionDenied,invalidateAccess]);
 const signInHref=experienceHref?'/business/login':'/login';
 const dashboardHref=experienceHref?'/business/dashboard':'/dashboard';
 const [accountBack,setAccountBack]=useState<Tab|null>(null);
 const [identityBack,setIdentityBack]=useState<Tab|null>(null);
 const [setupHoursBack,setSetupHoursBack]=useState(false);
 const [reservationSetupReturn,setReservationSetupReturn]=useState<Tab>('Reservations');
 const [switchReturn,setSwitchReturn]=useState<Tab>('Home');
 const navResize=useRef<ResizeObserver|null>(null);
 const measureNavigation=useCallback((node:HTMLElement|null)=>{
  navResize.current?.disconnect();navResize.current=null;if(!node)return;
  const shell=node.closest<HTMLElement>('.business-v2');if(!shell)return;
  const measure=()=>shell.style.setProperty('--v2-nav-height',Math.ceil(node.getBoundingClientRect().height)+'px');measure();
  if(typeof ResizeObserver!=='undefined'){navResize.current=new ResizeObserver(measure);navResize.current.observe(node);}
 },[]);
 const [promoForm,setPromoForm]=useState(false);
 const [openingWorkspace,setOpeningWorkspace]=useState<string|null>(null);
 const openingChoice=openingWorkspace!==null&&openingWorkspace===businessId&&(business.loading||branches.loading||(!v2Setup&&catalogue.loading));
 useEffect(()=>{if(openingWorkspace&&!openingChoice)setOpeningWorkspace(null);},[openingWorkspace,openingChoice]);
 const [notificationReturn,setNotificationReturn]=useState<Tab>('Home');
 const [payoutReturn,setPayoutReturn]=useState<Tab>('My account');
 const [noticeDestination,setNoticeDestination]=useState<Destination|null>(null);
 const noticeContext=useRef({memberships,tab,businessId});noticeContext.current={memberships,tab,businessId};
 const [draftKind,setDraftKind]=useState<DraftKind>();
 const [scannerBooking,setScannerBooking]=useState<{businessId:string;branchId:string;id:string}|null>(null);
 const [scannerEvent,setScannerEvent]=useState<EventScannerScope|null>(null);
 const [eventDestination,setEventDestination]=useState<{branchId:string;eventId?:string;create?:boolean}|null>(null);
 const [setupOverview,setSetupOverview]=useState(false);
 const [routeReady,setRouteReady]=useState(false);
 const startingSetup=firstRegistration||!memberships.length&&!accountTabs.includes(tab);
 useEffect(()=>{
  if(!ready||!routeReady||location.hash)return;
  const url=new URL(location.href);
  const setupPath=experienceHref?'/business/onboarding':'/onboarding';
  if(startingSetup&&(url.pathname!==setupPath||url.search))history.replaceState(history.state,'',setupPath);
  if(!startingSetup&&url.pathname===setupPath)history.replaceState(history.state,'',dashboardHref+url.search);
 },[dashboardHref,experienceHref,ready,routeReady,startingSetup]);
 const canStartDraft=['pending','verified'].includes(kyc.data?.data.status??'');
 const [correction,setCorrection]=useState<string|null>(null);
 useLayoutEffect(()=>{
  const restore=()=>{
   const route=new URL(location.href);
   const savedTab=firstRegistration?undefined:tabs.find(value=>value===route.searchParams.get('tab'));
   setTab(savedTab??initialTab);
   if(savedTab==='QR'&&route.hash.startsWith(eventScanPrefix)){
    const scope=restoreEventScanner(route.hash);
    if(scope){setScannerEvent(scope);setScannerReturn(scope.returnTo);}
    else{setScannerEvent(null);setTab('Events');replaceDashboardLocation('Events');}
   }else setScannerEvent(null);

   if(!firstRegistration&&route.hash==='#business-management'){
    setTab('Business Management');
    replaceDashboardLocation('Business Management');
   }
   const target=firstRegistration?null:location.hash.match(/^#onboarding\/([a-f0-9-]{36})$/i)?.[1]??null;
   setCorrection(target);
   setRegister(location.hash==='#onboarding'||target!==null);
   const notificationTarget=firstRegistration?null:location.hash.match(/^#notifications\/([a-f0-9-]{36})$/i)?.[1];
   if(notificationTarget){if(initial.memberships?.some(value=>value.resourceId===notificationTarget))setBusinessId(notificationTarget);setBranchId('');setTab('Notifications');replaceDashboardLocation('Notifications');}
  };
  window.addEventListener('hashchange',restore);
  restore();
  setRouteReady(true);
  return()=>window.removeEventListener('hashchange',restore);
 },[initial.memberships,initialTab,firstRegistration]);
 const editApplication=(id:string)=>{location.hash=`#onboarding/${id}`;};
 const closeRegistration=()=>{replaceDashboardLocation(tab);setRegister(false);setCorrection(null);};
 const [requestError,setRequestError]=useState('');
 useEffect(()=>{setRequestError('');},[register,correction]);
 const {refreshIfIdle:refreshOverview}=overview,{refreshIfIdle:refreshFinance}=finance,
  {refreshIfIdle:refreshSlots}=slots,{refreshIfIdle:refreshCatalogue}=catalogue,{refreshIfIdle:refreshTasks}=tasks;
 const refreshHome=useCallback(()=>{
  refreshOverview();refreshFinance();refreshSlots();refreshTasks();refreshCatalogue();
 },[refreshOverview,refreshFinance,refreshSlots,refreshTasks,refreshCatalogue]);
 useEffect(()=>{
  if(!ready||!routeReady||tab!=='Home'||!businessId||register)return;
  return subscribeHomeRefresh(refreshHome,window,document,(tick,delay)=>{
   const timer=window.setInterval(tick,delay);
   return ()=>window.clearInterval(timer);
  });
 },[ready,routeReady,tab,businessId,register,refreshHome]);
 const {refreshIfIdle:refreshOrders}=orders,{refreshIfIdle:refreshBookings}=reservations;
 const refreshUnread=notificationCount.refresh;
 useEffect(()=>{
  if(!branchScope||!routeReady||register||typeof EventSource==='undefined')return;
  if(tab!=='Orders'&&tab!=='Reservations'&&(tab!=='Home'||ticketOnly))return;
  return subscribeBranchChanges(branch,()=>{
   if(tab==='Home'){refreshTasks();refreshOverview();refreshFinance();}
   if(tab==='Orders')refreshOrders();
   if(tab==='Reservations')refreshBookings();
   if(tab!=='Orders')refreshSlots();
   void refreshUnread();
  });
 },[branchScope,branch,routeReady,register,tab,ticketOnly,refreshTasks,refreshOverview,refreshFinance,refreshOrders,refreshBookings,refreshSlots,refreshUnread]);
 const refreshOnReturn=()=>{
  refreshOverview();refreshFinance();refreshTasks();
  catalogue.refreshOnNavigation();slots.refreshOnNavigation();
 };
 const chooseTab=(value:Tab)=>{if(value==='Reservation setup'&&tab!=='Reservation setup'&&!(tab==='Hours'&&setupHoursBack))setReservationSetupReturn(tab==='My account'?'My account':'Reservations');if(value==='Hours')setSetupHoursBack(tab==='Reservation setup');else if(value!=='Reservation setup')setSetupHoursBack(false);if(tab==='My account'&&value!=='My account'){setAccountBack(value);setIdentityBack(null);}else if(tab==='ID and business check'&&value!=='My account')setIdentityBack(value);else if(value==='My account'){setAccountBack(null);setIdentityBack(null);}else if(value==='ID and business check')setIdentityBack(null);if(value==='Notifications'&&tab!=='Notifications')setNotificationReturn(tab);if(value==='Payout account'&&tab!=='Payout account')setPayoutReturn(tab==='Finance'?'Finance':'My account');setNoticeDestination(null);if(value==='Switch business'&&tab!=='Switch business')setSwitchReturn(tab);setEventDestination(null);if(value==='QR'&&tab!=='QR'){setScannerReturn(['Home','Events','Reservations'].includes(tab)?tab:'Reservations');setScannerEvent(null);setScannerBooking(null);}replaceDashboardLocation(value);setTab(value);if(value==='Finance')finance.reload();if(value==='Menu'||value==='Events'||value==='Reservations'||value==='Reservation setup'||value==='Services')catalogue.refreshOnNavigation();if(value==='Reservations'||value==='Reservation setup'||value==='Events'||value==='Services')slots.refreshOnNavigation();window.scrollTo(0,0);if(value==='Notifications')void notificationCount.refresh();if(value==='Home'||value==='Health')refreshOnReturn();};
 const scanEvent=(eventId:string,returnTo:'Home'|'Events')=>{if(!businessId||!selectedBranch)return;const scope:EventScannerScope={businessId,branchId:selectedBranch,eventId,returnTo};chooseTab('QR');setScannerEvent(scope);setScannerReturn(returnTo);replaceDashboardLocation('QR',eventScannerHash(scope));};
 const scannerScopeMatches=eventScannerMatches(scannerEvent,businessId,selectedBranch);
 const closeScanner=()=>{chooseTab(scannerReturn);if(scannerReturn==='Events'&&scannerEvent&&scannerScopeMatches)setEventDestination(scannerEvent);if(scannerReturn==='Reservations'&&scannerBooking?.branchId===selectedBranch&&scannerBooking.businessId===businessId)setNoticeDestination({page:'Reservations',businessId,branchId:selectedBranch,recordId:scannerBooking.id});setScannerEvent(null);setScannerBooking(null);};
 const reviewNotification=async(row:BusinessNotice)=>{
  const started=noticeContext.current;
  const destination=await resolveNotification(row,started.memberships,path=>path.includes('/page?record=')?readRecord(path):platform<MerchantRow[]>(path));
  const current=noticeContext.current;
  if(!destination||current.tab!=='Notifications'||current.businessId!==started.businessId||!notificationPermission(row,current.memberships))return false;
  if(destination.businessId&&destination.businessId!==businessId)setBusinessId(destination.businessId);
  if(destination.branchId&&destination.businessId)setBranchId(destination.branchId,destination.businessId);
  chooseTab(destination.page);
  setNoticeDestination(destination);
  if(destination.page==='Events'&&destination.branchId&&destination.recordId)setEventDestination({branchId:destination.branchId,eventId:destination.recordId});
  return true;
 };
 async function apply(draft?:BusinessSubmission&{draftRevision?:number}){
  setSubmitting(true);setRequestError('');
  try{
   const evidence=await Promise.all((draft?.evidence??[]).map(({file,documentType})=>verificationUploadPayload(file,documentType)));
   // The API deduplicates by content, even across document categories.
   const registration=evidence.find(file=>file.documentType!=='business_photo');
   if(registration&&evidence.some(file=>file.documentType==='business_photo'&&file.base64===registration.base64)){
    throw new Error('Use a separate business photo from the verification document. Edit Verification to replace the duplicate file.');
   }
   const application=correction??(await platform<{id:string}>('business/onboarding',{displayName:draft?.businessName??'',...(draft?.draftRevision?{draftRevision:draft.draftRevision}:{})})).id;
   for(const payload of evidence){
    await journey(`business/onboarding/${application}/verification-documents`,payload);
   }
   if(correction){
    await platform(`business/onboarding/${correction}/resubmit`,{draftRevision:draft?.draftRevision});
   }
   if(!startingSetup||correction){
    replaceDashboardLocation('Notifications',`#notifications/${application}`);
    window.location.reload();
    return;
   }
   save('fajify:business:'+identity.subject,application);
   window.location.replace(dashboardHref);
  }catch(e){setRequestError(e instanceof Error?e.message:'Application or evidence upload unavailable. Retry submission or complete the evidence in Verification.');}finally{setSubmitting(false);}
 }
 const focusedItems=tab==='Home'?homeCatalogue.data:catalogue.data;
 const workspaceResolved=!businessId||(business.data?.id===businessId&&(v2Setup||(!branches.loading&&!catalogue.loading)));
 const eventFocused=isTicketWorkspace(workspaceResolved?business.data?.registration_kind:undefined,focusedItems);
 // Keep the same inventory read while navigating between the two ticket views.
 // A catalogue refresh (including edits) still revalidates inventory.
 const eventData=useMerchantEventData(branch,focusedItems??[],canManage,
  !!branchScope&&!referenceReview&&!register&&!accessLost&&!homeSessionDenied&&
  (tab==='Events'||(tab==='Home'&&workspaceResolved&&eventFocused)),branchScope);
 if(accessLost||homeSessionDenied)return <main className="business-loading-page"><State error="Sign in to continue." signInHref={signInHref}/></main>;
 if(!ready||!routeReady||(startingSetup&&!correction&&kyc.loading&&!kyc.data))return <BusinessPageLoading/>;
 if(!firstRegistration&&(selectionRequired||tab==='Switch business'||openingChoice)&&memberships.length>1)return <BusinessSelector members={memberships} current={businessId||previousBusinessId} subject={identity.subject} version={version} light={light} opening={openingChoice} onSessionLost={invalidateAccess} onBack={selectionRequired?undefined:()=>chooseTab(switchReturn)} onSelect={id=>{if(!memberships.some(member=>member.resourceId===id))return;setOpeningWorkspace(id);setBusinessId(id);setBranchId('');setEventDestination(null);setScannerEvent(null);setScannerBooking(null);replaceDashboardLocation('Home');setTab('Home');window.scrollTo(0,0);}}/>;
 if(registrationV2&&!referenceReview&&!correction&&(register||startingSetup)){
  const legacy=()=> <div className="connected onboarding-shell business-v2-onboarding" data-theme={light?'light':'dark'}><DraftOnboarding submissionError={tr(requestError)} light={light} submitting={submitting} onComplete={apply} signInHref={startingSetup?signInHref:undefined} onBack={()=>{closeRegistration();if(startingSetup)setSetupOverview(true);}}/></div>;
  return <ConnectedRegistration firstRegistration={firstRegistration} identity={identity} light={light} loginHref={signInHref} dashboardHref={dashboardHref} legacy={legacy} onExit={()=>{if(firstRegistration){location.replace(signInHref);}else if(startingSetup){replaceDashboardLocation('My account');setTab('My account');}else closeRegistration();}}/>;
 }
 if(startingSetup&&!correction&&(setupOverview||!canStartDraft))return (
  <main className="connected onboarding-shell business-v2-onboarding" data-theme={light?'light':'dark'}>
   <section className="first-business-setup">
    <FajifyLogo suffix="Business"/>
    <h1>{tr("Set up your business")}</h1>
    <p>{tr("Verify your identity, tell us about your business, and submit it for review.")}</p>
    <AccountVerification onSubmitted={()=>{setSetupOverview(false);kyc.reload();}}/>
    {canStartDraft&&<button className="faji-primary" onClick={()=>setSetupOverview(false)}>{tr("Continue business setup")}</button>}
    <SignOut signInHref={signInHref} translate={tr}/>
   </section>
  </main>
 );
 if(register||startingSetup)return <div className="connected onboarding-shell business-v2-onboarding" data-theme={light?'light':'dark'}><DraftOnboarding submissionError={tr(requestError)} light={light} application={correction??undefined} submitting={submitting} onComplete={apply} signInHref={startingSetup?signInHref:undefined} onBack={()=>{closeRegistration();if(startingSetup)setSetupOverview(true);}}/></div>;
 const special=['Branches','Support','Settings','My account','Identity verification','Personal profile','Password and security','Business Management','Switch business','Select branch','Add branch','QR','Health','Reviews','Activity log','View my store','Payout account','ID and business check'].includes(tab);
 const detail=!!memberships.length&&['Staff','Profile','Gallery','Location','Hours','Verification','Reservation setup'].includes(tab);
 const titles:Partial<Record<Tab,string>>={Health:'Business health',QR:'Verify guest ticket',Staff:'Team',Profile:'Business profile',Gallery:'Photos and gallery',Location:ticketOnly?'Contact details':'Location and contact',Hours:'Opening hours',Finance:'Earnings',Branches:'Locations','Add branch':'Add a location',Verification:'Business verification'};
 const dashboard=detail||special||['Home','Reservations','Orders','Menu','Events','Promo codes','Services','Finance','Notifications','Reports','Packages'].includes(tab);
 const primaryTabs:Tab[]=!workspaceResolved?[]:(eventFocused?['Home','Events','Finance','My account'] as Tab[]:['Home','Reservations','Menu','Finance','My account'] as Tab[]).filter(value=>value!=='Finance'||canManage);
 const navActive=(value:Tab)=>tab===value||(value==='Events'&&tab==='Promo codes')||(value==='Reservations'&&tab==='Reservation setup')||(value==='My account'&&['Settings','Business Management','Personal profile','Identity verification','Password and security','Support','Staff','Branches','Location','Hours','Gallery','Profile','Verification','Switch business','Select branch','Add branch','Services','Orders','Reports','Packages','Activity log','View my store','Payout account','ID and business check'].includes(tab))||(value==='Home'&&['Health','Reviews'].includes(tab))||(value===scannerReturn&&tab==='QR');
 const home=dashboard||!memberships.length||tab==='Verification';
 return <div data-theme={light?'light':'dark'} data-business-tab={tab} data-event-workspace={eventFocused} className={`connected merchant-shell business-v2${home?' merchant-home':''}${dashboard&&memberships.length?' merchant-dashboard':''}`}><header className="merchant-topbar">
 {memberships.length?<>
  <div className="merchant-identity">
   <button className="merchant-avatar" aria-label={tr('My account')} onClick={()=>chooseTab("My account")}>{workspaceInitials(business.data?.display_name??'')||<Store/>}</button>
   <div className="merchant-identity-controls">
    <div className="v2-workspace-title">{memberships.length>1?<button className="workspace-name workspace-switcher" aria-label={tr("Switch business")} onClick={()=>chooseTab('Switch business')}>{workspaceTitle}</button>:<strong className="workspace-name">{workspaceTitle}</strong>}{showBranch&&<button className="workspace-location v2-inline-branch" aria-label={tr("Select branch")} onClick={()=>chooseTab('Select branch')}>{branchName??tr('Select branch')}</button>}</div>
    <span className="merchant-branch-status sr-only">{tr(headerStatus)}</span>
   </div>
  </div>
  <div className="merchant-topbar-actions">
   <NotificationBell unread={notificationCount.unread} onOpen={()=>chooseTab('Notifications')}/>
  </div>

 </>:<><FajifyLogo suffix="Business"/><button className="merchant-icon-button" aria-label={tr("Business Management")} onClick={()=>chooseTab("Business Management")}><Store/></button>{experienceHref&&<a className="faji-outline" href={experienceHref}>{tr("All experiences")}</a>}<div className="merchant-topbar-actions"><NotificationBell unread={notificationCount.unread} onOpen={()=>chooseTab('Notifications')}/><button className="workspace-name" onClick={()=>chooseTab('My account')}>{tr("My account")}</button></div></>}
 </header>
 <div className={detail?"content venue-settings":tab==="Home"?"content dashboard-home":tab==="Reservations"?"content bookings-page":tab==="Orders"?"content orders-workspace":"content"} key={special&&tab!=='Settings'?tab:businessId+':'+selectedBranch+':'+member?.role}><State error={memberships.length?business.error||branches.error:''} loading={Boolean(tab!=='Home'&&memberships.length&&(business.loading||branches.loading))} retry={()=>{business.reload();branches.reload();}}/>
 {workspaceResolved&&<nav ref={measureNavigation} className="merchant-nav" aria-label={tr("Merchant navigation")}>{primaryTabs.map(value=><button key={value} aria-current={navActive(value)?'page':undefined} onClick={()=>chooseTab(value)}><NavIcon id={value==='Home'?'overview':value==='Reservations'?'tab2':value==='Events'?'event':value==='Finance'?'wallet':value==='My account'?'account':'tab4'} active={navActive(value)} color="currentColor"/>{tr(value==='Finance'?'Earnings':value==='My account'?'Account':value)}</button>)}</nav>}
 <div className="merchant-page-heading"><div>{detail&&tab!=='Staff'&&<small className="venue-title">{tab==='Reservation setup'&&branchName&&workspaceTitle!==branchName?workspaceTitle+' '+branchName:businessName}</small>}<h1>{(special||detail||tab==='Notifications'||tab===accountBack)&&tab!=='My account'&&<button className="workspace-back" aria-label={tr("Back")} onClick={()=>tab==='QR'?closeScanner():tab==='Notifications'?chooseTab(notificationReturn):tab==='Payout account'?chooseTab(payoutReturn):chooseTab(tab==='Hours'&&setupHoursBack?'Reservation setup':tab==='Reservation setup'?reservationSetupReturn:tab==='Reviews'?'Health':tab===identityBack?'ID and business check':tab===accountBack?'My account':tab==='Add branch'?'Branches':detail||tab==='Branches'?'Settings':tab==='Settings'?'Business Management':['Identity verification','Personal profile','Password and security','Support','Activity log','View my store','Payout account','ID and business check'].includes(tab)?'My account':'Home')}>{(tab==='Reservation setup'||eventFocused&&(tab==='Health'||tab==='Reviews'))?<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m14 5-7 7 7 7M7 12h14"/></svg>:<>←</>}</button>}{tr(tab==='Support'?'Help and support':tab==='Settings'?'Business settings':tab==='Home'?'Dashboard':tab==='My account'?'Account':titles[tab]??tab)}</h1>{tab==='My account'&&<p>{tr('You, your business and settings')}</p>}{tab==='Events'&&<p>{tr('Everything you are selling')}</p>}{tab==='Finance'&&<p>{tr(eventFocused?'Your sales and payouts':'Your money from bookings and food')}</p>}{tab==='Services'&&<p>{tr('Choose which fajify tools your business uses')}</p>}{tab==='Menu'&&<p>{tr('Manage menu items and pricing')}</p>}{tab==='Orders'&&<p>{tr('Track every order from new to completed')}</p>}{tab==='Reservations'&&<p>{tr('See and manage guest bookings')}</p>}{tab==='Home'&&<p>{new Intl.DateTimeFormat(locale,{weekday:'long',day:'numeric',month:'long',timeZone:'Africa/Lagos'}).format(new Date())}</p>}</div></div>

 {available.length>1&&['Home','Reservations','Menu','Events','Orders'].includes(tab)&&<div className="v2-branch-pills" role="group" aria-label={tr("Select branch")}>{available.map(row=><button key={row.id} aria-pressed={row.id===selectedBranch} onClick={()=>setBranchId(row.id)}>{row.name}</button>)}</div>}
 {tab==='Notifications'&&<BusinessNotifications key={identity.subject} onRead={()=>void notificationCount.refresh()} onReview={reviewNotification} actions={isOwner&&v2Setup&&!ticketOnly&&verificationStatus==='pending'&&business.data?.location_deferred&&(!business.data.location_verified||!business.data.location_photo_added)?<section className="faji-card" aria-label={tr('Complete your business verification')}><h2>{tr('Complete your business verification')}</h2><div className="flex flex-wrap gap-2">{!business.data.location_verified&&<button className="faji-outline" onClick={()=>{if(business.data?.registered_branch_id)setBranchId(business.data.registered_branch_id);chooseTab('Location')}}>{tr('Confirm location')}</button>}{!business.data.location_photo_added&&<button className="faji-outline" onClick={()=>chooseTab('Verification')}>{tr('Upload business photo')}</button>}</div></section>:undefined}/>}
 {tab==='Settings'&&business.data&&member&&<BusinessOptions key={businessId} id={businessId} name={businessName} owner={isOwner} manage={canManage} branch={!!selectedBranch} ticketing={ticketOnly} open={chooseTab}/>}
 {tab==='My account'&&<div className="v2-account-grid">
  <section className="v2-account-column"><PersonalProfile summary role={member?.role} onOpen={()=>chooseTab('Personal profile')}/><h2 className="v2-account-label">{tr('MY BUSINESSES')}</h2>
   <AccountPortfolio members={memberships} subject={identity.subject} version={version} current={businessId} openStatus={openStatus} onSessionLost={invalidateAccess} onSwitch={id=>{if(memberships.some(m=>m.resourceId===id)){setBusinessId(id);chooseTab('Home')}}} locations={()=>chooseTab('Branches')} add={()=>chooseTab('Add branch')} register={()=>{if(canStartDraft){location.hash='#onboarding';setRegister(true)}else chooseTab('Identity verification')}}/>
  </section>
  <section className="v2-account-column">
   {memberships.length>0&&<><h2 className="v2-account-label">{tr('THIS BUSINESS')}</h2><div className="v2-account-links">
    {!eventFocused&&canManage&&selectedBranch&&<AccountLink icon="tab2" label={tr('Reservation setup')} onClick={()=>chooseTab('Reservation setup')}/>}
    {canManage&&<AccountTeamLink root={root} key={root} onClick={()=>chooseTab('Staff')}/>}
    {canManage&&<AccountLink icon="activity" label={tr('Activity log')} tail={tr('Who did what')} onClick={()=>chooseTab('Activity log')}/>}
    {canManage&&selectedBranch&&<AccountLink icon="store" label={tr('View my store')} tail={tr('As customers see it')} chevron={false} onClick={()=>chooseTab('View my store')}/>}
   </div></>}
   <h2 className="v2-account-label">{tr('FINANCE')}</h2><div className="v2-account-links">
    {canManage&&<AccountLink icon="reports" label={tr('Earnings')} onClick={()=>chooseTab('Finance')}/>}
    {isOwner&&<AccountLink icon="bank" label={tr('Payout account')} onClick={()=>chooseTab('Payout account')}/>}
    <AccountLink icon="shield" label={tr('ID and business check')} onClick={()=>chooseTab('ID and business check')}/>
   </div>
   {!referenceReview&&Boolean(identity.merchantAssignments?.length)&&<div className="v2-account-links"><AccountLink icon="staff" label={tr('Assigned work')} onClick={openCustom}/></div>}
   {!referenceReview&&Boolean(identity.doorEvents?.length)&&<div className="v2-account-links"><AccountLink icon="staff" label={tr('Door assignments')} onClick={openDoor}/></div>}
   <h2 className="v2-account-label">{tr('SETTINGS')}</h2>
   <MyAccount support={()=>chooseTab('Support')} light={light} theme={theme} unified={!!experienceHref} security={()=>chooseTab('Password and security')} notifications={()=>chooseTab('Notifications')} unread={notificationCount.unread}/>
  </section>
 </div>}
 {tab==='Activity log'&&(canManage?<AccountActivityLog key={root} root={root}/>:<State error="This operation requires owner or manager access."/>)}
 {tab==='View my store'&&(canManage&&selectedBranch?<State loading={catalogue.loading} error={catalogue.error} retry={catalogue.reload}>{eventFocused?<TicketAccountStore key={branch+':tickets'} draftPreview={!canTransact||!activeBranch} branch={branch} branchId={selectedBranch} items={catalogue.data??[]} venue={showBranch&&branchName?workspaceTitle+' '+branchName:workspaceTitle} location={referenceReview?branchName:selectedBranchData?.address} referenceReview={referenceReview} theme={light?'light':'dark'} back={()=>chooseTab('My account')} dashboard={()=>chooseTab('Home')}/>:<AccountStorePreview key={branch} draftPreview={!canTransact} branch={branch} branchId={selectedBranch} businessId={businessId} items={catalogue.data??[]} venue={showBranch&&branchName?workspaceTitle+' '+branchName:workspaceTitle} referenceReview={referenceReview} back={()=>chooseTab('My account')} dashboard={()=>chooseTab('Home')}/>}</State>:<State error="Store preview unavailable"/>)}
 {tab==='Payout account'&&(isOwner&&v2Setup?<><PayoutAccountSettings key={businessId} business={businessId}/>{canTransact&&<Payouts key={root} root={root} owner={isOwner} finance={finance} bankOnly eventFocused={eventFocused}/>}</>:isOwner&&canTransact?<Payouts key={root} root={root} owner={isOwner} finance={finance} bankOnly eventFocused={eventFocused}/>:<State error="Payout account unavailable"/>)}
 {tab==='ID and business check'&&<AccountVerificationOverview key={root+':'+selectedBranch} root={root} branch={selectedBranch?branch:null} businessStatus={verificationStatus} kycStatus={kyc.data?.data.status} owner={isOwner} manage={canManage} referenceReview={referenceReview} ticketing={ticketOnly} open={chooseTab} back={()=>chooseTab('My account')}/>}
 {tab==='Support'&&<section className="workspace-list account-help">
  <article><h2>{tr("Frequently asked questions")}</h2>
   <details><summary>{tr("When do I get paid?")}</summary><p>{tr("Eligible balances and settlement status are shown in Earnings.")}</p></details>
   <details><summary>{tr("What does Fajify charge?")}</summary><p>{tr("Review the fees and net amounts on your transactions in Earnings.")}</p></details>
   <details><summary>{tr("What if a guest cancels?")}</summary><p>{tr("Check the reservation details for the cancellation status and applicable terms.")}</p></details>
   <details><summary>{tr("How long does verification take?")}</summary><p>{tr("Track your verification status under ID and business check.")}</p></details>
  </article>
  {canManage&&businessId?<div key={root}><h2>{tr('Still need help?')}</h2><MerchantTools root={root} tab="Support"/></div>:<article><p>{tr("Business support requests are available to owners and managers. Select a business you manage to view its requests.")}</p></article>}
 </section>}
 {tab==='Personal profile'&&<PersonalProfile/>}
 {tab==='Password and security'&&<LocalizedSecurity deliveryDeferred workspace/>}
 {tab==='Identity verification'&&<AccountVerification onSubmitted={()=>{kyc.reload();void notificationCount.refresh()}}/>}
 {(tab==='Business Management'||tab==='Switch business')&&<Portfolio key={tab+JSON.stringify(memberships)} members={memberships} version={version} current={businessId} switching={tab==='Switch business'} register={()=>{if(['pending','verified'].includes(kyc.data?.data.status??'')){location.hash='#onboarding';setRegister(true)}else chooseTab('Identity verification')}} open={(id,page)=>{setBusinessId(id);setBranchId('');chooseTab(page)}}/>}
 {tab==='Select branch'&&<BranchPicker key={businessId} rows={available} current={selectedBranch} select={id=>{setBranchId(id);chooseTab('Home')}} manage={()=>chooseTab('Branches')}/>}
 {tab==='Add branch'&&canManage&&<BranchEditor key={`BranchEditor:${root}`} root={root} refresh={()=>{branches.reload();chooseTab('Branches')}}/>}
 {tab==='Branches'&&!branches.loading&&!branches.error&&<><Branches key={`Branches:${root}`} root={root} rows={(branches.data??[]).filter(b=>b.business_id===businessId)} owner={isOwner} manage={canManage} ticketing={eventFocused} refresh={branches.reload} add={()=>chooseTab('Add branch')}/>{!canManage&&<div className="v2-account-links"><AccountLink icon="orders" label={tr('Orders')} onClick={()=>chooseTab('Orders')}/><AccountLink icon="services" label={tr('Services')} onClick={()=>chooseTab('Services')}/><AccountLink icon="store" label={tr('Business Management')} onClick={()=>chooseTab('Business Management')}/></div>}{canManage&&<div className="v2-account-links"><AccountLink icon="settings" label={tr('Business settings')} onClick={()=>chooseTab('Settings')}/><AccountLink icon="store" label={tr('Business Management')} onClick={()=>chooseTab('Business Management')}/></div>}</>}
 {tab==='QR'&&!branches.loading&&(selectedBranch&&canTransact&&scannerScopeMatches?<GuestScanner key={`GuestScanner:${branch}:${scannerEvent?.eventId??''}`} branch={branch} eventId={scannerEvent?.eventId} onSuccess={()=>{reservations.reload();catalogue.reload();slots.reload();}} close={closeScanner} initialId={scannerBooking?.branchId===selectedBranch&&scannerBooking.businessId===businessId?scannerBooking.id:undefined}/>:<p>{tr(scannerScopeMatches?"Select an active branch of an approved business to verify a ticket.":"Open this event in its original business and branch before scanning.")}</p>)}
  {tab==='Health'&&canManage&&(referenceReview&&!eventFocused?<ReferenceHealth key={root} name={businessName} branches={(branches.data??[]).filter(row=>row.business_id===businessId)} selected={selectedBranch} onReviews={()=>chooseTab('Reviews')}/>:<BusinessHealth overview={overview} ticketing={eventFocused} onReviews={selectedBranch?()=>chooseTab('Reviews'):undefined} onReports={()=>chooseTab('Reports')} onSettings={()=>chooseTab('Settings')}/>)}
 {tab==='Reviews'&&canManage&&referenceReview&&<ReferenceReviews/>}
 {tab==='Reviews'&&canManage&&!referenceReview&&selectedBranch&&<ConnectedReviews key={branch} branchId={selectedBranch} ticketing={eventFocused}/>}
 {tab==='Reviews'&&(!canManage||!selectedBranch)&&<State error="Reviews unavailable"/>}
  {tab==='Health'&&!canManage&&<p role="status">{tr('Business health is available to owners and managers.')}</p>}
 {special?null:!memberships.length?(tab==='Notifications'?null:tab==='Verification'?<section className="business-workspace-setup"><AccountVerification onSubmitted={()=>{kyc.reload();void notificationCount.refresh();}}/><ApplicationRecovery onEdit={editApplication} onSubmitted={id=>{setBusinessId(id);setBranchId('');business.reload();kyc.reload();chooseTab('Notifications');}}/><button className="faji-primary" disabled={!['pending','verified'].includes(kyc.data?.data.status??'')} onClick={()=>{location.hash='#onboarding';setRegister(true);}}>{tr("Register your business")}</button></section>:<section className="business-workspace-setup"><h2>{tr('Finish business setup to use {section}',{section:locale==='en-NG'?tab.toLowerCase():tr(tab)})}</h2><p>{tr("This section becomes available after you add a business to your workspace. Your account and Business dashboard remain accessible while you complete verification.")}</p><button className="faji-primary" onClick={()=>chooseTab('Verification')}>{tr("Continue business setup")}</button></section>):<>
 {tab==='Home'&&selectedBranch&&homeCatalogue.error&&<State error={homeCatalogue.error} retry={catalogue.reload}/>}
 {tab==='Home'?!workspaceResolved?<State loading={business.loading||branches.loading||catalogue.loading} variant="dashboard" label={tr('Loading dashboard…')}/>:eventFocused?<EventOverview remote={eventData} overview={homeSnapshotView(overview)} finance={homeSnapshotView(finance)} slots={homeSnapshotView(slots)} catalogue={homeCatalogue} branch={branch} venue={referenceReview?branchName:business.data?.location_deferred&&!business.data?.location_verified&&(!business.data?.registered_branch_id||business.data.registered_branch_id===selectedBranch)?undefined:selectedBranchData?.address} referenceReview={referenceReview} approved={referenceReview?canTransact:activeBranch} canManage={canManage} loading={business.loading||branches.loading} stale={homeResources.some(resource=>resource.staleData!==null)} onRefresh={refreshHome} onEvent={id=>{chooseTab('Events');setEventDestination({branchId:selectedBranch,eventId:id})}} onCreate={()=>{chooseTab('Events');setEventDestination({branchId:selectedBranch,create:true})}} onHealth={()=>chooseTab('Health')} onFinance={()=>chooseTab('Finance')} onScan={id=>scanEvent(id,'Home')} onEvents={()=>chooseTab('Events')}/>:<Overview overview={homeSnapshotView(overview)} finance={homeSnapshotView(finance)} businessStatus={business.data?.status} businessStatusLoading={business.loading} workspaceLoading={business.loading||branches.loading} slots={homeSnapshotView(slots)} tasks={homeSnapshotView(tasks)} stale={homeResources.some(resource=>resource.staleData!==null)} onRefresh={refreshHome} eventFocused={eventFocused} eventItems={eventFocused?catalogue.data??[]:[]} owner={isOwner} canViewHealth={canManage} canManage={canManage} branchSelected={!!selectedBranch} onTab={value=>{if(value==='Menu'&&canManage&&selectedBranch){setDraftKind(eventFocused?'event':'product');}chooseTab(value)}}/>:null}


 {tab==='Reservations'?<ReservationsView canTransact={canTransact} canManage={canManage} key={`ReservationsView:${branchScope}:${noticeDestination?.recordId??''}`} initialReservationId={noticeDestination?.page==='Reservations'&&noticeDestination.businessId===businessId&&noticeDestination.branchId===selectedBranch?noticeDestination.recordId:undefined} reservations={reservations} scope={branchScope} slots={slots} catalogue={catalogue.data??[]} branch={selectedBranch?branch:''} venueName={branchName&&workspaceTitle!==branchName?workspaceTitle+' '+branchName:businessName} referenceReview={referenceReview} onCheckIn={id=>{chooseTab('QR');if(id)setScannerBooking({businessId,branchId:selectedBranch,id});}} onSetup={()=>chooseTab('Reservation setup')}/>:null}
 {tab==='Reservation setup'&&canManage&&selectedBranch&&<section className="bookings-page v2-service-configuration">
  <State loading={catalogue.loading} error={catalogue.error} retry={catalogue.reload}>{catalogue.data&&(referenceReview?<ReferenceReservationSetup key={branch} branch={branch} items={catalogue.data} hours={()=>chooseTab('Hours')} menu={()=>chooseTab('Menu')} onSaved={()=>chooseTab(reservationSetupReturn)}/>:<TableCalendar key={`ReservationSetup:${branch}`} initialExpanded dedicated draft={registeredReservationDraft} branch={branch} item={(catalogue.data as TableItem[]).find(i=>i.reservation_capacity)} refresh={()=>{catalogue.reload();slots.reload();}} hours={()=>chooseTab('Hours')} menu={()=>chooseTab('Menu')}/>)}</State>
 </section>}
 {tab==='Reservation setup'&&(!canManage||!selectedBranch)&&<p role="status">{tr("Choose an active branch to manage reservations.")}</p>}
 {tab==='Orders'?<OrdersView venueName={branchName&&workspaceTitle!==branchName?workspaceTitle+' '+branchName:businessName} catalogue={catalogue.data??[]} resource={{...orders,data:orders.data?.items??null}} counts={orders.data?.counts} scope={branchScope} canTransact={canTransact} key={`OrdersView:${branchScope}:${noticeDestination?.recordId??''}`} initialOrderId={noticeDestination?.page==='Orders'&&noticeDestination.businessId===businessId&&noticeDestination.branchId===selectedBranch?noticeDestination.recordId:undefined} initialOrderStatus={noticeDestination?.page==='Orders'&&noticeDestination.businessId===businessId&&noticeDestination.branchId===selectedBranch?noticeDestination.recordStatus:undefined} branch={selectedBranch?branch:''}/>:null}

 {tab==='Menu'?<MenuView initialDraftKind={draftKind} onDraftOpened={()=>setDraftKind(undefined)} canTransact={canTransact} resource={catalogue} key={`MenuView:${branch}`} branch={selectedBranch?branch:''} canManage={canManage}/>:null}
 {tab==='Events'?<BusinessEvents remote={eventData} key={`Events:${branch}`} branch={selectedBranch?branch:''} resource={catalogue} slots={slots} ticketing={eventFocused} admissionAllowed={activeBranch} venue={eventFocused&&!referenceReview?(business.data?.location_deferred&&!business.data?.location_verified&&(!business.data?.registered_branch_id||business.data.registered_branch_id===selectedBranch)?undefined:selectedBranchData?.address):branchName} owner={isOwner} referenceReview={referenceReview} initialEventId={eventDestination?.branchId===selectedBranch?eventDestination.eventId:undefined} initialCreate={eventDestination?.branchId===selectedBranch&&eventDestination.create===true} canManage={canManage} canTransact={canTransact} financeReport={eventFocused&&canManage&&!finance.loading&&!finance.error?finance.data?.eventLedger:undefined} score={!overview.loading&&!overview.error?overview.data?.health_score:null} onPromo={eventFocused?mode=>{setPromoForm(mode==='add');chooseTab('Promo codes')}:undefined} onScan={id=>scanEvent(id,'Events')}/>:null}
 {tab==='Promo codes'&&<>{business.loading||branches.loading||catalogue.loading&&!workspaceResolved?<State loading label={tr('Loading content…')}/>:canManage&&eventFocused&&selectedBranch?<BusinessPromoCodes key={branch} branch={branch} events={catalogue.data??[]} referenceReview={referenceReview} focusForm={promoForm} onBack={()=>chooseTab('Events')}/>:<State error={tr('Promo codes are unavailable.')}/>}</>}
 {tab==='Services'?<ServicesView key={`ServicesView:${branch}`} branch={selectedBranch?branch:""} editable={canManage} businessName={businessName} onTab={chooseTab} onPrepareDraft={canManage&&!canTransact?kind=>{setDraftKind(kind);chooseTab('Menu');}:undefined}/>:null}
 {tab==='Services'&&canManage&&selectedBranch&&<section className="bookings-page v2-service-configuration">
  {selectedBranch&&catalogue.data&&<TableCalendar key={`TableCalendar:${branch}`} branch={branch} item={(catalogue.data as TableItem[]).find(i=>i.reservation_capacity)} refresh={()=>{catalogue.reload();slots.reload();}} hours={()=>chooseTab('Hours')}/>}
 <details className="reservation-card additional-availability">
  <summary>{tr("Additional availability & ticket inventory")}</summary>
  <State loading={catalogue.loading} error={catalogue.error} retry={catalogue.reload}>
   {catalogue.data&&<SlotEditor canTransact={canTransact} branch={branch} items={catalogue.data} reloadItems={catalogue.reload} refresh={slots.reload}/>}
   <SlotControls canTransact={canTransact} branch={branch} slots={(slots.data??[]).filter(s=>!(s as MerchantRow & {generated?:boolean}).generated)} items={catalogue.data??[]} reload={slots.reload}/>
  </State>
 </details>
 </section>}


 {tab==='Finance'&&canManage&&<Payouts key={`Payouts:${root}:${canTransact}`} root={root} canWithdraw={canTransact} owner={isOwner} finance={finance} eventFocused={eventFocused} referenceReview={referenceReview} score={!overview.loading&&!overview.error?overview.data?.health_score:null} onBank={()=>chooseTab('Payout account')}/>}
 {tab==='Verification'&&business.data&&<section className="faji-stack">{isOwner?<ApplicationRecovery key={businessId} business={business.data} onEdit={editApplication} onSubmitted={()=>{business.reload();chooseTab('Notifications')}}/>:<p>{businessName} · {business.data.status}</p>}</section>}
 {['Location','Profile','Gallery','Hours'].includes(tab)&&canManage&&(!selectedBranch?<p>{tr("Choose an active branch in Manage branches.")}</p>:tab==='Hours'?<OpeningHours key={`OpeningHours:${branch}`} branch={branch}/>:<VenueSettings key={branch+tab} branch={branch} page={tab} ticketing={ticketOnly} allowManualLocation={v2Setup&&business.data?.location_deferred===true}/>)}
 {tab==='Staff'&&canManage&&(referenceReview?<ReferenceTeam key={root} root={root} owner={isOwner} activity={()=>chooseTab('Activity log')}/>:<Staff key={`Staff:${root}`} root={root} owner={isOwner} approved={business.data?.status==='approved'} branches={branches.data??[]} activity={()=>chooseTab('Activity log')}/>)}
 {tab==='Packages'&&canManage&&selectedBranch?<State loading={catalogue.loading} error={catalogue.error} retry={catalogue.reload}>{catalogue.data?.some(item=>item.kind==='event'||item.kind==='package')?<ExperienceEditor branch={branch} items={catalogue.data} canTransact={canTransact}/>:<article className="brand-panel"><h2>{tr("No experiences yet")}</h2><p>{tr("Add an event or package to your menu first.")}</p><button className="venue-save" onClick={()=>chooseTab('Menu')}>{tr("Open menu")}</button></article>}</State>:null}

 {tab==='Reports'&&canManage?<Reports key={root} root={root}/>:null}

 {!canManage&&['Profile','Staff','Hours','Packages','Finance','Reports','Location'].includes(tab)?<State error="This operation requires owner or manager access."/>:null}
 </>}
 </div>
 </div>;
}
function MutationForm({title,children,submit,disabled}:{title:string;children:React.ReactNode;submit:(form:FormData)=>Promise<unknown>;disabled:boolean}){
  const { tr } = useBusinessLanguage();
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');return <form className="faji-card mt-6" onSubmit={async event=>{event.preventDefault();if(busy||disabled)return;setBusy(true);setMessage('');const data=new FormData(event.currentTarget);try{await submit(data);setMessage('Saved by the server.');}catch(e){setMessage(e instanceof Error?e.message:'Unable to save.');}finally{setBusy(false);}}}><h2>{tr(title)}</h2>{children}<button className="faji-primary" disabled={busy||disabled}>{busy?tr("Saving…"):tr("Save changes")}</button>{message&&<p role="status">{tr(message)}</p>}</form>;
}


function SlotEditor({branch,items,reloadItems,refresh,canTransact}:{
 canTransact:boolean;branch:string;items:TableItem[];reloadItems:()=>void;refresh:()=>void;
}){
  const { tr } = useBusinessLanguage();
 const [query,setQuery]=useState('');
 const [selected,setSelected]=useState('');
 const [creating,setCreating]=useState(false);
 const eligible=items.filter(item=>(!canTransact||item.published)&&!item.reservation_capacity&&(item.kind==='service'||item.kind==='package'));
 const matches=eligible.filter(item=>item.name?.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
 const catalogueId=matches.some(item=>item.id===selected)?selected:'';

 return <>
  <MutationForm title={tr("One-off service or package")} submit={async form=>{
   const start=new Date(String(form.get('start'))+'+01:00');
   const end=new Date(String(form.get('end'))+'+01:00');
   if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start){
    throw new Error('Enter an end time after the start time.');
   }
   if(start.getTime()<=Date.now())throw new Error('Choose a start time in the future.');
   await platform(`${branch}/availability`,{
    catalogueId,startsAt:start.toISOString(),endsAt:end.toISOString(),capacity:Number(form.get('capacity')),
   });
   refresh();
  }} disabled={!catalogueId}>
   <label>{tr("Search or enter an item name")}<input type="search" maxLength={160} value={query} onChange={event=>setQuery(event.target.value)}/></label>
   {matches.length>0
    ?<label>{tr(canTransact?"Published service or package":"Service or package")}<select aria-label={tr(canTransact?"Published service or package":"Service or package")} value={catalogueId} onChange={event=>setSelected(event.target.value)}>
     <option value="">{tr("Select item")}</option>
     {matches.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}
    </select></label>
    :<p role="status">{eligible.length?tr(canTransact?"No published items match your search.":"No items match your search."):tr(canTransact?"This branch has no published services or packages yet.":"No services or packages yet.")}</p>}
   <button type="button" className="faji-outline" onClick={()=>setCreating(true)}>{tr("Create a service or package")}</button>
   <label>{tr("Start (Lagos time)")}<input type="datetime-local" name="start" required/></label>
   <label>{tr("End (Lagos time)")}<input type="datetime-local" name="end" required/></label>
   <label>{tr("Capacity")}<input type="number" min={1} max={1000000} name="capacity" required/></label>
  </MutationForm>
  {creating&&<MenuSheet branch={branch} item={null} items={items} canTransact={canTransact}
   availabilityName={query.trim()} onClose={()=>setCreating(false)} reload={(_,id)=>{
    setQuery('');
    setSelected(id);
    reloadItems();
   }}/>}
 </>;
}
