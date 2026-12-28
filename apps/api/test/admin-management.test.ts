import 'reflect-metadata';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ForbiddenException,ConflictException,NotFoundException} from '@nestjs/common';
import type {Pool} from 'pg';
import type {VerifiedIdentity} from '../src/auth/identity.types';
import {AdminAccessController} from '../src/admin/admin-access.controller';
import type {BetterAuthService} from '../src/auth/better-auth.service';
import {AdminAccessService,PlatformAdminOwnerGuard} from '../src/admin/admin-access.service';
import type {AdminAccessInput} from '../src/admin/admin-access.dto';
import type {AdminCommandService} from '../src/admin/admin-command.service';
import {DATABASE_POOL} from '../src/tokens';

const identity:VerifiedIdentity={
 subject:'owner-subject',issuer:'https://identity.example',audience:['faji-api'],
 issuedAt:Math.floor(Date.now()/1000)-10,expiresAt:Math.floor(Date.now()/1000)+300,roles:['platform-admin']
};
const input:AdminAccessInput={
 email:'new-admin@example.com',platformAdmin:true,scopes:['operations.read','waitlist.read'],
 reason:'Grant waitlist review access',requestKey:'access-change-1'
};

function withOwnerEmail(){
 const original=process.env.FAJI_PLATFORM_ADMIN_OWNER_EMAIL;
 process.env.FAJI_PLATFORM_ADMIN_OWNER_EMAIL='fajify1@gmail.com';
 return ()=>{if(original===undefined)delete process.env.FAJI_PLATFORM_ADMIN_OWNER_EMAIL;else process.env.FAJI_PLATFORM_ADMIN_OWNER_EMAIL=original;};
}

test('only the configured, verified active platform admin passes the owner guard',async()=>{
 const restore=withOwnerEmail();
 const queries:Array<{sql:string;params:unknown[]|undefined}>=[];
 const pool={query:async(sql:string,params?:unknown[])=>{queries.push({sql,params});return {rows:[],rowCount:1};}} as unknown as Pool;
 const guard=new PlatformAdminOwnerGuard(pool);
 const context={
  switchToHttp:()=>({getRequest:()=>({identity})})
 } as unknown as import('@nestjs/common').ExecutionContext;
 try{
  assert.equal(await guard.canActivate(context),true);
  assert.deepEqual(queries[0].params,[identity.subject,'fajify1@gmail.com']);
  assert.match(queries[0].sql,/platform_admin_owner/);
  assert.match(queries[0].sql,/email_verified=true/);
  assert.match(queries[0].sql,/suspended=false/);
 }finally{restore();}
});

test('owner guard denies identities that do not match the configured owner record',async()=>{
 const restore=withOwnerEmail();
 const pool={query:async()=>({rows:[],rowCount:0})} as unknown as Pool;
 const guard=new PlatformAdminOwnerGuard(pool);
 const context={switchToHttp:()=>({getRequest:()=>({identity})})} as unknown as import('@nestjs/common').ExecutionContext;
 try{await assert.rejects(guard.canActivate(context),ForbiddenException);}
 finally{restore();}
});

test('admin access management resolves verified email and invokes the audited database command',async()=>{
 const queries:Array<{sql:string;params:unknown[]|undefined}>=[];
 const pool={query:async(sql:string,params?:unknown[])=>{
  queries.push({sql,params});
  return {rows:[{id:'target-subject',email_verified:true,user_type:'admin',access_type:'admin'}],rowCount:1};
 }} as unknown as Pool;
 let command:Record<string,unknown>|undefined;
 const commands={
  execute:async(input:Record<string,unknown>,run:(client:unknown)=>Promise<unknown>)=>{
   command=input;
   return run({query:async(sql:string,params:unknown[])=>{
    queries.push({sql,params});
    return {rows:[{changed:true}],rowCount:1};
   }});
  }
 } as unknown as AdminCommandService;
 const service=new AdminAccessService(pool,commands);
 const result=await service.setAccess(identity,input);
 assert.deepEqual(result,{changed:true});
 assert.deepEqual(queries[0].params,['new-admin@example.com']);
 assert.deepEqual(queries[1].params,[
  identity.subject,'target-subject',true,['operations.read','waitlist.read'],'Grant waitlist review access'
 ]);
 assert.equal(command?.operation,'admin.access.set');
 assert.equal(command?.actor,identity.subject);
 assert.equal(command?.resourceId,'target-subject');
});

test('admin access management prevents self-change and rejects unverified accounts',async()=>{
 const pool={query:async(_sql:string,params?:unknown[])=>{
  if(params?.[0]==='owner@example.com')return {rows:[{id:identity.subject,email_verified:true,user_type:'admin',access_type:'admin'}],rowCount:1};
  return {rows:[{id:'unverified-subject',email_verified:false,user_type:'admin',access_type:'admin'}],rowCount:1};
 }} as unknown as Pool;
 const commands={execute:async()=>{throw new Error('must not execute');}} as unknown as AdminCommandService;
 const service=new AdminAccessService(pool,commands);
 await assert.rejects(service.setAccess(identity,{...input,email:'owner@example.com'}),ConflictException);
 await assert.rejects(service.setAccess(identity,input),ConflictException);
});


