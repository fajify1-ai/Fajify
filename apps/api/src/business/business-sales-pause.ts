import {ConflictException} from '@nestjs/common';
import type {PoolClient} from 'pg';

/** Lock the same merchant row as the Admin pause and database insert guards.
 * Do not use on paid fulfillment, admission, cancellation, or existing moves. */
export async function requireBusinessSalesOpen(client:PoolClient,business:string){
 const state=await client.query<{admin_suspended:boolean}>(
  'SELECT admin_suspended FROM business_onboarding WHERE id=$1 FOR SHARE',[business]);
 if(!state.rowCount||state.rows[0].admin_suspended)throw new ConflictException('Business sales are paused or unavailable');
}
