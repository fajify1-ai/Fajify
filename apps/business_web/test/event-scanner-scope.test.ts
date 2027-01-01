import {test} from 'node:test';
import assert from 'node:assert/strict';
import {admissionPayload,eventScannerHash,restoreEventScanner,eventScannerMatches} from '../connected/eventScannerScope';
const businessId='11111111-1111-4111-8111-111111111111',branchId='33333333-3333-4333-8333-333333333333',eventId='55555555-5555-4555-8555-555555555555';
test('event scanner scope survives refresh and cannot fall back on switching workspace',()=>{
 for(const returnTo of ['Home','Events'] as const){
  const scope={businessId,branchId,eventId,returnTo};
  assert.deepEqual(restoreEventScanner(eventScannerHash(scope)),scope);
  assert.ok(eventScannerMatches(scope,businessId,branchId));
  assert.equal(eventScannerMatches(scope,eventId,branchId),false);
  assert.equal(eventScannerMatches(scope,businessId,eventId),false);
 }
 for(const invalid of ['','#scan-event/','#scan-event/bad/branch/event/Home',`#scan-event/${businessId}/${branchId}/${eventId}/Reservations`])assert.equal(restoreEventScanner(invalid),null);
 assert.ok(eventScannerMatches(null,businessId,branchId));
});
test('both token redemption and manual ticket ID include selected event; branch scan has legacy payload',()=>{
 assert.deepEqual(admissionPayload('ticket','signed-token',eventId),{token:'signed-token',eventId});
 assert.deepEqual(admissionPayload('ticket','',eventId),{id:'ticket',eventId});
 assert.deepEqual(admissionPayload('ticket','signed-token'),{token:'signed-token'});
 assert.deepEqual(admissionPayload('ticket',''),{id:'ticket'});
});
