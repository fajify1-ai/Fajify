'use client';
import {money} from '@faji/web-ui/client';
import {useBusinessLanguage} from './businessLanguage';
import {useScoped} from './workspace';
import {BusinessState} from './BusinessLoading';
import {readAdmissionPage} from './eventAdmissionModel';
import {featuredTicketSales,soldPercent} from './featuredTicketSales';
import {validPromoList,validTicketClassList} from './ticketManagement';
import type {EventInventory} from './merchantEventData';

type ToolIcon='share'|'scan'|'staff'|'promo'|'guest'|'sales'|'update'|'duplicate'|'edit'|'next';
const paths:Record<ToolIcon,string>={
 share:'M17 8a3 3 0 1 0-2-2.8L8.9 9.3M7 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm2-1 6 4M17 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
 scan:'M4 9V6a2 2 0 0 1 2-2h3M15 4h3a2 2 0 0 1 2 2v3M20 15v3a2 2 0 0 1-2 2h-3M9 20H6a2 2 0 0 1-2-2v-3M8 12h8',
 staff:'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M15 3.3a4 4 0 0 1 0 7.4M20 21v-2a4 4 0 0 0-3-3.9M14 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
 promo:'M3 21 21 3M9 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM21 19a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
 guest:'m3 5 2 2 3-4M11 5h10M3 12l2 2 3-4M11 12h10M3 19l2 2 3-4M11 19h10',
 sales:'M3 3v18h18M8 17v-5M13 17V6M18 17V9',
 update:'m3 9 14-5v16L3 15V9ZM5 16l2 5h3l-1-4M17 9h1a3 3 0 0 1 0 6h-1',
 duplicate:'M9 7H5a2 2 0 0 0-2 2v10h14v-4M9 3h12v14H9z',
 edit:'m4 17 12-12 4 4-12 12H4v-4ZM14 7l4 4M3 22h18',
 next:'M9 6l6 6-6 6'
};
export function EventToolGlyph({name}:{name:ToolIcon}){
 return <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

type Props={branch:string;eventId:string;legacyPrice?:string|number;currency?:string;stock:EventInventory|null|undefined;now:number;saleStatus:string;canManage:boolean;canShare:boolean;canScan:boolean;canDoor:boolean;canReadAdmissions:boolean;canReadSales:boolean;onShare:()=>void;onScan:()=>void;onDoor:()=>void;onPromo:()=>void;onGuests:()=>void;onSales:()=>void;onDuplicate:()=>void;onEdit:()=>void};
export default function PublishedEventDetail({branch,eventId,legacyPrice,currency,stock,now,saleStatus,canManage,canShare,canScan,canDoor,canReadAdmissions,canReadSales,onShare,onScan,onDoor,onPromo,onGuests,onSales,onDuplicate,onEdit}:Props){
 const {tr,locale}=useBusinessLanguage();
 const eventPath=branch+'/events/'+encodeURIComponent(eventId);
 const classes=useScoped<unknown>(canManage?eventPath+'/ticket-classes':null);
 const promos=useScoped<unknown>(canManage?branch+'/promo-codes':null);
 const admissions=useScoped<unknown>(canReadAdmissions?eventPath+'/admissions?limit=0&offset=0':null);
 const admissionSummary=readAdmissionPage(admissions.data,0,0);
 const sales=featuredTicketSales(stock,classes.data);
 const classValue=classes.data,validClasses=validTicketClassList(classValue);
 const classRows=stock&&validClasses&&sales?.categories.length?classValue.items:[];
 const legacy=!!stock&&canManage&&validClasses&&classValue.items.length===0;
 const usablePromoCount=validPromoList(promos.data)?promos.data.items.filter(row=>row.active&&Date.parse(row.expiresAt)>now&&row.used+row.held<row.usageLimit&&(row.eventIds.length===0||row.eventIds.includes(eventId))).length:null;
 const fmt=(n:number)=>n.toLocaleString(locale),price=(value:string|number)=>money(value,currency).replace(/\.00$/,'');
 const total=sales?fmt(sales.issued)+' / '+fmt(sales.capacity):'—';
 const classError=stock&&canManage&&!classes.loading&&!legacy&&!classRows.length?(classes.error||tr('Ticket classes unavailable.')):'';
 const exceptional=['Sold out','Sales closed','Paused','No tickets available'].includes(saleStatus);
 const tile=(icon:ToolIcon,label:string,allowed:boolean,action:()=>void,red=false)=><button type="button" className={'overview-card v2-event-action-tile'+(red?' v2-scan-action':'')} disabled={!allowed} onClick={action}><span><EventToolGlyph name={icon}/></span>{tr(label)}</button>;
 const tool=(icon:ToolIcon,label:string,enabled:boolean,action?:()=>void,tail?:string)=><button type="button" disabled={!enabled} title={enabled?undefined:tr('Unavailable')} className="v2-ticket-event-tool" onClick={action}><EventToolGlyph name={icon}/><span>{tr(label)}</span>{tail&&<small>{tail}</small>}<EventToolGlyph name="next"/></button>;
 return <div className="v2-ticket-event-overview">
  <article className="faji-card v2-event-capacity v2-ticket-sold-card" aria-label={tr('Tickets sold')}>
   <div className="overview-heading"><h2>{tr('Tickets sold')}</h2><strong>{total}</strong></div>
   {sales&&<div className="overview-capacity" role="progressbar" aria-label={tr('Tickets sold')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={soldPercent(sales)} aria-valuetext={total}><span style={{width:soldPercent(sales)+'%'}}/></div>}
   {exceptional&&<p className="v2-ticket-event-status" role="status">{tr(saleStatus)}</p>}
   {classRows.map(row=><div className="v2-event-data-row" key={row.id}><span>{row.name}, {price(row.priceMinor)}</span><strong>{fmt(row.issued)} / {fmt(row.capacity)}</strong></div>)}
   {legacy&&<div className="v2-event-data-row"><span>{tr('Ticket price')}</span><strong>{legacyPrice!=null?price(legacyPrice):tr('Price unavailable')}</strong></div>}
   {classError&&<BusinessState error={classError} retry={classes.reload}/>}
   <div className="v2-event-data-row v2-ticket-checkin-row"><span>{tr('Checked in')}</span><strong data-known={!!admissionSummary} title={tr('Paid ticket admissions')}>{admissionSummary?tr('{count} so far',{count:fmt(admissionSummary.checkedIn)}):'—'}</strong>{admissions.error&&<button type="button" className="v2-event-admission-retry" onClick={admissions.reload} aria-label={tr('Retry admission count')}>↻</button>}</div>
  </article>
  <div className="v2-event-detail-actions v2-ticket-event-actions">
   {tile('share','Share',canShare,onShare)}
   {tile('scan','Scan',canScan,onScan,true)}
   {tile('staff','Door staff',canDoor,onDoor)}
  </div>
  {canManage&&<>
   <h3 className="v2-detail-caption v2-ticket-event-tool-caption">{tr('MORE TOOLS')}</h3>
   <div className="v2-account-links v2-ticket-event-tools" role="group" aria-label={tr('MORE TOOLS')}>
    {tool('promo','Promo codes',true,onPromo,usablePromoCount===null?undefined:tr('{count} active',{count:fmt(usablePromoCount)}))}
    {tool('guest','Guest list',canReadAdmissions,onGuests)}
    {tool('sales','Sales stats',canReadSales,onSales)}
    {tool('update','Send update',false)}
    {tool('duplicate','Duplicate event',true,onDuplicate)}
   </div>
   <button type="button" className="faji-outline v2-event-edit v2-ticket-event-edit" onClick={onEdit}><EventToolGlyph name="edit"/>{tr('Edit event')}</button>
  </>}
 </div>;
}
