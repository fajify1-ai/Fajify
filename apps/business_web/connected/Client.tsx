"use client";
import {useWorkspace,useScoped} from './workspace';
import {Portfolio,BranchPicker,Store} from './Portfolio';
import {MyAccount,PersonalProfile} from './MyAccount';
import './workspace.css';
import './reservations.css';
import {BranchLocation} from './BranchLocation';
import {useEffect,useState} from 'react';
import {Action,money,platform,useResource} from '@faji/web-ui/client';
import {BusinessState as State} from './BusinessLoading';
import type {BusinessOverview,Identity,MerchantRow} from '@faji/web-ui/types';
import Overview from './Overview';
import OrdersView from './OrdersView';
import MenuView from './MenuView';
import ServicesView from './ServicesView';
import ReservationsView from './ReservationsView';
import NavIcon from './NavIcon';
import BusinessSettings from '../webapp/components/BusinessSettings';
import HelpSupport from '../webapp/components/HelpSupport';
import FajifyLogo from '../webapp/components/FajifyLogo';
import {SignOut} from '@faji/web-auth/form';
import DraftOnboarding from './DraftOnboarding';
import type {BusinessSubmission} from '../webapp/screens/BusinessOnboardingScreen';
import {journey} from './journeys';
import {verificationUploadPayload} from './verificationUpload';
import {AccountVerification,ApplicationRecovery} from './ApplicationRecovery';
import BusinessNotifications,{NotificationBell,useUnreadNotifications,type BusinessNotice} from './BusinessNotifications';
import {MultiHours as HoursEditor,PublicProfile as PublicProfileEditor,ExperienceSettings as ExperienceEditor,SlotControls,Reports,MerchantTools} from './Features';

