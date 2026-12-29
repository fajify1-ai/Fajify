import {Body,Controller,Get,Header,HttpCode,Inject,Post,Req,UseGuards,ForbiddenException} from '@nestjs/common';
import {ApiBearerAuth,ApiBody,ApiOkResponse,ApiProperty,ApiTags} from '@nestjs/swagger';
import {IsBoolean,IsIn,IsString,IsUUID,MaxLength,MinLength} from 'class-validator';
import {IdentityGuard} from '../auth/identity.guard';
import {AccountGuard} from '../auth/account.guard';
import {PrivilegedGuard} from '../auth/privileged.guard';
import {AdminRateGuard} from '../auth/admin-rate.guard';
import {BetterAuthService} from '../auth/better-auth.service';
import type {VerifiedIdentity} from '../auth/identity.types';
import {PlatformAdminOwnerGuard} from './admin-access.service';
import {AdminReadAuditGuard} from './admin-read-audit.guard';
import {validated} from '../customer/customer-http';
import {EmailDeliveryService,SES_TLS_PORTS,type SesTlsPort} from '../email/email-delivery.service';
class EmailRevision {
 @ApiProperty({type:String,format:'uuid'}) @IsUUID('4') revision!:string;
}
class EmailDraft extends EmailRevision {
 @ApiProperty({type:String}) @IsString() @MaxLength(32) region!:string;
 @ApiProperty({type:Number,enum:[...SES_TLS_PORTS]}) @IsIn([...SES_TLS_PORTS]) port!:SesTlsPort;
 @ApiProperty({type:String}) @IsString() @MaxLength(254) sender!:string;
 @ApiProperty({type:String,writeOnly:true}) @IsString() @MinLength(16) @MaxLength(128) username!:string;
 @ApiProperty({type:String,writeOnly:true}) @IsString() @MinLength(16) @MaxLength(256) password!:string;
}
class EmailActivation extends EmailRevision {
 @ApiProperty({type:Boolean}) @IsBoolean() enabled!:boolean;
}
type ReqIdentity={identity:VerifiedIdentity};
const providerSchema={type:'object' as const,nullable:true,properties:{region:{type:'string' as const},port:{type:'number' as const,enum:[...SES_TLS_PORTS]},sender:{type:'string' as const}}};
const statusSchema={type:'object' as const,properties:{managed:{type:'boolean' as const},configured:{type:'boolean' as const},revision:{type:'string' as const,nullable:true},draft:providerSchema,active:providerSchema,testedAt:{type:'string' as const,nullable:true},canActivate:{type:'boolean' as const}}};
@ApiTags('admin-email-settings') @ApiBearerAuth('session')
@Controller({path:'admin/settings/email',version:'1'})
@UseGuards(IdentityGuard,AccountGuard,PrivilegedGuard,PlatformAdminOwnerGuard,AdminRateGuard,AdminReadAuditGuard)
export class AdminEmailSettingsController{
 constructor(@Inject(EmailDeliveryService)private readonly email:EmailDeliveryService,@Inject(BetterAuthService)private readonly auth:BetterAuthService){}
 @Get() @Header('Cache-Control','no-store') @ApiOkResponse({schema:statusSchema})
 status(){return this.email.status();}
 @Post() @HttpCode(200) @Header('Cache-Control','no-store') @ApiBody({type:EmailDraft}) @ApiOkResponse({schema:statusSchema})
 async draft(@Req()req:ReqIdentity,@Body(validated(EmailDraft))input:EmailDraft){
  await this.confirm(req.identity);return this.email.save(req.identity.subject,input.revision,input);
 }
 @Post('test') @HttpCode(200) @Header('Cache-Control','no-store') @ApiBody({type:EmailRevision}) @ApiOkResponse({schema:statusSchema})
 async test(@Req()req:ReqIdentity,@Body(validated(EmailRevision))input:EmailRevision){
  await this.confirm(req.identity);
  // Guard already verifies this configured email belongs to the active Head Administrator.
  return this.email.test(req.identity.subject,input.revision,process.env.FAJI_PLATFORM_ADMIN_OWNER_EMAIL!.trim().toLowerCase());
 }
 @Post('activation') @HttpCode(200) @Header('Cache-Control','no-store') @ApiBody({type:EmailActivation}) @ApiOkResponse({schema:statusSchema})
 async activate(@Req()req:ReqIdentity,@Body(validated(EmailActivation))input:EmailActivation){
  await this.confirm(req.identity);return this.email.activate(req.identity.subject,input.revision,input.enabled);
 }
 private async confirm(identity:VerifiedIdentity){
  if(!identity.sessionId)throw new ForbiddenException('Reauthenticate with password and your enrolled factor');
  await this.auth.requireStepUp(identity.sessionId,identity.subject,true);
 }
}
