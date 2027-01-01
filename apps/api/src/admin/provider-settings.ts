import {BadRequestException,ConflictException,ServiceUnavailableException} from '@nestjs/common';
import {createCipheriv,createDecipheriv,hkdfSync,randomBytes} from 'node:crypto';
import type {Pool} from 'pg';

type SmsConfig={url:string;secret:string};
type SmsResolved=SmsConfig&{source:'environment'|'dashboard'};
type Row={encrypted_config:Buffer|null;enabled:boolean;revision:string};
type Reader=Pick<Pool,'query'>;
export type SmsSettingsInput={enabled:boolean;revision:string;url?:string;secret?:string};
const unavailable=()=>new ServiceUnavailableException('SMS provider configuration is unavailable');
const aad=Buffer.from('fajify:platform-sms:v1');
export function verificationRootConfigured(){return /^[a-f0-9]{64}$/i.test(process.env.FAJI_VERIFICATION_ENCRYPTION_KEY??'');}
function key(){
 if(!verificationRootConfigured())throw unavailable();
 return Buffer.from(hkdfSync('sha256',Buffer.from(process.env.FAJI_VERIFICATION_ENCRYPTION_KEY!,'hex'),'fajify','platform-sms-v1',32));
}
function parseUrl(value:string){
 try{
  const u=new URL(value);
  if(value.length<=2048&&!u.username&&!u.password&&!u.hash&&(u.protocol==='https:'||
   (process.env.NODE_ENV==='test'&&u.protocol==='http:'&&u.hostname==='127.0.0.1'&&!!u.port)))return u;
 }catch{/* Redact input. */}
 return null;
}
function approvedOrigins(){
 const origins=new Set<string>();
 for(const candidate of [process.env.FAJI_SMS_WEBHOOK_URL,...(process.env.FAJI_SMS_ALLOWED_ORIGINS??'').split(',')]){
  if(!candidate)continue;
  const u=parseUrl(candidate.trim());
  if(u)origins.add(u.origin);
 }
 return origins;
}
function validateDashboard(config:SmsConfig){
 const url=parseUrl(config.url);
 if(!url||url.search||!approvedOrigins().has(url.origin)||!/^[\x21-\x7e]{16,512}$/.test(config.secret))
  throw new BadRequestException('Enter an approved HTTPS webhook URL and bearer secret. The webhook origin must be approved by the server operator.');
 return {url:url.href,secret:config.secret};
}
function envConfig():SmsConfig|null{
 const url=process.env.FAJI_SMS_WEBHOOK_URL,secret=process.env.FAJI_SMS_WEBHOOK_SECRET;
 // Preserve existing environment-backed delivery and test harness configuration.
 return url&&parseUrl(url)&&secret&&/^[\x21-\x7e]{1,512}$/.test(secret)?{url,secret}:null;
}
function seal(config:SmsConfig){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(),iv);cipher.setAAD(aad);
 const bytes=Buffer.concat([cipher.update(JSON.stringify(config)),cipher.final()]);
 return Buffer.concat([iv,cipher.getAuthTag(),bytes]);
}
function open(bytes:Buffer){
 try{
  const cipher=createDecipheriv('aes-256-gcm',key(),bytes.subarray(0,12));
  cipher.setAAD(aad);cipher.setAuthTag(bytes.subarray(12,28));
  const config=JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString()) as SmsConfig;
  return validateDashboard(config);
 }catch{throw unavailable();}
}
async function read(pool:Reader,lock=false){
 const result=await pool.query<Row>('SELECT encrypted_config,enabled,revision FROM platform_sms_settings WHERE singleton'+(lock?' FOR UPDATE':''));
 return result.rows[0]??null;
}
export async function resolveSmsSettings(pool:Reader):Promise<SmsResolved|null>{
 if(process.env.FAJI_SMS_DELIVERY_ENABLED==='false')return null;
 const row=await read(pool);
 if(!row){const config=envConfig();return config?{...config,source:'environment'}:null;}
 if(!row.enabled)return null;
 if(!row.encrypted_config)throw unavailable();
 return {...open(row.encrypted_config),source:'dashboard'};
}
function status(row:Row|null){
 const fromEnv=envConfig(),root=verificationRootConfigured();
 let configured=!!fromEnv,saved=false,unreadable=false;
 if(row){
  saved=!!row.encrypted_config;
  configured=false;
  if(row.encrypted_config)try{open(row.encrypted_config);configured=true;}catch{unreadable=true;}
 }
 return {source:row?'dashboard' as const:'environment' as const,
  configured,saved,enabled:row?row.enabled:!!fromEnv,
  deliveryAllowed:process.env.FAJI_SMS_DELIVERY_ENABLED!=='false',
  unreadable,storageKeyConfigured:root,webhookOriginApproved:approvedOrigins().size>0,
  revision:row?.revision??'environment'};
}
export async function providerStatus(pool:Reader){return status(await read(pool));}
export async function saveSmsSettings(pool:Pool,actor:string,input:SmsSettingsInput){
 const client=await pool.connect();
 try{
  await client.query('BEGIN');
  await client.query('SELECT pg_advisory_xact_lock(830754093)');
  const prior=await read(client,true);
  if((prior?.revision??'environment')!==input.revision)throw new ConflictException('Settings changed. Reload and try again.');
  const changed=!!input.url||!!input.secret;
  let encrypted=prior?.encrypted_config??null;
  if(input.enabled||changed){
   // Never overwrite encrypted data we cannot decrypt (e.g. root missing/rotated).
   const old=encrypted?open(encrypted):envConfig();
   const url=input.url??old?.url,secret=input.secret??old?.secret;
   if(!url||!secret)throw new BadRequestException('Enter both webhook URL and bearer secret.');
   if(input.url&&old&&parseUrl(input.url)?.origin!==parseUrl(old.url)?.origin&&!input.secret)
    throw new BadRequestException('Enter a new bearer secret for the new webhook origin.');
   encrypted=seal(validateDashboard({url,secret}));
  }
  const row=(await client.query<Row>(`
   INSERT INTO platform_sms_settings(encrypted_config,enabled) VALUES($1,$2)
   ON CONFLICT(singleton) DO UPDATE SET encrypted_config=excluded.encrypted_config,enabled=excluded.enabled,
   revision=gen_random_uuid(),updated_at=now() RETURNING encrypted_config,enabled,revision
  `,[encrypted,input.enabled])).rows[0];
  await client.query("INSERT INTO admin_action_events(actor_subject,operation,resource_type,resource_id,outcome) VALUES($1,$2,'integration','platform_sms','applied')",
   [actor,input.enabled?'sms.settings_enabled':'sms.settings_disabled']);
  await client.query('COMMIT');
  return status(row);
 }catch(error){await client.query('ROLLBACK');if(error instanceof BadRequestException||error instanceof ConflictException||error instanceof ServiceUnavailableException)throw error;throw unavailable();}
 finally{client.release();}
}
