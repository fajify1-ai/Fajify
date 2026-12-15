import {ConflictException,Inject,Injectable} from '@nestjs/common';
import {Pool} from 'pg';
import {DATABASE_POOL} from '../tokens';
import {requireSimulatedPayments} from './payment-mode';
import {PaymentsService} from './payments.service';

// Only the server chooses the adapter. A remote adapter can return pending
// until its signed notification is independently verified by PaymentsService.
export abstract class CheckoutProvider {
 abstract start(intentId:string):Promise<'pending'|'succeeded'|'failed'|'cancelled'>;
}

@Injectable()
export class SimulatedCheckoutProvider implements CheckoutProvider {
 constructor(@Inject(DATABASE_POOL) private readonly pool:Pool,
  @Inject(PaymentsService) private readonly payments:PaymentsService){}

 async start(intentId:string){
  requireSimulatedPayments();
  // A checkout must have been authorized and persisted before the simulator runs.
  const session=(await this.pool.query(`SELECT p.status,
    EXISTS(SELECT 1 FROM ride_payment_links WHERE intent_id=p.id) AS ride
    FROM payment_intents p JOIN checkout_sessions s ON s.intent_id=p.id
    JOIN payment_terms t ON t.intent_id=p.id
    WHERE p.id=$1 AND p.provider='simulation' AND p.environment='test'
      AND p.execution_mode='simulated' AND s.state='simulated'`,[intentId])).rows[0];
  if(!session)throw new ConflictException('Simulated checkout unavailable');
  if(session.ride)return 'pending' as const;
  // The existing capture transaction rechecks eligibility, amount, currency,
  // reference and prior receipts under lock before posting any ledger entries.
  const result=await this.payments.simulate('system:checkout-simulator',intentId,'succeeded');
  return result.status;
 }
}
