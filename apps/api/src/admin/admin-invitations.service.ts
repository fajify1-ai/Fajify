import {BadRequestException,ConflictException,ForbiddenException,Inject,Injectable,ServiceUnavailableException} from '@nestjs/common';
import {createHmac,randomUUID,timingSafeEqual} from 'node:crypto';
import {Pool,type PoolClient} from 'pg';
import {DATABASE_POOL} from '../tokens';
import {normalizeAuthenticationOrigins} from '../auth/auth-origins';
import {BetterAuthService} from '../auth/better-auth.service';
import {AdminCommandService} from './admin-command.service';
import type {AcceptAdminInvitationInput,AdminInvitationCommandInput,AdminInvitationInput,AdminInvitationIssuedView,AdminInvitationView} from './admin-invitations.dto';
import type {AdminScope} from './admin-scope.guard';

const uuidPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const unavailable='This invitation has expired, was revoked, or has already been used. Ask the Head Administrator for a fresh link.';

function trustedOrigin(origin:string|undefined){
 if(!origin||origin.length>255||!normalizeAuthenticationOrigins(process.env.FAJI_WEB_ORIGINS??'').includes(origin))
  throw new ForbiddenException('Use the Fajify Admin invitation page');
 return origin;
}

function commandReason(value:string){
 const reason=value.trim();
 if(reason.length<8)throw new BadRequestException('Enter a reason of at least eight characters');
 return reason;
}

@Injectable()
export class AdminInvitationsService {
 constructor(
  @Inject(DATABASE_POOL) private readonly pool:Pool,
  @Inject(AdminCommandService) private readonly commands:AdminCommandService,
  @Inject(BetterAuthService) private readonly auth:BetterAuthService
 ){}

 async list():Promise<AdminInvitationView[]>{
  const result=await this.pool.query<AdminInvitationView>(`
   SELECT id,email,display_name AS name,expires_at AS "expiresAt",
    CASE WHEN accepted_at IS NOT NULL THEN 'accepted' WHEN revoked_at IS NOT NULL THEN 'revoked'
     WHEN expires_at<=now() THEN 'expired' ELSE 'pending' END AS status
   FROM admin_staff_invitations ORDER BY created_at DESC,id DESC LIMIT 50`);
  return result.rows;
 }

 private signature(id:string){
  const secret=process.env.BETTER_AUTH_SECRET;
  if(!secret||secret.length<32)throw new ServiceUnavailableException('Staff invitations are unavailable');
  return createHmac('sha256',secret).update('fajify:admin-staff-invitation:v1:'+id).digest();
 }

