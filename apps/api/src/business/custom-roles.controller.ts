import {Body,Controller,Get,Inject,Param,Patch,Post,Req,UseGuards,ParseUUIDPipe,ValidationPipe,HttpCode,NotFoundException} from '@nestjs/common';
import {ApiBearerAuth,ApiTags,ApiProperty,ApiPropertyOptional,ApiBody,ApiOkResponse} from '@nestjs/swagger';
import {ArrayMaxSize,ArrayMinSize,ArrayUnique,IsArray,IsEmail,IsIn,IsISO8601,IsInt,IsOptional,IsString,IsUUID,Length,Matches,Min} from 'class-validator';
import {IdentityGuard} from '../auth/identity.guard';
import {AccountGuard} from '../auth/account.guard';
import {RequireAccountType} from '../auth/account-type.policy';
import type {VerifiedIdentity} from '../auth/identity.types';
import {CustomRolesService} from './custom-roles.service';
import {customPermissions,type CustomRolePermission} from './custom-role-policy';
import {BusinessService} from './business.service';
type Request={identity:VerifiedIdentity};
class RoleInput{
 @ApiProperty({type:String}) @IsString() @Length(1,60) name!:string;
 @ApiProperty({type:[String],enum:[...customPermissions]}) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(8) @ArrayUnique() @IsIn([...customPermissions],{each:true}) permissions!:CustomRolePermission[];
}
class RoleUpdate extends RoleInput{
 @ApiProperty({type:Number}) @IsInt() @Min(1) version!:number;
}
class VersionInput{
 @ApiProperty({type:Number}) @IsInt() @Min(1) version!:number;
}
class GrantInput{
 @ApiProperty({type:String,format:'uuid'}) @IsUUID() roleId!:string;
 @ApiProperty({type:String,format:'uuid'}) @IsUUID() branchId!:string;
 @ApiProperty({type:String}) @IsEmail() @Length(3,254) email!:string;
 @ApiPropertyOptional({type:String,format:'date-time'}) @IsOptional() @IsISO8601({strict:true}) expiresAt?:string;
}
class AppointmentStatus{
 @ApiProperty({enum:['checked_in','completed']}) @IsIn(['checked_in','completed']) status!:'checked_in'|'completed';
}
class FoodOrderStatus{
 @ApiProperty({enum:['accepted','preparing','ready','fulfilled']}) @IsIn(['accepted','preparing','ready','fulfilled']) status!:'accepted'|'preparing'|'ready'|'fulfilled';
 @ApiPropertyOptional({type:String}) @IsOptional() @IsString() @Matches(/^[A-Za-z0-9-]{4,64}$/) code?:string;
}
class DraftName{
 @ApiProperty({type:String}) @IsString() @Length(2,160) name!:string;
}
class RoleListResponse{
 @ApiProperty({type:'array',items:{type:'object'}}) roles!:unknown[];
 @ApiProperty({type:'array',items:{type:'object'}}) grants!:unknown[];
}
@ApiTags('merchant-custom-roles') @ApiBearerAuth('session')
@Controller({path:'businesses/:businessId',version:'1'})
@UseGuards(IdentityGuard,AccountGuard) @RequireAccountType('business')
export class CustomRolesController{
 constructor(@Inject(CustomRolesService) private readonly roles:CustomRolesService,@Inject(BusinessService) private readonly operations:BusinessService){}
 @Get('custom-roles') @ApiOkResponse({type:RoleListResponse})
 list(@Req()r:Request,@Param('businessId',ParseUUIDPipe)b:string){return this.roles.list(r.identity.subject,b);}
 @Post('custom-roles') @HttpCode(200) @ApiBody({type:RoleInput})
 create(@Req()r:Request,@Param('businessId',ParseUUIDPipe)b:string,@Body(new ValidationPipe({expectedType:RoleInput,transform:true,whitelist:true,forbidNonWhitelisted:true}))input:RoleInput){return this.roles.create(r.identity.subject,b,input);}
 @Patch('custom-roles/:roleId') @ApiBody({type:RoleUpdate})
 update(@Req()r:Request,@Param('businessId',ParseUUIDPipe)b:string,@Param('roleId',ParseUUIDPipe)id:string,@Body(new ValidationPipe({expectedType:RoleUpdate,transform:true,whitelist:true,forbidNonWhitelisted:true}))input:RoleUpdate){return this.roles.update(r.identity.subject,b,id,input);}
 @Post('custom-roles/:roleId/archive') @HttpCode(200) @ApiBody({type:VersionInput})
 archive(@Req()r:Request,@Param('businessId',ParseUUIDPipe)b:string,@Param('roleId',ParseUUIDPipe)id:string,@Body(new ValidationPipe({expectedType:VersionInput,transform:true,whitelist:true,forbidNonWhitelisted:true}))input:VersionInput){return this.roles.archive(r.identity.subject,b,id,input.version);}
 @Post('custom-grants') @HttpCode(200) @ApiBody({type:GrantInput})
 grant(@Req()r:Request,@Param('businessId',ParseUUIDPipe)b:string,@Body(new ValidationPipe({expectedType:GrantInput,transform:true,whitelist:true,forbidNonWhitelisted:true}))input:GrantInput){return this.roles.grant(r.identity.subject,b,input);}
 @Post('custom-grants/:grantId/revoke') @HttpCode(200)
 revoke(@Req()r:Request,@Param('businessId',ParseUUIDPipe)b:string,@Param('grantId',ParseUUIDPipe)id:string){return this.roles.revoke(r.identity.subject,b,id);}
 @Get('branches/:branchId/custom-work/:area')
 work(@Req()r:Request,@Param('businessId',ParseUUIDPipe)b:string,@Param('branchId',ParseUUIDPipe)branch:string,@Param('area')area:string){
  if(!['bookings','orders','catalogue','events'].includes(area))throw new NotFoundException('Work area unavailable');
  return this.roles.read(r.identity.subject,b,branch,area as 'bookings'|'orders'|'catalogue'|'events');
 }
 @Patch('branches/:branchId/custom-work/bookings/:id/status') @ApiBody({type:AppointmentStatus})
 async appointment(@Req()r:Request,@Param('businessId',ParseUUIDPipe)b:string,@Param('branchId',ParseUUIDPipe)branch:string,@Param('id',ParseUUIDPipe)id:string,@Body(new ValidationPipe({expectedType:AppointmentStatus,transform:true,whitelist:true,forbidNonWhitelisted:true}))input:AppointmentStatus){
  const result=await this.operations.reservationStatus(r.identity.subject,b,branch,id,input.status,false,true);return {id:result.id,status:result.status};
 }
 @Patch('branches/:branchId/custom-work/orders/:id/status') @ApiBody({type:FoodOrderStatus})
 async order(@Req()r:Request,@Param('businessId',ParseUUIDPipe)b:string,@Param('branchId',ParseUUIDPipe)branch:string,@Param('id',ParseUUIDPipe)id:string,@Body(new ValidationPipe({expectedType:FoodOrderStatus,transform:true,whitelist:true,forbidNonWhitelisted:true}))input:FoodOrderStatus){
  const result=await this.operations.orderStatus(r.identity.subject,b,branch,id,input.status,input.code,undefined,true);return {id:result.id,status:result.status};
 }
 @Patch('branches/:branchId/custom-work/catalogue/:id/name') @ApiBody({type:DraftName})
 rename(@Req()r:Request,@Param('businessId',ParseUUIDPipe)b:string,@Param('branchId',ParseUUIDPipe)branch:string,@Param('id',ParseUUIDPipe)id:string,@Body(new ValidationPipe({expectedType:DraftName,transform:true,whitelist:true,forbidNonWhitelisted:true}))input:DraftName){return this.roles.renameDraft(r.identity.subject,b,branch,id,input.name);}
}
