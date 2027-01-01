'use client';
import {useEffect,useRef,useState} from 'react';
import {authPost} from '@faji/web-auth/client';
import {AuthShell} from './AuthPage';
import {useBusinessLanguage} from './businessLanguage';

const validCode=(code:string)=>/^[A-Za-z0-9_-]{24}$/.test(code);
export default function BusinessRecovery({backHref='/login',enabled=false}:{backHref?:string;enabled?:boolean}){
 const {tr}=useBusinessLanguage();
 const [email,setEmail]=useState(''),[code,setCode]=useState(''),[password,setPassword]=useState('');
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[completed,setCompleted]=useState(false);
 const lock=useRef(false);
 useEffect(()=>{
  if(!enabled)return;
  const url=new URL(window.location.href);
  const token=url.searchParams.get('token'),error=url.searchParams.get('error');
  // The transactional email link may prefill the same code field. Remove the
  // token from the browser address immediately, without storing it on disk.
  if(token||error){
   url.searchParams.delete('token');url.searchParams.delete('error');
   window.history.replaceState(null,'',(url.pathname==='/business/recover'?'/recover':url.pathname)+url.search+url.hash);
   if(token&&validCode(token))setCode(token);
   else setMessage('Invalid or expired recovery code.');
  }
 },[enabled]);
 async function send(){
  if(!enabled||lock.current||completed)return;
  const address=email.trim();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)||address.length>254){setMessage('Enter a valid email address.');return;}
  lock.current=true;setBusy(true);setMessage('');
  try{
   await authPost('request-password-reset',{email:address,redirectTo:window.location.origin+'/business/recover'},'business');
   setMessage('If the account exists, a recovery email has been sent.');
  }catch{setMessage('Password recovery is temporarily unavailable. Please try again.');}
  finally{lock.current=false;setBusy(false);}
 }
 async function save(){
  if(!enabled||lock.current||completed)return;
  if(!validCode(code.trim())){setMessage('Invalid or expired recovery code.');return;}
  if(password.length<12||password.length>128){setMessage('Enter a new password of at least 12 characters.');return;}
  lock.current=true;setBusy(true);setMessage('');
  try{
   await authPost('reset-password',{token:code.trim(),newPassword:password},'business');
   setCode('');setPassword('');setCompleted(true);setMessage('Password updated. You can sign in.');
  }catch{setMessage('Unable to reset password. Check your recovery code or request a new one.');}
  finally{lock.current=false;setBusy(false);}
 }
 return <AuthShell optimized mode="recover" backHref={backHref}><main className="auth-form-page">
  <h1>{tr('Reset your password')}</h1>
  {!enabled?<p className="v2-recovery-unavailable">{tr('Password recovery is unavailable.')}</p>:<p className="v2-recovery-unavailable" role="status" aria-live="polite">{tr(message||'Enter your email to request a password reset.')}</p>}
  <div className="v2-recovery-fields">
   <label>{tr(enabled?'Email address':'Phone or email')}<input type={enabled?'email':'text'} placeholder={tr(enabled?'Email address':'Phone or email')} autoComplete={enabled?'email':'off'} maxLength={254} value={email} onChange={e=>setEmail(e.target.value)}/></label>
   <button type="button" className="v2-recovery-send" disabled={!enabled||busy||completed} onClick={()=>void send()}>{tr('Send me a code')}</button>
   <label>{tr('Code')}<input placeholder={tr(enabled?'Recovery code from email':'6-digit code')} autoComplete="off" spellCheck={false} maxLength={24} value={code} onChange={e=>setCode(e.target.value)}/></label>
   <label>{tr('New password')}<input type="password" placeholder={tr('At least 12 characters')} autoComplete="new-password" maxLength={128} value={password} onChange={e=>setPassword(e.target.value)}/></label>
   <button type="button" disabled={!enabled||busy||completed} onClick={()=>void save()}>{tr('Save new password')}</button>
  </div>
 </main></AuthShell>;
}
