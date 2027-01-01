import {CanActivate,ExecutionContext,ForbiddenException,Inject,Injectable,ServiceUnavailableException} from '@nestjs/common';
import type {Pool} from 'pg';
import type {VerifiedIdentity} from '../auth/identity.types';
import {DATABASE_POOL} from '../tokens';
import {ADMIN_SCOPES} from './admin-scope.guard';

/** Provider credentials are a Head Administrator responsibility, never a delegated
 * integration scope. The owner identity is anchored in PostgreSQL and configured
 * by the operator. All authorized scopes must still be active. Mutations also
 * require a fresh password and authenticator proof on this exact session. */
@Injectable()
export class PlatformSettingsOwnerGuard implements CanActivate {
 constructor(@Inject(DATABASE_POOL)private readonly pool:Pool){}
 async canActivate(context:ExecutionContext):Promise<boolean>{
  const {identity,method}=context.switchToHttp().getRequest<{identity?:VerifiedIdentity;method?:string}>();
  const ownerEmail=process.env.FAJI_PLATFORM_ADMIN_OWNER_EMAIL?.trim().toLowerCase();
  if(!ownerEmail||ownerEmail.length>254)throw new ServiceUnavailableException('Head Administrator is not configured');
  if(!identity?.subject||identity.accountType!=='admin'||!identity.roles.includes('platform-admin')||!identity.sessionId)
   throw new ForbiddenException('Head Administrator access required');
  try{
   const result=await this.pool.query(`
    SELECT 1 FROM auth_user u
    JOIN platform_admin_owner o ON o.singleton=true AND o.identity_subject=u.id
    JOIN application_roles r ON r.identity_subject=u.id AND r.role='platform-admin'
    JOIN account_access a ON a.identity_subject=u.id AND a.account_type='admin'
    JOIN user_profiles p ON p.identity_subject=u.id
    JOIN auth_session s ON s.id=$3 AND s.user_id=u.id
    WHERE u.id=$1 AND lower(u.email)=$2 AND u.email_verified=true AND u.account_type='admin'
      AND NOT a.suspended AND NOT p.suspended AND s.expires_at>now()
      AND (a.revoked_after IS NULL OR a.revoked_after<s.created_at)
      AND NOT EXISTS(SELECT 1 FROM revoked_identity_sessions revoked WHERE revoked.identity_subject=u.id AND revoked.session_id=s.id)
      AND NOT EXISTS(SELECT 1 FROM unnest($4::varchar[]) required(scope)
        WHERE NOT EXISTS(SELECT 1 FROM admin_scope_grants g WHERE g.identity_subject=u.id AND g.scope=required.scope AND g.active=true))
      AND ($5::boolean=false OR (u.two_factor_enabled=true AND s.step_up_at>now()-interval '5 minutes'
        AND s.mfa_verified_at>now()-interval '5 minutes'))
   `,[identity.subject,ownerEmail,identity.sessionId,[...ADMIN_SCOPES],method!=='GET']);
   if(result.rowCount!==1)throw new ForbiddenException('Head Administrator access and fresh authenticator proof required');
   return true;
  }catch(error){
   if(error instanceof ForbiddenException)throw error;
   throw new ServiceUnavailableException('Platform settings authorization unavailable');
  }
 }
}
