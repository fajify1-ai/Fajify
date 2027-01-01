'use client';
import {useEffect,useState} from 'react';
import {platform,PlatformError} from '@faji/web-ui/client';
import {TicketStorefront} from '@faji/web-ui/ticket-storefront';
import type {Schema} from '@faji/web-ui/types';
import {useBusinessLanguage} from './businessLanguage';
import {useScoped} from './workspace';
import {BusinessState} from './BusinessLoading';
import {readEvent} from './merchantEventData';
import {storeReviewStats} from './merchantStoreData';
import {validTicketClassList} from './ticketManagement';
import {previewEvent,ticketStoreItems,visiblePreviewEvents,changePreviewQuantity,type PreviewEvent,type PreviewTicketItem} from './merchantTicketStoreData';
import {readEventPublicLink,shareableEventUrl,shareEventUrl} from './eventPublicLinkModel';

type Presentation={name?:string;display_name?:string;summary?:string;address?:string;category?:string;verified?:boolean;brand_images?:Record<string,string>};
type Config={starts_at?:string;ends_at?:string;max_guests?:number;inventory?:unknown};
type Media={data?:{items?:{url?:string;alt?:string}[]}};
function useStoreEvents(branch:string,items:PreviewTicketItem[],draft:boolean,referenceReview:boolean,location?:string){
 const key=JSON.stringify([branch,draft,referenceReview,location,ticketStoreItems(items,draft)]);
 const [attempt,setAttempt]=useState(0);
 const [result,setResult]=useState<{key:string;attempt:number;events:PreviewEvent[];error:boolean}>();
 useEffect(()=>{
  let live=true;
  const [path,privateDraft,reference,where,rows]=JSON.parse(key) as [string,boolean,boolean,string|undefined,PreviewTicketItem[]];
  void(async()=>{
   const events:PreviewEvent[]=[];let partial=false;
   for(let i=0;i<rows.length&&live;i+=6){
    const page=await Promise.all(rows.slice(i,i+6).map(async item=>{
     const eventPath=path+'/events/'+encodeURIComponent(item.id);
     // A missing config is normal for an incomplete new draft; pricing still comes only from the ticket-class API.
     const config=await platform<Config>(eventPath).catch(e=>{if(!(e instanceof PlatformError&&e.status===404))partial=true;return null});
     const [classes,link,media]=await Promise.all([
      platform<unknown>(eventPath+'/ticket-classes').catch(()=>{partial=true;return null}),
      reference?Promise.resolve(null):platform<unknown>(eventPath+'/public-link').catch(()=>{partial=true;return null}),
      item.menu_photo?Promise.resolve(null):platform<Media>(path+'/catalogue/'+encodeURIComponent(item.id)+'/media').catch(()=>null)
     ]);
     if(!validTicketClassList(classes))partial=true;
     const eventLink=readEventPublicLink(link);if(!reference&&!eventLink)partial=true;
     const mediaItems=media?.data?.items;
     const picture=Array.isArray(mediaItems)?mediaItems.find(m=>m&&typeof m.url==='string')?.url:undefined;
     return previewEvent(item,readEvent(item.id,config,null),classes,eventLink,picture,where||undefined,privateDraft);
    }));
    events.push(...page)
   }
   if(live)setResult({key,attempt,events,error:partial})
  })();
  return ()=>{live=false};
 },[key,attempt]);
 const current=result?.key===key&&result.attempt===attempt?result:null;
 return {events:current?.events??[],loading:!current,error:current?.error===true,reload:()=>setAttempt(n=>n+1)};
}

