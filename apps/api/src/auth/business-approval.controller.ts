import {AdminScopeGuard,RequireAdminScope} from '../admin/admin-scope.guard';
import {Body,Controller,Get,Param,Post,Req,UseGuards,Inject,ParseUUIDPipe} from '@nestjs/common';
import {ApiParam,ApiBearerAuth,ApiTags,ApiBody,ApiProperty,ApiPropertyOptional} from '@nestjs/swagger';
import {Equals,IsIn,IsString,Length,IsOptional,IsInt,Min,ValidateIf} from 'class-validator';
import {IdentityGuard} from './identity.guard';
import {AccountGuard} from './account.guard';
import {PrivilegedGuard} from './privileged.guard';
import {AdminRateGuard} from './admin-rate.guard';
import {BusinessApprovalService} from './business-approval.service';
import {ResourceGuard,RequireResource} from './resource.guard';
import {RequireAccountType} from './account-type.policy';
import type {VerifiedIdentity} from './identity.types';

class DeletionConfirmation {
 @ApiProperty({type:Boolean}) @Equals(true) confirmed!:boolean;
}
class ApplyInput {@ApiProperty({type:String,minLength:2,maxLength:120}) @IsString() @Length(2,120) displayName!:string; @ApiPropertyOptional({type:Number,minimum:1,description:'Revision of the complete saved eight-step application. Legacy name-only applications remain supported.'}) @IsOptional() @IsInt() @Min(1) draftRevision?:number;}
class BusinessReviewInput {@IsIn(['approved','rejected']) decision!:'approved'|'rejected'; @ValidateIf((input,value)=>input.decision==='rejected'||value!==undefined) @IsString() @Length(8,500) reason?:string; @IsOptional() @IsInt() @Min(0) reviewRevision?:number;}

class BusinessResubmitInput {@ApiPropertyOptional({type:Number,minimum:1}) @IsOptional() @IsInt() @Min(1) draftRevision?:number;}

@ApiTags('business-onboarding')
@ApiBearerAuth('session')
@Controller({path:'business/onboarding',version:'1'})
export class BusinessApprovalController{
 constructor(@Inject(BusinessApprovalService) private readonly business:BusinessApprovalService){}
 @Post()
 @ApiBody({type:ApplyInput})
 @UseGuards(IdentityGuard,AccountGuard)
 @RequireAccountType('business')
 apply(@Req() req:{identity:VerifiedIdentity},@Body() body:ApplyInput){
  return this.business.apply(req.identity.subject,body.displayName,body.draftRevision);
 }
 @Post(':id/resubmit')
 @ApiBody({type:BusinessResubmitInput})
 @UseGuards(IdentityGuard,AccountGuard)
 @RequireAccountType('business')
 resubmit(@Req() req:{identity:VerifiedIdentity},@Param('id',new ParseUUIDPipe()) id:string,@Body() body:BusinessResubmitInput){
  return this.business.resubmit(req.identity.subject,id,body.draftRevision);
 }
 @Get('portfolio/recoverable')
 @UseGuards(IdentityGuard,AccountGuard)
 @RequireAccountType('business')
 recoverable(@Req() req:{identity:VerifiedIdentity}){
  return this.business.recoverable(req.identity.subject);
 }
 @Post(':id/delete')
 @ApiParam({name:'id',type:String}) @ApiBody({type:DeletionConfirmation})
 @UseGuards(IdentityGuard,AccountGuard)
 @RequireAccountType('business')
 deleteBusiness(@Req() req:{identity:VerifiedIdentity},@Param('id',new ParseUUIDPipe()) id:string,@Body() body:DeletionConfirmation){
  return this.business.changeDeletion(req.identity.subject,id,'delete',body?.confirmed);
 }
 @Post(':id/restore')
 @ApiParam({name:'id',type:String}) @ApiBody({type:DeletionConfirmation})
 @UseGuards(IdentityGuard,AccountGuard)
 @RequireAccountType('business')
 restoreBusiness(@Req() req:{identity:VerifiedIdentity},@Param('id',new ParseUUIDPipe()) id:string,@Body() body:DeletionConfirmation){
  return this.business.changeDeletion(req.identity.subject,id,'restore',body?.confirmed);
 }
 @Get(':id')
 @UseGuards(IdentityGuard,AccountGuard)
 @RequireAccountType('business')
 own(@Req() req:{identity:VerifiedIdentity},@Param('id') id:string){
  return this.business.getOwn(req.identity.subject,id);
 }
 /** Owners can enter pending and rejected workspaces; other roles still require approval. */
 @Get(':id/workspace')
 @UseGuards(IdentityGuard,AccountGuard,ResourceGuard)
 @RequireAccountType('business')
 @RequireResource('business','id','owner','manager','staff')
 workspace(@Req() req:{identity:VerifiedIdentity},@Param('id') id:string){
  return this.business.getOwnWorkspace(req.identity.subject,id);
 }
 @RequireAdminScope('governance.write')
 @Post(':id/review')
 @ApiBody({type:BusinessReviewInput})
 @UseGuards(IdentityGuard,AccountGuard,PrivilegedGuard,AdminRateGuard,AdminScopeGuard)
 review(@Req() req:{identity:VerifiedIdentity},@Param('id') id:string,@Body() body:BusinessReviewInput){
  return this.business.review(req.identity.subject,id,body.decision,body.reason,body.reviewRevision);
 }
}
