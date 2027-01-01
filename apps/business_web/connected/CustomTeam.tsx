'use client';
import {useRef,useState,type FormEvent} from 'react';
import {platform,useResource} from '@faji/web-ui/client';
import {useBusinessLanguage} from './businessLanguage';
import {BusinessState} from './BusinessLoading';
import {TeamGlyph} from './ReferenceTeam';
import {customRoleOptions,type CustomPermission} from './customRoles';
type Role={id:string;name:string;permissions:CustomPermission[];version:number};
type Grant={id:string;roleId:string;roleName:string;branchId:string;branchName:string;email:string;expiresAt:string|null;status:string};
type Branch={id:string;name?:string;active?:boolean};
type Roster={roles:Role[];grants:Grant[]};
export default function CustomTeam({root,branches}:{root:string;branches:Branch[]}){
 const {tr,locale}=useBusinessLanguage(),resource=useResource<Roster>(root+'/custom-roles');
 const [editing,setEditing]=useState<Role|null>(null),[creating,setCreating]=useState(false),[assigning,setAssigning]=useState<Role|null>(null);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 const editor=useRef<HTMLDialogElement>(null),assign=useRef<HTMLDialogElement>(null);
 const mutate=async(path:string,input:Record<string,unknown>,method:'POST'|'PATCH'='POST',dialog?:HTMLDialogElement|null)=>{
  if(busy)return;
  setBusy(true);setMessage('');setError('');
  try{await platform(root+path,input,method);dialog?.close();setMessage(tr('Changes saved'));resource.reload();}
  catch(e){setError(e instanceof Error?e.message:tr('Unable to update access.'));}
  finally{setBusy(false);}
 };
 const open=(role?:Role)=>{setError('');setEditing(role??null);setCreating(!role);editor.current?.showModal();};
 const submitRole=(e:FormEvent<HTMLFormElement>)=>{
  e.preventDefault();const fd=new FormData(e.currentTarget),name=String(fd.get('name')??'').trim(),permissions=fd.getAll('permissions').map(String);
  if(!permissions.length){setError(tr('Choose at least one permission'));return;}
  void mutate(editing?'/custom-roles/'+editing.id:'/custom-roles',{name,permissions,...(editing?{version:editing.version}:{})},editing?'PATCH':'POST',editor.current);
 };
 const submitGrant=(e:FormEvent<HTMLFormElement>)=>{
  e.preventDefault();if(!assigning)return;const fd=new FormData(e.currentTarget),date=String(fd.get('expires')??'');
  // datetime-local input represents West Africa Time, independent of the device timezone.
  const expiresAt=date?new Date(date+':00+01:00').toISOString():undefined;
  void mutate('/custom-grants',{roleId:assigning.id,branchId:String(fd.get('branch')),email:String(fd.get('email')).trim(),...(expiresAt?{expiresAt}:{})},'POST',assign.current);
 };
 const labels=(keys:string[])=>customRoleOptions.filter(([p])=>keys.includes(p)).map(([,label])=>tr(label)).join(', ');
 const data=resource.data,grantRows=data?.grants??[];
 const alert=error&&<p role="alert">{error}</p>;
 return <section className="v2-team-reference custom-team">
  <div className="team-section-title team-roles-title"><div><h2>{tr('Roles')}</h2><p>{tr('Name a role and tick what it can do')}</p></div><button type="button" onClick={()=>open()}>{tr('New role')}</button></div>
  {message&&<p role="status">{message}</p>}{!creating&&!editing&&!assigning&&alert}
  <BusinessState loading={resource.loading} error={resource.error} retry={resource.reload}>
   <div className="team-reference-list">{data?.roles.map(role=><button type="button" key={role.id} className="team-role-row" onClick={()=>open(role)}>
    <span><strong>{role.name}</strong><small>{labels(role.permissions)}</small><small>{grantRows.filter(g=>g.roleId===role.id&&g.status==='active').map(g=>g.email).join(', ')||tr('No one in this role yet')}</small></span><TeamGlyph name="edit"/>
   </button>)}{data?.roles.length===0&&<p>{tr('No custom roles yet.')}</p>}</div>
   {grantRows.some(g=>g.status!=='revoked')&&<><div className="team-section-title"><h2>{tr('Custom role assignments')}</h2></div>{grantRows.filter(g=>g.status!=='revoked').map(g=><article key={g.id} className="v2-team-person"><div className="v2-team-person-head"><span className="v2-team-avatar" aria-hidden="true">{g.email.slice(0,2).toUpperCase()}</span><div><strong>{g.email}</strong><p>{g.branchName} · {g.roleName}</p><small>{g.expiresAt?new Date(g.expiresAt).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Lagos'}):tr('No end date')} · {tr(g.status)}</small></div></div><button className="branch-delete" disabled={busy} onClick={()=>{if(window.confirm(tr('Remove access?')))void mutate('/custom-grants/'+g.id+'/revoke',{});}}>{tr('Remove access')}</button></article>)}</>}
  </BusinessState>
  <dialog className="team-reference-dialog" ref={editor} onClose={()=>{setEditing(null);setCreating(false);setError('');}}>
   {(creating||editing)&&<form onSubmit={submitRole}><h2>{tr(editing?'Edit role':'New role')}</h2>
    <label>{tr('Name')}<input name="name" required maxLength={60} defaultValue={editing?.name??''}/></label>
    {customRoleOptions.map(([key,label])=><label key={key}><input type="checkbox" name="permissions" value={key} defaultChecked={editing?.permissions.includes(key)}/>{tr(label)}</label>)}
    <p>{tr('Bank accounts, withdrawals, refunds and staff access stay owner-controlled.')}</p>{alert}
    <button className="setup-reference-save" disabled={busy}>{tr('Save changes')}</button>
    {editing&&<><button type="button" disabled={busy} onClick={()=>{setAssigning(editing);editor.current?.close();assign.current?.showModal();}}>{tr('Give access')}</button><button type="button" disabled={busy} onClick={()=>{if(window.confirm(tr('Archive this role and remove its access?')))void mutate('/custom-roles/'+editing.id+'/archive',{version:editing.version},'POST',editor.current);}}>{tr('Archive role')}</button></>}
    <button type="button" disabled={busy} onClick={()=>editor.current?.close()}>{tr('Close')}</button>
   </form>}
  </dialog>
  <dialog className="team-reference-dialog" ref={assign} onClose={()=>{setAssigning(null);setError('');}}>{assigning&&<form onSubmit={submitGrant}><h2>{tr('Give access')} · {assigning.name}</h2>
   <p>{tr('Use the verified email of an existing Fajify Business account.')}</p><label>{tr('Business account email')}<input name="email" type="email" required maxLength={254}/></label>
   <label>{tr('Branch')}<select aria-label={tr('Branch')} name="branch" required defaultValue=""><option value="" disabled>{tr('Select a branch')}</option>{branches.filter(b=>b.active).map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
   <label>{tr('Access ends')}<input name="expires" type="datetime-local"/></label><p>{tr('Leave blank for ongoing access. Times are shown in West Africa Time.')}</p>{alert}
   <button className="setup-reference-save" disabled={busy}>{tr('Grant access')}</button><button type="button" onClick={()=>assign.current?.close()} disabled={busy}>{tr('Close')}</button>
  </form>}</dialog>
 </section>;
}
