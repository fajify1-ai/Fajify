import {BadRequestException,ConflictException,Inject,Injectable,Optional,Logger,ServiceUnavailableException,HttpException} from '@nestjs/common';
import {createCipheriv,createDecipheriv,hkdfSync,randomBytes} from 'node:crypto';
import type {Pool,PoolClient} from 'pg';
import nodemailer from 'nodemailer';
import {DATABASE_POOL} from '../tokens';
import {emailTemplate,type EmailKind} from './email-templates';
import {SesTestFailureException,diagnoseSesFailure} from './ses-diagnostics';

export const SES_TLS_PORTS=[465,587,2465,2587] as const;
export type SesTlsPort=(typeof SES_TLS_PORTS)[number];
export type SesSettings={region:string;port:SesTlsPort;sender:string;username:string;password:string};
type Row={revision:string;draft_config:Buffer|null;active_config:Buffer|null;tested_at:Date|null;last_test_at:Date|null};
type PublicConfig={region:string;port:SesTlsPort;sender:string};
type PublicStatus={managed:boolean;configured:boolean;revision:string|null;draft:PublicConfig|null;active:PublicConfig|null;testedAt:string|null;canActivate:boolean};
type Mail=ReturnType<typeof emailTemplate>&{from:string|{name:string;address:string};to:string};
type Sender=(config:SesSettings,message:Mail)=>Promise<void>;
export const SES_SENDER='FAJI_SES_SENDER';
const serviceUnavailable=()=>new ServiceUnavailableException('Email configuration or delivery is unavailable.');
export const managedMode=()=>process.env.FAJI_MANAGED_EMAIL_ENABLED==='true';
export const emailEnabled=()=>process.env.FAJI_EMAIL_DELIVERY_ENABLED!=='false';
const domainPattern=/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const regionPattern=/^(?:us|eu|ap|sa|ca|me|af|il|mx)-[a-z]+(?:-[a-z]+)?-[1-9][0-9]?$/;
function domain(){const d=process.env.FAJI_SES_SENDER_DOMAIN??'';if(!domainPattern.test(d))throw serviceUnavailable();return d;}
function key(){
 const raw=process.env.FAJI_EMAIL_ENCRYPTION_KEY;
 if(!raw||!/^[a-f0-9]{64}$/i.test(raw))throw serviceUnavailable();
 return Buffer.from(hkdfSync('sha256',Buffer.from(raw,'hex'),'fajify','platform-email-v1',32));
}
export function validateSes(config:SesSettings):SesSettings{
 if(!regionPattern.test(config.region)||!SES_TLS_PORTS.includes(config.port)||config.sender.length>254||
 !/^[a-z0-9][a-z0-9._+-]{0,63}@[a-z0-9.-]+$/i.test(config.sender)||
 config.sender.split('@')[1].toLowerCase()!==domain()||
 !/^[A-Za-z0-9]{16,128}$/.test(config.username)||!/^[A-Za-z0-9+/=]{16,256}$/.test(config.password))
  throw new BadRequestException('Use SES SMTP credentials, a supported region, TLS port and sender on the approved domain.');
 return {region:config.region,port:config.port,sender:config.sender,username:config.username,password:config.password};
}
export function sealSes(config:SesSettings){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(),iv);
 cipher.setAAD(Buffer.from('fajify:platform-email:v1'));
 const encrypted=Buffer.concat([cipher.update(JSON.stringify(config)),cipher.final()]);
 return Buffer.concat([iv,cipher.getAuthTag(),encrypted]);
}
export function openSes(bytes:Buffer):SesSettings{
 try{
  const decipher=createDecipheriv('aes-256-gcm',key(),bytes.subarray(0,12));
  decipher.setAAD(Buffer.from('fajify:platform-email:v1'));decipher.setAuthTag(bytes.subarray(12,28));
  return validateSes(JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString()) as SesSettings);
 }catch{throw serviceUnavailable();}
}
export function sesOptions(config:SesSettings){
 const host='email-smtp.'+config.region+'.amazonaws.com';
 return {host,port:config.port,secure:config.port===465||config.port===2465,requireTLS:true,tls:{minVersion:'TLSv1.2' as const,servername:host,rejectUnauthorized:true},
  auth:{user:config.username,pass:config.password},disableFileAccess:true,disableUrlAccess:true,connectionTimeout:5000,greetingTimeout:5000,socketTimeout:10000,logger:false,debug:false};
}
export async function smtpSend(config:SesSettings,message:Mail){
 const transport=nodemailer.createTransport(sesOptions(config));
 try{const result=await transport.sendMail(message);if(result.accepted.length!==1||result.rejected.length)throw serviceUnavailable();}
 finally{transport.close();}
}
const metadata=(bytes:Buffer|null):PublicConfig|null=>{
 if(!bytes)return null;const {region,port,sender}=openSes(bytes);return {region,port,sender};
};
const fresh=(date:Date|null)=>!!date&&date.getTime()>Date.now()-86400000;
function publicStatus(row:Row):PublicStatus{
 return {managed:true,configured:!!row.draft_config,revision:row.revision,draft:metadata(row.draft_config),active:metadata(row.active_config),
  testedAt:row.tested_at?.toISOString()??null,canActivate:fresh(row.tested_at)};
}
@Injectable()
export class EmailDeliveryService {
 private legacy:ReturnType<typeof nodemailer.createTransport>|null=null;
 constructor(@Inject(DATABASE_POOL)private readonly pool:Pool,@Optional() @Inject(SES_SENDER)private readonly sender:Sender=smtpSend){}
 async initialize(){
  if(!emailEnabled())return;
  if(managedMode()){key();domain();const row=await this.row(this.pool);if(row.active_config)openSes(row.active_config);if(row.draft_config)openSes(row.draft_config);return;}
  if(['production','staging'].includes(process.env.NODE_ENV??'')&&(!process.env.SMTP_URL||!process.env.AUTH_EMAIL_FROM))throw new Error('Configure authentication email delivery');
  this.legacy=nodemailer.createTransport(process.env.SMTP_URL??'smtp://127.0.0.1:1025',{disableFileAccess:true,disableUrlAccess:true});
 }
 private assertManaged(){if(!managedMode()||!emailEnabled())throw serviceUnavailable();key();domain();}
 private async row(client:Pick<Pool,'query'>|PoolClient,lock=false):Promise<Row>{
  const row=(await client.query<Row>('SELECT revision,draft_config,active_config,tested_at,last_test_at FROM platform_email_settings WHERE singleton'+(lock?' FOR UPDATE':''))).rows[0];
  if(!row)throw serviceUnavailable();return row;
 }
 private async tx<T>(fn:(c:PoolClient)=>Promise<T>):Promise<T>{
  const c=await this.pool.connect();try{await c.query('BEGIN');const result=await fn(c);await c.query('COMMIT');return result;}
  catch(error){await c.query('ROLLBACK');throw error;}finally{c.release();}
 }
 private revision(row:Row,expected:string){if(row.revision!==expected)throw new ConflictException('Settings changed. Reload and try again.');}
 private audit(c:PoolClient,actor:string,action:string){
  return c.query("INSERT INTO admin_action_events(actor_subject,operation,resource_type,resource_id,outcome) VALUES($1,$2,'integration','platform_email','applied')",[actor,action]);
 }
 async status():Promise<PublicStatus>{
  if(!managedMode()||!emailEnabled())return {managed:false,configured:false,revision:null,draft:null,active:null,testedAt:null,canActivate:false};
  this.assertManaged();return publicStatus(await this.row(this.pool));
 }
 async save(actor:string,expected:string,config:SesSettings){
  this.assertManaged();const encrypted=sealSes(validateSes(config));
  return this.tx(async c=>{
   this.revision(await this.row(c,true),expected);
   await c.query('UPDATE platform_email_settings SET draft_config=$1,tested_at=NULL,revision=gen_random_uuid() WHERE singleton',[encrypted]);
   await this.audit(c,actor,'email.draft_saved');return publicStatus(await this.row(c));
  });
 }
 async test(actor:string,expected:string,recipient:string){
  this.assertManaged();
  // Persist the rate limit and claim before external I/O, including failed attempts.
  const claimed=await this.tx(async c=>{
   const row=await this.row(c,true);this.revision(row,expected);
   if(!row.draft_config)throw new BadRequestException('Save a draft configuration first.');
   if(row.last_test_at&&Date.now()-row.last_test_at.getTime()<60000)throw new HttpException('Wait one minute before another test.',429);
   const config=openSes(row.draft_config);
   await c.query('UPDATE platform_email_settings SET last_test_at=now(),tested_at=NULL,revision=gen_random_uuid() WHERE singleton');
   await this.audit(c,actor,'email.test_requested');return {config,revision:(await this.row(c)).revision};
  });
  try{await this.sender(claimed.config,{from:{name:'Fajify',address:claimed.config.sender},to:recipient,...emailTemplate('test')});}
  catch(error){await this.tx(async c=>{await this.audit(c,actor,'email.test_failed');});throw new SesTestFailureException(error);}
  return this.tx(async c=>{
   this.revision(await this.row(c,true),claimed.revision);
   await c.query('UPDATE platform_email_settings SET tested_at=now(),revision=gen_random_uuid() WHERE singleton');
   await this.audit(c,actor,'email.test_accepted');return publicStatus(await this.row(c));
  });
 }
 async activate(actor:string,expected:string,enabled:boolean){
  this.assertManaged();
  return this.tx(async c=>{
   const row=await this.row(c,true);this.revision(row,expected);
   if(enabled&&(!row.draft_config||!fresh(row.tested_at)))throw new BadRequestException('Send a successful test and confirm receipt before activating.');
   if(enabled)openSes(row.draft_config!);
   await c.query('UPDATE platform_email_settings SET active_config=CASE WHEN $1 THEN draft_config ELSE NULL END,revision=gen_random_uuid() WHERE singleton',[enabled]);
   await this.audit(c,actor,enabled?'email.activated':'email.disabled');return publicStatus(await this.row(c));
  });
 }
 async available(){
  if(!emailEnabled())return false;
  if(!managedMode())return this.legacy!==null;
  try{const row=await this.row(this.pool);return !!row.active_config&&!!openSes(row.active_config);}catch{return false;}
 }
 async send(kind:EmailKind,to:string,url?:string,token?:string){
  let phase:'configuration'|'delivery'='configuration';
  try{
   if(!emailEnabled())throw serviceUnavailable();
   const message=emailTemplate(kind,url,token);
   if(managedMode()){
    const row=await this.row(this.pool);
    if(!row.active_config)throw serviceUnavailable();
    const config=openSes(row.active_config);
    phase='delivery';await this.sender(config,{from:{name:'Fajify',address:config.sender},to,...message});
   }else{
    if(!this.legacy)throw serviceUnavailable();
    phase='delivery';const result=await this.legacy.sendMail({from:process.env.AUTH_EMAIL_FROM??'Faji <auth@localhost>',to,...message});
    if(!result.accepted.length||result.rejected.length)throw serviceUnavailable();
   }
  }catch(error){
   if(kind==='registration-otp')Logger.warn(JSON.stringify({event:'registration_email_delivery_failed',phase,...(phase==='delivery'?diagnoseSesFailure(error):{code:'EMAIL_CONFIGURATION_UNAVAILABLE'})}),'EmailDeliveryService');
   throw serviceUnavailable();
  }
 }
}