export default function TicketAccountStore({branch,branchId,items,venue,location,draftPreview,referenceReview,theme,back,dashboard}:{branch:string;branchId:string;items:PreviewTicketItem[];venue:string;location?:string;draftPreview:boolean;referenceReview:boolean;theme:'dark'|'light';back:()=>void;dashboard:()=>void}){
 const {tr}=useBusinessLanguage();
 const profile=useScoped<Presentation>(branch+'/presentation');
 const reviews=useScoped<Schema<'VenueDetail'>>(!referenceReview&&!draftPreview?'discovery/venues/'+branchId:null);
 const remote=useStoreEvents(branch,items,draftPreview,referenceReview,location);
 const [selected,select]=useState(''),[quantities,setQuantities]=useState<Record<string,number>>({}),[message,setMessage]=useState(''),[saved,setSaved]=useState(false);
 const stats=storeReviewStats(reviews.data,branchId),presentation=profile.data,images=presentation?.brand_images??{};
 const gallery=[images.cover,...Array.from({length:6},(_,i)=>images['photo'+(i+1)])].filter((x):x is string=>typeof x==='string'&&!!x);
 const available=visiblePreviewEvents(remote.events,draftPreview,Date.now());
 const current=available.find(row=>row.event.id===selected)??available[0];
 const currentId=current?.event.id??'';
 const capacityKey=JSON.stringify([current?.capacity,current?.event.classes.map(c=>[c.id,c.remaining,c.unavailable,c.priceMinor])]);
 useEffect(()=>{setQuantities({});setSaved(false);setMessage('')},[currentId]);
 useEffect(()=>{setQuantities({})},[capacityKey]);
 useEffect(()=>{if(!message)return;const timer=window.setTimeout(()=>setMessage(''),3500);return()=>clearTimeout(timer)},[message]);
 const choose=(id:string)=>{select(id);setQuantities({});setMessage('')};
 const link=shareableEventUrl(current?.link??null,!draftPreview&&!referenceReview&&current?.published===true);
 const share=async()=>{
  if(referenceReview){setMessage(tr('Customers share your page with friends.'));return;}
  if(!link)return;
  try{const result=await shareEventUrl(link,current?.event.name??venue,true);if(result==='copied')setMessage(tr('Link copied.'))}
  catch{setMessage(tr('Copy this link from your event details.'))}
 };
 const store={name:presentation?.display_name||venue||presentation?.name||tr('Store'),subtitle:[presentation?.category,presentation?.address||location].filter(Boolean).join(' · ')||undefined,avatarUrl:images.logo,images:gallery,verified:presentation?.verified===true,...(stats?.rating!=null?{review:{rating:stats.rating,count:stats.count}}:{}),events:available.map(row=>({...row.event,classes:row.event.classes.map(c=>c.id.endsWith('-standard')?{...c,name:tr(c.name)}:c)}))};
 // Incomplete drafts and unshared events are private. The page is a read-only preview even if the link is already live.
 const privateView=draftPreview||(!referenceReview&&!link);
 return <div className="v2-ticket-store-preview">
 {profile.loading||remote.loading?<div className="business-resource-state"><button className="faji-outline" onClick={back}>{tr('Back')}</button><BusinessState loading variant="page"/></div>:profile.error?<div className="business-resource-state"><button className="faji-outline" onClick={back}>{tr('Back')}</button><BusinessState error={profile.error} retry={profile.reload}/></div>:<>
  <TicketStorefront store={store} selectedEventId={currentId} onSelectEvent={choose} quantities={quantities} onQuantityChange={(id,quantity)=>{if(current)setQuantities(previous=>changePreviewQuantity(previous,current,id,quantity))}} onCheckout={()=>setMessage(tr('Customers go to checkout and pay here.'))} onBack={back} onDashboard={dashboard} onSave={()=>{setSaved(s=>!s);setMessage(tr('Customers save you to find you again.'))}} saved={saved} onShare={()=>void share()} shareDisabled={!link&&!referenceReview} preview previewLabel={tr(privateView?'Private preview · not published':'Preview: this is how customers see you')} theme={theme} maxQuantity={50} translate={tr}/>
  {remote.error&&<div className="v2-ticket-preview-retry" role="status">{tr('Some event details could not be loaded.')} <button type="button" className="faji-outline" onClick={remote.reload}>{tr('Try again')}</button></div>}
 </>}
 {message&&<div role="status" className="store-ref-toast">{message}</div>}
 </div>;
}
