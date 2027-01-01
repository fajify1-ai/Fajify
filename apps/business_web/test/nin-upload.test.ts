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
 await assert.rejects(prepareNinEvidence(new File([Buffer.alloc(2*1024*1024+1)],'large.jpg',{type:'image/jpeg'}),'selfie'),/up to 2 MB/);
});
