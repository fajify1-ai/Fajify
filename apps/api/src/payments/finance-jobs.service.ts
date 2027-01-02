import {randomUUID} from 'node:crypto';
import {Inject,Injectable} from '@nestjs/common';
import {FinanceLedger} from './finance-ledger.service';
import {CommerceLifecycle} from './commerce-lifecycle.service';
import {FinancialOperations} from './financial-operations.service';
import {PaymentsService} from './payments.service';
import {PaystackGateway} from './paystack.gateway';

@Injectable()
export class FinanceJobs {
 constructor(@Inject(FinanceLedger)readonly ledger:FinanceLedger,@Inject(CommerceLifecycle)readonly commerce:CommerceLifecycle,@Inject(FinancialOperations)readonly operations:FinancialOperations,@Inject(PaymentsService)readonly payments:PaymentsService,@Inject(PaystackGateway)readonly gateway:PaystackGateway){}
 // Preview may run the API without the dedicated finance worker.
 private timer?:ReturnType<typeof setInterval>;
 private running=false;
 onModuleInit(){
  if(process.env.FAJI_BACKGROUND_JOBS_ENABLED==='false'||process.env.FAJI_PAYMENT_MODE!=='simulated'||process.env.NODE_ENV==='test'||process.argv[1]?.includes('m5-worker'))return;
  this.timer=setInterval(async()=>{
   if(this.running)return;
   this.running=true;
   try{await this.maintainSimulated();}
   catch{console.error('Simulated booking maintenance failed');}
   finally{this.running=false;}
  },5000);
  this.timer.unref();
 }
 onModuleDestroy(){clearInterval(this.timer);}
 // Extend active leases, including jobs waiting behind a slow provider call.
 // A failed heartbeat never changes ownership. Completion is fenced by lease_id.
 private heartbeat(sql:string,lease:string){
  let busy=false;
  const timer=setInterval(async()=>{
   if(busy)return;
   busy=true;
   try{await this.ledger.pool.query(sql,[lease]);}
   catch{console.error('Finance lease renewal failed');}
   finally{busy=false;}
  },30000);
  timer.unref();
  return ()=>clearInterval(timer);
 }
 async maintainSimulated(){await this.maintain(false);}
 private async maintain(worker:boolean){
  const lease=randomUUID();
  const claim=await this.ledger.pool.query(`
   UPDATE commerce_maintenance SET lease_id=$1,lease_until=now()+interval '2 minutes',
    next_at=now()+interval '5 seconds'
   WHERE singleton AND next_at<=now()+$2*interval '1 second'
    AND (lease_until IS NULL OR lease_until<=now())`,[lease,worker?4:0]);
  // next_at is the five-second fallback clock. Workers may scan once a second.
  // Outbox consumption and per-job claims remain parallel across all workers.
  if(!claim.rowCount){
   if(worker)await this.consume(100);
   return;
  }
  const stop=this.heartbeat("UPDATE commerce_maintenance SET lease_until=now()+interval '2 minutes' WHERE singleton AND lease_id=$1",lease);
  try{
   await this.commerce.expire(100);
   if(worker)await this.consume(100);
   const owned=await this.ledger.pool.query('SELECT 1 FROM commerce_maintenance WHERE singleton AND lease_id=$1 AND lease_until>now()',[lease]);
   if(owned.rowCount)await this.operations.fulfilment(100);
  }finally{
   stop();
   await this.ledger.pool.query(
    'UPDATE commerce_maintenance SET lease_id=NULL,lease_until=NULL WHERE singleton AND lease_id=$1',[lease]);
  }
 }
 async consume(limit=100){
  const c=await this.ledger.pool.connect();try{
   await c.query('BEGIN');const rows=(await c.query(`SELECT o.id,o.event_type,o.payload FROM outbox_events o
    WHERE o.event_type IN ('payment.verified','business.order.fulfilled','business.reservation.completed','business.order.cancelled','business.reservation.cancelled')
    AND NOT EXISTS(SELECT 1 FROM finance_consumed_events f WHERE f.event_id=o.id)
    ORDER BY o.created_at,o.id LIMIT $1 FOR UPDATE OF o SKIP LOCKED`,[limit])).rows;
   let consumed=0;
   for(const event of rows){
    // Another consumer may commit between the SELECT snapshot and row lock.
    // Claim in the same transaction as enqueue so a failure rolls back both.
    const claim=await c.query('INSERT INTO finance_consumed_events(event_id) VALUES($1) ON CONFLICT DO NOTHING',[event.id]);
    if(!claim.rowCount)continue;
    consumed++;
    let payload;try{payload=JSON.parse(event.payload);}catch{payload=null;}
    if(!payload||typeof payload!=='object'){await this.ledger.enqueue(c,'poison',event.id);}
    else if(event.event_type==='payment.verified'&&typeof payload.paymentIntentId==='string')await this.ledger.enqueue(c,'payment',payload.paymentIntentId,30);
    else if(event.event_type.endsWith('.cancelled')&&typeof payload.resourceId==='string')await this.ledger.enqueue(c,'cancellation',event.id);
    else if(!event.event_type.endsWith('.fulfilled')&&!event.event_type.endsWith('.completed'))await this.ledger.enqueue(c,'poison',event.id);
   }
   await c.query('COMMIT');return consumed;
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 }
 async run(kind:string,id:string){
  if(kind==='cancellation'){
   const event=(await this.ledger.pool.query('SELECT event_type,payload FROM outbox_events WHERE id=$1',[id])).rows[0];if(event){const payload=JSON.parse(event.payload);await this.operations.cancelResource(event.event_type.includes('reservation')?'reservation':'order',payload.resourceId);}return {done:true,recurring:false};
  }
  if(kind==='refund')return {done:await this.operations.submitRefund(id),recurring:false};
  if(kind==='payout'){
   const done=await this.operations.submitPayout(id),row=(await this.ledger.pool.query('SELECT state FROM settlement_batches WHERE id=$1',[id])).rows[0];
   return {done,recurring:row?.state==='succeeded'};
  }
  if(kind==='dispute')return {done:await this.operations.reconcileDispute(id),recurring:false};
  if(kind==='payment'){
   const p=(await this.ledger.pool.query('SELECT provider_reference,status,execution_mode FROM payment_intents WHERE id=$1',[id])).rows[0];if(!p)return {done:true,recurring:false};
   if(p.execution_mode==='simulated')return {done:true,recurring:false};
   if(p.status!=='succeeded'){
    const status=await this.gateway.transaction(p.provider_reference);
    if(status.status==='success')await this.payments.recheck('system:m5-reconciler',id);
    else return {done:['failed','abandoned','reversed'].includes(status.status),recurring:false};
   }
   return {done:await this.operations.reconcilePayment(id),recurring:true};
  }throw new Error('Unsupported finance job');
 }
 async tick(limit=10){
  await this.maintain(true);
  await this.ledger.pool.query("UPDATE finance_jobs SET state='dead',lease_id=NULL,lease_until=NULL,last_error='LEASE_RETRY_EXHAUSTED' WHERE state='running' AND lease_until<now() AND attempts>=8");
  const lease=randomUUID();
  const rows=(await this.ledger.pool.query(`UPDATE finance_jobs j SET state='running',attempts=j.attempts+1,lease_id=$2,lease_until=now()+interval '2 minutes'
   FROM (SELECT id FROM finance_jobs WHERE attempts<8 AND ((state='queued' AND next_at<=now()) OR (state='running' AND lease_until<now()))
    ORDER BY next_at,id LIMIT $1 FOR UPDATE SKIP LOCKED) ready WHERE j.id=ready.id RETURNING j.*`,[limit,lease])).rows;
  if(!rows.length)return 0;
  const stop=this.heartbeat("UPDATE finance_jobs SET lease_until=now()+interval '2 minutes' WHERE state='running' AND lease_id=$1",lease);
  try{
   for(const job of rows)await this.processJob(job,lease);
   return rows.length;
  }finally{stop();}
 }
 private async processJob(job:{id:string;kind:string;resource_id:string},lease:string){
   const renewed=await this.ledger.pool.query("UPDATE finance_jobs SET lease_until=now()+interval '2 minutes' WHERE id=$1 AND lease_id=$2 AND state='running' RETURNING id",[job.id,lease]);
   if(!renewed.rowCount)return; // Another worker recovered an expired lease before this row was reached.
   try{
    const result=await this.run(job.kind,job.resource_id);
    const interval=Math.min(86400,Math.max(30,Number(process.env.FINANCE_RECONCILE_INTERVAL_SECONDS)||900));
    await this.ledger.pool.query(`UPDATE finance_jobs SET state=$3,attempts=0,next_at=now()+$4*interval '1 second',lease_id=NULL,lease_until=NULL,last_error=NULL
     WHERE id=$1 AND lease_id=$2 AND state='running'`,[job.id,lease,result.done&&!result.recurring?'done':'queued',result.recurring?interval:60]);
   }catch(error){
    const code=error instanceof Error?error.name.slice(0,80):'UNKNOWN_ERROR';
    await this.ledger.pool.query(`UPDATE finance_jobs SET state=CASE WHEN attempts>=8 THEN 'dead' ELSE 'queued' END,
     next_at=now()+LEAST(300,power(2,attempts)::int)*interval '1 second',lease_id=NULL,lease_until=NULL,last_error=$3 WHERE id=$1 AND lease_id=$2 AND state='running'`,[job.id,lease,code]);
   }
 }
}
