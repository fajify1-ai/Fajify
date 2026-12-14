import {ConflictException} from '@nestjs/common';
import type {PoolClient} from 'pg';

// Call after acquiring the reservation row lock. The database clock governs admission.
export async function requireArrival(c:PoolClient,slot:string){
 const allowed=await c.query(`SELECT 1 FROM business_availability WHERE id=$1
  AND clock_timestamp()>=starts_at-interval '30 minutes'
  AND clock_timestamp()<ends_at FOR SHARE`,[slot]);
 if(!allowed.rowCount)throw new ConflictException('Check-in opens 30 minutes before the reservation and closes at the end of the slot.');
}
