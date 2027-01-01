'use client';
import {useCallback,useEffect,useState,type FormEvent} from 'react';
import {authPost} from '@faji/web-auth/client';
import {adminRequest} from '../../lib/admin-api';
import {Button} from '../ui/button';
import {Input} from '../ui/input';

type Provider={region:string;port:465|587|2465|2587;sender:string};
type Status={managed:boolean;configured:boolean;revision:string|null;draft:Provider|null;active:Provider|null;testedAt:string|null;canActivate:boolean};
const path='admin/settings/email';
type Action='save'|'test'|'activate'|'disable';

export default function EmailSettings(){
 const [status,setStatus]=useState<Status|null>(null),[error,setError]=useState(''),[message,setMessage]=useState('');
 const [busy,setBusy]=useState(false),[recovery,setRecovery]=useState(false);
 const refresh=useCallback(async()=>{try{setStatus(await adminRequest<Status>(path));}catch{setError('Could not load email configuration.');}},[]);
 useEffect(()=>{void refresh();},[refresh]);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(busy||!status?.revision)return;
  const form=event.currentTarget,data=new FormData(form);
  const action=(event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') as Action;
  if(action==='test'&&!window.confirm('Send one email to the verified Head Administrator mailbox?'))return;
  if(action==='activate'&&!window.confirm('Have you received the test email and checked the sender? Activate this draft for transactional email?'))return;
  if(action==='disable'&&!window.confirm('Disable transactional email, including verification, recovery, and staff invitation/reset delivery?'))return;
  const password=String(data.get('reauthPassword')??''),code=String(data.get('code')??'').trim();
  if(!password||!code){setError('Enter your account password and authenticator or recovery code.');return;}
  setBusy(true);setError('');setMessage('');
  try{
   await authPost('faji/step-up',{password,...(recovery?{backupCode:code}:{code})});
   const revision=status.revision;
   const next=action==='save'?await adminRequest<Status>(path,{revision,region:String(data.get('region')??'').trim(),port:Number(data.get('port')),sender:String(data.get('sender')??'').trim(),username:String(data.get('username')??'').trim(),password:String(data.get('smtpPassword')??'')}):
    action==='test'?await adminRequest<Status>(path+'/test',{revision}):
    await adminRequest<Status>(path+'/activation',{revision,enabled:action==='activate'});
   setStatus(next);
   setMessage(action==='save'?'Draft saved securely. Current delivery is unchanged.':action==='test'?'SMTP accepted the test. Check that it arrived in your mailbox before activating.':action==='activate'?'Email delivery activated.':'Email delivery disabled.');
  }catch(err){setError(err instanceof Error?err.message:'Email settings request failed.');await refresh();}
  finally{form.reset();setBusy(false);}
 }
 return <section className="mx-auto grid w-full max-w-xl gap-4 rounded-2xl border bg-card p-5 sm:p-7">
  <h2 className="text-xl font-semibold">Email configuration</h2>
  <p className="text-sm text-muted-foreground">Amazon SES · Transactional email</p>
  {status&&!status.managed?<p className="text-sm">Dashboard-managed delivery is not enabled in this environment. Existing mail configuration is unchanged.</p>:status?<form key={status.revision??'initial'} onSubmit={submit} className="grid gap-4" autoComplete="off">
   <p className="text-sm"><strong>{status.active?'Delivery active':'Delivery disabled'}</strong>{status.active?' · '+status.active.sender+' · '+status.active.region:''}</p>
   <p className="text-sm text-muted-foreground">Save and test a new draft before activating. A new draft does not interrupt active mail. Credentials are encrypted and never shown again.</p>
   <label className="grid gap-2 text-sm font-medium">SES region<Input name="region" maxLength={32} defaultValue={status.draft?.region??''} placeholder="eu-north-1" disabled={busy}/></label>
   <label className="grid gap-2 text-sm font-medium">TLS port<select name="port" className="rounded-md border bg-background p-2" defaultValue={status.draft?.port??2465} disabled={busy}><option value={2465}>2465 (TLS)</option><option value={2587}>2587 (STARTTLS required)</option><option value={587}>587 (STARTTLS required)</option><option value={465}>465 (TLS)</option></select></label>
   <label className="grid gap-2 text-sm font-medium">Verified sender address<Input name="sender" type="email" maxLength={254} defaultValue={status.draft?.sender??''} placeholder="auth@fajify.com" disabled={busy}/></label>
   <label className="grid gap-2 text-sm font-medium">SMTP username<Input name="username" type="password" autoComplete="new-password" maxLength={128} disabled={busy}/></label>
   <label className="grid gap-2 text-sm font-medium">SMTP password<Input name="smtpPassword" type="password" autoComplete="new-password" maxLength={256} disabled={busy}/></label>
   <p className="text-xs text-muted-foreground">Use SES SMTP credentials, not an AWS console password or general AWS API secret. Both credential fields are required when saving or rotating.</p>
   <div className="border-t pt-4 grid gap-3">
    <h3 className="font-semibold">Confirm Head Administrator access</h3>
    <p className="text-xs text-muted-foreground">Enroll an authenticator in <a className="underline" href="/account-security">Account security</a> before changing email settings.</p>
    <label className="grid gap-2 text-sm font-medium">Account password<Input name="reauthPassword" type="password" autoComplete="current-password" required disabled={busy}/></label>
    <label className="grid gap-2 text-sm font-medium">{recovery?'Recovery code':'Authenticator code'}<Input name="code" type="password" autoComplete="one-time-code" required disabled={busy}/></label>
    <label className="flex gap-2 text-sm"><input type="checkbox" checked={recovery} onChange={e=>setRecovery(e.target.checked)} disabled={busy}/>Use a recovery code</label>
    <Button type="submit" value="save" disabled={busy}>Save draft</Button>
    {status.draft&&<><p className="text-sm">Draft: {status.draft.sender} · {status.draft.region}{status.testedAt?' · SMTP test accepted':''}</p><Button type="submit" value="test" variant="outline" disabled={busy}>Send test to Head Administrator</Button></>}
    {status.canActivate&&<Button type="submit" value="activate" disabled={busy}>Activate tested draft</Button>}
    {status.active&&<Button type="submit" value="disable" variant="destructive" disabled={busy}>Disable email delivery</Button>}
   </div>
  </form>:!error?<p>Loading email configuration…</p>:null}
  {message&&<p role="status" className="text-sm">{message}</p>}
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
  <Button type="button" variant="outline" disabled={busy} onClick={()=>{setError('');void refresh();}}>Reload settings</Button>
 </section>;
}
