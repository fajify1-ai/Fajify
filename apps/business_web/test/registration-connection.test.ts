import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildDraft,legacyCategory,normalizePhone,validPhone,weeklySlots,type Setup,type DraftFields} from '../connected/registrationConnection';
const setup:Setup={stage:'payout',kind:'restaurant',fixed:true,categoryLabel:'Bar',hours:Array.from({length:7},(_,i)=>({open:i===6,from:['10','00','PM'],to:['2','00','AM']})),menu:[]};
const fields:DraftFields={category:'restaurant',services:['reservations'],scale:'small',fullName:'Merchant',email:'owner@example.test',phone:'+2348012345678',regNum:'',bizAddr:'Street',city:'Lagos',lga:'Ikeja',landmark:'',idType:'business_nin'};
test('draft revision and displayed registration steps are separately translated into legacy contract',()=>{
 const saved=buildDraft(7,'Merchant place',fields,setup);
 assert.equal(saved.revision,7);assert.equal(saved.step,6);
 assert.equal(JSON.parse(JSON.parse(saved.fields).v2).stage,'payout');
 assert.equal(buildDraft(7,'Merchant place',fields,{...setup,stage:'location'},true).step,8);
 assert.equal(legacyCategory('restaurant','Hotel'),'hotel');
});
test('non-business credentials are never copied into persisted draft',()=>{
 const extra={...fields,password:'hidden',otp:'987654',nin:'00000000000',dateOfBirth:'1990-01-15',ninSlip:'private-slip',selfie:'private-selfie',accountNumber:'0000000000'};
 const draft=buildDraft(0,'Merchant place',extra,setup),persisted=JSON.parse(draft.fields),serialized=JSON.stringify(draft);
 for(const key of ['password','otp','nin','dateOfBirth','ninSlip','selfie','accountNumber'])assert.ok(!(key in persisted));
 for(const value of ['hidden','987654','00000000000','1990-01-15','private-slip','private-selfie','0000000000'])assert.ok(!serialized.includes(value));
});
test('phone normalization and overnight Sunday hours',()=>{
 assert.equal(normalizePhone('0801 234 5678'),'+2348012345678');
 assert.ok(validPhone('08012345678'));assert.ok(!validPhone('1234567'));
 assert.deepEqual(weeklySlots(setup.hours),[{weekday:0,opensMinute:1320,closesMinute:1440},{weekday:1,opensMinute:0,closesMinute:120}]);
});

test('no subtype is invented for a reservation or ticketing business',()=>{assert.equal(legacyCategory('restaurant',''),'other');assert.equal(legacyCategory('tickets',''),'other');assert.equal(legacyCategory('tickets','Cinema'),'cinema');});

test('a certificate name is saved separately from business display name',()=>{
 const saved=buildDraft(7,'Public business name',{...fields,regNum:'RC1234567',certificateName:'Registered Legal Name Ltd',idType:'business_registration'},setup);
 assert.equal(saved.businessName,'Public business name');
 assert.equal(JSON.parse(saved.fields).certificateName,'Registered Legal Name Ltd');
 assert.equal(JSON.parse(buildDraft(7,'Public business name',fields,setup).fields).certificateName,undefined);
});
