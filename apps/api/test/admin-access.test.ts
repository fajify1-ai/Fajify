import {DATABASE_POOL} from '../src/tokens';
import 'reflect-metadata';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Test} from '@nestjs/testing';
import {VersioningType} from '@nestjs/common';
import request from 'supertest';
import {AdminAccessController} from '../src/auth/admin-access.controller';
import {IdentityGuard} from '../src/auth/identity.guard';
import {AccountGuard} from '../src/auth/account.guard';
import {PrivilegedGuard} from '../src/auth/privileged.guard';
import {AdminRateGuard} from '../src/auth/admin-rate.guard';
import {AccessService} from '../src/auth/access.service';
import {IDENTITY_VERIFIER,type IdentityVerifier} from '../src/auth/identity.types';

const now=Math.floor(Date.now()/1000);
async function fixture(acr?:string,roles:string[]=['customer']){
 const events:{actor:string;subject:string;suspended:boolean}[]=[];
 const members:{actor:string;subject:string;type:string;resourceId:string;role:string;active:boolean}[]=[];
 const verifier:IdentityVerifier={verifyAccessToken:async()=>({
  subject:'admin-subject',issuer:'https://identity.example/realms/faji',audience:['faji-api'],
  expiresAt:now+300,issuedAt:acr?now-10:now-301,roles,accountType:roles.includes('platform-admin')?'admin':'customer',authorizedParty:'faji-admin-web',authContext:acr,authTime:acr?now-310:undefined
 })};
 const access={
  state:async()=>({suspended:false,revokedAfter:null}),
  setSuspended:async(actor:string,subject:string,suspended:boolean)=>{events.push({actor,subject,suspended});},
  setMembership:async(actor:string,subject:string,type:string,resourceId:string,role:string,active:boolean)=>{members.push({actor,subject,type,resourceId,role,active});},
  allowPrivilegedRequest:async()=>true
 };
 const module=await Test.createTestingModule({controllers:[AdminAccessController],providers:[{provide:DATABASE_POOL,useValue:{query:async()=>({rows:[{scope:'identity.write'}],rowCount:1})}},
  IdentityGuard,AccountGuard,PrivilegedGuard,AdminRateGuard,
  {provide:IDENTITY_VERIFIER,useValue:verifier},{provide:AccessService,useValue:access}
 ]}).compile();
 const app=module.createNestApplication();
 app.setGlobalPrefix('api');app.enableVersioning({type:VersioningType.URI,defaultVersion:'1'});
 await app.init();
 return {app,events,members};
}
test('admin mutation refuses a customer without privileged role and MFA',async()=>{
 const f=await fixture();
 try {
  const response=await request(f.app.getHttpServer()).post('/api/v1/admin/accounts/subject-2/suspension')
   .set('Authorization','Bearer synthetic.jwt.token').send({suspended:true});
  assert.equal(response.status,403);assert.equal(f.events.length,0);
 }finally{await f.app.close();}
});
test('admin mutation refuses platform-admin without completed Admin verification',async()=>{
 const f=await fixture(undefined,['platform-admin']);
 try {
  const response=await request(f.app.getHttpServer()).post('/api/v1/admin/accounts/subject-2/suspension')
   .set('Authorization','Bearer synthetic.jwt.token').send({suspended:true});
  assert.equal(response.status,401);assert.equal(f.events.length,0);
 }finally{await f.app.close();}
});
test('privileged admin can suspend another provisioned account',async()=>{
 const f=await fixture('faji-mfa',['platform-admin']);
 try {
  const response=await request(f.app.getHttpServer()).post('/api/v1/admin/accounts/subject-2/suspension')
   .set('Authorization','Bearer synthetic.jwt.token').send({suspended:true});
  assert.equal(response.status,201);
  assert.deepEqual(f.events,[{actor:'admin-subject',subject:'subject-2',suspended:true}]);
 }finally{await f.app.close();}
});

test('scoped membership mutation requires privileged admin and cannot be self-granted',async()=>{
 const f=await fixture('faji-mfa',['platform-admin']);
 const target='subject-2',resourceId='ae5d7bce-c422-4eae-bf45-e68e46c06c11';
 const input={type:'business',resourceId,role:'manager',active:true};
 try{
  const self=await request(f.app.getHttpServer()).post('/api/v1/admin/accounts/admin-subject/memberships')
    .set('Authorization','Bearer synthetic.jwt.token').send(input);
  assert.equal(self.status,400);
  const ok=await request(f.app.getHttpServer()).post('/api/v1/admin/accounts/'+target+'/memberships')
    .set('Authorization','Bearer synthetic.jwt.token').send(input);
  assert.equal(ok.status,201);
  assert.deepEqual(f.members,[{actor:'admin-subject',subject:target,...input}]);
 }finally{await f.app.close();}
});
test('customer cannot grant scoped memberships',async()=>{
 const f=await fixture('faji-mfa',['customer']);
 try{
  const res=await request(f.app.getHttpServer()).post('/api/v1/admin/accounts/other/memberships')
    .set('Authorization','Bearer synthetic.jwt.token').send({
     type:'business',resourceId:'ae5d7bce-c422-4eae-bf45-e68e46c06c11',role:'owner',active:true
    });
  assert.equal(res.status,403);
  assert.equal(f.members.length,0);
 }finally{await f.app.close();}
});
