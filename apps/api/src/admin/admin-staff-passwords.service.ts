import {BadRequestException,ConflictException,Inject,Injectable,NotFoundException,ServiceUnavailableException} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {Pool,type PoolClient} from 'pg';
import {DATABASE_POOL} from '../tokens';
import {BetterAuthService} from '../auth/better-auth.service';
import {AdminCommandService} from './admin-command.service';
import {staffLinkOrigin,staffLinkToken,verifiedStaffLinkId} from './admin-staff-link';
import type {CompleteStaffPasswordResetInput,StaffPasswordResetInput,StaffPasswordResetIssuedView} from './admin-staff-passwords.dto';

const unavailable='This reset link is no longer available. Ask the Head Administrator for a new link.';

@Injectable()
export class AdminStaffPasswordsService {
 constructor(
  @Inject(DATABASE_POOL) private readonly pool:Pool,
  @Inject(AdminCommandService) private readonly commands:AdminCommandService,
  @Inject(BetterAuthService) private readonly auth:BetterAuthService
 ){}

 async issue(actor:string,subject:string,requestOrigin:string|undefined,input:StaffPasswordResetInput):Promise<StaffPasswordResetIssuedView>{
  const origin=staffLinkOrigin(requestOrigin);
  const reason=input.reason.trim();
  if(reason.length<8)throw new BadRequestException('Enter a reason of at least eight characters');
  if(!subject||subject.length>255||subject===actor)throw new ConflictException('Choose a different staff account');
  if(!await this.auth.canSendStaffEmail())throw new ServiceUnavailableException('Staff password reset email is unavailable');

  const result=await this.commands.execute({
   actor,requestKey:input.requestKey,operation:'admin.staff.password_reset_required',
   resourceType:'admin_identity',resourceId:subject,payload:{origin,reason},reason
  },async client=>{
   if(!await this.activeStaff(client,subject))throw new NotFoundException('Active staff administrator not found');
   const credential=await client.query(`SELECT 1 FROM auth_account
    WHERE user_id=$1 AND provider_id='credential' AND password IS NOT NULL FOR UPDATE`,[subject]);
   if(credential.rowCount!==1)throw new NotFoundException('Active staff administrator not found');
   await client.query(`UPDATE admin_staff_password_resets SET superseded_at=now()
    WHERE staff_subject=$1 AND completed_at IS NULL AND superseded_at IS NULL`,[subject]);
   const id=randomUUID();
   await client.query('INSERT INTO admin_staff_password_resets(id,staff_subject,origin) VALUES($1,$2,$3)',[id,subject,origin]);
   await client.query('UPDATE account_access SET revoked_after=now(),updated_at=now() WHERE identity_subject=$1',[subject]);
   await this.revokeCredentialsInFlight(client,subject);
   return {id};
  });
  const active=await this.pool.query<{email:string}>(`
   SELECT u.email FROM admin_staff_password_resets r JOIN auth_user u ON u.id=r.staff_subject
   WHERE r.id=$1 AND r.superseded_at IS NULL AND r.completed_at IS NULL AND r.expires_at>now()`,[result.id]);
  if(!active.rows[0])return {delivery:'inactive'};
  const url=new URL('/staff-password-reset',origin);
  url.hash=staffLinkToken('password-reset',result.id);
  try{await this.auth.sendStaffPasswordReset(active.rows[0].email,url.href);}
  catch{return {delivery:'unconfirmed'};}
  return {delivery:'sent'};
 }

 async complete(requestOrigin:string|undefined,input:CompleteStaffPasswordResetInput){
  const origin=staffLinkOrigin(requestOrigin);
  const id=verifiedStaffLinkId('password-reset',input.token);
  if(!id)throw new ConflictException(unavailable);
  const client=await this.pool.connect();
  try{
   await client.query('BEGIN');
   await client.query("SET LOCAL lock_timeout='5s'");
   const selection=await client.query<{staff_subject:string}>(`
    SELECT staff_subject FROM admin_staff_password_resets
    WHERE id=$1 AND origin=$2 AND superseded_at IS NULL AND completed_at IS NULL AND expires_at>now()`,[id,origin]);
   const subject=selection.rows[0]?.staff_subject;
   if(!subject||!await this.activeStaff(client,subject))throw new ConflictException(unavailable);
   const reset=await client.query(`SELECT 1 FROM admin_staff_password_resets
    WHERE id=$1 AND superseded_at IS NULL AND completed_at IS NULL AND expires_at>clock_timestamp()`,[id]);
   if(!reset.rowCount)throw new ConflictException(unavailable);
   const credential=await client.query<{id:string;password:string|null}>(`
    SELECT id,password FROM auth_account WHERE user_id=$1 AND provider_id='credential' FOR UPDATE`,[subject]);
   const {id:credentialId,password:oldPassword}=credential.rows[0]??{};
   if(credential.rowCount!==1||!oldPassword)throw new ConflictException(unavailable);
   if(await this.auth.verifyStaffPassword(input.password,oldPassword))
    throw new BadRequestException('Choose a password different from your current password');
   const password=await this.auth.hashStaffPassword(input.password);
   const consumed=await client.query(`UPDATE admin_staff_password_resets SET completed_at=clock_timestamp()
    WHERE id=$1 AND expires_at>clock_timestamp()`,[id]);
   if(!consumed.rowCount)throw new ConflictException(unavailable);
   await client.query('UPDATE auth_account SET password=$2,updated_at=now() WHERE id=$1',[credentialId,password]);
   await this.revokeCredentialsInFlight(client,subject);
   await client.query(`INSERT INTO admin_action_events(actor_subject,operation,resource_type,resource_id,outcome)
    VALUES($1,'admin.staff.password_reset_completed','admin_identity',$1,'applied')`,[subject]);
   await client.query('COMMIT');
   return {completed:true};
  }catch(error){
   await client.query('ROLLBACK');
   if(['40P01','40001','55P03'].includes((error as {code?:string}).code??''))throw new ConflictException(unavailable);
   throw error;
  }finally{client.release();}
 }

 private async activeStaff(client:PoolClient,subject:string){
  const result=await client.query(`
   SELECT u.id FROM auth_user u
   JOIN account_access a ON a.identity_subject=u.id
   JOIN user_profiles p ON p.identity_subject=u.id
   JOIN application_roles r ON r.identity_subject=u.id AND r.role='platform-admin'
   WHERE u.id=$1 AND u.account_type='admin' AND a.account_type='admin' AND u.email_verified
    AND NOT a.suspended AND NOT p.suspended
    AND NOT EXISTS(SELECT 1 FROM platform_admin_owner WHERE identity_subject=u.id)
    AND EXISTS(SELECT 1 FROM auth_account WHERE user_id=u.id AND provider_id='credential' AND password IS NOT NULL)
   FOR UPDATE OF u,a,p`,[subject]);
  return result.rowCount===1;
 }

 private async revokeCredentialsInFlight(client:PoolClient,subject:string){
  await client.query('DELETE FROM auth_session WHERE user_id=$1',[subject]);
  await client.query(`DELETE FROM auth_verification WHERE value=$1 AND (
   identifier LIKE 'reset-password:%' OR identifier LIKE 'trust-device-%' OR identifier LIKE '2fa-%'
  )`,[subject]);
 }
}
