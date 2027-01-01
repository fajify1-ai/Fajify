"use client";
import {PasswordToggle} from './visibility';
import {SocialOptions} from './social';
import {BusinessPolicyConsent,BusinessVerificationNotice} from './businessPolicy';
import {useState,useEffect,type FormEvent} from 'react';
import {authClient,authPost} from './client';
import {passwordsMatch} from './password';
export function AuthForm({mode,initialSecondFactor=false,returnTo='/dashboard',audience,onAuthenticated,handoffPending=false,emailOnly=false,verifyAvailable=false,accountBase='',translate=(message)=>message}:{mode:'login'|'register'|'recover'|'reset'|'verify'|'phone'|'phone-reset';initialSecondFactor?:boolean;returnTo?:'/ride'|'/dashboard'|'/customer'|'/customer#home'|`/customer#inviteFriends/${string}`|`/receipts/${string}`|'/business/dashboard'|'/business/dashboard#onboarding';audience?:'customer'|'business';onAuthenticated?:()=>void;handoffPending?:boolean;emailOnly?:boolean;verifyAvailable?:boolean;accountBase?:''|'/business';translate?:(message:string)=>string}){
 const business=audience==='business';
 const [resetToken,setResetToken]=useState('');
 const [termsAccepted,setTermsAccepted]=useState(false);
 const [email,setEmail]=useState('');
 const [showPassword,setShowPassword]=useState(false);
  const [showConfirm,setShowConfirm]=useState(false);
 useEffect(()=>{if(mode==='reset'){const url=new URL(window.location.href);setResetToken(url.searchParams.get('token')??'');url.searchParams.delete('token');window.history.replaceState(null,'',url.pathname+url.search+url.hash);}},[mode]);
 const [submitting,setBusy]=useState(false),[message,setMessage]=useState(''),[mfa,setMfa]=useState(initialSecondFactor),[backup,setBackup]=useState(false),[sent,setSent]=useState(false);
 const busy=submitting||handoffPending;
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(busy)return;
  if(mode==='register'){
   const values=new FormData(event.currentTarget);
   if(!passwordsMatch(String(values.get('password')??''),String(values.get('confirmPassword')??''))){setMessage('Passwords do not match.');return;}
  }
  setBusy(true);setMessage('');
  const values=new FormData(event.currentTarget),submittedEmail=String(values.get('email')??'').trim(),password=String(values.get('password')??''),code=String(values.get('code')??'');
  try{
   const data=mfa?await authPost('two-factor/'+(backup?'verify-backup-code':'verify-totp'),{code,trustDevice:false}):mode==='phone-reset'?await authPost(sent?'phone-number/reset-password':'phone-number/request-password-reset',{phoneNumber:String(values.get('phone')),otp:code,newPassword:password}):mode==='phone'?await authPost(sent?'phone-number/verify':'phone-number/send-otp',{phoneNumber:String(values.get('phone')),code:sent?code:undefined},audience??'customer'):mode==='login'?await authPost('sign-in/email',{email:submittedEmail,password},audience??'customer'):mode==='register'?await authPost('sign-up/email',{email:submittedEmail,password,name:String(values.get('name')),...(business?{phoneNumber:String(values.get('registrationPhone')??'').replace(/\s/g,'')}:{}),accountType:audience??'customer',termsAccepted,callbackURL:window.location.origin}):mode==='recover'?await authPost('request-password-reset',{email:submittedEmail,redirectTo:window.location.origin+accountBase+'/reset-password'}):mode==='verify'?await authPost('send-verification-email',{email:submittedEmail,callbackURL:window.location.origin+accountBase+'/login'}):await authPost('reset-password',{newPassword:password,token:resetToken});
   if(data.twoFactorRedirect){setMfa(true);return;}
   if((mode==='phone'||mode==='phone-reset')&&!sent){setSent(true);setMessage('Enter the verification code sent to your phone.');return;}
   if(mode==='phone-reset'){setMessage('Password updated. Sign in.');return;}
   if(mode==='login'||mode==='phone'||mode==='register'){if(business&&(mode==='login'||mode==='phone')){try{sessionStorage.setItem('fajify:business:choose-on-login','1')}catch{}}if(onAuthenticated)onAuthenticated();else window.location.assign(returnTo);}
   else setMessage(mode==='recover'?(business?'If the account exists, a recovery email has been sent.':'If the account is eligible and email delivery is available, check your inbox for a recovery link.'):mode==='verify'?'If the account needs verification and delivery is available, check your inbox.':'Password updated. You can sign in.');
  }catch(error){setMessage(error instanceof Error?error.message:'Authentication unavailable');}finally{setBusy(false);}
 }
 const heading=mfa?'Verify your second factor':mode==='login'?audience?'Welcome back':'Sign in':mode==='register'?(business?'Create your business account':'Create your Faji account'):mode==='recover'?(business?'Reset your password':'Recover your account'):mode==='verify'?'Verify your email address':mode==='phone'?'Phone sign-in':'Choose a new password';
 const intro=mfa?'Use your authenticator app or recovery code to continue.':mode==='login'?audience==='business'?'Log in to manage your bookings, tickets and payouts.':audience==='customer'?'Sign in to manage your plans and bookings.':'':mode==='register'?(business?'Set up your business in a few minutes. Run more than one? Add each with the same email and pick one when you log in.':'Create an account to get started with Fajify.'):mode==='recover'?(business?'Enter your email to request a password reset.':'Enter your email and we’ll help you recover your account.'):mode==='verify'?'Enter your account email to request a verification link.':mode==='phone'?'Sign in securely with your phone number.':'Choose a new password for your account.';
 return <main className="auth-form-page">{business&&!mfa&&mode==='register'&&<div className="v2-auth-step" aria-label={translate("Account creation, step 1 of 9")}><span aria-hidden="true"/><span>1/9</span></div>}<h1>{translate(heading)}</h1>{intro&&<p className="auth-form-intro">{translate(intro)}</p>}<form className="auth-form" onSubmit={submit} method="post" action="/api/auth/unavailable">
 {!mfa&&mode==='register'&&<p><label>{business?translate("Full name"):"Name"} <input name="name" placeholder={business?translate("Your full name"):undefined} autoComplete="name" required minLength={2} maxLength={120}/></label></p>}
 {!mfa&&mode==='register'&&business&&<p><label>{translate('Phone number')} <input name="registrationPhone" autoComplete="tel" type="tel" pattern="\+[1-9][0-9]{6,14}" placeholder="+2348012345678" required/></label></p>}
 {!mfa&&mode==='register'&&!business&&<p><label><input type="checkbox" required checked={termsAccepted} onChange={event=>setTermsAccepted(event.target.checked)}/> I agree to the Fajify Terms &amp; Conditions and Privacy Policy.</label></p>}
 {!mfa&&!['reset','phone','phone-reset'].includes(mode)&&<p><label>{business?translate("Email address"):"Email"} <input name="email" type="email" autoComplete="email" placeholder={audience==='business'?'you@business.com':'you@email.com'} required maxLength={254} value={email} onChange={event=>setEmail(event.target.value)}/></label></p>}
 {!mfa&&(mode==='phone'||mode==='phone-reset')&&<p><label>Phone number <input name="phone" type="tel" autoComplete="tel" pattern="\+[1-9][0-9]{6,14}" required readOnly={sent}/></label></p>}
 {!mfa&&!['recover','verify','phone'].includes(mode)&&(mode!=='phone-reset'||sent)&&<p><label>{business?translate("Password"):"Password"} <span className="auth-password-field"><input name="password" type={showPassword?'text':'password'} autoComplete={mode==='login'?'current-password':'new-password'} placeholder={business?translate(mode==='login'?'Your password':'At least 12 characters'):undefined} minLength={mode==='login'?1:12} required maxLength={128}/><PasswordToggle visible={showPassword} toggle={()=>setShowPassword(value=>!value)}/></span></label></p>}
 {!mfa&&mode==='register'&&<p><label>{business?translate("Confirm password"):"Confirm password"} <span className="auth-password-field"><input name="confirmPassword" type={showConfirm?"text":"password"} autoComplete="new-password" minLength={12} required maxLength={128}/><PasswordToggle confirmation visible={showConfirm} toggle={()=>setShowConfirm(value=>!value)}/></span></label></p>}
 {(mfa||(mode==='phone'||mode==='phone-reset')&&sent)&&<p><label>{translate(backup?'Recovery code':'Verification code')} <input name="code" autoComplete="one-time-code" required maxLength={128}/></label></p>}
 {!mfa&&mode==='register'&&business&&<BusinessPolicyConsent checked={termsAccepted} onChange={setTermsAccepted} translate={translate}/>}
 {!mfa&&mode==='register'&&business&&<BusinessVerificationNotice translate={translate}/>}
 {!mfa&&mode==='login'&&<div className="auth-form-options"><a href={accountBase+'/recover'}>{business?translate('Forgotten password?'):'Forgot password?'}</a>{verifyAvailable&&!business&&<> · <a href={accountBase+'/verify-email'}>Verify email</a></>}</div>}
 <button disabled={busy} type="submit">{translate(busy?'Please wait…':business&&!mfa&&mode==='login'?'Log in':business&&mode==='recover'?'Send reset link':business&&mode==='reset'?'Save new password':'Continue')}</button><p role="status">{translate(message)}</p></form>
 {audience&&!mfa&&(mode==='login'||mode==='register')&&<SocialOptions business={business} register={mode==='register'} translate={business?translate:undefined}/>}
 {mfa&&<button onClick={()=>setBackup(!backup)}>{translate(backup?'Use authenticator':'Use recovery code')}</button>}
 {business&&!mfa&&(mode==='login'||mode==='register')?<p className="v2-auth-switch">{translate(mode==='login'?'New to Fajify Business?':'Already have an account?')} <a href={mode==='login'?'/register':'/login'}>{translate(mode==='login'?'Create an account':'Log in')}</a></p>:business?null:<nav aria-label={translate('Account')}><a href={accountBase+'/login'}>{translate('Sign in')}</a> · <a href={accountBase+'/register'}>{translate('Register')}</a> · {mode!=='login'&&<> <a href={accountBase+'/recover'}>{translate('Forgot password')}</a> · </>}{emailOnly?<a href={accountBase+'/verify-email'}>{translate('Verify email')}</a>:<><a href="/phone-login">{translate('Phone sign-in')}</a> · <a href="/phone-recovery">{translate('Phone recovery')}</a></>}</nav>}</main>;
}
export function SignOut({signInHref='/login',beforeSignOut,translate=(message)=>message}:{signInHref?:'/login'|'/business/login';beforeSignOut?:()=>Promise<void>;translate?:(message:string)=>string}){const [error,setError]=useState('');return <><button onClick={async()=>{try{await beforeSignOut?.();const result=await authClient.signOut();if(result.error)throw Error();window.location.assign(signInHref);}catch{setError('Sign out failed. Please retry.');}}}>{translate('Sign out')}</button><p role="status">{error?translate(error):null}</p></>;}
