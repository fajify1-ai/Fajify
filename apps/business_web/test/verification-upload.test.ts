import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeVerificationFilename,verificationUploadPayload} from '../connected/verificationUpload';

test('verification filenames normalize to backend-safe names',()=>{
 assert.equal(normalizeVerificationFilename("Ada's CAC.pdf",'application/pdf'),'Ada_s CAC.pdf');
 assert.equal(normalizeVerificationFilename('CAC & CO.pdf','application/pdf'),'CAC _ CO.pdf');
 assert.equal(normalizeVerificationFilename('Café résumé.png','image/png'),'Cafe resume.png');
 assert.equal(normalizeVerificationFilename('valid-file (1).jpg','image/jpeg'),'valid-file (1).jpg');
 assert.equal(normalizeVerificationFilename('../../outside/report.pdf','application/pdf'),'report.pdf');
 assert.equal(normalizeVerificationFilename('C:\\docs\\CAC.pdf','application/pdf'),'CAC.pdf');
 assert.equal(normalizeVerificationFilename('💼','application/pdf'),'document.pdf');
 assert.equal(normalizeVerificationFilename('','application/pdf'),'document.pdf');
 const long=normalizeVerificationFilename(`${'A'.repeat(200)}.pdf`,'application/pdf');
 assert.equal(long.length,120);
 assert.match(long,/\.pdf$/);
 assert.match(normalizeVerificationFilename("Ada's CAC.pdf",'application/pdf'),/^[A-Za-z0-9 _.()-]+$/);
});

test('verification payload preserves document bytes, MIME type, and classification',async()=>{
 const bytes=Uint8Array.from([0,1,255,42,19,7,9,10]);
 const file=new File([bytes],"Ada's CAC.pdf",{type:'application/pdf'});
 const payload=await verificationUploadPayload(file,'business_registration');
 assert.equal(payload.name,'Ada_s CAC.pdf');
 assert.equal(payload.mime,'application/pdf');
 assert.equal(payload.documentType,'business_registration');
 assert.equal(payload.base64,Buffer.from(bytes).toString('base64'));
});

test('account identity uploads normalize names without adding a business classification',async()=>{
 const bytes=Uint8Array.from([0,1,255,42,19,7,9,10]);
 const file=new File([bytes],"Ada's ID.pdf",{type:'application/pdf'});
 const payload=await verificationUploadPayload(file);
 assert.equal(payload.name,'Ada_s ID.pdf');
 assert.equal(payload.mime,'application/pdf');
 assert.equal('documentType' in payload,false);
 assert.equal(payload.base64,Buffer.from(bytes).toString('base64'));
});
