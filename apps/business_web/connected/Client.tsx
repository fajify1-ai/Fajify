"use client";
import {useWorkspace,useScoped} from './workspace';
import {Portfolio,BranchPicker,Store} from './Portfolio';
import {MyAccount,PersonalProfile} from './MyAccount';
import './workspace.css';
import './reservations.css';
import {VenueSettings} from './VenueSettings';
import {OpeningHours} from './OpeningHours';
import {Payouts,type Finance} from './Payouts';
import {useEffect,useState} from 'react';
import {Action,platform,useResource} from '@faji/web-ui/client';
import {BusinessState as State} from './BusinessLoading';
import type {BusinessOverview,Identity,MerchantRow} from '@faji/web-ui/types';
import Overview from './Overview';
import OrdersView from './OrdersView';
import MenuView from './MenuView';
import ServicesView from './ServicesView';
import ReservationsView from './ReservationsView';
import NavIcon from './NavIcon';
import FajifyLogo from '../webapp/components/FajifyLogo';
import {BusinessOptions} from './BusinessOptions';
import DraftOnboarding from './DraftOnboarding';
import type {BusinessSubmission} from '../webapp/screens/BusinessOnboardingScreen';
import {journey} from './journeys';
import {verificationUploadPayload} from './verificationUpload';
import {AccountVerification,ApplicationRecovery} from './ApplicationRecovery';
import BusinessNotifications,{NotificationBell,useUnreadNotifications,type BusinessNotice} from './BusinessNotifications';
import {ExperienceSettings as ExperienceEditor,SlotControls,Reports,MerchantTools} from './Features';

