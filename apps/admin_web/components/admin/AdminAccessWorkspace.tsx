'use client';

import {useCallback,useEffect,useState,type FormEvent} from 'react';
import {authPost} from '@faji/web-auth/client';
import {Check,RefreshCw,ShieldCheck,UserCog,UserPlus} from 'lucide-react';
import {toast} from 'sonner';
import {adminRequest,useAdminCommand} from '../../lib/admin-api';
import AdminInvitations from './AdminInvitations';
import {Badge} from '../ui/badge';
import {Button} from '../ui/button';
import {Card,CardContent,CardDescription,CardHeader,CardTitle} from '../ui/card';
import {Checkbox} from '../ui/checkbox';
import {Input} from '../ui/input';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '../ui/dialog';

const scopes=[
 'operations.read','audit.read','governance.read','governance.write','identity.write',
 'finance.read','finance.write','support.read','support.write','integrations.read',
 'reports.read','monitoring.read','incidents.write','waitlist.read','business_waitlist.read'
] as const;
type Scope=typeof scopes[number];
type AdminRecord={subject:string;email:string;emailVerified:boolean;suspended:boolean;passwordResetRequired?:boolean;scopes:Scope[]};

export default function AdminAccessWorkspace({managerSubject}:{managerSubject:string|null}){
 const [admins,setAdmins]=useState<AdminRecord[]>([]);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState<string|null>(null);
 const [email,setEmail]=useState('');
 const [platformAdmin,setPlatformAdmin]=useState(true);
 const [selectedScopes,setSelectedScopes]=useState<Scope[]>([]);
 const [reason,setReason]=useState('');
 const [grantPassword,setGrantPassword]=useState(''),[grantCode,setGrantCode]=useState(''),[grantRecovery,setGrantRecovery]=useState(false);
 const [staffAction,setStaffAction]=useState<{admin:AdminRecord;kind:'status'|'password'}|null>(null);
 const [statusBusy,setStatusBusy]=useState(false);
 const [statusError,setStatusError]=useState('');
 const [useRecoveryCode,setUseRecoveryCode]=useState(false);
 const run=useAdminCommand();

 const refresh=useCallback(async()=>{
  setLoading(true);
  setError(null);
  try{setAdmins(await adminRequest<AdminRecord[]>('admin/access/admins'));}
  catch(error){setError(error instanceof Error?error.message:'Unable to load admin access.');}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{void refresh();},[refresh]);

 function edit(admin:AdminRecord){
  setEmail(admin.email);
  setPlatformAdmin(true);
  setSelectedScopes(admin.scopes);
  setReason('');
 }
 function toggleScope(scope:Scope,checked:boolean){
  setSelectedScopes(current=>checked?[...new Set([...current,scope])]:current.filter(item=>item!==scope));
 }
 async function save(){
  if(!email.trim()||reason.trim().length<8)return;
  if(!platformAdmin&&selectedScopes.length){toast.error('Remove all scopes before revoking Platform Admin status.');return;}
  setBusy(true);
  try{
   await authPost('faji/step-up',{password:grantPassword,...(grantRecovery?{backupCode:grantCode.trim()}:{code:grantCode.trim()})});
   const result=await run<{changed:boolean}>('admin/access/grants',{
    email:email.trim(),platformAdmin,scopes:platformAdmin?selectedScopes:[],reason:reason.trim()
   });
   toast.success(result.changed?'Admin access updated.':'Admin access is already up to date.');
   await refresh();
  }catch(error){toast.error(error instanceof Error?error.message:'Admin access could not be updated.');}
  finally{setGrantPassword('');setGrantCode('');setBusy(false);}
 }

 function openStaffAction(admin:AdminRecord,kind:'status'|'password'){
  setStatusError('');
  setUseRecoveryCode(false);
  setStaffAction({admin,kind});
 }

 async function changeStaffAccess(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!staffAction||statusBusy)return;
  const form=event.currentTarget;
  const values=new FormData(form);
  const statusReason=String(values.get('reason')??'').trim();
  if(statusReason.length<8){setStatusError('Enter a reason of at least eight characters.');return;}
  const password=String(values.get('password')??'');
  const code=String(values.get('code')??'').trim();
  const path='admin/access/admins/'+encodeURIComponent(staffAction.admin.subject);
  const suspended=!staffAction.admin.suspended;
  setStatusBusy(true);setStatusError('');
  try{
   await authPost('faji/step-up',{password,...(useRecoveryCode?{backupCode:code}:{code})});
   if(staffAction.kind==='password'){
    const result=await run<{delivery:'sent'|'unconfirmed'|'inactive'}>(path+'/password-reset',{reason:statusReason});
    if(result.delivery==='sent')toast.success('Password reset required. Email sent to staff.');
    else if(result.delivery==='unconfirmed')toast.error('Password reset required. Email delivery was unconfirmed. Send a new reset link to retry.');
    else toast.error('This reset link is no longer active.');
   }else{
    const result=await run<{changed:boolean}>(path+'/status',{suspended,reason:statusReason});
    toast.success(result.changed?suspended?'Staff access suspended.':'Staff access restored.':'Staff status is already up to date.');
   }
   setStaffAction(null);
   await refresh();
  }catch(error){setStatusError(error instanceof Error?error.message:'Could not change staff access.');}
  finally{
   for(const input of form.querySelectorAll<HTMLInputElement>('input[name=password],input[name=code]'))input.value='';
   setStatusBusy(false);
  }
 }
 const actionTitle=staffAction?.kind==='password'?'Require password reset':staffAction?.admin.suspended?'Restore staff access':'Suspend staff access';
 const actionDescription=staffAction?.kind==='password'
  ?'This ends all active sessions and emails a 24-hour link to the staff member. They must choose a new password before signing in again.'
  :staffAction?.admin.suspended?'The administrator can sign in again with their assigned permissions if their password is up to date.'
   :'Active sessions end immediately. Assigned permissions will be available again after restoration.';
 const allSelected=selectedScopes.length===scopes.length;
 const ownerEntry=admins.find(admin=>admin.subject===managerSubject);
 return <div className="space-y-5">
  <Card>
   <CardHeader>
    <div className="flex items-start gap-3">
     <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-primary"><ShieldCheck className="size-5"/></span>
     <div><CardTitle>Admin access management</CardTitle><CardDescription className="mt-1">Only the configured Platform Admin owner can change administrator access. Changes require fresh MFA and are audited; your own access is protected.</CardDescription></div>
    </div>
   </CardHeader>
   {ownerEntry&&<CardContent className="pt-0"><Badge variant="success"><Check className="size-3"/>Owner account verified</Badge></CardContent>}
  </Card>

  <AdminInvitations scopes={scopes}/>

  <div className="grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(340px,.85fr)]">
   <Card>
    <CardHeader className="flex-row items-center justify-between">
     <div><CardTitle>Platform administrators</CardTitle><CardDescription className="mt-1">Assign least-privilege scopes or select all privileges.</CardDescription></div>
     <Button type="button" variant="outline" size="sm" onClick={()=>void refresh()} disabled={loading}><RefreshCw className="size-3.5"/>Refresh</Button>
    </CardHeader>
    <CardContent className="space-y-3">
     {loading&&<p className="text-sm text-muted-foreground" role="status">Loading administrator accounts…</p>}
     {error&&<div className="rounded-lg border border-destructive/30 bg-accent p-3 text-sm text-accent-foreground" role="alert">{error}</div>}
     {!loading&&!error&&!admins.length&&<p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">No Platform Admin accounts are currently registered.</p>}
     {admins.map(admin=><div key={admin.subject} className="rounded-xl border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
       <div className="min-w-0">
        <p className="break-all text-sm font-semibold">{admin.email}</p>
        <p className="mt-1 text-xs text-muted-foreground">{admin.suspended?'Suspended':admin.emailVerified?'Verified account':'Email not verified'} · {admin.scopes.length} of {scopes.length} scopes</p>
        {admin.passwordResetRequired&&<Badge variant="outline" className="mt-2">Password reset required</Badge>}
       </div>
       <div className="flex flex-wrap gap-2">
       <Button type="button" size="sm" variant="outline" disabled={admin.subject===managerSubject||admin.suspended||!admin.emailVerified} onClick={()=>edit(admin)}>
        <UserCog className="size-3.5"/>{admin.subject===managerSubject?'Head Administrator':'Edit access'}
       </Button>
        {admin.subject!==managerSubject&&<Button type="button" variant="outline" size="sm"
         aria-label={(admin.suspended?'Restore ':'Suspend ')+admin.email}
         onClick={()=>openStaffAction(admin,'status')}>
         {admin.suspended?'Restore access':'Suspend'}
        </Button>}
        {admin.subject!==managerSubject&&!admin.suspended&&admin.emailVerified&&
         <Button type="button" variant="outline" size="sm" onClick={()=>openStaffAction(admin,'password')}>
          {admin.passwordResetRequired?'Send new reset link':'Require password reset'}
         </Button>}
       </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
       {admin.scopes.map(scope=><Badge key={scope} variant="outline" className="max-w-full break-all">{scope}</Badge>)}
       {!admin.scopes.length&&<span className="text-xs text-muted-foreground">No operational scopes assigned</span>}
      </div>
     </div>)}
    </CardContent>
   </Card>

   <Card>
    <CardHeader>
     <CardTitle className="flex items-center gap-2"><UserPlus className="size-4 text-primary"/>Grant or update access</CardTitle>
     <CardDescription>Enter the email of a verified, active staff account. Use staff invitations to create new accounts.</CardDescription>
    </CardHeader>
    <CardContent className="space-y-4">
     <label className="block space-y-1.5 text-sm font-medium">Staff email
      <Input type="email" autoComplete="off" maxLength={254} value={email} onChange={event=>setEmail(event.target.value)} placeholder="admin@example.com"/>
     </label>
     <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm">
      <Checkbox checked={platformAdmin} onChange={event=>{setPlatformAdmin(event.target.checked);if(!event.target.checked)setSelectedScopes([]);}}/>
      <span><span className="block font-medium">Platform Admin access</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">Uncheck to revoke this account's Platform Admin role and active scopes.</span></span>
     </label>
     {platformAdmin&&<fieldset className="space-y-3 rounded-lg border p-3">
      <legend className="px-1 text-sm font-medium">Allowed scopes</legend>
      <label className="flex cursor-pointer items-center gap-2 border-b pb-3 text-sm font-semibold">
       <Checkbox checked={allSelected} onChange={event=>setSelectedScopes(event.target.checked?[...scopes]:[])}/>
       All privileges ({scopes.length} scopes)
      </label>
      <div className="grid gap-2 sm:grid-cols-2">
       {scopes.map(scope=><label key={scope} className="flex min-w-0 cursor-pointer items-center gap-2 text-xs">
        <Checkbox checked={selectedScopes.includes(scope)} onChange={event=>toggleScope(scope,event.target.checked)}/>
        <span className="break-all">{scope}</span>
       </label>)}
      </div>
     </fieldset>}
     <label className="block space-y-1.5 text-sm font-medium">Reason for change
      <Input minLength={8} maxLength={500} value={reason} onChange={event=>setReason(event.target.value)} placeholder="Explain why this access is needed"/>
     </label>
     <label className="block space-y-1.5 text-sm font-medium">Your password
      <Input type="password" autoComplete="current-password" value={grantPassword} onChange={event=>setGrantPassword(event.target.value)} maxLength={128} disabled={busy}/>
     </label>
     <label className="block space-y-1.5 text-sm font-medium">{grantRecovery?'Unused recovery code':'Fresh authenticator code'}
      <Input autoComplete="one-time-code" value={grantCode} onChange={event=>setGrantCode(event.target.value)} maxLength={128} disabled={busy}/>
     </label>
     <label className="flex gap-2 text-sm"><input type="checkbox" checked={grantRecovery} onChange={e=>setGrantRecovery(e.target.checked)} disabled={busy}/>Use a recovery code</label>
     <Button type="button" className="w-full" disabled={busy||email.trim().length<3||reason.trim().length<8||!grantPassword||!grantCode} onClick={()=>void save()}>
      {busy?'Saving access…':platformAdmin?'Save admin access':'Revoke Platform Admin access'}
     </Button>
     <p className="text-xs leading-5 text-muted-foreground">Changes take effect on subsequent API requests. The target must sign in again if their current session does not include the new admin role.</p>
    </CardContent>
   </Card>
  </div>
  <Dialog open={staffAction!==null} onOpenChange={open=>{if(!open&&!statusBusy)setStaffAction(null);}}>
   {staffAction&&<DialogContent onEscapeKeyDown={event=>{if(statusBusy)event.preventDefault();}}>
    <DialogHeader>
     <DialogTitle>{actionTitle}</DialogTitle>
     <DialogDescription>
      {staffAction.admin.email} · {actionDescription}
     </DialogDescription>
    </DialogHeader>
    <form className="mt-5 space-y-4" onSubmit={changeStaffAccess}>
     <label className="block space-y-1.5 text-sm font-medium">Reason
      <Input name="reason" required minLength={8} maxLength={500} disabled={statusBusy}/>
     </label>
     <label className="block space-y-1.5 text-sm font-medium">Your password
      <Input name="password" type="password" autoComplete="current-password" required maxLength={128} disabled={statusBusy}/>
     </label>
     <label className="block space-y-1.5 text-sm font-medium">{useRecoveryCode?'Unused recovery code':'Fresh authenticator code'}
      <Input key={String(useRecoveryCode)} name="code" autoComplete="one-time-code" inputMode={useRecoveryCode?'text':'numeric'} required minLength={6} maxLength={useRecoveryCode?128:6} disabled={statusBusy}/>
     </label>
     <Button type="button" variant="ghost" size="sm" disabled={statusBusy} onClick={()=>setUseRecoveryCode(value=>!value)}>
      {useRecoveryCode?'Use an authenticator code':'Use a recovery code'}
     </Button>
     {statusError&&<p role="alert" className="text-sm text-destructive">{statusError}</p>}
     <div className="flex flex-wrap justify-end gap-2">
      <Button type="button" variant="outline" disabled={statusBusy} onClick={()=>setStaffAction(null)}>Cancel</Button>
      <Button type="submit" disabled={statusBusy}>{statusBusy?'Verifying…':actionTitle}</Button>
     </div>
    </form>
   </DialogContent>}
  </Dialog>
 </div>;
}
