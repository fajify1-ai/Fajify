'use client';
import {useEffect,useId,useRef,useState} from 'react';

const policies={
 terms:{
  title:'Terms and Conditions',
  introduction:'These terms cover how businesses use Fajify Business to sell tickets and take reservations.',
  sections:[
   ['Who can sell','You must be at least 18 and run a real business. We check your ID, CAC registration, location and bank account before you can publish, take bookings or get paid.'],
   ['Fees','Fajify takes 8% of each ticket and 30% of each table booking. Fajify pays the VAT on its share. Buyers pay the card fee, and they see it before they pay.'],
   ['Payouts','We pay to the bank account that matches your verified business name. How fast you are paid depends on your business health score.'],
   ['Refunds','Tickets are refunded only if the event is cancelled. Guests can cancel a table for free within 30 minutes of booking, get 90% back if they cancel more than 24 hours before, and get nothing back within 24 hours or for a no-show. Food they pre-ordered is never lost: it stays theirs to pick up.'],
   ['Your listings','Your events, menus and photos must be accurate and legal. We can pause a listing or an account that breaks these rules or harms guests.'],
   ['Changes and contact','We will tell you before these terms change. Questions go to Help and support in the app.']
  ]
 },
 privacy:{
  title:'Privacy Policy',
  introduction:'This explains what Fajify Business collects about you and your business, and why.',
  sections:[
   ['What we collect','Your name, phone, email, business details, ID and CAC documents, store location and photos, bank details for payouts, and your sales and bookings.'],
   ['Why we use it','To verify your business, run your tickets and bookings, pay you, prevent fraud and improve Fajify.'],
   ['Who sees it','Guests see your public store page. Payment and verification partners see what they need to do their part. We never sell your data.'],
   ['Your guests','You get the guest details needed to serve them, such as names and booking times. Use them only for that booking or event.'],
   ['Keeping it safe','Documents and bank details are stored encrypted, and only staff who need them can see them.'],
   ['Your choices','You can update your details, download your data or close your account from Account settings, subject to what the law asks us to keep.']
  ]
 }
} as const;

type Policy=keyof typeof policies;
export function BusinessPolicyPage({policy,onClose}:{policy:Policy;onClose:()=>void}){
 const page=policies[policy],dialog=useRef<HTMLDialogElement>(null),title=useId();
 useEffect(()=>{const el=dialog.current;if(!el)return;el.showModal();return()=>{if(el.open)el.close();};},[]);
 const close=()=>{dialog.current?.close();onClose();};
 return <dialog ref={dialog} className="v2-policy-page" aria-labelledby={title} onCancel={e=>{e.preventDefault();close();}}>
  <div className="v2-policy-content" lang="en">
   <header><button type="button" aria-label="Back" onClick={close}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m14 6-6 6 6 6M8 12h12" strokeLinecap="round" strokeLinejoin="round"/></svg></button><h1 id={title}>{page.title}</h1></header>
   <p className="v2-policy-draft"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="12" cy="12" r="10"/><path d="M12 11v6M12 7v1" strokeLinecap="round"/></svg>Draft summary for the prototype. The full document is being written.</p>
   <p className="v2-policy-intro">{page.introduction}</p>
   {page.sections.map(([heading,body])=><article key={heading}><h2>{heading}</h2><p>{body}</p></article>)}
   <p className="v2-policy-date">Last updated 28 December 2026</p>
  </div>
 </dialog>;
}

export function BusinessPolicyConsent({checked,onChange,required=true,translate=(s)=>s}:{checked:boolean;onChange:(checked:boolean)=>void;required?:boolean;translate?:(s:string)=>string}){
 const [policy,setPolicy]=useState<Policy|null>(null),id=useId();
 return <div className="v2-auth-terms">
  <input id={id} type="checkbox" aria-label={translate('I agree to the Fajify Business Terms and Conditions and Privacy Policy.')} required={required} checked={checked} onChange={e=>onChange(e.target.checked)}/>
  <div><label htmlFor={id}>{translate('I agree to the Fajify Business')}</label>{' '}
   <button type="button" onClick={()=>setPolicy('terms')}>{translate('Terms and Conditions')}</button>{' '}{translate('and')}{' '}
   <button type="button" onClick={()=>setPolicy('privacy')}>{translate('Privacy Policy')}</button>.
  </div>
  {policy&&<BusinessPolicyPage policy={policy} onClose={()=>setPolicy(null)}/>}
 </div>;
}
export function BusinessVerificationNotice({translate=(s)=>s}:{translate?:(s:string)=>string}){
 return <p className="v2-auth-policy"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/></svg><span>{translate('Publishing, bookings and payouts stay locked until your business verification is approved.')}</span></p>;
}
