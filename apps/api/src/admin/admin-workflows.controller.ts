import {WebApplicationReviewDetail} from '../web-completion/application-response';
import {BadRequestException,Body,Controller,Get,Header,HttpCode,Inject,Param,ParseUUIDPipe,Post,Query,Req,UseGuards} from '@nestjs/common';
import {ApiBearerAuth,ApiBody,ApiCreatedResponse,ApiOkResponse,ApiParam,ApiQuery,ApiTags} from '@nestjs/swagger';
import {IdentityGuard} from '../auth/identity.guard';
import {AccountGuard} from '../auth/account.guard';
import {PrivilegedGuard} from '../auth/privileged.guard';
import {AdminRateGuard} from '../auth/admin-rate.guard';
import type {VerifiedIdentity} from '../auth/identity.types';
import {PageQuery} from '../customer/customer.dto';
import {pagination,validated} from '../customer/customer-http';
import {AdminScopeGuard,RequireAdminScope} from './admin-scope.guard';
import {AdminReadAuditGuard} from './admin-read-audit.guard';
import {AdminGovernanceService} from './admin-governance.service';
import {WebCompletionService} from '../web-completion/service';
import {AdminCommandService} from './admin-command.service';
import {AdminSupportService} from './admin-support.service';
import {AdminIncidentService} from './admin-incidents.service';
import {AdminPagedResult,AdminCommandKey,AdminModerateInput,AdminRestrictionInput,AdminAssignInput,AdminReplyInput,AdminSupportStatusInput,AdminIncidentInput,AdminIncidentTransitionInput,AdminIncidentView,AdminSupportListQuery,AdminModerationResultView,AdminRestrictionResultView,AdminSupportAssignmentView,AdminSupportStatusView,AdminIncidentStatusView,AdminSupportMessageView,AdminSupportDetailView} from './admin.dto';
import {IsIn,IsOptional,IsString,Length} from 'class-validator';
class ApplicationHistoryQuery extends PageQuery {
 @IsOptional() @IsIn(['all','approved','rejected','pending']) status:'all'|'approved'|'rejected'|'pending'='all';
}
class ApplicationQueueQuery extends PageQuery {
 @IsOptional() @IsIn(['all','approved','rejected','pending']) status:'all'|'approved'|'rejected'|'pending'='pending';
}
type ActorRequest={identity:VerifiedIdentity};
const guards=[IdentityGuard,AccountGuard,PrivilegedGuard,AdminScopeGuard,AdminRateGuard,AdminReadAuditGuard];
class KycDecisionInput extends AdminCommandKey {
 @IsIn(['verified','rejected']) decision!:'verified'|'rejected';
 @IsOptional() @IsString() @Length(8,500) reason?:string;
}
class AccountTypeResolutionInput extends AdminCommandKey {
 @IsIn(['customer','business']) accountType!:'customer'|'business';
 @IsString() @Length(8,500) reason!:string;
}

