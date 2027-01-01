'use client';
import {useState,useRef} from 'react';
import {authPost} from '@faji/web-auth/client';
export function TicketAuth({onDone,onBack}:{onDone:()=>void;onBack?:()=>void}){
 const [register,setRegister]=useState(false),[second,setSecond]=useState(false),[backup,setBackup]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false);const lock=useRef(false);
 return <section className="ticket-panel"><h1>{second?'Verify your second factor':register?'Create your Fajify account':'Sign in to get tickets'}</h1><form className="ticket-fields" onSubmit={async e=>{
  e.preventDefault();if(lock.current)return;lock.current=true;setBusy(true);setError('');const data=new FormData(e.currentTarget);
  try{const email=String(data.get('email')??'').trim(),password=String(data.get('password')??'');let response;
   if(second)response=await authPost('two-factor/'+(backup?'verify-backup-code':'verify-totp'),{code:String(data.get('code')??''),trustDevice:false},'customer');
   else if(register){
    if(password!==String(data.get('confirmPassword')))throw Error('Passwords do not match.');
    response=await authPost('sign-up/email',{email,password,name:String(data.get('name')??''),accountType:'customer',termsAccepted:data.get('terms')==='on',callbackURL:window.location.origin},'customer');
   }else response=await authPost('sign-in/email',{email,password},'customer');
   if(response.twoFactorRedirect)setSecond(true);else onDone();
  }catch(error){setError(error instanceof Error?error.message:'Authentication unavailable.')}finally{lock.current=false;setBusy(false)}
 }}>
 {second?<label>{backup?'Recovery code':'Verification code'}<input required autoComplete="one-time-code" name="code" maxLength={128}/></label>:<>
 {register&&<label>Name<input name="name" required minLength={2} maxLength={120} autoComplete="name"/></label>}
 <label>Email<input type="email" required name="email" autoComplete="email" maxLength={254}/></label>
 <label>Password<input required type="password" name="password" autoComplete={register?'new-password':'current-password'} minLength={register?12:1} maxLength={128}/></label>
 {register&&<><label>Confirm password<input type="password" name="confirmPassword" minLength={12} maxLength={128} autoComplete="new-password" required/></label><label className="ticket-check"><input type="checkbox" name="terms" required/>I agree to the Fajify Terms &amp; Conditions and Privacy Policy.</label></>}
 </>}
 {error&&<p role="alert">{error}</p>}<button className="ticket-primary" disabled={busy}>{busy?'Please wait…':'Continue'}</button>
 </form>{second?<button className="ticket-text" onClick={()=>setBackup(v=>!v)}>{backup?'Use authenticator':'Use recovery code'}</button>:<button className="ticket-text" onClick={()=>{setRegister(v=>!v);setError('')}}>{register?'Already have an account? Sign in':'Create an account'}</button>}{onBack&&<button className="ticket-text" onClick={onBack}>Back to event</button>}</section>
}
