import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PrivilegedGuard} from '../src/auth/privileged.guard';
const clock=1800000000,guard=new PrivilegedGuard(()=>clock);
const ctx=(identity:unknown)=>({switchToHttp:()=>({getRequest:()=>({identity})})}) as any;
const identity={subject:'subject',accountType:'admin',roles:['platform-admin'],authorizedParty:'faji-admin-web',authContext:'faji-mfa',authTime:clock-40};
test('privileged guard keeps verified access for the session',()=>{
 assert.equal(guard.canActivate(ctx(identity)),true);
 assert.equal(guard.canActivate(ctx({...identity,authTime:clock-3600})),true);
 for(const record of [
  {...identity,roles:['customer']},
  {...identity,accountType:'business'},
  undefined
 ])assert.throws(()=>guard.canActivate(ctx(record)),{status:403});
 for(const authTime of [undefined,clock+1])assert.throws(()=>guard.canActivate(ctx({...identity,authTime})),{status:401});
});
