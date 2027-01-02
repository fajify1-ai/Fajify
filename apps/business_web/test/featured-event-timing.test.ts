import {test} from 'node:test';
import assert from 'node:assert/strict';
import {featuredEventTiming,featuredEventVenue} from '../connected/eventPresentation';

const locale='en-NG',zone='Africa/Lagos';
const schedule=(start:string,end:string)=>({starts_at:start,ends_at:end});
const display=(slot:ReturnType<typeof schedule>|undefined,at:string,published=true)=>featuredEventTiming(slot,published,Date.parse(at),locale);
const clock=(value:string,withMinutes=false)=>new Intl.DateTimeFormat(locale,{hour:'numeric',...(withMinutes?{minute:'2-digit'}:{}),hour12:true,timeZone:zone}).format(new Date(value)).toUpperCase();

test('featured event same-day badges follow the actual Lagos start time',()=>{
 const before='2027-01-02T01:00:00Z';
 for(const [start,end,badge,hasMinutes] of [
  ['2027-01-02T07:30:00Z','2027-01-02T08:30:00Z','This morning',true],
  ['2027-01-02T11:00:00Z','2027-01-02T12:00:00Z','Today',false],
  ['2027-01-02T16:00:00Z','2027-01-02T17:00:00Z','This evening',false],
  ['2027-01-02T19:00:00Z','2027-01-02T22:00:00Z','Tonight',false]
 ] as const){
  assert.deepEqual(display(schedule(start,end),before),{kind:'status',badge,time:clock(start,hasMinutes)});
 }
});
test('future dates use Lagos calendar instead of UTC day and show year when needed',()=>{
 const now='2027-01-01T22:30:00Z',start='2027-01-01T23:15:00Z';
 const actual=display(schedule(start,'2027-01-02T01:00:00Z'),now);
 assert.deepEqual(actual,{kind:'date',badge:new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',timeZone:zone}).format(new Date(start)),time:clock(start,true)});
 const future='2027-12-31T23:10:00Z';
 assert.equal(display(schedule(future,'2028-01-01T02:00:00Z'),'2027-12-31T22:00:00Z')?.badge,new Intl.DateTimeFormat(locale,{year:'numeric',day:'numeric',month:'short',timeZone:zone}).format(new Date(future)));
});
test('Live requires confirmation and an inclusive start, exclusive end; overnight events still qualify',()=>{
 const slot=schedule('2027-01-01T21:00:00Z','2027-01-02T01:00:00Z');
 assert.equal(display(slot,'2027-01-01T21:00:00Z')?.badge,'Live');
 assert.equal(display(slot,'2027-01-01T23:30:00Z')?.badge,'Live');
 assert.equal(display(slot,'2027-01-02T01:00:00Z'),null);
 assert.equal(display(slot,'2027-01-01T23:30:00Z',false),null);
});
test('unpublished, missing and invalid schedules never produce placeholder metadata',()=>{
 const now='2027-01-02T01:00:00Z';
 assert.equal(display(undefined,now),null);
 assert.equal(display(schedule('2027-01-02','2027-01-03'),now),null);
 assert.equal(display(schedule('2027-01-02T08:00','2027-01-02T15:00'),now),null);
 assert.equal(display(schedule('2027-02-29T08:00:00Z','2027-03-01T15:00:00Z'),now),null);
 assert.equal(display(schedule('2027-01-02T16:00:00Z','2027-01-02T15:00:00Z'),now),null);
 assert.equal(display(schedule('2027-01-02T16:00:00Z','2027-01-02T18:00:00Z'),now,false),null);
});
test('venue metadata uses only real stored address, not default placeholders',()=>{
 for(const address of [undefined,null,'','  ','TBD','Location to be confirmed','Unknown','venue pending','address not available','N/A','—'])assert.equal(featuredEventVenue(address),undefined);
 assert.equal(featuredEventVenue('  12 Admiralty Way, Lekki  '),'12 Admiralty Way, Lekki');
});
