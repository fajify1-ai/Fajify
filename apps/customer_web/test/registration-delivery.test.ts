import {test} from 'node:test';
import assert from 'node:assert/strict';
import {permitsBusinessRegistrationOtp,requiresDeferredDelivery} from '../unified/delivery-policy';
const make=(path:string,body:object,audience='business')=>new Request('https://business.example.test/api/auth/'+path,{method:'POST',headers:{'x-faji-auth-audience':audience,'content-type':'application/json'},body:JSON.stringify(body)});
const link={phoneNumber:'+2348012345678',updatePhoneNumber:true};
test('Business registration opt-in allows only scoped link OTP, never unrelated deferred delivery',async()=>{
 assert.equal(await permitsBusinessRegistrationOtp(make('phone-number/send-otp',link),true),true);
 assert.equal(await permitsBusinessRegistrationOtp(make('phone-number/verify',{...link,disableSession:true,code:'123456'}),true),true);
 for(const request of [make('phone-number/send-otp',link,'customer'),make('phone-number/send-otp',{phoneNumber:link.phoneNumber}),make('phone-number/verify',{...link,code:'123456'}),make('phone-number/request-password-reset',link),make('request-password-reset',link)])assert.equal(await permitsBusinessRegistrationOtp(request,true),false);
 assert.equal(await permitsBusinessRegistrationOtp(make('phone-number/send-otp',link),false),false);
 assert.equal(requiresDeferredDelivery('/api/auth/phone-number/send-otp'),true);
});
