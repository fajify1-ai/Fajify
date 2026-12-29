import 'reflect-metadata';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import nodemailer from 'nodemailer';
import {validateBootstrapSmtp,sendHeadVerification,type BootstrapSmtp} from '../src/admin/head-bootstrap.controller';
const config:BootstrapSmtp={region:'eu-north-1',port:2465,sender:'auth@fixture.test',username:'SYNTHETICUSERNAME123',password:'SyntheticPassword123+/='};
test('Head bootstrap SMTP restricts fixed SES endpoint region, TLS port and approved sender domain',()=>{
 process.env.FAJI_SES_SENDER_DOMAIN='fixture.test';
 for(const port of [465,587,2465,2587] as const){const input={...config,port};assert.deepEqual(validateBootstrapSmtp(input),input);}
 for(const invalid of [{...config,region:'127.0.0.1'},{...config,region:'eu-west-1.evil.test'},{...config,port:25},{...config,sender:'auth@outside.test'},{...config,sender:'auth@fixture.test\r\nBcc:evil@outside.test'},{...config,password:'x'}])assert.throws(()=>validateBootstrapSmtp(invalid as BootstrapSmtp),{status:400});
 delete process.env.FAJI_SES_SENDER_DOMAIN;assert.throws(()=>validateBootstrapSmtp(config),{status:503});
});

test('Head bootstrap uses verified TLS wrapper for 465/2465 and mandatory STARTTLS for 587/2587',async(t)=>{
 process.env.FAJI_SES_SENDER_DOMAIN='fixture.test';
 const transport={sendMail:async()=>({accepted:['head@fixture.test'],rejected:[]}),close:()=>{}};
 const create=t.mock.method(nodemailer,'createTransport',()=>transport);
 try{
  for(const port of [465,587,2465,2587] as const){
   await sendHeadVerification({...config,port},'head@fixture.test','12345678');
   const options=create.mock.calls.at(-1)!.arguments[0];
   assert.equal(options.port,port);
   assert.equal(options.host,'email-smtp.eu-north-1.amazonaws.com');
   assert.equal(options.secure,port===465||port===2465);
   assert.equal(options.requireTLS,true);
   assert.equal(options.tls.rejectUnauthorized,true);
   assert.equal(options.tls.servername,options.host);
   assert.equal(options.tls.minVersion,'TLSv1.2');
  }
 }finally{delete process.env.FAJI_SES_SENDER_DOMAIN;}
});
