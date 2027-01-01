import {test} from 'node:test';
import assert from 'node:assert/strict';
import {businessWebRecoveryCallback} from '../src/auth/password-recovery-callback';

test('only the validated same-origin Business recovery callback uses the web acknowledgement',()=>{
 const api='https://api.example.test',web='https://business.example.test';
 const link=(callback:string)=>api+'/api/auth/reset-password/synthetic?callbackURL='+encodeURIComponent(callback);
 const headers=(origin:string,audience='business')=>new Headers({origin,'x-faji-auth-audience':audience});
 assert.equal(businessWebRecoveryCallback(link(web+'/business/recover'),api,headers(web)),true);
 // Relative callbacks resolve against the issuer; the usual split-host Business
 // web route is not that origin. Legacy native relative callbacks never throw.
 assert.equal(businessWebRecoveryCallback(link('/business/recover'),api,headers(web)),false);
 assert.equal(businessWebRecoveryCallback(link('/business/recover'),api,headers(api)),true);
 for(const wrong of [web+'/reset-password',web+'/business/reset-password',web+'/business/recover?next=other',web+'/business/recover#other','fajify://recover','https://other.example.test/business/recover','http://[','https://user@business.example.test/business/recover']){
  assert.equal(businessWebRecoveryCallback(link(wrong),api,headers(web)),false,wrong);
 }
 assert.equal(businessWebRecoveryCallback(link(web+'/business/recover'),api,headers(web,'customer')),false);
 assert.equal(businessWebRecoveryCallback(link(web+'/business/recover'),api,headers(web,'admin')),false);
 assert.equal(businessWebRecoveryCallback(link(web+'/business/recover'),api,undefined),false);
 assert.equal(businessWebRecoveryCallback(link(web+'/business/recover'),api,new Headers({'x-faji-auth-audience':'business'})),false);
});
