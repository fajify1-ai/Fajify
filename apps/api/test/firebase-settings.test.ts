import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,randomBytes} from 'node:crypto';
import type {Pool} from 'pg';
import {FirebaseSettingsController,parseAndroid,parseService} from '../src/web-completion/firebase-settings';

const android=JSON.stringify({project_info:{project_id:'faji-test',project_number:'123'},client:[
 {client_info:{android_client_info:{package_name:'dev.faji.faji_business'},mobilesdk_app_id:'1:123:android:abc'},
  api_key:[{current_key:'AIza'+'a'.repeat(35)}]}]});
test('only the registered business Android client is accepted',()=>{
 assert.equal(parseAndroid(android).senderId,'123');
 assert.throws(()=>parseAndroid(android.replace('faji_business','customer')));
 assert.throws(()=>parseService(android));
});
test('settings encrypt uploaded secrets, dry-run before enabling and retain old keys when disabled',async t=>{
 const key=generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({format:'pem',type:'pkcs8'}).toString();
 const service=JSON.stringify({type:'service_account',project_id:'faji-test',client_email:'sender@faji-test.iam.gserviceaccount.com',private_key:key});
 const prior=process.env.FAJI_VERIFICATION_ENCRYPTION_KEY;
 process.env.FAJI_VERIFICATION_ENCRYPTION_KEY=randomBytes(32).toString('hex');
 t.after(()=>{if(prior===undefined)delete process.env.FAJI_VERIFICATION_ENCRYPTION_KEY;else process.env.FAJI_VERIFICATION_ENCRYPTION_KEY=prior;});
 let row:{encrypted_config:Buffer;enabled:boolean;revision:string}|undefined;
 const query=async(sql:string,values:unknown[])=>{
  if(sql.includes('FROM merchant_push_devices d')){
   return {rows:values[0]==='0d50524d-442c-48f6-9ea1-ecbb0dbfa2c9'?[{token:'business-device-token'}]:[]};
  }
  if(sql.startsWith('SELECT encrypted_config'))return {rows:row?[row]:[]};
  if(sql.startsWith('INSERT INTO business_firebase_settings')){
   row={encrypted_config:values[0] as Buffer,enabled:Boolean(values[1]),revision:'saved'};
   assert.equal(row.encrypted_config.includes('PRIVATE KEY'),false);
   return {rows:[row]};
  }
  return {rows:[]};
 };
 const controller=new FirebaseSettingsController({query,connect:async()=>({query,release(){}})} as unknown as Pool);
 const actor={identity:{subject:'admin'}};
 const initial=await controller.read();
 await assert.rejects(controller.save(actor,{enabled:true,revision:initial.revision,service,android:android.replace('faji-test','wrong-app')}),/same Firebase/);
 const installation='0d50524d-442c-48f6-9ea1-ecbb0dbfa2c9';
 await assert.rejects(controller.test(actor,{installation}),/Enable Business app push/);
 let checks=0;
 let sends=0;
 t.mock.method(globalThis,'fetch',async(url:string,init:RequestInit)=>{
  if(url.includes('oauth2.googleapis.com'))return Response.json({access_token:'temporary',expires_in:3600});
  const body=JSON.parse(String(init.body));
  if(body.validate_only){
   checks++;
  }else{
   assert.deepEqual(body.message.data,{kind:'merchant_push_test',installation});
   assert.equal(body.message.token,'business-device-token');
   sends++;
  }
  return Response.json({});
 });
 const saved=await controller.save(actor,{enabled:true,revision:initial.revision,service,android});
 assert.equal(checks,1);
 assert.equal(saved.enabled,true);
 assert.deepEqual(await controller.read(),{enabled:true,configured:true,androidConfigured:true,projectId:'faji-test',revision:'saved'});
 await assert.rejects(controller.save(actor,{enabled:false,revision:'stale'}),/Settings changed/);
 await assert.rejects(controller.test(actor,{installation:'2d50524d-442c-48f6-9ea1-ecbb0dbfa2c9'}),/No active Business app device/);
 assert.deepEqual(await controller.test(actor,{installation}),{accepted:true});
 assert.equal(sends,1);
 const disabled=await controller.save(actor,{enabled:false,revision:'saved'});
 assert.equal(disabled.enabled,false);
 assert.equal(disabled.configured,true);
 assert.equal(checks,1);
 const bytes=row!.encrypted_config;
 bytes[bytes.length-1]^=1;
 await assert.rejects(controller.read());
});
