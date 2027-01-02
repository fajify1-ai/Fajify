import test from 'node:test';
import assert from 'node:assert/strict';
import {customerRideEnabled,coordinateInput,routeInput,validQuote,quoteExpired,rideKey,cancellable,activeRide,rideLabel} from '../connected/rideContract';
const quote={id:'87a1b289-ea0d-4f15-8fbe-55f1313d93e7',amountMinor:'750000',currency:'NGN',expiresAt:'2027-01-03T00:01:00Z',pricingVersion:'v1',distanceBasis:'straight_line_estimate'};
test('customer ride QA is default-off and only explicitly enabled',()=>{for(const flag of [undefined,'','0','false','true'])assert.equal(customerRideEnabled(flag),false);assert.equal(customerRideEnabled('1'),true)});
test('route coordinates must be present, valid and distinct',()=>{
 assert.equal(coordinateInput('','0'),null);assert.equal(coordinateInput('91','1'),null);assert.equal(coordinateInput('1','181'),null);assert.equal(coordinateInput('NaN','1'),null);
 const p=coordinateInput('0','0'),d=coordinateInput('6.5244','3.3792');assert.ok(p&&d);assert.equal(routeInput(p,p),null);assert.deepEqual(routeInput(p,d),{pickup:p,destination:d,category:'standard'});
});
test('quote requires exact backend amount, currency, ID, pricing and server expiry; replay key stable',()=>{
 assert.ok(validQuote(quote));if(!validQuote(quote))throw Error('invalid fixture');
 assert.equal(quoteExpired(quote,Date.parse(quote.expiresAt)-1),false);assert.equal(quoteExpired(quote,Date.parse(quote.expiresAt)),true);
 assert.equal(rideKey(quote),'ride-'+quote.id);
 for(const override of [{id:'bad'},{amountMinor:'1.2'},{amountMinor:'999999999999999999999999'},{currency:'USD'},{expiresAt:'bad'},{distanceBasis:'road'},{pricingVersion:undefined}])assert.equal(validQuote({...quote,...override}),false);
});
test('status labels and allowed cancellation follow server lifecycle, not inferred progress',()=>{
 for(const state of ['requested','offered','assigned','driver_arriving'])assert.equal(cancellable(state),true);
 for(const state of ['driver_arrived','in_progress','completed','cancelled','unknown'])assert.equal(cancellable(state),false);
 assert.equal(activeRide('in_progress'),true);assert.equal(activeRide('completed'),false);assert.equal(rideLabel('unknown'),'Status unavailable');
});
