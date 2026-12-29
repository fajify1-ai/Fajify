import 'reflect-metadata';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer,type TLSSocket} from 'node:tls';
import type {AddressInfo} from 'node:net';
import nodemailer from 'nodemailer';
import {smtpSend,type SesSettings} from '../src/email/email-delivery.service';
import {emailTemplate} from '../src/email/email-templates';
import {diagnoseSesFailure,SesTestFailureException} from '../src/email/ses-diagnostics';
const hostname='email-smtp.eu-north-1.amazonaws.com',recipient='head@fixture.test';
const config:SesSettings={region:'eu-north-1',port:2465,sender:'auth@fixture.test',username:'SYNTHETICUSERNAME123',password:'SyntheticPassword123+/='};

test('production managed SMTP sender negotiates actual TLS, authenticates, sends DATA and classifies wire rejections',async(t)=>{
 const dir=mkdtempSync(join(tmpdir(),'fajify-smtp-fixture-'));
 const keyPath=join(dir,'key.pem'),certPath=join(dir,'cert.pem');
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',keyPath,'-out',certPath,'-subj','/CN='+hostname,'-addext','subjectAltName=DNS:'+hostname,'-days','1'],{stdio:'ignore'});
 const cert=readFileSync(certPath),key=readFileSync(keyPath),sockets=new Set<TLSSocket>();
 let mode:'success'|'auth'|'temporary'|'sender'|'recipient'|'message'='success',authenticated=0,delivered=0;
 const server=createServer({key,cert,minVersion:'TLSv1.2'},socket=>{
  sockets.add(socket);socket.on('close',()=>sockets.delete(socket));socket.on('error',()=>{});
  let text='',message='',data=false,authed=false;
  const reply=(line:string)=>socket.write(line+'\r\n');
  reply('220 fixture SMTP ready');
  socket.on('data',chunk=>{
   text+=chunk.toString();let at:number;
   while((at=text.indexOf('\r\n'))>=0){
    const line=text.slice(0,at);text=text.slice(at+2);
    if(data){
     if(line!=='.'){message+=line+'\n';continue;}
     data=false;
     if(mode==='message'){reply('554 fixture rejected DATA SyntheticPassword123+/=');continue;}
     assert.ok(message.includes('Fajify email configuration test'));assert.ok(message.includes('Content-ID: <fajify-brand-logo@fajify.com>'));
     delivered++;reply('250 queued fixture');continue;
    }
    if(line.startsWith('EHLO ')){socket.write('250-fixture.example\r\n250 AUTH PLAIN LOGIN\r\n');continue;}
    if(line.startsWith('AUTH PLAIN ')){
     assert.ok(socket.encrypted);assert.deepEqual(Buffer.from(line.slice('AUTH PLAIN '.length),'base64').toString().split('\0'),['',config.username,config.password]);
     if(mode==='auth'){reply('535 5.7.8 Authentication rejected SyntheticPassword123+/=');continue;}
     if(mode==='temporary'){reply('454 4.7.0 Temporary authentication failure');continue;}
     authed=true;authenticated++;reply('235 2.7.0 Authentication successful');continue;
    }
    if(line==='QUIT'){reply('221 bye');socket.end();continue;}
    assert.ok(authed,'SMTP envelope and DATA require successful authentication');
    if(line.startsWith('MAIL FROM:')){assert.ok(line.includes('<'+config.sender+'>'));reply(mode==='sender'?'554 fixture sender denied':'250 sender accepted');continue;}
    if(line.startsWith('RCPT TO:')){assert.ok(line.includes('<'+recipient+'>'));reply(mode==='recipient'?'550 fixture recipient denied':'250 recipient accepted');continue;}
    if(line==='DATA'){data=true;reply('354 end with dot');continue;}
    reply('500 unexpected command');
   }
  });
 });
 server.on('tlsClientError',()=>{});
 process.env.FAJI_SES_SENDER_DOMAIN='fixture.test';
 try{
  await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const port=(server.address() as AddressInfo).port;
  const original=nodemailer.createTransport.bind(nodemailer);
  // Replace only the test dial address and CA. Exercise the installed production
  // Nodemailer transport, real TLS hostname verification, SASL and SMTP wire flow.
  t.mock.method(nodemailer,'createTransport',(options:any)=>{
   assert.equal(options.host,hostname);assert.equal(options.port,2465);
   assert.equal(options.secure,true);assert.equal(options.requireTLS,true);assert.equal(options.tls.rejectUnauthorized,true);
   return original({...options,host:'127.0.0.1',port,tls:{...options.tls,ca:cert}});
  });
  await smtpSend(config,{from:{name:'Fajify',address:config.sender},to:recipient,...emailTemplate('test')});assert.equal(authenticated,1);assert.equal(delivered,1);
  for(const [failure,expected,status,stage] of [['auth','SMTP_AUTH_REJECTED',535,'auth'],['temporary','SMTP_TEMPORARY',454,'auth'],['sender','SMTP_SENDER_REJECTED',554,'sender'],['recipient','SMTP_RECIPIENT_REJECTED',550,'recipient'],['message','SMTP_MESSAGE_REJECTED',554,'message']] as const){
   mode=failure;
   await assert.rejects(smtpSend(config,{from:{name:'Fajify',address:config.sender},to:recipient,...emailTemplate('test')}),(error:unknown)=>{
    assert.deepEqual(diagnoseSesFailure(error),{code:expected,stage,smtpStatus:status});
    const safe=JSON.stringify(new SesTestFailureException(error).diagnostic);
    assert.ok(!safe.includes(config.username)&&!safe.includes(config.password)&&!safe.includes(recipient)&&!safe.includes('12345678'));return true;
   });
  }
  assert.equal(delivered,1);
 }finally{
  delete process.env.FAJI_SES_SENDER_DOMAIN;
  for(const socket of sockets)socket.destroy();
  await new Promise<void>(resolve=>server.close(()=>resolve()));
  rmSync(dir,{force:true,recursive:true});
 }
});
test('Managed SMTP diagnostics never echo arbitrary error properties or secret strings',()=>{
 const secret='LEAK_ME_SYNTHETIC_PASSWORD_123';
 const fake={code:secret,command:'AUTH PLAIN '+secret,responseCode:'535 '+secret,message:secret,response:secret};
 assert.deepEqual(diagnoseSesFailure(fake),{code:'SMTP_UNKNOWN',stage:'unknown',smtpStatus:null});
 assert.deepEqual(diagnoseSesFailure({code:'ETLS',command:'STARTTLS',message:secret}),{code:'SMTP_TLS_FAILED',stage:'tls',smtpStatus:null});
 for(const [error,code] of [
  [{command:'MAIL FROM',responseCode:530},'SMTP_AUTH_REQUIRED'],
  [{code:'EAUTH',responseCode:535,response:'535 Account not subscribed to SES '+secret},'SMTP_ACCOUNT_NOT_SUBSCRIBED'],
  [{command:'DATA',responseCode:554,response:'554 Access denied: User '+secret+' is not authorized to perform ses:SendRawEmail'},'SMTP_PERMISSION_DENIED'],
  [{command:'DATA',responseCode:554,response:'554 Message rejected: Email address is not verified. '+secret},'SMTP_IDENTITY_UNVERIFIED'],
 ] as const){
  const diagnostic=diagnoseSesFailure(error);assert.equal(diagnostic.code,code);assert.ok(!JSON.stringify(diagnostic).includes(secret));
 }
 assert.deepEqual(diagnoseSesFailure({code:'ETIMEDOUT',command:'CONN',message:secret}),{code:'SMTP_CONNECTION_FAILED',stage:'connection',smtpStatus:null});
});
