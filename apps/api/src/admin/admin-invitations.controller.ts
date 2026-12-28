import {Body,Controller,Header,HttpCode,Inject,Post,Req,VERSION_NEUTRAL} from '@nestjs/common';
import {ApiBody,ApiOkResponse,ApiTags} from '@nestjs/swagger';
import type {Request} from 'express';
import {validated} from '../customer/customer-http';
import {AcceptAdminInvitationInput} from './admin-invitations.dto';
import {AdminInvitationsService} from './admin-invitations.service';

@ApiTags('admin-access')
@Controller({path:'auth/faji',version:VERSION_NEUTRAL})
export class AcceptAdminInvitationController {
 constructor(@Inject(AdminInvitationsService) private readonly invitations:AdminInvitationsService){}

 @Post('accept-staff-invitation')
 @HttpCode(200)
 @Header('Cache-Control','no-store')
 @ApiBody({type:AcceptAdminInvitationInput})
 @ApiOkResponse({schema:{type:'object',properties:{accepted:{type:'boolean'}},required:['accepted']}})
 accept(@Req() request:Request,@Body(validated(AcceptAdminInvitationInput)) input:AcceptAdminInvitationInput){
  return this.invitations.accept(request.headers.origin,input);
 }
}
