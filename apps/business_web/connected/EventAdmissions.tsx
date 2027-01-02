'use client';
import {useState} from 'react';
import {useScoped} from './workspace';
import {useBusinessLanguage} from './businessLanguage';
import {BusinessState} from './BusinessLoading';
import {readAdmissionPage} from './eventAdmissionModel';

/** Only existing paid admissions are displayed. Complimentary invitations and
 * SMS delivery require their own issuance model and are not available here. */
export default function EventAdmissions({path}:{path:string}){
 const {tr,locale}=useBusinessLanguage(),limit=25;
 const [offset,setOffset]=useState(0);
 const resource=useScoped<unknown>(path+'?limit='+limit+'&offset='+offset);
 const data=readAdmissionPage(resource.data,limit,offset);
 const availableError=resource.error||(!resource.loading&&!data?tr('Ticket admissions unavailable.'):''),fmt=(n:number)=>n.toLocaleString(locale);
 return <div className="v2-event-admissions">
  <article className="faji-card v2-complimentary-note"><p>{tr('Complimentary guest passes unavailable.')}</p><button className="faji-primary" type="button" disabled>{tr('Add guest')}</button></article>
  <section aria-labelledby="event-admissions-title" className="v2-event-admissions-section">
   <h3 id="event-admissions-title">{tr('Ticket admissions')}</h3>
   <BusinessState loading={resource.loading} error={availableError} retry={resource.reload}>
    {data&&<>
     <div className="faji-card v2-event-admission-summary"><span>{tr('{count} admissions',{count:fmt(data.total)})}</span><strong>{tr('{count} checked in',{count:fmt(data.checkedIn)})}</strong></div>
     {data.items.length>0?<div className="faji-card v2-event-admission-list">{data.items.map(row=><article key={row.key} className="v2-event-admission-row">
      <span aria-hidden="true" className="v2-event-admission-avatar">{row.name.trim().split(/\s+/).slice(0,2).map(name=>Array.from(name)[0]).join('').toUpperCase()}</span>
      <div className="v2-event-admission-person"><strong>{row.name}</strong>{row.ticketClassName&&<small>{row.ticketClassName}</small>}</div>
      <span className="v2-event-admission-status" data-redeemed={row.status==='redeemed'}>{tr(row.status==='redeemed'?'Checked in':'Not in yet')}</span>
     </article>)}</div>:<p className="faji-card v2-event-admission-empty" role="status">{tr('No ticket admissions on this page.')}</p>}
     {(offset>0||data.nextOffset!==null)&&<div className="v2-event-admission-pages"><button className="faji-outline" type="button" disabled={offset===0} onClick={()=>setOffset(n=>Math.max(0,n-limit))}>{tr('Previous')}</button><button className="faji-outline" type="button" disabled={data.nextOffset===null} onClick={()=>{if(data.nextOffset!==null)setOffset(data.nextOffset)}}>{tr('Next')}</button></div>}
    </>}
   </BusinessState>
  </section>
 </div>;
}