type Tab='My account'|'Identity verification'|'Personal profile'|'Business Management'|'Switch business'|'Select branch'|'Add branch'|'Home'|'Reservations'|'Orders'|'Menu'|'Services'|'Settings'|'Finance'|'Location'|'Branches'|'Profile'|'Gallery'|'Staff'|'Hours'|'Packages'|'Reports'|'Notifications'|'Support'|'QR'|'Verification';
export default function BusinessClient({identity:initial,experienceHref,initialTab='Home'}:{identity:Identity;experienceHref?:string;initialTab?:Tab}){
 const {identity,memberships,businessId,setBusinessId,branches,selectedBranch,available,setBranchId,version,light,theme}=useWorkspace(initial);
 const notificationCount=useUnreadNotifications(identity.subject);
 const kyc=useResource<{data:{status:'unverified'|'pending'|'verified'|'rejected';rejection_reason:string|null}}>('business/onboarding/account/kyc');
 const [tab,setTab]=useState<Tab>(initialTab),[register,setRegister]=useState(false),[submitting,setSubmitting]=useState(false);
 const business=useScoped<MerchantRow>(businessId?`business/onboarding/${businessId}/workspace`:null,version);
 const selectedBranchData=branches.data?.find(value=>value.id===selectedBranch);
 const businessName=business.data?.display_name??(business.error?'Business unavailable':'Loading…');
 const root=`businesses/${businessId}`,branch=`${root}/branches/${selectedBranch}`;
 const member=memberships.find(value=>value.resourceId===businessId),canManage=member?.role==='owner'||member?.role==='manager',isOwner=member?.role==='owner';
 const overview=useScoped<BusinessOverview>(businessId&&canManage?`${root}/overview`:null);
 const finance=useScoped<Finance>(businessId&&canManage&&business.data?.status==='approved'?`${root}/finance`:null);
 const canTransact=business.data?.status==='approved';
 const catalogue=useScoped<MerchantRow[]>(selectedBranch?`${branch}/catalogue`:null);
 const reservations=useScoped<MerchantRow[]>(selectedBranch&&canTransact?`${branch}/reservations`:null),orders=useScoped<MerchantRow[]>(selectedBranch?`${branch}/orders`:null),slots=useScoped<MerchantRow[]>(selectedBranch?`${branch}/availability`:null);
 const [correction,setCorrection]=useState<string|null>(null);
 useEffect(()=>{
  const restore=()=>{
   if(location.hash==='#business-management'){setTab('Business Management');history.replaceState(null,'',location.pathname+location.search);}
   const target=location.hash.match(/^#onboarding\/([a-f0-9-]{36})$/i)?.[1]??null;
   setCorrection(target);
   setRegister(location.hash==='#onboarding'||target!==null);
   const notificationTarget=location.hash.match(/^#notifications\/([a-f0-9-]{36})$/i)?.[1];
   if(notificationTarget){if(initial.memberships?.some(value=>value.resourceId===notificationTarget))setBusinessId(notificationTarget);setBranchId('');setTab('Notifications');history.replaceState(null,'',location.pathname+location.search);}
  };
  window.addEventListener('hashchange',restore);
  restore();
  return()=>window.removeEventListener('hashchange',restore);
 },[initial.memberships]);
 const editApplication=(id:string)=>{location.hash=`#onboarding/${id}`;};
 const closeRegistration=()=>{location.hash='';setRegister(false);setCorrection(null);};
 const [requestError,setRequestError]=useState('');
 const chooseTab=(value:Tab)=>{setTab(value);if(value==='Finance')finance.reload();if(value==='Menu')catalogue.reload();window.scrollTo(0,0);if(value==='Notifications')void notificationCount.refresh();if(value==='Home'){overview.reload();finance.reload();slots.reload();}};
 const reviewNotification=(row:BusinessNotice)=>{
  if(row.businessId&&!memberships.some(value=>value.resourceId===row.businessId)){chooseTab('Business Management');return;}
  if(row.businessId){setBusinessId(row.businessId);setBranchId('');}
  chooseTab(row.kind==='account_verification'?'Identity verification':row.kind==='location'?'Location':'Verification');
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
   if(correction)await platform(`business/onboarding/${correction}/resubmit`,{draftRevision:draft?.draftRevision});
   location.hash=`#notifications/${application}`;window.location.reload();
  }catch(e){setRequestError(e instanceof Error?e.message:'Application or evidence upload unavailable. Retry submission or complete the evidence in Verification.');}finally{setSubmitting(false);}
 }
 if(register)return <div className="connected"><DraftOnboarding application={correction??undefined} submitting={submitting} onComplete={apply} onBack={closeRegistration}/>{requestError&&<p role="alert" className="connection-state">{requestError} You can retry or return to Verification to complete any saved application.</p>}</div>;
 const special=['Support','Settings','My account','Identity verification','Personal profile','Business Management','Switch business','Select branch','Add branch'].includes(tab);
 const detail=!!memberships.length&&['Profile','Gallery','Location','Hours','Finance','Verification'].includes(tab);
 const titles:Partial<Record<Tab,string>>={Profile:'Business Profile',Gallery:'Photos & Gallery',Location:'Location & Contact',Hours:'Opening Hours',Finance:'Payouts & Bank',Verification:'Business verification'};
 const dashboard=detail||special||['Home','Reservations','Orders','Menu','Services','Notifications'].includes(tab);
 const home=dashboard||!memberships.length||tab==='Verification';
 return <div data-theme={light?'light':'dark'} className={`connected merchant-shell${home?' merchant-home':''}${dashboard&&memberships.length?' merchant-dashboard':''}`}><header className="merchant-topbar">
 {memberships.length?<>
  <div className="merchant-identity">
   <button className="merchant-avatar" aria-label="My account" onClick={()=>chooseTab("My account")}>{business.data?.display_name?.trim().charAt(0).toUpperCase()||<Store/>}</button>
   <div className="merchant-identity-controls">
    {memberships.length>1?<button className="workspace-name" aria-label="Switch business" onClick={()=>chooseTab('Switch business')}>{businessName} ﹀</button>:<strong className="workspace-name">{businessName}</strong>}
    <span className={`merchant-branch-status${selectedBranchData?.active===true&&business.data?.status==='approved'?' is-active':''}`}><span aria-hidden="true" className="merchant-status-dot"/>{business.loading||branches.loading?'Checking status…':business.data?.status==='pending'?'Under review':business.data?.status==='rejected'?'Verification rejected':selectedBranchData?.active===true?'Active branch':selectedBranchData?.active===false?'Inactive branch':branches.error?'Branch status unavailable':'No branch selected'}</span>
   </div>
  </div>
  <div className="merchant-topbar-actions">
   <NotificationBell unread={notificationCount.unread} onOpen={()=>chooseTab('Notifications')}/>
   <button className="merchant-icon-button" aria-label="Business Management" onClick={()=>chooseTab('Business Management')}><Store/></button>
  </div>
  {available.length>1&&<button className="workspace-location" aria-label="Select branch" onClick={()=>chooseTab('Select branch')}>{selectedBranchData?.name}<span>⌄</span></button>}
 </>:<><FajifyLogo suffix="Business"/><button className="merchant-icon-button" aria-label="Business Management" onClick={()=>chooseTab("Business Management")}><Store/></button>{experienceHref&&<a className="faji-outline" href={experienceHref}>All experiences</a>}<div className="merchant-topbar-actions"><NotificationBell unread={notificationCount.unread} onOpen={()=>chooseTab('Notifications')}/><button className="workspace-name" onClick={()=>chooseTab('My account')}>My account</button></div></>}
 </header>
 <div className={detail?"content venue-settings":"content"} key={special&&tab!=='Settings'?tab:businessId+':'+selectedBranch+':'+member?.role}><State error={memberships.length?business.error||branches.error:''} loading={Boolean(tab!=='Home'&&memberships.length&&(business.loading||branches.loading))} retry={()=>{business.reload();branches.reload();}}/>
 <nav className="merchant-nav" aria-label="Merchant navigation">{(['Home','Reservations','Orders','Menu','Services'] as Tab[]).map(value=><button key={value} aria-current={tab===value?'page':undefined} onClick={()=>chooseTab(value)}><NavIcon id={value==='Home'?'overview':value==='Reservations'?'tab2':value==='Orders'?'tab3':value==='Menu'?'tab4':'services'} active={tab===value} color={tab===value?'#D92D27':'#777'}/>{value}</button>)}</nav>
 <div className="merchant-page-heading"><div>{detail&&<small className="venue-title">{businessName}</small>}<h1>{(special||detail)&&<button className="workspace-back" aria-label="Back" onClick={()=>chooseTab(detail?'Settings':tab==='Settings'?'Business Management':['Identity verification','Personal profile','Support'].includes(tab)?'My account':'Home')}>←</button>}{tab==='Support'?'Help & Support':tab==='Settings'?'Business settings':tab==='Home'?'Dashboard':titles[tab]??tab}</h1>{tab==='Services'&&<p>Choose which fajify tools your business uses</p>}{tab==='Menu'&&<p>Manage availability and pricing</p>}{tab==='Orders'&&<p>Track every order from new to completed</p>}{tab==='Reservations'&&<p>Review and manage guest bookings</p>}{tab==='Home'&&<p>{new Intl.DateTimeFormat('en-NG',{weekday:'long',day:'numeric',month:'long'}).format(new Date())}</p>}</div></div>

 {tab==='Notifications'&&<BusinessNotifications key={identity.subject} onRead={()=>void notificationCount.refresh()} onReview={reviewNotification}/>}
 {tab==='Settings'&&business.data&&member&&<BusinessOptions key={businessId} id={businessId} name={businessName} owner={isOwner} manage={canManage} branch={!!selectedBranch} open={chooseTab}/>}
 {tab==='My account'&&<MyAccount support={()=>chooseTab('Support')} light={light} theme={theme} unified={!!experienceHref} profile={()=>chooseTab('Personal profile')} verify={()=>chooseTab('Identity verification')}/>}
 {tab==='Support'&&<section className="workspace-list account-help">
  <article><h2>Frequently asked questions</h2>
   <details><summary>How do I verify my business?</summary><p>Open Business Management, tap the three dots beside your business and choose Business verification. If rejected, review the feedback, edit your application and resubmit.</p></details>
   <details><summary>Where can I update my personal details?</summary><p>Go to My account for Personal profile, Identity verification and Account security.</p></details>
   <details><summary>Who can see my support requests?</summary><p>Requests are shared with owners and managers of the selected business and platform support. Keep passwords, verification codes and bank details out of messages.</p></details>
  </article>
  {canManage&&businessId?<div key={root}><h2>Support requests · {businessName}</h2><MerchantTools root={root} tab="Support"/></div>:<article><p>Business support requests are available to owners and managers. Select a business you manage to view its requests.</p></article>}
 </section>}
 {tab==='Personal profile'&&<PersonalProfile/>}
 {tab==='Identity verification'&&<AccountVerification onSubmitted={()=>{kyc.reload();void notificationCount.refresh()}}/>}
 {(tab==='Business Management'||tab==='Switch business')&&<Portfolio key={tab+JSON.stringify(memberships)} members={memberships} version={version} current={businessId} switching={tab==='Switch business'} register={()=>{if(['pending','verified'].includes(kyc.data?.data.status??'')){location.hash='#onboarding';setRegister(true)}else chooseTab('Identity verification')}} open={(id,page)=>{setBusinessId(id);setBranchId('');chooseTab(page)}}/>}
 {tab==='Select branch'&&<BranchPicker key={businessId} rows={available} current={selectedBranch} select={id=>{setBranchId(id);chooseTab('Home')}} manage={()=>chooseTab('Branches')}/>}
 {tab==='Add branch'&&canManage&&<BranchEditor key={root} root={root} refresh={id=>{branches.reload();setBranchId(id);chooseTab('Location')}}/>}
 {special?null:!memberships.length?(tab==='Notifications'?null:tab==='Verification'?<section className="business-workspace-setup"><AccountVerification onSubmitted={()=>{kyc.reload();void notificationCount.refresh();}}/><ApplicationRecovery onEdit={editApplication} onSubmitted={id=>{setBusinessId(id);setBranchId('');business.reload();kyc.reload();chooseTab('Notifications');}}/><button className="faji-primary" disabled={!['pending','verified'].includes(kyc.data?.data.status??'')} onClick={()=>{location.hash='#onboarding';setRegister(true);}}>Register your business</button></section>:tab==='Home'?<section className="business-workspace-setup"><h2>Welcome to your Business workspace</h2><p>Your Business dashboard is ready. Complete account verification and add your business details to activate business-specific tools. Publishing and transactions remain restricted until the required checks pass.</p><button className="faji-primary" onClick={()=>chooseTab('Verification')}>Continue business setup</button></section>:<section className="business-workspace-setup"><h2>Finish business setup to use {tab.toLowerCase()}</h2><p>This section becomes available after you add a business to your workspace. Your account and Business dashboard remain accessible while you complete verification.</p><button className="faji-primary" onClick={()=>chooseTab('Verification')}>Continue business setup</button></section>):<>
 {tab==='Home'?<Overview overview={overview} finance={finance} businessStatus={business.data?.status} businessStatusLoading={business.loading} workspaceLoading={business.loading||branches.loading} slots={slots} reservations={reservations} orders={orders} onTab={chooseTab}/>:null}
 {tab==='Reservations'?(canTransact?<ReservationsView key={branch} reservations={reservations} slots={slots} catalogue={catalogue.data??[]} branch={selectedBranch?branch:''} onCheckIn={()=>chooseTab('QR')}/>:<p role="status">Reservations are available after business approval.</p>):null}
 {tab==='Orders'?<OrdersView catalogue={catalogue.data??[]} resource={orders} canTransact={canTransact} key={branch} branch={selectedBranch?branch:''}/>:null}
 {tab==='Reservations'&&canManage&&selectedBranch?<details className="reservation-card"><summary>Manage availability</summary><SlotEditor branch={branch} items={catalogue.data??[]} refresh={slots.reload}/><SlotControls canTransact={canTransact} branch={branch} slots={slots.data??[]} items={catalogue.data??[]} reload={slots.reload}/></details>:null}
 {tab==='Menu'?<MenuView canTransact={canTransact} resource={catalogue} key={branch} branch={selectedBranch?branch:''} canManage={canManage}/>:null}
 {tab==='Services'?<ServicesView key={branch} branch={selectedBranch?branch:""} editable={canManage&&canTransact} businessName={businessName} onTab={chooseTab} signInHref={experienceHref?'/business/login':'/login'}/>:null}

 {tab==='Finance'&&canManage&&canTransact&&<Payouts key={root} root={root} owner={isOwner} finance={finance}/>}
 {tab==='Finance'&&business.data?.status!=='approved'?<section className="faji-card"><h2>Financial activity</h2><p>Financial actions are unavailable until this business is verified and approved for listing. The dashboard and setup tools remain available.</p></section>:null}
 {tab==='Verification'&&business.data&&<section className="faji-stack">{isOwner?<ApplicationRecovery key={businessId} business={business.data} onEdit={editApplication} onSubmitted={()=>{business.reload();chooseTab('Notifications')}}/>:<p>{businessName} · {business.data.status}</p>}</section>}
 {['Location','Profile','Gallery','Hours'].includes(tab)&&canManage&&(!selectedBranch?<p>Choose an active branch in Manage branches.</p>:tab==='Hours'?<OpeningHours key={branch} branch={branch}/>:<VenueSettings key={branch+tab} branch={branch} page={tab}/>)}
 {tab==='Branches'?<><div className="faji-grid">{branches.data?.filter(b=>b.business_id===businessId&&(canManage||b.active)).map(value=><article className="faji-card" key={value.id}><h2>{value.name}</h2><p>{value.address}</p><p>{value.active?'Active':'Inactive'}</p>{canManage&&<details className="mt-4"><summary>Edit branch</summary><MutationForm title="Branch contact" submit={async form=>{await platform(`${root}/branches/${value.id}`,{name:String(form.get('name')),contactEmail:String(form.get('email'))},'PATCH');branches.reload();}}><label>Branch display name<input name="name" required minLength={2} maxLength={120} defaultValue={value.name}/></label><label>Branch contact email<input name="email" type="email" required defaultValue={value.contact_email}/></label></MutationForm></details>}{canManage&&<Action label={value.active?'Deactivate':'Activate'} run={()=>platform(`${root}/branches/${value.id}`,{active:!value.active},'PATCH')} onSuccess={branches.reload}/>}</article>)}</div>{canManage&&<BranchEditor key={root} root={root} refresh={id=>{branches.reload();setBranchId(id);chooseTab("Location")}}/>}</>:null}
 {tab==='Packages'&&canManage&&selectedBranch?<ExperienceEditor branch={branch} items={catalogue.data??[]}/>:null}
 {tab==='QR'&&selectedBranch?<TicketRedemption branch={branch}/>:null}
 {tab==='Reports'&&canManage?<Reports key={root} root={root}/>:null}

 {!canManage&&['Profile','Staff','Hours','Packages','Finance','Reports','Location'].includes(tab)?<State error="This operation requires owner or manager access."/>:null}
 </>}
 </div>
 </div>;
}
function MutationForm({title,children,submit}:{title:string;children:React.ReactNode;submit:(form:FormData)=>Promise<unknown>}){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');return <form className="faji-card mt-6" onSubmit={async event=>{event.preventDefault();setBusy(true);setMessage('');const data=new FormData(event.currentTarget);try{await submit(data);setMessage('Saved by the server.');}catch(e){setMessage(e instanceof Error?e.message:'Unable to save.');}finally{setBusy(false);}}}><h2>{title}</h2>{children}<button className="faji-primary" disabled={busy}>{busy?'Saving…':'Save changes'}</button>{message&&<p role="status">{message}</p>}</form>;
}

function BranchEditor({root,refresh}:{root:string;refresh:(id:string)=>void}){return <MutationForm title="Add branch" submit={async form=>{const created=await platform<MerchantRow>(`${root}/branches`,{name:String(form.get('name')),address:String(form.get('address')),contactEmail:String(form.get('email')),timezone:'Africa/Lagos'});refresh(created.id);}}><label>Branch name<input required name="name" minLength={2} maxLength={120}/></label><label>Address<input name="address" required maxLength={2000}/></label><label>Contact email<input type="email" name="email" required/></label></MutationForm>;}
function SlotEditor({branch,items,refresh}:{branch:string;items:MerchantRow[];refresh:()=>void}){return <MutationForm title="Schedule capacity" submit={async form=>{await platform(`${branch}/availability`,{catalogueId:String(form.get('catalogueId')),startsAt:new Date(String(form.get('start'))+'+01:00').toISOString(),endsAt:new Date(String(form.get('end'))+'+01:00').toISOString(),capacity:Number(form.get('capacity'))});refresh();}}><label>Catalogue item<select name="catalogueId" required><option value="">Select item</option>{items.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}</select></label><label>Start (Lagos time)<input type="datetime-local" name="start" required/></label><label>End (Lagos time)<input type="datetime-local" name="end" required/></label><label>Capacity<input type="number" min={1} max={1000000} name="capacity" required/></label></MutationForm>;}
function TicketRedemption({branch}:{branch:string}){return <MutationForm title="Redeem ticket" submit={form=>platform(`${branch}/tickets/redemption`,{token:String(form.get('token'))})}><label>Server-issued ticket token<input name="token" required maxLength={300} autoComplete="off"/></label><p className="faji-muted">Redemption is confirmed only by the backend. Camera scanning is not implemented.</p></MutationForm>;}
