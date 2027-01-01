import {Body,Controller,ForbiddenException,Get,Header,HttpCode,Inject,Param,ParseUUIDPipe,Post,Query,Req,UseGuards} from '@nestjs/common';
import {ApiBearerAuth,ApiBody,ApiOkResponse,ApiParam,ApiQuery,ApiTags} from '@nestjs/swagger';
import {BetterAuthService} from '../auth/better-auth.service';
import {IdentityGuard} from '../auth/identity.guard';
import {AccountGuard} from '../auth/account.guard';
import {PrivilegedGuard} from '../auth/privileged.guard';
import {AdminRateGuard} from '../auth/admin-rate.guard';
import type {VerifiedIdentity} from '../auth/identity.types';
import {PageQuery} from '../customer/customer.dto';
import {pagination,validated} from '../customer/customer-http';
import {AdminReadAuditGuard} from './admin-read-audit.guard';
import {AdminScopeGuard,RequireAdminScope,RequireAdminScopes} from './admin-scope.guard';
import {BusinessActivityPage,BusinessDirectoryPage,BusinessDirectoryQuery,CustomerDirectoryPage,CustomerDirectoryQuery,BusinessSuspensionInput,BusinessSuspensionPreview,BusinessSuspensionResult} from './admin-directory.dto';
import {AdminDirectoryService} from './admin-directory.service';

@ApiTags('admin-directory') @ApiBearerAuth('session')
@Controller({path:'admin/directory',version:'1'})
@UseGuards(IdentityGuard,AccountGuard,PrivilegedGuard,AdminScopeGuard,AdminRateGuard,AdminReadAuditGuard)
export class AdminDirectoryController {
 constructor(@Inject(AdminDirectoryService)private readonly directory:AdminDirectoryService,@Inject(BetterAuthService)private readonly auth:BetterAuthService){}

 @Get('customers') @RequireAdminScope('integrations.read') @Header('Cache-Control','no-store')
 @ApiQuery({name:'limit',required:false,schema:{type:'integer',minimum:1,maximum:50,default:25}})
 @ApiQuery({name:'q',required:false,schema:{type:'string',maxLength:120}})
 @ApiQuery({name:'status',required:false,enum:['active','suspended']})
 @ApiQuery({name:'cursor',required:false,schema:{type:'string',maxLength:255}})
 @ApiOkResponse({type:CustomerDirectoryPage})
 customers(@Query(validated(CustomerDirectoryQuery)) query:CustomerDirectoryQuery){return this.directory.customers(query);}

 @Get('businesses') @RequireAdminScope('governance.read') @Header('Cache-Control','no-store')
 @ApiQuery({name:'limit',required:false,schema:{type:'integer',minimum:1,maximum:50,default:25}})
 @ApiQuery({name:'q',required:false,schema:{type:'string',maxLength:120}})
 @ApiQuery({name:'status',required:false,enum:['pending','approved','rejected','inactive','deleted','suspended']})
 @ApiQuery({name:'cursor',required:false,schema:{type:'string',format:'uuid'}})
 @ApiOkResponse({type:BusinessDirectoryPage})
 businesses(@Query(validated(BusinessDirectoryQuery)) query:BusinessDirectoryQuery){return this.directory.businesses(query);}

 @Get('businesses/:id/activity') @RequireAdminScope('governance.read') @Header('Cache-Control','no-store')
 @ApiParam({name:'id',schema:{type:'string',format:'uuid'}})
 @pagination() @ApiOkResponse({type:BusinessActivityPage})
 businessActivity(@Req() request:{identity:VerifiedIdentity},@Param('id',new ParseUUIDPipe()) id:string,@Query(validated(PageQuery)) query:PageQuery){
  return this.directory.businessActivity(request.identity.subject,id,query);
 }

 @Get('businesses/:id/suspension') @RequireAdminScopes('governance.read','governance.write') @Header('Cache-Control','no-store')
 @ApiParam({name:'id',schema:{type:'string',format:'uuid'}}) @ApiOkResponse({type:BusinessSuspensionPreview})
 suspensionPreview(@Param('id',new ParseUUIDPipe()) id:string){return this.directory.suspensionPreview(id);}

 @Post('businesses/:id/suspension') @HttpCode(200) @RequireAdminScopes('governance.read','governance.write')
 @ApiParam({name:'id',schema:{type:'string',format:'uuid'}})
 @ApiBody({type:BusinessSuspensionInput}) @ApiOkResponse({type:BusinessSuspensionResult})
 async suspension(@Req() request:{identity:VerifiedIdentity},@Param('id',new ParseUUIDPipe()) id:string,@Body(validated(BusinessSuspensionInput)) input:BusinessSuspensionInput){
  if(!request.identity.sessionId)throw new ForbiddenException('Reauthenticate with password and your enrolled factor');
  await this.auth.requireStepUp(request.identity.sessionId,request.identity.subject,true);
  return this.directory.suspension(request.identity.subject,id,input);
 }
}
