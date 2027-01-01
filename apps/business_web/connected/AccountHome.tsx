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
import {formatPayoutMinor} from './payoutAmounts';
import {ownedAccountMonthTotal,readAccountMonth} from './accountModel';

export function AccountLink({icon,label,tail,onClick,chevron=true,disabled=false}:{icon:string;label:string;tail?:string;onClick:()=>void;chevron?:boolean;disabled?:boolean}){
 return <button type="button" data-account-action={icon} data-chevron={chevron} disabled={disabled} onClick={onClick}><span className="v2-account-icon">{icon==='store'?<Store/>:icon==='shield'||icon==='bank'||icon==='activity'?<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon==='shield'?'M12 3l8 4v5c0 5-8 9-8 9s-8-4-8-9V7zM8 12l3 3 5-6':icon==='bank'?'M3 9l9-6 9 6H3m2 12h14M6 18v-6m6 6v-6m6 6v-6':'M4 12h4l3-8 3 16 3-8h3'}/></svg>:<NavIcon id={icon} active={false} color="currentColor"/>}</span><span className="v2-account-row-label">{label}</span>{tail&&<small>{tail}</small>}{chevron&&<span className="v2-account-chevron" aria-hidden="true">›</span>}</button>;
}
type AccountCard=BusinessCard & {monthNet:bigint|null;health:number|null};
export function AccountPortfolio({members,current,subject,version,openStatus,onSwitch,locations,add,register,onSessionLost}:{members:Member[];current:string;subject:string;version:number;openStatus?:boolean;onSwitch:(id:string)=>void;locations:()=>void;add:()=>void;register:()=>void;onSessionLost:()=>void}){
 const {tr}=useBusinessLanguage();
 const [attempt,retry]=useState(0);
 const key=JSON.stringify(members),scope=JSON.stringify([subject,key,version,attempt]);
 const [result,setResult]=useState<{scope:string;cards:AccountCard[];missing:number}>();
 useEffect(()=>{
  let live=true;
  const parts=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',timeZone:'Africa/Lagos'}).formatToParts(new Date());
  const month=parts.find(p=>p.type==='year')?.value+'-'+parts.find(p=>p.type==='month')?.value;
  Promise.allSettled([...new Map((JSON.parse(key) as Member[]).sort((a,b)=>Number(a.role==='owner')-Number(b.role==='owner')).map(m=>[m.resourceId,m])).values()].map(async member=>{
   const card=await businessCard(member);
   let monthNet:bigint|null=null,health:number|null=null;
   if(member.role==='owner'){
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
 const owns=members.filter(row=>row.role==='owner');
 const total=data?ownedAccountMonthTotal(members,data.cards):null;
 const money=total===null?'—':formatPayoutMinor(total).replace(/\.00$/,"");
 return <div className="v2-account-portfolio">
 {owns.length>0&&<div className="v2-account-month"><span>{tr('All businesses this month')}</span><strong>{money}</strong><small>{tr('Recorded net income across your businesses, after fees and adjustments')}</small></div>}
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
const activityActions:Record<string,string>={
 'branch.created':'Added a location','branch.updated':'Updated location details','branch.archived':'Deleted a location','branch.restored':'Restored a location',
 'branch.hours.updated':'Updated opening hours','branch.services.updated':'Updated services','branch.profile.updated':'Updated business profile','branch.media.updated':'Updated business photos',
 'catalogue.created':'Added an item','catalogue.updated':'Updated an item','catalogue.media.updated':'Updated item photos',
 'availability.created':'Added availability','availability.updated':'Updated availability','reservation.calendar.updated':'Updated reservation setup',
 'reservation.confirmed':'Confirmed a reservation','reservation.checked_in':'Checked in a reservation','reservation.completed':'Completed a reservation',
 'reservation.cancelled':'Cancelled a reservation','reservation.missed_order':'Marked a reservation as missed',
 'order.placed':'Placed an order','order.accepted':'Accepted an order','order.preparing':'Started preparing an order','order.ready':'Marked an order ready',
 'order.fulfilled':'Fulfilled an order','order.cancelled':'Cancelled an order','event.updated':'Updated an event','package.updated':'Updated a package',
 'ticket.inventory.updated':'Updated ticket inventory','ticket.class.updated':'Updated ticket categories','ticket.redeemed':'Checked in a ticket',
 'ticket.promo.created':'Created a promo code','ticket.promo.enabled':'Enabled a promo code','ticket.promo.disabled':'Disabled a promo code',
 'staff.access.granted':'Granted staff access','staff.access.revoked':'Revoked staff access','staff.role.created':'Created a staff role','staff.role.updated':'Updated a staff role',
 'staff.role.archived':'Archived a staff role','staff.door.granted':'Granted door access','staff.door.revoked':'Revoked door access',
 'payout.account.updated':'Updated payout account','payout.account.verified':'Verified payout account','payout.withdrawal.requested':'Requested a withdrawal','payout.withdrawal.updated':'Updated withdrawal status'
};
type ActivityResult={
 entries:Array<{id:string;actorName:string|null;action:string;branchName:string|null;occurredAt:string}>;
 branches:Array<{id:string;name:string}>;total:number;people:number;nextCursor:string|null;startDate:string;endDate:string
};
const ranges=[['today','Today'],['yesterday','Yesterday'],['week','Last 7 days'],['day','Pick a day']] as const;
export function AccountActivityLog({root,lockedBranch}:{root:string;lockedBranch?:string}){
 const {tr,locale}=useBusinessLanguage();
 const today=new Date(Date.now()+3600000).toISOString().slice(0,10);
 const [range,setRange]=useState<typeof ranges[number][0]>('today');
 const [selectedDate,setDate]=useState(today);
 const [branch,setBranch]=useState(lockedBranch??'');
 const [cursors,setCursors]=useState<string[]>([]);
 const [cachedBranches,setCachedBranches]=useState<ActivityResult['branches']>([]);
 const branchId=lockedBranch??branch;
 const params=new URLSearchParams({range,...(range==='day'?{date:selectedDate}:{}),...(branchId?{branchId}:{}),...(cursors.length?{cursor:cursors[cursors.length-1]}:{})});
 const {data,loading,error,reload}=useScoped<ActivityResult>(root+'/activity?'+params.toString());
 useEffect(()=>{if(data)setCachedBranches(data.branches);},[data]);
 const options=data?.branches??cachedBranches;
 const pickRange=(value:typeof ranges[number][0])=>{setRange(value);setCursors([]);};
 const dateTime=(value:string)=>new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Lagos'}).format(new Date(value));
 return <section className="v2-account-activity"><p>{tr('Who did what')}</p>
 <div className="v2-activity-filters" role="group" aria-label={tr('Date range')}>{ranges.map(([value,label])=><button type="button" key={value} aria-pressed={range===value} onClick={()=>pickRange(value)}>{tr(label)}</button>)}</div>
 {range==='day'&&<div className="v2-account-links"><label className="v2-activity-row"><span>{tr('Pick a day')}</span><input type="date" aria-label={tr('Pick a day')} max={today} value={selectedDate} onChange={event=>{if(event.target.value&&event.target.value<=today){setDate(event.target.value);setCursors([]);}}}/></label></div>}
 <div className="v2-account-links"><label className="v2-activity-row"><span>{tr('Branch')}</span><select aria-label={tr('Branch')} disabled={!!lockedBranch} value={branchId} onChange={event=>{setBranch(event.target.value);setCursors([]);}}>{!lockedBranch&&<option value="">{tr('All branches')}</option>}{lockedBranch&&!options.some(b=>b.id===lockedBranch)&&<option value={lockedBranch}>—</option>}{options.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div>
 <div className="v2-activity-stats"><article><span>{tr('Activity')}</span><strong>{data?.total??'—'}</strong></article><article><span>{tr('People')}</span><strong>{data?.people??'—'}</strong></article></div>
 <div className="v2-account-links" aria-live="polite">
 {loading?<BusinessLoading label={tr('Loading activity')} variant="rows"/>:error?<div className="v2-activity-row"><span>{tr('Activity log unavailable')}</span><button type="button" onClick={reload}>{tr('Try again')}</button></div>:data?.entries.length?data.entries.map(entry=><div className="v2-activity-event" key={entry.id}><div><strong>{tr(activityActions[entry.action]??'Business activity')}</strong><small>{entry.actorName??tr('Recorded team member')} · {entry.branchName??tr('All branches')}</small></div><time dateTime={entry.occurredAt}>{dateTime(entry.occurredAt)}</time></div>):<div className="v2-activity-row">{tr('No activity for this period')}</div>}
 {data&&(data.nextCursor||cursors.length>0)&&<div className="v2-activity-page"><button type="button" disabled={!cursors.length} onClick={()=>setCursors(v=>v.slice(0,-1))}>{tr('Previous')}</button><button type="button" disabled={!data.nextCursor} onClick={()=>{if(data.nextCursor)setCursors(v=>[...v,data.nextCursor!]);}}>{tr('Next')}</button></div>}
 </div></section>;
}
