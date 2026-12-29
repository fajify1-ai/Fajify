import {BadRequestException,Body,ConflictException,Controller,ForbiddenException,Get,Header,HttpCode,HttpException,Inject,Optional,Post,Req,ServiceUnavailableException,UseGuards} from '@nestjs/common';
import {ApiBearerAuth,ApiBody,ApiOkResponse,ApiProperty,ApiTags} from '@nestjs/swagger';
import {IsIn,IsString,Matches,MaxLength,MinLength} from 'class-validator';
import {createHmac,randomInt,randomUUID,timingSafeEqual} from 'node:crypto';
import type {Pool,PoolClient} from 'pg';
import nodemailer from 'nodemailer';
import {DATABASE_POOL} from '../tokens';
import {IdentityGuard} from '../auth/identity.guard';
import {AccountGuard} from '../auth/account.guard';
import type {VerifiedIdentity} from '../auth/identity.types';
import {validated} from '../customer/customer-http';

export const HEAD_BOOTSTRAP_SENDER='FAJI_HEAD_BOOTSTRAP_SENDER';
const SES_TLS_PORTS=[465,587,2465,2587] as const;
type SesTlsPort=(typeof SES_TLS_PORTS)[number];
export type BootstrapSmtp={region:string;port:SesTlsPort;sender:string;username:string;password:string};
type Sender=(config:BootstrapSmtp,recipient:string,code:string)=>Promise<void>;
class HeadEmailInput implements BootstrapSmtp{
 @ApiProperty({type:String}) @IsString() @MaxLength(32) region!:string;
 @ApiProperty({type:Number,enum:[...SES_TLS_PORTS]}) @IsIn([...SES_TLS_PORTS]) port!:SesTlsPort;
 @ApiProperty({type:String}) @IsString() @MaxLength(254) sender!:string;
 @ApiProperty({type:String,writeOnly:true}) @IsString() @MinLength(16) @MaxLength(128) username!:string;
 @ApiProperty({type:String,writeOnly:true}) @IsString() @MinLength(16) @MaxLength(256) password!:string;
}
class HeadCodeInput{
 @ApiProperty({type:String,writeOnly:true}) @IsString() @Matches(/^\d{8}$/) code!:string;
}
type RequestIdentity={identity:VerifiedIdentity};
type BootstrapState={email:string;email_verified:boolean;two_factor_enabled:boolean};
const stateSchema={type:'object' as const,properties:{email:{type:'string' as const},emailVerified:{type:'boolean' as const},mfaEnrolled:{type:'boolean' as const}}};
const unavailable=()=>new ServiceUnavailableException('Head setup is unavailable.');
export function validateBootstrapSmtp(input:BootstrapSmtp){
 const domain=process.env.FAJI_SES_SENDER_DOMAIN;
 if(!domain||!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain))throw unavailable();
 if(!/^(?:us|eu|ap|sa|ca|me|af|il|mx)-[a-z]+(?:-[a-z]+)?-[1-9][0-9]?$/.test(input.region)||
 !SES_TLS_PORTS.includes(input.port)||input.sender.length>254||
 !/^[a-z0-9][a-z0-9._+-]{0,63}@[a-z0-9.-]+$/i.test(input.sender)||input.sender.split('@')[1].toLowerCase()!==domain||
 !/^[A-Za-z0-9]{16,128}$/.test(input.username)||!/^[A-Za-z0-9+/=]{16,256}$/.test(input.password))
  throw new BadRequestException('Use region-specific SES SMTP credentials, TLS port 465, 587, 2465 or 2587, and the approved sender domain.');
 return {region:input.region,port:input.port,sender:input.sender,username:input.username,password:input.password};
}
export async function sendHeadVerification(input:BootstrapSmtp,recipient:string,code:string){
 const config=validateBootstrapSmtp(input),host='email-smtp.'+config.region+'.amazonaws.com';
 const transport=nodemailer.createTransport({host,port:config.port,secure:config.port===465||config.port===2465,requireTLS:true,tls:{minVersion:'TLSv1.2',servername:host,rejectUnauthorized:true},auth:{user:config.username,pass:config.password},disableFileAccess:true,disableUrlAccess:true,connectionTimeout:5000,greetingTimeout:5000,socketTimeout:10000,logger:false,debug:false});
 try{const result=await transport.sendMail({from:{name:'Fajify',address:config.sender},to:recipient,subject:'Verify your Fajify Head Administrator mailbox',text:'Confirm ownership of this email for your Fajify Head Administrator account.\n\nVerification code: '+code+'\n\nExpires in 10 minutes. Enter it on your Fajify Head setup page. If you did not request setup, ignore this message.'});if(result.accepted.length!==1||result.rejected.length)throw unavailable();}
 finally{transport.close();}
}
function digest(subject:string,id:string,code:string){
 const secret=process.env.BETTER_AUTH_SECRET;if(!secret||secret.length<32)throw unavailable();
 return createHmac('sha256',secret).update('fajify:head-email:v1\0'+subject+'\0'+id+'\0'+code).digest('hex');
}
function parseChallenge(value:string):{digest:string;attempts:number;ready:boolean}{
 try{const data=JSON.parse(value);if(typeof data.digest==='string'&&/^[0-9a-f]{64}$/.test(data.digest)&&Number.isInteger(data.attempts)&&data.attempts>=0&&data.attempts<=5&&typeof data.ready==='boolean')return data;}catch{/* Fail closed. */}
 throw unavailable();
}
const key=(subject:string)=>'fajify-head-email-bootstrap:'+subject;

