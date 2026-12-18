'use client';

import {useCallback,useEffect,useState,type FormEvent} from 'react';
import {authPost} from '@faji/web-auth/client';
import {MailPlus} from 'lucide-react';
import {toast} from 'sonner';
import {adminRequest,useAdminCommand} from '../../lib/admin-api';
import {Badge} from '../ui/badge';
import {Button} from '../ui/button';
import {Card,CardContent,CardDescription,CardHeader,CardTitle} from '../ui/card';
import {Checkbox} from '../ui/checkbox';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '../ui/dialog';
import {Input} from '../ui/input';

type Invitation={id:string;email:string;name:string;expiresAt:string;status:'pending'|'accepted'|'revoked'|'expired'};
const expiryFormat=new Intl.DateTimeFormat('en-NG',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Lagos'});

type Action={kind:'invite'}|{kind:'revoke';invitation:Invitation};

export default function AdminInvitations({scopes}:{scopes:readonly string[]}){
 const [invitations,setInvitations]=useState<Invitation[]>([]);
 const [loading,setLoading]=useState(true);
 const [loadError,setLoadError]=useState('');
 const [action,setAction]=useState<Action|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [recovery,setRecovery]=useState(false);
 const run=useAdminCommand();

 const refresh=useCallback(async()=>{
  setLoading(true);
  setLoadError('');
  try{setInvitations(await adminRequest<Invitation[]>('admin/access/staff-invitations'));}
  catch(cause){setLoadError(cause instanceof Error?cause.message:'Could not load invitations.');}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{void refresh();},[refresh]);

 function open(next:Action){
  setError('');
  setRecovery(false);
  setAction(next);
 }

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!action||busy)return;
  const form=event.currentTarget,values=new FormData(form);
  const reason=String(values.get('reason')??'').trim();
  const password=String(values.get('password')??'');
  const code=String(values.get('code')??'').trim();
  if(reason.length<8){setError('Enter a reason of at least eight characters.');return;}
  setBusy(true);
  setError('');
  try{
   await authPost('faji/step-up',{password,...(recovery?{backupCode:code}:{code})});
   if(action.kind==='invite'){
    const result=await run<{delivery:'sent'|'unconfirmed'|'inactive'}>('admin/access/staff-invitations',{
     email:String(values.get('email')??'').trim(),name:String(values.get('name')??'').trim(),reason,scopes:values.getAll('scope')
    });
    if(result.delivery==='sent')toast.success('Staff invitation sent.');
    else if(result.delivery==='unconfirmed')toast.error('The invitation was created, but email delivery could not be confirmed. Send a new invitation to replace the link.');
    else toast.error('This invitation is no longer active. Refresh and review the invitation history.');
   }else{
    const result=await run<{changed:boolean}>('admin/access/staff-invitations/'+action.invitation.id+'/revoke',{reason});
    toast.success(result.changed?'Staff invitation revoked.':'This invitation is no longer pending.');
   }
   setAction(null);
   await refresh();
  }catch(cause){setError(cause instanceof Error?cause.message:'The invitation request failed.');}
  finally{
   for(const input of form.querySelectorAll<HTMLInputElement>('input[name=password],input[name=code]'))input.value='';
   setBusy(false);
  }
 }

 return <Card>
  <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
   <div><CardTitle>Staff invitations</CardTitle><CardDescription className="mt-1">Invite staff with a dedicated work email. Each link expires after 24 hours.</CardDescription></div>
   <Button type="button" onClick={()=>open({kind:'invite'})}><MailPlus className="size-4"/>Invite staff</Button>
  </CardHeader>
  <CardContent className="space-y-3">
   {loading&&<p className="text-sm text-muted-foreground" role="status">Loading staff invitations…</p>}
   {loadError&&<div className="flex flex-wrap items-center gap-3" role="alert"><p className="text-sm text-destructive">{loadError}</p><Button type="button" variant="outline" size="sm" onClick={()=>void refresh()}>Retry</Button></div>}
   {!loading&&!loadError&&!invitations.length&&<p className="text-sm text-muted-foreground">No staff invitations yet.</p>}
   {invitations.map(invitation=><div key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3">
    <div className="min-w-0">
     <p className="break-words text-sm font-semibold">{invitation.name}</p>
     <p className="break-all text-xs text-muted-foreground">{invitation.email}</p>
     {invitation.status==='pending'&&<p className="mt-1 text-xs text-muted-foreground">
      Expires <time dateTime={invitation.expiresAt}>{expiryFormat.format(new Date(invitation.expiresAt))}</time> Lagos time
     </p>}
    </div>
    <div className="flex flex-wrap items-center gap-2">
     <Badge variant={invitation.status==='accepted'?'success':'outline'} className="capitalize">{invitation.status}</Badge>
     {invitation.status==='pending'&&<Button type="button" variant="outline" size="sm" onClick={()=>open({kind:'revoke',invitation})}>Revoke link</Button>}
    </div>
   </div>)}
  </CardContent>
  <Dialog open={action!==null} onOpenChange={value=>{if(!value&&!busy)setAction(null);}}>
   {action&&<DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
    <DialogHeader>
     <DialogTitle>{action.kind==='invite'?'Invite a staff administrator':'Revoke staff invitation'}</DialogTitle>
     <DialogDescription>{action.kind==='invite'?'Sending another invitation to the same email replaces its earlier link.':action.invitation.email+' will need a new invitation link.'}</DialogDescription>
    </DialogHeader>
    <form className="space-y-4" onSubmit={submit}>
     {action.kind==='invite'&&<>
      <label className="block space-y-1.5 text-sm font-medium">Full name
       <Input name="name" autoComplete="off" required minLength={2} maxLength={100} disabled={busy}/>
      </label>
      <label className="block space-y-1.5 text-sm font-medium">Work email
       <Input name="email" type="email" autoComplete="off" required maxLength={254} disabled={busy}/>
      </label>
      <fieldset className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2">
       <legend className="px-1 text-sm font-medium">Allowed scopes</legend>
       {scopes.map(scope=><label className="flex items-center gap-2 break-all text-xs" key={scope}>
        <Checkbox name="scope" value={scope} disabled={busy}/>{scope}
       </label>)}
      </fieldset>
     </>}
     <label className="block space-y-1.5 text-sm font-medium">Reason
      <Input name="reason" required minLength={8} maxLength={500} disabled={busy}/>
     </label>
     <label className="block space-y-1.5 text-sm font-medium">Your password
      <Input name="password" type="password" autoComplete="current-password" required maxLength={128} disabled={busy}/>
     </label>
     <label className="block space-y-1.5 text-sm font-medium">{recovery?'Unused recovery code':'Fresh authenticator code'}
      <Input key={String(recovery)} name="code" autoComplete="one-time-code" inputMode={recovery?'text':'numeric'} required minLength={6} maxLength={recovery?128:6} disabled={busy}/>
     </label>
     <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={()=>setRecovery(value=>!value)}>{recovery?'Use an authenticator code':'Use a recovery code'}</Button>
     {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
     <div className="flex justify-end gap-2">
      <Button type="button" variant="outline" disabled={busy} onClick={()=>setAction(null)}>Cancel</Button>
      <Button type="submit" disabled={busy}>{busy?'Verifying…':action.kind==='invite'?'Send invitation':'Revoke invitation'}</Button>
     </div>
    </form>
   </DialogContent>}
  </Dialog>
 </Card>;
}
