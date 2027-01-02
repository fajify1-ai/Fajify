'use client';
import type {BusinessOverview} from '@faji/web-ui/types';
import {useBusinessLanguage} from './businessLanguage';
import {validRating,validScore} from './arrivalDisplay';
import {HealthRing,HealthFactor,HealthGlyph} from './ReferenceHealth';

/** The overview exposes visible, business-wide reviews and a 30-day score;
 * it does not expose event completion, refund complaints, reply timings, or
 * score-triggered benefits. Never infer these from ticket sales or refunds. */
export function ticketReviewMetric(data:BusinessOverview){
 const count=typeof data.review_count==='number'&&Number.isSafeInteger(data.review_count)&&data.review_count>=0?data.review_count:null;
 const rating=validRating(data.customer_rating);
 const rated=count!==null&&count>0&&rating!==null&&rating>=1;
 return {count,rating:rated?rating:null,tone:rated?(rating>=4?'good':'watch') as 'good'|'watch':undefined};
}

export default function TicketBusinessHealth({data,onReviews}:{data:BusinessOverview;onReviews?:()=>void}){
 const {tr,locale}=useBusinessLanguage();
 const value=validScore(data.health_score);
 const reviews=ticketReviewMetric(data);
 const unavailable=tr('Unavailable');
 const reviewDescription=reviews.count===null?tr('Review count unavailable'):
  reviews.rating===null?tr('{count} reviews',{count:reviews.count.toLocaleString(locale)}):
  tr(reviews.count===1?'{rating} from {count} review':'{rating} from {count} reviews',{rating:reviews.rating.toLocaleString(locale,{minimumFractionDigits:1,maximumFractionDigits:1}),count:reviews.count.toLocaleString(locale)});
 const reviewStatus=reviews.tone?tr(reviews.tone==='good'?'Strong':'Could be better'):unavailable;
 return <section className="v2-health-detail v2-health-reference v2-ticket-health">
  <article className="faji-card v2-health-score health-horizontal-score">
   <HealthRing score={value}/><div><h2>{value===null?tr('Score unavailable'):tr(value>=85?'Excellent':value>=70?'Good':'Needs attention')}</h2>
    <p>{value===null?tr('Requires at least five recent reviews and five completed or cancelled orders.'):tr('Based on customer reviews and order completion over the last 30 days.')}</p>
   </div>
  </article>
  <p className="v2-detail-caption">{tr('WHAT COUNTS')}</p>
  <article className="faji-card health-reference-factors">
   <HealthFactor icon="star" title={tr('Guest reviews')} description={reviewDescription} tail={reviewStatus} tone={reviews.tone??'unknown'} onClick={onReviews}/>
   <HealthFactor icon="check" title={tr('Events that ran as planned')} description="—" tail={unavailable} tone="unknown"/>
   <HealthFactor icon="money" title={tr('Refund complaints')} description="—" tail={unavailable} tone="unknown"/>
   <HealthFactor icon="message" title={tr('Replies to reviews')} description="—" tail={unavailable} tone="unknown"/>
  </article>
  <article className="faji-card health-reference-tips v2-ticket-health-tips">
   <h2>{tr('How to raise it')}</h2>
   {['Review guest feedback','Complete orders as agreed','Keep your hours and menu up to date'].map(line=><p key={line}><HealthGlyph name="trend"/><span>{tr(line)}</span></p>)}
  </article>
  <article className="faji-card health-reference-tips v2-ticket-health-benefits">
   <h2>{tr('What a good score gets you')}</h2>
   <div className="health-benefit"><span>{tr('80 and up')}</span><strong>{unavailable}</strong></div>
   <div className="health-benefit"><span>{tr('90 and up')}</span><strong>{unavailable}</strong></div>
  </article>
 </section>;
}
