import type {PoolClient} from 'pg';

/** Reporting is read-only under the caller's merchant authorization and finance lock.
 * Gross uses capture dates; net uses immutable journal recognition dates (Lagos time).
 * Settlement transfers are not earnings; batch-level fees cannot be attributed to an event.
 */
export async function merchantFinanceReport(c:PoolClient,business:string,approved:boolean){
 const rows=(await c.query(`
 WITH bounds AS (
  SELECT date_trunc('month',now() AT TIME ZONE 'Africa/Lagos') AT TIME ZONE 'Africa/Lagos' AS start_at,
         (date_trunc('month',now() AT TIME ZONE 'Africa/Lagos')+interval '1 month') AT TIME ZONE 'Africa/Lagos' AS end_at
 ), captures AS (
  SELECT p.id,p.amount_minor,r.verified_at,h.catalogue_id AS event_id,t.allocated_at,t.eligible_at,t.resolution,t.penalty_business,t.merchant_minor,t.recovered_minor,
   p.environment,f.gateway_fee_bearer,fee.amount_minor AS gateway_fee,
   CASE WHEN t.eligible_at IS NULL AND t.fulfilled_at IS NULL AND h.kind='ticket' AND t.resolution='confirmed'
    THEN ev.ends_at + make_interval(hours=>f.settlement_delay_hours) ELSE NULL END AS estimated_eligible_at
  FROM payment_intents p JOIN payment_receipts r ON r.intent_id=p.id
  LEFT JOIN paid_holds h ON h.intent_id=p.id AND h.business_id=p.business_id AND h.kind='ticket'
  LEFT JOIN payment_terms t ON t.intent_id=p.id LEFT JOIN finance_policies f ON f.id=t.policy_id
  LEFT JOIN business_event_config ev ON ev.catalogue_id=h.catalogue_id AND ev.business_id=p.business_id AND ev.branch_id=h.branch_id
  LEFT JOIN payment_fees fee ON fee.intent_id=p.id
  WHERE p.business_id=$1 AND p.status='succeeded' AND p.currency='NGN'
 ), journal AS (
  SELECT j.intent_id,
    sum(CASE WHEN a.category IN ('merchant_payable','merchant_recoverable') AND a.business_id=$1
             THEN CASE WHEN j.credit_account_id=a.account_id THEN j.amount_minor ELSE -j.amount_minor END ELSE 0 END)
      FILTER(WHERE j.created_at>=b.start_at AND j.created_at<b.end_at AND batch.id IS NULL) AS month_net,
    sum(CASE WHEN a.category IN ('merchant_payable','merchant_recoverable') AND a.business_id=$1
             THEN CASE WHEN j.credit_account_id=a.account_id THEN j.amount_minor ELSE -j.amount_minor END ELSE 0 END)
      FILTER(WHERE batch.id IS NULL) AS all_net,
    sum(CASE WHEN a.category='platform_revenue' THEN CASE WHEN j.credit_account_id=a.account_id THEN j.amount_minor ELSE -j.amount_minor END ELSE 0 END)
      FILTER(WHERE j.created_at>=b.start_at AND j.created_at<b.end_at AND batch.id IS NULL) AS month_fee,
    sum(CASE WHEN a.category IN ('merchant_payable','merchant_recoverable') AND a.business_id=$1 THEN CASE WHEN j.credit_account_id=a.account_id THEN j.amount_minor ELSE -j.amount_minor END ELSE 0 END)
      FILTER(WHERE j.created_at>=b.start_at AND j.created_at<b.end_at AND batch.id IS NOT NULL AND split_part(j.posting_key,':',2) IN ('fee','fee-return')) AS month_payout_fee
  FROM finance_postings j JOIN captures p ON p.id=j.intent_id
  JOIN finance_account_owners a ON a.account_id IN (j.credit_account_id,j.debit_account_id)
  LEFT JOIN settlement_batches batch ON batch.business_id=$1 AND batch.id::text=split_part(j.posting_key,':',1)
  CROSS JOIN bounds b GROUP BY j.intent_id
 ), allocated AS (
  SELECT i.intent_id,
   sum(i.amount_minor) FILTER(WHERE s.state='succeeded') AS paid,
   sum(i.amount_minor) FILTER(WHERE s.state IN ('approved','submitting','pending','otp')) AS pending,
   sum(i.amount_minor) FILTER(WHERE s.state='uncertain') AS uncertain
  FROM settlement_items i JOIN settlement_batches s ON s.id=i.batch_id AND s.business_id=$1
  JOIN captures p ON p.id=i.intent_id GROUP BY i.intent_id
 ), metrics AS (
  SELECT p.*,coalesce(j.month_net,0) AS month_net,coalesce(j.all_net,0) AS all_net,coalesce(j.month_fee,0) AS month_fee,
   coalesce(j.month_payout_fee,0) AS month_payout_fee,coalesce(a.paid,0) AS paid,coalesce(a.pending,0) AS pending,coalesce(a.uncertain,0) AS uncertain,
   greatest(0,coalesce(j.all_net,0)-coalesce(a.paid,0)-coalesce(a.pending,0)-coalesce(a.uncertain,0)-coalesce(p.recovered_minor,0)) AS outstanding,
   (p.allocated_at IS NOT NULL AND p.gateway_fee IS NOT NULL AND (p.resolution='confirmed' OR (p.resolution='cancelled' AND p.penalty_business>0))
    AND coalesce(a.pending,0)=0 AND coalesce(a.uncertain,0)=0
    AND NOT EXISTS(SELECT 1 FROM settlement_claims s WHERE s.intent_id=p.id)
    AND NOT EXISTS(SELECT 1 FROM finance_refunds r WHERE r.intent_id=p.id AND r.state='requested')
    AND NOT EXISTS(SELECT 1 FROM finance_disputes d WHERE d.intent_id=p.id AND d.state='open')
    AND NOT EXISTS(SELECT 1 FROM finance_reconciliation_cases x WHERE x.intent_id=p.id AND x.state='open')) AS clear
  FROM captures p LEFT JOIN journal j ON j.intent_id=p.id LEFT JOIN allocated a ON a.intent_id=p.id
 ), totals AS (
 SELECT grouping(m.event_id)::int AS business_total,m.event_id,
  coalesce(sum(m.amount_minor) FILTER(WHERE m.verified_at>=b.start_at AND m.verified_at<b.end_at),0)::text AS gross,
  coalesce(sum(m.month_net),0)::text AS net,
  coalesce(sum(m.month_fee),0)::text AS fee,
  coalesce(sum(m.month_payout_fee),0)::text AS payout_fee,
  coalesce(sum(m.amount_minor) FILTER(WHERE m.allocated_at IS NULL AND m.verified_at>=b.start_at AND m.verified_at<b.end_at),0)::text AS unallocated,
  coalesce(sum(m.amount_minor),0)::text AS all_gross, coalesce(sum(m.all_net),0)::text AS all_net,
  coalesce(sum(m.paid),0)::text AS paid, coalesce(sum(m.pending),0)::text AS pending, coalesce(sum(m.uncertain),0)::text AS uncertain,
  coalesce(sum(m.outstanding) FILTER(WHERE m.clear AND m.eligible_at<=now() AND $2),0)::text AS eligible,
  coalesce(sum(m.outstanding) FILTER(WHERE m.clear AND (m.eligible_at>now() OR m.eligible_at IS NULL) AND $2),0)::text AS held,
  coalesce(sum(m.outstanding) FILTER(WHERE m.clear IS NOT TRUE OR NOT $2),0)::text AS review,
  min(m.eligible_at) FILTER(WHERE m.clear AND m.eligible_at>now() AND m.outstanding>0 AND $2) AS next_at,
  min(m.estimated_eligible_at) FILTER(WHERE m.clear AND m.estimated_eligible_at>now() AND m.outstanding>0 AND $2) AS estimated_at
 FROM metrics m CROSS JOIN bounds b GROUP BY GROUPING SETS ((),(m.event_id))
 )
 SELECT t.*,e.name AS event_name FROM totals t LEFT JOIN business_catalogue e ON e.id=t.event_id AND e.business_id=$1
 WHERE t.business_total=1 OR e.id IS NOT NULL
 ORDER BY t.business_total DESC,e.name,e.id`,[business,approved])).rows;
 const {month,as_of}= (await c.query("SELECT to_char(now() AT TIME ZONE 'Africa/Lagos','YYYY-MM') AS month,now() AS as_of")).rows[0];
 const total=rows.find(r=>r.business_total===1);
 if(!total)throw new Error('Missing finance totals');
 const events=rows.filter(r=>r.event_id).map(r=>({
  id:r.event_id as string,name:r.event_name as string,grossMinor:r.gross as string,netMinor:r.net as string,feeMinor:r.fee as string,
  unallocatedMinor:r.unallocated as string,allGrossMinor:r.all_gross as string,allNetMinor:r.all_net as string,
  paidMinor:r.paid as string,pendingMinor:r.pending as string,uncertainMinor:r.uncertain as string,
  eligibleMinor:r.eligible as string,heldMinor:r.held as string,reviewMinor:r.review as string,nextEligibleAt:r.next_at?new Date(r.next_at).toISOString():null,estimatedEligibleAt:r.estimated_at?new Date(r.estimated_at).toISOString():null,
 }));
 const known=new Set(events.map(e=>e.id));
 const catalogue=(await c.query("SELECT id,name FROM business_catalogue WHERE business_id=$1 AND kind='event' ORDER BY name,id",[business])).rows;
 for(const e of catalogue)if(!known.has(e.id))events.push({id:e.id,name:e.name,grossMinor:'0',netMinor:'0',feeMinor:'0',unallocatedMinor:'0',allGrossMinor:'0',allNetMinor:'0',paidMinor:'0',pendingMinor:'0',uncertainMinor:'0',eligibleMinor:'0',heldMinor:'0',reviewMinor:'0',nextEligibleAt:null,estimatedEligibleAt:null});
 const sum=(key:keyof typeof events[number])=>events.reduce((n,r)=>n+BigInt(r[key] as string),0n).toString();
 const payoutRows=(await c.query(`SELECT b.id AS batch_id,h.catalogue_id AS event_id,e.name AS title,b.state,b.environment,b.updated_at,sum(i.amount_minor)::text AS amount
 FROM settlement_items i JOIN settlement_batches b ON b.id=i.batch_id AND b.business_id=$1
 JOIN paid_holds h ON h.intent_id=i.intent_id AND h.business_id=b.business_id AND h.kind='ticket'
 JOIN business_catalogue e ON e.id=h.catalogue_id AND e.business_id=b.business_id
 GROUP BY b.id,h.catalogue_id,e.name ORDER BY b.updated_at DESC,b.id,h.catalogue_id LIMIT 50`,[business])).rows;
 return {
  accountMonth:{month,currency:'NGN',netMinor:(BigInt(total.net)+BigInt(total.payout_fee)).toString()},
  eventLedger:{month,asOf:new Date(as_of).toISOString(),
   monthly:{grossMinor:sum('grossMinor'),netMinor:sum('netMinor'),feeMinor:sum('feeMinor'),unallocatedMinor:sum('unallocatedMinor')},
   events,
   payouts:payoutRows.map(p=>({id:p.batch_id+':'+p.event_id,eventId:p.event_id,title:p.title,amountMinor:p.amount,status:p.state,date:new Date(p.updated_at).toISOString(),environment:p.environment})),
  },
 };
}
