'use client';
import {useRef,useState} from 'react';
import {authPost} from '@faji/web-auth/client';
import {platform,requestKey} from '@faji/web-ui/client';
import {useBusinessLanguage} from './businessLanguage';
import {formatPayoutMinor} from './payoutAmounts';
export type LiveSettlement={available:boolean;status?:string;reviewId?:string;accountLast4?:string;eligibleMinor?:string};
type Pending={reviewId:string;expectedAmountMinor:string;requestKey:string};
const pendingKey=(root:string)=>'fajify:live-withdrawal:'+root;
function pendingRead(root:string):Pending|null{
 try{const p=JSON.parse(sessionStorage.getItem(pendingKey(root))??'null');return p&&typeof p.reviewId==='string'&&typeof p.requestKey==='string'&&/^[1-9][0-9]{0,15}$/.test(p.expectedAmountMinor)?p:null;}catch{return null;}
}
export function hasPendingWithdrawal(root:string,reviewId:string|undefined){return !!reviewId&&pendingRead(root)?.reviewId===reviewId;}
export function LiveSettlementControls({root,state,action,canWithdraw,onChanged,onCancel}:{root:string;state:LiveSettlement;action:'activate'|'withdraw';canWithdraw:boolean;onChanged:()=>void;onCancel?:()=>void}){
 const {tr}=useBusinessLanguage();
 const [confirm,setConfirm]=useState(false),[password,setPassword]=useState(''),[code,setCode]=useState(''),[error,setError]=useState(''),[receipt,setReceipt]=useState('');
 const [storedPending,setPending]=useState<Pending|null>(()=>action==='withdraw'?pendingRead(root):null);
 const pending=storedPending?.reviewId===state.reviewId?storedPending:null;
 const [busy,setBusy]=useState(false),lock=useRef(false);
 const amount=pending?.expectedAmountMinor??state.eligibleMinor??'0';
 const formatted=/^[0-9]{1,16}$/.test(amount)?formatPayoutMinor(BigInt(amount)):'—';
 const eligible=state.status==='active'&&/^[1-9][0-9]{0,15}$/.test(amount);
 const valid=!!state.reviewId&&state.available&&canWithdraw&&(action==='activate'?state.status==='reviewed':state.status==='active'&&(eligible||!!pending));
 async function submit(){
  if(!valid||lock.current||!password||!/^\d{6}$/.test(code))return;
  lock.current=true;setBusy(true);setError('');
  try{
   await authPost('faji/step-up',{password,code});
   if(action==='activate'){await platform(root+'/live-settlement/activate',{reviewId:state.reviewId});setReceipt('Settlement account activated.');}
   else{
    const payload=pending??{reviewId:state.reviewId!,expectedAmountMinor:amount,requestKey:requestKey()};
    // Store before sending; a response can be lost after the money was reserved.
    sessionStorage.setItem(pendingKey(root),JSON.stringify(payload));setPending(payload);
    const result=await platform<{id:string;amountMinor:string;status:string}>(root+'/live-settlement/withdraw',payload);
    if(result.amountMinor!==payload.expectedAmountMinor||!result.id)throw Error('Withdrawal status could not be confirmed.');
    sessionStorage.removeItem(pendingKey(root));setPending(null);
    setReceipt('Withdrawal recorded. Check transaction history for its status.');
   }
   setConfirm(false);onChanged();
  }catch(e){setError(e instanceof Error?e.message:'Unable to complete request.');}
  finally{setPassword('');setCode('');setBusy(false);lock.current=false;}
 }
 if(receipt)return <p role="status">{tr(receipt)}</p>;
 if(!valid)return null;
 if(!confirm)return <div className="payout-review"><p>{tr(action==='activate'?'Your settlement account has been reviewed.':'Confirm the full eligible balance before withdrawing.')}</p><button className="payout-button payout-primary" type="button" onClick={()=>setConfirm(true)}>{tr(action==='activate'?'Activate settlement account':pending?'Check previous withdrawal':'Withdraw eligible balance')}</button></div>;
 return <form method="post" action="/api/auth/unavailable" className="payout-review" onSubmit={e=>{e.preventDefault();void submit();}}>
  <h3>{tr(action==='activate'?'Activate settlement account':'Confirm withdrawal')}</h3>
  {action==='withdraw'&&<p>{formatted} · ••••••{state.accountLast4}</p>}
  <p>{tr('Confirm with your password and enrolled authenticator.')}</p>
  <label>{tr('Password')}<input type="password" value={password} disabled={busy} autoComplete="current-password" required onChange={e=>setPassword(e.target.value)}/></label>
  <label>{tr('Authenticator code')}<input value={code} disabled={busy} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,6))}/></label>
  {pending&&<p>{tr('Retry uses the original withdrawal request.')}</p>}
  {error&&<p role="alert">{tr(error)}</p>}
  <div className="payout-review-actions">
   <button type="button" className="payout-button" disabled={busy} onClick={()=>{setPassword('');setCode('');setError('');setConfirm(false);onCancel?.();}}>{tr('Cancel')}</button>
   <button type="submit" className="payout-button payout-primary" disabled={busy||!password||!/^\d{6}$/.test(code)}>{tr(busy?'Verifying…':action==='activate'?'Activate':'Confirm withdrawal')}</button>
  </div>
 </form>;
}
