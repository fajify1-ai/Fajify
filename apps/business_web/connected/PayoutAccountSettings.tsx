'use client';
import {useState} from 'react';
import {useResource,platform} from '@faji/web-ui/client';
type Evidence={bankName:string;accountName:string;accountLast4:string;verification:'manual'};
export default function PayoutAccountSettings({business}:{business:string}){
 const path='business/onboarding/'+business+'/payout-account';
 const resource=useResource<{data:Evidence|null}>(path);
 const [bankName,setBankName]=useState(''),[accountNumber,setNumber]=useState(''),[accountName,setName]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[stored,setStored]=useState<Evidence|null>(null);
 const current=stored??resource.data?.data;
 if(resource.loading&&!stored)return <section className="faji-card" role="status">Loading bank details…</section>;
 if(resource.error&&!stored)return <section className="faji-card"><p role="alert">{resource.error}</p><button className="faji-outline" onClick={resource.reload}>Try again</button></section>;
 if(current)return <section className="faji-card"><h2>Bank account</h2><p><strong>{current.bankName}</strong></p><p>{current.accountName} · ••••••{current.accountLast4}</p><p>Details submitted for verification.</p></section>;
 return <section className="faji-card"><h2>Bank account</h2><form className="faji-stack" onSubmit={async e=>{e.preventDefault();if(busy)return;setBusy(true);setError('');try{const result=await platform<{data:Evidence}> (path,{bankName:bankName.trim(),accountName:accountName.trim(),accountNumber},'PUT');if(!result.data||result.data.accountLast4!==accountNumber.slice(-4))throw Error('Bank details could not be confirmed.');setStored(result.data);setNumber('');setName('');setBankName('');}catch(e){setError(e instanceof Error?e.message:'Unable to save bank details.');}finally{setBusy(false);}}}>
 <label>Bank name<input value={bankName} onChange={e=>setBankName(e.target.value)} maxLength={120} required autoComplete="off" disabled={busy}/></label>
 <label>Account number<input value={accountNumber} onChange={e=>setNumber(e.target.value.replace(/\D/g,'').slice(0,10))} inputMode="numeric" pattern="[0-9]{10}" maxLength={10} required autoComplete="off" disabled={busy}/></label>
 <label>Account name<input value={accountName} onChange={e=>setName(e.target.value)} maxLength={120} required autoComplete="off" disabled={busy}/></label>
 <p>Bank details are securely submitted for manual verification. This does not activate payouts.</p>
 <button className="faji-primary" disabled={busy||bankName.trim().length<2||accountName.trim().length<2||!/^\d{10}$/.test(accountNumber)}>{busy?'Saving…':'Save bank account'}</button>
 {error&&<p role="alert">{error}</p>}
 </form></section>;
}
