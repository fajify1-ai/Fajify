'use client';
import type {BusinessOverview} from '@faji/web-ui/types';
import {useBusinessLanguage} from './businessLanguage';
import {BusinessState as State} from './BusinessLoading';

type Resource={data:BusinessOverview|null;loading:boolean;error:string;reload:()=>void};
export default function BusinessHealth({overview,onReports,onSettings}:{overview:Resource;onReports:()=>void;onSettings:()=>void}){
 const {tr}=useBusinessLanguage();
 const data=overview.data, score=data?.health_score;
 const scoreValid=typeof score==='number'&&Number.isFinite(score)&&score>=0&&score<=100;
 const value=scoreValid?score:undefined;
 return <State loading={overview.loading} error={overview.error||(!data&&!overview.loading?tr("Business health unavailable"):"")} retry={overview.reload}>
  {data&&<section className="v2-health-detail">
   <article className="faji-card v2-health-score">
    <div className="v2-score-ring" role="img" aria-label={value===undefined?tr('Score unavailable'):tr('{score} out of 100',{score:value})}>
     <svg aria-hidden="true" viewBox="0 0 116 116"><circle cx="58" cy="58" r="50"/>{value!==undefined&&<circle className="v2-score-fill" cx="58" cy="58" r="50" pathLength="100" strokeDasharray={value+' 100'} stroke={value>=85?'#20b66a':value>=70?'#e6a32b':'#ef4444'}/>}</svg><strong>{value??'—'}</strong>
    </div>
    <h2>{value===undefined?tr('Score unavailable'):value>=85?tr('Excellent'):value>=70?tr('Good'):tr('Needs attention')}</h2>
    <p>{value===undefined?tr('Requires at least five recent reviews and five completed or cancelled orders.'):tr('Based on customer reviews and order completion over the last 30 days.')}</p>
   </article>
   <p className="v2-detail-caption">{tr('WHAT COUNTS')}</p>
   <article className="faji-card v2-health-factors">
    <div><span><strong>{tr('Customer rating')}</strong><small>{typeof data.review_count==='number'?tr('{count} customer reviews',{count:data.review_count}):tr('Review count unavailable')}</small></span><b>{typeof data.customer_rating==='number'?data.customer_rating.toFixed(1)+' / 5':'—'}</b></div>
    <div><span><strong>{tr('Recent reviews')}</strong><small>{tr('Last 30 days')}</small></span><b>{data.health_review_count??'—'}</b></div>
    <div><span><strong>{tr('Recent completed or cancelled orders')}</strong><small>{tr('Last 30 days')}</small></span><b>{data.health_order_count??'—'}</b></div>
   </article>
   <article className="faji-card v2-health-tips">
    <h2>{tr('Keep your business running smoothly')}</h2>
    <p>{tr('Keep opening hours and listings up to date, and review reservations and orders regularly.')}</p>
    <div className="v2-page-links"><button onClick={onReports}>{tr('Reports')}</button><button onClick={onSettings}>{tr('Business settings')}</button></div>
   </article>
  </section>}
 </State>;
}
