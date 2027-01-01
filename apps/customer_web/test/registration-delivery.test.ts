import {test} from 'node:test';
import assert from 'node:assert/strict';
import {permitsBusinessRegistrationOtp,requiresDeferredDelivery} from '../unified/delivery-policy';
const make=(path:string,body:object,audience='business')=>new Request('https://business.example.test/api/auth/'+path,{method:'POST',headers:{'x-faji-auth-audience':audience,'content-type':'application/json'},body:JSON.stringify(body)});
test('Business registration opt-in allows only account-bound email OTP, never SMS or unrelated deferred delivery',async()=>{
 assert.equal(await permitsBusinessRegistrationOtp(make('faji/registration-email/send',{}),true),true);
 assert.equal(await permitsBusinessRegistrationOtp(make('faji/registration-email/verify',{code:'123456'}),true),true);
 for(const request of [make('faji/registration-email/send',{},'customer'),make('faji/registration-email/send',{},'admin'),make('faji/registration-email/send',{email:'other@example.test'}),make('faji/registration-email/verify',{code:'123456',email:'other@example.test'}),make('faji/registration-email/verify',{code:'not-six'}),make('phone-number/send-otp',{phoneNumber:'+2348012345678',updatePhoneNumber:true}),make('phone-number/verify',{phoneNumber:'+2348012345678',code:'123456',updatePhoneNumber:true}),make('request-password-reset',{}),make('faji/registration-email/send?email=other',{})])assert.equal(await permitsBusinessRegistrationOtp(request,true),false);
 assert.equal(await permitsBusinessRegistrationOtp(make('faji/registration-email/send',{}),false),false);
 assert.equal(requiresDeferredDelivery('/api/auth/phone-number/send-otp'),true);
 assert.equal(requiresDeferredDelivery('/api/auth/faji/registration-email/send'),true);
});

test('Business email recovery policy allows only exact reset requests and token completion',async()=>{
 const {permitsBusinessPasswordRecovery}=await import('../unified/delivery-policy');
 const origin='https://business.example.test',redirectTo=origin+'/business/recover';
 const reset={token:'abcdefghijklmnopqrstuvwx',newPassword:'secure-password-123'};
 assert.equal(await permitsBusinessPasswordRecovery(make('request-password-reset',{email:'owner@example.test',redirectTo}),true,origin),true);
 assert.equal(await permitsBusinessPasswordRecovery(make('reset-password',reset),true,origin),true);
 for(const invalid of [
  make('request-password-reset',{email:'owner@example.test',redirectTo:'https://evil.example/business/recover'}),
  make('request-password-reset',{email:'owner@example.test',redirectTo:origin+'/reset-password'}),
  make('request-password-reset',{email:'owner@example.test',redirectTo,role:'owner'}),
  make('request-password-reset',{email:'owner@example.test',redirectTo},'customer'),
  make('request-password-reset',{email:'owner@example.test',redirectTo},'admin'),
  make('reset-password?token=external',reset),
  make('reset-password',{...reset,token:'123456'}),
  make('reset-password',{...reset,newPassword:'short'}),
  make('phone-number/reset-password',reset),
  make('change-email',{newEmail:'other@example.test',callbackURL:redirectTo}),
  new Request(origin+'/api/auth/reset-password',{method:'GET',headers:{'x-faji-auth-audience':'business'}})
 ])assert.equal(await permitsBusinessPasswordRecovery(invalid,true,origin),false);
 assert.equal(await permitsBusinessPasswordRecovery(make('reset-password',reset),false,origin),false);
 assert.equal(await permitsBusinessPasswordRecovery(make('reset-password',reset),true,undefined),false);
});
