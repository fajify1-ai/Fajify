'use client';
import {useCallback,useEffect,useRef,useState,type CSSProperties} from 'react';
import {platform,useResource} from '@faji/web-ui/client';
import {SignOut} from '@faji/web-auth/form';
import type {Identity,MerchantAssignment} from '@faji/web-ui/types';
import FajifyLogo from '../webapp/components/FajifyLogo';
import {BusinessState} from './BusinessLoading';
import {useBusinessLanguage} from './businessLanguage';
import {AccountActivityLog} from './AccountHome';
import {customRoleOptions,hasCustomPermission,validAssignment} from './customRoles';
import './custom-roles.css';
const areas=[['bookings','Reservations','bookings.read'],['orders','Orders','orders.read'],['catalogue','Menu','catalogue.read'],['events','Events','events.read'],['activity','Activity log','activity.read']] as const;
type Area=typeof areas[number][0];
type Row={id:string;status?:string;guests?:number;name?:string;kind?:string;published?:boolean;createdAt?:string;startsAt?:string|null;endsAt?:string|null;items?:{name:string;quantity:number}[]|null;priceMinor?:string;currency?:string};
function AssignmentWork({assignment,area,refresh}:{assignment:MerchantAssignment;area:Exclude<Area,'activity'>;refresh:()=>void}){
 const {tr,locale}=useBusinessLanguage(),path='businesses/'+assignment.businessId+'/branches/'+assignment.branchId+'/custom-work/'+area;
 const rows=useResource<{items:Row[]}>(path),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const date=(value?:string|null)=>value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Lagos'}):'';
 const mutate=async(id:string,action:string,data:Record<string,unknown>)=>{
  if(busy)return;setBusy(true);setError('');try{await platform(path+'/'+id+'/'+action,data,'PATCH');rows.reload();}catch(e){setError(e instanceof Error?e.message:tr('Unable to update access.'));refresh();}finally{setBusy(false);}
 };
 return <BusinessState loading={rows.loading} error={rows.error} retry={rows.reload}>
  {error&&<p role="alert">{error}</p>}{rows.data?.items?.map(row=>{
   const next=area==='bookings'&&hasCustomPermission(assignment.permissions,'bookings.manage')?(row.status==='confirmed'?'checked_in':row.status==='checked_in'?'completed':undefined):area==='orders'&&hasCustomPermission(assignment.permissions,'orders.manage')?({placed:'accepted',accepted:'preparing',preparing:'ready',ready:'fulfilled'} as Record<string,string>)[row.status??'']:undefined;
   const label=next?({checked_in:'Check in guest',completed:'Mark completed',accepted:'Accept order',preparing:'Prepare order',ready:'Mark ready',fulfilled:'Complete order'} as Record<string,string>)[next]:undefined;
   return <article key={row.id} className="faji-card v2-custom-work-row"><h3>{row.name??tr('Order')+' '+row.id.slice(-8)}</h3>
    <p>{[row.status&&tr(row.status.replaceAll('_',' ')),date(row.startsAt??row.createdAt)].filter(Boolean).join(' · ')}</p>
    {typeof row.guests==='number'&&<p>{row.guests} {tr('Guests')}</p>}
    {row.items?.map((item,index)=><p key={index}>{item.name} × {item.quantity}</p>)}
    {area==='catalogue'&&<p>{tr(row.published?'Published':'Draft')}</p>}
    {next&&label&&<form onSubmit={e=>{e.preventDefault();const code=String(new FormData(e.currentTarget).get('pickup')??'').trim();void mutate(row.id,'status',{status:next,...(code?{code}:{})});}}>
     {next==='fulfilled'&&<label>{tr('Pickup code (if required)')}<input name="pickup" autoComplete="off" maxLength={64}/></label>}<button className="faji-outline" disabled={busy}>{tr(label)}</button>
    </form>}
    {area==='catalogue'&&!row.published&&hasCustomPermission(assignment.permissions,'catalogue.manage')&&<form onSubmit={e=>{e.preventDefault();void mutate(row.id,'name',{name:String(new FormData(e.currentTarget).get('name')??'').trim()});}}>
     <label>{tr('Name')}<input name="name" required minLength={2} maxLength={160} defaultValue={row.name}/></label><button className="faji-outline" disabled={busy}>{tr('Save changes')}</button>
    </form>}
   </article>;
  })}{rows.data?.items?.length===0&&<p>{tr('Nothing here yet.')}</p>}
 </BusinessState>;
}
export default function CustomWorkspace({identity,signInHref,back,openDoor}:{identity:Identity;signInHref:'/login'|'/business/login';back?:()=>void;openDoor?:()=>void}){
 const {tr}=useBusinessLanguage(),[current,setCurrent]=useState(identity),[error,setError]=useState(''),[light,setLight]=useState(false),[now,setNow]=useState(0),[selected,setSelected]=useState<string>(),[area,setArea]=useState<Area>();
 const generation=useRef(0);
 const refresh=useCallback(()=>{const seq=++generation.current;void platform<Identity>('auth/me').then(data=>{if(seq!==generation.current)return;if(data.subject!==identity.subject){setError('Sign in to continue.');return;}setCurrent(data);setError('');}).catch(e=>{if(seq===generation.current)setError(e instanceof Error?e.message:'Unable to load access.');});},[identity.subject]);
 useEffect(()=>{try{setLight(localStorage.getItem('fajify:merchant-theme')==='light');}catch{/* default */}setNow(Date.now());refresh();const poll=setInterval(refresh,15000),tick=setInterval(()=>setNow(Date.now()),1000);return()=>{generation.current++;clearInterval(poll);clearInterval(tick);};},[refresh]);
 const grants=Array.isArray(current.merchantAssignments)?current.merchantAssignments.filter(validAssignment).filter(g=>g.expiresAt===null||Date.parse(g.expiresAt)>now):[];
 const active=!error?grants.find(g=>g.grantId===selected):undefined,available=active?areas.filter(([, ,permission])=>hasCustomPermission(active.permissions,permission)):[];
 useEffect(()=>{if(selected&&!active)setSelected(undefined);if(area&&!available.some(([value])=>value===area))setArea(undefined);},[selected,active,area,available]);
 const labels=(permissions:string[])=>customRoleOptions.filter(([key])=>permissions.includes(key)).map(([,label])=>tr(label)).join(', ');
 return <div className="connected merchant-shell business-v2" data-theme={light?'light':'dark'} data-business-tab="Assigned work" style={{'--v2-nav-height':'0px'} as CSSProperties}>
  <header className="merchant-topbar"><FajifyLogo suffix="Business"/><div className="v2-door-header-actions">{back&&<button className="faji-outline" onClick={back}>{tr('Back to account')}</button>}{openDoor&&<button className="faji-outline" onClick={openDoor}>{tr('Door assignments')}</button>}<SignOut signInHref={signInHref} translate={tr}/></div></header>
  <main className="content v2-door-workspace"><h1>{tr('Assigned work')}</h1><BusinessState error={error} retry={refresh}>
   {active?<><article className="faji-card v2-door-assignment"><div><h2>{active.roleName}</h2><p>{active.businessName} · {active.branchName}</p></div><button className="faji-outline" onClick={()=>{setSelected(undefined);setArea(undefined);}}>{tr('Back')}</button></article>
    <div className="team-role-pills" role="group" aria-label={tr('Assigned work')}>{available.map(([value,label])=><button key={value} type="button" aria-pressed={area===value} onClick={()=>setArea(value)}>{tr(label)}</button>)}</div>
    {area&&available.some(([value])=>value===area)&&(area==='activity'?<AccountActivityLog key={active.grantId} root={'businesses/'+active.businessId} lockedBranch={active.branchId}/>:<AssignmentWork key={active.grantId+':'+area} assignment={active} area={area} refresh={refresh}/>)}
   </>:<>{grants.map(g=><article className="faji-card v2-door-assignment" key={g.grantId}><div><h2>{g.roleName}</h2><p>{g.businessName} · {g.branchName}</p><p>{labels(g.permissions)}</p></div><button className="faji-primary" onClick={()=>{setSelected(g.grantId);setArea(areas.find(([, ,permission])=>hasCustomPermission(g.permissions,permission))?.[0]);}}>{tr('Open')}</button></article>)}{grants.length===0&&<p>{tr('No active custom role assignments.')}</p>}</>}
  </BusinessState></main>
 </div>;
}
