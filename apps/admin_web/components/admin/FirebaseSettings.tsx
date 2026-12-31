'use client';
import {useEffect,useState,type FormEvent} from 'react';
import {adminRequest} from '../../lib/admin-api';
import {Button} from '../ui/button';
import {Input} from '../ui/input';
import {confirmProviderAccess,ProviderReauthFields} from './ProviderReauth';

type Status={configured:boolean;androidConfigured:boolean;enabled:boolean;projectId:string|null;revision:string};
const path='admin/settings/firebase';
async function file(data:FormData,key:string,limit:number){
 const value=data.get(key);
 if(!(value instanceof File)||!value.name)return undefined;
 if(!value.size||value.size>limit)throw new Error('Choose a valid Firebase JSON file.');
 let raw:string;
 try{raw=await value.text();}catch{throw new Error('Could not read the selected JSON file.');}
 try{JSON.parse(raw);}catch{throw new Error('Choose a valid JSON file.');}
 return raw;
}

export default function FirebaseSettings({canWrite}:{canWrite:boolean}){
 const [status,setStatus]=useState<Status|null>(null);
 const [error,setError]=useState(''),[message,setMessage]=useState('');
 const [busy,setBusy]=useState(false),[reload,setReload]=useState(0);
 useEffect(()=>{
  let current=true;
  adminRequest<Status>(path).then(next=>{if(current)setStatus(next);})
   .catch(()=>{if(current)setError('Could not load push settings.');});
  return()=>{current=false;};
 },[reload]);
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!canWrite||!status||busy)return;
  const form=event.currentTarget,data=new FormData(form);
  setBusy(true);setError('');setMessage('');
  try{
   const android=await file(data,'android',65536);
   const service=await file(data,'service',16384);
   const payload={revision:status.revision,enabled:data.has('enabled'),android,service};
   if(new TextEncoder().encode(JSON.stringify(payload)).length>65536)throw new Error('The combined configuration exceeds the 64 KB upload limit.');
   if(payload.enabled&&!status.enabled&&!window.confirm('Enable Business app push notifications? Saving validates the Firebase sender; it does not send a test notification.'))return;
   await confirmProviderAccess(data);
   const next=await adminRequest<Status>(path,payload);
   form.reset();setStatus(next);
   setMessage(next.enabled?'Firebase sender verified by a dry run. Push notifications are enabled.':'Saved. Push notifications are off.');
  }catch(err){
   setError(err instanceof Error?err.message:'Could not save Firebase settings.');
  }finally{form.reset();setBusy(false);}
 }
 async function sendTest(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!canWrite||busy||!status?.enabled)return;
  const form=event.currentTarget;
  const installation=String(new FormData(form).get('installation')??'').trim();
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(installation)){
   setError('Enter a valid Business app push test device ID.');setMessage('');return;
  }
  if(!window.confirm('Send one real test notification to the specified Business app device?'))return;
  setBusy(true);setError('');setMessage('');
  try{
   await confirmProviderAccess(new FormData(form));
   await adminRequest<{accepted:true}>(path+'/test',{installation});
   form.reset();
   setMessage('Firebase accepted the test. Device receipt is not yet verified. Check the specified Business app device.');
  }catch(err){setError(err instanceof Error?err.message:'Could not send the test notification.');}
  finally{setBusy(false);}
 }
 return <section className="mx-auto grid w-full max-w-xl gap-4 rounded-2xl border bg-card p-5 sm:p-7">
  <h2 className="text-xl font-semibold">Firebase Cloud Messaging</h2>
  <p className="text-sm text-muted-foreground">Business app · Android{status?.projectId?' · '+status.projectId:''}</p>
  {status&&!canWrite?<p className="text-sm">{status.configured?(status.enabled?'Enabled':'Off'):'Not configured'} · Read-only access</p>:status?<form key={status.revision} onSubmit={save} className="grid gap-5">
   <p className="text-sm">{status.configured?(status.enabled?'Enabled':'Off')+' · Leave saved files blank to keep them.':'Select both files from the same Firebase project.'}</p>
   <label className="grid gap-2 text-sm font-medium">Android configuration{status.androidConfigured?' · Saved':''}
    <Input type="file" name="android" accept=".json,application/json" disabled={busy} required={!status.configured}/>
    <span className="break-words text-xs text-muted-foreground">Use google-services.json for dev.faji.faji_business.{status.configured&&!status.androidConfigured?' No Android configuration is saved yet.':''}</span>
   </label>
   <label className="grid gap-2 text-sm font-medium">Service account{status.configured?' · Saved':''}
    <Input type="file" name="service" accept=".json,application/json" disabled={busy} required={!status.configured}/>
    <span className="text-xs text-muted-foreground">Private JSON key for the notification sender. Uploaded only while saving, stored encrypted on the server, and never returned to this form.</span>
   </label>
   <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="enabled" disabled={busy} defaultChecked={status.enabled}/>Enable push notifications</label>
   <p className="text-xs text-muted-foreground">Saving with push enabled validates sender permissions without delivering a test notification. Only enable after approval for this environment.</p>
   <ProviderReauthFields busy={busy}/>
   <Button disabled={busy}>{busy?'Checking settings…':'Save push settings'}</Button>
  </form>:!error?<p>Checking settings…</p>:null}
  {canWrite&&status?.enabled&&<form onSubmit={sendTest} className="grid gap-3 border-t pt-4">
   <h3 className="font-semibold">Send a test notification</h3>
   <label className="grid gap-2 text-sm font-medium">Business app device ID
    <Input name="installation" required maxLength={36} disabled={busy} autoComplete="off"/>
    <span className="text-xs text-muted-foreground">Use an approved test device only. Enable push in the Android Business app, then use Copy push test device ID on its Notifications screen. If a test times out, check the device before retrying.</span>
   </label>
   <ProviderReauthFields busy={busy}/>
   <Button disabled={busy}>Send test notification</Button>
  </form>}
  {message&&<p role="status">{message}</p>}
  {error&&<><p role="alert" className="text-destructive">{error}</p><Button type="button" onClick={()=>{setError('');setStatus(null);setReload(n=>n+1);}}>Reload settings</Button></>}
 </section>;
}
