import {CanActivate,ExecutionContext,ForbiddenException,UnauthorizedException,Injectable,Optional,Inject} from '@nestjs/common';
import type {VerifiedIdentity} from './identity.types';

/** Privileged actions require an operator-granted admin role and verification bound to the current session. */
@Injectable()
export class PrivilegedGuard implements CanActivate {
 constructor(@Optional() @Inject('FAJI_AUTH_CLOCK') private readonly now:()=>number=()=>Math.floor(Date.now()/1000)){}
 canActivate(context:ExecutionContext):boolean {
  const identity=context.switchToHttp().getRequest<{identity?:VerifiedIdentity}>().identity;
  const now=this.now();
  if(!identity||identity.accountType!=='admin'||!identity.roles.includes('platform-admin'))
   throw new ForbiddenException('Platform administrator required');
  if(!identity.authTime||!Number.isInteger(identity.authTime)||identity.authTime>now||identity.authTime<1)
   throw new UnauthorizedException('Complete administrator sign-in');
  return true;
 }
}
