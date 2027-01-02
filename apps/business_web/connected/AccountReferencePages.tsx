'use client';
import {useEffect,useState} from 'react';
import {useBusinessLanguage} from './businessLanguage';
import {useScoped} from './workspace';
import {BusinessState} from './BusinessLoading';
import {DetailHeading} from './BookingDetail';
import NavIcon from './NavIcon';
import {workspaceInitials} from './businessSelectorModel';
import {formatPayoutMinor,readPayoutMinor} from './payoutAmounts';
import {storeReviewStats,storeHours,currentPromotion} from './merchantStoreData';
import type {Schema,MerchantRow} from '@faji/web-ui/types';

type StoreData={name?:string;display_name?:string;summary?:string;address?:string;category?:string;verified?:boolean;registration?:string;brand_images?:Record<string,string>};
type StoreItem=MerchantRow&{description?:string;menu_category?:string;menu_photo?:string;service_paused?:boolean;reservation_capacity?:number;reservation_minutes?:number;max_party?:number};
type ReviewData={rating:number;reviews:number;reserveTime:string;openUntil:string;promotion?:boolean};
function Icon({kind}:{kind:string}){const paths:Record<string,string>={
 id:'M3 5h18v14H3zM6 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0m-1 6a3 3 0 0 1 6 0m3-7h4m-4 4h4',
 cac:'M5 3h9l5 5v13H5zM14 3v5h5m-10 5h6m-6 4h6',
 bank:'M3 8l9-5 9 5M3 10h18M5 19v-7m5 7v-7m4 7v-7m5 7v-7M3 21h18',
 location:'M12 22s8-6 8-14a8 8 0 0 0-16 0c0 8 8 14 8 14zM12 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
 back:'m13 5-7 7 7 7M6 12h15'};
 return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={paths[kind]??paths.id}/></svg>}
