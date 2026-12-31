import {BadRequestException,Body,ConflictException,Controller,Get,Header,Inject,Post,Req,ServiceUnavailableException,UseGuards} from '@nestjs/common';
import {ApiBody,ApiProperty,ApiPropertyOptional,ApiTags,ApiBearerAuth} from '@nestjs/swagger';
import {IsBoolean,IsOptional,IsString,IsUUID,MaxLength} from 'class-validator';
import {createCipheriv,createDecipheriv,createPrivateKey,hkdfSync,randomBytes} from 'node:crypto';
import type {Pool} from 'pg';
import {DATABASE_POOL} from '../tokens';
import {PlatformSettingsOwnerGuard} from '../admin/platform-settings-owner.guard';
import {AdminReadAuditGuard} from '../admin/admin-read-audit.guard';
import {IdentityGuard} from '../auth/identity.guard';
import {AccountGuard} from '../auth/account.guard';
import {PrivilegedGuard} from '../auth/privileged.guard';
import {AdminRateGuard} from '../auth/admin-rate.guard';
import {AdminScopeGuard,RequireAdminScope,RequireAdminScopes} from '../admin/admin-scope.guard';
import {validated} from '../customer/customer-http';
import {configuredAccount,sendNotice,verifyProvider,type Account} from './fcm';

const packageName='dev.faji.faji_business';
type Android={projectId:string;appId:string;senderId:string;apiKey:string};
type Settings={account:Account;android?:Android;enabled:boolean;revision:string};
class FirebaseInput {
 @ApiProperty({type:Boolean}) @IsBoolean() enabled!:boolean;
 @ApiProperty({type:String}) @IsString() @MaxLength(64) revision!:string;
 @ApiPropertyOptional({type:String,writeOnly:true}) @IsOptional() @IsString() @MaxLength(16384) service?:string;
 @ApiPropertyOptional({type:String,writeOnly:true}) @IsOptional() @IsString() @MaxLength(65536) android?:string;
}

class FirebaseTestInput {
 @ApiProperty({type:String,format:'uuid'}) @IsUUID('4') installation!:string;
}

export function parseService(raw:string):Account {
 try {
  const {type,project_id,client_email,private_key}=JSON.parse(raw);
  if(type==='service_account'&&typeof project_id==='string'&&/^[a-z][a-z0-9-]{4,29}$/.test(project_id)
   &&typeof client_email==='string'&&/^[\w.-]+@[\w.-]+\.gserviceaccount\.com$/.test(client_email)
   &&typeof private_key==='string'&&private_key.startsWith('-----BEGIN PRIVATE KEY-----')
   &&createPrivateKey(private_key).asymmetricKeyType==='rsa')return {project_id,client_email,private_key};
 }catch{ /* Never echo uploaded JSON. */ }
 throw new BadRequestException('Select a valid Firebase service account JSON file.');
}

export function parseAndroid(raw:string):Android {
 try{
  const data=JSON.parse(raw);
  const projectId=data.project_info.project_id,senderId=data.project_info.project_number;
  const app=data.client.find((c:{client_info?:{android_client_info?:{package_name?:string}}})=>
    c.client_info?.android_client_info?.package_name===packageName);
  const appId=app.client_info.mobilesdk_app_id,apiKey=app.api_key[0].current_key;
  if(typeof projectId==='string'&&typeof senderId==='string'&&/^\d+$/.test(senderId)&&
    typeof appId==='string'&&appId.startsWith('1:'+senderId+':android:')&&
    typeof apiKey==='string'&&/^AIza[\w-]{35}$/.test(apiKey))return {projectId,senderId,appId,apiKey};
 }catch{ /* Do not expose file contents. */ }
 throw new BadRequestException('Select google-services.json for '+packageName+'.');
}

function key(){
 const raw=process.env.FAJI_VERIFICATION_ENCRYPTION_KEY;
 if(!raw||!/^[a-f0-9]{64}$/i.test(raw))throw new ServiceUnavailableException('Platform encryption is unavailable.');
 return Buffer.from(hkdfSync('sha256',Buffer.from(raw,'hex'),'fajify','business-firebase-v1',32));
}
function seal(settings:{account:Account;android?:Android}){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(),iv);
 const ciphertext=Buffer.concat([cipher.update(JSON.stringify(settings)),cipher.final()]);
 return Buffer.concat([iv,cipher.getAuthTag(),ciphertext]);
}

export async function firebaseSettings(pool:Pick<Pool,'query'>):Promise<Settings|null>{
 const row=(await pool.query('SELECT encrypted_config,enabled,revision FROM business_firebase_settings WHERE singleton')).rows[0];
 if(!row){
  const account=configuredAccount();
  return account?{account,enabled:true,revision:'environment'}:null;
 }
 const bytes:Buffer=row.encrypted_config;
 const cipher=createDecipheriv('aes-256-gcm',key(),bytes.subarray(0,12));
 cipher.setAuthTag(bytes.subarray(12,28));
 const config=JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString());
 return {account:config.account,android:config.android,enabled:row.enabled,revision:row.revision};
}

