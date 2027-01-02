import assert from 'node:assert/strict';
import { test } from 'node:test';
import {isVerifiedPayment,visiblePaymentStatus} from '../connected/paymentVerification';

const id='11111111-1111-4111-8111-111111111111';
test('only matching successful server payment with a valid verifiedAt is paid',()=>{
  const verifiedAt='2027-01-01T12:00:00Z';
  assert.equal(isVerifiedPayment({paymentIntentId:id,status:'succeeded',verifiedAt},id),true);
  assert.equal(visiblePaymentStatus({paymentIntentId:id,status:'succeeded',verifiedAt},id),'succeeded');
  for(const proof of [null,undefined,'bad-date','2027-01-01T12:00:00']){
    const payment={paymentIntentId:id,status:'succeeded',verifiedAt:proof};
    assert.equal(isVerifiedPayment(payment,id),false);
    assert.equal(visiblePaymentStatus(payment,id),'pending');
  }
  assert.equal(isVerifiedPayment({paymentIntentId:'other',status:'succeeded',verifiedAt},id),false);
  assert.equal(isVerifiedPayment({paymentIntentId:id,status:'pending',verifiedAt},id),false);
  for(const status of ['pending','failed','cancelled']){
    assert.equal(visiblePaymentStatus({paymentIntentId:id,status},id),status);
  }
});
