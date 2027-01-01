import {test} from 'node:test';
import assert from 'node:assert/strict';
import {completeNinFile,prepareNinEvidence} from '../connected/ninUpload';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jF9sAAAAASUVORK5CYII=','base64');
test('owner evidence uses the exact secure API file limits and preserves complete documents',async()=>{
 const pdf=Buffer.from('%PDF-1.4\nSynthetic identity slip\n%%EOF');
 for(const [bytes,mime,kind] of [[png,'image/png','selfie'],[pdf,'application/pdf','slip']] as const){
  assert.equal(completeNinFile(bytes,mime),true);
  const file=await prepareNinEvidence(new File([bytes],'synthetic',{type:mime}),kind);
  assert.deepEqual(Buffer.from(await file.arrayBuffer()),bytes);
 }
 assert.equal(completeNinFile(Buffer.concat([png,Buffer.from('metadata')]),'image/png'),false);
 await assert.rejects(prepareNinEvidence(new File(['%PDF-1.4\nIncomplete'],'slip.pdf',{type:'application/pdf'}),'slip'),/PDF is incomplete/);
 await assert.rejects(prepareNinEvidence(new File([pdf],'selfie.pdf',{type:'application/pdf'}),'selfie'),/JPEG or PNG selfie/);
 await assert.rejects(prepareNinEvidence(new File([Buffer.alloc(5*1024*1024+1)],'large.jpg',{type:'image/jpeg'}),'selfie'),/up to 5 MB/);
});

test('trailing Android container bytes are removed without canvas, scaling or recompression',async()=>{
 const padded=Buffer.concat([png,Buffer.from('motion photo metadata')]);
 const still=await prepareNinEvidence(new File([padded],'owner.png',{type:'image/png'}),'selfie');
 assert.deepEqual(Buffer.from(await still.arrayBuffer()),png);
 // Complete JPEG structure with an embedded thumbnail marker and stuffed scan bytes.
 const jpeg=Buffer.from('ffd8ffe00006ffd90000ffda0002ff00ff00ffd9','hex');
 const photo=await prepareNinEvidence(new File([Buffer.concat([jpeg,Buffer.from('motion photo payload')])],'owner.jpg',{type:'image/jpeg'}),'selfie');
 assert.deepEqual(Buffer.from(await photo.arrayBuffer()),jpeg);
 await assert.rejects(prepareNinEvidence(new File([jpeg.subarray(0,-2)],'broken.jpg',{type:'image/jpeg'}),'selfie'),/incomplete/);
 const exact=Buffer.concat([Buffer.from('%PDF-1.4\n'),Buffer.alloc(5*1024*1024-14,32),Buffer.from('%%EOF')]);
 assert.equal(exact.length,5*1024*1024);
 assert.equal((await prepareNinEvidence(new File([exact],'slip.pdf',{type:'application/pdf'}),'slip')).size,exact.length);
});
