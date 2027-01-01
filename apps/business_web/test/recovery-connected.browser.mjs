// Run the real unified Next route against a disposable loopback API only:
// FAJI_API_URL=http://127.0.0.1:4198 FAJI_WEB_ORIGIN=http://127.0.0.1:3198 FAJI_BUSINESS_REGISTRATION_V2=true next dev -p 3198
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
const origin=process.env.RECOVERY_TEST_ORIGIN??'http://127.0.0.1:3198',token='abcdefghijklmnopqrstuvwx',password='DisposableRecovery123!';
assert.ok(['127.0.0.1','localhost'].includes(new URL(origin).hostname),'Recovery fixture must use loopback');
const received=[];
const api=createServer(async(req,res)=>{
 let raw='';for await(const c of req)raw+=c;
 const path=new URL(req.url,'http://127.0.0.1').pathname;
 let response,status=200;
 if(path==='/api/auth/request-password-reset'){
  const body=JSON.parse(raw);received.push({path,body,audience:req.headers['x-faji-auth-audience']});
  response={status:true,message:'If this email exists in our system, check your email for the reset link'};
 }else if(path==='/api/auth/reset-password'){
  const body=JSON.parse(raw);received.push({path,body,audience:req.headers['x-faji-auth-audience']});
  status=body.token===token?200:400;response=status===200?{status:true}:{message:'Invalid token'};
 }else if(path==='/api/auth/get-session')response=null;
 else{status=404;response={message:'Unknown test route'};}
 res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(response));
});
await new Promise(resolve=>api.listen(4198,'127.0.0.1',resolve));
try{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/tmp/chromium',args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},ignoreHTTPSErrors:true});
  await page.goto(origin+'/business/recover');
  await page.getByLabel('Email address').fill('owner@example.test');
  await page.getByRole('button',{name:'Send me a code'}).click();
  await page.getByRole('status').getByText('If the account exists, a recovery email has been sent.').waitFor();
  assert.deepEqual(received[0],{path:'/api/auth/request-password-reset',body:{email:'owner@example.test',redirectTo:origin+'/business/recover'},audience:'business'});
  await page.getByLabel('Code',{exact:true}).fill('xxxxxxxxxxxxxxxxxxxxxxxx');
  await page.getByLabel('New password',{exact:true}).fill(password);
  await page.getByRole('button',{name:'Save new password'}).click();
  await page.getByRole('status').getByText('Unable to reset password. Check your recovery code or request a new one.').waitFor();
  // Same landing URL emitted by the real Better Auth email callback.
  await page.goto(origin+'/business/recover?token='+token);
  await page.waitForURL(origin+'/business/recover');
  assert.equal(await page.getByLabel('Code',{exact:true}).inputValue(),token);
  await page.getByLabel('New password',{exact:true}).fill(password);
  await page.getByRole('button',{name:'Save new password'}).click();
  await page.getByRole('status').getByText('Password updated. You can sign in.').waitFor();
  assert.deepEqual(received.at(-1),{path:'/api/auth/reset-password',body:{token,newPassword:password},audience:'business'});
  assert.equal(await page.getByRole('button',{name:'Save new password'}).isDisabled(),true);
  assert.equal(await page.getByLabel('Code',{exact:true}).inputValue(),'');
  assert.equal(await page.getByLabel('New password',{exact:true}).inputValue(),'');
  const requestCount=received.length;
  for(const [path,body,audience] of [
   ['request-password-reset',{email:'owner@example.test',redirectTo:origin+'/business/recover'},'customer'],
   ['request-password-reset',{email:'owner@example.test',redirectTo:'https://evil.example/'},'business'],
   ['phone-number/send-otp',{phoneNumber:'+2348012345678'},'business'],
   ['change-email',{newEmail:'other@example.test'},'business']
  ]){
   const response=await page.request.post(origin+'/api/auth/'+path,{headers:{Origin:origin,'x-faji-auth-audience':audience},data:body});
   assert.equal(response.status(),503);
  }
  assert.equal(received.length,requestCount);
  console.log('PASS: Business recovery controls, same-origin auth proxy, callback token scrubbing, failed and successful redemption, and deferred transports');
 }finally{await browser.close();}
}finally{await new Promise(resolve=>api.close(resolve));}
