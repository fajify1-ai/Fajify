'use client';
import {useCustomerLanguage} from '../webapp/store/customerLanguage';


export default function DeferredDelivery(){
 const {tr}=useCustomerLanguage();
 return <main className="connected"><section className="connection-state">
  <h1>{tr('Email and SMS delivery are not available yet')}</h1>
  <p>{tr('Password recovery, phone sign-in and delivery-dependent verification are currently disabled. No code or recovery message has been sent.')}</p>
  <a className="faji-primary" href="/login">{tr('Sign in with your password')}</a>
  <a className="faji-outline" href="/">{tr('All experiences')}</a>
 </section></main>;
}
