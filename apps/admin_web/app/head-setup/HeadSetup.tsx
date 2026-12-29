'use client';
import {useCallback,useEffect,useState,type FormEvent} from 'react';
import {authPost} from '@faji/web-auth/client';
import {Button} from '../../components/ui/button';
import {Input} from '../../components/ui/input';

type Status={email:string;emailVerified:boolean;mfaEnrolled:boolean};
const path='/api/platform/admin/head-bootstrap';
const smtpMessages:Readonly<Record<string,string>>={
 SMTP_AUTH_REJECTED:'SES rejected SMTP authentication. Check the region-specific SMTP username and password (not AWS console credentials).',
 SMTP_AUTH_REQUIRED:'SES reports that SMTP authentication was required but not completed. Contact the operator.',
 SMTP_ACCOUNT_NOT_SUBSCRIBED:'SES reports that the AWS account associated with these SMTP credentials is not subscribed to SES. Check the account and region.',
 SMTP_PERMISSION_DENIED:'SES denied the SMTP user permission to send mail. Check its ses:SendRawEmail permission and sending identity policy.',
 SMTP_IDENTITY_UNVERIFIED:'SES reports an unverified sending identity or recipient restriction. Check the verified domain and production access in this region.',
 SMTP_AUTH_FAILED:'SMTP authentication could not complete. Check the SES SMTP credentials and authentication method.',
 SMTP_TEMPORARY:'SES returned a temporary SMTP failure. Wait before retrying; no verification code was confirmed.',
 SMTP_SENDER_REJECTED:'SES rejected the sender address. Check the verified domain and sending permissions in this region.',
 SMTP_RECIPIENT_REJECTED:'SES rejected the mailbox recipient. Check SES sending permissions and account restrictions.',
 SMTP_MESSAGE_REJECTED:'SES rejected the message. Check the sending identity, SES account status and SMTP user sending permissions.',
 SMTP_TLS_FAILED:'SMTP TLS verification or negotiation failed. Check the selected region and TLS port.',
 SMTP_CONNECTION_FAILED:'The SMTP connection could not complete. Check the region, port and network connectivity.',
 SMTP_UNKNOWN:'SMTP delivery could not be confirmed. No verification code was confirmed; contact the operator.',
};
async function request<T>(suffix='',data?:unknown){
 const response=await fetch(path+suffix,{method:data===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json'},...(data===undefined?{}:{body:JSON.stringify(data)})});
 if(response.status===503&&suffix==='/request'){
  let diagnostic:string|undefined;
  try{
   const body=await response.json();
   if(typeof body?.diagnostic==='string'&&Object.hasOwn(smtpMessages,body.diagnostic))diagnostic=body.diagnostic;
  }catch{/* Never render arbitrary provider messages. */}
  if(diagnostic)throw Error(smtpMessages[diagnostic]);
 }
 if(!response.ok)throw Error(response.status===401?'Sign in to continue.':response.status===403?'Head setup is unavailable for this account or requires fresh MFA.':response.status===429?'Please wait before trying again.':'The request could not be confirmed. Check your details and retry.');
 return await response.json() as T;
}
export default function HeadSetup(){
 const [status,setStatus]=useState<Status|null>(null),[checking,setChecking]=useState(true),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 const [loginFactor,setLoginFactor]=useState(false),[backup,setBackup]=useState(false),[setupKey,setSetupKey]=useState(''),[codes,setCodes]=useState<string[]>([]),[sent,setSent]=useState(false);
 const refresh=useCallback(async()=>{try{setStatus(await request<Status>());}catch{setStatus(null);}finally{setChecking(false);}},[]);
 useEffect(()=>{void refresh();},[refresh]);
 async function submit(event:FormEvent<HTMLFormElement>,action:'login'|'challenge'|'enroll'|'finish'|'send'|'verify'){
  event.preventDefault();if(busy)return;
  const form=event.currentTarget,data=new FormData(form),value=(name:string)=>String(data.get(name)??'');
  setBusy(true);setError('');setMessage('');
  try{
   if(action==='login'){
    const result=await authPost('sign-in/email',{email:value('email').trim(),password:value('password')},'admin');
    if(result.twoFactorRedirect){setLoginFactor(true);return;}
    const s=await request<Status>();setStatus(s);
   }else if(action==='challenge'){
    await authPost('two-factor/'+(backup?'verify-backup-code':'verify-totp'),{code:value('code').trim(),trustDevice:false});
    setLoginFactor(false);setStatus(await request<Status>());
   }else if(action==='enroll'){
    const result=await authPost('two-factor/enable',{password:value('password')});
    if(!result.totpURI||!result.backupCodes)throw Error('Authenticator setup was not confirmed.');
    setSetupKey(new URL(result.totpURI).searchParams.get('secret')??'');setCodes(result.backupCodes);
   }else if(action==='finish'){
    await authPost('two-factor/verify-totp',{code:value('code').trim(),trustDevice:false});
    setSetupKey('');setStatus(await request<Status>());setMessage('Authenticator verified. Save your recovery codes offline.');
   }else{
    const proof=value('factor').trim();await authPost('faji/step-up',{password:value('password'),...(backup?{backupCode:proof}:{code:proof})});
    if(action==='send'){
     await request('/request',{region:value('region').trim(),port:Number(value('port')),sender:value('sender').trim(),username:value('username').trim(),password:value('smtpPassword')});
     setSent(true);setMessage('SES accepted the verification message. Check your Head Administrator Gmail inbox.');
    }else{
     await request('/verify',{code:value('emailCode').trim()});setStatus(await request<Status>());setMessage('Mailbox verified. Head privileges remain locked until the operator completes final activation.');
    }
   }
  }catch(e){setError(e instanceof Error?e.message:'Request failed.');}
  finally{form.reset();setBusy(false);}
 }
 function factorFields(){return <><label className="grid gap-2 text-sm">Account password<Input name="password" type="password" autoComplete="current-password" required/></label><label className="grid gap-2 text-sm">{backup?'Recovery code':'Fresh authenticator code'}<Input name="factor" autoComplete="one-time-code" required/></label><label className="flex gap-2 text-sm"><input type="checkbox" checked={backup} onChange={e=>setBackup(e.target.checked)}/>Use a recovery code</label></>}
 return <main className="mx-auto grid max-w-xl gap-5 px-5 py-10">
  <h1 className="text-2xl font-semibold">Head Administrator setup</h1>
  <p className="text-sm text-muted-foreground">First-time setup only. This screen cannot grant administrator privileges or enable platform email.</p>
  {checking?<p>Checking account…</p>:!status?<form method="post" action="/api/auth/unavailable" className="grid gap-3 border rounded-xl p-5" onSubmit={e=>void submit(e,loginFactor?'challenge':'login')}>
   {loginFactor?<><label className="grid gap-2 text-sm">{backup?'Recovery code':'Authenticator code'}<Input name="code" autoComplete="one-time-code" required/></label><label className="flex gap-2 text-sm"><input type="checkbox" checked={backup} onChange={e=>setBackup(e.target.checked)}/>Use a recovery code</label></>:<><label className="grid gap-2 text-sm">Head work email<Input name="email" type="email" autoComplete="username" required/></label><label className="grid gap-2 text-sm">Your password<Input name="password" type="password" autoComplete="current-password" required/></label></>}
   <Button disabled={busy}>{loginFactor?'Verify authenticator':'Sign in to setup'}</Button>
  </form>:<>
   <p className="rounded-lg border p-3 text-sm">{status.email} · Authenticator {status.mfaEnrolled?'verified':'not enrolled'} · Mailbox {status.emailVerified?'verified':'not verified'}</p>
   {!status.mfaEnrolled&&!setupKey&&<form method="post" action="/api/auth/unavailable" className="grid gap-3 border rounded-xl p-5" onSubmit={e=>void submit(e,'enroll')}>
    <h2 className="font-semibold">1. Enroll an authenticator</h2><p className="text-sm">Use the password you just chose. Add the generated setup key to an authenticator app.</p>
    <label className="grid gap-2 text-sm">Account password<Input name="password" type="password" autoComplete="current-password" required/></label><Button disabled={busy}>Generate authenticator key</Button>
   </form>}
   {setupKey&&<form method="post" action="/api/auth/unavailable" className="grid gap-3 border rounded-xl p-5" onSubmit={e=>void submit(e,'finish')}>
    <p className="text-sm">Add this time-based key to your authenticator app:</p><code className="break-all rounded border p-3">{setupKey}</code>
    <label className="grid gap-2 text-sm">Authenticator code<Input name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required/></label><Button disabled={busy}>Verify enrollment</Button>
   </form>}
   {codes.length>0&&<section className="border rounded-xl p-5 grid gap-3"><h2 className="font-semibold">Recovery codes</h2><p className="text-sm">Store these offline. Never send them in chat. Each works once.</p><pre className="break-all whitespace-pre-wrap">{codes.join('\n')}</pre><Button type="button" variant="outline" onClick={()=>setCodes([])}>I saved my codes</Button></section>}
   {status.mfaEnrolled&&!status.emailVerified&&<><form method="post" action="/api/auth/unavailable" className="grid gap-3 border rounded-xl p-5" onSubmit={e=>void submit(e,'send')}>
    <h2 className="font-semibold">2. Verify your mailbox</h2><p className="text-sm">Use approved Amazon SES SMTP credentials to send one verification email to {status.email}. Credentials are used only for this request, never saved. This does not activate platform mail.</p>
    <label className="grid gap-2 text-sm">SES region<Input name="region" placeholder="eu-north-1" required maxLength={32}/></label>
    <label className="grid gap-2 text-sm">TLS port<select name="port" defaultValue={2465} className="border rounded p-2"><option value={2465}>2465 (TLS)</option><option value={2587}>2587 (STARTTLS)</option><option value={587}>587 (STARTTLS)</option><option value={465}>465 (TLS)</option></select></label>
    <label className="grid gap-2 text-sm">Verified sender address<Input name="sender" type="email" placeholder="auth@fajify.com" required/></label>
    <label className="grid gap-2 text-sm">SES SMTP username<Input name="username" type="password" autoComplete="new-password" required/></label>
    <label className="grid gap-2 text-sm">SES SMTP password<Input name="smtpPassword" type="password" autoComplete="new-password" required/></label>
    {factorFields()}<Button disabled={busy}>Send verification code to my mailbox</Button>
   </form>
   <form method="post" action="/api/auth/unavailable" className="grid gap-3 border rounded-xl p-5" onSubmit={e=>void submit(e,'verify')}>
    <h2 className="font-semibold">3. Confirm the email code</h2><p className="text-sm">{sent?'Enter the eight-digit code from Gmail.':'If you already requested a code, enter it here.'}</p>
    <label className="grid gap-2 text-sm">Email verification code<Input name="emailCode" inputMode="numeric" pattern="[0-9]{8}" autoComplete="one-time-code" required/></label>{factorFields()}<Button disabled={busy}>Verify mailbox</Button>
   </form></>}
   {status.mfaEnrolled&&status.emailVerified&&<p className="border rounded p-4 text-sm">Both authentication proofs are complete. Contact the operator to finish assigning Head Administrator access.</p>}
  </>}
  {message&&<p role="status" className="text-sm">{message}</p>}{error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
 </main>;
}
