import 'reflect-metadata';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseV2Setup,validateV2Submission} from '../src/web-completion/v2-registration';
const setup={stage:'location',kind:'tickets',fixed:true,categoryLabel:'Concerts and parties',hours:Array.from({length:7},()=>({open:false,from:['10','00','AM'],to:['10','00','PM']})),menu:[]};
test('legacy and mobile venue submissions remain valid without invented capacity',()=>{
 for(const fixed of [true,false]){const v=parseV2Setup(JSON.stringify({...setup,fixed}));assert.equal(v.venueCapacity,undefined);validateV2Submission(v,['tickets'],'venue');}
});
test('fixed venue capacity is a positive bounded integer, not a client-side guess',()=>{
 const v=parseV2Setup(JSON.stringify({...setup,venueCapacity:120}));assert.equal(v.venueCapacity,120);validateV2Submission(v,['tickets'],'venue');
 for(const venueCapacity of [0,-1,1.5,1000001,'120',null])assert.throws(()=>parseV2Setup(JSON.stringify({...setup,venueCapacity})));
 assert.throws(()=>parseV2Setup(JSON.stringify({...setup,fixed:false,venueCapacity:120})));
 assert.throws(()=>parseV2Setup(JSON.stringify({...setup,kind:'restaurant',venueCapacity:120})));
});
