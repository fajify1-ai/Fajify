import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reservationArrivalDisplay,knownCapacity,validScore,validRating} from '../connected/arrivalDisplay';
test('reservation admission guidance matches the API interval, including exact boundaries',()=>{
 const start='2026-12-29T14:00:00Z',end='2026-12-29T15:00:00Z',opens=Date.parse(start)-30*60*1000;
 assert.equal(reservationArrivalDisplay(start,end,opens-1),'early');
 assert.equal(reservationArrivalDisplay(start,end,opens),'open');
 assert.equal(reservationArrivalDisplay(start,end,Date.parse(end)-1),'open');
 assert.equal(reservationArrivalDisplay(start,end,Date.parse(end)),'ended');
 assert.equal(reservationArrivalDisplay(undefined,end,opens),'unknown');
 assert.equal(reservationArrivalDisplay(start,'invalid',opens),'unknown');
 assert.equal(reservationArrivalDisplay(end,start,opens),'unknown');
});
test('unknown or invalid metrics never masquerade as real zeroes or ratings',()=>{
 assert.equal(knownCapacity(0,0),true);assert.equal(knownCapacity(4,6),true);
 for(const value of [null,undefined,NaN,-1,0.5,Infinity,'2'])assert.equal(knownCapacity(value,0),false);
 assert.equal(validScore(0),0);assert.equal(validScore(101),null);
 assert.equal(validRating(4.8),4.8);assert.equal(validRating(Infinity),null);
});
