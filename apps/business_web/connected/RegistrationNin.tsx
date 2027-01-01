'use client';
import {useRef,useState} from 'react';
import {Action,Card,CheckCircle,Drop,Field,Icon} from './RegistrationJourney';
import {snapshotEvidence,verificationUploadPayload} from './verificationUpload';

export type NinStatus={status:'unverified'|'pending'|'verified'|'rejected';method:'nin'|'legacy'|null;acceptedForV2:boolean};
type Evidence={mime:string;base64:string};
export type NinSubmission={nin:string;dateOfBirth:string;ninSlip:Evidence;selfie:Evidence};
const MAX_FILE=2*1024*1024;
const SLIP_TYPES=['image/png','image/jpeg','application/pdf'];
const SELFIE_TYPES=['image/png','image/jpeg'];
function validDob(value:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'1900-01-01')return false;
 const date=new Date(value+'T00:00:00Z');
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value&&value<=new Date().toISOString().slice(0,10);
}
export default function RegistrationNin({status,accepted,disabled,error,onRetry,onContinue}:{status?:NinStatus;accepted:boolean;disabled:boolean;error:boolean;onRetry:()=>void;onContinue:(input?:NinSubmission)=>void}){
 const [nin,setNin]=useState(''),[dateOfBirth,setDateOfBirth]=useState('');
 const [slip,setSlip]=useState<File|null>(null),[selfie,setSelfie]=useState<File|null>(null);
 const [reading,setReading]=useState(false),[message,setMessage]=useState('');
 const slipInput=useRef<HTMLInputElement>(null),selfieInput=useRef<HTMLInputElement>(null);
 const busy=disabled||reading;
 async function select(file:File|undefined,kind:'slip'|'selfie'){
  if(!file||busy)return;
  setReading(true);setMessage('');
  try{
   if(file.size>MAX_FILE||!(kind==='slip'?SLIP_TYPES:SELFIE_TYPES).includes(file.type))throw Error(kind==='slip'?'Choose a JPEG, PNG or PDF NIN slip up to 2 MB.':'Choose a JPEG or PNG selfie up to 2 MB.');
   const snapshot=await snapshotEvidence(file);
   if(kind==='slip')setSlip(snapshot);else setSelfie(snapshot);
  }catch(e){setMessage(e instanceof Error?e.message:'The file could not be read. Try again.');}
  finally{setReading(false);}
 }
 async function submit(){
  if(busy||!/^\d{11}$/.test(nin)||!validDob(dateOfBirth)||!slip||!selfie)return;
  setReading(true);setMessage('');
  try{
   const [a,b]=await Promise.all([verificationUploadPayload(slip),verificationUploadPayload(selfie)]);
   if(a.base64===b.base64)throw Error('Use a separate selfie and NIN slip.');
   onContinue({nin,dateOfBirth,ninSlip:{mime:a.mime,base64:a.base64},selfie:{mime:b.mime,base64:b.base64}});
  }catch(e){setMessage(e instanceof Error?e.message:'The evidence could not be prepared. Try again.');}
  finally{setReading(false);}
 }
 if(accepted)return <><Card className="reg-lock-card"><CheckCircle/>{status?.status==='verified'?'Identity verified':status?.method==='nin'?'NIN evidence under review':'Identity evidence under review'}</Card><Action disabled={busy} onClick={()=>onContinue()}>Continue</Action></>;
 if(!status)return <>{error?<><p className="reg-connection-error" role="alert">Unable to load identity verification status.</p><Action disabled={busy} onClick={onRetry}>Try again</Action></>:<p role="status" className="reg-muted reg-small">Checking identity verification…</p>}</>;
 return <>
  <Field label="National Identification Number (NIN)" placeholder="11 digits" value={nin} onChange={v=>setNin(v.replace(/\D/g,'').slice(0,11))} mode="numeric" maxLength={11} disabled={busy}/>
  <label className="reg-field"><span>Date of birth</span><input type="date" value={dateOfBirth} max={new Date().toISOString().slice(0,10)} min="1900-01-01" onChange={event=>setDateOfBirth(event.target.value)} disabled={busy} autoComplete="off"/></label>
  <div className="reg-nin-evidence">
   <Drop title={slip?'NIN slip added':'Upload NIN slip'} sub={slip?'Tap to change':'JPEG, PNG or PDF · up to 2 MB'} done={!!slip} onClick={()=>{if(!busy)slipInput.current?.click();}} icon="id"/>
   <Drop title={selfie?'Selfie added':'Take a selfie'} sub={selfie?'Tap to change':'Use a clear photo of your face'} done={!!selfie} onClick={()=>{if(!busy)selfieInput.current?.click();}}/>
   <input ref={slipInput} hidden type="file" accept="image/png,image/jpeg,application/pdf" aria-label="NIN slip file" onChange={event=>{void select(event.target.files?.[0],'slip');event.target.value='';}}/>
   <input ref={selfieInput} hidden type="file" accept="image/png,image/jpeg" capture="user" aria-label="Selfie file" onChange={event=>{void select(event.target.files?.[0],'selfie');event.target.value='';}}/>
  </div>
  <Card className="reg-lock-card"><Icon name="lock" size={16}/>Your NIN evidence is submitted for identity review. Guests never see it.</Card>
  {message&&<p className="reg-connection-error" role="alert">{message}</p>}
  <Action disabled={busy||!/^\d{11}$/.test(nin)||!validDob(dateOfBirth)||!slip||!selfie} onClick={()=>void submit()}>Continue</Action>
 </>;
}
