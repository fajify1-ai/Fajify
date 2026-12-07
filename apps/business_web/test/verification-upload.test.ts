import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeVerificationFilename,verificationUploadPayload,validVerificationFile} from '../connected/verificationUpload';

test('normalizes ordinary, accented, special, long and empty filenames to the API allowlist',()=>{
 const cases=[["Ada's CAC.pdf","Ada_s CAC.pdf"],['Beauty & Spa.jpg','Beauty _ Spa.jpg'],['Café Registration.pdf','Cafe Registration.pdf'],['Business #1.png','Business _1.png'],['CAC Certificate.pdf','CAC Certificate.pdf'],['Business (1).jpg','Business (1).jpg'],['../CAC.pdf','CAC.pdf'],['','document.pdf'],['你好.pdf','document.pdf']];
 for(const [input,expected] of cases){const actual=normalizeVerificationFilename(input,'application/pdf');assert.equal(actual,expected);assert.match(actual,/^[\w .()-]+$/);assert.equal(normalizeVerificationFilename(actual,'application/pdf'),actual);}
 const long=normalizeVerificationFilename('a'.repeat(250)+'.pdf','application/pdf');
 assert.equal(long.length,120);assert.ok(long.endsWith('.pdf'));
});

test('onboarding, correction, KYC and photo payloads retain original File and bytes',async()=>{
 const bytes=Uint8Array.from([37,80,68,70,45,1,2,3]);
 const file=new File([bytes],"Ada's CAC.pdf",{type:'application/pdf'});
 for(const type of [undefined,'business_registration','business_nin','business_passport','business_drivers_license']){
  const payload=await verificationUploadPayload(file,type);
  assert.equal(payload.name,'Ada_s CAC.pdf');assert.equal(payload.documentType,type);
  assert.deepEqual(Buffer.from(payload.base64,'base64'),Buffer.from(bytes));
  assert.equal(file.name,"Ada's CAC.pdf");
 }
 const photo=new File([Uint8Array.from([137,80,78,71,13,10,26,10])],'Café #1.png',{type:'image/png'});
 assert.equal((await verificationUploadPayload(photo,'business_photo')).name,'Cafe _1.png');
});

test('rejects unsupported MIME, undersized, oversized and mismatched evidence',async()=>{
 const bytes=new Uint8Array(8);
 const pdf=new File([bytes],'a.pdf',{type:'application/pdf'});
 await assert.rejects(verificationUploadPayload(pdf,'business_photo'));
 await assert.rejects(verificationUploadPayload(new File([bytes],'a.exe',{type:'application/octet-stream'})));
 await assert.rejects(verificationUploadPayload(new File(['a'],'a.pdf',{type:'application/pdf'})));
 const oversized=new File([new Uint8Array(5*1024*1024+1)],'a.pdf',{type:'application/pdf'});
 assert.equal(validVerificationFile(oversized,['application/pdf']),false);
 await assert.rejects(verificationUploadPayload(oversized));
});

test('all three upload call sites use the shared payload builder',()=>{
 const client=readFileSync(new URL('../connected/Client.tsx',import.meta.url),'utf8');
 const recovery=readFileSync(new URL('../connected/ApplicationRecovery.tsx',import.meta.url),'utf8');
 assert.match(client,/verificationUploadPayload\(file,documentType\)/);
 assert.match(recovery,/verificationUploadPayload\(file\)/);
 assert.match(recovery,/verificationUploadPayload\(file,type\)/);
 assert.doesNotMatch(client+recovery,/name:\s*file\.name/);
});
