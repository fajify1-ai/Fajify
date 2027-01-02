import {admissionsPage,readEventAdmissions} from './event-admissions';
import {merchantEventLink,saveEventLink,resolvePublicEventLink} from './ticket-event-link';
import {recordMerchantActivity} from '../business/merchant-activity';
import {requireBusinessSalesOpen} from '../business/business-sales-pause';
import {cancellationSplit,settleCancellation,resumeMissedPayment} from './cancellation';
import {requireArrival} from '../business/arrival';
import {requireDoorAdmission} from './event-door-staff';
import {randomUUID} from 'node:crypto';
import {BadRequestException,ConflictException,ForbiddenException,Inject,Injectable,NotFoundException} from '@nestjs/common';
import type {PoolClient} from 'pg';
import {CustomerService} from '../customer/customer.service';
import type {VerifiedIdentity} from '../auth/identity.types';
import {FinanceLedger,minor,type FinanceIntent} from './finance-ledger.service';
import {requireSimulatedPayments,SIMULATED_PAYMENT_ENVIRONMENT} from './payment-mode';
import {parseTicketToken,ticketKey,ticketNonce,ticketToken} from './ticket-token';
import {changeClassStock,configureClass,createPromo,customerTicketEvent,holdTicketFields,listClasses,listPromos,merchantBranch,merchantEvent,normalPromo,publicClasses,ticketPrice,ticketQuoteView,togglePromo,type TicketClassInput,type TicketPromoInput,type TicketQuoteInput,type TicketPrice,type TicketSelection} from './ticket-commerce';
import {purchaseFeeKind,simulatedIntentFeeKind,simulatedPurchasePolicy} from './fee-defaults';

