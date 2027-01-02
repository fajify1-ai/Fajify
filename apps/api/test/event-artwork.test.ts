import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {eventJpeg,submittedEventArtwork} from '../src/business/event-artwork';
const photo='data:image/jpeg;base64,'+readFileSync(resolve(__dirname,'../../ticket_web/test/fixtures/uploaded-event-jpeg.b64'),'utf8').trim();
test('bounded display artwork accepts valid JPEG and rejects malformed or active data',()=>{
 assert.ok(eventJpeg(photo));assert.ok(submittedEventArtwork('event',photo,photo));
 assert.equal(submittedEventArtwork('event',photo,undefined),undefined);
 assert.equal(submittedEventArtwork('event','', ''),null);
 for(const source of [photo.slice(0,-4),photo.replace('jpeg','svg+xml'),'data:image/jpeg;base64,/9j/'+'A'.repeat(900000),'data:image/jpeg;base64,/9j/2Q=='])
  assert.equal(eventJpeg(source),undefined);
 assert.throws(()=>submittedEventArtwork('product',photo,photo));
 assert.throws(()=>submittedEventArtwork('event','',photo));
 // Pretend an otherwise valid JPEG declares a decompression-bomb frame.
 const bytes=Buffer.from(photo.split(',')[1],'base64'),frame=bytes.indexOf(Buffer.from([255,192]));
 assert.ok(frame>0);bytes.writeUInt16BE(5000,frame+5);
 assert.equal(eventJpeg('data:image/jpeg;base64,'+bytes.toString('base64')),undefined);
});
