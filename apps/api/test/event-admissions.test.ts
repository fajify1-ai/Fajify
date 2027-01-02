import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BadRequestException} from '@nestjs/common';
import type {PoolClient} from 'pg';
import {admissionsPage,readEventAdmissions} from '../src/payments/event-admissions';

test('Admission paging is strictly bounded and supports count-only reads',()=>{
 assert.deepEqual(admissionsPage({}),{limit:25,offset:0});
 assert.deepEqual(admissionsPage({limit:'0',offset:'0'}),{limit:0,offset:0});
 assert.deepEqual(admissionsPage({limit:'50',offset:'1000000'}),{limit:50,offset:1000000});
 for(const input of [{limit:'51'},{offset:'1000001'},{limit:'1.5'},{limit:'-1'},{limit:['5','25']},{limit:0},{limit:'0',offset:'1'},{search:'anything'}]){
  assert.throws(()=>admissionsPage(input),BadRequestException);
 }
});
test('Summary avoids loading guest rows; roster exposes no redeemable ticket identifiers',async()=>{
 const calls:{sql:string;params:unknown[]}[]=[];
 const ticketId='6af6dd4c-d9f5-4a89-9fb2-d273ee7b945e';
 const c={query:async(sql:string,params:unknown[])=>{
  calls.push({sql,params});
  return {rows:sql.startsWith('SELECT count')?[{total:3,checkedIn:1}]:[{id:ticketId,guest_name:'Fixture',ticket_class_name:'VIP',state:'redeemed'}]};
 }} as unknown as PoolClient;
 const scope=['merchant','branch','event'] as const;
 assert.deepEqual(await readEventAdmissions(c,...scope,{limit:0,offset:0}),{total:3,checkedIn:1,items:[],nextOffset:null});
 assert.equal(calls.length,1);assert.doesNotMatch(calls[0].sql,/guest_name|nonce|qrToken|intent_id/);
 assert.deepEqual(calls[0].params,[...scope]);
 const result=await readEventAdmissions(c,...scope,{limit:1,offset:0});
 assert.equal(result.nextOffset,1);assert.equal(result.checkedIn,1);assert.equal(result.items.length,1);
 const row=result.items[0];
 assert.deepEqual(Object.keys(row).sort(),['key','name','status','ticketClassName']);
 assert.match(row.key,/^[0-9a-f]{64}$/);assert.notEqual(row.key,ticketId);
 assert.equal(row.name,'Fixture');assert.equal(row.ticketClassName,'VIP');assert.equal(row.status,'redeemed');
 for(const call of calls){
  assert.match(call.sql,/h.business_id=\$1 AND h.branch_id=\$2 AND h.catalogue_id=\$3/);
  assert.match(call.sql,/h.kind='ticket' AND h.status='confirmed' AND t.state IN \('issued','redeemed'\)/);
 }
 assert.deepEqual(calls.at(-1)?.params,[...scope,1,0]);
 assert.deepEqual(await readEventAdmissions(c,...scope,{limit:25,offset:3}),{total:3,checkedIn:1,items:[],nextOffset:null});
});
