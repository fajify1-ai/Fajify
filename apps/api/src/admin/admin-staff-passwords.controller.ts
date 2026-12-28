import {Body,Controller,Header,HttpCode,Inject,Post,Req,VERSION_NEUTRAL} from '@nestjs/common';
import {ApiBody,ApiOkResponse,ApiTags} from '@nestjs/swagger';
import type {Request} from 'express';
import {validated} from '../customer/customer-http';
import {CompleteStaffPasswordResetInput} from './admin-staff-passwords.dto';
import {AdminStaffPasswordsService} from './admin-staff-passwords.service';

@ApiTags('admin-access')
@Controller({path:'auth/faji',version:VERSION_NEUTRAL})
export class CompleteStaffPasswordResetController {
 constructor(@Inject(AdminStaffPasswordsService) private readonly passwords:AdminStaffPasswordsService){}

 @Post('complete-staff-password-reset')
 @HttpCode(200)
 @Header('Cache-Control','no-store')
 @ApiBody({type:CompleteStaffPasswordResetInput})
 @ApiOkResponse({schema:{type:'object',properties:{completed:{type:'boolean'}},required:['completed']}})
 complete(@Req() request:Request,@Body(validated(CompleteStaffPasswordResetInput)) input:CompleteStaffPasswordResetInput){
  return this.passwords.complete(request.headers.origin,input);
 }
}
