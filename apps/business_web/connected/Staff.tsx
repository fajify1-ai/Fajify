'use client';
import { useBusinessLanguage } from './businessLanguage';

import {useState} from 'react';
import {platform,useResource} from '@faji/web-ui/client';
import {BusinessState} from './BusinessLoading';
import CustomTeam from './CustomTeam';
import {TeamGlyph} from './ReferenceTeam';

type Member={identity_subject:string;email?:string;role:'manager'|'staff'|'owner';resource_type:string;resource_id:string};
type Branch={id:string;name?:string;active?:boolean};
export function Staff({root,owner,approved,branches,activity}:{root:string;owner:boolean;approved:boolean;branches:Branch[];activity?:()=>void}){
  const { tr } = useBusinessLanguage();
 const roleLabel=(value:string)=>tr(value==='owner'?'Owner':value==='manager'?'Manager':'Branch staff');
 const path=root+'/staff',roster=useResource<Member[]>(path);
 const [role,setRole]=useState('staff'),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 async function update(input:Record<string,unknown>,description:string,remove=false,form?:HTMLFormElement){
  if(busy||!window.confirm(description))return;
  setBusy(true);setMessage('');setError('');
  try{
   await platform(path+(remove?'/revocations':'/email'),input);
   form?.reset();setRole('staff');setMessage(remove?tr("Access removed."):tr("Access granted."));roster.reload();
  }catch(e){setError(e instanceof Error?e.message:tr("Unable to update access."));}
  finally{setBusy(false);}
 }
 return <section className="branch-list staff-list v2-team-reference">{activity&&<button className="v2-team-activity" onClick={activity}>{tr("Activity log")}</button>}
  {owner&&approved?<article className="setup-reference-card team-invite"><h2>{tr("Give access")}</h2><p>{tr("Use the verified email of an existing Fajify Business account.")}</p>
  <form onSubmit={e=>{
   e.preventDefault();const form=e.currentTarget,values=Object.fromEntries(new FormData(form));
   const scope=role==='manager'?tr("All branches"):branches.find(b=>b.id===values.branchId)?.name??tr("Inactive branch");
   void update(values,tr("Give {email} {role} access to {scope}?", { email: String(values.email), role: roleLabel(role), scope }),false,form);
  }}>
  <label>{tr("Business account email")}<input name="email" type="email" required maxLength={254}/></label>
  <div className="team-role-label">{tr("Role")}</div><input type="hidden" name="role" value={role}/><div className="team-role-pills" role="group" aria-label={tr("Role")}>{["manager","staff"].map(value=><button type="button" key={value} aria-pressed={role===value} onClick={()=>setRole(value)}>{roleLabel(value)}</button>)}</div>
  {role==='staff'?<label>{tr("Branch")}<select required name="branchId" defaultValue=""><option value="" disabled>{tr("Select a branch")}</option>{branches.filter(b=>b.active).map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>:<p>{tr("Managers can manage operations and settings across all branches. Only owners can change staff access.")}</p>}
  <button className="branch-primary" disabled={busy}>{tr("Grant access")}</button></form></article>:<p>{owner?tr("Complete business verification to add staff."):tr("Only the owner can change access.")}</p>}
  {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
  <div className="team-section-title"><h2>{tr("People")}</h2></div>
  <BusinessState loading={roster.loading} error={roster.error} retry={roster.reload}>
  {roster.data?.filter(m=>m.role!=='staff'||m.resource_type==='branch').map(m=>{
   const label=m.email||m.identity_subject,scope=m.role==='staff'?branches.find(b=>b.id===m.resource_id)?.name||tr("Inactive branch"):tr("All branches");
   return <article key={m.identity_subject+m.resource_id+m.role} className="v2-team-person"><div className="v2-team-person-head"><span className="v2-team-avatar" aria-hidden="true">{label.slice(0,2).toUpperCase()}</span><div><strong>{label}</strong><p>{scope}</p></div><span className="team-person-badge" data-role={m.role==="owner"?"Owner":undefined}>{roleLabel(m.role)}</span></div>
   {owner&&m.role!=='owner'&&<details><summary>{tr("Manage access")}</summary><div className="branch-actions"><button disabled={busy} className="branch-delete" onClick={()=>void update({subject:m.identity_subject,role:m.role,...(m.role==='staff'?{branchId:m.resource_id}:{})},tr("Remove {role} access for {email} from {scope}?", { role: roleLabel(m.role), email: label, scope }),true)}>{tr("Remove access")}</button></div></details>}</article>
  })}</BusinessState>
 {owner&&approved&&<CustomTeam root={root} branches={branches}/>}
 <div className="team-owner-note"><TeamGlyph name="lock"/><span>{tr("Only the owner can change the bank account.")}</span></div>
 </section>;
}
