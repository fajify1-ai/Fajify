import {Body,Controller,Get,Header,HttpCode,Inject,Post,Req,UseGuards} from '@nestjs/common';
import {ApiBearerAuth,ApiBody,ApiProperty,ApiPropertyOptional,ApiTags} from '@nestjs/swagger';
import {IsBoolean,IsOptional,IsString,MaxLength,MinLength} from 'class-validator';
import type {Pool} from 'pg';
import {IdentityGuard} from '../auth/identity.guard';
import {AccountGuard} from '../auth/account.guard';
import {PrivilegedGuard} from '../auth/privileged.guard';
import {AdminRateGuard} from '../auth/admin-rate.guard';
import {AdminReadAuditGuard} from './admin-read-audit.guard';
import {PlatformSettingsOwnerGuard} from './platform-settings-owner.guard';
import {validated} from '../customer/customer-http';
import {DATABASE_POOL} from '../tokens';
import {providerStatus,saveSmsSettings} from './provider-settings';
class SmsSettingsInputDto {
 @ApiProperty({type:Boolean}) @IsBoolean() enabled!:boolean;
 @ApiProperty({type:String}) @IsString() @MinLength(1) @MaxLength(64) revision!:string;
 @ApiPropertyOptional({type:String,writeOnly:true}) @IsOptional() @IsString() @MinLength(1) @MaxLength(2048) url?:string;
 @ApiPropertyOptional({type:String,writeOnly:true}) @IsOptional() @IsString() @MinLength(16) @MaxLength(512) secret?:string;
}
@ApiTags('platform-provider-settings') @ApiBearerAuth('session')
@Controller({path:'admin/settings/providers',version:'1'})
@UseGuards(IdentityGuard,AccountGuard,PrivilegedGuard,PlatformSettingsOwnerGuard,AdminRateGuard,AdminReadAuditGuard)
export class AdminProviderSettingsController {
 constructor(@Inject(DATABASE_POOL)private readonly pool:Pool){}
 @Get() @Header('Cache-Control','no-store')
 status(){return providerStatus(this.pool);}
 @Post('sms') @HttpCode(200) @Header('Cache-Control','no-store') @ApiBody({type:SmsSettingsInputDto})
 save(@Req()req:{identity:{subject:string}},@Body(validated(SmsSettingsInputDto))input:SmsSettingsInputDto){
  return saveSmsSettings(this.pool,req.identity.subject,input);
 }
}