export function status(config:Settings|null){
 return {configured:!!config,androidConfigured:!!config?.android,enabled:config?.enabled??false,
  projectId:config?.account.project_id??null,revision:config?.revision??'empty'};
}

@ApiTags('firebase-settings') @ApiBearerAuth('session')
@Controller({path:'admin/settings/firebase',version:'1'})
@UseGuards(IdentityGuard,AccountGuard,PrivilegedGuard,PlatformSettingsOwnerGuard,AdminScopeGuard,AdminRateGuard,AdminReadAuditGuard)
export class FirebaseSettingsController {
 constructor(@Inject(DATABASE_POOL)private readonly pool:Pool){}
 @Get() @Header('Cache-Control','no-store') @RequireAdminScope('integrations.read')
 async read(){return status(await firebaseSettings(this.pool));}

 @Post('test') @Header('Cache-Control','no-store') @ApiBody({type:FirebaseTestInput})
 @RequireAdminScopes('integrations.read','governance.write')
 async test(@Req()req:{identity:{subject:string}},@Body(validated(FirebaseTestInput))input:FirebaseTestInput){
  const config=await firebaseSettings(this.pool);
  if(!config?.enabled)throw new BadRequestException('Enable Business app push notifications first.');
  const device=(await this.pool.query<{token:string}>(`SELECT d.token FROM merchant_push_devices d
   JOIN account_access a ON a.identity_subject=d.subject AND NOT a.suspended
   JOIN user_profiles u ON u.identity_subject=d.subject AND NOT u.suspended
   WHERE d.installation=$1 AND d.expires_at>now()`,[input.installation])).rows[0];
  if(!device)throw new BadRequestException('No active Business app device matches this ID.');
  await this.pool.query("INSERT INTO admin_action_events(actor_subject,operation,resource_type,resource_id,outcome) VALUES($1,'firebase.test_requested','integration','business_firebase','applied')",
   [req.identity.subject]);
  let result:'sent'|'expired';
  try{result=await sendNotice(config.account,device.token,input.installation,true);}
  catch{throw new ServiceUnavailableException('Firebase could not accept the test notification. Check the sender settings and try again.');}
  if(result==='expired')throw new BadRequestException('Device registration expired. Re-enable push in the Business app and copy its device ID again.');
  return {accepted:true};
 }

 @Post() @Header('Cache-Control','no-store') @ApiBody({type:FirebaseInput})
 @RequireAdminScopes('integrations.read','governance.write')
 async save(@Req()req:{identity:{subject:string}},@Body(validated(FirebaseInput))input:FirebaseInput){
  const prior=await firebaseSettings(this.pool);
  const account=input.service?parseService(input.service):prior?.account;
  const android=input.android?parseAndroid(input.android):prior?.android;
  if(!account||(!android&&!prior))throw new BadRequestException('Select both Firebase JSON files.');
  if(android&&android.projectId!==account.project_id)throw new BadRequestException('Both files must belong to the same Firebase project.');
  if(prior&&prior.account.project_id!==account.project_id)throw new BadRequestException('Project changes require migrating registered devices.');
  const encrypted=seal({account,android});
  if(input.enabled){
   try{await verifyProvider(account);}catch{throw new BadRequestException('Firebase check failed. Check the service account, Cloud Messaging API and sender permissions.');}
  }
  const c=await this.pool.connect();
  try{
   await c.query('BEGIN');
   await c.query('SELECT pg_advisory_xact_lock(830754092)');
   const current=await firebaseSettings(c);
   if(status(current).revision!==input.revision||status(prior).revision!==input.revision)throw new ConflictException('Settings changed. Reload and try again.');
   const row=(await c.query(`INSERT INTO business_firebase_settings(encrypted_config,enabled) VALUES($1,$2)
    ON CONFLICT(singleton) DO UPDATE SET encrypted_config=excluded.encrypted_config,enabled=excluded.enabled,
    revision=gen_random_uuid(),updated_at=now() RETURNING revision`,[encrypted,input.enabled])).rows[0];
   await c.query("INSERT INTO admin_action_events(actor_subject,operation,resource_type,resource_id,outcome) VALUES($1,$2,'integration','business_firebase','applied')",
    [req.identity.subject,input.enabled?'firebase.enabled':'firebase.disabled']);
   await c.query('COMMIT');
   return status({account,android,enabled:input.enabled,revision:row.revision});
  }catch(error){await c.query('ROLLBACK');throw error;}finally{c.release();}
 }
}
