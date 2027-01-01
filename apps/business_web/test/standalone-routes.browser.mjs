// Run against the actual standalone Business image and a loopback-only fixture.
import assert from 'node:assert/strict';
const origin=process.env.STANDALONE_TEST_ORIGIN??'http://127.0.0.1:3191';
assert.ok(['127.0.0.1','localhost'].includes(new URL(origin).hostname));
async function get(path){return fetch(origin+path,{redirect:'manual'});}
for(const [old,expected] of [
 ['/business','/'],['/business/login?returnTo=https://untrusted.test','/login'],
 ['/business/register','/register'],['/business/onboarding?entry=login','/onboarding?entry=login'],
 ['/business/dashboard?tab=Password%20and%20security&token=SECRET','/dashboard?tab=Password+and+security'],
 ['/business/dashboard?tab=invalid','/dashboard'],['/business/verification','/verification'],
 ['/business/account-security','/account-security']
]){
 const response=await get(old);
 assert.equal(response.status,307,old);
 assert.equal(new URL(response.headers.get('location'),origin).href,new URL(expected,origin).href,old);
 assert.match(response.headers.get('cache-control')??'',/no-store/i);
 assert.equal(response.headers.get('referrer-policy'),'no-referrer');
}
for(const path of ['/business/unknown','/business/dashboard/another','/business/%5c%5cuntrusted.test','/customer']){
 const response=await get(path);assert.ok(response.status===404||response.status===400,path);
}
for(const path of ['/dashboard','/onboarding','/verification','/account-security']){
 const response=await get(path);assert.equal(response.status,307,path);assert.equal(new URL(response.headers.get('location'),origin).pathname,'/login',path);
 assert.match(response.headers.get('cache-control')??'',/no-store/i);
}
for(const path of ['/reference/v2/host.webp','/reference/v2/bottles.webp','/reference/v2/busy.webp','/reference/v2/stage.webp','/reference/v2/logo-white.svg']){
 const response=await get(path);assert.equal(response.status,200,path);assert.match(response.headers.get('cache-control')??'',/max-age=3600/,path);
 if(path.endsWith('.webp'))assert.equal(response.headers.get('content-type'),'image/webp');
}
const customer=await get('/api/platform/customer/profile');assert.equal(customer.status,404);
assert.match(customer.headers.get('cache-control')??'',/no-store/i);
const denial=await fetch(origin+'/api/auth/sign-in/email',{method:'POST',headers:{origin,'x-faji-auth-audience':'customer','content-type':'application/json'},body:JSON.stringify({email:'synthetic@example.test',password:'Unused123456!'})});assert.equal(denial.status,400);assert.match(denial.headers.get('cache-control')??'',/no-store/i);
console.log('PASS standalone native paths, safe legacy redirects, protected cache, WebP resources and cross-audience denial');
