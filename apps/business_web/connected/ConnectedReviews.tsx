'use client';
import {More,usePages} from '@faji/web-ui/client';
import type {Schema} from '@faji/web-ui/types';
import {useBusinessLanguage} from './businessLanguage';
import {useScoped} from './workspace';
import {BusinessState} from './BusinessLoading';
import {storeReviewStats} from './merchantStoreData';
export function ConnectedReviews({branchId}:{branchId:string}){
 const {tr,locale}=useBusinessLanguage();
 const venue=useScoped<Schema<'VenueDetail'>>('discovery/venues/'+branchId);
 const reviews=usePages<Schema<'ReviewPage'>>('discovery/venues/'+branchId+'/reviews');
 const stats=storeReviewStats(venue.data,branchId);
 return <section className="v2-health-detail v2-health-reference"><article className="faji-card health-reference-tips"><h2>{stats?.rating!=null?stats.rating.toFixed(1):'—'} <span style={{color:'#f59e0b'}}>★★★★★</span></h2><p>{stats?tr('{count} reviews',{count:stats.count}):tr('Reviews')}</p></article><BusinessState loading={reviews.loading} error={reviews.error} retry={reviews.reload}>{reviews.data?.items?.map(row=><article className="faji-card health-reference-tips" key={row.id}><strong>{row.author}</strong><span style={{color:'#f59e0b'}} aria-label={tr('{count} stars',{count:row.rating})}>{Number.isInteger(row.rating)&&row.rating>=1&&row.rating<=5?'★'.repeat(row.rating):'—'}</span><p>{row.body}</p>{Number.isFinite(Date.parse(row.createdAt))&&<small>{new Date(row.createdAt).toLocaleDateString(locale,{timeZone:'Africa/Lagos',day:'numeric',month:'short',year:'numeric'})}</small>}<button type="button" disabled>{tr('Reply')}</button></article>)}{reviews.data?.items?.length===0&&<p>{tr('No reviews yet.')}</p>}</BusinessState><More translate={tr} resource={reviews}/></section>;
}
