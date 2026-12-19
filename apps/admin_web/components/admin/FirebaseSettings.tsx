'use client';
import {useEffect,useState,type FormEvent} from 'react';
import {adminRequest} from '../../lib/admin-api';
import {Button} from '../ui/button';
import {Input} from '../ui/input';

type Status={configured:boolean;androidConfigured:boolean;enabled:boolean;projectId:string|null;revision:string};
const path='admin/settings/firebase';
async function file(data:FormData,key:string,limit:number){
 const value=data.get(key);
 if(!(value instanceof File)||!value.name)return undefined;
 if(!value.size||value.size>limit)throw new Error('Choose a valid Firebase JSON file.');
 const raw=await value.text();
 try{JSON.parse(raw);}catch{throw new Error('Choose a valid JSON file.');}
 return raw;
}

export default function FirebaseSettings(){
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
  if(!status||busy)return;
  const form=event.currentTarget,data=new FormData(form);
  setBusy(true);setError('');setMessage('');
  try{
   const android=await file(data,'android',65536);
   const service=await file(data,'service',16384);
   const payload={revision:status.revision,enabled:data.has('enabled'),android,service};
   if(new TextEncoder().encode(JSON.stringify(payload)).length>65536)throw new Error('The combined configuration exceeds the 64 KB upload limit.');
   const next=await adminRequest<Status>(path,payload);
   form.reset();setStatus(next);
   setMessage(next.enabled?'Firebase sender verified. Push notifications are enabled.':'Saved. Push notifications are off.');
  }catch(err){
   setError(err instanceof Error?err.message:'Could not save Firebase settings.');
  }finally{setBusy(false);}
 }
 async function sendTest(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(busy||!status?.enabled)return;
  const installation=String(new FormData(event.currentTarget).get('installation')??'').trim();
  setBusy(true);setError('');setMessage('');
  try{
   await adminRequest<{accepted:true}>(path+'/test',{installation});
   setMessage('Firebase accepted the test. Check the Business app device for the notification.');
  }catch(err){setError(err instanceof Error?err.message:'Could not send the test notification.');}
  finally{setBusy(false);}
 }
 return <section className="mx-auto grid w-full max-w-xl gap-4 rounded-2xl border bg-card p-5 sm:p-7">
  <h2 className="text-xl font-semibold">Firebase Cloud Messaging</h2>
  <p className="text-sm text-muted-foreground">Business app · Android{status?.projectId?' · '+status.projectId:''}</p>
  {status?<form key={status.revision} onSubmit={save} className="grid gap-5">
   <p className="text-sm">{status.configured?(status.enabled?'Enabled':'Off')+' · Leave saved files blank to keep them.':'Select both files from the same Firebase project.'}</p>
   <label className="grid gap-2 text-sm font-medium">Android configuration{status.androidConfigured?' · Saved':''}
    <Input type="file" name="android" accept=".json,application/json" disabled={busy} required={!status.configured}/>
    <span className="break-words text-xs text-muted-foreground">Use google-services.json for dev.faji.faji_business.</span>
   </label>
   <label className="grid gap-2 text-sm font-medium">Service account{status.configured?' · Saved':''}
    <Input type="file" name="service" accept=".json,application/json" disabled={busy} required={!status.configured}/>
    <span className="text-xs text-muted-foreground">Private JSON key for the notification sender. Stored encrypted on the server.</span>
   </label>
   <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="enabled" disabled={busy} defaultChecked={status.enabled}/>Enable push notifications</label>
   <Button disabled={busy}>{busy?'Checking settings…':'Save push settings'}</Button>
  </form>:!error?<p>Checking settings…</p>:null}
  {status?.enabled&&<form onSubmit={sendTest} className="grid gap-3 border-t pt-4">
   <h3 className="font-semibold">Send a test notification</h3>
   <label className="grid gap-2 text-sm font-medium">Business app device ID
    <Input name="installation" required maxLength={36} disabled={busy} autoComplete="off"/>
    <span className="text-xs text-muted-foreground">Enable push in the Android Business app, then use Copy push test device ID on its Notifications screen.</span>
   </label>
   <Button disabled={busy}>Send test notification</Button>
  </form>}
  {message&&<p role="status">{message}</p>}
  {error&&<><p role="alert" className="text-destructive">{error}</p><Button type="button" onClick={()=>{setError('');setStatus(null);setReload(n=>n+1);}}>Reload settings</Button></>}
 </section>;
}
