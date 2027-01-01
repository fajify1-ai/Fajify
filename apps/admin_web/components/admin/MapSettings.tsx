'use client';
import {useState,useEffect,type FormEvent} from 'react';
import {adminRequest} from '../../lib/admin-api';
import {Button} from '../ui/button';
import {Input} from '../ui/input';
import {confirmProviderAccess,ProviderReauthFields} from './ProviderReauth';

type Status={configured:boolean;enabled:boolean};
const path='admin/settings/maps';
export default function MapSettings({canWrite}:{canWrite:boolean}){
 const [status,setStatus]=useState<Status|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 useEffect(()=>{let current=true;adminRequest<Status>(path).then(s=>{if(current)setStatus(s)}).catch(e=>{if(current)setError(e.message)});return()=>{current=false}},[]);
 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(!canWrite||!status||busy)return;
  const form=e.currentTarget,values=new FormData(form);
  const browser=String(values.get('browser')).trim(),server=String(values.get('server')).trim();
  setBusy(true);setError('');setMessage('');
  try{
   await confirmProviderAccess(values);
   const next=await adminRequest<Status>(path,{enabled:values.has('enabled'),...(browser?{browser}:{}),...(server?{server}:{})});
   setStatus(next);form.reset();setMessage(next.enabled?'Saved and enabled. Check the map and address search in onboarding.':'Saved. Google Maps is off.');
  }catch(e){setError(e instanceof Error?e.message:'Could not save settings.')}finally{form.reset();setBusy(false)}
 }
 return <section className="mx-auto grid max-w-xl gap-4 rounded-2xl border bg-card p-5 sm:p-7">
 <h2 className="text-xl font-semibold">Google Maps</h2>
 <p className="text-sm text-muted-foreground">{status?status.configured?('Keys saved · '+(status.enabled?'Enabled':'Off')+'. Leave a field blank to keep its key.'):'Enter two separate keys from Google Cloud.':'Checking settings…'}</p>
 {status&&!canWrite&&<p className="text-sm">Read-only access</p>}
 {status&&canWrite&&<form className="grid gap-5" onSubmit={save} key={String(status.enabled)+status.configured}>
 {(['browser','server'] as const).map(k=><label key={k} className="grid gap-2 text-sm font-medium">
 {k==='browser'?'Browser key':'Server key'}
 <Input type="password" autoComplete="off" spellCheck={false} name={k} required={!status.configured} pattern="AIza[A-Za-z0-9_\-]{35}" title="Enter a Google API key" placeholder={status.configured?'Saved · enter to replace':'Paste key'}/>
 <span className="text-xs text-muted-foreground">{k==='browser'?'Maps JavaScript API. Restrict to your web domains. This key is visible in browsers.':'Places API (New) and Geocoding API. Restrict to the API server IP.'}</span></label>)}
 <label className="flex items-center gap-2 text-sm"><input name="enabled" type="checkbox" defaultChecked={status.enabled}/>Enable Google Maps</label>
 <p className="text-xs text-muted-foreground">Up to 500 map loads, 500 address searches and 500 reverse lookups per month in Fajify. Set Google Cloud quotas to control costs. GPS and manual coordinates work while off.</p>
 <ProviderReauthFields busy={busy}/>
 <Button disabled={busy}>{busy?'Saving…':'Save settings'}</Button></form>}
 {message&&<p role="status">{message}</p>}{error&&<p role="alert" className="text-destructive">{error}</p>}
 </section>
}
