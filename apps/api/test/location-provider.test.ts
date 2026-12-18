import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {BadRequestException,ServiceUnavailableException} from '@nestjs/common';
import type {MappingBudget} from '../src/location/mapping-budget';
import {GooglePlaces} from '../src/location/location-provider';

test('location provider translates text search and reverse lookup into valid coordinates',async t=>{
 const original=process.env.FAJI_GOOGLE_MAPS_SERVER_KEY;
 t.after(()=>{if(original===undefined)delete process.env.FAJI_GOOGLE_MAPS_SERVER_KEY;else process.env.FAJI_GOOGLE_MAPS_SERVER_KEY=original;});
 delete process.env.FAJI_GOOGLE_MAPS_SERVER_KEY;
 const reserve=t.mock.fn<MappingBudget['reserve']>(async()=>{});
 const provider=new GooglePlaces({reserve,settings:async()=>null} as unknown as MappingBudget);
 await assert.rejects(provider.search({query:'Synthetic premises'}),ServiceUnavailableException);
 process.env.FAJI_GOOGLE_MAPS_SERVER_KEY='synthetic-test-key';
 const request=t.mock.method(globalThis,'fetch',async(input:URL|string,options?:RequestInit)=>{
  const url=new URL(input);
  if(url.hostname==='places.googleapis.com'){
   assert.equal(options?.method,'POST');
   assert.equal(JSON.parse(String(options?.body)).textQuery,'Synthetic premises');
   return Response.json({places:[
    {formattedAddress:'12 Example Road',location:{latitude:6.52,longitude:3.38},addressComponents:[{longText:'Lagos',types:['locality']},{longText:'Lekki',types:['sublocality_level_1']}]},
    {formattedAddress:'Invalid fixture',location:{latitude:95,longitude:3}},
   ]});
  }
  assert.equal(url.hostname,'maps.googleapis.com');
  assert.equal(url.searchParams.get('latlng'),'0,0');
  return Response.json({status:'OK',results:[{formatted_address:'Mocked result',address_components:[{long_name:'Abuja',types:['locality']},{long_name:'Wuse',types:['neighborhood']}]}]});
 });
 assert.deepEqual(await provider.search({query:'Synthetic premises'}),[{address:'12 Example Road',latitude:6.52,longitude:3.38,city:'Lagos',area:'Lekki'}]);
 assert.deepEqual(await provider.search({latitude:0,longitude:0}),[{address:'Mocked result',latitude:0,longitude:0,city:'Abuja',area:'Wuse'}]);
 await assert.rejects(provider.search({latitude:0}),BadRequestException);
 await assert.rejects(provider.search({query:'Both inputs',latitude:0,longitude:0}),BadRequestException);
 assert.deepEqual(reserve.mock.calls.map(call=>call.arguments[0]),['text_search','reverse_geocode']);
 assert.equal(request.mock.callCount(),2);
 request.mock.mockImplementation(async()=>new Response(null,{status:429}));
 await assert.rejects(provider.search({query:'Synthetic premises'}),ServiceUnavailableException);
 reserve.mock.mockImplementation(async()=>{throw new ServiceUnavailableException('Optional lookup disabled');});
 await assert.rejects(provider.search({query:'Synthetic premises'}),ServiceUnavailableException);
 assert.equal(request.mock.callCount(),3);
});
