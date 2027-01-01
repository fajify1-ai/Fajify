import {ConflictException,ServiceUnavailableException} from '@nestjs/common';
import type {PoolClient} from 'pg';

/** Explicit operator activation, never a switch for capture, refunds or other provider calls.
 * In particular, the currently simulated deployment cannot enable real transfers. */
export function liveSettlementEnabled(){
 return process.env.FAJI_LIVE_SETTLEMENTS_ENABLED==='true'&&process.env.FAJI_PAYMENT_MODE==='live'&&/^sk_live_[A-Za-z0-9]+$/.test(process.env.PAYSTACK_SECRET_KEY??'');
}
export function requireLiveSettlement(){
 if(!liveSettlementEnabled())throw new ServiceUnavailableException('Live settlements are unavailable');
}
export async function requireLiveLedger(c:PoolClient){
 requireLiveSettlement();
 // No automatic initialization, mode-change or recovery of test balances. Even a
 // wrongly configured mixed historical database must not fund a live transfer.
 const row=(await c.query(`SELECT environment,
  EXISTS(SELECT 1 FROM payment_intents WHERE environment<>'live' OR execution_mode<>'legacy' OR provider<>'paystack') AS mixed
  FROM finance_environment WHERE singleton`)).rows[0];
 if(row?.environment!=='live'||row.mixed)throw new ConflictException('Live settlement requires a separate live ledger');
}
/** Real transport restricted to documented recipient/transfer calls, fixed HTTPS origin
 * and exact methods. Never reachable from ordinary capture/refund or simulated paths. */
export const liveSettlementTransport:typeof fetch=async(input,init)=>{
 requireLiveSettlement();
 if(typeof input!=='string')throw Error('Invalid settlement request');
 const url=new URL(input),method=init?.method??'GET';
 if(url.origin!=='https://api.paystack.co'||url.username||url.password||url.hash||url.search||
 !(method==='GET'&&/^\/(?:transferrecipient\/RCP_[A-Za-z0-9]+|transfer\/verify\/[A-Za-z0-9_-]+|transfer\/TRF_[A-Za-z0-9]+)$/.test(url.pathname)||
   method==='POST'&&['/transfer','/transfer/finalize_transfer'].includes(url.pathname)))throw Error('Invalid settlement route');
 return globalThis.fetch(url,{...init,redirect:'error'});
};
