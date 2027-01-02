'use client';
import {Fragment,useEffect,useLayoutEffect,useRef,useState,type FormEvent,type ReactNode} from 'react';
import {authPost,authClient} from '@faji/web-auth/client';
import {passwordsMatch} from '@faji/web-auth/password';
import {PasswordField} from './PasswordField';
import RegistrationPayout,{type PayoutAccount,type PayoutDetails} from './RegistrationPayout';
import RegistrationFees from './RegistrationFees';
import RegistrationNin,{type NinStatus,type NinSubmission} from './RegistrationNin';
export type {NinStatus} from './RegistrationNin';
import {validRegistrationFees,type RegistrationFeeDefaults} from './registrationFeeModel';
export type {RegistrationFeeDefaults} from './registrationFeeModel';
export type {PayoutAccount} from './RegistrationPayout';
import {BusinessPolicyPage} from '@faji/web-auth/businessPolicy';
import {platform,useResource} from '@faji/web-ui/client';
import {LocationPicker,type BusinessPlace,isCoordinate} from '@faji/web-ui/location';
import {BusinessPageLoading} from './BusinessLoading';
import {journey} from './journeys';
import {snapshotEvidence,verificationUploadPayload} from './verificationUpload';
import {Action,AuthFrame,Card,Chips,Field,Icon,IconBox,Progress,Tile,Toggle,Drop,Page,GoogleMark,AppleMark,days,initialHours} from './RegistrationJourney';
import RegistrationClockPicker,{ClockTimeButton} from './RegistrationClockPicker';
import {buildDraft,legacyCategory,parseVenueCapacity,normalizePhone,validPhone,weeklySlots,v2Stages,defaultReservationPreferences,type ReservationPreferences,type V2Stage,type Setup,type SavedDraft,type DraftFields} from './registrationConnection';
import {save,requireBusinessSelection} from './workspace';
import {SignOut} from '@faji/web-auth/form';
import type {Identity} from '@faji/web-ui/types';
import './registration-journey.css';

export type MerchantSession={id:string;name:string;email:string;emailVerified?:boolean;registrationPhone?:string|null;phoneNumber?:string|null;phoneNumberVerified?:boolean};
type Kyc={status:string;documents?:unknown[]};
export type RegistrationBootstrap={draft:SavedDraft;kycStatus:string;feeDefaults?:RegistrationFeeDefaults;payoutAccount?:PayoutAccount|null;bankSaved?:boolean;ninStatus?:NinStatus};
type Props={identity?:Identity;firstRegistration?:boolean;initialRegistration?:RegistrationBootstrap;pending?:ReactNode;verificationUser?:MerchantSession;light?:boolean;loginHref?:'/login'|'/business/login';dashboardHref?:string;onExit:()=>void;onSignedOut?:()=>void;legacy?:()=>ReactNode};
const empty:SavedDraft={revision:0,data:{step:1,businessName:'',fields:'{}'}};
const defaultSetup:Setup={stage:'goals',kind:'restaurant',fixed:true,categoryLabel:'',hours:initialHours,menu:[]};
const draftPath='business/onboarding/draft/current';
const phoneFrom=(u:MerchantSession)=>u.phoneNumberVerified&&u.phoneNumber?u.phoneNumber:u.registrationPhone??'';
function SelectedRegistrationPhoto({file,remove}:{file:File;remove:()=>void}){
 const [url,setUrl]=useState('');
 useEffect(()=>{const next=URL.createObjectURL(file);setUrl(next);return ()=>URL.revokeObjectURL(next);},[file]);
 return <button type="button" className="reg-photo-placeholder reg-photo-selected" aria-label={'Remove '+file.name} onClick={remove}>{url?<img src={url} alt="Selected business photo"/>:<Icon name="check"/>}<span className="reg-photo-remove" aria-hidden="true">×</span></button>;
}
function readFields(draft:SavedDraft){return JSON.parse(draft.data.fields??'{}') as Partial<DraftFields>;}
export default function ConnectedRegistration(props:Props){
 // The authenticated server route supplies the exact owned draft and KYC status.
 // Render it on first paint rather than switching from a client loading screen.
 // Existing dashboard/legacy callers continue to validate and load client-side.
 if(props.initialRegistration&&props.identity&&props.verificationUser?.id===props.identity.subject&&props.verificationUser.emailVerified===true){
  const {draft,kycStatus}=props.initialRegistration;
  const fields=readFields(draft);
  if(!fields.v2&&(draft.data.step>1||Object.keys(fields).length>0)&&props.legacy)return props.legacy();
  return <Journey key={props.identity.subject} {...props} initial={draft} user={props.verificationUser} kycStatus={kycStatus}/>;
 }
 // Unauthenticated and OTP screens have a server-supplied user (or no user).
 // They do not need a separate browser session subscription before rendering.
 if(!props.identity)return <Journey key={props.verificationUser?.id??'new'} {...props} initial={empty} user={props.verificationUser}/>;
 return <ClientRegistration {...props}/>;
}
function ClientRegistration(props:Props){
 const session=authClient.useSession();
 const saved=useResource<{data:SavedDraft}>(props.identity?draftPath+'?newBusiness=true':null);
 const kyc=useResource<{data:Kyc}>(props.identity?'business/onboarding/account/kyc':null);
 if(props.identity){
  if(session.isPending||saved.loading||kyc.loading)return props.pending??<BusinessPageLoading/>;
  const current=props.verificationUser??session.data?.user;
  if(!current||session.data?.user?.id!==props.identity.subject||current.id!==props.identity.subject||!saved.data||!kyc.data)return <main className="reg-journey" data-theme={props.light?'light':'dark'}><div className="reg-wrap"><h1>Unable to load registration</h1><p role="alert">{saved.error||kyc.error||'Sign in to continue.'}</p><Action onClick={()=>location.reload()}>Try again</Action><SignOut signInHref={props.loginHref} translate={message=>message==='Sign out'?'Back to login':message==='Sign out failed. Please retry.'?'Unable to go back. Please try again.':message}/></div></main>;
  const draft=saved.data.data,fields=readFields(draft);
  // Existing V1/Flutter drafts and per-application corrections are never silently converted.
  if(!fields.v2&&(draft.data.step>1||Object.keys(fields).length>0)&&props.legacy)return props.legacy();
  return <Journey key={props.identity.subject} {...props} initial={draft} user={current as MerchantSession} kycStatus={kyc.data.data.status}/>;
 }
 return <Journey key={props.verificationUser?.id??'new'} {...props} initial={empty} user={props.verificationUser}/>;
}

