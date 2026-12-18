'use client';

import Image from 'next/image';
import Link from 'next/link';
import {useEffect,useState,type FormEvent} from 'react';
import {authPost} from '@faji/web-auth/client';
import styles from '../login/login.module.css';

export default function StaffInvitationForm(){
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
   await authPost('faji/accept-staff-invitation',{token,password},'admin');
   form.reset();
   window.history.replaceState(window.history.state,'',window.location.pathname);
   setToken(null);
   setAccepted(true);
  }catch(cause){setError(cause instanceof Error?cause.message:'Staff account setup failed.');}
  finally{setBusy(false);}
 }

 return <main className={styles.page}>
  <header className={styles.brand}>
   <Image className={styles.logo} src="/brand/fajify-logo-primary-horizontal.svg" alt="Fajify" width={110} height={41} priority/>
   <span className={styles.brandAdmin}>ADMIN</span>
  </header>
  <section className={styles.card} aria-labelledby="invitation-title">
   <h1 id="invitation-title">{accepted?'Your staff account is ready':'Set up your staff account'}</h1>
   {accepted?<p className={styles.subtitle}>Sign in with the email that received your invitation and the password you just created.</p>:
    <p className={styles.subtitle}>{valid?'Create a password with at least 12 characters.':token===null?'Checking your invitation link…':'Open the link from your invitation email. If the link is missing or expired, request a new one from the Head Administrator.'}</p>}
   {valid&&!accepted&&<form onSubmit={submit} className={styles.form}>
    <label htmlFor="staff-password">New password</label>
    <input id="staff-password" name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} disabled={busy}/>
    <label className="mt-4" htmlFor="staff-password-confirmation">Confirm password</label>
    <input id="staff-password-confirmation" name="confirmPassword" type="password" autoComplete="new-password" required minLength={12} maxLength={128} disabled={busy}/>
    {error&&<p className={styles.message} role="alert">{error}</p>}
    <button className={styles.submit} type="submit" disabled={busy}>{busy?'Setting up account…':'Create staff account'}</button>
   </form>}
   <Link href="/login" className={styles.textButton}>{accepted?'Sign in to Admin':'Back to sign in'}</Link>
  </section>
 </main>;
}
