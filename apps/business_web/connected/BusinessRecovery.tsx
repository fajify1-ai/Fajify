'use client';
import {AuthShell} from './AuthPage';
import {useBusinessLanguage} from './businessLanguage';

/** Email/SMS are disabled by the current unified ingress. Fields accept local input only; disabled actions cannot send a code or reset request. */
export default function BusinessRecovery({backHref='/login'}:{backHref?:string}){
 const {tr}=useBusinessLanguage();
 return <AuthShell mode="recover" backHref={backHref}><main className="auth-form-page">
  <h1>{tr('Reset your password')}</h1>
  <p className="v2-recovery-unavailable">{tr('Password recovery is unavailable until email or SMS delivery is enabled.')}</p>
  <div className="v2-recovery-fields">
   <label>{tr('Phone or email')}<input placeholder={tr('Phone or email')} autoComplete="off"/></label>
   <button type="button" className="v2-recovery-send" disabled>{tr('Send me a code')}</button>
   <label>{tr('Code')}<input placeholder={tr('6-digit code')} autoComplete="off"/></label>
   <label>{tr('New password')}<input type="password" placeholder={tr('At least 12 characters')} autoComplete="new-password"/></label>
   <button type="button" disabled>{tr('Save new password')}</button>
  </div>
 </main></AuthShell>;
}