export function AccountVerificationOverview({root,branch,businessStatus,kycStatus,owner,manage,referenceReview,ticketing=false,open,back}:{root:string;branch:string|null;ticketing?:boolean;businessStatus?:string;kycStatus?:string;owner:boolean;manage:boolean;referenceReview:boolean;open:(page:'Identity verification'|'Verification'|'Location'|'Payout account')=>void;back:()=>void}){
 const {tr}=useBusinessLanguage();
 const location=useScoped<{approved?:{address?:string;latitude?:number;longitude?:number}}>(!ticketing&&manage&&branch?branch+'/location':null);
 const bank=useScoped<{recipient:boolean;environment?:string}>(owner&&businessStatus==='approved'?root+'/settlement-summary':null);
 const docs=useScoped<{data:{items:{document_type:string}[]}}>(owner?root.replace(/^businesses\//,'business/onboarding/')+'/verification-documents':null);
 const [sent,setSent]=useState(false);
 const uploaded=docs.data?.data?.items?.some(i=>i.document_type==='business_registration')===true;
 const hasLocation=!!location.data?.approved?.address&&Number.isFinite(location.data.approved.latitude)&&Number.isFinite(location.data.approved.longitude);
 const rows=[
  {icon:'id',title:'Owner ID',desc:'NIN or BVN',status:referenceReview?'Added':kycStatus==='verified'?'Added':kycStatus==='pending'?'Under review':kycStatus==='rejected'?'Fix this':kycStatus==='unverified'?'Not added':'—',enabled:true,page:'Identity verification' as const},
  {icon:'cac',title:'Business registration',desc:'CAC number and certificate',status:referenceReview?'Added':businessStatus==='approved'?(uploaded?'Added':'Approved'):uploaded?'Added':businessStatus==='rejected'?'Fix this':docs.loading||docs.error?'—':'Not added',enabled:owner,page:'Verification' as const},
  {icon:'location',title:'Location',desc:'Map pin and a photo of the front',status:referenceReview?'Added':location.loading||location.error?'—':hasLocation?'Map added':'Not added',enabled:manage&&!!branch,page:'Location' as const},
  {icon:'bank',title:'Bank account',desc:'Name must match your ID',status:referenceReview?'Matches':bank.data?.recipient===true&&bank.data.environment==='live'?'Verified':bank.data?.environment==='live'?'Not added':'—',enabled:owner&&businessStatus==='approved',page:'Payout account' as const}
 ].filter(x=>(!ticketing||x.icon!=='location')&&(x.enabled||x.icon==='bank'&&owner));
 return <section className="verify-ref-page"><DetailHeading title={tr(sent?'Verification in review':'Verify your business')} back={sent?()=>setSent(false):back}/>{sent?<article className="verify-ref-rows"><p className="verify-ref-sent">{tr('Your documents are under review.')}</p></article>:<><p className="verify-ref-intro">{tr('This keeps guests and hosts safe. You can look around now. You can go live and get paid once we approve you.')}</p><div className="verify-ref-rows">{rows.map(row=><button type="button" key={row.icon} onClick={()=>open(row.page)} disabled={!row.enabled}><span className="verify-ref-icon"><Icon kind={row.icon}/></span><span className="verify-ref-label"><strong>{tr(row.title)}</strong><small>{tr(row.desc)}</small></span><span className="verify-ref-status" data-ok={['Added','Matches','Approved','Verified','Map added'].includes(row.status)}>{tr(row.status)}</span><span className="verify-ref-chevron" aria-hidden="true">›</span></button>)}</div><button className="verify-ref-submit" type="button" disabled={!referenceReview&&(!owner||businessStatus==='approved'||businessStatus==='pending')} onClick={()=>referenceReview?setSent(true):open('Verification')}>{tr(referenceReview?'Submit for review':businessStatus==='approved'?'Approved':businessStatus==='pending'?'Under review':'Submit for review')}</button></>}</section>
}
function StoreThumb({branch,item}:{branch:string;item:StoreItem}){
 const media=useScoped<{data:{items:{url:string;alt?:string}[]}}>(item.menu_photo?null:branch+'/catalogue/'+item.id+'/media');
 const src=item.menu_photo??media.data?.data?.items?.[0]?.url;
 return <div className="store-ref-thumb">{src?<img src={src} alt="" loading="lazy" referrerPolicy="no-referrer"/>:<NavIcon id="tab4" active={false} color="currentColor"/>}</div>
}
function amount(value:string|undefined,currency?:string){const n=readPayoutMinor(value);return n===null?'—':currency==='NGN'?formatPayoutMinor(n).replace(/\.00$/,''):(currency??'')+' '+String(n/BigInt(100))+'.'+String(n%BigInt(100)).padStart(2,'0')}
export function AccountStorePreview({branch,branchId,businessId,items,venue,referenceReview,back,dashboard,draftPreview=false}:{draftPreview?:boolean;branch:string;branchId:string;businessId:string;items:StoreItem[];venue:string;referenceReview:boolean;back:()=>void;dashboard:()=>void}){
 const {tr,locale}=useBusinessLanguage();
 const resource=useScoped<StoreData>(branch+'/presentation');
 const publicDetails=useScoped<Schema<'VenueDetail'>>(!draftPreview&&!referenceReview&&branchId?'discovery/venues/'+branchId:null);
 const promotions=useScoped<{data:Schema<'WebPromotions'>}>(!draftPreview&&!referenceReview&&businessId?'businesses/'+businessId+'/promotions?limit=20&offset=0':null);
 const stats=storeReviewStats(publicDetails.data,branchId),opening=storeHours(publicDetails.data,branchId,new Date(),locale),offer=currentPromotion(promotions.data?.data?.items,businessId,Date.now());
 const active=items.filter(row=>(draftPreview||row.published===true)&&row.active!==false&&row.service_paused!==true),reservation=active.find(row=>row.kind==='service'&&(typeof row.reservation_capacity==='number'&&row.reservation_capacity>0||/reserv|table/i.test(row.name??''))),menus=active.filter(row=>row.id!==reservation?.id);
 const [filter,setFilter]=useState('all'),[slide,setSlide]=useState(0),[message,setMessage]=useState(''),[saved,setSaved]=useState(false);
 const profile=resource.data,images=profile?.brand_images??{},gallery=[images.cover,...Array.from({length:6},(_,i)=>images['photo'+(i+1)])].filter((x):x is string=>!!x);
 const categories=referenceReview&&reservation?['Mains','Soups','Grills','Drinks']:Array.from(new Set(menus.map(x=>x.menu_category||x.kind).filter((x):x is string=>!!x)));
 const review:ReviewData|null=referenceReview&&reservation?{rating:4.7,reviews:88,reserveTime:'30-45min',openUntil:'10:00 pm',promotion:true}:null;
 const title=venue||profile?.display_name||profile?.name||tr('Store');
 const show=(text:string)=>setMessage(tr(text));
 useEffect(()=>{if(!message)return;const t=window.setTimeout(()=>setMessage(''),3500);return()=>clearTimeout(t)},[message])
 return <section className="store-ref-page"><div className="store-ref-banner">{tr(draftPreview?'Private preview · not published':'Preview: this is how customers see you')}</div><BusinessState loading={resource.loading} error={resource.error} retry={resource.reload}>{profile&&<>
  <div className="store-ref-hero">{gallery.length>0&&<img src={gallery[slide%gallery.length]} alt="" />}<div className="store-ref-top"><button aria-label={tr('Back')} onClick={back}><Icon kind="back"/></button><div><button aria-label={tr('Save')} aria-pressed={saved} disabled={!referenceReview} onClick={()=>{setSaved(v=>!v);show('Customers save you to find you again.')}}>{saved?'♥':'♡'}</button><button className="store-ref-share" disabled={!referenceReview} onClick={()=>show('Customers share your page with friends.')}>{tr('Share')}</button></div></div>{gallery.length>1&&<div className="store-ref-dots">{gallery.map((_,i)=><button key={i} aria-label={tr('Photo {count}',{count:i+1})} aria-pressed={i===slide} onClick={()=>setSlide(i)}/>)}</div>}</div>
  <div className="store-ref-body"><div className="store-ref-content"><div className="store-ref-identity"><span className="store-ref-avatar">{images.logo?<img src={images.logo} alt=""/>:workspaceInitials(profile.display_name||title)}</span><div><h1>{title}</h1><p>{review?'Nigerian restaurant ('+(profile.name||'')+')':profile.category||profile.address}</p></div></div><div className="store-ref-verified">{profile.verified&&<strong>● {tr('Verified')}</strong>}{(review||opening)&&<><span>|</span><span>{review||opening?.open?tr('Open till {time}',{time:review?.openUntil??opening?.until??''}):tr('Closed')}</span></>}</div>
  <div className="store-ref-stats"><div><strong>{review?'★ '+review.rating:stats?.rating!=null?'★ '+stats.rating.toFixed(1):'—'}</strong><small>{review?'('+review.reviews+' '+tr('reviews')+')':stats?'('+stats.count+' '+tr('reviews')+')':tr('Reviews')}</small></div><div><strong>{review?.reserveTime??(typeof reservation?.reservation_minutes==='number'&&reservation.reservation_minutes>0?reservation.reservation_minutes+' '+tr('min'):'—')}</strong><small>{tr('Reserve time')}</small></div><div><strong>{review?'₦5k':reservation?amount(reservation.price_minor,reservation.currency):'—'}</strong><small>{tr(review?'Min. spend':'Fee per guest')}</small></div></div>
  {reservation&&<button className="store-ref-book" disabled={!referenceReview} onClick={()=>show('Customers can reserve a table here.')}><span><NavIcon id="tab2" active={false} color="currentColor"/></span><div><strong>{tr('Book a Reservation')}</strong><small>{review?tr('Reserve your table for up to 4 guests'):typeof reservation.max_party==='number'?tr('Reserve your table for up to {count} guests',{count:reservation.max_party}):reservation.description||tr('Reserve your table')}</small></div><b aria-hidden="true">›</b></button>}
  {!referenceReview&&offer&&<article className="store-ref-promo"><span aria-hidden="true">🎁</span><div><strong>{offer.title}</strong><small>{offer.description}</small></div><button disabled>{tr('Book Now')}</button></article>}
  {review?.promotion&&<article className="store-ref-promo"><span aria-hidden="true">🎁</span><div><strong>Family Sunday Lunch</strong><small>Free small chops for tables of 6. Book now.</small></div><button onClick={()=>show('Customers can reserve a table here.')}>Book Now</button></article>}
  {profile.summary&&!review&&<p className="store-ref-summary">{profile.summary}</p>}
  <div className="store-ref-tabs" role="group" aria-label={tr('Categories')}>{['all',...categories].map(cat=><button key={cat} aria-pressed={filter===cat} onClick={()=>setFilter(cat)}>{tr(cat==='all'?'All':cat.charAt(0).toUpperCase()+cat.slice(1))}</button>)}</div>
  <div className="store-ref-menu">{menus.filter(i=>filter==='all'||(i.menu_category||i.kind)===filter).map((item,index)=><article key={item.id}><StoreThumb branch={branch} item={item}/><div><h3>{item.name}</h3>{item.description&&<p>{item.description}</p>}{referenceReview&&index===0&&filter==='all'&&<small className="store-ref-tag">Chef's special</small>}<div className="store-ref-price"><strong>{amount(item.price_minor,item.currency)}</strong>{review&&<small>★ {index===0?'4.9 (210 reviews)':'4.7 (96 reviews)'}</small>}<button aria-label={tr('Add {name}',{name:item.name??tr('item')})} disabled={!referenceReview} onClick={()=>show('Customers can add this item to their order.')}>+</button></div></div></article>)}</div>
  {!menus.filter(i=>filter==='all'||(i.menu_category||i.kind)===filter).length&&<p className="store-ref-empty">{tr(draftPreview?'No items yet.':'No published items')}</p>}<button className="store-ref-back" onClick={dashboard}>{tr('Back to my dashboard')}</button>
  </div></div>
 </>}</BusinessState>{message&&<div role="status" className="store-ref-toast">{message}</div>}</section>
}
