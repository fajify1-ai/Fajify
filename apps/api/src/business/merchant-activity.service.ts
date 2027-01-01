import {BadRequestException,ForbiddenException,Inject,Injectable,NotFoundException} from '@nestjs/common';
import type {Pool} from 'pg';
import {DATABASE_POOL} from '../tokens';
import {requireCustomPermission} from './custom-role-policy';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const day=(iso:string,offset:number)=>new Date(Date.parse(iso+'T00:00:00Z')+offset*86400000).toISOString().slice(0,10);
export function validActivityDay(value:string){
 return /^\d{4}-\d{2}-\d{2}$/.test(value)&&value.slice(0,4)!=='0000'&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&day(value,0)===value;
}
type Cursor={time:string;id:string};
function parseCursor(value:string|undefined):Cursor|null{
 if(!value)return null;
 if(value.length>256||!/^[-_A-Za-z0-9]+$/.test(value))throw new BadRequestException('Invalid activity cursor');
 try{
  const v=JSON.parse(Buffer.from(value,'base64url').toString('utf8')) as Cursor;
  if(typeof v.time!=='string'||!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:[+-]\d{2}(?::\d{2})?)$/.test(v.time)||!Number.isFinite(Date.parse(v.time))||typeof v.id!=='string'||!UUID.test(v.id))throw Error();
  return v;
 }catch{throw new BadRequestException('Invalid activity cursor');}
}
type Filter={range:'today'|'yesterday'|'week'|'day';date?:string;branchId?:string;cursor?:string;limit:number};
export function activityFilter(raw:Record<string,unknown>):Filter{
 if(Object.keys(raw).some(key=>!['range','date','branchId','cursor','limit'].includes(key))||Object.values(raw).some(value=>typeof value!=='string'))throw new BadRequestException('Invalid activity filters');
 const {range='today',date,branchId,cursor,limit='30'}=raw as Record<string,string|undefined>;
 if(!['today','yesterday','week','day'].includes(range)||range==='day'&&(!date||!validActivityDay(date))||range!=='day'&&date!==undefined||branchId!==undefined&&!UUID.test(branchId)||!/^\d{1,3}$/.test(limit)||Number(limit)<1||Number(limit)>100)throw new BadRequestException('Invalid activity filters');
 parseCursor(cursor);
 return {range:range as Filter['range'],date,branchId:branchId?.toLowerCase(),cursor,limit:Number(limit)};
}
export function activityWindow(today:string,filter:Filter){
 if(filter.date&&filter.date>today)throw new BadRequestException('Choose today or an earlier activity date');
 const start=filter.range==='day'?filter.date!:day(today,filter.range==='week'?-6:filter.range==='yesterday'?-1:0);
 const end=filter.range==='day'||filter.range==='yesterday'?day(start,1):day(today,1);
 return {startDate:start,endDate:end};
}
@Injectable()
export class MerchantActivityService{
 constructor(@Inject(DATABASE_POOL)private readonly pool:Pool){}
 async list(actor:string,business:string,raw:Record<string,unknown>){
  const filters=activityFilter(raw),cursor=parseCursor(filters.cursor);
  if(!UUID.test(business))throw new BadRequestException();
  const c=await this.pool.connect();
  try{
   // No stale permission snapshot: lock identity and applicable membership/grant until the read commits.
   await c.query('BEGIN');
   const account=await c.query(`SELECT 1 FROM account_access a JOIN user_profiles p ON p.identity_subject=a.identity_subject
    WHERE a.identity_subject=$1 AND a.account_type='business' AND NOT a.suspended AND NOT p.suspended FOR SHARE OF a,p`,[actor]);
   if(!account.rowCount)throw new ForbiddenException();
   const role=await c.query(`SELECT 1 FROM resource_memberships m JOIN active_businesses b ON b.id=m.resource_id
    WHERE m.identity_subject=$1 AND m.resource_type='business' AND m.resource_id=$2 AND m.active AND
    (m.role='owner' AND b.status IN ('approved','pending','rejected') OR m.role='manager' AND b.status='approved') FOR SHARE OF m,b`,[actor,business]);
   if(!role.rowCount){
    if(!filters.branchId)throw new ForbiddenException('Select your assigned branch');
    await requireCustomPermission(c,actor,business,filters.branchId,'activity.read');
   }
   const branches=(await c.query<{id:string;name:string}>(`SELECT id,name FROM business_branches WHERE business_id=$1
    AND ($2::uuid IS NULL OR id=$2) ORDER BY name,id`,[business,role.rowCount?null:filters.branchId])).rows;
   if(filters.branchId&&!branches.some(b=>b.id===filters.branchId))throw new NotFoundException('Branch unavailable');
   const today=(await c.query<{today:string}>("SELECT to_char(clock_timestamp() AT TIME ZONE 'Africa/Lagos','YYYY-MM-DD') AS today")).rows[0].today;
   const {startDate,endDate}=activityWindow(today,filters);
   const args=[business,filters.branchId??null,startDate,endDate];
   // The single scope predicate is shared by totals and page, so mismatched branch or tenant data never contributes.
   const scope=`business_id=$1 AND ($2::uuid IS NULL OR branch_id=$2) AND
     occurred_at>=($3::date::timestamp AT TIME ZONE 'Africa/Lagos') AND occurred_at<($4::date::timestamp AT TIME ZONE 'Africa/Lagos')`;
   const result=await c.query(`WITH scoped AS MATERIALIZED (SELECT * FROM merchant_activity WHERE ${scope}),
    page AS (SELECT id,actor_name AS "actorName",action,branch_name AS "branchName",occurred_at AS "occurredAt",occurred_at::text AS cursor_time
     FROM scoped WHERE ($5::timestamptz IS NULL OR (occurred_at,id)<($5::timestamptz,$6::uuid))
     ORDER BY occurred_at DESC,id DESC LIMIT $7)
    SELECT (SELECT count(*)::int FROM scoped) AS total,(SELECT count(DISTINCT actor_subject)::int FROM scoped) AS people,
      COALESCE((SELECT json_agg(page ORDER BY "occurredAt" DESC,id DESC) FROM page),'[]'::json) AS rows`,
    [...args,cursor?.time??null,cursor?.id??null,filters.limit+1]);
   const {total,people,rows}=result.rows[0] as {total:number;people:number;rows:Array<{id:string;actorName:string|null;action:string;branchName:string|null;occurredAt:string;cursor_time:string}>};
   const entries=rows.slice(0,filters.limit).map(({id,actorName,action,branchName,occurredAt})=>({id,actorName,action,branchName,occurredAt:new Date(occurredAt).toISOString()}));
   const last=rows[filters.limit-1],nextCursor=rows.length>filters.limit&&last?Buffer.from(JSON.stringify({time:last.cursor_time,id:last.id})).toString('base64url'):null;
   await c.query('COMMIT');
   return {entries,branches,total,people,nextCursor,startDate,endDate};
  }catch(error){await c.query('ROLLBACK');throw error;}finally{c.release();}
 }
}