@ApiTags('admin-governance') @ApiBearerAuth('session')
@Controller({path:'admin/governance',version:'1'}) @UseGuards(...guards)
export class AdminGovernanceController {
 constructor(@Inject(AdminGovernanceService)private readonly service:AdminGovernanceService,@Inject(WebCompletionService)private readonly verification:WebCompletionService,@Inject(AdminCommandService)private readonly commands:AdminCommandService){}
 @Post('accounts/:subject/account-type') @HttpCode(200) @RequireAdminScope('identity.write') @Header('Cache-Control','no-store') @ApiBody({type:AccountTypeResolutionInput})
 resolveAccountType(@Req()req:ActorRequest,@Param('subject')subject:string,@Body(validated(AccountTypeResolutionInput))input:AccountTypeResolutionInput){
  if(!subject||subject.length>255)throw new BadRequestException('Invalid account subject');
  const reason=input.reason.trim();
  return this.commands.execute({
   actor:req.identity.subject,requestKey:input.requestKey,operation:'identity.account_type.resolve',
   resourceType:'account',resourceId:subject,payload:{accountType:input.accountType,reason},reason
  },async client=>{
   const result=await client.query<{changed:boolean}>(
    'SELECT resolve_unclassified_account_type($1,$2,$3,$4) AS changed',
    [req.identity.subject,subject,input.accountType,reason]);
   return {changed:result.rows[0]?.changed===true,accountType:input.accountType};
  });
 }
 @Get('approvals') @RequireAdminScope('governance.read') @Header('Cache-Control','no-store')
 @pagination() @ApiOkResponse({type:AdminPagedResult})
 applications(@Query(validated(ApplicationQueueQuery)) q:ApplicationQueueQuery){return this.service.applications(q,q.status);}
 @Get('approvals/history') @RequireAdminScope('governance.read') @Header('Cache-Control','no-store')
 @pagination() @ApiOkResponse({type:AdminPagedResult})
 applicationHistory(@Query(validated(ApplicationHistoryQuery)) q:ApplicationHistoryQuery){return this.service.applicationHistory(q,q.status);}
 @Get('approvals/:id') @RequireAdminScope('governance.read') @Header('Cache-Control','no-store')
 @ApiParam({name:'id',schema:{type:'string',format:'uuid'}}) @ApiOkResponse({type:WebApplicationReviewDetail})
 application(@Param('id',new ParseUUIDPipe()) id:string){return this.service.application(id);}
 @Get('approvals/:id/documents') @RequireAdminScope('governance.read') @Header('Cache-Control','no-store')
 businessDocuments(@Param('id',new ParseUUIDPipe())id:string){return this.verification.businessDocuments(id);}
 @Get('approvals/:id/documents/:documentId') @RequireAdminScope('governance.read') @Header('Cache-Control','no-store')
 businessDocument(@Req()req:ActorRequest,@Param('id',new ParseUUIDPipe())id:string,@Param('documentId',new ParseUUIDPipe())documentId:string){return this.verification.businessDocument(req.identity.subject,id,documentId);}
 @Get('reviews') @RequireAdminScope('governance.read') @Header('Cache-Control','no-store')
 @pagination() @ApiOkResponse({type:AdminPagedResult})
 reviews(@Query(validated(PageQuery)) q:PageQuery){return this.service.reviews(q);}
 @Get('restrictions') @RequireAdminScope('governance.read') @Header('Cache-Control','no-store')
 @pagination() @ApiOkResponse({type:AdminPagedResult})
 restrictions(@Query(validated(PageQuery)) q:PageQuery){return this.service.restrictions(q);}
 @Post('reviews/:id/moderation') @ApiParam({name:'id',schema:{type:'string',format:'uuid'}}) @HttpCode(200) @RequireAdminScope('governance.write') @Header('Cache-Control','no-store')
 @ApiOkResponse({type:AdminModerationResultView})
 @ApiBody({type:AdminModerateInput})
 moderate(@Req() req:ActorRequest,@Param('id',new ParseUUIDPipe()) id:string,@Body(validated(AdminModerateInput)) body:AdminModerateInput){
  return this.service.moderation(req.identity.subject,id,body);
 }

 @Post('branches/:id/restriction') @ApiParam({name:'id',schema:{type:'string',format:'uuid'}}) @HttpCode(200) @RequireAdminScope('governance.write') @Header('Cache-Control','no-store')
 @ApiOkResponse({type:AdminRestrictionResultView})
 @ApiBody({type:AdminRestrictionInput})
 branch(@Req() req:ActorRequest,@Param('id',new ParseUUIDPipe()) id:string,@Body(validated(AdminRestrictionInput)) body:AdminRestrictionInput){
  return this.service.restriction(req.identity.subject,'branch',id,body);
 }
 @Post('catalogue/:id/restriction') @ApiParam({name:'id',schema:{type:'string',format:'uuid'}}) @HttpCode(200) @RequireAdminScope('governance.write') @Header('Cache-Control','no-store')
 @ApiOkResponse({type:AdminRestrictionResultView})
 @ApiBody({type:AdminRestrictionInput})
 catalogue(@Req() req:ActorRequest,@Param('id',new ParseUUIDPipe()) id:string,@Body(validated(AdminRestrictionInput)) body:AdminRestrictionInput){
  return this.service.restriction(req.identity.subject,'catalogue',id,body);
 }
}

@ApiTags('admin-account-kyc') @ApiBearerAuth('session')
@Controller({path:'admin/governance/kyc',version:'1'}) @UseGuards(...guards)
export class AdminKycController {
 constructor(@Inject(WebCompletionService)private readonly verification:WebCompletionService,@Inject(AdminCommandService)private readonly commands:AdminCommandService){}
 @Get() @RequireAdminScope('governance.read') @Header('Cache-Control','no-store') @pagination()
 queue(@Query(validated(PageQuery)) q:PageQuery){return this.verification.kycQueue(q);}
 @Get('history') @RequireAdminScope('governance.read') @Header('Cache-Control','no-store') @pagination()
 history(@Query(validated(PageQuery)) q:PageQuery){return this.verification.kycHistory(q);}
 @Get(':subject/documents') @RequireAdminScope('governance.read') @Header('Cache-Control','no-store')
 documents(@Param('subject')subject:string){return this.verification.kycDocuments(subject);}
 @Get(':subject/documents/:documentId') @RequireAdminScope('governance.read') @Header('Cache-Control','no-store')
 document(@Req()req:ActorRequest,@Param('subject')subject:string,@Param('documentId',new ParseUUIDPipe())id:string){return this.verification.kycDocument(req.identity.subject,subject,id,true);}
 @Post(':subject/review') @RequireAdminScope('governance.write') @HttpCode(200) @Header('Cache-Control','no-store') @ApiBody({type:KycDecisionInput})
 decide(@Req()req:ActorRequest,@Param('subject')subject:string,@Body(validated(KycDecisionInput))input:KycDecisionInput){
  const reason=input.reason?.trim();
  return this.commands.execute({
   actor:req.identity.subject,requestKey:input.requestKey,operation:`account_kyc.${input.decision}`,
   resourceType:'account_kyc',resourceId:subject,payload:{decision:input.decision,reason:reason??null},reason
  },client=>this.verification.decideKycInTransaction(client,req.identity.subject,subject,input.decision,reason));
 }
}

