import {Controller,Get,Header,Inject,Param,ParseUUIDPipe,Query,Req,UseGuards} from '@nestjs/common';
import {ApiBearerAuth,ApiOkResponse,ApiParam,ApiQuery,ApiTags} from '@nestjs/swagger';
import {IdentityGuard} from '../auth/identity.guard';
import {AccountGuard} from '../auth/account.guard';
import {RequireAccountType} from '../auth/account-type.policy';
import type {VerifiedIdentity} from '../auth/identity.types';
import {MerchantActivityService} from './merchant-activity.service';

@ApiTags('merchant-administration') @ApiBearerAuth('session')
@Controller({path:'businesses/:businessId/activity',version:'1'})
@UseGuards(IdentityGuard,AccountGuard) @RequireAccountType('business')
export class MerchantActivityController{
 constructor(@Inject(MerchantActivityService)private readonly service:MerchantActivityService){}
 @Get() @Header('Cache-Control','no-store')
 @ApiParam({name:'businessId',format:'uuid'})
 @ApiQuery({name:'range',required:false,schema:{type:'string',enum:['today','yesterday','week','day']}})
 @ApiQuery({name:'date',required:false,schema:{type:'string',format:'date'}})
 @ApiQuery({name:'branchId',required:false,schema:{type:'string',format:'uuid'}})
 @ApiQuery({name:'cursor',required:false,type:String}) @ApiQuery({name:'limit',required:false,schema:{type:'integer',minimum:1,maximum:100}})
 @ApiOkResponse({schema:{type:'object',required:['entries','branches','total','people','nextCursor','startDate','endDate'],properties:{
  entries:{type:'array',items:{type:'object',required:['id','actorName','action','branchName','occurredAt'],properties:{id:{type:'string',format:'uuid'},actorName:{type:'string',nullable:true},action:{type:'string'},branchName:{type:'string',nullable:true},occurredAt:{type:'string',format:'date-time'}}}},
  branches:{type:'array',items:{type:'object',required:['id','name'],properties:{id:{type:'string',format:'uuid'},name:{type:'string'}}}},
  total:{type:'integer'},people:{type:'integer'},nextCursor:{type:'string',nullable:true},startDate:{type:'string',format:'date'},endDate:{type:'string',format:'date'}
 }}})
 list(@Req()r:{identity:VerifiedIdentity},@Param('businessId',new ParseUUIDPipe())business:string,@Query()query:Record<string,unknown>){return this.service.list(r.identity.subject,business,query);}
}
