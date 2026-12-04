import {CanActivate,ExecutionContext,ForbiddenException,Inject,Injectable,UnauthorizedException} from '@nestjs/common';
import {AccessService} from './access.service';
import type {VerifiedIdentity} from './identity.types';
import {ACCOUNT_TYPE_POLICY,type AccountType} from './account-type.policy';
@Injectable()
export class AccountGuard implements CanActivate {
 constructor(@Inject(AccessService) private readonly access:AccessService){}
 async canActivate(ctx:ExecutionContext):Promise<boolean>{
  const identity=ctx.switchToHttp().getRequest<{identity?:VerifiedIdentity}>().identity;
  if(!identity)throw new UnauthorizedException();
  try{
   const handler=ctx.getHandler?.();
   const controller=ctx.getClass?.();
   const expected=((handler&&Reflect.getMetadata(ACCOUNT_TYPE_POLICY,handler))
    ??(controller&&Reflect.getMetadata(ACCOUNT_TYPE_POLICY,controller))) as AccountType|undefined;
   if(expected&&identity.accountType!==expected)throw new ForbiddenException('This account cannot access this experience');
   const state=await this.access.state(identity.subject);
   if(state.suspended||state.revokedAfter && state.revokedAfter.getTime()/1000>=identity.issuedAt)return false;
   if(identity.sessionId&&await this.access.sessionRevoked(identity.subject,identity.sessionId))return false;
   return true;
  }catch(error){if(error instanceof ForbiddenException)throw error;return false;}
 }
}
