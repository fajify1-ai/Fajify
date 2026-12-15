import {test} from 'node:test';
import assert from 'node:assert/strict';
import {beforeCutoff,canChangeBooking} from '../connected/booking-window';
test('source and destination use the strict cutoff, including zero minutes',()=>{
 const startsAt='2026-12-15T19:00:00+01:00',cutoff=Date.parse(startsAt)-1800000;
 const row={kind:'reservation',status:'confirmed',reservationStatus:'confirmed',startsAt,cancellationCutoffMinutes:30};
 assert.ok(canChangeBooking(row,cutoff-1));
 assert.ok(!canChangeBooking(row,cutoff));
 assert.ok(!beforeCutoff(startsAt,30,cutoff));
 assert.ok(beforeCutoff(startsAt,0,cutoff));
 assert.ok(!canChangeBooking({...row,reservationStatus:'checked_in'},cutoff-1));
 assert.ok(canChangeBooking({...row,reservationStatus:'missed_order'},cutoff+86400000));
 const ticket={...row,kind:'ticket',reservationStatus:undefined};
 assert.ok(canChangeBooking({...ticket,hasRedeemedTicket:false},cutoff-1));
 assert.ok(!canChangeBooking({...ticket,hasRedeemedTicket:true},cutoff-1));
});
