'use client';
import {useState,useRef} from 'react';
import {useBusinessLanguage} from './businessLanguage';
type Role={name:string;permissions:string[];summary?:string};
type Person={id:string;name:string;contact:string;role:string;status:string};
const permissions=['See and manage bookings','Scan tickets and check guests in','See food pre-orders','Edit events, menu and listings','See sales and money'];
const initialRoles:Role[]=[{name:'Manager',permissions:[...permissions],summary:'Can see and manage bookings, scan tickets and check guests in, see food pre-orders, edit events, menu and listings, see sales and money.'},{name:'Staff',permissions:permissions.slice(0,3),summary:'Can see and manage bookings, scan tickets and check guests in, see food pre-orders'},{name:'Security at the door',permissions:[permissions[1]],summary:'Can scan tickets and check guests in'}];
const initialPeople:Person[]=[{id:'owner',name:'Review Owner (you)',contact:'owner@example.test',role:'Owner',status:'Everything'},{id:'manager',name:'Review Manager',contact:'manager@example.test',role:'Manager',status:'No end date'},{id:'door',name:'Review Door Staff',contact:'door@example.test',role:'Security at the door',status:'Invite sent · Access ends after Rooftop Night Party'}];
const models=new Map<string,{roles:Role[];people:Person[]}>();
const initials=(name:string)=>name.trim().split(/\s+/).slice(0,2).map(x=>x[0]?.toUpperCase()).join('');
const description=(role?:Role)=>role?.summary||role?.permissions.join(', ')||'';
export function TeamGlyph({name}:{name:'next'|'edit'|'lock'}){
 return <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={name==='next'?'m9 6 6 6-6 6':name==='edit'?'m4 20 4-1 12-12-4-4L4 15zM14 5l4 4M4 20h16':'M6 11h12v10H6zM8 11V7a4 4 0 1 1 8 0v4'}/></svg>;
}
export function ReferenceTeam({root,owner,activity}:{root:string;owner:boolean;activity:()=>void}){
 const {tr}=useBusinessLanguage();
 const initial=models.get(root)??{roles:initialRoles,people:initialPeople};
 const [roles,setRoles]=useState(initial.roles),[people,setPeople]=useState(initial.people),[role,setRole]=useState('Manager');
 const [notice,setNotice]=useState(''),[selected,setSelected]=useState<Person|null>(null),[editing,setEditing]=useState<Role|null>(null),[newRole,setNewRole]=useState(false);
 const roleDialog=useRef<HTMLDialogElement>(null),personDialog=useRef<HTMLDialogElement>(null);
 const persist=(r:Role[],p:Person[])=>{models.set(root,{roles:r,people:p});setRoles(r);setPeople(p);};
 const openRole=(row:Role|null)=>{if(!owner)return;setEditing(row);setNewRole(row===null);roleDialog.current?.showModal();};
 return <section className="v2-team-reference">
  <button type="button" className="v2-team-activity" onClick={activity}>{tr('See what everyone did in the Activity log')}</button>
  {owner&&<article className="setup-reference-card team-invite">
   <h2>{tr('Invite someone')}</h2><form onSubmit={event=>{
    event.preventDefault();const form=event.currentTarget,fd=new FormData(form),name=String(fd.get('name')??'').trim(),contact=String(fd.get('contact')??'').trim();
    if(!name||!contact||!roles.some(r=>r.name===role))return;
    persist(roles,[...people,{id:crypto.randomUUID(),name,contact,role,status:'Invite sent'}]);form.reset();setNotice(tr('Invite sent'));
   }}>
    <label><span>{tr('Name')}</span><input name="name" required maxLength={120} placeholder="e.g. Ada Obi"/></label>
    <label><span>{tr('Phone or email')}</span><input name="contact" required maxLength={254} placeholder="e.g. 0803 000 0000"/></label>
    <div className="team-role-label">{tr('Role')}</div><div className="team-role-pills" role="group" aria-label={tr('Role')}>{roles.map(row=><button type="button" key={row.name} aria-pressed={role===row.name} onClick={()=>setRole(row.name)}>{tr(row.name)}</button>)}</div>
    <p>{tr(description(roles.find(r=>r.name===role)))}</p><button className="setup-reference-save">{tr('Send invite')}</button>
   </form>
  </article>}
  {notice&&<p role="status">{notice}</p>}
  <div className="team-section-title"><h2>{tr('People')}</h2><p>{tr('Tap someone to sign them out, pause their access, or change their role')}</p></div>
  <div className="team-reference-list">{people.map(row=><button type="button" key={row.id} className="team-person-row" disabled={row.role==='Owner'||!owner} onClick={()=>{setSelected(row);personDialog.current?.showModal();}}><span className="team-person-avatar" data-role={row.role} aria-hidden="true">{initials(row.name)}</span><span className="team-person-text"><strong>{row.name}</strong><small>{tr(row.status)}</small></span><span className="team-person-badge" data-role={row.role}>{tr(row.role)}</span>{row.role!=='Owner'&&<TeamGlyph name="next"/>}</button>)}</div>
  <div className="team-section-title team-roles-title"><div><h2>{tr('Roles')}</h2><p>{tr('Name a role and tick what it can do')}</p></div>{owner&&<button onClick={()=>openRole(null)}>{tr('New role')}</button>}</div>
  <div className="team-reference-list">{roles.map(row=><button type="button" className="team-role-row" key={row.name} disabled={!owner} onClick={()=>openRole(row)}><span><strong>{tr(row.name)}</strong><small>{people.filter(p=>p.role===row.name).map(p=>p.name).join(', ')||tr('No one in this role yet')}</small><small>{tr(description(row))}</small></span><TeamGlyph name="edit"/></button>)}</div>
  <div className="team-owner-note"><TeamGlyph name="lock"/><span>{tr('Only the owner can change the bank account.')}</span></div>
  <dialog className="team-reference-dialog" ref={personDialog} onClose={()=>setSelected(null)}>{selected&&<form onSubmit={e=>{e.preventDefault();const next=String(new FormData(e.currentTarget).get('role'));if(roles.some(r=>r.name===next)){persist(roles,people.map(p=>p.id===selected.id?{...p,role:next}:p));personDialog.current?.close();}}}><h2>{selected.name}</h2><p>{selected.contact}</p><label>{tr('Role')}<select name="role" defaultValue={selected.role}>{roles.map(r=><option key={r.name}>{r.name}</option>)}</select></label><button className="setup-reference-save">{tr('Save changes')}</button><button type="button" onClick={()=>{persist(roles,people.map(p=>p.id===selected.id?{...p,status:p.status==='Paused'?'No end date':'Paused'}:p));personDialog.current?.close();}}>{tr(selected.status==='Paused'?'Restore access':'Pause access')}</button><button type="button" onClick={()=>{setNotice(tr('Signed out'));personDialog.current?.close();}}>{tr('Sign out')}</button><button type="button" onClick={()=>personDialog.current?.close()}>{tr('Close')}</button></form>}</dialog>
  <dialog className="team-reference-dialog" ref={roleDialog} onClose={()=>{setEditing(null);setNewRole(false)}}>{(editing||newRole)&&<form onSubmit={e=>{e.preventDefault();const fd=new FormData(e.currentTarget),name=String(fd.get('name')??'').trim(),chosen=fd.getAll('permission').map(String);if(!name||name==='Owner'||roles.some(r=>r.name===name&&r.name!==editing?.name))return;const updated={name,permissions:chosen};const next=editing?roles.map(r=>r.name===editing.name?updated:r):[...roles,updated];persist(next,editing?people.map(p=>p.role===editing.name?{...p,role:name}:p):people);if(editing?.name===role)setRole(name);roleDialog.current?.close();}}><h2>{tr(editing?'Edit role':'New role')}</h2><label>{tr('Name')}<input name="name" defaultValue={editing?.name??''} required maxLength={60}/></label>{permissions.map(p=><label key={p}><input type="checkbox" name="permission" value={p} defaultChecked={editing?.permissions.includes(p)}/>{tr(p)}</label>)}<button className="setup-reference-save">{tr('Save changes')}</button><button type="button" onClick={()=>roleDialog.current?.close()}>{tr('Close')}</button></form>}</dialog>
 </section>;
}
