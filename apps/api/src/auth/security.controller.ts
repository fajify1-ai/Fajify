import {ApiTags,ApiBearerAuth,ApiBody,ApiOperation,ApiProperty,ApiPropertyOptional} from '@nestjs/swagger';
import {Body,Controller,Post,Req,UseGuards,VERSION_NEUTRAL,ForbiddenException,BadRequestException,Inject} from '@nestjs/common';
import {IsString,Length,IsOptional,Matches} from 'class-validator';
import {BetterAuthService} from './better-auth.service';
import {IdentityGuard} from './identity.guard';
import {AccountGuard} from './account.guard';
import {RequireAccountType} from './account-type.policy';
import {AccessService} from './access.service';
import type {VerifiedIdentity} from './identity.types';
class StepUpInput {@ApiProperty({type:String,format:'password'}) @IsString() @Length(1,128) password!:string;@IsOptional() @IsString() @Length(6,6) @ApiPropertyOptional({type:String,minLength:6,maxLength:6}) code?:string;@IsOptional() @IsString() @Length(6,128) @ApiPropertyOptional({type:String,minLength:6,maxLength:128}) backupCode?:string;}
class RegistrationOtpInput {@ApiProperty({type:String,pattern:'^[0-9]{6}$'}) @IsString() @Matches(/^\d{6}$/) code!:string;}
type AuthRequest={headers:Record<string,string>;identity:VerifiedIdentity;socket:{remoteAddress?:string}};
@ApiTags('account-security')
@Controller({path:'auth/faji',version:VERSION_NEUTRAL})
export class AuthSecurityController {
 constructor(@Inject(BetterAuthService)private readonly auth:BetterAuthService,@Inject(AccessService)private readonly access:AccessService){}
 @ApiBearerAuth('session') @ApiOperation({summary:'Establish recent password and enrolled-factor proof'})
 @ApiBody({type:StepUpInput})
 @Post('step-up') @UseGuards(IdentityGuard,AccountGuard)
 async stepUp(@Body() body:StepUpInput,@Req() req:AuthRequest){
  if(!await this.access.allowPrivilegedRequest(req.identity.subject))throw new ForbiddenException('Too many attempts');
  return this.auth.stepUp(new Headers(req.headers),body.password,body.code,body.backupCode);
 }
 @ApiBearerAuth('session') @ApiOperation({summary:'Send Business registration OTP to the authenticated account email'})
 @Post('registration-email/send') @UseGuards(IdentityGuard,AccountGuard) @RequireAccountType('business')
 registrationEmailSend(@Body() body:unknown,@Req() req:AuthRequest){
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length)throw new BadRequestException('No recipient or other fields are accepted.');
  return this.auth.registrationEmailSend(req.identity);
 }
 @ApiBearerAuth('session') @ApiOperation({summary:'Verify ownership of the authenticated Business account email'})
 @ApiBody({type:RegistrationOtpInput})
 @Post('registration-email/verify') @UseGuards(IdentityGuard,AccountGuard) @RequireAccountType('business')
 registrationEmailConfirm(@Body() body:RegistrationOtpInput,@Req() req:AuthRequest){return this.auth.registrationEmailConfirm(req.identity,body.code);}
 @ApiBearerAuth('session')
 @Post('unlink-phone') @UseGuards(IdentityGuard,AccountGuard)
 unlink(@Req() req:AuthRequest){return this.auth.unlinkPhone(new Headers(req.headers));}
}
