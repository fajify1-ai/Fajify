import {BadRequestException} from '@nestjs/common';
import {createHash} from 'node:crypto';
import type {PoolClient} from 'pg';

export type AdmissionPage={limit:number;offset:number};
export type AdmissionRead={total:number;checkedIn:number;items:{key:string;name:string;ticketClassName:string|null;status:'issued'|'redeemed'}[];nextOffset:number|null};

/** Query is deliberately bounded; a zero limit is count-only, never a roster read. */
export function admissionsPage(query:Record<string,unknown>):AdmissionPage{
 if(Object.keys(query).some(key=>key!=='limit'&&key!=='offset'))throw new BadRequestException('Invalid admissions query');
 const read=(value:unknown,fallback:number,max:number)=>{
  if(value===undefined)return fallback;
  if(typeof value!=='string'||!/^\d{1,7}$/.test(value)||Number(value)>max)throw new BadRequestException('Invalid admissions pagination');
  return Number(value);
 };
 const limit=read(query.limit,25,50),offset=read(query.offset,0,1000000);
 if(limit===0&&offset!==0)throw new BadRequestException('Count-only admissions does not accept an offset');
 return {limit,offset};
}
type AdmissionRow={id:string;guest_name:string;ticket_class_name:string|null;state:'issued'|'redeemed'};
const scoped='FROM paid_holds h JOIN issued_tickets t ON t.hold_id=h.id WHERE h.business_id=$1 AND h.branch_id=$2 AND h.catalogue_id=$3 AND h.kind=\'ticket\' AND h.status=\'confirmed\' AND t.state IN (\'issued\',\'redeemed\')';

/** Caller must hold the authorized merchant transaction and finance business lock.
 *  Do not infer admission from bookings/holds or publish ticket IDs or redeem tokens.
 *  Count and roster reflect only confirmed, currently valid issued/redeemed tickets. */
export async function readEventAdmissions(c:PoolClient,business:string,branch:string,event:string,page:AdmissionPage):Promise<AdmissionRead>{
 const scope=[business,branch,event];
 const {total,checkedIn}=(await c.query<{total:number;checkedIn:number}>(
  'SELECT count(*)::int AS total,count(*) FILTER (WHERE t.state=\'redeemed\')::int AS "checkedIn" '+scoped,scope)).rows[0];
 if(page.limit===0||page.offset>=total)return {total,checkedIn,items:[],nextOffset:null};
 const rows=(await c.query<AdmissionRow>('SELECT t.id,h.guest_name,h.ticket_class_name,t.state '+scoped+
  ' ORDER BY t.created_at DESC,t.id DESC LIMIT $4 OFFSET $5',[...scope,page.limit,page.offset])).rows;
 const items=rows.map(row=>({key:createHash('sha256').update('faji-event-admissions-v1:'+row.id).digest('hex'),
  name:row.guest_name,ticketClassName:row.ticket_class_name,status:row.state}));
 const next=page.offset+items.length;
 return {total,checkedIn,items,nextOffset:items.length>0&&next<total?next:null};
}
