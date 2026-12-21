'use client';
import {useBusinessLanguage} from '../connected/businessLanguage';

export default function ErrorPage({reset}:{reset:()=>void}){
 const {tr}=useBusinessLanguage();
 return <main className="connected">
  <section className="connection-state">
   <h1>{tr('Connection unavailable')}</h1>
   <p>{tr('We could not verify this session. Your account has not been changed.')}</p>
   <button className="faji-primary" onClick={reset}>{tr('Try again')}</button>
   <a href="/login">{tr('Sign in')}</a>
   <a href="/">{tr('Homepage')}</a>
  </section>
 </main>;
}
