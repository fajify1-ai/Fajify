import {Inject,Injectable,NotFoundException} from '@nestjs/common';
import {Pool} from 'pg';
import {DATABASE_POOL} from '../tokens';
import type {PageQuery} from '../customer/customer.dto';
import type {BusinessActivityPage,BusinessDirectoryPage,BusinessDirectoryQuery,CustomerDirectoryPage,CustomerDirectoryQuery} from './admin-directory.dto';

function pageResult<T extends {items:{id:string}[]}>(page:T,limit:number):T & {nextCursor:string|null}{
 return {...page,items:page.items.slice(0,limit),nextCursor:page.items.length>limit?page.items[limit-1].id:null};
}

@Injectable()
export class AdminDirectoryService {
 constructor(@Inject(DATABASE_POOL)private readonly pool:Pool){}

 async customers(query:CustomerDirectoryQuery):Promise<CustomerDirectoryPage>{
  const result=await this.pool.query<Omit<CustomerDirectoryPage,'nextCursor'>>(`
   WITH directory AS NOT MATERIALIZED (
    SELECT u.id, COALESCE(NULLIF(btrim(p.display_name),''),u.name) AS name, u.email, u.email_verified AS "emailVerified",
     CASE WHEN a.suspended OR p.suspended THEN 'suspended' ELSE 'active' END AS status, u.created_at AS "createdAt"
    FROM auth_user u JOIN account_access a ON a.identity_subject=u.id
    JOIN user_profiles p ON p.identity_subject=u.id
    WHERE u.account_type='customer' AND a.account_type='customer'
   ), matching AS NOT MATERIALIZED (
    SELECT * FROM directory
    WHERE ($1='' OR strpos(lower(name),lower($1))>0 OR strpos(lower(email),lower($1))>0 OR id=$1)
     AND ($2::text IS NULL OR status=$2)
   ), results AS (
    SELECT * FROM matching WHERE $3::text IS NULL OR ("createdAt",id)<
     (SELECT "createdAt",id FROM directory WHERE id=$3)
    ORDER BY "createdAt" DESC,id DESC LIMIT $4
   )
   SELECT (SELECT json_build_object('total',count(*),'active',count(*) FILTER(WHERE status='active'),
      'suspended',count(*) FILTER(WHERE status='suspended')) FROM directory) AS totals,
    (SELECT count(*)::int FROM matching) AS "matchingTotal",
    COALESCE((SELECT json_agg(results ORDER BY "createdAt" DESC,id DESC) FROM results),'[]'::json) AS items
  `,[query.q?.trim()??'',query.status??null,query.cursor??null,query.limit+1]);
  return pageResult(result.rows[0],query.limit);
 }

 async businesses(query:BusinessDirectoryQuery):Promise<BusinessDirectoryPage>{
  const result=await this.pool.query<Omit<BusinessDirectoryPage,'nextCursor'>>(`
   WITH directory AS NOT MATERIALIZED (
    SELECT id,display_name AS name,created_at AS "createdAt",
     CASE WHEN deletion_due_at<=now() THEN 'deleted' WHEN deletion_due_at IS NOT NULL THEN 'inactive' ELSE status END AS status
    FROM business_onboarding
   ), matching AS NOT MATERIALIZED (
    SELECT * FROM directory
    WHERE ($1='' OR strpos(lower(name),lower($1))>0 OR id::text=lower($1))
     AND ($2::text IS NULL OR status=$2)
   ), results AS (
    SELECT * FROM matching WHERE $3::uuid IS NULL OR ("createdAt",id)<
      (SELECT "createdAt",id FROM directory WHERE id=$3)
    ORDER BY "createdAt" DESC,id DESC LIMIT $4
   )
   SELECT (SELECT json_build_object('total',count(*),'approved',count(*) FILTER(WHERE status='approved'),
     'pending',count(*) FILTER(WHERE status='pending'),'rejected',count(*) FILTER(WHERE status='rejected'),
     'inactive',count(*) FILTER(WHERE status='inactive'),'deleted',count(*) FILTER(WHERE status='deleted'))
    FROM directory) AS totals,
    (SELECT count(*)::int FROM matching) AS "matchingTotal",
    COALESCE((SELECT json_agg(results ORDER BY "createdAt" DESC,id DESC) FROM results),'[]'::json) AS items
  `,[query.q?.trim()??'',query.status??null,query.cursor??null,query.limit+1]);
  return pageResult(result.rows[0],query.limit);
 }

 async businessActivity(actor:string,businessId:string,query:PageQuery):Promise<BusinessActivityPage>{
  const client=await this.pool.connect();
  try{
   await client.query('BEGIN');
   const business=await client.query('SELECT 1 FROM business_onboarding WHERE id=$1',[businessId]);
   if(!business.rowCount)throw new NotFoundException('Business not found');
   const activity=await client.query<BusinessActivityPage['items'][number]>(`
    SELECT event.id,event.kind,event.status,event.created_at AS "createdAt",branch.name AS "branchName"
    FROM (
     SELECT id,'order'::text AS kind,status,created_at,branch_id FROM business_orders WHERE business_id=$1
     UNION ALL
     SELECT id,'reservation'::text AS kind,status,created_at,branch_id FROM business_reservations WHERE business_id=$1
    ) event JOIN business_branches branch ON branch.id=event.branch_id AND branch.business_id=$1
    ORDER BY event.created_at DESC,event.id DESC,event.kind LIMIT $2 OFFSET $3
   `,[businessId,query.limit+1,query.offset]);
   await client.query(`
    INSERT INTO admin_action_events(actor_subject,operation,resource_type,resource_id,outcome)
    VALUES($1,'directory.business_history_read','business',$2,'applied')
   `,[actor,businessId]);
   await client.query('COMMIT');
   return {items:activity.rows.slice(0,query.limit),
    nextOffset:activity.rows.length>query.limit&&query.offset+query.limit<=10000?query.offset+query.limit:null};
  }catch(error){
   await client.query('ROLLBACK');
   throw error;
  }finally{client.release();}
 }

}
