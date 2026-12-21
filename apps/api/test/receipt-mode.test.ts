import assert from 'node:assert/strict';
import {test} from 'node:test';
import {formatCapturedReceipt,type CapturedReceiptRow} from '../src/web-completion/receipt';

const base={
 id:'10000000-0000-4000-8000-000000000001',
 amount_minor:'12500',
 currency:'NGN',
 verified_at:new Date('2026-01-02T03:04:05.000Z'),
};

test('simulation evidence takes precedence over the intent environment',()=>{
 for(const environment of ['test','live'] as const){
  const receipt=formatCapturedReceipt({...base,evidence_source:'simulation',environment});
  assert.equal(receipt.payment_mode,'simulated');
  assert.match(receipt.content,/Simulated at:.*\n.*no money was moved/);
 }
});

test('verified sandbox/live fixtures reflect recorded provider environment without exposing raw provenance',()=>{
 for(const evidence_source of ['webhook','provider_recheck'] as const){
  for(const environment of ['test','live'] as const){
   const row:CapturedReceiptRow={...base,evidence_source,environment};
   const receipt=formatCapturedReceipt(row);
   assert.equal(receipt.payment_mode,environment);
   assert.equal(receipt.filename,`fajify-receipt-${base.id}.txt`);
   assert.equal(receipt.contentType,'text/plain');
   assert.equal(receipt.content,`FAJIFY PAYMENT RECEIPT\nPayment ${base.id}\nAmount (minor units): 12500 NGN\nVerified at: 2026-01-02T03:04:05.000Z\nThis receipt records a verified payment, not settlement or delivery.\n`);
   assert.equal(Object.hasOwn(receipt,'evidence_source'),false);
   assert.equal(Object.hasOwn(receipt,'environment'),false);
  }
 }
});
