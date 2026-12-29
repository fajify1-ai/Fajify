import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eventInputTime,eventScheduleInput} from '../connected/eventSchedule';

test('event schedule prefills Lagos wall-clock time and converts it back to UTC',()=>{
 const originalTZ=process.env.TZ;
 try{
  for(const tz of ['Africa/Lagos','Europe/London','America/Los_Angeles']){
   process.env.TZ=tz;
   assert.equal(eventInputTime('2030-01-02T12:00:00.000Z'),'2030-01-02T13:00');
   assert.deepEqual(eventScheduleInput('2030-01-02T13:00','2030-01-02T17:00','55'),{startsAt:'2030-01-02T12:00:00.000Z',endsAt:'2030-01-02T16:00:00.000Z',maxGuests:55});
  }
 }finally{if(originalTZ===undefined)delete process.env.TZ;else process.env.TZ=originalTZ}
});
test('event schedule retains precision and correctly crosses the Lagos date boundary',()=>{
 const start=eventInputTime('2030-01-01T23:15:23.012Z');
 const end=eventInputTime('2030-01-02T01:15:45.000Z');
 assert.equal(start,'2030-01-02T00:15:23.012');
 assert.deepEqual(eventScheduleInput(start,end,'10'),{startsAt:'2030-01-01T23:15:23.012Z',endsAt:'2030-01-02T01:15:45.000Z',maxGuests:10});
});
test('event schedule rejects missing, impossible, reversed or equal date-times and invalid capacity',()=>{
 for(const invalid of ['','2030-02-30T12:00','2030-01-03T24:00','2030-01-02T13:30Z','bad']){
  assert.equal(eventScheduleInput(invalid,'2030-03-03T14:00','10'),null);
 }
 assert.equal(eventScheduleInput('2030-01-03T12:00','2030-01-03T11:59','10'),null);
 assert.equal(eventScheduleInput('2030-01-03T12:00','2030-01-03T12:00','10'),null);
 for(const invalid of ['0','-1','0.5','1000001','1e4',''])assert.equal(eventScheduleInput('2030-01-03T12:00','2030-01-03T13:00',invalid),null);
});