test('admin access grants reject customer, business, and mismatched staff identities',async()=>{
 let attempted=false;
 const commands={execute:async()=>{attempted=true;}} as unknown as AdminCommandService;
 for(const [userType,accessType] of [['customer','customer'],['business','business'],['admin','business'],['customer','admin'],['admin',null]]){
  const pool={query:async()=>({
   rows:[{id:'target-subject',email_verified:true,user_type:userType,access_type:accessType}],rowCount:1
  })} as unknown as Pool;
  const service=new AdminAccessService(pool,commands);
  await assert.rejects(service.setAccess(identity,input),{
   message:'Admin access requires a dedicated staff account'
  });
 }
 assert.equal(attempted,false);
});


const staffAction={suspended:true,reason:'Suspend for access review',requestKey:'staff-status-1'};

function staffFixture(target?:{suspended:boolean;owner:boolean}){
 const statements:string[]=[];
 const audit:Record<string,unknown>[]=[];
 const pool={} as Pool;
 const commands={
  execute:async(input:Record<string,unknown>,run:(client:unknown)=>Promise<unknown>)=>{
   audit.push(input);
   return run({query:async(sql:string)=>{
    statements.push(sql);
    return {rows:sql.includes('FOR UPDATE')&&target?[target]:[]};
   }});
  }
 } as unknown as AdminCommandService;
 return {service:new AdminAccessService(pool,commands),statements,audit};
}

test('Head Administrator suspension records a reason and revokes sessions inside the audited command',async()=>{
 const f=staffFixture({suspended:false,owner:false});
 assert.deepEqual(await f.service.setStaffStatus(identity.subject,'staff',staffAction),{
  changed:true,previousSuspended:false,suspended:true
 });
 assert.equal(f.audit[0].operation,'admin.staff.suspend');
 assert.equal(f.audit[0].reason,staffAction.reason);
 assert.match(f.statements[0],/FOR UPDATE OF a,u,p/);
 assert.match(f.statements[1],/WHEN \$2 THEN now\(\) ELSE revoked_after/);
 assert.match(f.statements[2],/UPDATE user_profiles/);
 assert.match(f.statements[3],/DELETE FROM auth_session/);
});

test('staff restoration retains the cutoff for old sessions and a repeated restore does not write',async()=>{
 const f=staffFixture({suspended:true,owner:false});
 assert.deepEqual(await f.service.setStaffStatus(identity.subject,'staff',{...staffAction,suspended:false}),{
  changed:true,previousSuspended:true,suspended:false
 });
 assert.equal(f.audit[0].operation,'admin.staff.restore');
 assert.match(f.statements[1],/ELSE revoked_after/);
 assert.equal(f.statements.length,3);
 const alreadyActive=staffFixture({suspended:false,owner:false});
 assert.equal((await alreadyActive.service.setStaffStatus(identity.subject,'staff',{...staffAction,suspended:false})).changed,false);
 assert.equal(alreadyActive.statements.length,1);
});

test('staff actions are limited to staff and cannot target the Head Administrator',async()=>{
 const owner=staffFixture({suspended:false,owner:true});
 await assert.rejects(owner.service.setStaffStatus(identity.subject,identity.subject,staffAction),ConflictException);
 await assert.rejects(owner.service.setStaffStatus(identity.subject,'other-owner',staffAction),ConflictException);
 assert.equal(owner.statements.length,1);
 const missing=staffFixture();
 await assert.rejects(missing.service.setStaffStatus(identity.subject,'customer',staffAction),NotFoundException);
 assert.match(missing.statements[0],/a.account_type='admin' AND u.account_type='admin'/);
});

test('staff status action requires recent password and MFA proof before it can write',async()=>{
 let attempted=false;
 const access={setStaffStatus:async()=>{attempted=true;}} as unknown as AdminAccessService;
 const auth={requireStepUp:async(session:string,subject:string,requireMfa:boolean)=>{
  assert.deepEqual([session,subject,requireMfa],['owner-session',identity.subject,true]);
  throw new ForbiddenException('Fresh MFA required');
 }} as unknown as BetterAuthService;
 const controller=new AdminAccessController(access,auth,{} as never,{} as never);
 await assert.rejects(controller.setStaffStatus(
  {identity:{...identity,sessionId:'owner-session'}} as Parameters<AdminAccessController['setStaffStatus']>[0],
  'staff',staffAction
 ),ForbiddenException);
 assert.equal(attempted,false);
});
