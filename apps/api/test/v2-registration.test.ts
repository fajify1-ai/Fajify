import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseV2Setup,registrationSlots,validateV2Submission} from '../src/web-completion/v2-registration';
import {applicationSnapshot} from '../src/web-completion/onboarding';
const hours=Array.from({length:7},(_,i)=>({open:i===0,from:['10','00','PM'],to:['2','00','AM']}));
const setup={stage:'location',kind:'restaurant',fixed:true,categoryLabel:'Restaurant',hours,menu:[{name:'Rice',priceMinor:650000}]};
const fields={category:'restaurant',services:['reservations','ordering'],scale:'small',fullName:'Ada Merchant',email:'ada@example.test',phone:'+2348012345678',regNum:'RC123',bizAddr:'12 Real Street',city:'Lagos',lga:'Lekki',landmark:'',v2:JSON.stringify(setup)};
test('V2 draft accepts only specified setup metadata, not identity or financial secrets',()=>{
 for(const override of [{password:'test'},{otp:'123456'},{nin:'00000000000'},{accountNumber:'0000000000'},{photo:'base64'},{hours:[...hours,{open:true,from:['1','00','PM'],to:['2','00','PM']}]},{menu:[{name:'Food',priceMinor:-1}]}])assert.throws(()=>parseV2Setup(JSON.stringify({...setup,...override})));
 assert.deepEqual(parseV2Setup(JSON.stringify(setup)),setup);
});
test('overnight hours split at midnight and overlapping windows are rejected',()=>{
 const result=registrationSlots(parseV2Setup(JSON.stringify(setup)));
 assert.deepEqual(result,[{weekday:1,opensMinute:1320,closesMinute:1440},{weekday:2,opensMinute:0,closesMinute:120}]);
 const overlapping={...setup,hours:hours.map((h,i)=>i===1?{open:true,from:['1','00','AM'],to:['3','00','AM']}:h)};
 assert.throws(()=>registrationSlots(parseV2Setup(JSON.stringify(overlapping))));
});
test('application validates completed V2 separately from legacy and records no approval claim',()=>{
 const snapshot=applicationSnapshot({step:8,businessName:'Ada place',fields:JSON.stringify(fields)});
 assert.equal(snapshot.verificationStatus,'not_reviewed');assert.deepEqual(snapshot.v2,setup);
 assert.throws(()=>applicationSnapshot({step:7,businessName:'Ada place',fields:JSON.stringify(fields)}));
 assert.throws(()=>validateV2Submission(parseV2Setup(JSON.stringify({...setup,stage:'payout'})),['reservations','ordering']));
 assert.throws(()=>validateV2Submission(parseV2Setup(JSON.stringify(setup)),['reservations','ordering','tickets']));
 const {v2:_,...legacy}=fields;
 assert.equal(applicationSnapshot({step:8,businessName:'Ada place',fields:JSON.stringify(legacy)}).v2,undefined);
});
test('fixed and rotating ticket businesses store actual registered address without restaurant hours or products',()=>{
 for(const fixed of [true,false]){
  const ticket={...setup,kind:'tickets',fixed,categoryLabel:'Cinema',menu:[]};
  const snap=applicationSnapshot({step:8,businessName:'Synthetic Cinema',fields:JSON.stringify({...fields,category:'cinema',services:['tickets'],v2:JSON.stringify(ticket)})});
  assert.equal(snap.v2?.fixed,fixed);assert.deepEqual(registrationSlots(snap.v2!),[]);
  assert.throws(()=>applicationSnapshot({step:8,businessName:'Synthetic Cinema',fields:JSON.stringify({...fields,category:'restaurant',services:['tickets'],v2:JSON.stringify(ticket)})}));
 }
});