@ApiTags('head-bootstrap') @ApiBearerAuth('session')
@Controller({path:'admin/head-bootstrap',version:'1'})
@UseGuards(IdentityGuard,AccountGuard)
export class HeadBootstrapController{
 constructor(@Inject(DATABASE_POOL)private readonly pool:Pool,@Optional() @Inject(HEAD_BOOTSTRAP_SENDER)private readonly sender:Sender=sendHeadVerification){}
 private async eligible(c:Pick<Pool,'query'>|PoolClient,identity:VerifiedIdentity,lock=false):Promise<BootstrapState>{
  const configured=process.env.FAJI_PLATFORM_ADMIN_OWNER_EMAIL?.trim().toLowerCase();
  const exact=process.env.FAJI_HEAD_BOOTSTRAP_SUBJECT;
  if(process.env.FAJI_HEAD_BOOTSTRAP_ENABLED!=='true'||!configured||!exact)throw unavailable();
  // Explicit identity binding guards against an old or reassigned email. No roles may be granted yet.
  if(identity.accountType!=='admin'||identity.subject!==exact||identity.roles.length||!identity.sessionId)throw new ForbiddenException('Head setup is unavailable.');
  const result=await c.query<BootstrapState>(`SELECT u.email,u.email_verified,u.two_factor_enabled FROM auth_user u
   JOIN account_access a ON a.identity_subject=u.id AND a.account_type='admin' AND NOT a.suspended AND a.revoked_after IS NULL
   JOIN user_profiles p ON p.identity_subject=u.id AND NOT p.suspended
   WHERE u.id=$1 AND lower(u.email)=$2 AND u.account_type='admin'
   AND NOT EXISTS(SELECT 1 FROM platform_admin_owner)
   AND NOT EXISTS(SELECT 1 FROM application_roles WHERE identity_subject=u.id)
   AND NOT EXISTS(SELECT 1 FROM admin_scope_grants WHERE identity_subject=u.id)`+(lock?' FOR UPDATE OF u,a':''),[identity.subject,configured]);
  if(result.rowCount!==1)throw new ForbiddenException('Head setup is unavailable.');
  return result.rows[0];
 }
 private async freshMfa(c:Pick<Pool,'query'>|PoolClient,identity:VerifiedIdentity,state:BootstrapState){
  if(!state.two_factor_enabled)throw new ForbiddenException('Enroll an authenticator and reauthenticate first.');
  const result=await c.query(`SELECT 1 FROM auth_session WHERE id=$1 AND user_id=$2 AND expires_at>now() AND step_up_at>now()-interval '5 minutes' AND mfa_verified_at>now()-interval '5 minutes'`,[identity.sessionId,identity.subject]);
  if(result.rowCount!==1)throw new ForbiddenException('Reauthenticate with password and a fresh authenticator or recovery code.');
 }
 private async tx<T>(fn:(c:PoolClient)=>Promise<T>){const c=await this.pool.connect();try{await c.query('BEGIN');const r=await fn(c);await c.query('COMMIT');return r;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}
 @Get() @Header('Cache-Control','no-store') @ApiOkResponse({schema:stateSchema})
 async status(@Req()req:RequestIdentity){
  const s=await this.eligible(this.pool,req.identity);return {email:s.email,emailVerified:s.email_verified,mfaEnrolled:s.two_factor_enabled};
 }
 @Post('request') @HttpCode(200) @Header('Cache-Control','no-store') @ApiBody({type:HeadEmailInput}) @ApiOkResponse({schema:{type:'object',properties:{accepted:{type:'boolean'}}}})
 async request(@Req()req:RequestIdentity,@Body(validated(HeadEmailInput))input:HeadEmailInput){
  const who=req.identity,config=validateBootstrapSmtp(input),id=randomUUID(),code=String(randomInt(0,100000000)).padStart(8,'0');
  const challenge={digest:digest(who.subject,id,code),attempts:0,ready:false};
  const recipient=await this.tx(async c=>{
   const s=await this.eligible(c,who,true);await this.freshMfa(c,who,s);
   if(s.email_verified)throw new ConflictException('Mailbox already verified.');
   const sent=await c.query<{count:string;recent:boolean}>(`SELECT count(*)::text AS count,coalesce(bool_or(occurred_at>now()-interval '1 minute'),false) AS recent FROM identity_security_events WHERE actor_subject=$1 AND event_type='head_email_code_requested' AND occurred_at>now()-interval '1 hour'`,[who.subject]);
   if(Number(sent.rows[0].count)>=3||sent.rows[0].recent)throw new HttpException('Verification email limit reached. Try again later.',429);
   await c.query('DELETE FROM auth_verification WHERE identifier=$1',[key(who.subject)]);
   await c.query("INSERT INTO auth_verification(id,identifier,value,expires_at) VALUES($1,$2,$3,now()+interval '10 minutes')",[id,key(who.subject),JSON.stringify(challenge)]);
   await c.query("INSERT INTO identity_security_events(actor_subject,event_type) VALUES($1,'head_email_code_requested')",[who.subject]);
   return s.email;
  });
  try{await this.sender(config,recipient,code);}catch{
   await this.pool.query('DELETE FROM auth_verification WHERE id=$1 AND identifier=$2',[id,key(who.subject)]);
   throw new ServiceUnavailableException('SMTP could not confirm acceptance. Check sender configuration before retrying.');
  }
  const marked=await this.pool.query("UPDATE auth_verification SET value=$1,updated_at=now() WHERE id=$2 AND identifier=$3 AND expires_at>now()",[JSON.stringify({...challenge,ready:true}),id,key(who.subject)]);
  if(marked.rowCount!==1)throw new ConflictException('Verification request changed. Request a new code.');
  return {accepted:true};
 }
 @Post('verify') @HttpCode(200) @Header('Cache-Control','no-store') @ApiBody({type:HeadCodeInput}) @ApiOkResponse({schema:{type:'object',properties:{verified:{type:'boolean'}}}})
 async verify(@Req()req:RequestIdentity,@Body(validated(HeadCodeInput))input:HeadCodeInput){
  const who=req.identity;
  const verified=await this.tx(async c=>{
   const s=await this.eligible(c,who,true);await this.freshMfa(c,who,s);
   if(s.email_verified)throw new ConflictException('Mailbox already verified.');
   const row=(await c.query<{id:string;value:string}>('SELECT id,value FROM auth_verification WHERE identifier=$1 AND expires_at>now() FOR UPDATE',[key(who.subject)])).rows[0];
   if(!row)return false;
   const challenge=parseChallenge(row.value);
   if(!challenge.ready||challenge.attempts>=5)return false;
   const same=timingSafeEqual(Buffer.from(challenge.digest,'hex'),Buffer.from(digest(who.subject,row.id,input.code),'hex'));
   if(!same){
    const attempts=challenge.attempts+1;
    if(attempts>=5)await c.query('DELETE FROM auth_verification WHERE id=$1',[row.id]);
    else await c.query('UPDATE auth_verification SET value=$1,updated_at=now() WHERE id=$2',[JSON.stringify({...challenge,attempts}),row.id]);
    return false;
   }
   const updated=await c.query('UPDATE auth_user SET email_verified=true,updated_at=now() WHERE id=$1 AND NOT email_verified',[who.subject]);
   if(updated.rowCount!==1)throw unavailable();
   await c.query('DELETE FROM auth_verification WHERE id=$1',[row.id]);
   await c.query("INSERT INTO identity_security_events(actor_subject,event_type) VALUES($1,'head_mailbox_verified')",[who.subject]);
   return true;
  });
  if(!verified)throw new BadRequestException('Verification code is invalid or expired.');
  return {verified:true};
 }
}
