import {Body,Controller,Get,Header,HttpCode,Inject,Param,Post,Req,UseGuards,ValidationPipe} from '@nestjs/common';
import {ApiBearerAuth,ApiBody,ApiOkResponse,ApiParam,ApiProperty,ApiTags} from '@nestjs/swagger';
import {IsInt,Max,Min} from 'class-validator';
import {IdentityGuard} from '../auth/identity.guard';
import {AccountGuard} from '../auth/account.guard';
import {PrivilegedGuard} from '../auth/privileged.guard';
import {AdminRateGuard} from '../auth/admin-rate.guard';
import {RequireAccountType} from '../auth/account-type.policy';
import {PlatformSettingsOwnerGuard} from '../admin/platform-settings-owner.guard';
import {AdminReadAuditGuard} from '../admin/admin-read-audit.guard';
import type {VerifiedIdentity} from '../auth/identity.types';
import {FEE_KINDS,PlatformFeeDefaults} from './fee-defaults';
import type {SchemaObject} from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';
class FeeInput {
 @ApiProperty({type:Number,minimum:0,maximum:10000}) @IsInt() @Min(0) @Max(10000) commissionBps!:number;
 @ApiProperty({type:Number,minimum:1,maximum:2147483646}) @IsInt() @Min(1) @Max(2147483646) expectedVersion!:number;
}
const fee:SchemaObject={type:'object',additionalProperties:false,required:['commissionBps','version'],properties:{commissionBps:{type:'integer',minimum:0,maximum:10000},version:{type:'integer',minimum:1}}};
const table:SchemaObject={type:'object',additionalProperties:false,required:['data'],properties:{data:{type:'object',additionalProperties:false,required:[...FEE_KINDS],properties:{ticket:fee,reservation:fee,order:fee,package:fee,other:fee}}}};
const saved:SchemaObject={type:'object',additionalProperties:false,required:['data'],properties:{data:{...fee,required:['kind','commissionBps','version'],properties:{...fee.properties,kind:{type:'string',enum:[...FEE_KINDS]}}}}};
@ApiTags('platform-fee-defaults') @ApiBearerAuth('session')
@Controller({path:'admin/finance/default-fees',version:'1'})
@UseGuards(IdentityGuard,AccountGuard,PrivilegedGuard,PlatformSettingsOwnerGuard,AdminRateGuard,AdminReadAuditGuard)
export class AdminFeeDefaultsController {
 constructor(@Inject(PlatformFeeDefaults)private readonly fees:PlatformFeeDefaults){}
 @Get() @Header('Cache-Control','no-store') @ApiOkResponse({schema:table})
 async list(){return {data:await this.fees.list()};}
 @Post(':kind') @Header('Cache-Control','no-store') @HttpCode(200) @ApiParam({name:'kind',enum:[...FEE_KINDS]})
 @ApiBody({type:FeeInput}) @ApiOkResponse({schema:saved})
 async update(@Req()r:{identity:VerifiedIdentity},@Param('kind')kind:string,@Body(new ValidationPipe({expectedType:FeeInput,transform:true,whitelist:true,forbidNonWhitelisted:true}))input:FeeInput){
  return {data:await this.fees.update(r.identity.subject,kind,input)};
 }
}
@ApiTags('business-onboarding') @ApiBearerAuth('session')
@Controller({path:'business/onboarding/fees',version:'1'}) @UseGuards(IdentityGuard,AccountGuard) @RequireAccountType('business')
export class OnboardingFeeDefaultsController {
 constructor(@Inject(PlatformFeeDefaults)private readonly fees:PlatformFeeDefaults){}
 @Get() @Header('Cache-Control','no-store') @ApiOkResponse({schema:table})
 async list(@Req()r:{identity:VerifiedIdentity}){return {data:await this.fees.onboarding(r.identity)};}
}
