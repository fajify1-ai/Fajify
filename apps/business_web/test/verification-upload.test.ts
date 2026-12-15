import {test} from 'node:test';
import assert from 'node:assert/strict';
import {snapshotEvidence,normalizeVerificationFilename,verificationUploadPayload,validVerificationFile} from '../connected/verificationUpload';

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

test('filename normalization covers unicode, separators, classifications and file limits',()=>{
 const cases=[
 ['Café résumé.png','image/png','Cafe resume.png'],
 ['你好.pdf','application/pdf','document.pdf'],
 ['../../outside/report.pdf','application/pdf','report.pdf'],
 ['C:\\docs\\CAC.pdf','application/pdf','CAC.pdf'],
 ] as const;
 for(const [name,mime,expected] of cases){
 assert.equal(normalizeVerificationFilename(name,mime),expected);
 }
 const long=normalizeVerificationFilename(`${'A'.repeat(250)}.pdf`,'application/pdf');
 assert.equal(long.length,120);
 assert.ok(long.endsWith('.pdf'));

 const bytes=new Uint8Array(8);
 assert.equal(validVerificationFile(new File([bytes],'CAC.pdf',{type:'application/pdf'}),['application/pdf']),true);
 assert.equal(validVerificationFile(new File([bytes],'photo.png',{type:'image/png'}),['image/png']),true);
 assert.equal(validVerificationFile(new File([bytes],'video.mp4',{type:'video/mp4'}),['video/mp4']),true);
 assert.equal(validVerificationFile(new File([bytes],'a.exe',{type:'application/octet-stream'}),['application/pdf']),false);
 assert.equal(validVerificationFile(new File([new Uint8Array(7)],'tiny.pdf',{type:'application/pdf'}),['application/pdf']),false);
 assert.equal(validVerificationFile(new File([new Uint8Array(5*1024*1024+1)],'large.pdf',{type:'application/pdf'}),['application/pdf']),false);
});

test('verification survives loss of gallery access after selection',async()=>{
 const original=new File(['%PDF-1.4 test'],'ID.pdf',{type:'application/pdf'});
 const copy=await snapshotEvidence(original);
 original.arrayBuffer=async()=>{throw new DOMException('Permission expired','NotReadableError');};
 assert.equal((await verificationUploadPayload(copy)).base64,Buffer.from('%PDF-1.4 test').toString('base64'));
 await assert.rejects(snapshotEvidence(original),/select it again from Files/);
 await assert.rejects(snapshotEvidence(new File(['invalid image'],'photo.jpg',{type:'image/jpeg'})),/format/);
});
