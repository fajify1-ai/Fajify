import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applicationSnapshot,canonicalCorrectionData,correctionDraft} from '../src/web-completion/onboarding';
const fields={category:'restaurant',services:['ordering','reservations'],scale:'small',fullName:' Ada Merchant ',email:'ada@example.test',phone:'+2348012345678',regNum:'',bizAddr:'12 Real Street',city:'Lagos',lga:'Lekki',landmark:''};
const complete={step:8,businessName:' A merchant ',fields:JSON.stringify(fields)};
test('application snapshots validate and normalize all merchant application sections without asserting identity verification',()=>{
 const snapshot=applicationSnapshot(complete);assert.equal(snapshot.businessName,'A merchant');assert.equal(snapshot.contact.fullName,'Ada Merchant');assert.deepEqual(snapshot.services,['ordering','reservations']);assert.equal(snapshot.verificationStatus,'not_reviewed');
 for(const override of [{step:7},{businessName:'x'},{fields:'null'},{fields:'invalid JSON'},...Object.entries({category:'unsupported',services:[],scale:'wrong',fullName:'',email:'invalid',phone:'bad',bizAddr:'',city:'',lga:''}).map(([key,value])=>({fields:JSON.stringify({...fields,[key]:value})}))])assert.throws(()=>applicationSnapshot({...complete,...override}));
});

test('application contact phone rejects incomplete numbers and accepts local and international formats',()=>{
 const submit=(phone:string)=>applicationSnapshot({...complete,fields:JSON.stringify({...fields,phone})});
 for(const phone of ['8012345','+2348012345','0801234567','+++++++++++'])assert.throws(()=>submit(phone));
 for(const phone of ['0801 234 5678','+234 801 234 5678','+44 7700 900123'])assert.equal(submit(phone).contact.phone,phone);
});

test('V2 can omit subtype and size without weakening required business evidence and services',()=>{
 const hours=Array.from({length:7},()=>({open:true,from:['9','00','AM'],to:['5','00','PM']}));
 const make=(kind:'restaurant'|'tickets',override:Record<string,unknown>={})=>({...complete,fields:JSON.stringify({...fields,category:'other',services:[kind==='restaurant'?'reservations':'tickets'],scale:'',v2:JSON.stringify({stage:'location',kind,fixed:true,categoryLabel:'',hours,menu:[]}),...override})});
 for(const kind of ['restaurant','tickets'] as const){const snapshot=applicationSnapshot(make(kind));assert.equal(snapshot.category,'other');assert.equal(snapshot.scale,'');assert.equal(snapshot.v2?.categoryLabel,'');assert.throws(()=>applicationSnapshot(make(kind,{category:'cinema'})));assert.throws(()=>applicationSnapshot(make(kind,{scale:'wrong'})));assert.throws(()=>applicationSnapshot(make(kind,{services:[]})));if(kind==='restaurant')assert.throws(()=>applicationSnapshot(make(kind,{bizAddr:''})));else assert.equal(applicationSnapshot(make(kind,{bizAddr:'',city:'',lga:''})).business.address,''); }
 const legacy={...complete,fields:JSON.stringify({...fields,scale:''})};assert.throws(()=>applicationSnapshot(legacy));assert.equal(applicationSnapshot(legacy,true).scale,'');
});

test('optional CAC certificate name is preserved without changing older applications',()=>{
 const legacy=applicationSnapshot(complete);
 assert.equal(legacy.business.certificateName,undefined);
 const snapshot=applicationSnapshot({...complete,fields:JSON.stringify({...fields,regNum:'RC1234567',certificateName:'Registered Legal Name Ltd'})});
 assert.equal(snapshot.business.certificateName,'Registered Legal Name Ltd');
 assert.equal(JSON.parse(correctionDraft(snapshot.businessName,snapshot).fields).certificateName,'Registered Legal Name Ltd');
 for(const invalid of ['x','a'.repeat(121),'Company\nName',5])assert.throws(()=>applicationSnapshot({...complete,fields:JSON.stringify({...fields,regNum:'RC1234567',certificateName:invalid})}));
 assert.throws(()=>applicationSnapshot({...complete,fields:JSON.stringify({...fields,regNum:'',certificateName:'Company Ltd'})}));
});

 test('obsolete V2 correction drafts retain ticketing mode, deferred location and original setup',()=>{
 const hours=Array.from({length:7},()=>({open:true,from:['9','00','AM'],to:['5','00','PM']}));
 const original=applicationSnapshot({...complete,fields:JSON.stringify({...fields,category:'other',services:['tickets'],scale:'',bizAddr:'',city:'',lga:'',regNum:'RC1234567',certificateName:'Registered legal name',v2:JSON.stringify({stage:'location',kind:'tickets',fixed:false,categoryLabel:'',hours,menu:[],locationDeferred:true})})});
 const {v2:_,...old}=JSON.parse(correctionDraft(original.businessName,original).fields);
 const draft={step:8,businessName:'Corrected venue',fields:JSON.stringify({...old,category:'restaurant',services:['ordering'],scale:'medium',bizAddr:'Unreviewed address',city:'Unreviewed city',lga:'Unreviewed area',latitude:6.6,longitude:3.35})};
 const canonical=canonicalCorrectionData(draft,original);
 const corrected=applicationSnapshot(canonical);
 assert.equal(corrected.businessName,'Corrected venue');assert.deepEqual(corrected.v2,original.v2);assert.equal(corrected.category,original.category);assert.deepEqual(corrected.services,original.services);assert.equal(corrected.scale,'');assert.deepEqual(corrected.location,original.location);assert.equal(corrected.business.address,original.business.address);assert.equal(corrected.business.certificateName,original.business.certificateName);
 assert.deepEqual(canonicalCorrectionData(draft,applicationSnapshot(complete)),draft,'Legacy corrections retain their existing behavior');
 });
