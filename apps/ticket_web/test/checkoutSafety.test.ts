import {test} from 'node:test';
import assert from 'node:assert/strict';
import {definitiveHoldDenial,validPaymentStatus,terminalHold,holdExpired} from '../lib/checkoutSafety';
test('known denial permits a fresh quote but ambiguous retry preserves the request',()=>{
 assert.equal(definitiveHoldDenial(409,'Price changed. Refresh availability before booking.'),true);
 for(const v of ['Concurrent change; retry with the same request key','Hold retry key conflict','private detail'])assert.equal(definitiveHoldDenial(409,v),false);
 for(const status of [400,401,403,500,503])assert.equal(definitiveHoldDenial(status,'Price changed. Refresh availability before booking.'),false);
 assert.equal(definitiveHoldDenial(404,'Offering unavailable'),true);assert.equal(definitiveHoldDenial(404,'Not found'),false);
});
test('payment status binds exact identity, amount, currency and state',()=>{
 const payment={paymentIntentId:'id',amountMinor:'2000',currency:'NGN',status:'pending'};
 assert.equal(validPaymentStatus(payment,'id','2000'),true);
 for(const bad of [{paymentIntentId:'other'},{amountMinor:'1000'},{currency:'USD'},{status:'unknown'}])assert.equal(validPaymentStatus({...payment,...bad},'id','2000'),false);
});
test('hold deadline and terminal proof are explicit',()=>{
 assert.equal(holdExpired('bad',0),true);const t='2027-01-02T10:00:00Z',n=Date.parse(t);
 assert.equal(holdExpired(t,n-1),false);assert.equal(holdExpired(t,n),true);
 for(const state of ['expired','cancelled','late'])assert.equal(terminalHold(state),true);
 for(const state of ['held','confirmed','unknown'])assert.equal(terminalHold(state),false);
});
