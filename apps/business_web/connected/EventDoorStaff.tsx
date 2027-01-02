'use client';
import {useRef,useState} from 'react';
import {platform,useResource} from '@faji/web-ui/client';
import {BusinessState} from './BusinessLoading';
import {useBusinessLanguage} from './businessLanguage';
import {eventInputTime,eventScheduleInput} from './eventSchedule';
import './door-staff.css';

type Grant={id:string;email?:string|null;startsAt:string;endsAt:string;status:'scheduled'|'active'|'expired'|'revoked';revokedAt?:string|null};

export default function EventDoorStaff({branch,eventId,eventStart,eventEnd,standalone=false}:{branch:string;eventId:string;eventStart:string;eventEnd:string;standalone?:boolean}){
 const {tr,locale}=useBusinessLanguage();
 const [open,setOpen]=useState(standalone),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const lock=useRef(false),path=branch+'/events/'+eventId+'/door-staff',resource=useResource<Grant[]>(open?path:null);
 const start=Math.max(Date.now(),Date.parse(eventStart)-2*3600000),end=Math.min(Date.parse(eventEnd),start+7*86400000);
 const formatDate=(value:string)=>new Date(value).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Lagos'});
 const statusLabel=(status:Grant['status'])=>tr(status==='active'?'Active':status==='scheduled'?'Scheduled':status==='expired'?'Expired':'Revoked');
 async function grant(form:HTMLFormElement){
  if(lock.current)return;
  const fields=new FormData(form),dates=eventScheduleInput(String(fields.get('start')??''),String(fields.get('end')??''),'1');
  if(!dates||Date.parse(dates.endsAt)<=Date.now()||Date.parse(dates.endsAt)>Date.parse(eventEnd)||Date.parse(dates.endsAt)-Date.parse(dates.startsAt)>7*86400000){setError(tr('Choose an access window of up to seven days ending no later than this event.'));return;}
  lock.current=true;setBusy(true);setError('');setMessage('');
  try{await platform(path,{email:String(fields.get('email')??'').trim(),startsAt:dates.startsAt,endsAt:dates.endsAt});form.reset();setMessage(tr('Door access granted.'));resource.reload();}
  catch(e){setError(e instanceof Error?tr(e.message):tr('Unable to update access.'));}
  finally{lock.current=false;setBusy(false);}
 }
 async function revoke(id:string){
  if(lock.current||!window.confirm(tr('Remove access to this event?')))return;
  lock.current=true;setBusy(true);setError('');setMessage('');
  try{await platform(path+'/revoke',{grantId:id});setMessage(tr('Access removed.'));resource.reload();}
  catch(e){setError(e instanceof Error?tr(e.message):tr('Unable to update access.'));}
  finally{lock.current=false;setBusy(false);}
 }
 const content=<div className="v2-door-settings-body">
   <p>{tr('Give an existing verified Fajify Business account temporary access to scan tickets for this event only.')}</p>
   {Number.isFinite(start)&&Number.isFinite(end)&&end>start&&<form className="v2-door-form" onSubmit={e=>{e.preventDefault();void grant(e.currentTarget);}}>
    <label>{tr('Business account email')}<input type="email" name="email" autoComplete="off" required maxLength={254} disabled={busy}/></label>
    <div className="v2-door-times">
     <label>{tr('Access starts')}<input type="datetime-local" name="start" step="any" required defaultValue={eventInputTime(new Date(start).toISOString())} disabled={busy}/></label>
     <label>{tr('Access ends')}<input type="datetime-local" name="end" step="any" required defaultValue={eventInputTime(new Date(end).toISOString())} max={eventInputTime(eventEnd)} disabled={busy}/></label>
    </div>
    <small>{tr('Times are shown in West Africa Time.')}</small>
    <button className="faji-primary" disabled={busy}>{tr(busy?'Saving…':'Grant door access')}</button>
   </form>}
   {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
   <BusinessState loading={resource.loading} error={resource.error} retry={resource.reload}>
    {resource.data?.length===0&&<p>{tr('No door staff assigned.')}</p>}
    {resource.data?.map(row=><div className="v2-door-person" key={row.id}>
     <div><strong>{row.email??tr('Account unavailable')}</strong><small>{formatDate(row.startsAt)} – {formatDate(row.endsAt)}</small></div>
     <span className="team-person-badge" data-role={row.status==='active'?'Owner':undefined}>{statusLabel(row.status)}</span>
     {['active','scheduled'].includes(row.status)&&<button className="faji-outline" onClick={()=>void revoke(row.id)} disabled={busy}>{tr('Remove access')}</button>}
    </div>)}
   </BusinessState>
  </div>;
 return standalone?<section className="faji-card v2-door-settings v2-door-standalone">{content}</section>:<details className="faji-card v2-door-settings" onToggle={event=>setOpen(event.currentTarget.open)}><summary>{tr('Door staff')}</summary>{content}</details>;
}
