import 'reflect-metadata';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ForbiddenException} from '@nestjs/common';
import type {Pool} from 'pg';
import {AccessService} from '../src/auth/access.service';
import {ManagementService} from '../src/business/management.service';
import {BusinessService} from '../src/business/business.service';

const business='11111111-1111-4111-8111-111111111111';
const branch='22222222-2222-4222-8222-222222222222';
const eventId='33333333-3333-4333-8333-333333333333';
const actor='synthetic-owner';
const menuInput={requestKey:'44444444-4444-4444-8444-444444444444',name:'Synthetic event',description:'',category:'Events',photo:'',priceMinor:1000,published:false,kind:'event'};
const result=(rows:Record<string,unknown>[]=[])=>({rows,rowCount:rows.length});

function fixture(max:number,account:'active'|'suspended'|'missing-profile'='active'){
 let active=0,poolQueries=0,started=0;
 let allBegan!:()=>void;
 const beginBarrier=new Promise<void>(resolve=>{allBegan=resolve});
 const traces:string[][]=[];
 const revokedAfter=new Date('2026-12-01T00:00:00Z');
 async function query(sql:string,args:unknown[]=[]){
  if(sql==='BEGIN'||sql==='COMMIT'||sql==='ROLLBACK')return result();
  if(sql.startsWith('SELECT suspended,revoked_after FROM account_access'))return result([{suspended:account==='suspended',revoked_after:revokedAfter}]);
  if(sql.startsWith('SELECT suspended FROM user_profiles'))return result(account==='missing-profile'?[]:[{suspended:false}]);
  if(sql.includes('FROM active_businesses b JOIN resource_memberships'))return result([{}]);
  if(sql.startsWith('SELECT status FROM active_businesses'))return result([{status:'approved'}]);
  if(sql.startsWith('SELECT role FROM resource_memberships'))return result([{role:'owner'}]);
  if(sql.startsWith('SELECT 1 FROM business_branches'))return result([{}]);
  if(sql.startsWith('SELECT 1 FROM resource_memberships'))return result();
  if(sql.startsWith('SELECT e.*,'))return result([{catalogue_id:args[0],business_id:business,branch_id:branch,inventory:null}]);
  if(sql.startsWith('SELECT i.*,i.kind=ANY'))return result([{id:eventId}]);
  if(sql.startsWith('INSERT INTO business_catalogue('))return result([{id:eventId,published:false}]);
  if(sql.startsWith('INSERT INTO merchant_activity('))return result();
  throw new Error('Unexpected SQL in merchant pool fixture: '+sql);
 }
 const pool={
  async connect(){
   assert.ok(active<max,'fixture cannot check out more clients than capacity');
   active++;const trace:string[]=[];traces.push(trace);
   let released=false;
   return {query:async(sql:string,args:unknown[])=>{
    assert.equal(released,false);trace.push(sql);
    if(sql==='BEGIN'){started++;if(started===max)allBegan();await beginBarrier;}
    return query(sql,args);
   },release(){assert.equal(released,false);released=true;active--;trace.push('RELEASE')}};
  },
  async query(sql:string,args:unknown[]){
   poolQueries++;
   // At saturation, a nested checkout cannot succeed until its parent
   // transaction releases. Fail immediately rather than waiting 3000 ms.
   if(active===max)throw Error('nested pool checkout exhausted all clients');
   return query(sql,args);
  },
 } as unknown as Pool;
 const access=new AccessService(pool);
 return {access,management:new ManagementService(pool,access),businessService:new BusinessService(pool,access),traces,revokedAfter,active:()=>active,poolQueries:()=>poolQueries};
}
test('simultaneous ticket event projections, catalogue refresh and save fit a ten-client pool without nested checkouts',async()=>{
 const f=fixture(10);
 const all=await Promise.all([
  ...Array.from({length:8},()=>f.management.event(actor,business,branch,eventId)),
  f.businessService.items(actor,business,branch),
  f.businessService.saveMenu(actor,business,branch,menuInput),
 ]);
 assert.equal(all.length,10);
 assert.equal(f.poolQueries(),0,'every transactional account/profile check uses its own client');
 assert.equal(f.active(),0,'every transaction returned its client');
 for(const trace of f.traces){
  assert.equal(trace[0],'BEGIN');
  assert.ok(trace[1].startsWith('SELECT suspended,revoked_after FROM account_access'));
  assert.ok(trace[2].startsWith('SELECT suspended FROM user_profiles'));
  assert.ok(trace.slice(3).some(sql=>sql.includes('resource_memberships')&&sql.includes('FOR SHARE')));
  assert.deepEqual(trace.slice(-2),['COMMIT','RELEASE']);
 }
});
test('same-client merchant checks still deny suspended account or missing profile before data access or writes',async()=>{
 for(const account of ['suspended','missing-profile'] as const){
  const f=fixture(2,account);
  const all=await Promise.allSettled([f.management.event(actor,business,branch,eventId),f.businessService.saveMenu(actor,business,branch,menuInput)]);
  for(const outcome of all){assert.equal(outcome.status,'rejected');if(outcome.status==='rejected')assert.ok(outcome.reason instanceof ForbiddenException);}
  assert.equal(f.poolQueries(),0);assert.equal(f.active(),0);
  for(const trace of f.traces){
   assert.ok(trace[1].includes('account_access'));
   assert.ok(trace[2].includes('user_profiles'));
   assert.deepEqual(trace.slice(3),['ROLLBACK','RELEASE']);
  }
 }
});
test('default access-state caller still uses the pool and preserves revocation timestamp',async()=>{
 const f=fixture(10);
 assert.deepEqual(await f.access.state(actor),{suspended:false,revokedAfter:f.revokedAfter});
 assert.equal(f.poolQueries(),2);
});
