import {Body,Controller,Get,Header,HttpCode,Inject,Param,ParseUUIDPipe,Post,Req,UseGuards,ForbiddenException} from '@nestjs/common';
import {ApiBearerAuth,ApiBody,ApiOkResponse,ApiParam,ApiTags} from '@nestjs/swagger';
import type {Request} from 'express';
import type {VerifiedIdentity} from '../auth/identity.types';
import {IdentityGuard} from '../auth/identity.guard';
import {BetterAuthService} from '../auth/better-auth.service';
import {AccountGuard} from '../auth/account.guard';
import {PrivilegedGuard} from '../auth/privileged.guard';
import {AdminRateGuard} from '../auth/admin-rate.guard';
import {validated} from '../customer/customer-http';
import {AdminReadAuditGuard} from './admin-read-audit.guard';
import {AdminAccessInput,AdminStaffStatusInput,type AdminAccessManagerView,type ManagedAdminView} from './admin-access.dto';
import {AdminInvitationsService} from './admin-invitations.service';
import {AdminInvitationView,AdminInvitationInput,AdminInvitationCommandInput,AdminInvitationIssuedView} from './admin-invitations.dto';
import {AdminStaffPasswordsService} from './admin-staff-passwords.service';
import {StaffPasswordResetInput,StaffPasswordResetIssuedView} from './admin-staff-passwords.dto';
import {AdminAccessService,PlatformAdminOwnerGuard} from './admin-access.service';

@ApiTags('admin-access')
@ApiBearerAuth('session')
@Controller({path:'admin/access',version:'1'})
@UseGuards(IdentityGuard,AccountGuard,PrivilegedGuard,AdminRateGuard,AdminReadAuditGuard)
export class AdminAccessController {
 constructor(
  @Inject(AdminAccessService)private readonly access:AdminAccessService,
  @Inject(BetterAuthService)private readonly auth:BetterAuthService,
  @Inject(AdminInvitationsService)private readonly invitations:AdminInvitationsService,
  @Inject(AdminStaffPasswordsService)private readonly passwords:AdminStaffPasswordsService
 ){}

 @Get('manager')
 @Header('Cache-Control','no-store')
 @ApiOkResponse({schema:{type:'object',properties:{canManageAdmins:{type:'boolean'},managerSubject:{type:'string',nullable:true},scopes:{type:'array',items:{type:'string'}}}}})
 manager(@Req()request:Request & {identity:VerifiedIdentity}):Promise<AdminAccessManagerView>{
  return this.access.manager(request.identity);
 }

 @Get('admins')
 @UseGuards(PlatformAdminOwnerGuard)
 @Header('Cache-Control','no-store')
 @ApiOkResponse({schema:{type:'array',items:{type:'object'}}})
 admins():Promise<ManagedAdminView[]>{return this.access.admins();}

 @Post('grants')
 @UseGuards(PlatformAdminOwnerGuard)
 @ApiOkResponse({schema:{type:'object',properties:{changed:{type:'boolean'}}}})
 async setAccess(
  @Req()request:Request & {identity:VerifiedIdentity},
  @Body(validated(AdminAccessInput))input:AdminAccessInput
 ):Promise<{changed:boolean}>{
  await this.confirmStaffChange(request.identity);
  return this.access.setAccess(request.identity,input);
 }

 @Get('staff-invitations')
 @UseGuards(PlatformAdminOwnerGuard)
 @Header('Cache-Control','no-store')
 @ApiOkResponse({type:[AdminInvitationView]})
 staffInvitations(){return this.invitations.list();}

 @Post('staff-invitations')
 @HttpCode(200)
 @UseGuards(PlatformAdminOwnerGuard)
 @ApiBody({type:AdminInvitationInput})
 @ApiOkResponse({type:AdminInvitationIssuedView})
 async inviteStaff(@Req() request:Request & {identity:VerifiedIdentity},@Body(validated(AdminInvitationInput)) input:AdminInvitationInput){
  await this.confirmStaffChange(request.identity);
  return this.invitations.issue(request.identity.subject,request.headers.origin,input);
 }

 @Post('staff-invitations/:id/revoke')
 @HttpCode(200)
 @UseGuards(PlatformAdminOwnerGuard)
 @ApiParam({name:'id',format:'uuid'})
 @ApiBody({type:AdminInvitationCommandInput})
 @ApiOkResponse({schema:{type:'object',properties:{changed:{type:'boolean'}},required:['changed']}})
 async revokeStaffInvitation(
  @Req() request:Request & {identity:VerifiedIdentity},
  @Param('id',new ParseUUIDPipe({version:'4'})) id:string,
  @Body(validated(AdminInvitationCommandInput)) input:AdminInvitationCommandInput
 ){
  await this.confirmStaffChange(request.identity);
  return this.invitations.revoke(request.identity.subject,id,input);
 }

 @Post('admins/:subject/password-reset')
 @HttpCode(200)
 @UseGuards(PlatformAdminOwnerGuard)
 @ApiParam({name:'subject',schema:{type:'string',maxLength:255}})
 @ApiBody({type:StaffPasswordResetInput})
 @ApiOkResponse({type:StaffPasswordResetIssuedView})
 async requireStaffPasswordReset(
  @Req() request:Request & {identity:VerifiedIdentity},
  @Param('subject') subject:string,
  @Body(validated(StaffPasswordResetInput)) input:StaffPasswordResetInput
 ){
  await this.confirmStaffChange(request.identity);
  return this.passwords.issue(request.identity.subject,subject,request.headers.origin,input);
 }

 @Post('admins/:subject/status')
 @HttpCode(200)
 @UseGuards(PlatformAdminOwnerGuard)
 @ApiParam({name:'subject',schema:{type:'string',maxLength:255}})
 @ApiBody({type:AdminStaffStatusInput})
 @ApiOkResponse({schema:{type:'object',properties:{changed:{type:'boolean'},previousSuspended:{type:'boolean'},suspended:{type:'boolean'}}}})
 async setStaffStatus(
  @Req() request:Request & {identity:VerifiedIdentity},
  @Param('subject') subject:string,
  @Body(validated(AdminStaffStatusInput)) input:AdminStaffStatusInput
 ){
  const {identity}=request;
  await this.confirmStaffChange(identity);
  return this.access.setStaffStatus(identity.subject,subject,input);
 }
 private async confirmStaffChange(identity:VerifiedIdentity){
  if(!identity.sessionId)throw new ForbiddenException('Reauthenticate with password and your enrolled factor');
  await this.auth.requireStepUp(identity.sessionId,identity.subject,true);
 }
}