 async issue(actor:string,requestOrigin:string|undefined,input:AdminInvitationInput):Promise<AdminInvitationIssuedView>{
  const origin=trustedOrigin(requestOrigin);
  const reason=commandReason(input.reason);
  const email=input.email.trim().toLowerCase(),name=input.name.trim(),scopes=[...input.scopes].sort();
  if(name.length<2)throw new BadRequestException('Enter the staff member’s name');
  if(!this.auth.canSendStaffInvitations())throw new ServiceUnavailableException('Staff invitation email is unavailable');
  const result=await this.commands.execute({
   actor,requestKey:input.requestKey,operation:'admin.staff.invite',resourceType:'admin_invitation',resourceId:email,
   payload:{email,name,scopes,origin,reason},reason
  },async client=>{
   await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['staff-invite:'+email]);
   if(await this.emailInUse(client,email))throw new ConflictException('That email already belongs to a Fajify account. Use a dedicated staff email.');
   await client.query(`UPDATE admin_staff_invitations SET revoked_at=now()
    WHERE email=$1 AND revoked_at IS NULL AND accepted_at IS NULL`,[email]);
   const id=randomUUID();
   await client.query(`INSERT INTO admin_staff_invitations(id,email,display_name,origin,scopes,created_by)
    VALUES($1,$2,$3,$4,$5,$6)`,[id,email,name,origin,scopes,actor]);
   return {id};
  });
  const active=await this.pool.query(`SELECT 1 FROM admin_staff_invitations
   WHERE id=$1 AND revoked_at IS NULL AND accepted_at IS NULL AND expires_at>now()`,[result.id]);
  if(!active.rowCount)return {id:result.id,delivery:'inactive'};
  const url=new URL('/staff-invitation',origin);
  url.hash=result.id+'.'+this.signature(result.id).toString('base64url');
  try{await this.auth.sendStaffInvitation(email,url.href);}
  catch{return {id:result.id,delivery:'unconfirmed'};}
  return {id:result.id,delivery:'sent'};
 }

 async revoke(actor:string,id:string,input:AdminInvitationCommandInput){
  const reason=commandReason(input.reason);
  return this.commands.execute({
   actor,requestKey:input.requestKey,operation:'admin.staff.invite_revoke',resourceType:'admin_invitation',resourceId:id,
   payload:{reason},reason
  },async client=>{
   const result=await client.query(`UPDATE admin_staff_invitations SET revoked_at=now()
    WHERE id=$1 AND revoked_at IS NULL AND accepted_at IS NULL AND expires_at>now()`,[id]);
   return {changed:result.rowCount===1};
  });
 }

 private async emailInUse(client:PoolClient,email:string){
  const result=await client.query('SELECT 1 FROM auth_user WHERE lower(email)=$1',[email]);
  return result.rowCount!==0;
 }

 async accept(requestOrigin:string|undefined,input:AcceptAdminInvitationInput){
  const origin=trustedOrigin(requestOrigin);
  const [id,proof]=input.token.split('.');
  if(!uuidPattern.test(id)||!proof)throw new ConflictException(unavailable);
  const supplied=Buffer.from(proof,'base64url'),expected=this.signature(id);
  if(supplied.length!==expected.length||!timingSafeEqual(supplied,expected))throw new ConflictException(unavailable);

  const client=await this.pool.connect();
  try{
   await client.query('BEGIN');
   await client.query("SET LOCAL lock_timeout='5s'");
   const record=await client.query<{email:string;display_name:string;created_by:string;scopes:AdminScope[]}>(`
    SELECT email,display_name,created_by,scopes FROM admin_staff_invitations
    WHERE id=$1 AND origin=$2 AND revoked_at IS NULL AND accepted_at IS NULL AND expires_at>now() FOR UPDATE`,[id,origin]);
   const invitation=record.rows[0];
   if(!invitation||await this.emailInUse(client,invitation.email))throw new ConflictException(unavailable);
   const subject=randomUUID();
   const passwordHash=await this.auth.hashStaffPassword(input.password);
   await client.query(`INSERT INTO auth_user(id,name,email,email_verified,account_type) VALUES($1,$2,$3,true,'admin')`,
    [subject,invitation.display_name,invitation.email]);
   await client.query(`INSERT INTO auth_account(id,account_id,provider_id,user_id,password) VALUES($1,$2,'credential',$2,$3)`,
    [randomUUID(),subject,passwordHash]);
   await client.query('SELECT faji_admin_set_access($1,$2,true,$3::varchar[],$4)',
    [invitation.created_by,subject,invitation.scopes,'Staff accepted an approved invitation']);
   await client.query('UPDATE admin_staff_invitations SET accepted_at=now() WHERE id=$1',[id]);
   await client.query(`INSERT INTO admin_action_events(actor_subject,operation,resource_type,resource_id,outcome)
    VALUES($1,'admin.staff.invite_accept','admin_invitation',$2,'applied')`,[subject,id]);
   await client.query('COMMIT');
   return {accepted:true};
  }catch(error){
   await client.query('ROLLBACK');
   if(['23505','P0001','55P03','40P01'].includes((error as {code?:string}).code??''))throw new ConflictException(unavailable);
   throw error;
  }finally{client.release();}
 }
}
