import 'reflect-metadata';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Test} from '@nestjs/testing';
import request from 'supertest';
import {CustomerAccountController} from '../src/customer/account.controller';
import {CustomerAccountService} from '../src/customer/account.service';
import {IdentityGuard} from '../src/auth/identity.guard';
import {AccountGuard} from '../src/auth/account.guard';
import {RolesGuard} from '../src/auth/roles.guard';
import {AccessService} from '../src/auth/access.service';
import {IDENTITY_VERIFIER,type VerifiedIdentity} from '../src/auth/identity.types';
import {CustomerWriteGuard} from '../src/customer/customer-write.guard';
import {DATABASE_POOL} from '../src/tokens';
import {setupApi} from '../src/main';

test('profile GET and PATCH require verified customer role and preserve existing controls',async t=>{
 const customer:VerifiedIdentity={subject:'customer-A',issuer:'https://example.invalid',audience:['faji-api'],roles:['customer'],accountType:'customer',issuedAt:1790000000,expiresAt:1990000000,sessionId:'sid'};
 let identity=customer,suspended=false,revoked=false,invalidToken=false,used=1;
 let revokedAfter:Date|null=null;
 const calls:unknown[][]=[];
 const view={displayName:'Wilson',createdAt:'2026-01-01T00:00:00.000Z'};
 const payload={displayName:'Wilson'};
 const module=await Test.createTestingModule({controllers:[CustomerAccountController],providers:[
  IdentityGuard,AccountGuard,RolesGuard,CustomerWriteGuard,
  {provide:IDENTITY_VERIFIER,useValue:{verifyAccessToken:async()=>{if(invalidToken)throw Error('invalid token');return identity;}}},
  {provide:AccessService,useValue:{state:async()=>({suspended,revokedAfter}),sessionRevoked:async()=>revoked}},
  {provide:DATABASE_POOL,useValue:{query:async()=>({rows:[{used}]})}},
  {provide:CustomerAccountService,useValue:{profile:(...args:unknown[])=>{calls.push(args);return view;},updateProfile:(...args:unknown[])=>{calls.push(args);return view;}}},
 ]}).compile();
 const app=module.createNestApplication();setupApi(app);await app.init();
 try{
  for(const method of ['get','patch'] as const){
   const send=(authenticated=true,body:object=payload)=>{
    const req=request(app.getHttpServer())[method]('/api/v1/customer/profile');
    if(authenticated)req.set('Authorization','Bearer signed.jwt.token');
    return method==='patch'?req.send(body):req;
   };
   await t.test(method+' verified customer succeeds',async()=>{
    const response=await send();assert.equal(response.status,200);assert.deepEqual(response.body,view);
    const args=calls.pop()!;
    if(method==='get')assert.deepEqual(args,[customer.subject]);
    else{assert.equal(args.length,2);assert.deepEqual(args[0],customer);assert.deepEqual({...args[1] as object},payload);}
   });
   for(const [name,fixture] of [
    ['business',{...customer,accountType:'business',roles:['business']}],
    ['admin',{...customer,accountType:'admin',roles:['platform-admin']}],
    ['customer account without role',{...customer,roles:[]}],
    ['customer account with unrelated role',{...customer,roles:['platform-admin']}],
    ['wrong account type with customer role',{...customer,accountType:'business'}],
   ] as const){
    await t.test(method+' rejects '+name,async()=>{
     identity=fixture;try{assert.equal((await send()).status,403);assert.equal(calls.length,0);}finally{identity=customer;}
    });
   }
   await t.test(method+' rejects unauthenticated and invalid token',async()=>{
    assert.equal((await send(false)).status,401);
    invalidToken=true;try{assert.equal((await send()).status,401);}finally{invalidToken=false;}
    assert.equal(calls.length,0);
   });
   await t.test(method+' rejects suspended and revoked access',async()=>{
    suspended=true;try{assert.equal((await send()).status,403);}finally{suspended=false;}
    revoked=true;try{assert.equal((await send()).status,403);}finally{revoked=false;}
    revokedAfter=new Date(customer.issuedAt*1000);try{assert.equal((await send()).status,403);}finally{revokedAfter=null;}
    assert.equal(calls.length,0);
   });
   if(method==='patch')await t.test('PATCH preserves validation and write budget',async()=>{
    for(const body of [{},{displayName:' '},{displayName:'x',roles:['customer']}]){
     assert.equal((await send(true,body)).status,400);
    }
    used=61;try{assert.equal((await send()).status,429);}finally{used=1;}
    assert.equal(calls.length,0);
   });
  }
 }finally{await app.close();}
});
