import 'reflect-metadata';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {Test} from '@nestjs/testing';
import request from 'supertest';
import {MarketplaceController} from '../src/customer/marketplace.controller';
import {MarketplaceService} from '../src/customer/marketplace.service';
import {brandedVenueCover,approvedPublicMediaUrl} from '../src/customer/venue-cover';
import {setupApi} from '../src/main';

const id='ae5d7bce-c422-4eae-bf45-e68e46c06c11';
const encoded=readFileSync(resolve(__dirname,'../../customer_web/test/fixtures/venue-cover.b64'),'utf8').trim();
const dataImage='data:image/jpeg;base64,'+encoded;

test('a public cover accepts bounded JPEG bytes or an unsigned approved HTTPS branch asset',()=>{
 assert.deepEqual(brandedVenueCover(dataImage),Buffer.from(encoded,'base64'));
 for(const data of [dataImage.slice(0,-8),'data:image/svg+xml;base64,'+encoded,'data:image/jpeg;base64,/9j/'+ 'A'.repeat(44000)])
  assert.equal(brandedVenueCover(data),undefined);
 const hosts=['example.invalid'];
 assert.equal(approvedPublicMediaUrl('https://example.invalid/venue.jpg',hosts),true);
 for(const url of ['http://example.invalid/venue.jpg','https://example.invalid/private?signature=secret','https://cdn.example.invalid/venue.jpg','https://user@example.invalid/venue.jpg','https://example.invalid:9000/venue.jpg','not a URL'])
  assert.equal(approvedPublicMediaUrl(url,hosts),false);
});

test('venue discovery keeps published cover bytes separate and emits only an eligible cover descriptor',async()=>{
 const hosts=process.env.PUBLIC_MEDIA_HOSTS;
 process.env.PUBLIC_MEDIA_HOSTS='photos.example.invalid';
 const queries:string[]=[];
 const rows=[
  {id,name:'Gallery venue',hasBrandCover:true,externalCoverCandidates:[{url:'https://photos.example.invalid/secondary.jpg',alt:'Secondary'}]},
  {id:'external',name:'External venue',hasBrandCover:false,externalCoverCandidates:[{url:'https://elsewhere.example.invalid/private.jpg',alt:'Reject this'},{url:'https://photos.example.invalid/front.jpg',alt:'Front entrance'}]},
  {id:'without',name:'No media venue',hasBrandCover:false,externalCoverCandidates:[]},
 ];
 const result=new MarketplaceService({query:async(sql:string)=>{
  queries.push(sql);return {rows};
 }} as never,{} as never);
 try{
  const venues=await result.venues({limit:20,offset:0});
  assert.equal(queries.length,1);
  assert.match(queries[0],/media\.branch_id=b\.id\s+AND media\.business_id=b\.business_id\s+AND media\.catalogue_id IS NULL/);
  assert.match(queries[0],/b\.active AND m\.status='approved'/);
  assert.match(queries[0],/i\.active AND i\.published/);
  assert.deepEqual(venues.items.map(v=>v.cover),[{url:`/api/v1/discovery/venues/${id}/cover`,alt:''},{url:'https://photos.example.invalid/front.jpg',alt:'Front entrance'},null]);
  assert.ok(venues.items.every(v=>!('externalCoverCandidates' in v)&&!('hasBrandCover' in v)));
  assert.doesNotMatch(JSON.stringify(venues),/data:image|secondary|elsewhere/);
 }finally{if(hosts===undefined)delete process.env.PUBLIC_MEDIA_HOSTS;else process.env.PUBLIC_MEDIA_HOSTS=hosts;}
});

test('public venue cover HTTP response streams JPEG only and uses the existing discovery gate',async()=>{
 let visible=true;
 const queries:string[]=[];
 const service=new MarketplaceService({query:async(sql:string)=>{
  queries.push(sql);return {rows:visible?[{image:dataImage}]:[]};
 }} as never,{} as never);
 const module=await Test.createTestingModule({controllers:[MarketplaceController],providers:[{provide:MarketplaceService,useValue:service}]}).compile();
 const app=module.createNestApplication();setupApi(app);await app.init();
 try{
  const http=app.getHttpServer(),path=`/api/v1/discovery/venues/${id}/cover`;
  const picture=await request(http).get(path);
  assert.equal(picture.status,200);
  assert.equal(picture.headers['content-type'],'image/jpeg');
  assert.equal(picture.headers['x-content-type-options'],'nosniff');
  assert.equal(picture.headers['cache-control'],'no-store');
  assert.deepEqual(picture.body,Buffer.from(encoded,'base64'));
  assert.match(queries[0],/b\.active AND m\.status='approved'/);
  assert.match(queries[0],/i\.active AND i\.published/);
  visible=false;
  assert.equal((await request(http).get(path)).status,404);
  assert.equal((await request(http).get('/api/v1/discovery/venues/not-a-uuid/cover')).status,400);
  assert.equal(queries.length,2);
 }finally{await app.close();}
});
