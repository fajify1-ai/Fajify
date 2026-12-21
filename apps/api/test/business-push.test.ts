import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {sendNotice} from '../src/web-completion/fcm';

test('business push sends only a generic signal, handles invalid tokens and retries transient failures',async t=>{
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
 const account={client_email:'test@example.invalid',project_id:'test-project',
  private_key:privateKey.export({format:'pem',type:'pkcs8'}).toString()};
 let status=200;
 t.mock.method(globalThis,'fetch',async (url:string,init:RequestInit)=>{
  if(url==='https://oauth2.googleapis.com/token')return Response.json({access_token:'test',expires_in:3600});
  assert.equal(url,'https://fcm.googleapis.com/v1/projects/test-project/messages:send');
  const message=JSON.parse(String(init.body)).message;
  assert.deepEqual(message.data,{installation:'device',kind:'merchant_inbox'});
  assert.equal(message.token,'test-token');
  assert.equal(message.notification,undefined);
  return Response.json({error:{details:[{errorCode:'UNREGISTERED'}]}},{status});
 });
 const send=()=>sendNotice(account,'test-token','device');
 assert.equal(await send(),'sent');
 status=404;
 assert.equal(await send(),'expired');
 status=503;
 await assert.rejects(send(),/delivery failed/);
});