function Journey({identity,firstRegistration,light,loginHref='/business/login',dashboardHref='/business/dashboard',onExit,onSignedOut,initialRegistration,initial,user}:Props&{initial:SavedDraft;user?:MerchantSession;kycStatus?:string}){
 const parsed=readFields(initial);
 const previous=parsed.v2?JSON.parse(parsed.v2) as Setup:defaultSetup;
 const restored=previous.kind==='tickets'&&(previous.stage==='location'||(!initial.data.businessName&&['payout','verify','owner-id','cac'].includes(previous.stage)))?{...previous,stage:(initial.data.businessName?'verify':'t-venue') as V2Stage}:previous;
 const [setup,setSetup]=useState<Setup>(restored);
 const [venueCapacityInput,setVenueCapacityInput]=useState(restored.venueCapacity===undefined?'':String(restored.venueCapacity));
 const venueCapacity=parseVenueCapacity(venueCapacityInput);
 const preferences=setup.reservation??defaultReservationPreferences;
 const setPreferences=(patch:Partial<ReservationPreferences>)=>setSetup(old=>({...old,reservation:{...defaultReservationPreferences,...old.reservation,...patch}}));
 const initialPayout=useRef(initialRegistration?.payoutAccount);
 const [hasChosen,setHasChosen]=useState(!!parsed.v2);
 const [screen,setScreen]=useState<V2Stage|'signup'|'code'|'in-review'>(user?(user.emailVerified?(initial.resumeApplicationId?'verify':v2Stages.includes(restored.stage)?restored.stage:'goals'):'code'):'signup');
 const [stack,setStack]=useState<V2Stage[]>([]);
 const [bankSaved,setBankSaved]=useState<boolean|undefined>(initialRegistration?.bankSaved);
 const [ninStatus,setNinStatus]=useState<NinStatus|undefined>(initialRegistration?.ninStatus);
 const [ninError,setNinError]=useState(false),[ninRetry,setNinRetry]=useState(0);
 const needsNin=Boolean(identity&&user?.emailVerified&&!ninStatus&&['payout','verify','owner-id','cac','location'].includes(screen));
 useEffect(()=>{
  if(!needsNin)return;
  let active=true;setNinError(false);
  journey<NinStatus>('business/onboarding/account/kyc/nin').then(value=>{if(active)setNinStatus(value);}).catch(()=>{if(active)setNinError(true);});
  return ()=>{active=false;};
 },[needsNin,ninRetry]);
 useEffect(()=>{
  if(screen!=='verify'||bankSaved!==undefined||!identity||!user?.emailVerified)return;
  let active=true;
  journey<PayoutAccount|null>('business/onboarding/draft/current/payout-account').then(value=>{if(active)setBankSaved(Boolean(value));}).catch(()=>{/* The owner can retry from the payout step. */});
  return ()=>{active=false;};
 },[screen,bankSaved,identity?.subject,user?.emailVerified]);
 const [feeDefaults,setFeeDefaults]=useState<RegistrationFeeDefaults|undefined>(()=>validRegistrationFees(initialRegistration?.feeDefaults)?initialRegistration?.feeDefaults:undefined);
 const [feeError,setFeeError]=useState(false),[feeRetry,setFeeRetry]=useState(0);
 const needsFees=Boolean(identity&&user?.emailVerified&&(screen==='goals'||screen==='fees')&&!feeDefaults);
 useEffect(()=>{
  if(!needsFees)return;
  let active=true;setFeeError(false);
  journey<RegistrationFeeDefaults>('business/onboarding/fees').then(value=>{
   if(!active)return;
   if(!validRegistrationFees(value))throw Error('Fee schedule unavailable');
   setFeeDefaults(value);
  }).catch(()=>{if(active)setFeeError(true);});
  return ()=>{active=false;};
 },[needsFees,feeRetry]);
 const [accountUser,setAccountUser]=useState(user);
 const [name,setName]=useState(user?.name??''),[email,setEmail]=useState(user?.email??''),[phone,setPhone]=useState(user?(phoneFrom(user)||parsed.phone||''):''),[password,setPassword]=useState(''),[confirmation,setConfirmation]=useState(''),[agreed,setAgreed]=useState(false),[policy,setPolicy]=useState<'terms'|'privacy'|null>(null);
 const [digits,setDigits]=useState<string[]>(Array(6).fill('')),[sent,setSent]=useState(false),[cooldownUntil,setCooldownUntil]=useState(0),[seconds,setSeconds]=useState(0);
 const digitsRefs=useRef<Array<HTMLInputElement|null>>([]);
 const fileRef=useRef<HTMLInputElement>(null),fileCallback=useRef<((file:File)=>void)|null>(null);
 const [businessName,setBusinessName]=useState(initial.data.businessName),[address,setAddress]=useState(parsed.bizAddr??''),[city,setCity]=useState(parsed.city??''),[area,setArea]=useState(parsed.lga??''),[landmark]=useState(parsed.landmark??'');
 const scale=parsed.scale??'';
 const [pendingPin,setPendingPin]=useState(false);
 const [point,setPoint]=useState<{latitude:number;longitude:number}|null>(()=>typeof parsed.latitude==='number'&&typeof parsed.longitude==='number'?{latitude:parsed.latitude,longitude:parsed.longitude}:null);
 const [regNum,setRegNum]=useState(parsed.regNum??''),[certificateName,setCertificateName]=useState(parsed.certificateName??''),[registered,setRegistered]=useState(parsed.idType!=='business_nin'),[document,setDocument]=useState<File|null>(null),[front,setFront]=useState<File|null>(null),[photos,setPhotos]=useState<File[]>([]);
 const certificateEdited=useRef(parsed.certificateName!==undefined);
 const [locationDetailsOpen,setLocationDetailsOpen]=useState(false);
 const [clockTarget,setClockTarget]=useState<{day:number;field:'from'|'to'}|null>(null);
 const [foodName,setFoodName]=useState(''),[foodPrice,setFoodPrice]=useState(''),[foodEdit,setFoodEdit]=useState(false);
 const [foodEditingIndex,setFoodEditingIndex]=useState<number|null>(null);
 const [submitting,setBusy]=useState(false),[leaving,setLeaving]=useState(false),[error,setError]=useState(''),[completed,setCompleted]=useState('');
 const busy=submitting||leaving;
 const lock=useRef(false),revision=useRef(initial.revision),savedPayload=useRef(''),application=useRef<string|null>(initial.resumeApplicationId??null),root=useRef<HTMLElement>(null);
 const [theme,setTheme]=useState<'light'|'dark'|undefined>(light===undefined?undefined:light?'light':'dark');
 const resuming=Boolean(firstRegistration||user);
 useLayoutEffect(()=>{if(light!==undefined)setTheme(light?'light':'dark');else setTheme(documentTheme(resuming));},[light,resuming]);
 useEffect(()=>{if(screen==='cac'&&!certificateEdited.current&&!certificateName&&businessName)setCertificateName(businessName);},[screen,businessName,certificateName]);
 useEffect(()=>{if(screen==='t-venue'&&setup.kind==='tickets'&&!businessName&&registered&&certificateName.trim())setBusinessName(certificateName.trim());},[screen,setup.kind,setup.fixed,businessName,registered,certificateName]);
 useEffect(()=>{window.scrollTo(0,0);root.current?.querySelector('h1')?.focus({preventScroll:true});},[screen]);
 useEffect(()=>{if(!cooldownUntil)return;const tick=()=>setSeconds(Math.max(0,Math.ceil((cooldownUntil-Date.now())/1000)));tick();const timer=window.setInterval(tick,1000);return ()=>window.clearInterval(timer);},[cooldownUntil]);
 const startCooldown=()=>{setSeconds(30);setCooldownUntil(Date.now()+30000);};

 const run=async(work:()=>Promise<void>)=>{if(lock.current||leaving)return;lock.current=true;setBusy(true);setError('');try{await work();}catch(e){setError(e instanceof Error?e.message:'Unable to continue. Try again.');}finally{lock.current=false;setBusy(false);}};
 const update=(patch:Partial<Setup>)=>setSetup(old=>({...old,...patch}));
 const fields=(draftSetup=setup):DraftFields=>({category:legacyCategory(draftSetup.kind,draftSetup.categoryLabel),services:draftSetup.kind==='restaurant'?['reservations',...(draftSetup.menu.some(i=>i.enabled!==false)&&draftSetup.reservation?.foodEnabled!==false?['ordering']:[])]:['tickets'],scale,fullName:name,email,phone:normalizePhone(phone),regNum:registered?regNum:'',certificateName:registered?certificateName.trim():undefined,bizAddr:draftSetup.kind==='tickets'?'':address,city:draftSetup.kind==='tickets'?'':city,lga:draftSetup.kind==='tickets'?'':area,landmark:draftSetup.kind==='tickets'?'':landmark,idType:registered?'business_registration':'business_nin',...(draftSetup.kind==='tickets'||draftSetup.locationDeferred?null:point)});
 async function persist(next:V2Stage,complete=false,patch?:Partial<Setup>){
  const draftSetup={...setup,...patch,stage:next};
  if(application.current&&!complete){setSetup(draftSetup);return;}
  const data=buildDraft(revision.current,businessName,fields(draftSetup),draftSetup,complete);
  const serialized=JSON.stringify({step:data.step,businessName:data.businessName,fields:data.fields});
  if(savedPayload.current!==serialized){
   const result=await journey<SavedDraft>(draftPath,data,'PUT');
   if(!Number.isInteger(result?.revision)||result.revision<=revision.current)throw Error('Draft save could not be confirmed.');
   revision.current=result.revision;savedPayload.current=serialized;
  }
  setSetup(draftSetup);
 }
 function go(next:V2Stage,patch?:Partial<Setup>){if(lock.current)return;void run(async()=>{await persist(next,false,patch);if(v2Stages.includes(screen as V2Stage))setStack(s=>[...s,screen as V2Stage]);setScreen(next);});}
 function back(){
  if(busy)return;
  if(application.current){setScreen('verify');return;}
  if(screen==='code'||(firstRegistration&&screen==='goals')){
   // Account already exists. Cancel the authenticated registration session, not the
   // account; login will resume verification. A failed sign-out must stay here.
   void run(async()=>{const result=await authClient.signOut();if(result.error)throw Error('Unable to go back. Please try again.');setPassword('');setDigits(Array(6).fill(''));setLeaving(true);if(onSignedOut)onSignedOut();else location.replace(loginHref);});return;
  }
  if(screen==='signup'||screen==='goals'||screen==='in-review'){onExit();return;}
  const fallback:Partial<Record<V2Stage,V2Stage>>={fees:'goals','r-place':'fees','r-hours':'r-place','r-tables':'r-hours','r-rules':'r-tables','r-food':'r-rules','t-place':'fees','t-venue':'t-place',payout:setup.kind==='restaurant'?'r-food':'t-venue',verify:'payout','owner-id':'verify',cac:'verify',location:'verify'};
  const next=stack.at(-1)??fallback[screen];if(next)void run(async()=>{await persist(next);setStack(s=>s.slice(0,-1));setScreen(next);});else if(!firstRegistration)onExit();
 }
 const submitSignup=(e:FormEvent)=>{e.preventDefault();void run(async()=>{
  if(!agreed||!validPhone(phone)||password.length<12||name.trim().length<2||!/^\S+@\S+\.\S+$/.test(email))throw Error('Complete your account details.');
  if(!passwordsMatch(password,confirmation))throw Error('Passwords do not match.');
  const result=await authPost('sign-up/email',{name:name.trim(),email:email.trim(),password,phoneNumber:normalizePhone(phone),accountType:'business',termsAccepted:true,callbackURL:window.location.origin},'business');
  const u=result.user as MerchantSession|undefined;
  if(!u?.id)throw Error('Account creation could not be confirmed. Sign in to continue.');
  setAccountUser(u);setEmail(u.email);setName(u.name);setPhone(normalizePhone(phone));setConfirmation('');setScreen('code');
  setPassword('');
  await requestCode();
 });};
 async function requestCode(){
  try{
   const response=await authPost('faji/registration-email/send',{},'business');
   if(response.verified===true){await finishEmailVerification();return;}
   if(response.sent!==true)throw Error('We couldn’t send the code. Please try again.');
   setDigits(Array(6).fill(''));setSent(true);startCooldown();digitsRefs.current[0]?.focus();
  }catch(error){if(error instanceof Error&&error.message==='Wait 30 seconds before requesting another code.')startCooldown();throw error;}
 }
 function sendCode(){if(seconds>0)return;void run(async()=>{if(!accountUser?.email)throw Error('Sign in to continue.');await requestCode();});}
 function confirmCode(){if(digits.some(d=>!d))return;void run(async()=>{
  await authPost('faji/registration-email/verify',{code:digits.join('')},'business');
  await finishEmailVerification();
 });}
 async function finishEmailVerification(){
  const current=await authClient.getSession();
  const u=current.data?.user as MerchantSession|undefined;
  if(!u?.emailVerified||u.email!==accountUser?.email||u.id!==accountUser?.id)throw Error('Email verification could not be confirmed.');
  setDigits(Array(6).fill(''));setAccountUser(u);
  if(!identity){location.replace(dashboardHref.replace(/dashboard$/,'onboarding'));return;}
  setScreen(initial.resumeApplicationId?'verify':restored.stage);
 }
 const readyOwner=ninStatus?.acceptedForV2===true||!!application.current;
 function ownerContinue(input?:NinSubmission){
  void run(async()=>{
   if(input){
    const result=await journey<NinStatus>('business/onboarding/account/kyc/nin',{draftRevision:revision.current,...input});
    if(!result.acceptedForV2||!['pending','verified'].includes(result.status))throw Error('NIN evidence could not be confirmed.');
    setNinStatus(result);
   }else if(!readyOwner)throw Error('Complete NIN evidence before continuing.');
   await persist('cac');setScreen('cac');
  });
 }
 const setFile=(accept:string,onFile:(file:File)=>void)=>{const input=fileRef.current;if(!input||busy)return;fileCallback.current=onFile;input.accept=accept;input.value='';input.click();};
 const photosGrid=()=> <><div className="reg-label">Photos</div><div className="reg-photo-grid">{photos.map((f,i)=><SelectedRegistrationPhoto key={i} file={f} remove={()=>setPhotos(old=>old.filter((_,j)=>i!==j))}/>)}<button type="button" className="reg-photo-add" disabled={busy||photos.length>=5} onClick={()=>setFile('image/jpeg,image/png',f=>setPhotos(old=>[...old,f]))}><Icon name="plus"/><span>Add photo</span></button></div></>;
 const action=(next:V2Stage,disabled=false,label='Continue')=><Action disabled={busy||disabled} onClick={()=>go(next)}>{label}</Action>;
 const page=(title:string,subtitle:string|undefined,children:ReactNode,step?:number,wide=false,onLater?:()=>void)=><Page title={title} subtitle={subtitle} step={step} back={back} wide={wide} onLater={screen==='location'&&application.current&&!setup.locationDeferred?undefined:onLater} laterDisabled={busy}>{children}{error&&<p className="reg-connection-error" role="alert">{error}</p>}</Page>;
 const basicPlace=businessName.trim().length>=2&&address.trim().length>2;
 const validPlace=basicPlace&&city.trim().length>0&&area.trim().length>0;
 const deferredLocation=setup.locationDeferred===true;
 const canDeferLocation=businessName.trim().length>=2&&(setup.kind==='tickets'&&!setup.fixed||address.trim().length>2);
 const locationReady=setup.kind==='tickets'?businessName.trim().length>=2:deferredLocation?canDeferLocation:!!front&&validPlace&&!pendingPin;
 const rows=(label:string,sub:string,icon:'id'|'document'|'pin'|'bank',done:boolean,target?:V2Stage)=><button className="reg-verify-row" disabled={busy||!target} onClick={()=>target&&go(target)}><IconBox name={icon}/><span className="reg-row-copy"><strong>{label}</strong><span className="reg-muted reg-small">{sub}</span></span>{done&&<span className="reg-green-badge">Added</span>}{target&&<Icon name="chevron" size={15}/>}</button>;
 // Deferral only saves the current registration draft and returns to the checklist.
 // It never clears saved bank details, creates an application, or grants workspace access.
 function deferStep(){
  void run(async()=>{
   if(screen==='location'){if(!canDeferLocation)throw Error(businessName.trim().length<2?'Enter your business name before continuing.':'Enter your business address before continuing.');setPendingPin(false);await persist('verify',false,{locationDeferred:true});}
   else await persist('verify');
   if(screen==='payout'){initialPayout.current=undefined;setBankSaved(undefined);}
   setStack(old=>{const lastVerify=old.lastIndexOf('verify');return lastVerify>=0?old.slice(0,lastVerify):old.filter(stage=>!['owner-id','cac','location'].includes(stage));});
   setScreen('verify');
  });
 }
 function payoutContinue(details:PayoutDetails|null,hadSaved:boolean){
  void run(async()=>{
   if(details||hadSaved){
    const result=await journey<{draftRevision:number}>('business/onboarding/draft/current/payout-account',details?{draftRevision:revision.current,...details}:{draftRevision:revision.current,clear:true},'PUT');
    if(!Number.isSafeInteger(result.draftRevision)||result.draftRevision<revision.current)throw Error('Bank details could not be saved. Try again.');
    revision.current=result.draftRevision;
   }
   await persist('verify');
   // Keep the just-confirmed server save in memory for an immediate return to
   // this step. Deferral and a new session still reload the authoritative record.
   initialPayout.current=details?{...details,draftRevision:revision.current,verification:'manual'}:null;setBankSaved(Boolean(details));setStack(old=>old.at(-1)==='verify'?old.slice(0,-1):[...old,'payout']);setScreen('verify');
  });
 }
 async function submit(forceLocation=false){
  const ticketing=setup.kind==='tickets';
  const deferred=ticketing||!forceLocation&&deferredLocation;
  if(!readyOwner||!document||!(ticketing?businessName.trim().length>=2:deferred?canDeferLocation:!!front&&validPlace&&!pendingPin))throw Error('Complete the identity and business document before submitting.');
  const evidence=await Promise.all([{file:document,type:registered?'business_registration':'business_nin'},...(!deferred?photos.map(file=>({file,type:'business_photo'})):[]),...(!deferred&&front?[{file:front,type:'business_photo'}]:[])].map(async value=>verificationUploadPayload(value.file,value.type)));
  if(evidence.some((item,i)=>evidence.slice(0,i).some(previous=>previous.base64===item.base64&&previous.documentType!==item.documentType)))throw Error('Use a different photo from your business document.');
  if(!application.current){
   await persist('location',true,{locationDeferred:deferred});
   const resumeUrl=new URL(window.location.href);resumeUrl.hash='onboarding';history.replaceState(history.state,'',resumeUrl);
   const result=await platform<{id:string;status:string}>('business/onboarding',{displayName:businessName.trim(),draftRevision:revision.current});
   if(!result.id||result.status!=='pending')throw Error('Business submission could not be confirmed.');
   application.current=result.id;
   const url=new URL(window.location.href);url.hash='onboarding';history.replaceState(history.state,'',url);
  }
  for(const file of evidence){
   const stored=await journey<{stored:boolean}>(`business/onboarding/${application.current}/verification-documents`,file);
   if(!stored.stored)throw Error('Document upload could not be confirmed. Retry.');
  }
  const confirmed=await platform<{id:string;status:string}>(`business/onboarding/${application.current}`);
  if(confirmed.id!==application.current||confirmed.status!=='pending')throw Error('Review status changed. Check your dashboard.');
  const reset=await journey<SavedDraft>(draftPath,{revision:revision.current,step:1,businessName:'',fields:'{}'},'PUT');
  if(reset.revision<=revision.current)throw Error('Registration completion could not be confirmed. Check your dashboard.');
  setCompleted(confirmed.id);setDocument(null);setFront(null);setPhotos([]);setScreen('in-review');
 }
 const status=<>{error&&<p role="alert" className="reg-connection-error">{error}</p>}</>;
 let content:ReactNode;
 switch(screen){
 case 'signup':content=<AuthFrame back={back}><Progress step={1} auth back={back}/><h1>Create your business account</h1><p className="reg-auth-intro">Set up your business in a few minutes. Run more than one? Add each with the same email and pick one when you log in.</p><form onSubmit={submitSignup} method="post" action="/api/auth/unavailable"><Field auth label="Full name" value={name} onChange={setName}/><Field auth label="Phone number" value={phone} onChange={setPhone} type="tel" mode="tel" placeholder="+234"/><Field auth label="Email address" value={email} onChange={setEmail} type="email"/><PasswordField label="Password" value={password} onChange={setPassword} placeholder="At least 12 characters" disabled={busy}/><PasswordField label="Confirm password" value={confirmation} onChange={setConfirmation} placeholder="Re-enter your password" confirmation disabled={busy}/><div className="reg-terms"><input type="checkbox" id="v2-consent" checked={agreed} onChange={e=>setAgreed(e.target.checked)}/><div><label htmlFor="v2-consent">I agree to the Fajify Business</label>{' '}<button className="reg-link" type="button" onClick={()=>setPolicy('terms')}>Terms and Conditions</button>{' and '}<button className="reg-link" type="button" onClick={()=>setPolicy('privacy')}>Privacy Policy</button>.</div></div><p className="reg-auth-lock"><Icon name="lock" size={16}/><span>Publishing, bookings and payouts stay locked until your business verification is approved.</span></p><Action type="submit" disabled={busy||!agreed||!validPhone(phone)||password.length<12||!confirmation||name.trim().length<2||!email.includes('@')}>Continue</Action>{status}</form><div className="reg-or">or continue with</div><div className="reg-social"><button disabled type="button"><GoogleMark/>Google</button><button disabled type="button"><AppleMark/>Apple</button></div><p className="reg-auth-bottom">Already have an account? <a className="reg-link" href={loginHref}>Log in</a></p>{policy&&<BusinessPolicyPage policy={policy} onClose={()=>setPolicy(null)}/>}</AuthFrame>;break;
 case 'code':content=<AuthFrame back={back} center><Progress step={2} auth back={back}/><h1>Check your email</h1><p className="reg-code-intro">{sent?'We sent a 6-digit code to':'Enter the 6-digit code for'} <strong>{accountUser?.email??email}</strong>.</p><form className="reg-otp-form" method="post" action="/api/auth/unavailable" onSubmit={e=>{e.preventDefault();confirmCode();}}><div className="reg-code" role="group" aria-label="Verification code">{digits.map((digit,i)=><input key={i} ref={el=>{digitsRefs.current[i]=el}} aria-label={'Digit '+(i+1)} value={digit} inputMode="numeric" autoComplete={i===0?'one-time-code':'off'} disabled={busy} onChange={e=>{const value=e.target.value.replace(/\D/g,'');setDigits(old=>{const next=[...old];if(!value)next[i]='';else value.slice(0,6-i).split('').forEach((v,j)=>next[i+j]=v);return next;});if(value)digitsRefs.current[Math.min(5,i+value.length)]?.focus();}} onPaste={e=>{e.preventDefault();const code=e.clipboardData.getData('text').replace(/\D/g,'').slice(0,6);setDigits(Array.from({length:6},(_,j)=>code[j]??''));digitsRefs.current[Math.min(5,code.length)]?.focus();}} onKeyDown={e=>{if(e.key==='Backspace'&&!digit&&i>0)digitsRefs.current[i-1]?.focus();if(e.key==='ArrowLeft'&&i>0)digitsRefs.current[i-1]?.focus();if(e.key==='ArrowRight'&&i<5)digitsRefs.current[i+1]?.focus();}}/>)}</div><Action type="submit" disabled={busy||digits.some(d=>!d)}>{busy?'Please wait…':'Confirm'}</Action>{status}<div className="reg-otp-resend"><span>Didn't receive a code?</span><button type="button" className="reg-link" disabled={busy||seconds>0||!accountUser?.email} onClick={sendCode}>{seconds>0?'Resend in '+seconds+'s':'Resend code'}</button></div></form></AuthFrame>;break;
 case 'goals':content=page('What do you want to do?','Pick one. Each business does one thing. To do both, add a second business later from Account.',<><div className="reg-tiles reg-three"><Tile icon="table" title="Take reservations" sub="Restaurants, bars and lounges" active={hasChosen&&setup.kind==='restaurant'} onClick={()=>{setHasChosen(true);if(setup.kind!=='restaurant'){setVenueCapacityInput('');update({kind:'restaurant',categoryLabel:'',menu:[],reservation:defaultReservationPreferences,locationDeferred:false,venueCapacity:undefined});}}}/><Tile icon="ticket" title="Sell tickets" sub="Parties, shows, galleries, cinemas" active={hasChosen&&setup.kind==='tickets'} onClick={()=>{setHasChosen(true);if(setup.kind!=='tickets'){setVenueCapacityInput('');update({kind:'tickets',categoryLabel:'',menu:[],reservation:undefined,locationDeferred:false,venueCapacity:undefined});}}}/><button className="reg-tile" disabled><IconBox name="bag"/><strong>Takeaway</strong><span className="reg-tile-copy">Food for pickup</span></button></div>{hasChosen&&setup.kind==='restaurant'&&<><Chips label="What type of business is it?" options={['Restaurant','Lounge','Bar','Club','Café','Hotel','Other']} value={setup.categoryLabel} onChange={categoryLabel=>update({categoryLabel})}/><p className="reg-chip-hint">This is a label customers see. It doesn’t change what you can set up.</p></>}{!phoneFrom(accountUser??{id:'',name:'',email:''})&&<Field label="Phone number" value={phone} onChange={setPhone} mode="tel" type="tel" placeholder="+234"/>}{action('fees',!hasChosen||!validPhone(phone))}</>,3,true);break;
 case 'fees':content=page('Your fees','No sign-up cost and no monthly fee. You only pay when you sell.',<RegistrationFees kind={setup.kind} fees={feeDefaults} error={feeError} disabled={busy} onRetry={()=>setFeeRetry(old=>old+1)} onContinue={()=>go(setup.kind==='restaurant'?'r-place':'t-place')}/>,4);break;
 case 'r-place':content=page('Your place','This is what guests see when they find you.',<><Field label="Business name" maxLength={120} value={businessName} onChange={setBusinessName}/><Field label="Address" maxLength={1000} value={address} onChange={v=>{setAddress(v);setCity('');setArea('');setPoint(null);}}/>{photosGrid()}{action('r-hours',!basicPlace)}</>,5);break;
 case 'r-hours':content=page('Opening hours',undefined,<><p className="reg-hours-intro">Set your own opening and closing time for each day. Switch a day off to close it.</p>
 <div className="reg-hours reg-hours-connected reg-hours-clock">{days.map((day,i)=><div className="reg-hour-row" data-open={setup.hours[i].open} key={day}><strong>{day}</strong><div className="reg-hour-times">{setup.hours[i].open?(['from','to'] as const).map(key=><div className="reg-time" key={key}><span className="reg-time-label">{key==='from'?'Opens':'Closes'}</span><ClockTimeButton label={day+' '+(key==='from'?'Opens':'Closes')} value={setup.hours[i][key]} disabled={busy} onClick={()=>setClockTarget({day:i,field:key})}/></div>):<span className="reg-muted reg-small">Closed</span>}</div><Toggle checked={setup.hours[i].open} label={day+' open'} disabled={busy} onChange={open=>update({hours:setup.hours.map((h,k)=>k===i?{...h,open}:h)})}/></div>)}</div>
 <p className="reg-hours-foot">Guests can only book on open days and hours.</p><Action disabled={busy||!setup.hours.some(h=>h.open)} onClick={()=>{try{weeklySlots(setup.hours);go('r-tables',{reservation:preferences});}catch(e){setError((e as Error).message);}}}>Save and continue</Action>
 {clockTarget&&<RegistrationClockPicker key={clockTarget.day+':'+clockTarget.field} day={days[clockTarget.day]} field={clockTarget.field} value={setup.hours[clockTarget.day][clockTarget.field]} onCancel={()=>setClockTarget(null)} onSave={value=>{update({hours:setup.hours.map((h,i)=>i===clockTarget.day?{...h,[clockTarget.field]:value}:h)});setClockTarget(null);}}/>}
 </>);break;
 case 'r-tables':content=page('Tables and seats','How many people you can seat at once.',<>{([['Tables','Tables people can book','tables',1000],['Seats per table','Most people at one table','seats',50]] as const).map(([title,sub,key,max])=><Card key={key} className="reg-count-card"><div><strong>{title}</strong><div className="reg-muted reg-small">{sub}</div></div><div className="reg-stepper"><button type="button" aria-label={'Fewer '+(key==='tables'?'tables':'seats')} disabled={busy||preferences[key]<=1} onClick={()=>setPreferences({[key]:preferences[key]-1})}>−</button><strong aria-live="polite">{preferences[key]}</strong><button type="button" aria-label={'More '+(key==='tables'?'tables':'seats')} disabled={busy||preferences[key]>=max} onClick={()=>setPreferences({[key]:preferences[key]+1})}>+</button></div></Card>)}<Card className="reg-capacity"><span className="reg-muted">You can seat</span><b>{(preferences.tables*preferences.seats).toLocaleString('en-NG')} people at once</b></Card>{action('r-rules')}</>,6);break;
 case 'r-rules':content=page('Booking rules','You can change these any time.',<><Chips label="How long is one booking?" options={['1 hour','1.5 hours','2 hours','3 hours']} value={({60:'1 hour',90:'1.5 hours',120:'2 hours',180:'3 hours'} as Record<number,string>)[preferences.duration]} onChange={v=>setPreferences({duration:({'1 hour':60,'1.5 hours':90,'2 hours':120,'3 hours':180} as Record<string,number>)[v]})}/><Chips label="How far ahead can guests book?" options={['3 days','10 days','30 days']} value={preferences.ahead+' days'} onChange={v=>setPreferences({ahead:parseInt(v,10)})}/><Card className="reg-rule-fee"><div className="reg-flex"><span>Booking fee</span><strong>Set later</strong></div><p>Set the per-guest fee in Reservation setup before publishing.</p></Card><Card className="reg-cancel-rules"><strong>If a guest cancels</strong><p className="reg-muted reg-small">The applicable cancellation and refund terms are shown before a guest pays.</p></Card><Action disabled={busy} onClick={()=>{try{if(!weeklySlots(setup.hours).some(slot=>slot.closesMinute-slot.opensMinute>=preferences.duration))throw Error('Choose a booking duration that fits your opening hours.');go('r-food',{reservation:preferences});}catch(e){setError((e as Error).message);}}}>Continue</Action></>,7);break;
 case 'r-food':content=page('Food add-ons','Choose the food you want to offer guests.',<div className="reg-food-setup">
 <Card className="reg-toggle-card"><div><strong>Let guests order food</strong><div className="reg-muted reg-small">Add food items to your menu.</div></div><Toggle checked={preferences.foodEnabled} label="Let guests order food" disabled={busy} onChange={foodEnabled=>setPreferences({foodEnabled})}/></Card>
 {preferences.foodEnabled&&<>
  <div className="reg-list reg-food-list">{setup.menu.length?setup.menu.map((item,i)=><div className="reg-food-row" key={i}>
   <button type="button" className="reg-food-item-edit" aria-label={'Edit '+item.name} disabled={busy||foodEdit} onClick={()=>{setFoodEditingIndex(i);setFoodName(item.name);setFoodPrice(String(item.priceMinor/100));setFoodEdit(true);}}><IconBox name="food"/><span className="reg-row-copy"><strong>{item.name}</strong><span className="reg-price">₦{(item.priceMinor/100).toLocaleString('en-NG')}</span></span></button>
   <Toggle checked={item.enabled!==false} label={'Offer '+item.name} disabled={busy||foodEdit} onChange={enabled=>update({menu:setup.menu.map((f,j)=>i===j?{...f,enabled}:f)})}/>
  </div>):<div className="reg-food-row reg-food-empty"><IconBox name="food"/><span className="reg-muted">No food items yet</span></div>}</div>
  {foodEdit?<Card className="reg-food-edit"><Field label="Food name" value={foodName} onChange={setFoodName}/><Field label="Price (₦)" value={foodPrice} onChange={setFoodPrice} mode="decimal"/>
   <Action disabled={busy||foodName.trim().length<2||foodName.trim().length>160||!/^\d{1,8}(\.\d{1,2})?$/.test(foodPrice)||Number(foodPrice)<=0} onClick={()=>{const item={name:foodName.trim(),priceMinor:Math.round(Number(foodPrice)*100)};update({menu:foodEditingIndex===null?[...setup.menu,{...item,enabled:true}]:setup.menu.map((old,i)=>i===foodEditingIndex?{...old,...item}:old)});setFoodName('');setFoodPrice('');setFoodEditingIndex(null);setFoodEdit(false);}}>{foodEditingIndex===null?'Add food item':'Save changes'}</Action>
   <div className="reg-food-edit-actions"><button className="reg-link" type="button" onClick={()=>{setFoodEdit(false);setFoodEditingIndex(null);setFoodName('');setFoodPrice('');}}>Cancel</button>{foodEditingIndex!==null&&<button className="reg-link" type="button" onClick={()=>{update({menu:setup.menu.filter((_,i)=>i!==foodEditingIndex)});setFoodEdit(false);setFoodEditingIndex(null);setFoodName('');setFoodPrice('');}}>Remove item</button>}</div>
  </Card>:<Action secondary disabled={busy||setup.menu.length>=10} onClick={()=>{setFoodEditingIndex(null);setFoodName('');setFoodPrice('');setFoodEdit(true);}}><Icon name="plus" size={15}/>Add food item</Action>}
 </>}{action('payout',foodEdit&&preferences.foodEnabled)}
 </div>,8);break;
 case 't-place':content=page('Do you have your own place?','Like a gallery, club or cinema.',<div className="reg-tiles reg-two"><Tile icon="venue" title="Yes, I have a place" sub="Set a venue capacity for your events" onClick={()=>go('t-venue',{fixed:true})}/><Tile icon="pin" title="No, it changes" sub="Add the venue when you create each event" onClick={()=>{setVenueCapacityInput('');go('t-venue',{fixed:false,venueCapacity:undefined});}}/></div>,5,true);break;
 case 't-venue':content=page(setup.fixed?'Your place':'Your business',undefined,<><Field label="Business name" disabled={!!application.current} maxLength={120} value={businessName} onChange={setBusinessName}/>{setup.fixed&&<><Field label="How many people fit" value={venueCapacityInput} onChange={setVenueCapacityInput} maxLength={7} mode="numeric" disabled={!!application.current||busy}/>{venueCapacity===null&&<p className="reg-connection-error" role="alert">Enter a venue capacity from 1 to 1,000,000.</p>}</>}<Action disabled={busy||businessName.trim().length<2||setup.fixed&&venueCapacity===null} onClick={()=>{if(!setup.fixed||venueCapacity!==null)go('payout',{venueCapacity:setup.fixed?venueCapacity??undefined:undefined,locationDeferred:true});}}>Continue</Action></>,6);break;
 case 'payout':content=page('Where should we pay you?','Your money goes to this bank account.',<RegistrationPayout revision={revision.current} initial={initialPayout.current} disabled={busy} onContinue={payoutContinue}/>,9,false,deferStep);break;
 case 'verify':content=page('Verify your business','This keeps guests and hosts safe. You can go live once we approve you.',<><div className="reg-list">{rows('Owner ID',ninStatus?.method==='legacy'&&readyOwner?'Previously verified identity':'National Identification Number (NIN)','id',readyOwner,'owner-id')}{rows('Business registration','CAC or recognised alternative ID','document',!!document,'cac')}{setup.kind!=='tickets'&&rows('Location',deferredLocation?'Complete later':'Address and a photo of the front','pin',!deferredLocation&&!!front&&validPlace&&!pendingPin,'location')}{rows('Bank account',bankSaved?'Details saved · verification pending':'Name must match your ID','bank',bankSaved===true,application.current?undefined:'payout')}</div><Action disabled={busy||!readyOwner||!document||!locationReady} onClick={()=>void run(()=>submit())}>Submit for review</Action></>);break;
 case 'owner-id':content=page('Owner ID','We check that the person setting this up is real.',<RegistrationNin status={ninStatus} accepted={readyOwner} disabled={busy} error={ninError} onRetry={()=>setNinRetry(n=>n+1)} onContinue={ownerContinue}/>);break;
 case 'cac':content=page('Business registration',undefined,<><Chips label="Is your business registered with CAC?" options={["Yes, it's registered",'Not yet']} value={registered?"Yes, it's registered":'Not yet'} onChange={v=>{if(!application.current&&registered!==(v!=='Not yet')){setRegistered(v!=='Not yet');setDocument(null);}}}/>{registered&&<><Field label="RC or BN number" disabled={!!application.current} maxLength={120} value={regNum} onChange={setRegNum} placeholder="e.g. RC 1234567"/><Field label="Business name on certificate" disabled={!!application.current} maxLength={120} value={certificateName} onChange={v=>{certificateEdited.current=true;setCertificateName(v);}}/></>}<Drop title={document?(registered?'CAC certificate added':'NIN slip added'):(registered?'Upload CAC certificate':'Upload NIN slip')} sub={document?'Tap to change':'JPEG, PNG or PDF · up to 5 MB'} done={!!document} onClick={()=>setFile('image/jpeg,image/png,application/pdf',setDocument)} icon="document"/><p className="reg-detail-note">Not registered yet? You can still start with your NIN.</p>{action(setup.kind==='tickets'?'verify':'location',!document||(registered&&(!regNum.trim()||(!application.current&&certificateName.trim().length<2))))}</>);break;
 case 'location':content=page('Confirm your location','So guests find you, and we know the place is real.',<>
 {application.current?<Field label="Address" disabled maxLength={1000} value={address} onChange={()=>{}}/>:<LocationPicker variant="registration" deferInSettings onUnresolvedPoint={p=>{setPoint(p);setLocationDetailsOpen(true);setPendingPin(false);}} onAddressChange={v=>{setAddress(v);setPoint(null);setLocationDetailsOpen(true);}} onPending={setPendingPin} value={point} address={address} lookup={input=>platform('business/onboarding/location-search',input)} onConfirm={(place:BusinessPlace)=>{if(isCoordinate(place))setPoint({latitude:place.latitude,longitude:place.longitude});if(place.address)setAddress(place.address);if(place.city)setCity(place.city);if(place.area)setArea(place.area);setLocationDetailsOpen(false);}}/>}
 {(locationDetailsOpen||!city.trim()||!area.trim()||!businessName.trim())&&<div className="reg-location-details">
  {setup.kind==='tickets'&&!setup.fixed&&<Field label="Business name" disabled={!!application.current} maxLength={120} value={businessName} onChange={v=>{setLocationDetailsOpen(true);setBusinessName(v);}}/>}
  <Field label="City" disabled={!!application.current} maxLength={120} value={city} onChange={v=>{setLocationDetailsOpen(true);setCity(v);}}/>
  <Field label="Area / LGA" disabled={!!application.current} maxLength={120} value={area} onChange={v=>{setLocationDetailsOpen(true);setArea(v);}}/>
 </div>}
 <div className="reg-label reg-photo-label">Photo of the front</div><Drop title={front?'Photo added':'Take a photo of your storefront or venue'} sub={front?'Tap to change':'Show the sign or entrance'} done={!!front} onClick={()=>setFile('image/jpeg,image/png',setFront)}/><Action disabled={busy||!validPlace||pendingPin||!front||!document||!readyOwner} onClick={()=>void run(()=>submit(true))}>Submit for review</Action></>,undefined,false,deferStep);break;
 case 'in-review':content=<div className="reg-wrap reg-in-review"><div className="reg-hourglass"><Icon name="hourglass" size={32}/></div><h1 className="reg-title">We're checking your details</h1><p className="reg-detail-sub">Your application and documents are under review.</p>{setup.kind!=='tickets'&&setup.locationDeferred&&<p className="reg-detail-note">Complete your location and storefront photo from Business settings and Verification before approval.</p>}<Card className="reg-review-card"><strong>You can do now</strong>{['Set up events and menu','Manage your business details'].map(label=><div key={label}><span className="reg-green"><Icon name="check" size={16}/></span>{label}</div>)}<strong>Unlocks after approval</strong>{['Publish events and sell tickets','Take bookings'].map(label=><div key={label} className="reg-muted"><Icon name="lock" size={16}/>{label}</div>)}</Card><Action disabled={!completed} onClick={()=>{if(accountUser?.id)save('fajify:business:'+accountUser.id,completed);requireBusinessSelection();location.assign(dashboardHref);}}>Go to my dashboard</Action></div>;break;
 }
 return <main ref={root} className="reg-journey" data-reg-screen={screen} data-theme={theme} aria-busy={leaving||undefined} inert={leaving||undefined}><Fragment key={screen}>{content}</Fragment><input ref={fileRef} type="file" hidden onChange={e=>{const f=e.target.files?.[0],callback=fileCallback.current;if(f&&callback)void run(async()=>callback(await snapshotEvidence(f)));e.target.value='';}}/></main>;
}
function documentTheme(onboarding=false){
 if(typeof document==='undefined')return 'dark';
 if(onboarding){
  // The root script runs on full loads, not an in-app login handoff.
  // Preserve the same default and explicit preference on both paths.
  let selected:string|null=null;try{selected=localStorage.getItem('fajify:merchant-theme');}catch{/* Browser storage can be unavailable. */}
  const theme=selected==='light'?'light':'dark';document.documentElement.dataset.merchant=theme;return theme;
 }
 return document.documentElement.dataset.merchant==='light'?'light':'dark';
}
