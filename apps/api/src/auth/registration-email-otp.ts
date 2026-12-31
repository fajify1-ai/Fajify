import {BadRequestException,ForbiddenException,HttpException,ServiceUnavailableException} from '@nestjs/common';
import {createHmac,randomInt,randomUUID,timingSafeEqual} from 'node:crypto';
import type {Pool,PoolClient} from 'pg';
import type {VerifiedIdentity} from './identity.types';

type Proof={email:string;email_verified:boolean};
type Verification={id:string;value:string;expired:boolean;cooldown:boolean};
const prefix='faji:business-registration-email:v1';
const hmac=(secret:string,...values:string[])=>createHmac('sha256',secret).update(JSON.stringify([prefix,...values])).digest('hex');
const identifier=(secret:string,subject:string)=>prefix+':'+hmac(secret,'subject',subject);
const hashCode=(secret:string,subject:string,email:string,code:string)=>hmac(secret,'code',subject,email,code);
const codeMatches=(left:string,right:string)=>/^[a-f0-9]{64}$/.test(left)&&timingSafeEqual(Buffer.from(left,'hex'),Buffer.from(right,'hex'));
type StoredCode={digest:string;attempts:number};
function parseCode(value:string):StoredCode|null{
 try{const p=JSON.parse(value);return typeof p.digest==='string'&&Number.isInteger(p.attempts)&&p.attempts>=0?{digest:p.digest,attempts:p.attempts}:null;}catch{return null;}
}
async function transaction<T>(pool:Pool,fn:(c:PoolClient)=>Promise<T>){
 const c=await pool.connect();try{await c.query('BEGIN');const result=await fn(c);await c.query('COMMIT');return result;}catch(error){await c.query('ROLLBACK');throw error;}finally{c.release();}
}
/** Recheck the same authenticated, still-active Business user and recent password/MFA proof under the account lock. */
async function lockAccount(client:PoolClient,identity:VerifiedIdentity):Promise<Proof>{
 if(identity.accountType!=='business'||!identity.sessionId)throw new ForbiddenException('Business session required');
 const result=await client.query<Proof>(`SELECT u.email,u.email_verified FROM auth_user u
  JOIN auth_session s ON s.user_id=u.id
  JOIN account_access a ON a.identity_subject=u.id
  JOIN user_profiles p ON p.identity_subject=u.id
  WHERE u.id=$1 AND s.id=$2 AND u.account_type='business' AND a.account_type='business'
   AND NOT a.suspended AND NOT p.suspended AND s.expires_at>now()
   AND (a.revoked_after IS NULL OR a.revoked_after<s.created_at)
   AND NOT EXISTS(SELECT 1 FROM revoked_identity_sessions r WHERE r.identity_subject=u.id AND r.session_id=s.id)
   AND s.step_up_at>now()-interval '5 minutes'
   AND (NOT u.two_factor_enabled OR s.mfa_verified_at>now()-interval '5 minutes')
  FOR UPDATE OF u FOR SHARE OF a,p,s`,[identity.subject,identity.sessionId]);
 if(result.rowCount!==1)throw new ForbiddenException('Reauthenticate with password and your enrolled factor');
 return result.rows[0];
}
/** Shared durable per-account quota, independent of IP and retries. No emails or codes in keys. */
async function budget(c:PoolClient,secret:string,subject:string,action:'send'|'verify',limit:number){
 const key=prefix+':budget:'+action+':'+hmac(secret,'budget',subject,action);
 const result=await c.query<{count:number}>(`INSERT INTO auth_rate_limit(id,key,count,last_request)
  VALUES($1,$2,1,(extract(epoch from clock_timestamp())*1000)::bigint)
  ON CONFLICT(key) DO UPDATE SET
   count=CASE WHEN auth_rate_limit.last_request<EXCLUDED.last_request-3600000 THEN 1 ELSE LEAST(auth_rate_limit.count+1,1000000) END,
   last_request=CASE WHEN auth_rate_limit.last_request<EXCLUDED.last_request-3600000 THEN EXCLUDED.last_request ELSE auth_rate_limit.last_request END
  RETURNING count`,[randomUUID(),key]);
 return result.rows[0].count<=limit;
}
async function currentCode(c:PoolClient,key:string){
 return (await c.query<Verification>(`SELECT id,value,expires_at<=now() AS expired,created_at>now()-interval '30 seconds' AS cooldown
  FROM auth_verification WHERE identifier=$1 ORDER BY created_at DESC,id DESC LIMIT 1 FOR UPDATE`,[key])).rows[0];
}
type Dispatch={kind:'verified'}|{kind:'rate'|'cooldown'}|{kind:'send';email:string;code:string;id:string};
/** Send only to the account's current database email; never accept a client recipient. */
export async function sendRegistrationEmailOtp(pool:Pool,identity:VerifiedIdentity,secret:string,deliver:(email:string,code:string)=>Promise<void>){
 const key=identifier(secret,identity.subject);
 const result=await transaction<Dispatch>(pool,async c=>{
  const account=await lockAccount(c,identity);
  if(account.email_verified)return {kind:'verified'};
  const previous=await currentCode(c,key);
  if(previous?.cooldown)return {kind:'cooldown'};
  if(!await budget(c,secret,identity.subject,'send',3))return {kind:'rate'};
  const code=String(randomInt(0,1_000_000)).padStart(6,'0'),id=randomUUID();
  const value=JSON.stringify({digest:hashCode(secret,identity.subject,account.email,code),attempts:0});
  await c.query('DELETE FROM auth_verification WHERE identifier=$1',[key]);
  await c.query("INSERT INTO auth_verification(id,identifier,value,expires_at) VALUES($1,$2,$3,now()+interval '5 minutes')",[id,key,value]);
  return {kind:'send',email:account.email,code,id};
 });
 if(result.kind==='verified')return {verified:true,sent:false};
 if(result.kind==='cooldown')throw new HttpException('Wait 30 seconds before requesting another code.',429);
 if(result.kind==='rate')throw new HttpException('Too many codes requested. Try again later.',429);
 if(result.kind!=='send')throw new ServiceUnavailableException('Verification is unavailable.');
 try{await deliver(result.email,result.code);}catch{
  // Delivery failed: invalidate only this issued challenge, never a newer code.
  await pool.query('DELETE FROM auth_verification WHERE id=$1 AND identifier=$2',[result.id,key]);
  throw new ServiceUnavailableException('Email verification delivery is unavailable. Try again.');
 }
 return {verified:false,sent:true};
}
export async function confirmRegistrationEmailOtp(pool:Pool,identity:VerifiedIdentity,secret:string,code:string){
 if(!/^\d{6}$/.test(code))throw new BadRequestException('Enter the six-digit verification code.');
 const key=identifier(secret,identity.subject);
 const result=await transaction<'verified'|'rate'|'invalid'>(pool,async c=>{
  const account=await lockAccount(c,identity);
  if(account.email_verified)return 'verified'; // Idempotent after a confirmed verification response is lost.
  if(!await budget(c,secret,identity.subject,'verify',10))return 'rate';
  const current=await currentCode(c,key),stored=current&&parseCode(current.value);
  if(!current||current.expired||!stored||stored.attempts>=3){
   await c.query('DELETE FROM auth_verification WHERE identifier=$1',[key]);return 'invalid';
  }
  if(!codeMatches(stored.digest,hashCode(secret,identity.subject,account.email,code))){
   if(stored.attempts+1>=3)await c.query('DELETE FROM auth_verification WHERE identifier=$1',[key]);
   else await c.query('UPDATE auth_verification SET value=$2,updated_at=now() WHERE id=$1',[current.id,JSON.stringify({...stored,attempts:stored.attempts+1})]);
   return 'invalid';
  }
  // Account lock binds the OTP to this subject and current email. No session, phone, or role is granted here.
  await c.query('UPDATE auth_user SET email_verified=true,updated_at=now() WHERE id=$1 AND email=$2',[identity.subject,account.email]);
  await c.query('DELETE FROM auth_verification WHERE identifier=$1',[key]);
  await c.query("INSERT INTO identity_security_events(actor_subject,event_type) VALUES($1,'business_registration_email_verified')",[identity.subject]);
  return 'verified';
 });
 if(result==='rate')throw new HttpException('Too many verification attempts. Try again later.',429);
 if(result==='invalid')throw new BadRequestException('Invalid or expired verification code. Request a new code if needed.');
 return {verified:true};
}
