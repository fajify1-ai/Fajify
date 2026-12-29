'use client';
import {useCustomerLanguage} from '../webapp/store/customerLanguage';

import {useBusinessLanguage} from "@faji/business-web/connected/businessLanguage";

export default function DeferredDelivery({business=false}:{business?:boolean}={}){
 const customer=useCustomerLanguage(),merchant=useBusinessLanguage();
 const {tr}=business?merchant:customer;
 return <main className={business?"connected business-v2-deferred":"connected"}><section className="connection-state">
  <h1>{tr('Email and SMS delivery are not available yet')}</h1>
  <p>{tr('Password recovery, phone sign-in and delivery-dependent verification are currently disabled. No code or recovery message has been sent.')}</p>
  <a className="faji-primary" href={business?"/business/login":"/login"}>{tr('Sign in with your password')}</a>
  <a className="faji-outline" href="/">{tr('All experiences')}</a>
 </section></main>;
}
