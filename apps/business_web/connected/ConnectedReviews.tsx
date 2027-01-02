'use client';
import {More,usePages} from '@faji/web-ui/client';
import type {Schema} from '@faji/web-ui/types';
import {useBusinessLanguage} from './businessLanguage';
import {useScoped} from './workspace';
import {BusinessState} from './BusinessLoading';
import {storeReviewStats} from './merchantStoreData';
export function ConnectedReviews({branchId,ticketing=false}:{branchId:string;ticketing?:boolean}){
 const {tr,locale}=useBusinessLanguage();
 const venue=useScoped<Schema<'VenueDetail'>>('discovery/venues/'+branchId);
 const reviews=usePages<Schema<'ReviewPage'>>('discovery/venues/'+branchId+'/reviews');
 const stats=storeReviewStats(venue.data,branchId);
 if(ticketing){
  const rating=stats?.rating??null;
  const ratingText=rating===null?'—':rating.toLocaleString(locale,{minimumFractionDigits:1,maximumFractionDigits:1});
  const rows=reviews.data?.items;
  const now=Date.now();
  return <section className="v2-ticket-reviews">
   <article className="faji-card v2-ticket-review-summary" aria-label={tr('Customer rating')}>
    <div className="v2-ticket-review-overall"><strong>{ratingText}</strong><ReviewStars rating={rating} label={rating===null?tr('Rating unavailable'):tr('{count} out of 5',{count:ratingText})}/></div>
    <div className="v2-ticket-review-meta"><span>{stats?tr('{count} reviews',{count:stats.count.toLocaleString(locale)}):tr('Review count unavailable')}</span>{stats&&<span>{tr('All time')}</span>}</div>
   </article>
   <BusinessState loading={reviews.loading} error={!rows?reviews.error:''} retry={reviews.reload}>
    {rows&&<article className="faji-card v2-ticket-review-list">
     {rows.map(row=>{
      const date=Date.parse(row.createdAt),age=reviewAge(date,now,locale);
      const validRating=Number.isInteger(row.rating)&&row.rating>=1&&row.rating<=5?row.rating:null;
      return <article key={row.id} className="v2-ticket-review-row">
       <div className="v2-ticket-review-row-title"><strong>{row.author==='Verified customer'?tr('Verified customer'):row.author}</strong><ReviewStars rating={validRating} label={validRating===null?tr('Rating unavailable'):tr('{count} out of 5',{count:validRating})}/></div>
       <p>{row.body}</p>
       {age&&<time dateTime={row.createdAt} title={new Date(date).toLocaleDateString(locale,{timeZone:'Africa/Lagos',day:'numeric',month:'short',year:'numeric'})}>{age}</time>}
       <button type="button" disabled title={tr('Reply unavailable')} aria-label={tr('Reply unavailable')} className="v2-ticket-review-reply">{tr('Reply')}</button>
      </article>;
     })}
     {!rows.length&&<p className="v2-ticket-review-empty" role="status">{tr('No reviews yet.')}</p>}
    </article>}
   </BusinessState>
   {reviews.error&&rows&&<BusinessState error={reviews.error} retry={reviews.reload}/>}
   <More translate={tr} resource={reviews}/>
  </section>;
 }
 return <section className="v2-health-detail v2-health-reference"><article className="faji-card health-reference-tips"><h2>{stats?.rating!=null?stats.rating.toFixed(1):'—'} <span style={{color:'#f59e0b'}}>★★★★★</span></h2><p>{stats?tr('{count} reviews',{count:stats.count}):tr('Reviews')}</p></article><BusinessState loading={reviews.loading} error={reviews.error} retry={reviews.reload}>{reviews.data?.items?.map(row=><article className="faji-card health-reference-tips" key={row.id}><strong>{row.author}</strong><span style={{color:'#f59e0b'}} aria-label={tr('{count} stars',{count:row.rating})}>{Number.isInteger(row.rating)&&row.rating>=1&&row.rating<=5?'★'.repeat(row.rating):'—'}</span><p>{row.body}</p>{Number.isFinite(Date.parse(row.createdAt))&&<small>{new Date(row.createdAt).toLocaleDateString(locale,{timeZone:'Africa/Lagos',day:'numeric',month:'short',year:'numeric'})}</small>}<button type="button" disabled>{tr('Reply')}</button></article>)}{reviews.data?.items?.length===0&&<p>{tr('No reviews yet.')}</p>}</BusinessState><More translate={tr} resource={reviews}/></section>;
}

function ReviewStars({rating,label}:{rating:number|null;label:string}){
 const filled=rating===null?0:Math.max(0,Math.min(5,Math.round(rating)));
 return <span role="img" aria-label={label} className="v2-ticket-review-stars">{'★'.repeat(filled)}{'☆'.repeat(5-filled)}</span>;
}
function reviewAge(date:number,now:number,locale:string){
 if(!Number.isFinite(date))return null;
 if(date>now)return new Date(date).toLocaleDateString(locale,{timeZone:'Africa/Lagos',day:'numeric',month:'short',year:'numeric'});
 const elapsed=(now-date)/1000;
 const units=[['year',31536000],['month',2592000],['week',604800],['day',86400],['hour',3600],['minute',60],['second',1]] as const;
 const [unit,seconds]=units.find(([,seconds])=>elapsed>=seconds)??units[units.length-1];
 const count=Math.floor(elapsed/seconds);
 return new Intl.RelativeTimeFormat(locale,{numeric:count===0?'auto':'always'}).format(-count,unit);
}
