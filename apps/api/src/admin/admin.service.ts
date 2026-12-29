import {Inject,Injectable} from '@nestjs/common';
import {Pool} from 'pg';
import {DATABASE_POOL} from '../tokens';
import type {PageQuery} from '../customer/customer.dto';
import type {AdminAttentionQueue} from './admin-attention.types';
import type {AdminOverviewView,AdminAuditPage} from './admin.dto';

/** Aggregate operational reads. No payment mutation, raw support message,
 * token, session or provider credential is returned.
 */
@Injectable()
export class AdminOperationsService {
 constructor(@Inject(DATABASE_POOL) private readonly pool:Pool){}
 async overview():Promise<AdminOverviewView>{
  const result=await this.pool.query<AdminOverviewView>(
   "SELECT " +
   "(SELECT count(*)::int FROM active_businesses WHERE status='pending') AS \"pendingBusinessApprovals\", " +
   "(SELECT count(*)::int FROM customer_support_cases WHERE status='open') AS \"openSupportCases\", " +
   "(SELECT count(*)::int FROM customer_reviews WHERE moderation_status='hidden' AND withdrawn=false) AS \"hiddenReviews\"");
  return result.rows[0];
 }
 /** Give each operator only the summaries for queues they can already read. */
 async attention(actor:string):Promise<AdminAttentionQueue[]>{
  const result=await this.pool.query<Omit<AdminAttentionQueue,'oldestAt'>&{oldestAt:Date|null}>(`
   WITH permitted AS (
    SELECT scope FROM admin_scope_grants WHERE identity_subject=$1 AND active
   ), visibility AS (
    SELECT EXISTS(SELECT 1 FROM permitted WHERE scope='governance.read') AS governance,
     EXISTS(SELECT 1 FROM permitted WHERE scope='support.read') AS support,
     EXISTS(SELECT 1 FROM permitted WHERE scope='monitoring.read') AS monitoring
   )
   SELECT 'business_approvals' AS queue,count(*)::int AS count,min(created_at) AS "oldestAt",0 AS "urgentCount"
    FROM active_businesses WHERE status='pending' AND (SELECT governance FROM visibility)
    HAVING (SELECT governance FROM visibility)
   UNION ALL
   SELECT 'account_kyc',count(*)::int,min(k.submitted_at),0
    FROM account_kyc_verifications k JOIN auth_user u ON u.id=k.identity_subject
    WHERE k.status='pending' AND (SELECT governance FROM visibility) HAVING (SELECT governance FROM visibility)
   UNION ALL
   SELECT 'location_reviews',count(*)::int,min(r.submitted_at),0
    FROM branch_location_reviews r JOIN business_branches b ON b.id=r.branch_id
    WHERE r.status='pending' AND b.archived_at IS NULL AND (SELECT governance FROM visibility)
    HAVING (SELECT governance FROM visibility)
   UNION ALL
   SELECT 'support_cases',count(*)::int,min(created_at),count(*) FILTER(WHERE priority IN ('high','urgent'))::int
    FROM customer_support_cases WHERE status='open' AND (SELECT support FROM visibility)
    HAVING (SELECT support FROM visibility)
   UNION ALL
   SELECT 'incidents',count(*)::int,min(created_at),count(*) FILTER(WHERE severity IN ('high','critical'))::int
    FROM admin_incidents WHERE state<>'resolved' AND (SELECT monitoring FROM visibility)
    HAVING (SELECT monitoring FROM visibility)`,[actor]);
  return result.rows.map(row=>({...row,oldestAt:row.oldestAt?.toISOString()??null}));
 }
 async audit(input:PageQuery):Promise<AdminAuditPage>{
  const result=await this.pool.query<{id:string;actorSubject:string|null;eventType:string;occurredAt:Date}>(
   'SELECT id,actor_subject AS "actorSubject",event_type AS "eventType",occurred_at AS "occurredAt" '+
   'FROM identity_security_events ORDER BY occurred_at DESC,id DESC LIMIT $1 OFFSET $2',
   [input.limit+1,input.offset]);
  const rows=result.rows.slice(0,input.limit);
  return {items:rows.map(row=>({id:row.id,actorSubject:row.actorSubject,eventType:row.eventType,occurredAt:row.occurredAt.toISOString()})),
   nextOffset:result.rows.length>input.limit?input.offset+input.limit:null};
 }
}
