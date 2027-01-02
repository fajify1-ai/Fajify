'use client';
import {useState} from 'react';
import {useBusinessLanguage} from './businessLanguage';
import type {MerchantRow} from '@faji/web-ui/types';
export function HealthGlyph({name}:{name:'star'|'check'|'money'|'message'|'trend'|'next'| 'orders'}){
 const paths={star:'m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z',check:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0m-15 0 3 3 6-6',money:'M3 6h18v12H3zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M6 12h.01M18 12h.01',message:'M4 4h16v13H9l-5 4V4Z',trend:'m3 16 6-6 4 4 8-8m-6 0h6v6',next:'m9 6 6 6-6 6',orders:'M4 4h16v16H4zM8 8h8M8 12h8M8 16h5'};
 return <svg aria-hidden="true" viewBox="0 0 24 24" width={name==='next'?16:20} height={name==='next'?16:20} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}
export function HealthRing({score}:{score:number|null}){
 const {tr}=useBusinessLanguage();
 return <div className="v2-score-ring" role="img" aria-label={score===null?tr('Score unavailable'):tr('{score} out of 100',{score})}><svg aria-hidden="true" viewBox="0 0 116 116"><circle cx="58" cy="58" r="50"/>{score!==null&&<circle className="v2-score-fill" cx="58" cy="58" r="50" pathLength="100" strokeDasharray={score+' 100'} data-tone={score>=80?'good':score>=70?'watch':'poor'}/>}</svg><strong>{score??'—'}</strong></div>;
}
export function HealthFactor({icon,title,description,tail,tone,onClick}:{icon:Parameters<typeof HealthGlyph>[0]['name'];title:string;description:string;tail:string;tone?:'good'|'watch'|'poor'|'unknown';onClick?:()=>void}){
 const content=<><HealthGlyph name={icon}/><span className="health-factor-copy"><strong>{title}</strong><small>{description}</small></span><span className="health-factor-tail" data-tone={tone}>{tail}</span>{onClick&&<HealthGlyph name="next"/>}</>;
 return onClick?<button type="button" className="health-factor-row" onClick={onClick}>{content}</button>:<div className="health-factor-row">{content}</div>;
}
export function ReferenceHealth({name,branches,selected,onReviews}:{name:string;branches:MerchantRow[];selected:string;onReviews:()=>void}){
 const {tr}=useBusinessLanguage();
 // Only branch rows already authorized for this disconnected review are offered.
 const [chosen,setChosen]=useState(selected||branches[0]?.id||'');
 const selectedBranch=branches.find(row=>row.id===chosen)??branches[0];
 const scoreFor=(id:string)=>{const index=branches.findIndex(row=>row.id===id);return index===0?84:index===1?79:48};
 const value=selectedBranch?scoreFor(selectedBranch.id):84;
 const caption=selectedBranch?.name?name+' '+selectedBranch.name:name;
 return <section className="v2-health-detail v2-health-reference">
  {branches.length>0&&<div className="health-location-pills" role="group" aria-label={tr('Location')} >{branches.map(row=><button key={row.id} type="button" aria-pressed={selectedBranch?.id===row.id} onClick={()=>setChosen(row.id)}>{row.name} · {scoreFor(row.id)}</button>)}</div>}
  <p className="health-reference-intro">{tr('Each location has its own score, from its own bookings, no-shows and reviews. A low score pauses only that location. Fraud pauses the whole business and every location.')}</p>
  <article className="faji-card v2-health-score health-horizontal-score"><HealthRing score={value}/><div><h2>{caption}: {tr(value>=80?'Very good':value>=70?'Good':'Needs attention')}</h2><p>{tr("Your score shows guests and Fajify that you're reliable. It updates every day.")}</p></div></article>
  <p className="v2-detail-caption">{tr('WHAT COUNTS')}</p>
  <article className="faji-card health-reference-factors">
   <HealthFactor icon="star" title={tr('Guest reviews')} description={tr('4.6 from 38 reviews')} tail={tr('Strong')} tone="good" onClick={onReviews}/>
   <HealthFactor icon="check" title={tr('Bookings honoured')} description={tr('98% of bookings')} tail={tr('Strong')} tone="good"/>
   <HealthFactor icon="money" title={tr('Refund complaints')} description={tr('None in 90 days')} tail={tr('Strong')} tone="good"/>
   <HealthFactor icon="message" title={tr('Replies to reviews')} description={tr('You reply in about 3 days')} tail={tr('Could be better')} tone="watch"/>
  </article>
  <article className="faji-card health-reference-tips"><h2>{tr('How to raise it')}</h2>{['Reply to reviews within a day','Mark no-shows the same night','Keep your hours and menu up to date'].map(line=><p key={line}><HealthGlyph name="trend"/><span>{tr(line)}</span></p>)}</article>
  <article className="faji-card health-reference-tips"><h2>{tr('What a good score gets you')}</h2><div className="health-benefit"><strong>{tr('80 and up')}</strong><span>{tr('Paid before your events')}</span></div><div className="health-benefit"><strong>{tr('90 and up')}</strong><span>{tr('Faster payouts and a featured spot')}</span></div></article>
 </section>;
}
type Review={name:string;stars:string;text:string;date:string;reply?:string};
const initialReviews:Review[]=[{name:'Chidinma E.',stars:'★★★★★',text:'Food was ready the minute we sat down. The jollof is serious.',date:'2 days ago'},{name:'Seyi A.',stars:'★★★★☆',text:'Lovely spot. AC was a bit weak.',date:'4 days ago'},{name:'Bayo O.',stars:'★★★★★',text:'Booked in a minute. Will come again.',date:'1 week ago',reply:'Thank you, Bayo! See you soon.'}];
export function ReferenceReviews(){
 const {tr}=useBusinessLanguage();const [reviews,setReviews]=useState(initialReviews),[reply,setReply]=useState<number|null>(null);
 return <section className="v2-health-detail v2-health-reference"><article className="faji-card health-reference-tips"><h2>4.6 <span style={{color:'#f59e0b'}}>★★★★★</span></h2><p>{tr('38 reviews')} · {tr('Last 90 days')}</p></article>{reviews.map((row,i)=><article className="faji-card health-reference-tips" key={row.name}><strong>{row.name}</strong><span style={{color:'#f59e0b'}}>{row.stars}</span><p>{row.text}</p><small>{tr(row.date)}</small>{row.reply?<p>{tr('You replied:')} {row.reply}</p>:reply===i?<form onSubmit={e=>{e.preventDefault();const value=String(new FormData(e.currentTarget).get('reply')??'').trim();if(value){setReviews(old=>old.map((r,n)=>n===i?{...r,reply:value}:r));setReply(null);}}}><textarea name="reply" required maxLength={1000} aria-label={tr('Reply')}/><button className="setup-reference-save">{tr('Reply')}</button></form>:<button type="button" onClick={()=>setReply(i)}>{tr('Reply')}</button>}</article>)}</section>;
}
