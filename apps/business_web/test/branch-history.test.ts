import test from 'node:test';
import assert from 'node:assert/strict';
import {readIndex} from '../connected/branchHistory';
import {subscribeBranchChanges} from '../connected/branchChanges';

test('active orders and calendar walk only their own cursor and reject cursor loops',async()=>{
 for(const path of ['branch/reservations/calendar','branch/orders/page?active=true&limit=100']){
  const urls:string[]=[];
  const rows=await readIndex(path,new AbortController().signal,async url=>{
   urls.push(url);
   return {items:[{id:String(urls.length)}],nextCursor:urls.length===1?'uuid':null};
  });
  assert.deepEqual(rows,[{id:'1'},{id:'2'}]);
  assert.deepEqual(urls,[path,path+(path.includes('?')?'&':'?')+'before=uuid']);
  await assert.rejects(readIndex(path,new AbortController().signal,async()=>({items:[],nextCursor:'stuck'})),/cursor/);
 }
});
test('switching branches aborts before another index page can be fetched',async()=>{
 const controller=new AbortController();
 let calls=0;
 await assert.rejects(readIndex('branch',controller.signal,async()=>{
  calls++;controller.abort();return {items:[{id:'a'}],nextCursor:'a'};
 }),{name:'AbortError'});
 assert.equal(calls,1);
});
test('only the active visible stream can invalidate a scoped read',()=>{
 const visibility=Object.assign(new EventTarget(),{hidden:false});
 let changes=0,closed=0;
 const streams:EventSource[]=[];
 const stop=subscribeBranchChanges('branch',()=>changes++,visibility as Document,url=>{
  assert.equal(url,'/api/platform/branch/changes');
  const stream={close:()=>closed++} as EventSource;
  streams.push(stream);return stream;
 });
 const send=(i:number,data='changed')=>streams[i].onmessage?.(new MessageEvent('message',{data}));
 send(0,'unknown');send(0);assert.equal(changes,1);
 visibility.hidden=true;visibility.dispatchEvent(new Event('visibilitychange'));send(0);
 visibility.hidden=false;visibility.dispatchEvent(new Event('visibilitychange'));send(0);send(1);
 assert.equal(changes,2);
 stop();send(1);assert.equal(closed,2);assert.equal(changes,2);
});
