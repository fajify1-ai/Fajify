'use client';

import Image from 'next/image';
import Link from 'next/link';
import {useEffect,useState,type FormEvent} from 'react';
import {authPost} from '@faji/web-auth/client';
import styles from './login/login.module.css';

const wording={
 invitation:{
  path:'faji/accept-staff-invitation',title:'Set up your staff account',success:'Your staff account is ready',
  successText:'Sign in with the email that received your invitation and the password you just created.',
  missing:'Open the link from your invitation email. If the link is missing or expired, request a new one from the Head Administrator.',
  checking:'Checking your invitation link…',submit:'Create staff account',busy:'Setting up account…',failure:'Staff account setup failed.'
 },
 reset:{
  path:'faji/complete-staff-password-reset',title:'Reset your staff password',success:'Your password has been changed',
  successText:'Sign in to Admin using your new password.',
  missing:'Open the link from your reset email. If the link is missing or expired, request a new one from the Head Administrator.',
  checking:'Checking your reset link…',submit:'Save new password',busy:'Saving password…',failure:'Staff password reset failed.'
 }
};

export default function StaffPasswordForm({mode}:{mode:keyof typeof wording}){
 const copy=wording[mode];
 const [token,setToken]=useState<string|null>(null);
 const [busy,setBusy]=useState(false);
 const [accepted,setAccepted]=useState(false);
 const [error,setError]=useState('');

 useEffect(()=>{
  function readToken(){setToken(window.location.hash.slice(1));}
  readToken();
  window.addEventListener('hashchange',readToken);
  return ()=>window.removeEventListener('hashchange',readToken);
 },[]);
 const valid=token!==null&&/^[a-f0-9-]{36}\.[A-Za-z0-9_-]{43}$/.test(token);

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!token||busy)return;
  const form=event.currentTarget;
  const data=new FormData(form);
  const password=String(data.get('password')??'');
  if(password!==data.get('confirmPassword')){setError('The passwords must match.');return;}
  setBusy(true);
  setError('');
  try{
   await authPost(copy.path,{token,password},'admin');
   form.reset();
   window.history.replaceState(window.history.state,'',window.location.pathname);
   setToken(null);
   setAccepted(true);
  }catch(cause){setError(cause instanceof Error?cause.message:copy.failure);}
  finally{setBusy(false);}
 }

 return <main className={styles.page}>
  <header className={styles.brand}>
   <Image className={styles.logo} src="/brand/fajify-logo-primary-horizontal.svg" alt="Fajify" width={110} height={41} priority/>
   <span className={styles.brandAdmin}>ADMIN</span>
  </header>
  <section className={styles.card} aria-labelledby="staff-password-title">
   <h1 id="staff-password-title">{accepted?copy.success:copy.title}</h1>
   {accepted?<p className={styles.subtitle}>{copy.successText}</p>:
    <p className={styles.subtitle}>{valid?'Create a password with at least 12 characters.':token===null?copy.checking:copy.missing}</p>}
   {valid&&!accepted&&<form onSubmit={submit} className={styles.form}>
    <label htmlFor="staff-password">New password</label>
    <input id="staff-password" name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} disabled={busy}/>
    <label className="mt-4" htmlFor="staff-password-confirmation">Confirm password</label>
    <input id="staff-password-confirmation" name="confirmPassword" type="password" autoComplete="new-password" required minLength={12} maxLength={128} disabled={busy}/>
    {error&&<p className={styles.message} role="alert">{error}</p>}
    <button className={styles.submit} type="submit" disabled={busy}>{busy?copy.busy:copy.submit}</button>
   </form>}
   <Link href="/login" className={styles.textButton}>{accepted?'Sign in to Admin':'Back to sign in'}</Link>
  </section>
 </main>;
}
