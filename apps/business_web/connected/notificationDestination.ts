import type {MerchantRow} from '@faji/web-ui/types';
import type {Member} from './workspace';
export type NoticeTarget={id:string;kind:string;businessId:string|null;branchId?:string|null;resourceId?:string|null};
export type NoticePage='Identity verification'|'Verification'|'Location'|'Support'|'Reservations'|'Orders'|'Events'|'Health'|'Finance';
export type Destination={page:NoticePage;businessId:string|null;branchId?:string;recordId?:string;recordStatus?:string};
const pageByKind:Record<string,NoticePage>=Object.assign(Object.create(null),{
 account_verification:'Identity verification',business_verification:'Verification',location:'Location',support:'Support',
 reservation:'Reservations',booking:'Reservations',order:'Orders',ticket_purchase:'Events',ticket:'Events',event:'Events',
 review:'Health',rating:'Health',payout:'Finance',settlement:'Finance',payment:'Finance'
});
export function notificationPage(kind:string):NoticePage|null{return pageByKind[kind]??null;}
const identifier=(value:unknown):value is string=>typeof value==='string'&&/^[a-z0-9_-]{1,100}$/i.test(value);
export function noticeRecord(row:NoticeTarget):string|undefined {
 if(identifier(row.resourceId))return row.resourceId;
 // Real order and reservation event IDs contain an exact record UUID and status.
 const match=row.id.match(/^(order|reservation)-([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})-[a-z_]+$/i);
 return match&&match[1]===row.kind?match[2]:undefined;
}
export function notificationPermission(row:NoticeTarget,members:readonly Member[]):boolean {
 const page=notificationPage(row.kind);
 if(!page)return false;
 if(page==='Identity verification')return row.businessId===null;
 const member=members.find(m=>m.resourceId===row.businessId);
 if(!member||!['owner','manager'].includes(member.role))return false;
 return member.status==='approved'||(page==='Verification'&&member.role==='owner'&&['pending','rejected'].includes(member.status))||(page==='Location'&&member.role==='owner'&&member.status==='pending');
}
type Reader=(path:string)=>Promise<MerchantRow[]>;
export async function resolveNotification(row:NoticeTarget,members:readonly Member[],read:Reader):Promise<Destination|null>{
 const page=notificationPage(row.kind);
 if(!page||!notificationPermission(row,members))return null;
 if(!row.businessId)return {page,businessId:null};
 const base:Destination={page,businessId:row.businessId};
 const itemPath=page==='Reservations'?'reservations':page==='Orders'?'orders':page==='Events'?'catalogue':null;
 if(!itemPath&&page!=='Location')return base;
 const record=noticeRecord(row);
 // If no authoritative branch or record id is available, open the correct business page
 // without guessing a record from notification copy.
 if(!identifier(row.branchId)&&!record)return base;
 const root='businesses/'+encodeURIComponent(row.businessId);
 const branches=(await read(root+'/branches')).filter(b=>b.business_id===row.businessId&&b.active===true);
 const candidates=identifier(row.branchId)?branches.filter(b=>b.id===row.branchId):branches;
 if(!candidates.length)return base;
 if(!itemPath||!record)return {...base,branchId:candidates[0].id};
 if(itemPath!=='catalogue'&&!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(record))return base;
 for(const branch of candidates){
  const lookup=itemPath==='catalogue'?'':'/page?record='+encodeURIComponent(record);
  const rows=await read(root+'/branches/'+encodeURIComponent(branch.id)+'/'+itemPath+lookup);
  const exact=rows.find(r=>r.id===record&&(page!=='Events'||r.kind==='event')&&(!r.business_id||r.business_id===row.businessId)&&(!r.branch_id||r.branch_id===branch.id));
  if(exact)return {...base,branchId:branch.id,recordId:exact.id,recordStatus:exact.status};
 }
 return base;
}
