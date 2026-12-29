"use client";
import {useState,useRef} from 'react';
import {authPost} from './client';
export function SecuritySettings({deliveryDeferred=false,businessLayout=false,workspaceHref='/dashboard',translate=(message:string)=>message}:{translate?:(message:string)=>string;deliveryDeferred?:boolean;businessLayout?:boolean;workspaceHref?:'/dashboard'|'/customer#profile'|'/business/dashboard'}={}){
 const [password,setPassword]=useState(''),[code,setCode]=useState(''),[phone,setPhone]=useState(''),[backup,setBackup]=useState(''),[setup,setSetup]=useState(''),[codes,setCodes]=useState<string[]>([]),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const lock=useRef(false);
 const [lastAction,setLastAction]=useState('');
 async function run(action:string){if(lock.current)return;lock.current=true;setLastAction(action);setBusy(true);setMessage('');try{
  const data=action==='step-up'?await authPost('faji/step-up',{password,code:code||undefined,backupCode:backup||undefined}):action==='enable'?await authPost('two-factor/enable',{password}):action==='verify'?await authPost('two-factor/verify-totp',{code,trustDevice:false}):action==='disable'?await authPost('two-factor/disable',{password}):action==='codes'?await authPost('two-factor/generate-backup-codes',{password}):action==='send-phone'?await authPost('phone-number/send-otp',{phoneNumber:phone}):action==='verify-phone'?await authPost('phone-number/verify',{phoneNumber:phone,code,updatePhoneNumber:true,disableSession:true}):await authPost('faji/unlink-phone',{});
  if(data.totpURI)setSetup(new URL(data.totpURI).searchParams.get('secret')??'');if(data.backupCodes)setCodes(data.backupCodes);
  if(action==='verify'||action==='disable')setSetup('');setMessage('Completed. MFA is optional; verification is required to finish enrollment.');
 }catch(e){setMessage(e instanceof Error?e.message:'Request failed');}finally{setPassword('');setCode('');setBackup('');lock.current=false;setBusy(false);}}
 if(businessLayout){
  const action=(id:string,label:string,kind='secondary')=><button type="button" className={'v2-security-action '+kind} disabled={busy||(deliveryDeferred&&['send-phone','verify-phone'].includes(id))} onClick={()=>void run(id)}>{translate(label)}</button>;
  const feedback=(actions:string[])=>actions.includes(lastAction)?<div role="status" className="v2-security-status">{busy?translate('Working…'):message&&translate(message)}</div>:null;
  return <main className="v2-security-page">
   <header><h1>{translate('Account security')}</h1><p>{translate("MFA is optional for every role. Reauthenticate before changing a verified phone or removing MFA.")}</p></header>
   <section className="v2-security-group" aria-labelledby="security-identity-title">
    <h2 id="security-identity-title">{translate('Confirm your identity')}</h2>
    <label>{translate('Current password')}<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} disabled={busy}/></label>
    <label>{translate('Authenticator or phone code')}<input autoComplete="one-time-code" inputMode="numeric" value={code} onChange={e=>setCode(e.target.value)} disabled={busy}/></label>
    <label>{translate('MFA recovery code for reauthentication')}<input autoComplete="off" value={backup} onChange={e=>setBackup(e.target.value)} disabled={busy}/></label>
    {action('step-up','Reauthenticate','primary')}{feedback(['step-up'])}
   </section>
   <section className="v2-security-group" aria-labelledby="security-mfa-title">
    <h2 id="security-mfa-title">{translate('Authenticator and recovery')}</h2>
    <div className="v2-security-actions">{action('enable','Enroll authenticator')}{action('verify','Verify enrollment')}{action('codes','Replace recovery codes')}{action('disable','Disable MFA','danger')}</div>
    {setup&&<div className="v2-security-result"><p>{translate("Enter this setup key in your authenticator, then verify enrollment:")}</p><code>{setup}</code></div>}
    {feedback(['enable','verify','codes','disable'])}
    {codes.length>0&&<div className="v2-security-result"><p>{translate("Store these recovery codes offline. Each works once.")}</p><pre>{codes.join('\n')}</pre><button type="button" className="v2-security-action" onClick={()=>setCodes([])}>{translate("I saved my codes")}</button></div>}
   </section>
   <section className="v2-security-group" aria-labelledby="security-phone-title">
    <h2 id="security-phone-title">{translate('Phone number')}</h2>
    <label>{translate('Phone number')}<input disabled={deliveryDeferred||busy} type="tel" autoComplete="tel" value={phone} onChange={e=>setPhone(e.target.value)}/></label>
    <div className="v2-security-actions">{action('send-phone','Send phone OTP')}{action('verify-phone','Verify phone')}{action('unlink','Revoke phone','danger')}</div>
    {deliveryDeferred&&<p role="note">{translate("Email and SMS delivery are deferred. Phone verification is disabled; authenticator MFA and recovery codes remain available.")}</p>}{feedback(['send-phone','verify-phone','unlink'])}
   </section>
   <a className="v2-security-return" href={workspaceHref}>{translate('Workspace')} →</a>
  </main>;
 }
 return <main style={{maxWidth:560,margin:'48px auto',padding:24}}><h1>{translate("Account security")}</h1><p>{translate("MFA is optional for every role. Reauthenticate before changing a verified phone or removing MFA.")}</p>
 <p><label>{translate("Current password")} <input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label></p>
 <p><label>{translate("Authenticator or phone code")} <input autoComplete="one-time-code" value={code} onChange={e=>setCode(e.target.value)}/></label></p>
 <p><label>{translate("MFA recovery code for reauthentication")} <input autoComplete="off" value={backup} onChange={e=>setBackup(e.target.value)}/></label></p>
 <p><label>{translate("Phone number")} <input disabled={deliveryDeferred} type="tel" autoComplete="tel" value={phone} onChange={e=>setPhone(e.target.value)}/></label></p>
 <div>{[['step-up','Reauthenticate'],['enable','Enroll authenticator'],['verify','Verify enrollment'],['disable','Disable MFA'],['codes','Replace recovery codes'],['send-phone','Send phone OTP'],['verify-phone','Verify phone'],['unlink','Revoke phone']].map(([id,label])=><button key={id} disabled={busy||(deliveryDeferred&&['send-phone','verify-phone'].includes(id))} onClick={()=>run(id)}>{translate(label)}</button>)}</div>
 {setup&&<p>{translate("Enter this setup key in your authenticator, then verify enrollment:")} <code>{setup}</code></p>}
 {codes.length>0&&<div><p>{translate("Store these recovery codes offline. Each works once.")}</p><pre>{codes.join('\n')}</pre><button onClick={()=>setCodes([])}>{translate("I saved my codes")}</button></div>}
 {deliveryDeferred&&<p role="note">{translate("Email and SMS delivery are deferred. Phone verification is disabled; authenticator MFA and recovery codes remain available.")}</p>}
 <p role="status">{message&&translate(message)}</p><a href={workspaceHref}>{translate("Workspace")}</a> · <a href={workspaceHref==='/business/dashboard'?'/business/login':'/login'}>{translate("Sign in")}</a></main>;
}
