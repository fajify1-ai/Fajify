'use client';
import {useEffect,useRef,useState} from 'react';
import {journey} from './journeys';
import {Action,Card,CheckCircle,Field,Icon} from './RegistrationJourney';

export type PayoutDetails={bankName:string;accountNumber:string;accountName:string;bankCode?:string};
export type PayoutAccount=PayoutDetails&{draftRevision:number;verification:'manual';locked?:boolean};
type Bank={name:string;code?:string};
const endpoint='business/onboarding/draft/current/payout-account';
const fallbackBanks:Bank[]=['GTBank','Access Bank','Zenith Bank','Opay','Moniepoint'].map(name=>({name}));
const empty:PayoutDetails={bankName:'',accountNumber:'',accountName:''};
const selection=(b:Bank)=>b.code?'code:'+b.code:'name:'+b.name;

export default function RegistrationPayout({revision,initial,disabled,onContinue}:{revision:number;initial?:PayoutAccount|null;disabled:boolean;onContinue:(details:PayoutDetails|null,hadSaved:boolean)=>void}){
 const [details,setDetails]=useState<PayoutDetails>(initial??empty);
 const [hadSaved,setHadSaved]=useState(!!initial),[locked,setLocked]=useState(initial?.locked===true);
 const [loaded,setLoaded]=useState(initial!==undefined),[loadError,setLoadError]=useState(false),[retry,setRetry]=useState(0);
 const [banks,setBanks]=useState<Bank[]>(fallbackBanks),[providerBanks,setProviderBanks]=useState(false);
 const [lookup,setLookup]=useState<'idle'|'loading'|'found'|'manual'>('idle');
 const [resolvedName,setResolvedName]=useState('');
 const manuallyEdited=useRef(!!initial?.accountName),lookupGeneration=useRef(0);
 useEffect(()=>{
  if(initial!==undefined)return;
  let active=true;setLoaded(false);setLoadError(false);
  journey<PayoutAccount|null>(endpoint).then(value=>{
   if(!active)return;
   if(value){setDetails(value);setHadSaved(true);setLocked(value.locked===true);manuallyEdited.current=true;}else{setDetails(empty);setHadSaved(false);setLocked(false);}
   setLoaded(true);
  }).catch(()=>{if(active)setLoadError(true);});
  return ()=>{active=false;};
 },[initial,retry]);
 useEffect(()=>{
  let active=true;
  journey<Bank[]>(endpoint+'/banks').then(value=>{
   if(!active||!Array.isArray(value))return;
   const valid=value.filter(b=>typeof b.name==='string'&&b.name.length>0&&typeof b.code==='string'&&/^\d{3,6}$/.test(b.code));
   if(valid.length){setBanks(valid);setProviderBanks(true);}
  }).catch(()=>{/* Manual bank entry works when the provider is unavailable. */});
  return ()=>{active=false;};
 },[]);
 useEffect(()=>{
  const generation=++lookupGeneration.current;
  const bankCode=details.bankCode,accountNumber=details.accountNumber;
  if(!loaded||!providerBanks||!bankCode||!/^\d{10}$/.test(accountNumber)){setLookup('idle');return;}
  const timer=window.setTimeout(()=>{
   setLookup('loading');
   journey<{accountName:string;accountNumber:string;bankCode:string}>(endpoint+'/resolve',{draftRevision:revision,bankCode,accountNumber}).then(value=>{
    if(generation!==lookupGeneration.current)return;
    if(value.accountNumber!==accountNumber||value.bankCode!==bankCode||typeof value.accountName!=='string'||!value.accountName.trim()){setLookup('manual');return;}
    setResolvedName(value.accountName);
    if(!manuallyEdited.current)setDetails(previous=>({...previous,accountName:value.accountName}));
    setLookup('found');
   }).catch(()=>{if(generation===lookupGeneration.current)setLookup('manual');});
  },400);
  return ()=>{window.clearTimeout(timer);lookupGeneration.current++;};
 },[loaded,details.bankCode,details.accountNumber,providerBanks,revision]);
 function updateBankOrNumber(patch:Partial<PayoutDetails>){
  lookupGeneration.current++;setLookup('idle');setResolvedName('');
  setDetails(previous=>({...previous,...patch,...(!manuallyEdited.current?{accountName:''}:{})}));
 }
 const bankChoice=banks.find(b=>b.name===details.bankName&&(!b.code||b.code===details.bankCode));
 const selected=bankChoice?selection(bankChoice):details.bankName?'other':'';
 const [manualBank,setManualBank]=useState(false);
 const isOther=manualBank||selected==='other';
 const allEmpty=!details.bankName.trim()&&!details.accountNumber&&!details.accountName.trim();
 const valid=details.bankName.trim().length>=2&&details.bankName.trim().length<=120&&/^\d{10}$/.test(details.accountNumber)&&details.accountName.trim().length>=2&&details.accountName.trim().length<=120;
 const blocked=disabled||!loaded||locked;
 if(loadError)return <><p className="reg-connection-error" role="alert">Unable to load bank details.</p><Action onClick={()=>setRetry(n=>n+1)}>Try again</Action></>;
 return <div aria-busy={!loaded||undefined}>
  <label className="reg-field"><span>Bank</span><select aria-label="Bank" disabled={blocked} value={isOther?'other':selected} onChange={e=>{
   const key=e.target.value;setManualBank(key==='other');
   const bank=banks.find(b=>selection(b)===key);
   updateBankOrNumber({bankName:bank?.name??'',bankCode:bank?.code});
  }}><option value="">Choose bank</option>{banks.map(b=><option key={selection(b)} value={selection(b)}>{b.name}</option>)}<option value="other">Other bank</option></select></label>
  {isOther&&<Field label="Bank name" value={details.bankName} onChange={v=>updateBankOrNumber({bankName:v,bankCode:undefined})} maxLength={120} disabled={blocked}/>}
  <Field label="Account number" value={details.accountNumber} onChange={v=>updateBankOrNumber({accountNumber:v.replace(/\D/g,'').slice(0,10)})} mode="numeric" maxLength={10} disabled={blocked}/>
  <Field label="Account name" value={details.accountName} onChange={v=>{manuallyEdited.current=!!v.trim();setDetails(old=>({...old,accountName:v}));}} maxLength={120} disabled={blocked}/>
  {lookup==='loading'&&<p className="reg-muted reg-small reg-payout-status" role="status">Finding account name…</p>}
  {lookup==='found'&&resolvedName===details.accountName&&<Card className="reg-bank-match"><span><CheckCircle/><strong>{resolvedName}</strong></span><span>Account name found</span></Card>}
  {(lookup==='manual'||lookup==='found'&&resolvedName!==details.accountName)&&<p className="reg-muted reg-small reg-payout-status" role="status">Enter or confirm the account name manually.</p>}
  <Card className="reg-lock-card"><Icon name="lock" size={16}/>{locked?"Bank details are locked for this application.":"Only the owner can change this later."}</Card>
  <Action disabled={blocked||(!valid&&!allEmpty)} onClick={()=>onContinue(valid?{bankName:details.bankName.trim(),accountNumber:details.accountNumber,accountName:details.accountName.trim(),...(details.bankCode?{bankCode:details.bankCode}:{})}:null,hadSaved)}>Continue</Action>
 </div>;
}
