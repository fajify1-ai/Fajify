'use client';
import {useCallback,useEffect,useState,type FormEvent} from 'react';
import {adminRequest} from '../../lib/admin-api';
import {Button} from '../ui/button';
import {Input} from '../ui/input';
import {confirmProviderAccess,ProviderReauthFields} from './ProviderReauth';

type Status={source:'dashboard'|'environment';configured:boolean;saved:boolean;enabled:boolean;deliveryAllowed:boolean;unreadable:boolean;revision:string;storageKeyConfigured:boolean;webhookOriginApproved:boolean};
const path='admin/settings/providers';
export default function ProviderSettings(){
 const [status,setStatus]=useState<Status|null>(null),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const refresh=useCallback(async()=>{try{setStatus(await adminRequest<Status>(path));}catch{setStatus(null);setError('Platform settings could not be loaded. Confirm Head Administrator access.');}},[]);
 useEffect(()=>{void refresh();},[refresh]);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!status||busy)return;
  const form=event.currentTarget,data=new FormData(form),enabled=data.has('enabled');
  const url=String(data.get('url')??'').trim(),secret=String(data.get('secret')??'');
  if(enabled&&!status.enabled&&!window.confirm('Enable SMS delivery using this approved webhook? This may incur provider charges.'))return;
  setBusy(true);setError('');setMessage('');
  try{
   await confirmProviderAccess(data);
   const next=await adminRequest<Status>(path+'/sms',{revision:status.revision,enabled,...(url?{url}:{}),...(secret?{secret}:{})});
   setStatus(next);setMessage(next.enabled?'SMS connection settings saved. Delivery has not been tested.':'SMS delivery disabled.');
  }catch{setError('SMS settings could not be saved. Check the approved webhook, storage configuration and authenticator, then try again.');await refresh();}
  finally{form.reset();setBusy(false);}
 }
 return <>
 <section className="mx-auto grid w-full max-w-xl gap-3 rounded-2xl border bg-card p-5 sm:p-7">
  <h2 className="text-xl font-semibold">Verification &amp; credential storage</h2>
  <p className="text-sm"><strong>{status?status.storageKeyConfigured?'Encryption root configured':'Encryption root not configured':'Checking configuration…'}</strong></p>
  <p className="text-sm text-muted-foreground">This server-held key protects identity documents and encrypted Maps, Firebase and SMS settings. Its value is never displayed or changed here. An authorized deployment operator must restore the original key through secure configuration; replacing it may make existing records unreadable.</p>
  {status?.storageKeyConfigured&&<p className="text-xs text-muted-foreground">A configured key does not establish that previously encrypted records can be opened.</p>}
 </section>
 <section className="mx-auto grid w-full max-w-xl gap-4 rounded-2xl border bg-card p-5 sm:p-7">
  <h2 className="text-xl font-semibold">SMS webhook</h2>
  <p className="text-sm text-muted-foreground">Optional SMS delivery for supported account workflows. Business registration uses email.</p>
  {status?<form key={status.revision} onSubmit={submit} className="grid gap-4" autoComplete="off">
   <p className="text-sm"><strong>{status.enabled&&status.deliveryAllowed&&status.configured?'Enabled':status.enabled?'Unavailable':'Disabled'}</strong> · {status.source==='environment'?'Server configuration':'Dashboard configuration'} · {status.configured?'Credentials configured':'Credentials not available'}</p>
   {!status.deliveryAllowed&&<p className="text-sm text-muted-foreground">Delivery is disabled by the deployment operator.</p>}
   {status.unreadable&&<p className="text-sm text-destructive">Existing encrypted settings cannot be read. Restore the original encryption key before replacing any credentials.</p>}
   {!status.webhookOriginApproved&&<p className="text-sm text-muted-foreground">An authorized deployment operator must approve a webhook origin before new SMS credentials can be stored.</p>}
   <label className="grid gap-2 text-sm font-medium">Approved HTTPS webhook URL<Input name="url" type="password" autoComplete="new-password" maxLength={2048} spellCheck={false} placeholder={status.configured?'Saved · enter to replace':'Enter URL'} disabled={busy||status.unreadable||!status.storageKeyConfigured||!status.webhookOriginApproved}/></label>
   <label className="grid gap-2 text-sm font-medium">Webhook bearer secret<Input name="secret" type="password" autoComplete="new-password" minLength={16} maxLength={512} spellCheck={false} placeholder={status.configured?'Saved · enter to replace':'Enter secret'} disabled={busy||status.unreadable||!status.storageKeyConfigured||!status.webhookOriginApproved}/></label>
   <p className="text-xs text-muted-foreground">Saved credentials are encrypted and never returned to the dashboard. Leave both blank to keep current values. A provider host change requires a new secret.</p>
   <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="enabled" defaultChecked={status.enabled} disabled={busy||(!status.enabled&&(!status.storageKeyConfigured||status.unreadable||!status.webhookOriginApproved))}/>Enable SMS delivery</label>
   <ProviderReauthFields busy={busy}/>
   <Button disabled={busy}>{busy?'Saving…':'Save SMS settings'}</Button>
  </form>:!error?<p className="text-sm text-muted-foreground">Checking configuration…</p>:null}
  {message&&<p role="status" className="text-sm">{message}</p>}
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
  <Button type="button" variant="outline" disabled={busy} onClick={()=>{setError('');void refresh();}}>Reload settings</Button>
 </section>
 </>;
}
