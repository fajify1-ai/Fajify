import {BadRequestException,ConflictException,ForbiddenException,Inject,Injectable,ServiceUnavailableException} from '@nestjs/common';
import type {Pool,PoolClient} from 'pg';
import type {VerifiedIdentity} from '../auth/identity.types';
import {DATABASE_POOL} from '../tokens';
import {FinanceLedger} from './finance-ledger.service';
import {requireSimulatedPayments,SIMULATED_PAYMENT_ENVIRONMENT} from './payment-mode';

export const FEE_KINDS=['ticket','reservation','order','package','other'] as const;
export type FeeKind=(typeof FEE_KINDS)[number];
export type FeeDefault={kind:FeeKind;version:number;commissionBps:number};
type DefaultRow={kind:FeeKind;version:number;commission_bps:number};
type FeeTable=Record<FeeKind,Omit<FeeDefault,'kind'>>;
function view(row:DefaultRow):FeeDefault{
 return {kind:row.kind,version:row.version,commissionBps:row.commission_bps};
}
function validKind(kind:string):kind is FeeKind{return (FEE_KINDS as readonly string[]).includes(kind);}
async function current(c:Pool|PoolClient,kind:FeeKind){
 const row=(await c.query<DefaultRow>('SELECT kind,version,commission_bps FROM platform_fee_defaults WHERE kind=$1 ORDER BY version DESC LIMIT 1',[kind])).rows[0];
 if(!row)throw new ServiceUnavailableException('Default fee schedule unavailable');
 return view(row);
}
export function purchaseFeeKind(holdKind:'ticket'|'reservation'|'order'|undefined,catalogueKind?:string):FeeKind{
 if(holdKind==='ticket')return 'ticket';
 // Packages are a separate catalogue type even though the purchase uses a paid hold.
 if(holdKind==='reservation'&&catalogueKind==='package')return 'package';
 if(holdKind==='order')return 'order';
 if(holdKind==='reservation'&&catalogueKind==='service')return 'reservation';
 return 'other';
}
/** Called only inside the business finance transaction with its advisory lock held.
 * Never revise an existing policy or place a global blanket rate on the business. */
export async function simulatedPurchasePolicy(c:PoolClient,ledger:FinanceLedger,business:string,kind:FeeKind){
 const override=(await c.query("SELECT * FROM finance_policies WHERE business_id=$1 AND approved_by<>'system:simulated-checkout' ORDER BY version DESC LIMIT 1",[business])).rows[0];
 if(override)return override;
 requireSimulatedPayments();
 await ledger.environment(c,SIMULATED_PAYMENT_ENVIRONMENT);
 const schedule=await current(c,kind);
 const matching=(await c.query('SELECT * FROM finance_policies WHERE business_id=$1 AND platform_default_kind=$2 AND platform_default_version=$3',[business,kind,schedule.version])).rows[0];
 if(matching)return matching;
 const actor='system:simulated-checkout';
 const policy=(await c.query(`INSERT INTO finance_policies
   (business_id,version,commission_bps,gateway_fee_bearer,payout_fee_bearer,settlement_delay_hours,
    refund_window_hours,cancellation_cutoff_minutes,hold_minutes,approved_by,platform_default_kind,platform_default_version)
   SELECT $1,COALESCE(max(version),0)+1,$2,'platform','platform',0,0,0,10,$3,$4,$5
   FROM finance_policies WHERE business_id=$1 RETURNING *`,[business,schedule.commissionBps,actor,kind,schedule.version])).rows[0];
 await ledger.event(c,'policy',policy.id,'simulation_defaults',actor);
 return policy;
}
/** Only a pre-existing order lacking pinned terms still selects its fee at checkout.
 * Holds and newly prepared simulated orders already have immutable payment_terms. */
export async function simulatedIntentFeeKind(c:PoolClient,intentId:string):Promise<FeeKind>{
 const row=(await c.query<{kind:'ticket'|'reservation';catalogue_kind:string}>(`SELECT h.kind,i.kind AS catalogue_kind FROM paid_holds h
 JOIN business_catalogue i ON i.id=h.catalogue_id AND i.business_id=h.business_id WHERE h.intent_id=$1`,[intentId])).rows[0];
 if(row)return purchaseFeeKind(row.kind,row.catalogue_kind);
 const order=(await c.query('SELECT 1 FROM finance_order_links WHERE intent_id=$1',[intentId])).rowCount;
 return purchaseFeeKind(order?'order':undefined);
}
@Injectable()
export class PlatformFeeDefaults {
 constructor(@Inject(DATABASE_POOL)private readonly pool:Pool){}
 async list():Promise<FeeTable>{
  const rows=(await this.pool.query<DefaultRow>('SELECT DISTINCT ON(kind) kind,version,commission_bps FROM platform_fee_defaults ORDER BY kind,version DESC')).rows;
  const data={} as FeeTable;
  for(const row of rows){const {kind,...fee}=view(row);data[kind]=fee;}
  if(FEE_KINDS.some(kind=>!Object.prototype.hasOwnProperty.call(data,kind)))throw new ServiceUnavailableException('Default fee schedule unavailable');
  return data;
 }
 async onboarding(identity:VerifiedIdentity){
  // This is a platform schedule read, not a merchant-resource read: an applicant
  // needs a verified active Business session, not an approved business membership.
  if(identity.accountType!=='business'||!identity.sessionId)throw new ForbiddenException('A verified Business session is required');
  if((await this.pool.query(`SELECT 1 FROM auth_user u JOIN auth_session s ON s.user_id=u.id
   WHERE u.id=$1 AND u.account_type='business' AND u.email_verified=true AND s.id=$2 AND s.expires_at>now()`,[identity.subject,identity.sessionId])).rowCount!==1)
   throw new ForbiddenException('A verified Business session is required');
  return this.list();
 }
 async update(actor:string,kind:string,input:{commissionBps:number;expectedVersion:number}):Promise<FeeDefault>{
  if(!validKind(kind)||!Number.isInteger(input.commissionBps)||input.commissionBps<0||input.commissionBps>10000||
    !Number.isInteger(input.expectedVersion)||input.expectedVersion<1||input.expectedVersion>=2147483647)
   throw new BadRequestException('Invalid fee schedule');
  const c=await this.pool.connect();
  try{
   await c.query('BEGIN');await c.query("SET LOCAL lock_timeout='5s'");
   await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['platform-fee:'+kind]);
   const prior=await current(c,kind);
   if(prior.version!==input.expectedVersion)throw new ConflictException('Fee schedule changed. Refresh before saving.');
   if(prior.commissionBps===input.commissionBps){await c.query('COMMIT');return prior;}
   const row=(await c.query<DefaultRow>('INSERT INTO platform_fee_defaults(kind,version,commission_bps,approved_by) VALUES($1,$2,$3,$4) RETURNING kind,version,commission_bps',[kind,prior.version+1,input.commissionBps,actor])).rows[0];
   await c.query('INSERT INTO finance_operation_events(resource_type,resource_id,action,actor) VALUES($1,$2,$3,$4)',
    ['fee_default',kind+':'+row.version,'approved',actor]);
   await c.query('COMMIT');return view(row);
  }catch(error){await c.query('ROLLBACK');if(['40P01','40001','55P03','23505'].includes((error as {code?:string}).code??''))throw new ConflictException('Concurrent fee change. Refresh before saving.');throw error;}
  finally{c.release();}
 }
}
