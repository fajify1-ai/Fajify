'use client';
import {authPost} from '@faji/web-auth/client';
import {Input} from '../ui/input';

export async function confirmProviderAccess(data:FormData){
 const password=String(data.get('settingsPassword')??''),code=String(data.get('settingsCode')??'').trim();
 if(!password||!code)throw new Error('Confirm your account password and authenticator or recovery code.');
 await authPost('faji/step-up',{password,...(data.has('settingsRecovery')?{backupCode:code}:{code})});
}
export function ProviderReauthFields({busy,purpose="changing provider settings"}:{busy:boolean;purpose?:string}){
 return <fieldset className="grid gap-3 border-t pt-4" disabled={busy}>
  <legend className="text-sm font-semibold">Confirm Head Administrator access</legend>
  <p className="text-xs text-muted-foreground">For security, {purpose} requires your password and an authenticator or recovery code. Manage your authenticator in <a href="/account-security" className="underline">Account security</a>.</p>
  <label className="grid gap-2 text-sm font-medium">Account password<Input name="settingsPassword" type="password" autoComplete="current-password" required/></label>
  <label className="grid gap-2 text-sm font-medium">Authenticator or recovery code<Input name="settingsCode" type="password" autoComplete="one-time-code" required/></label>
  <label className="flex items-center gap-2 text-sm"><input name="settingsRecovery" type="checkbox"/>Use a recovery code</label>
 </fieldset>;
}
