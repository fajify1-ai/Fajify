import {randomUUID} from 'node:crypto';
import {ConflictException} from '@nestjs/common';
import type {PoolClient} from 'pg';
import type {FinanceIntent,FinanceLedger} from './finance-ledger.service';
import {requireSimulatedPayments} from './payment-mode';

type Rates={cancellation_bps:number;missed_platform_bps:number;missed_business_bps:number};
export function cancellationSplit(gross:bigint,rates:Rates,missed:boolean){
 const platformRate=missed?rates.missed_platform_bps:rates.cancellation_bps;
 const businessRate=missed?rates.missed_business_bps:0;
 const fee=gross*BigInt(platformRate+businessRate)/10000n;
 const business=gross*BigInt(businessRate)/10000n;
 return {platform:fee-business,business,refund:gross-fee};
}

// Caller holds the business finance lock and payment row in the cancellation transaction.
export async function settleCancellation(c:PoolClient,ledger:FinanceLedger,p:FinanceIntent,missed:boolean,actor:string,businessCancelled=false){
 requireSimulatedPayments();
 const t=await ledger.terms(c,p);
 if(t.cancellation_kind){
  if(businessCancelled)throw new ConflictException('Payment cancellation has already been recorded');
  return;
 }
 if(p.status!=='succeeded'||p.environment!=='test'||t.resolution!=='confirmed'||!t.allocated_at||t.fulfilled_at||
    !(await c.query("SELECT 1 FROM payment_intents WHERE id=$1 AND execution_mode='simulated'",[p.id])).rowCount)
  throw new ConflictException('Only unused simulated purchases can be cancelled');
 const blocked=await c.query(`SELECT FROM finance_refunds WHERE intent_id=$1 AND state NOT IN ('rejected','failed')
  UNION ALL SELECT FROM finance_disputes WHERE intent_id=$1 AND state IN ('open','lost')
  UNION ALL SELECT FROM settlement_claims WHERE intent_id=$1
  UNION ALL SELECT FROM finance_reconciliation_cases WHERE intent_id=$1 AND state='open'`,[p.id]);
 if(blocked.rowCount)throw new ConflictException('Payment is under review');
 const gross=BigInt(p.amount_minor);
 const {platform,business,refund}=businessCancelled
  ? {platform:0n,business:0n,refund:gross}
  : cancellationSplit(gross,t,missed);
 const kind=businessCancelled?'business':missed?'missed':'advance';
 const post=(key:string,from:string,to:string,n:bigint)=>ledger.post(c,p.id+':cancel:'+key,p.id,from,to,n);
 const merchant='merchant_payable:'+p.business_id;
 // Reverse the original booking allocation before applying the cancellation split.
 if(!t.missed_hold_id)await post('merchant',merchant,'customer_funds',BigInt(t.merchant_minor));
 if(!t.missed_hold_id)await post('commission','platform_revenue','customer_funds',BigInt(t.commission_minor));
 await post('platform-share','customer_funds','platform_revenue',platform);
 await post('business-share','customer_funds',merchant,business);
 if(refund>0n){
  const id=randomUUID();
  await c.query(`INSERT INTO finance_refunds(id,intent_id,request_key,amount_minor,reason,state,created_by,decided_by,funding)
    VALUES($1,$2,'system-cancellation',$3,$4,'processed',$5,'system:simulator',$6::jsonb)`,
   [id,p.id,refund.toString(),businessCancelled?'Cancelled by the business':missed?'Missed Order cancellation':'Advance cancellation',actor,JSON.stringify([{account:'customer_funds',amount:String(refund)}])]);
  await post('refund','customer_funds','refund_reserve',refund);
  await ledger.post(c,id+':processed',p.id,'refund_reserve','gateway_clearing',refund);
  await ledger.event(c,'refund',id,'simulated_cancellation_refund',actor);
 }
 await c.query(`UPDATE payment_terms SET resolution='cancelled',missed_hold_id=NULL,cancellation_kind=$2,penalty_platform=$3,penalty_business=$4,returned_minor=$5,
  eligible_at=CASE WHEN $4::bigint>0 THEN now()+$6*interval '1 hour' END WHERE intent_id=$1`,
  [p.id,kind,String(platform),String(business),String(refund),t.settlement_delay_hours]);
 await ledger.event(c,'payment',p.id,kind+'_cancellation',actor);
}

// Reverse the provisional allocation while the customer decides. A fresh ID
// distinguishes separate missed visits on a booking that has been moved.
export async function holdMissedPayment(c:PoolClient,ledger:FinanceLedger,reservation:string,actor:string){
 const row=(await c.query(`SELECT p.*,t.commission_minor,t.merchant_minor,t.resolution,t.allocated_at,t.fulfilled_at
  FROM paid_holds h JOIN payment_intents p ON p.id=h.intent_id JOIN payment_terms t ON t.intent_id=p.id
  WHERE h.reservation_id=$1 AND h.status='confirmed' FOR UPDATE OF p,t`,[reservation])).rows[0];
 if(!row)return;
 requireSimulatedPayments();
 if(row.execution_mode!=='simulated'||row.environment!=='test'||row.status!=='succeeded'||!row.allocated_at||
    row.resolution!=='confirmed'||row.fulfilled_at||(await c.query(`SELECT FROM finance_refunds WHERE intent_id=$1 AND state NOT IN ('rejected','failed')
    UNION ALL SELECT FROM finance_disputes WHERE intent_id=$1 AND state IN ('open','lost')`,[row.id])).rowCount)
  throw new ConflictException('Payment needs review before recording a Missed Order');
 const key=randomUUID();
 await ledger.post(c,key+':hold-business',row.id,'merchant_payable:'+row.business_id,'customer_funds',BigInt(row.merchant_minor));
 await ledger.post(c,key+':hold-platform',row.id,'platform_revenue','customer_funds',BigInt(row.commission_minor));
 await c.query('UPDATE payment_terms SET missed_hold_id=$2 WHERE intent_id=$1',[row.id,key]);
 await ledger.event(c,'payment',row.id,'missed_order_held',actor);
}

export async function resumeMissedPayment(c:PoolClient,ledger:FinanceLedger,intent:string,business:string,actor:string){
 const t=(await c.query('SELECT * FROM payment_terms WHERE intent_id=$1 FOR UPDATE',[intent])).rows[0];
 if(!t.missed_hold_id)return;
 await ledger.post(c,t.missed_hold_id+':resume-business',intent,'customer_funds','merchant_payable:'+business,BigInt(t.merchant_minor));
 await ledger.post(c,t.missed_hold_id+':resume-platform',intent,'customer_funds','platform_revenue',BigInt(t.commission_minor));
 await c.query('UPDATE payment_terms SET missed_hold_id=NULL WHERE intent_id=$1',[intent]);
 await ledger.event(c,'payment',intent,'missed_order_rescheduled',actor);
}
