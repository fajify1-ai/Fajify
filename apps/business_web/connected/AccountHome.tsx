'use client';
import {useEffect,useState} from 'react';
import {platform,PlatformError} from '@faji/web-ui/client';
import {useScoped,type Member} from './workspace';
import {businessCard,type BusinessCard} from './BusinessSelector';
import {workspaceInitials} from './businessSelectorModel';
import {useBusinessLanguage} from './businessLanguage';
import {BusinessLoading,BusinessState} from './BusinessLoading';
import NavIcon from './NavIcon';
import {Store} from './Portfolio';
import {formatPayoutMinor,readPayoutMinor} from './payoutAmounts';
import {accountMonthTotal,readAccountMonth} from './accountModel';
import type {MerchantRow} from '@faji/web-ui/types';

export function AccountLink({icon,label,tail,onClick,chevron=true}:{icon:string;label:string;tail?:string;onClick:()=>void;chevron?:boolean}){
 return <button type="button" data-account-action={icon} data-chevron={chevron} onClick={onClick}><span className="v2-account-icon">{icon==='store'?<Store/>:icon==='shield'||icon==='bank'||icon==='activity'?<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon==='shield'?'M12 3l8 4v5c0 5-8 9-8 9s-8-4-8-9V7zM8 12l3 3 5-6':icon==='bank'?'M3 9l9-6 9 6H3m2 12h14M6 18v-6m6 6v-6m6 6v-6':'M4 12h4l3-8 3 16 3-8h3'}/></svg>:<NavIcon id={icon} active={false} color="currentColor"/>}</span><span className="v2-account-row-label">{label}</span>{tail&&<small>{tail}</small>}{chevron&&<span className="v2-account-chevron" aria-hidden="true">›</span>}</button>;
}
type AccountCard=BusinessCard & {monthNet:bigint|null;health:number|null};
export function AccountPortfolio({members,current,subject,version,openStatus,onSwitch,locations,add,register,onSessionLost}:{members:Member[];current:string;subject:string;version:number;openStatus?:boolean;onSwitch:(id:string)=>void;locations:()=>void;add:()=>void;register:()=>void;onSessionLost:()=>void}){
 const {tr}=useBusinessLanguage();
 const [attempt,retry]=useState(0);
 const key=JSON.stringify(members),scope=JSON.stringify([subject,key,version,attempt]);
 const [result,setResult]=useState<{scope:string;cards:AccountCard[];missing:number}>();
 useEffect(()=>{
  let live=true;
  const month=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',timeZone:'Africa/Lagos'}).format(new Date());
  Promise.allSettled((JSON.parse(key) as Member[]).map(async member=>{
   const card=await businessCard(member);
   let monthNet:bigint|null=null,health:number|null=null;
   if(member.role==='owner'&&card.status==='approved'){
    const [fin,overview]=await Promise.allSettled([platform<{accountMonth?:unknown}>(`businesses/${card.id}/finance`),platform<{health_score?:number}>(`businesses/${card.id}/overview`)]);
    for(const row of [fin,overview])if(row.status==='rejected'&&row.reason instanceof PlatformError&&row.reason.status===401)throw row.reason;
    if(fin.status==='fulfilled')monthNet=readAccountMonth(fin.value.accountMonth,month);
    if(overview.status==='fulfilled'&&typeof overview.value.health_score==='number'&&Number.isFinite(overview.value.health_score)&&overview.value.health_score>=0&&overview.value.health_score<=100)health=overview.value.health_score;
   }
   return {...card,monthNet,health};
  })).then(rows=>{
   if(!live)return;
   if(rows.some(row=>row.status==='rejected'&&row.reason instanceof PlatformError&&row.reason.status===401)){onSessionLost();return;}
   const cards=rows.flatMap(row=>row.status==='fulfilled'?[row.value]:[]);
   setResult({scope,cards,missing:rows.length-cards.length});
  });
  return()=>{live=false};
 },[scope,key,onSessionLost]);
 const data=result?.scope===scope?result:null;
 const owns=members.filter(row=>row.role==='owner'),ownedIds=new Set(owns.map(row=>row.resourceId));
 const total=data&&owns.length===members.length?accountMonthTotal(data.cards.filter(row=>ownedIds.has(row.id)),owns.length):null;
 const money=total===null?'—':formatPayoutMinor(total).replace(/\.00$/,"");
 return <div className="v2-account-portfolio">
 {owns.length>0&&<div className="v2-account-month"><span>{tr('All businesses this month')}</span><strong>{money}</strong><small>{tr('Money in after Fajify’s fees, tables and tickets together')}</small></div>}
 {!data?<BusinessLoading label={tr('Loading business cards')} variant="rows"/>:<>
 {[...data.cards].sort((a,b)=>Number(b.capability==='tickets')-Number(a.capability==='tickets')).map(card=>{
  const selected=card.id===current,canManage=members.some(row=>row.resourceId===card.id&&['owner','manager'].includes(row.role));
  const label=card.capability==='tickets'?tr('Sells tickets'):card.capability==='reservations'?tr('Takes reservations'):card.capability==='both'?tr('Sells tickets and takes reservations'):'';
  const details=[label,card.capability==='tickets'&&card.health!==null?tr('Health {count}',{count:card.health}):null,card.capability!=='tickets'&&card.branches!==null?tr(card.branches===1?'{count} location':'{count} locations',{count:card.branches}):null,card.paused?tr('{count} paused',{count:card.paused}):null].filter(Boolean).join(' · ');
  return <div key={card.id} className="v2-account-business" data-selected={selected}>
   <button type="button" className="v2-account-business-row" onClick={()=>selected?locations():onSwitch(card.id)} aria-label={selected?tr('Locations')+' · '+card.name:tr('Switch')+' · '+card.name}>
    <span className="v2-account-business-avatar" data-capability={card.capability}>{workspaceInitials(card.name)}</span><span className="v2-account-business-text"><strong>{card.name}</strong><small>{details}</small></span>
    <span className={selected?'v2-account-active':'v2-account-switch'} data-open={selected&&openStatus===true}>{selected?tr(openStatus===true?'Open now':openStatus===false?'Closed':'Selected'):tr('Switch')+' ›'}</span>
   </button>
   {selected&&<div className="v2-account-locations"><AccountLink icon="store" label={tr('Locations')+(card.branches===null?'':' · '+card.branches)} onClick={locations}/>{canManage&&<button className="v2-account-add-location" type="button" onClick={add}><span aria-hidden="true">+</span><span><strong>{tr('Add a location')}</strong><small>{tr('Another place for this business, same service')}</small></span></button>}</div>}
  </div>;
 })}
 {data.missing>0&&<button type="button" role="alert" onClick={()=>retry(n=>n+1)}>{tr('Some businesses could not be loaded.')} {tr('Try again')}</button>}
 </>}
 {members.length<2&&<button className="v2-account-start" onClick={register}>+ {tr('Start a new business')}</button>}
 </div>;
}
export function AccountTeamLink({root,onClick}:{root:string;onClick:()=>void}){
 const {tr}=useBusinessLanguage();
 const roster=useScoped<{identity_subject:string}[]>(root+'/staff');
 const count=roster.data&&!roster.error?new Set(roster.data.map(row=>row.identity_subject)).size:undefined;
 return <AccountLink icon="staff" label={tr('Team')} tail={count===undefined?undefined:tr('{count} people',{count})} onClick={onClick}/>;
}
type StoreData={name?:string;display_name?:string;summary?:string;address?:string;verified?:boolean;brand_images?:Record<string,string>};
export function AccountStorePreview({branch,items,back}:{branch:string;items:MerchantRow[];back:()=>void}){
 const {tr}=useBusinessLanguage();
 const resource=useScoped<StoreData>(branch+'/presentation');
 const [filter,setFilter]=useState('all');
 const active=items.filter(row=>row.published===true&&row.active!==false);
 const kinds=Array.from(new Set(active.map(item=>item.kind).filter((value):value is string=>!!value)));
 return <section className="v2-store-preview"><p className="v2-store-banner">{tr('Preview: this is how customers see you')}</p><BusinessState loading={resource.loading} error={resource.error} retry={resource.reload}>{resource.data&&<div className="v2-store-card">{resource.data.brand_images?.cover&&<img src={resource.data.brand_images.cover} alt=""/>}<div><h2>{resource.data.name||resource.data.display_name}</h2>{resource.data.verified&&<small>{tr('Verified')} ✓</small>}<p>{resource.data.address}</p>{resource.data.summary&&<p>{resource.data.summary}</p>}</div></div>}</BusinessState><div className="v2-store-filters" role="group" aria-label={tr('Categories')}>{['all',...kinds].map(kind=><button key={kind} aria-pressed={kind===filter} onClick={()=>setFilter(kind)}>{tr(kind==='all'?'All':kind.charAt(0).toUpperCase()+kind.slice(1))}</button>)}</div><div className="v2-store-items">{active.filter(item=>filter==='all'||item.kind===filter).map(item=>{const amount=readPayoutMinor(item.price_minor);return <article key={item.id}><strong>{item.name}</strong>{amount!==null&&item.currency==='NGN'&&<span>{formatPayoutMinor(amount)}</span>}</article>})}</div>{!active.length&&<p>{tr('No published items')}</p>}<button className="v2-account-start" onClick={back}>{tr('Back to my dashboard')}</button></section>;
}

/* There is no merchant audit-read contract. Keep the reference filter layout
   visible but non-actionable until authorized, attributable activity exists. */
export function AccountActivityLog(){
 const {tr}=useBusinessLanguage();
 return <section className="v2-account-activity"><p>{tr('Who did what')}</p><div className="v2-activity-filters" role="group" aria-label={tr('Date range')}>{['Today','Yesterday','Last 7 days','Pick a day'].map(label=><button key={label} disabled>{tr(label)}</button>)}</div><div className="v2-account-links"><div className="v2-activity-row"><span>{tr('Branch')}</span><span>—</span></div></div><div className="v2-activity-stats">{['Activity','People'].map(label=><article key={label}><span>{tr(label)}</span><strong>—</strong></article>)}</div><div className="v2-account-links"><div className="v2-activity-row"><span>{tr('Activity log unavailable')}</span></div></div></section>;
}