export type HoldInput=TicketSelection&{kind:'reservation'|'ticket';sourceId:string;quantity:number;guestName:string;requestKey:string;expectedAmountMinor?:string;planId?:string;planRevision?:number};
@Injectable()
export class CommerceLifecycle {
 constructor(@Inject(FinanceLedger)readonly ledger:FinanceLedger,@Inject(CustomerService)readonly customers:CustomerService){}
 async hold(who:VerifiedIdentity,input:HoldInput){
  if(!input.guestName.trim())throw new BadRequestException('Guest name is required');
  if(input.kind!=='ticket'&&(input.ticketClassId!==undefined||input.promoCode!==undefined))throw new BadRequestException('Ticket pricing applies only to tickets');
  const promoCode=normalPromo(input.promoCode);
  const environment=SIMULATED_PAYMENT_ENVIRONMENT;const key=input.kind==='ticket'?ticketKey().keyId:null;
  return this.customers.withAccountTransaction(who,async c=>{
   const prior=(await c.query('SELECT h.*,p.amount_minor::text,p.currency FROM paid_holds h JOIN payment_intents p ON p.id=h.intent_id WHERE h.customer_subject=$1 AND h.request_key=$2',[who.subject,input.requestKey])).rows[0];
   if(prior){
    if(prior.kind!==input.kind||prior.quantity!==input.quantity||prior.guest_name!==input.guestName.trim()||(prior.availability_id??prior.catalogue_id)!==input.sourceId.toLowerCase()||(input.expectedAmountMinor!==undefined&&prior.amount_minor!==input.expectedAmountMinor)||(prior.ticket_class_id??null)!==(input.ticketClassId?.toLowerCase()??null)||(prior.ticket_promo_code??null)!==promoCode)
     throw new ConflictException('Hold retry key conflict');
    if(input.planId){
     const link=(await c.query<{plan_id:string;plan_revision:number}>('SELECT plan_id,plan_revision FROM customer_plan_hold_links WHERE hold_id=$1',[prior.id])).rows[0];
     if(!link||link.plan_id!==input.planId.toLowerCase()||link.plan_revision!==input.planRevision)
      throw new ConflictException('Hold retry key belongs to another plan or revision');
    }
    return this.holdProjection(prior);
   }
   if(input.planId){
    const planning=await c.query<{revision:number;status:string;guests:number}>(`
     SELECT revision,status,guests FROM customer_plans
     WHERE id=$1 AND customer_subject=$2 FOR SHARE`,[input.planId,who.subject]);
    if(!planning.rowCount||planning.rows[0].status!=='draft'||planning.rows[0].revision!==input.planRevision||
       planning.rows[0].guests!==input.quantity)
     throw new ConflictException('Planning revision or group size changed before capacity lock');
   }
   let source;
   if(input.kind==='reservation')source=(await c.query('SELECT catalogue_id,business_id,branch_id FROM business_availability WHERE id=$1',[input.sourceId])).rows[0];
   else source=(await c.query('SELECT id AS catalogue_id,business_id,branch_id FROM business_catalogue WHERE id=$1',[input.sourceId])).rows[0];
   if(!source)throw new NotFoundException('Offering unavailable');await this.ledger.lock(c,source.business_id);
   await requireBusinessSalesOpen(c,source.business_id);
   await this.ledger.environment(c,environment);
   const eligible=await c.query("SELECT 1 FROM business_branches b JOIN active_businesses m ON m.id=b.business_id WHERE b.id=$1 AND b.business_id=$2 AND b.active AND m.status='approved' FOR SHARE OF b,m",[source.branch_id,source.business_id]);
   if(!eligible.rowCount)throw new ConflictException('Merchant unavailable');
   const item=(await c.query('SELECT *,price_minor::text FROM business_catalogue WHERE id=$1 AND id IN (SELECT id FROM customer_catalogue) AND active AND published FOR SHARE',[source.catalogue_id])).rows[0];
   if(!item||item.currency!=='NGN'||(input.kind==='ticket'?item.kind!=='event':!['service','package'].includes(item.kind)))throw new ConflictException('Paid offering unavailable');
   let multiplier=BigInt(input.quantity);
   let packageComponents:{catalogueId:string;quantity:number}[]=[];
   if(item.kind==='package'){
    const configured=(await c.query<{pricing_model:string;min_guests:number;max_guests:number}>(
     'SELECT pricing_model,min_guests,max_guests FROM business_public_packages WHERE catalogue_id=$1',[source.catalogue_id])).rows[0];
    if(!configured||input.quantity<configured.min_guests||input.quantity>configured.max_guests)throw new ConflictException('Package group size unavailable');
    multiplier=configured.pricing_model==='per_group'?1n:BigInt(input.quantity);
    const componentRows=await c.query<{catalogue_id:string;quantity:number;kind:string;active:boolean;published:boolean;currency:string}>(
     `SELECT component.id AS catalogue_id,pc.quantity,component.kind,component.active,(component.published AND component.id IN (SELECT id FROM customer_catalogue)) AS published,component.currency
      FROM business_package_components pc
      JOIN business_catalogue component ON component.id=pc.component_id AND component.business_id=pc.business_id AND component.branch_id=pc.branch_id
      WHERE pc.package_id=$1 AND pc.business_id=$2 AND pc.branch_id=$3 ORDER BY component.id FOR SHARE OF component`,
     [source.catalogue_id,source.business_id,source.branch_id]);
    if(!componentRows.rowCount||componentRows.rows.some(row=>!row.active||!row.published||row.kind==='package'||row.currency!==item.currency))
     throw new ConflictException('Package component unavailable');
    packageComponents=componentRows.rows.map(row=>({catalogueId:row.catalogue_id,quantity:row.quantity*(configured.pricing_model==='per_guest'?input.quantity:1)}));
    if(packageComponents.some(row=>!Number.isSafeInteger(row.quantity)||row.quantity<1||row.quantity>100000))
     throw new ConflictException('Package component quantity unavailable');
   }
   let unit=item.price_minor;
   if(item.kind==='service'){
    if(input.quantity<item.min_party||input.quantity>item.max_party)throw new ConflictException('Choose a group within the reservation limits');
    const slot=(await c.query('SELECT seating_price(catalogue_id,starts_at)::text AS price FROM business_availability WHERE id=$1 AND active FOR UPDATE',[input.sourceId])).rows[0];
    if(!slot)throw new ConflictException('Seating unavailable');
    unit=slot.price;
   }
   const ticket:TicketPrice|null=input.kind==='ticket'?await ticketPrice(c,source,who.subject,unit,input):null;
   const amount=minor(ticket?.amountMinor??(BigInt(unit)*multiplier).toString()),policy=await simulatedPurchasePolicy(c,this.ledger,source.business_id,purchaseFeeKind(input.kind,item.kind));
   if(input.expectedAmountMinor!==undefined&&amount.toString()!==input.expectedAmountMinor)
    throw new ConflictException('Price changed. Refresh availability before booking.');
   const componentSlots:{id:string;quantity:number}[]=[];
   if(input.kind==='reservation'){
    const updated=await c.query("UPDATE business_availability SET reserved=reserved+$2 WHERE id=$1 AND active AND starts_at>now()+$3*interval '1 minute' AND reserved+$2<=capacity RETURNING id",[input.sourceId,input.quantity,policy.hold_minutes]);
    if(!updated.rowCount)throw new ConflictException('Slot unavailable');
    if(packageComponents.length){
     const parent=(await c.query<{starts_at:Date}>('SELECT starts_at FROM business_availability WHERE id=$1',[input.sourceId])).rows[0];
     for(const line of packageComponents){
      const selected=await c.query<{id:string}>(`
       SELECT a.id FROM business_availability a JOIN business_catalogue i ON i.id=a.catalogue_id
       WHERE a.catalogue_id=$1 AND a.business_id=$2 AND a.branch_id=$3
       AND a.starts_at=$4::timestamptz AND a.active AND a.starts_at>now()
       AND i.active AND i.published AND a.capacity-a.reserved>=$5
       ORDER BY a.id LIMIT 1 FOR UPDATE OF a`,[line.catalogueId,source.business_id,source.branch_id,parent.starts_at,line.quantity]);
      if(!selected.rowCount)throw new ConflictException('Package component slot unavailable');
      const taken=await c.query('UPDATE business_availability SET reserved=reserved+$2 WHERE id=$1 AND reserved+$2<=capacity RETURNING id',[selected.rows[0].id,line.quantity]);
      if(!taken.rowCount)throw new ConflictException('Package component capacity exhausted');
      componentSlots.push({id:selected.rows[0].id,quantity:line.quantity});
     }
    }
   }else{
    const event=await c.query("SELECT 1 FROM business_event_config WHERE catalogue_id=$1 AND starts_at>clock_timestamp()+$2*interval '1 minute' FOR SHARE",[source.catalogue_id,policy.hold_minutes]);
    if(!event.rowCount)throw new ConflictException('Event unavailable');
    await changeClassStock(c,ticket?.ticketClassId,source.catalogue_id,input.quantity,'hold');
    if(!(await c.query('UPDATE ticket_inventory SET held=held+$2 WHERE catalogue_id=$1 AND held+issued+$2<=capacity RETURNING catalogue_id',[source.catalogue_id,input.quantity])).rowCount)throw new ConflictException('Tickets exhausted');
   }
   const intent=randomUUID(),id=randomUUID();
   await c.query(`INSERT INTO payment_intents(id,customer_subject,business_id,request_key,provider,provider_reference,environment,amount_minor,currency,execution_mode)
    VALUES($1,$2,$3,$4,'simulation',$5,$6,$7,'NGN','simulated')`,[intent,who.subject,source.business_id,'hold-'+id,'faji-'+randomUUID(),environment,amount.toString()]);
   const p:FinanceIntent={id:intent,customer_subject:who.subject,business_id:source.business_id,amount_minor:amount.toString(),currency:'NGN',environment,provider_reference:'',status:'pending'};
   await this.ledger.terms(c,p,policy.id);
   const hold=(await c.query(`INSERT INTO paid_holds(id,intent_id,customer_subject,business_id,branch_id,catalogue_id,kind,availability_id,quantity,guest_name,request_key,expires_at,key_id,
    ticket_class_id,ticket_class_name,ticket_promo_id,ticket_promo_code,ticket_unit_price_minor,ticket_subtotal_minor,ticket_discount_minor)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,clock_timestamp()+$12*interval '1 minute',$13,$14,$15,$16,$17,$18,$19,$20) RETURNING *`,[id,intent,who.subject,source.business_id,source.branch_id,source.catalogue_id,input.kind,input.kind==='reservation'?input.sourceId:null,input.quantity,input.guestName.trim(),input.requestKey,policy.hold_minutes,key,ticket?.ticketClassId??null,ticket?.ticketClassName??null,ticket?.promoId??null,ticket?.promoCode??null,ticket?.unitMinor??null,ticket?.subtotalMinor??null,ticket?.discountMinor??null])).rows[0];
   for(const line of componentSlots)await c.query('INSERT INTO package_component_holds(hold_id,availability_id,quantity) VALUES($1,$2,$3)',[id,line.id,line.quantity]);
   if(input.planId)await c.query('INSERT INTO customer_plan_hold_links(hold_id,plan_id,customer_subject,plan_revision) VALUES($1,$2,$3,$4)',[id,input.planId,who.subject,input.planRevision]);
   await this.ledger.event(c,'hold',id,'created',who.subject);return this.holdProjection({...hold,amount_minor:amount.toString(),currency:'NGN'});
  });
 }
 holdProjection(h:any){
  const split=h.amount_minor&&h.cancellation_bps!=null?cancellationSplit(BigInt(h.amount_minor),h,h.reservation_status==='missed_order'):null;
  return {...holdTicketFields(h),cancellationCutoffMinutes:h.cancellation_cutoff_minutes,hasRedeemedTicket:h.has_redeemed_ticket,
   penaltyMinor:split?String(BigInt(h.amount_minor)-BigInt(h.returned_minor??split.refund)):undefined,
   refundMinor:split?String(h.returned_minor??split.refund):undefined,businessPenaltyMinor:split?String(h.penalty_business??split.business):undefined,
   cancellationKind:h.cancellation_kind??undefined,id:h.id,branchName:h.branch_name,offeringName:h.offering_name,startsAt:h.starts_at,endsAt:h.ends_at,reservationStatus:h.reservation_status,paymentIntentId:h.intent_id,kind:h.kind,status:h.status,quantity:h.quantity,expiresAt:h.expires_at,reservationId:h.reservation_id,businessId:h.business_id,branchId:h.branch_id,catalogueId:h.catalogue_id,availabilityId:h.current_slot??h.availability_id,guestName:h.guest_name,createdAt:h.created_at,amountMinor:h.amount_minor,currency:h.currency};}
 async holds(subject:string,limit:number,offset:number){return (await this.ledger.pool.query(`SELECT h.*,p.amount_minor::text,p.currency,b.name AS branch_name,i.name AS offering_name,
   r.availability_id AS current_slot,coalesce(a.starts_at,e.starts_at) AS starts_at,coalesce(a.ends_at,e.ends_at) AS ends_at,r.status AS reservation_status,
   f.cancellation_cutoff_minutes,EXISTS(SELECT 1 FROM issued_tickets it WHERE it.hold_id=h.id AND it.state='redeemed') AS has_redeemed_ticket,
   f.cancellation_bps,f.missed_platform_bps,f.missed_business_bps,t.cancellation_kind,t.returned_minor,t.penalty_business
   FROM paid_holds h JOIN payment_intents p ON p.id=h.intent_id
   JOIN business_branches b ON b.id=h.branch_id JOIN business_catalogue i ON i.id=h.catalogue_id
   JOIN payment_terms t ON t.intent_id=h.intent_id JOIN finance_policies f ON f.id=t.policy_id
   LEFT JOIN business_event_config e ON e.catalogue_id=h.catalogue_id AND h.kind='ticket'
   LEFT JOIN business_reservations r ON r.id=h.reservation_id AND r.customer_subject=h.customer_subject
   LEFT JOIN business_availability a ON a.id=coalesce(r.availability_id,h.availability_id)
   WHERE h.customer_subject=$1 ORDER BY h.created_at DESC,h.id DESC LIMIT $2 OFFSET $3`,[subject,limit,offset])).rows.map(h=>this.holdProjection(h));}
 async releaseHold(c:PoolClient,h:any,status:'expired'|'cancelled'|'late'){
  if(h.status!=='held')return;
  if(h.kind==='ticket'){
   await changeClassStock(c,h.ticket_class_id,h.catalogue_id,h.quantity,'release');
   if((await c.query('UPDATE ticket_inventory SET held=held-$2 WHERE catalogue_id=$1 AND held>=$2 RETURNING catalogue_id',[h.catalogue_id,h.quantity])).rowCount!==1)throw new ConflictException('Ticket inventory release failed');
  }
  else await c.query('UPDATE business_availability SET reserved=reserved-$2 WHERE id=$1',[h.availability_id,h.quantity]);
  const components=await c.query<{availability_id:string;quantity:number}>(`
   SELECT availability_id,quantity FROM package_component_holds
   WHERE hold_id=$1 AND released_at IS NULL ORDER BY availability_id FOR UPDATE`,[h.id]);
  for(const line of components.rows){
   const result=await c.query('UPDATE business_availability SET reserved=reserved-$2 WHERE id=$1 AND reserved>=$2 RETURNING id',[line.availability_id,line.quantity]);
   if(!result.rowCount)throw new ConflictException('Package component release failed');
  }
  await c.query('UPDATE package_component_holds SET released_at=now() WHERE hold_id=$1 AND released_at IS NULL',[h.id]);
  await c.query('UPDATE paid_holds SET status=$2 WHERE id=$1',[h.id,status]);
 }
 async validatePurchase(c:PoolClient,p:FinanceIntent){
  const rideLink=(await c.query('SELECT ride_id FROM ride_payment_links WHERE intent_id=$1',[p.id])).rows[0];
  if(rideLink){
   const ride=(await c.query(`SELECT r.status,r.customer_subject,f.payment_intent_id,f.gross_minor::text
     FROM ride_requests r JOIN ride_fares f ON f.ride_id=r.id WHERE r.id=$1 FOR UPDATE OF r,f`,[rideLink.ride_id])).rows[0];
   if(!ride||ride.status!=='completed'||ride.customer_subject!==p.customer_subject||
     ride.payment_intent_id!==p.id||ride.gross_minor!==p.amount_minor)
     throw new ConflictException('Ride is not payable');
   return;
  }
  const linked=(await c.query('SELECT order_id FROM finance_order_links WHERE intent_id=$1',[p.id])).rows[0];
  if(linked){const current=(await c.query('SELECT coalesce(n.intent_id,l.intent_id) AS intent_id FROM payment_order_links l LEFT JOIN payment_order_current n ON n.order_id=l.order_id WHERE l.order_id=$1',[linked.order_id])).rows[0];if(!current||current.intent_id!==p.id)throw new ConflictException('Payment attempt was superseded or is not the current order attempt');}
  if(linked){const order=(await c.query('SELECT status,business_id,branch_id FROM business_orders WHERE id=$1 FOR UPDATE',[linked.order_id])).rows[0];if(!order||order.status!=='placed')throw new ConflictException('Order no longer payable');
   await requireBusinessSalesOpen(c,order.business_id);
   if(!(await c.query("SELECT 1 FROM business_branches b JOIN active_businesses m ON m.id=b.business_id WHERE b.id=$1 AND b.active AND m.status='approved' FOR SHARE OF b,m",[order.branch_id])).rowCount)throw new ConflictException('Merchant unavailable');return;
  }
  const h=(await c.query('SELECT *,expires_at>clock_timestamp() AS unexpired FROM paid_holds WHERE intent_id=$1 FOR UPDATE',[p.id])).rows[0];
  if(!h||h.status!=='held'||!h.unexpired)throw new ConflictException('Payment hold expired');
  await requireBusinessSalesOpen(c,h.business_id);
  if(!(await c.query("SELECT 1 FROM business_branches b JOIN active_businesses m ON m.id=b.business_id JOIN business_catalogue i ON i.branch_id=b.id WHERE i.id=$1 AND i.active AND i.published AND b.active AND m.status='approved' FOR SHARE OF b,m,i",[h.catalogue_id])).rowCount)throw new ConflictException('Offering unavailable');
  const packageOffer=await c.query<{price_minor:string;pricing_model:string;min_guests:number;max_guests:number}>(`
   SELECT i.price_minor::text,p.pricing_model,p.min_guests,p.max_guests
   FROM business_catalogue i JOIN business_public_packages p ON p.catalogue_id=i.id
   WHERE i.id=$1 AND i.kind='package' AND i.active AND i.published FOR SHARE OF i,p`,[h.catalogue_id]);
  if(packageOffer.rowCount){
   const pkg=packageOffer.rows[0],calculated=BigInt(pkg.price_minor)*(pkg.pricing_model==='per_group'?1n:BigInt(h.quantity));
   if(h.quantity<pkg.min_guests||h.quantity>pkg.max_guests||calculated.toString()!==p.amount_minor)
    throw new ConflictException('Package price or group configuration changed');
   const components=await c.query<{availability_id:string}>(`
    SELECT availability_id FROM package_component_holds WHERE hold_id=$1 AND released_at IS NULL`,[h.id]);
   const invalid=await c.query(`
    SELECT 1 FROM business_package_components pc
    LEFT JOIN business_catalogue i ON i.id=pc.component_id AND i.business_id=pc.business_id AND i.branch_id=pc.branch_id
    WHERE pc.package_id=$1 AND (i.id IS NULL OR NOT i.active OR NOT i.published OR i.kind='package')`,[h.catalogue_id]);
   const configured=await c.query<{n:number}>('SELECT count(*)::int AS n FROM business_package_components WHERE package_id=$1',[h.catalogue_id]);
   const mismatch=await c.query(`
    SELECT 1 FROM business_package_components pc
    WHERE pc.package_id=$2 AND NOT EXISTS (
     SELECT 1 FROM package_component_holds ph
     JOIN business_availability a ON a.id=ph.availability_id
     JOIN business_availability base ON base.id=$3
     JOIN business_catalogue i ON i.id=a.catalogue_id
     WHERE ph.hold_id=$1 AND ph.released_at IS NULL AND i.id=pc.component_id
     AND a.active AND a.starts_at=base.starts_at
     AND i.active AND i.published AND i.currency='NGN'
     AND ph.quantity::bigint=pc.quantity::bigint * CASE WHEN $4::text='per_guest' THEN $5::bigint ELSE 1::bigint END
    )`,[h.id,h.catalogue_id,h.availability_id,pkg.pricing_model,h.quantity]);
   if(!components.rowCount||components.rowCount!==configured.rows[0].n||invalid.rowCount||mismatch.rowCount)
    throw new ConflictException('Package composition unavailable');
  }
  if(h.kind==='ticket'){
   if(h.ticket_subtotal_minor!==null&&h.ticket_subtotal_minor!==undefined&&BigInt(h.ticket_subtotal_minor)-BigInt(h.ticket_discount_minor)!==BigInt(p.amount_minor))throw new ConflictException('Ticket pricing snapshot changed');
   // Promo/class changes never re-price or invalidate an otherwise eligible acquired hold.
   ticketKey(h.key_id);if(!(await c.query('SELECT 1 FROM business_event_config WHERE catalogue_id=$1 AND starts_at>now() FOR SHARE',[h.catalogue_id])).rowCount)throw new ConflictException('Event has started');}
  else if(!(await c.query('SELECT 1 FROM business_availability WHERE id=$1 AND active AND starts_at>now() FOR UPDATE',[h.availability_id])).rowCount)throw new ConflictException('Slot no longer available');
 }
 async checkout(who:VerifiedIdentity,id:string){
  requireSimulatedPayments();
  const known=(await this.ledger.pool.query('SELECT business_id FROM payment_intents WHERE id=$1 AND customer_subject=$2',[id,who.subject])).rows[0];if(!known)throw new NotFoundException('Payment not found');
  const selected=await this.customers.withAccountTransaction(who,async c=>{
   await this.ledger.lock(c,known.business_id);
   const p=(await c.query<FinanceIntent & {execution_mode:string}>('SELECT *,amount_minor::text FROM payment_intents WHERE id=$1 AND customer_subject=$2 FOR UPDATE',[id,who.subject])).rows[0];
   if(p.execution_mode!=='simulated')throw new ConflictException('Legacy payment cannot use simulated checkout');
   if(p.status==='failed'||p.status==='cancelled')throw new ConflictException('Payment is terminal; create a new payment attempt');
   await this.ledger.environment(c,p.environment);
   if(p.status==='succeeded')return {paid:true,p};
   await this.validatePurchase(c,p);
   if(!(await c.query('SELECT 1 FROM payment_terms WHERE intent_id=$1',[p.id])).rowCount){
    const policy=await simulatedPurchasePolicy(c,this.ledger,p.business_id,await simulatedIntentFeeKind(c,p.id));
    await this.ledger.terms(c,p,policy.id);
   }
   const previous=await c.query('SELECT state FROM checkout_sessions WHERE intent_id=$1',[id]);
   // Only verified account contacts may receive a receipt. Rebind old pending
   // sessions too, since their email may have been entered in a legacy client.
   await c.query(`INSERT INTO checkout_sessions(intent_id,email,state)
    VALUES($1,(SELECT lower(trim(email)) FROM auth_user WHERE id=$2 AND account_type='customer'
      AND email_verified AND length(trim(email)) BETWEEN 3 AND 254),'simulated')
    ON CONFLICT(intent_id) DO UPDATE SET email=excluded.email
    WHERE checkout_sessions.state='simulated' AND checkout_sessions.email IS DISTINCT FROM excluded.email`,[id,who.subject]);
   if(previous.rowCount)return {p};
   await this.ledger.event(c,'checkout',id,'simulation_pending',who.subject);return {p};
  });
  if(selected.paid)return {paymentIntentId:id,state:'succeeded',status:'succeeded',mode:'simulated',checkoutEnabled:false};
  return {paymentIntentId:id,state:'pending',status:'pending',mode:'simulated',checkoutEnabled:false};
 }
 async initializeSelected(p:FinanceIntent,email:string,callback:string,actor:string){
  void p;void email;void callback;void actor;
  throw new ConflictException('External checkout is disabled; use the simulated payment lifecycle');
 }
 async captured(c:PoolClient,p:FinanceIntent){
  const terms=(await c.query('SELECT * FROM payment_terms WHERE intent_id=$1',[p.id])).rows[0];
  const link=(await c.query('SELECT order_id FROM finance_order_links WHERE intent_id=$1',[p.id])).rows[0];
  const h=(await c.query('SELECT *,expires_at>clock_timestamp() AS unexpired FROM paid_holds WHERE intent_id=$1 FOR UPDATE',[p.id])).rows[0];
  const rideLink=(await c.query('SELECT ride_id FROM ride_payment_links WHERE intent_id=$1',[p.id])).rows[0];
  if(!terms&&!h&&!link&&!rideLink)return; // Historical/operator fixture capture has no purchasable resource.
  try{await this.ledger.terms(c,p);}catch{await this.ledger.fullRefund(c,p,'Payment lacks an approved financial policy');return;}
  let eligible=true;
  try{await this.validatePurchase(c,p);}catch{eligible=false;}
  const customer=(await c.query('SELECT a.suspended,p.suspended AS profile_suspended FROM account_access a JOIN user_profiles p USING(identity_subject) WHERE a.identity_subject=$1',[p.customer_subject])).rows[0];
  if(!customer||customer.suspended||customer.profile_suspended)eligible=false;
  if(!eligible){if(h)await this.releaseHold(c,h,'late');await this.ledger.fullRefund(c,p,'Payment received after purchase eligibility ended');await this.ledger.event(c,'payment',p.id,'late_payment_refund_required','system:m5');return;}
  if(h?.kind==='reservation'){
   const r=(await c.query(`INSERT INTO business_reservations(business_id,branch_id,availability_id,customer_subject,guests,guest_name)
    VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,[h.business_id,h.branch_id,h.availability_id,h.customer_subject,h.quantity,h.guest_name])).rows[0];
   await c.query("UPDATE paid_holds SET status='confirmed',reservation_id=$2 WHERE id=$1",[h.id,r.id]);
   await c.query("INSERT INTO outbox_events(event_type,payload) VALUES('business.reservation.confirmed',$1)",[JSON.stringify({businessId:h.business_id,resourceId:r.id,paymentIntentId:p.id})]);
  }else if(h?.kind==='ticket'){
   ticketKey(h.key_id);await changeClassStock(c,h.ticket_class_id,h.catalogue_id,h.quantity,'capture');
   if((await c.query('UPDATE ticket_inventory SET held=held-$2,issued=issued+$2 WHERE catalogue_id=$1 AND held>=$2 RETURNING catalogue_id',[h.catalogue_id,h.quantity])).rowCount!==1)throw new ConflictException('Ticket inventory capture failed');
   for(let n=1;n<=h.quantity;n++)await c.query('INSERT INTO issued_tickets(hold_id,ordinal,nonce,key_id) VALUES($1,$2,$3,$4) ON CONFLICT(hold_id,ordinal) DO NOTHING',[h.id,n,ticketNonce(),h.key_id]);
   await c.query("UPDATE paid_holds SET status='confirmed',ticket_promo_consumed_at=CASE WHEN ticket_promo_id IS NULL THEN NULL ELSE clock_timestamp() END WHERE id=$1",[h.id]);
   await c.query(`INSERT INTO merchant_notification_events(id,business_id,kind,title,description,created_at)
    SELECT 'ticket-'||$1::uuid||'-purchased',$2,'ticket_purchase','Event ticket purchase confirmed',
     concat($3::int, CASE WHEN $3::int=1 THEN ' ticket · ' ELSE ' tickets · ' END, name),now()
    FROM business_catalogue WHERE id=$4 AND business_id=$2
    ON CONFLICT(id) DO NOTHING`,[h.id,h.business_id,h.quantity,h.catalogue_id]);
   await c.query("INSERT INTO outbox_events(event_type,payload) VALUES('tickets.issued',$1)",[JSON.stringify({holdId:h.id,paymentIntentId:p.id})]);
  }else if(rideLink){
   const changed=await c.query("UPDATE ride_fares SET payment_state='verified',settlement_state='eligible',verified_at=now() WHERE ride_id=$1 AND payment_intent_id=$2 AND payment_state='unpaid' RETURNING ride_id",[rideLink.ride_id,p.id]);
   if(changed.rowCount!==1)throw new ConflictException('Ride capture replay conflict');
   const fare=(await c.query('SELECT gross_minor::text FROM ride_fares WHERE ride_id=$1',[rideLink.ride_id])).rows[0];
   await c.query("INSERT INTO ride_financial_events(ride_id,actor_subject,event_type,amount_minor,idempotency_key) VALUES($1,$2,'capture_verified',$3,$4) ON CONFLICT(idempotency_key) DO NOTHING",[rideLink.ride_id,'system:m5',fare.gross_minor,'ride:'+rideLink.ride_id+':capture_verified']);
   await c.query("INSERT INTO outbox_events(event_type,payload) VALUES('ride.payment.verified',$1)",[JSON.stringify({rideId:rideLink.ride_id,paymentIntentId:p.id})]);
  }else await c.query("INSERT INTO outbox_events(event_type,payload) VALUES('business.order.paid',$1)",[JSON.stringify({businessId:p.business_id,resourceId:link.order_id,paymentIntentId:p.id})]);
  await c.query("UPDATE payment_terms SET resolution='confirmed' WHERE intent_id=$1",[p.id]);
  await this.ledger.allocate(c,p);await this.ledger.event(c,'payment',p.id,'purchase_confirmed','system:m5');
 }
 async retryInitialization(actor:string,id:string){
  void actor;void id;
  throw new ConflictException('External checkout retry is disabled; create an explicit simulated payment attempt');
 }
 async retryOrder(who:VerifiedIdentity,orderId:string,previousId:string,key:string){
  const prior=(await this.ledger.pool.query(`SELECT p.id,p.amount_minor::text,p.currency,p.status,a.order_id,a.previous_intent_id FROM payment_intents p JOIN payment_order_attempts a ON a.intent_id=p.id WHERE p.customer_subject=$1 AND p.request_key=$2`,[who.subject,key])).rows[0];
  if(prior){if(prior.order_id!==orderId.toLowerCase()||prior.previous_intent_id!==previousId.toLowerCase())throw new ConflictException('Retry key conflict');return {paymentIntentId:prior.id,orderId:prior.order_id,amountMinor:prior.amount_minor,currency:prior.currency,status:prior.status,checkoutEnabled:false};}
  const old=(await this.ledger.pool.query<FinanceIntent & {execution_mode:string}>('SELECT *,amount_minor::text FROM payment_intents WHERE id=$1 AND customer_subject=$2',[previousId,who.subject])).rows[0];if(!old)throw new NotFoundException('Payment not found');
  if(old.execution_mode!=='simulated'||!['failed','cancelled'].includes(old.status))
   throw new ConflictException('Only a terminal simulated payment can be retried');
  return this.customers.withAccountTransaction(who,async c=>{
   await this.ledger.lock(c,old.business_id);
   const replay=(await c.query('SELECT p.id,a.order_id,a.previous_intent_id FROM payment_intents p LEFT JOIN payment_order_attempts a ON a.intent_id=p.id WHERE p.customer_subject=$1 AND p.request_key=$2',[who.subject,key])).rows[0];
   if(replay){if(replay.order_id!==orderId.toLowerCase()||replay.previous_intent_id!==previousId.toLowerCase())throw new ConflictException('Retry key conflict');return {paymentIntentId:replay.id,orderId:replay.order_id,amountMinor:old.amount_minor,currency:old.currency,status:'pending',checkoutEnabled:false};}
   const current=(await c.query('SELECT coalesce(n.intent_id,l.intent_id) AS id FROM payment_order_links l LEFT JOIN payment_order_current n ON n.order_id=l.order_id WHERE l.order_id=$1',[orderId])).rows[0];
   if(current?.id!==previousId.toLowerCase())throw new ConflictException('Previous payment is not the current order attempt');
   const locked=(await c.query<FinanceIntent & {execution_mode:string}>('SELECT *,amount_minor::text FROM payment_intents WHERE id=$1 FOR UPDATE',[previousId])).rows[0];
   if(locked.status!==old.status||locked.execution_mode!=='simulated')throw new ConflictException('Previous payment state changed');
   await this.validatePurchase(c,locked);const id=randomUUID();
   await c.query("INSERT INTO payment_intents(id,customer_subject,business_id,request_key,provider,provider_reference,environment,amount_minor,currency,execution_mode) VALUES($1,$2,$3,$4,'simulation',$5,$6,$7,$8,'simulated')",[id,who.subject,old.business_id,key,'faji-'+randomUUID(),SIMULATED_PAYMENT_ENVIRONMENT,old.amount_minor,old.currency]);
   await c.query('INSERT INTO payment_order_attempts(intent_id,order_id,previous_intent_id) VALUES($1,$2,$3)',[id,orderId,previousId]);
   await c.query('INSERT INTO payment_order_current(order_id,intent_id) VALUES($1,$2) ON CONFLICT(order_id) DO UPDATE SET intent_id=EXCLUDED.intent_id',[orderId,id]);
   const previousTerms=(await c.query('SELECT policy_id FROM payment_terms WHERE intent_id=$1',[previousId])).rows[0];
   const retryPolicy=previousTerms?.policy_id??(await simulatedPurchasePolicy(c,this.ledger,old.business_id,'order')).id;
   await this.ledger.terms(c,{...locked,id},retryPolicy);await this.ledger.event(c,'payment',id,'explicit_failed_attempt_retry',who.subject);
   return {paymentIntentId:id,orderId:orderId.toLowerCase(),amountMinor:old.amount_minor,currency:old.currency,status:'pending',checkoutEnabled:false};
  });
 }
 async reschedule(who:VerifiedIdentity,id:string,target:string){
  const known=(await this.ledger.pool.query('SELECT business_id FROM paid_holds WHERE id=$1 AND customer_subject=$2',[id,who.subject])).rows[0];
  if(!known)throw new NotFoundException('Booking unavailable');
  return this.customers.withAccountTransaction(who,async c=>{
   await this.ledger.lock(c,known.business_id);
   const row=(await c.query(`SELECT h.intent_id,r.id,r.status,r.availability_id,r.guests,h.catalogue_id,h.business_id,h.branch_id,p.amount_minor::text,
    i.kind,pk.pricing_model,f.cancellation_cutoff_minutes AS cutoff
    FROM paid_holds h JOIN business_reservations r ON r.id=h.reservation_id AND r.customer_subject=h.customer_subject
    JOIN payment_intents p ON p.id=h.intent_id JOIN payment_terms t ON t.intent_id=p.id
    JOIN finance_policies f ON f.id=t.policy_id JOIN business_catalogue i ON i.id=h.catalogue_id AND i.business_id=h.business_id AND i.branch_id=h.branch_id
    LEFT JOIN business_public_packages pk ON pk.catalogue_id=i.id JOIN business_catalogue cfg ON cfg.id=i.id JOIN business_branches b ON b.id=h.branch_id AND b.active
    JOIN active_businesses m ON m.id=b.business_id AND m.status='approved'
    WHERE h.id=$1 AND h.customer_subject=$2 AND h.status='confirmed' AND r.status IN ('confirmed','missed_order')
    AND i.active AND i.published AND NOT (i.kind=ANY(b.paused_services)) AND ((i.kind='service' AND r.guests BETWEEN cfg.min_party AND cfg.max_party)
    OR (i.kind='package' AND r.guests BETWEEN pk.min_guests AND pk.max_guests))
    AND p.status='succeeded' AND t.resolution='confirmed' AND t.fulfilled_at IS NULL
    AND NOT EXISTS(SELECT FROM finance_refunds fr WHERE fr.intent_id=p.id AND fr.state NOT IN ('rejected','failed'))
    FOR UPDATE OF r,h`,[id,who.subject])).rows[0];
   if(!row)throw new ConflictException('Only unused reservations and packages can be moved');
   if(row.availability_id===target)return {id:row.id};
   const slots=await c.query(`SELECT id,seating_price(catalogue_id,starts_at)*$3::bigint AS total
    FROM business_availability WHERE catalogue_id=$1 AND id=ANY($2::uuid[])
    AND ((id=$5 AND $6::boolean) OR starts_at>now()+$4*interval '1 minute') ORDER BY id FOR UPDATE`,
    [row.catalogue_id,[row.availability_id,target],row.pricing_model==='per_group'?1:row.guests,row.cutoff,row.availability_id,row.status==='missed_order']);
   if(slots.rowCount!==2)throw new ConflictException('Choose an available time before both cancellation cutoffs');
   if(slots.rows.find(s=>s.id===target.toLowerCase())?.total!==row.amount_minor)throw new ConflictException('A different price requires cancellation and a new booking');
   if(!(await c.query('UPDATE business_availability SET reserved=reserved+$2 WHERE id=$1 AND active AND reserved+$2<=capacity',[target,row.guests])).rowCount)
    throw new ConflictException('Not enough seats at that time');
   if(!(await c.query('UPDATE business_availability SET reserved=reserved-$2 WHERE id=$1 AND reserved>=$2',[row.availability_id,row.guests])).rowCount)
    throw new ConflictException('Original reservation capacity unavailable');
   if(row.status==='missed_order')await resumeMissedPayment(c,this.ledger,row.intent_id,row.business_id,who.subject);
   await c.query('UPDATE business_reservations SET availability_id=$2,status=\'confirmed\',updated_at=now() WHERE id=$1',[row.id,target]);
   if(row.kind==='package'){
    const parts=await c.query(`SELECT pc.availability_id,pc.quantity,old.catalogue_id FROM package_component_holds pc
      JOIN business_availability old ON old.id=pc.availability_id WHERE pc.hold_id=$1 AND pc.released_at IS NULL ORDER BY old.catalogue_id FOR UPDATE OF pc`,[id]);
    const count=await c.query('SELECT component_id FROM business_package_components WHERE package_id=$1',[row.catalogue_id]);
    if(!parts.rowCount||count.rowCount!==parts.rowCount)throw new ConflictException('Package contents changed');
    for(const part of parts.rows){
     const dest=(await c.query(`SELECT a.id FROM business_availability a JOIN business_availability parent ON parent.id=$1 AND parent.starts_at=a.starts_at
      JOIN business_catalogue i ON i.id=a.catalogue_id AND i.active AND i.published
      JOIN business_branches b ON b.id=i.branch_id AND b.business_id=i.business_id AND NOT (i.kind=ANY(b.paused_services))
      WHERE a.catalogue_id=$2 AND a.active AND a.reserved+$3<=a.capacity ORDER BY a.id LIMIT 1 FOR UPDATE OF a`,[target,part.catalogue_id,part.quantity])).rows[0];
     if(!dest)throw new ConflictException('Package component unavailable');
     await c.query('UPDATE business_availability SET reserved=reserved+$2 WHERE id=$1',[dest.id,part.quantity]);
     await c.query('UPDATE business_availability SET reserved=reserved-$2 WHERE id=$1',[part.availability_id,part.quantity]);
     await c.query('UPDATE package_component_holds SET released_at=now() WHERE hold_id=$1 AND availability_id=$2 AND released_at IS NULL',[id,part.availability_id]);
     await c.query('INSERT INTO package_component_holds(hold_id,availability_id,quantity) VALUES($1,$2,$3)',[id,dest.id,part.quantity]);
    }
   }
   await c.query("INSERT INTO outbox_events(event_type,payload) VALUES('business.reservation.rescheduled',$1)",[JSON.stringify({businessId:known.business_id,resourceId:row.id,previous:row.availability_id,availabilityId:target})]);
   return {id:row.id};
  });
 }
 async cancel(who:VerifiedIdentity,id:string){
  const known=(await this.ledger.pool.query('SELECT intent_id,business_id FROM paid_holds WHERE id=$1 AND customer_subject=$2',[id,who.subject])).rows[0];if(!known)throw new NotFoundException('Hold not found');
  return this.customers.withAccountTransaction(who,async c=>{
   await this.ledger.lock(c,known.business_id);const p=(await c.query<FinanceIntent>('SELECT *,amount_minor::text FROM payment_intents WHERE id=$1 FOR UPDATE',[known.intent_id])).rows[0];
   const h=(await c.query('SELECT * FROM paid_holds WHERE id=$1 FOR UPDATE',[id])).rows[0];
   if(['cancelled','expired','late'].includes(h.status))return this.holdProjection(h);
   if(h.status==='held'){await this.releaseHold(c,h,'cancelled');await this.ledger.event(c,'hold',id,'cancelled',who.subject);return this.holdProjection({...h,status:'cancelled'});}
   const policy=await this.ledger.terms(c,p);
   const reservation=h.reservation_id?(await c.query('SELECT status,availability_id FROM business_reservations WHERE id=$1 FOR UPDATE',[h.reservation_id])).rows[0]:null;
   const missed=reservation?.status==='missed_order';
   if(h.reservation_id&&!missed&&reservation?.status!=='confirmed')throw new ConflictException('Reservation already in use');
   const allowed=missed||(await c.query(h.kind==='ticket'?
    "SELECT 1 FROM business_event_config WHERE catalogue_id=$1 AND starts_at>clock_timestamp()+$2*interval '1 minute'":
    "SELECT 1 FROM business_availability WHERE id=$1 AND starts_at>clock_timestamp()+$2*interval '1 minute'",
    [h.kind==='ticket'?h.catalogue_id:reservation?.availability_id,policy.cancellation_cutoff_minutes])).rowCount;
   if(!allowed)throw new ConflictException('The advance cancellation period has ended');
   if((await c.query("SELECT 1 FROM issued_tickets WHERE hold_id=$1 AND state='redeemed'",[h.id])).rowCount)throw new ConflictException('A ticket has already been redeemed');
   await settleCancellation(c,this.ledger,p,missed,who.subject);await this.revoke(c,p);return this.holdProjection({...h,status:'cancelled'});
  });
 }
 async revoke(c:PoolClient,p:FinanceIntent){
  await c.query("UPDATE payment_terms SET resolution='cancelled' WHERE intent_id=$1",[p.id]);
  const order=(await c.query("UPDATE business_orders SET status='cancelled',updated_at=now() WHERE id IN (SELECT order_id FROM finance_order_links WHERE intent_id=$1) AND status IN ('placed','accepted','preparing','ready') RETURNING id",[p.id])).rows[0];
  if(order)await c.query("INSERT INTO outbox_events(event_type,payload) VALUES('business.order.cancelled',$1)",[JSON.stringify({businessId:p.business_id,resourceId:order.id})]);
  const h=(await c.query('SELECT * FROM paid_holds WHERE intent_id=$1 FOR UPDATE',[p.id])).rows[0];if(!h||h.status==='cancelled')return;
  if(h.status==='held')await this.releaseHold(c,h,'cancelled');
  else if(h.status==='confirmed'){
   if(h.kind==='ticket'){
    const unused=await c.query("UPDATE issued_tickets SET state='revoked' WHERE hold_id=$1 AND state='issued' RETURNING id",[h.id]);
    if(unused.rowCount){
     await changeClassStock(c,h.ticket_class_id,h.catalogue_id,unused.rowCount,'revoke');
     if((await c.query('UPDATE ticket_inventory SET issued=issued-$2 WHERE catalogue_id=$1 AND issued>=$2 RETURNING catalogue_id',[h.catalogue_id,unused.rowCount])).rowCount!==1)throw new ConflictException('Ticket inventory revoke failed');
    }
   }else{const result=await c.query("UPDATE business_reservations SET status='cancelled',updated_at=now() WHERE id=$1 AND status IN ('confirmed','missed_order') RETURNING id,availability_id",[h.reservation_id]);if(result.rowCount){
    await c.query('UPDATE business_availability SET reserved=reserved-$2 WHERE id=$1',[result.rows[0].availability_id,h.quantity]);
    const components=await c.query<{availability_id:string;quantity:number}>(`
     SELECT availability_id,quantity FROM package_component_holds WHERE hold_id=$1 AND released_at IS NULL ORDER BY availability_id FOR UPDATE`,[h.id]);
    for(const component of components.rows){
     const freed=await c.query('UPDATE business_availability SET reserved=reserved-$2 WHERE id=$1 AND reserved>=$2 RETURNING id',[component.availability_id,component.quantity]);
     if(!freed.rowCount)throw new ConflictException('Package refund capacity release failed');
    }
    await c.query('UPDATE package_component_holds SET released_at=now() WHERE hold_id=$1 AND released_at IS NULL',[h.id]);
   }}
   await c.query("UPDATE paid_holds SET status='cancelled' WHERE id=$1",[h.id]);
  }
 }
 async expire(limit=100){
  const rows=(await this.ledger.pool.query("SELECT intent_id FROM paid_holds WHERE status='held' AND expires_at<=now() ORDER BY expires_at LIMIT $1",[limit])).rows;
  for(const row of rows)await this.ledger.intentTx(row.intent_id,async(c,p)=>{const h=(await c.query('SELECT *,expires_at<=now() AS due FROM paid_holds WHERE intent_id=$1 FOR UPDATE',[p.id])).rows[0];if(h?.status==='held'&&h.due){await this.releaseHold(c,h,'expired');await this.ledger.event(c,'hold',h.id,'expired','system:m5');}});
  return rows.length;
 }
 async merchant(c:PoolClient,subject:string,business:string,branch?:string,finance=false,allowOwnerSetup=false){
  const approved=!!(await c.query("SELECT 1 FROM active_businesses WHERE id=$1 AND status='approved' FOR SHARE",[business])).rowCount;
  if(!approved&&(!allowOwnerSetup||!(await c.query("SELECT 1 FROM active_businesses WHERE id=$1 AND status IN ('pending','rejected') FOR SHARE",[business])).rowCount))throw new ForbiddenException();
  const grants=(await c.query("SELECT role FROM resource_memberships WHERE identity_subject=$1 AND resource_type='business' AND resource_id=$2 AND active AND role=ANY($3::varchar[]) FOR SHARE",[subject,business,finance?['owner','manager']:['owner','manager','staff']])).rows;
  if(!grants.length||!approved&&!grants.some(g=>g.role==='owner'))throw new ForbiddenException();
  if(branch&&!grants.some(g=>['owner','manager'].includes(g.role))&&!(await c.query("SELECT 1 FROM resource_memberships WHERE identity_subject=$1 AND resource_type='branch' AND resource_id=$2 AND role='staff' AND active FOR SHARE",[subject,branch])).rowCount)throw new ForbiddenException();
  return approved;
 }
 async quoteTicket(who:VerifiedIdentity,input:TicketQuoteInput){
  return this.customers.withAccountTransaction(who,async c=>{
   const source=(await c.query<{business_id:string}>('SELECT business_id FROM business_catalogue WHERE id=$1',[input.sourceId])).rows[0];
   if(!source)throw new NotFoundException('Event unavailable');
   await this.ledger.lock(c,source.business_id);
   const event=await customerTicketEvent(c,input.sourceId);
   return ticketQuoteView(await ticketPrice(c,event,who.subject,event.price_minor,input));
  });
 }
 async publicTicketClasses(event:string){
  const c=await this.ledger.pool.connect();try{await c.query('BEGIN');const result=await publicClasses(c,event);await c.query('COMMIT');return result;}
  catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 }
 async publicEventLink(slug:string){return resolvePublicEventLink(this.ledger.pool,slug);}
 async merchantLink(who:VerifiedIdentity,business:string,branch:string,event:string){
  return this.customers.withAccountTransaction(who,async c=>{await this.ledger.lock(c,business);
   const approved=await this.merchant(c,who.subject,business,branch,true,true);
   await merchantEvent(c,business,branch,event,approved);return merchantEventLink(c,event);
  });
 }
 async setMerchantLink(who:VerifiedIdentity,business:string,branch:string,event:string,slug:string){
  return this.customers.withAccountTransaction(who,async c=>{await this.ledger.lock(c,business);
   const approved=await this.merchant(c,who.subject,business,branch,true,true);
   await merchantEvent(c,business,branch,event,approved,true);
   const result=await saveEventLink(c,event,slug);
   if(result.changed){
    await c.query("INSERT INTO identity_security_events(actor_subject,event_type,details) VALUES($1,'merchant_event_slug_updated',$2)",[who.subject,event]);
    await recordMerchantActivity(c,who.subject,business,branch,'event.updated');
   }
   return result.link;
  });
 }
 async merchantAdmissions(who:VerifiedIdentity,business:string,branch:string,event:string,query:Record<string,unknown>){
  const page=admissionsPage(query);
  return this.customers.withAccountTransaction(who,async c=>{
   await this.ledger.lock(c,business);
   await this.merchant(c,who.subject,business,branch,true);
   await merchantBranch(c,business,branch);
   await merchantEvent(c,business,branch,event,true);
   return readEventAdmissions(c,business,branch,event,page);
  });
 }
 async merchantClasses(who:VerifiedIdentity,business:string,branch:string,event:string){
  return this.customers.withAccountTransaction(who,async c=>{await this.ledger.lock(c,business);
   const approved=await this.merchant(c,who.subject,business,branch,true,true);
   await merchantEvent(c,business,branch,event,approved);return listClasses(c,event);
  });
 }
 async saveClass(who:VerifiedIdentity,business:string,branch:string,event:string,input:TicketClassInput,classId?:string){
  return this.customers.withAccountTransaction(who,async c=>{await this.ledger.lock(c,business);
   const approved=await this.merchant(c,who.subject,business,branch,true,true);
   const config=await merchantEvent(c,business,branch,event,approved,true);
   const saved=await configureClass(c,event,config.max_guests,input,classId);
   await this.ledger.event(c,'inventory',saved.id,'ticket_class_configured',who.subject);await recordMerchantActivity(c,who.subject,business,branch,'ticket.class.updated');return saved;
  });
 }
 async merchantPromos(who:VerifiedIdentity,business:string,branch:string){
  return this.customers.withAccountTransaction(who,async c=>{await this.ledger.lock(c,business);await this.merchant(c,who.subject,business,branch,true,true);
   await merchantBranch(c,business,branch);return listPromos(c,business,branch);});
 }
 async savePromo(who:VerifiedIdentity,business:string,branch:string,input:TicketPromoInput){
  return this.customers.withAccountTransaction(who,async c=>{await this.ledger.lock(c,business);await this.merchant(c,who.subject,business,branch,true,true);
   await merchantBranch(c,business,branch);const saved=await createPromo(c,business,branch,input);
   await this.ledger.event(c,'promo',saved.id,'ticket_promo_created',who.subject);await recordMerchantActivity(c,who.subject,business,branch,'ticket.promo.created');return saved;});
 }
 async setPromoActive(who:VerifiedIdentity,business:string,branch:string,id:string,active:boolean){
  return this.customers.withAccountTransaction(who,async c=>{await this.ledger.lock(c,business);await this.merchant(c,who.subject,business,branch,true,true);
   await merchantBranch(c,business,branch);const saved=await togglePromo(c,business,branch,id,active);
   await this.ledger.event(c,'promo',saved.id,active?'ticket_promo_enabled':'ticket_promo_disabled',who.subject);await recordMerchantActivity(c,who.subject,business,branch,active?'ticket.promo.enabled':'ticket.promo.disabled');return saved;});
 }
 async inventory(who:VerifiedIdentity,business:string,branch:string,catalogue:string,capacity:number){
  return this.customers.withAccountTransaction(who,async c=>{await this.ledger.lock(c,business);const approved=await this.merchant(c,who.subject,business,branch,true,true);
   const event=(await c.query('SELECT e.max_guests FROM business_event_config e JOIN business_catalogue i ON i.id=e.catalogue_id WHERE e.catalogue_id=$1 AND e.business_id=$2 AND e.branch_id=$3 AND i.kind=\'event\' AND i.active AND ($4::boolean OR NOT i.published) FOR SHARE OF e,i',[catalogue,business,branch,approved])).rows[0];
   if(!event||capacity>event.max_guests)throw new ConflictException('Inventory exceeds event capacity');
   if((await c.query('SELECT 1 FROM ticket_classes WHERE catalogue_id=$1 LIMIT 1',[catalogue])).rowCount)throw new ConflictException('Manage this capacity through ticket categories');
   const r=await c.query('INSERT INTO ticket_inventory(catalogue_id,capacity) VALUES($1,$2) ON CONFLICT(catalogue_id) DO UPDATE SET capacity=EXCLUDED.capacity WHERE ticket_inventory.held+ticket_inventory.issued<=EXCLUDED.capacity RETURNING *',[catalogue,capacity]);
   if(!r.rowCount)throw new ConflictException('Capacity below reserved inventory');await this.ledger.event(c,'inventory',catalogue,'configured',who.subject);await recordMerchantActivity(c,who.subject,business,branch,'ticket.inventory.updated');return r.rows[0];});
 }
 async tickets(subject:string,limit:number,offset:number){
  const rows=(await this.ledger.pool.query('SELECT t.id,t.nonce,t.key_id,t.state,t.redeemed_at,h.catalogue_id,h.ticket_class_name,h.id AS hold_id,e.starts_at,e.ends_at FROM issued_tickets t JOIN paid_holds h ON h.id=t.hold_id JOIN business_event_config e ON e.catalogue_id=h.catalogue_id WHERE h.customer_subject=$1 ORDER BY t.created_at DESC,t.id DESC LIMIT $2 OFFSET $3',[subject,limit,offset])).rows;
  return rows.map(t=>({id:t.id,holdId:t.hold_id,eventId:t.catalogue_id,ticketClassName:t.ticket_class_name??undefined,status:t.state,startsAt:t.starts_at,endsAt:t.ends_at,redeemedAt:t.redeemed_at,qrToken:t.state==='issued'?ticketToken(t.id,t.nonce,t.key_id):undefined}));
 }
 async redeem(who:VerifiedIdentity,business:string,branch:string,token:string,eventId?:string){
  return this.admit(who,business,branch,parseTicketToken(token),eventId);
 }
 async admit(who:VerifiedIdentity,business:string,branch:string,parsed:{id:string;nonce?:string;keyId?:string},eventId?:string){
  return this.customers.withAccountTransaction(who,async c=>{await this.ledger.lock(c,business);
   let doorOnly=false;
   try{await this.merchant(c,who.subject,business,branch);}catch(error){
    if(!(error instanceof ForbiddenException)||!eventId)throw error;
    await requireDoorAdmission(c,who.subject,{businessId:business,branchId:branch,eventId});
    doorOnly=true;
   }
   if(!(await c.query('SELECT 1 FROM business_branches WHERE business_id=$1 AND id=$2 AND active FOR SHARE',[business,branch])).rowCount)throw new NotFoundException('Branch unavailable');
   if(parsed.nonce===undefined&&eventId===undefined){
    const reservation=(await c.query('SELECT id,status,availability_id FROM business_reservations WHERE id=$1 AND business_id=$2 AND branch_id=$3 FOR UPDATE',[parsed.id,business,branch])).rows[0];
    if(reservation){
     if(reservation.status!=='confirmed')throw new ConflictException('Reservation already used or cancelled');
     await requireArrival(c,reservation.availability_id);
     await c.query("UPDATE business_reservations SET status='checked_in',updated_at=now() WHERE id=$1",[reservation.id]);
     await c.query("INSERT INTO outbox_events(event_type,payload) VALUES('business.reservation.checked_in',$1)",[JSON.stringify({businessId:business,resourceId:reservation.id})]);await recordMerchantActivity(c,who.subject,business,branch,'reservation.checked_in');
     return {id:reservation.id,status:'checked_in'};
    }
   }
   const t=(await c.query(`SELECT t.*,h.business_id,h.branch_id,h.status AS hold_status,e.starts_at<=now() AS started,e.ends_at>now() AS open
    FROM issued_tickets t JOIN paid_holds h ON h.id=t.hold_id JOIN business_event_config e ON e.catalogue_id=h.catalogue_id
    WHERE t.id=$1 AND h.business_id=$2 AND h.branch_id=$3 AND ($4::uuid IS NULL OR h.catalogue_id=$4) FOR UPDATE OF t`,[parsed.id,business,branch,eventId??null])).rows[0];
   if(!t||(parsed.nonce!==undefined&&(t.nonce!==parsed.nonce||t.key_id!==parsed.keyId)))throw new NotFoundException('Ticket not found');
   if(t.state!=='issued'||t.hold_status!=='confirmed'||!t.started||!t.open)throw new ConflictException('Ticket unavailable or already redeemed');
   const grantId=doorOnly?await requireDoorAdmission(c,who.subject,{businessId:business,branchId:branch,eventId:eventId!}):null;
   const admitted=await c.query(`UPDATE issued_tickets SET state='redeemed',redeemed_at=clock_timestamp(),redeemed_by=$2 WHERE id=$1
    AND ($3::uuid IS NULL OR EXISTS(SELECT 1 FROM event_door_staff g JOIN business_event_config e ON e.catalogue_id=g.event_id
     WHERE g.id=$3 AND g.revoked_at IS NULL AND g.starts_at<=clock_timestamp()
       AND e.starts_at<=clock_timestamp() AND least(g.ends_at,e.ends_at)>clock_timestamp()))
    RETURNING id`,[t.id,who.subject,grantId]);
   if(!admitted.rowCount)throw new ForbiddenException('No active door access for this event');
   await this.ledger.event(c,'ticket',t.id,'redeemed',who.subject);await recordMerchantActivity(c,who.subject,business,branch,'ticket.redeemed');return {id:t.id,status:'redeemed'};
  });
 }
}