@ApiTags('admin-support') @ApiBearerAuth('session')
@Controller({path:'admin/support',version:'1'}) @UseGuards(...guards)
export class AdminSupportController {
 constructor(@Inject(AdminSupportService)private readonly service:AdminSupportService){}
 @Get('cases') @ApiQuery({name:'state',required:false,enum:['open','closed']}) @RequireAdminScope('support.read') @Header('Cache-Control','no-store')
 @pagination() @ApiOkResponse({type:AdminPagedResult})
 cases(@Query(validated(AdminSupportListQuery)) q:AdminSupportListQuery){return this.service.cases(q,q.state??'open');}
 @Get('cases/:id') @ApiParam({name:'id',schema:{type:'string',format:'uuid'}}) @RequireAdminScope('support.read') @Header('Cache-Control','no-store')
 @pagination() @ApiOkResponse({type:AdminSupportDetailView})
 detail(@Param('id',new ParseUUIDPipe()) id:string,@Query(validated(PageQuery)) q:PageQuery){return this.service.detail(id,q);}
 @Post('cases/:id/assignment') @ApiParam({name:'id',schema:{type:'string',format:'uuid'}}) @HttpCode(200) @RequireAdminScope('support.write') @Header('Cache-Control','no-store')
 @ApiOkResponse({type:AdminSupportAssignmentView})
 @ApiBody({type:AdminAssignInput})
 assign(@Req() req:ActorRequest,@Param('id',new ParseUUIDPipe()) id:string,@Body(validated(AdminAssignInput)) body:AdminAssignInput){
  return this.service.assign(req.identity.subject,id,{...body,assignee:body.assignee??null});
 }
 @Post('cases/:id/messages') @ApiParam({name:'id',schema:{type:'string',format:'uuid'}}) @HttpCode(200) @RequireAdminScope('support.write') @Header('Cache-Control','no-store')
 @ApiOkResponse({type:AdminSupportMessageView})
 @ApiBody({type:AdminReplyInput})
 reply(@Req() req:ActorRequest,@Param('id',new ParseUUIDPipe()) id:string,@Body(validated(AdminReplyInput)) body:AdminReplyInput){
  return this.service.reply(req.identity.subject,id,body);
 }
 @Post('cases/:id/status') @ApiParam({name:'id',schema:{type:'string',format:'uuid'}}) @HttpCode(200) @RequireAdminScope('support.write') @Header('Cache-Control','no-store')
 @ApiOkResponse({type:AdminSupportStatusView})
 @ApiBody({type:AdminSupportStatusInput})
 status(@Req() req:ActorRequest,@Param('id',new ParseUUIDPipe()) id:string,@Body(validated(AdminSupportStatusInput)) body:AdminSupportStatusInput){
  return this.service.status(req.identity.subject,id,body);
 }
}

@ApiTags('admin-incidents') @ApiBearerAuth('session')
@Controller({path:'admin/incidents',version:'1'}) @UseGuards(...guards)
export class AdminIncidentController {
 constructor(@Inject(AdminIncidentService)private readonly service:AdminIncidentService){}
 @Get() @RequireAdminScope('monitoring.read') @Header('Cache-Control','no-store')
 @pagination() @ApiOkResponse({type:AdminPagedResult})
 list(@Query(validated(PageQuery)) q:PageQuery){return this.service.list(q);}
 @Post() @RequireAdminScope('incidents.write') @Header('Cache-Control','no-store')
 @ApiCreatedResponse({type:AdminIncidentView})
 @ApiBody({type:AdminIncidentInput})
 create(@Req() req:ActorRequest,@Body(validated(AdminIncidentInput)) body:AdminIncidentInput){
  return this.service.create(req.identity.subject,body);
 }
 @Post(':id/status') @ApiParam({name:'id',schema:{type:'string',format:'uuid'}}) @HttpCode(200) @RequireAdminScope('incidents.write') @Header('Cache-Control','no-store')
 @ApiOkResponse({type:AdminIncidentStatusView})
 @ApiBody({type:AdminIncidentTransitionInput})
 transition(@Req() req:ActorRequest,@Param('id',new ParseUUIDPipe()) id:string,@Body(validated(AdminIncidentTransitionInput)) body:AdminIncidentTransitionInput){
  return this.service.transition(req.identity.subject,id,body);
 }
}
