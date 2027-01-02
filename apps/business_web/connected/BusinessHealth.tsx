'use client';
import type {BusinessOverview} from '@faji/web-ui/types';
import {useBusinessLanguage} from './businessLanguage';
import {validRating,validScore} from './arrivalDisplay';
import {BusinessState as State} from './BusinessLoading';
import {HealthRing,HealthFactor,HealthGlyph} from './ReferenceHealth';
import TicketBusinessHealth from './TicketBusinessHealth';

type Resource={data:BusinessOverview|null;loading:boolean;error:string;reload:()=>void};
export default function BusinessHealth({overview,onReports,onSettings,onReviews,ticketing=false}:{overview:Resource;onReports:()=>void;onSettings:()=>void;onReviews?:()=>void;ticketing?:boolean}){
 const {tr}=useBusinessLanguage();
 const data=overview.data, score=data?.health_score;
 const value=validScore(score)??undefined;
 const rating=validRating(data?.customer_rating);
 return <State loading={overview.loading} error={overview.error||(!data&&!overview.loading?tr("Business health unavailable"):"")} retry={overview.reload}>
  {data&&(ticketing?<TicketBusinessHealth data={data} onReviews={onReviews}/>:<section className="v2-health-detail">
   <article className="faji-card v2-health-score health-horizontal-score">
    <HealthRing score={value??null}/><div><h2>{value===undefined?tr('Score unavailable'):value>=85?tr('Excellent'):value>=70?tr('Good'):tr('Needs attention')}</h2><p>{value===undefined?tr('Requires at least five recent reviews and five completed or cancelled orders.'):tr('Based on customer reviews and order completion over the last 30 days.')}</p></div>
   </article>
   <p className="v2-detail-caption">{tr('WHAT COUNTS')}</p>
   <article className="faji-card health-reference-factors">
    <HealthFactor icon="star" title={tr('Guest reviews')} description={typeof data.review_count==='number'?tr('{count} customer reviews',{count:data.review_count}):tr('Review count unavailable')} tail={rating!==null?rating.toFixed(1)+' / 5':'—'}/>
    <HealthFactor icon="message" title={tr('Recent reviews')} description={tr('Last 30 days')} tail={String(data.health_review_count??'—')}/>
    <HealthFactor icon="check" title={tr('Recent completed or cancelled orders')} description={tr('Last 30 days')} tail={String(data.health_order_count??'—')}/>
   </article>
   <article className="faji-card health-reference-tips"><h2>{tr('How to raise it')}</h2><p><HealthGlyph name="trend"/><span>{tr('Keep opening hours and listings up to date, and review reservations and orders regularly.')}</span></p><div className="v2-page-links">{onReviews&&<button onClick={onReviews}>{tr('Reviews')}</button>}<button onClick={onReports}>{tr('Reports')}</button><button onClick={onSettings}>{tr('Business settings')}</button></div></article>
  </section>)}
 </State>;
}
