import {test} from 'node:test';
import assert from 'node:assert/strict';
import {discoveryVenueCover} from '../webapp/venue-cover';

test('Customer discovery maps its own published asset and safe HTTPS photos without stock or invalid fallbacks',()=>{
 const id='ae5d7bce-c422-4eae-bf45-e68e46c06c11';
 assert.deepEqual(discoveryVenueCover({id,cover:{url:`/api/v1/discovery/venues/${id}/cover`,alt:''}}),{
  image:`/api/platform/discovery/venues/${id}/cover`,coverAlt:'',
 });
 assert.deepEqual(discoveryVenueCover({id,cover:{url:'https://media.example.invalid/cover.jpg',alt:'Entrance'}}),{
  image:'https://media.example.invalid/cover.jpg',coverAlt:'Entrance',
 });
 for(const cover of [null,undefined,...['/api/v1/admin/documents','https://someone@example.invalid/photo.jpg','https://example.invalid/photo.jpg?signature=secret','data:image/svg+xml;base64,c2VjcmV0','//untrusted.example.invalid/photo.jpg'].map(url=>({url,alt:'Do not use'}))])
  assert.deepEqual(discoveryVenueCover({id,cover}),{image:'',coverAlt:''});
});
