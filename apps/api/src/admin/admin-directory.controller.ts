import {Controller,Get,Header,Inject,Param,ParseUUIDPipe,Query,Req,UseGuards} from '@nestjs/common';
import {ApiBearerAuth,ApiOkResponse,ApiParam,ApiQuery,ApiTags} from '@nestjs/swagger';
import {IdentityGuard} from '../auth/identity.guard';
import {AccountGuard} from '../auth/account.guard';
import {PrivilegedGuard} from '../auth/privileged.guard';
import {AdminRateGuard} from '../auth/admin-rate.guard';
import type {VerifiedIdentity} from '../auth/identity.types';
import {PageQuery} from '../customer/customer.dto';
import {pagination,validated} from '../customer/customer-http';
import {AdminReadAuditGuard} from './admin-read-audit.guard';
import {AdminScopeGuard,RequireAdminScope} from './admin-scope.guard';
import {BusinessActivityPage,BusinessDirectoryPage,BusinessDirectoryQuery,CustomerDirectoryPage,CustomerDirectoryQuery} from './admin-directory.dto';
import {AdminDirectoryService} from './admin-directory.service';

@ApiTags('admin-directory') @ApiBearerAuth('session')
@Controller({path:'admin/directory',version:'1'})
@UseGuards(IdentityGuard,AccountGuard,PrivilegedGuard,AdminScopeGuard,AdminRateGuard,AdminReadAuditGuard)
export class AdminDirectoryController {
 constructor(@Inject(AdminDirectoryService)private readonly directory:AdminDirectoryService){}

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
 @ApiQuery({name:'status',required:false,enum:['pending','approved','rejected','inactive','deleted']})
 @ApiQuery({name:'cursor',required:false,schema:{type:'string',format:'uuid'}})
 @ApiOkResponse({type:BusinessDirectoryPage})
 businesses(@Query(validated(BusinessDirectoryQuery)) query:BusinessDirectoryQuery){return this.directory.businesses(query);}

 @Get('businesses/:id/activity') @RequireAdminScope('governance.read') @Header('Cache-Control','no-store')
 @ApiParam({name:'id',schema:{type:'string',format:'uuid'}})
 @pagination() @ApiOkResponse({type:BusinessActivityPage})
 businessActivity(@Req() request:{identity:VerifiedIdentity},@Param('id',new ParseUUIDPipe()) id:string,@Query(validated(PageQuery)) query:PageQuery){
  return this.directory.businessActivity(request.identity.subject,id,query);
 }

}
