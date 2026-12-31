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