type Tab='My account'|'Identity verification'|'Personal profile'|'Business Management'|'Switch business'|'Select branch'|'Add branch'|'Home'|'Reservations'|'Orders'|'Menu'|'Services'|'Settings'|'Finance'|'Location'|'Branches'|'Profile'|'Staff'|'Hours'|'Packages'|'Reports'|'Notifications'|'Support'|'QR'|'Verification';
type Finance={payableMinor:string;recoveryDebtMinor:string;payments:{id:string;amount_minor:string;status:string;merchant_minor:string|null}[];batches:{id:string;state:string;amount_minor:string}[]};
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
 const chooseTab=(value:Tab)=>{setTab(value);if(value==='Menu')catalogue.reload();window.scrollTo(0,0);if(value==='Notifications')void notificationCount.refresh();if(value==='Home'){overview.reload();finance.reload();slots.reload();}};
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
 const palette=light?{bg:'#f6f6f8',surface:'#fff',ink:'#191919',muted:'#595961',border:'#dddde3',accent:'#FA3F38'}:{bg:'#0B0B0B',surface:'#191919',ink:'#F5F5F5',muted:'#A3A3A3',border:'#303030',accent:'#FA3F38'};
 if(tab==='Support')return <BusinessSettings businessName={businessName} palette={palette} detailTitle='Help & Support' onBack={()=>chooseTab('Settings')} onSelect={()=>{}}><HelpSupport palette={{surface:'#191919',ink:'#F5F5F5',muted:'#A3A3A3',border:'#303030'}}>{canManage&&businessId?<div className='connected merchant-home'><MerchantTools key={root} root={root} tab='Support'/></div>:null}</HelpSupport></BusinessSettings>;
 if(tab==='Settings'&&canManage)return <BusinessSettings businessName={business.data?.display_name??(business.error?'Business unavailable':'Loading…')} palette={palette} onBack={()=>chooseTab('Business Management')} footer={<SignOut signInHref={experienceHref?'/business/login':'/login'}/>} extraItems={['Branches','Packages','Reports','Notifications','Verification','Account security']} onSelect={item=>{if(item==='Account security'){location.assign(experienceHref?'/account-security?experience=business':'/account-security');return;}const map:Record<string,Tab>={'Payouts & Bank':'Finance','Business Profile':'Profile','Photos & Gallery':'Menu','Opening Hours':'Hours','Location & Contact':'Location','Staff & Access':'Staff','Help & Support':'Support',Branches:'Branches',Packages:'Packages',Reports:'Reports',Notifications:'Notifications',Support:'Support',Verification:'Verification'};chooseTab(map[item]??'Home');}}/>;
 const special=['My account','Identity verification','Personal profile','Business Management','Switch business','Select branch','Add branch'].includes(tab);
 const dashboard=special||['Home','Reservations','Orders','Menu','Services','Notifications'].includes(tab);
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
 </>:<><FajifyLogo suffix="Business"/>{experienceHref&&<a className="faji-outline" href={experienceHref}>All experiences</a>}<div className="merchant-topbar-actions"><NotificationBell unread={notificationCount.unread} onOpen={()=>chooseTab('Notifications')}/><button className="workspace-name" onClick={()=>chooseTab('My account')}>My account</button></div></>}
 </header>
 <div className="content" key={special?tab:businessId+':'+selectedBranch+':'+member?.role}><State error={memberships.length?business.error||branches.error:''} loading={Boolean(tab!=='Home'&&memberships.length&&(business.loading||branches.loading))} retry={()=>{business.reload();branches.reload();}}/>
 <nav className="merchant-nav" aria-label="Merchant navigation">{(['Home','Reservations','Orders','Menu','Services'] as Tab[]).map(value=><button key={value} aria-current={tab===value?'page':undefined} onClick={()=>chooseTab(value)}><NavIcon id={value==='Home'?'overview':value==='Reservations'?'tab2':value==='Orders'?'tab3':value==='Menu'?'tab4':'services'} active={tab===value} color={tab===value?'#D92D27':'#777'}/>{value}</button>)}</nav>
 <div className="merchant-page-heading"><div><h1>{special&&<button className="workspace-back" aria-label="Back" onClick={()=>chooseTab(['Identity verification','Personal profile'].includes(tab)?'My account':'Home')}>←</button>}{tab==='Home'?'Dashboard':tab}</h1>{tab==='Services'&&<p>Choose which fajify tools your business uses</p>}{tab==='Menu'&&<p>Manage availability and pricing</p>}{tab==='Orders'&&<p>Track every order from new to completed</p>}{tab==='Reservations'&&<p>Review and manage guest bookings</p>}{tab==='Home'&&<p>{new Intl.DateTimeFormat('en-NG',{weekday:'long',day:'numeric',month:'long'}).format(new Date())}</p>}</div></div>

 {tab==='Notifications'&&<BusinessNotifications key={identity.subject} onRead={()=>void notificationCount.refresh()} onReview={reviewNotification}/>}
 {tab==='My account'&&<MyAccount light={light} theme={theme} unified={!!experienceHref} profile={()=>chooseTab('Personal profile')} verify={()=>chooseTab('Identity verification')}/>}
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

 {tab==='Finance'&&business.data?.status==='approved'?<FinanceView data={finance.data} error={finance.error} loading={finance.loading} refresh={finance.reload}/>:null}
 {tab==='Finance'&&business.data?.status!=='approved'?<section className="faji-card"><h2>Financial activity</h2><p>Financial actions are unavailable until this business is verified and approved for listing. The dashboard and setup tools remain available.</p></section>:null}
 {tab==='Verification'&&business.data&&<section className="faji-stack">{isOwner?<ApplicationRecovery key={businessId} business={business.data} onEdit={editApplication} onSubmitted={()=>{business.reload();chooseTab('Notifications')}}/>:<p>{businessName} · {business.data.status}</p>}</section>}
 {tab==='Location'&&canManage?<section className="faji-stack">{available.length>1&&<label>Select branch<select value={selectedBranch} onChange={event=>setBranchId(event.target.value)}>{available.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}{selectedBranch&&<BranchLocation key={branch} branch={branch}/>}</section>:null}
 {tab==='Branches'?<><div className="faji-grid">{branches.data?.filter(b=>b.business_id===businessId&&(canManage||b.active)).map(value=><article className="faji-card" key={value.id}><h2>{value.name}</h2><p>{value.address}</p><p>{value.active?'Active':'Inactive'}</p>{canManage&&<details className="mt-4"><summary>Edit branch</summary><MutationForm title="Branch contact" submit={async form=>{await platform(`${root}/branches/${value.id}`,{name:String(form.get('name')),contactEmail:String(form.get('email'))},'PATCH');branches.reload();}}><label>Branch display name<input name="name" required minLength={2} maxLength={120} defaultValue={value.name}/></label><label>Branch contact email<input name="email" type="email" required defaultValue={value.contact_email}/></label></MutationForm></details>}{canManage&&<Action label={value.active?'Deactivate':'Activate'} run={()=>platform(`${root}/branches/${value.id}`,{active:!value.active},'PATCH')} onSuccess={branches.reload}/>}</article>)}</div>{canManage&&<BranchEditor key={root} root={root} refresh={id=>{branches.reload();setBranchId(id);chooseTab("Location")}}/>}</>:null}
 {tab==='Profile'&&canManage&&selectedBranch?<PublicProfileEditor branch={branch}/>:null}
 {tab==='Staff'&&canManage&&selectedBranch?<StaffView root={root} branchId={selectedBranch} isOwner={isOwner}/>:null}
 {tab==='Hours'&&canManage&&selectedBranch?<HoursEditor branch={branch}/>:null}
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
function StaffView({root,branchId,isOwner}:{root:string;branchId:string;isOwner:boolean}){const staff=useResource<MerchantRow[]>(`${root}/staff`);return <><State loading={staff.loading} error={staff.error} empty={staff.data?.length===0} retry={staff.reload}>{staff.data?.map((member,index)=><article className="faji-card" key={`${member.identity_subject}-${index}`}><p>{member.identity_subject} · {member.role}</p><p>Scope: {member.resource_type} {member.resource_id}</p>{isOwner&&member.role!=='owner'&&<Action label="Revoke access" run={()=>platform(`${root}/staff/revocations`,{subject:member.identity_subject,role:member.role,...(member.role==='staff'?{branchId:member.resource_id}: {})})} onSuccess={staff.reload}/>}</article>)}</State>{isOwner&&<MutationForm title="Grant staff access" submit={async form=>{const role=String(form.get('role'));await platform(`${root}/staff/grants`,{subject:String(form.get('subject')),role,...(role==='staff'?{branchId}:{})});staff.reload();}}><label>Existing account subject<input name="subject" required maxLength={255}/></label><label>Role<select name="role"><option value="staff">Branch staff</option><option value="manager">Business manager</option></select></label><p className="faji-muted">Only an owner may grant access. The target must be an existing active identity; this does not send an invitation.</p></MutationForm>}</>;}
function FinanceView({data,error,loading,refresh}:{data:Finance|null;error:string;loading:boolean;refresh:()=>void}){return <State variant="grid" loading={loading} error={error} retry={refresh}>{data&&<><div className="faji-grid"><article className="faji-card"><h2>Payable balance</h2><p className="faji-price text-3xl">{money(data.payableMinor)}</p></article><article className="faji-card"><h2>Recovery debt</h2><p>{money(data.recoveryDebtMinor)}</p></article></div><a className="faji-outline" href="/business/demo-payout">Explore demo payout · no real money</a><h2 className="mt-8">Transactions</h2>{data.payments.map(payment=><article className="faji-card" key={payment.id}><p>{payment.id} · {payment.status}</p><p>{money(payment.amount_minor)} · Merchant amount {payment.merchant_minor?money(payment.merchant_minor):'Not finalized'}</p></article>)}<h2 className="mt-8">Settlement visibility</h2>{data.batches.map(batch=><p className="faji-card" key={batch.id}>{batch.id} · {batch.state} · {money(batch.amount_minor)}</p>)}<p className="connection-state">Withdrawals cannot be initiated here yet. Approved settlement activity appears above.</p></>}</State>;}
function TicketRedemption({branch}:{branch:string}){return <MutationForm title="Redeem ticket" submit={form=>platform(`${branch}/tickets/redemption`,{token:String(form.get('token'))})}><label>Server-issued ticket token<input name="token" required maxLength={300} autoComplete="off"/></label><p className="faji-muted">Redemption is confirmed only by the backend. Camera scanning is not implemented.</p></MutationForm>;}
