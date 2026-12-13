import 'reflect-metadata';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Test} from '@nestjs/testing';
import request from 'supertest';
import {AdminGovernanceController} from '../src/admin/admin-workflows.controller';
import {AdminGovernanceService} from '../src/admin/admin-governance.service';
import {AdminCommandService} from '../src/admin/admin-command.service';
import {WebCompletionService} from '../src/web-completion/service';
import {IdentityGuard} from '../src/auth/identity.guard';
import {AccountGuard} from '../src/auth/account.guard';
import {PrivilegedGuard} from '../src/auth/privileged.guard';
import {AdminRateGuard} from '../src/auth/admin-rate.guard';
import {AdminScopeGuard} from '../src/admin/admin-scope.guard';
import {AdminReadAuditGuard} from '../src/admin/admin-read-audit.guard';
import {setupApi} from '../src/main';

test('approval queue defaults to pending and history defaults to all',async()=>{
 const calls:string[][]=[];
 const builder=Test.createTestingModule({controllers:[AdminGovernanceController],providers:[
  {provide:AdminGovernanceService,useValue:{
   applications:async(_q:unknown,status:string)=>{calls.push(['queue',status]);return {items:[],nextOffset:null};},
   applicationHistory:async(_q:unknown,status:string)=>{calls.push(['history',status]);return {items:[],nextOffset:null};}
  }},
  {provide:AdminCommandService,useValue:{}},
  {provide:WebCompletionService,useValue:{}}
 ]});
 for(const guard of [IdentityGuard,AccountGuard,PrivilegedGuard,AdminRateGuard,AdminScopeGuard,AdminReadAuditGuard])
  builder.overrideGuard(guard).useValue({canActivate:()=>true});
 const module=await builder.compile();
 const app=module.createNestApplication();
 setupApi(app);await app.init();
 try{
  const base='/api/v1/admin/governance/approvals';
  for(const suffix of ['', '/history','?status=approved','/history?status=rejected'])
   assert.equal((await request(app.getHttpServer()).get(base+suffix)).status,200,suffix);
  for(const suffix of ['?status=invalid','/history?status=invalid'])
   assert.equal((await request(app.getHttpServer()).get(base+suffix)).status,400,suffix);
  assert.deepEqual(calls,[['queue','pending'],['history','all'],['queue','approved'],['history','rejected']]);
 }finally{await app.close();}
});
