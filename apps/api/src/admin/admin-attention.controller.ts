import {Controller,Get,Header,Inject,Req,UseGuards} from '@nestjs/common';
import {ApiBearerAuth,ApiOkResponse,ApiProperty,ApiTags} from '@nestjs/swagger';
import {IdentityGuard} from '../auth/identity.guard';
import {AccountGuard} from '../auth/account.guard';
import {PrivilegedGuard} from '../auth/privileged.guard';
import {AdminRateGuard} from '../auth/admin-rate.guard';
import type {VerifiedIdentity} from '../auth/identity.types';
import {AdminReadAuditGuard} from './admin-read-audit.guard';
import {AdminOperationsService} from './admin.service';
import type {AdminAttentionQueue} from './admin-attention.types';

class AdminAttentionQueueView implements AdminAttentionQueue {
 @ApiProperty({enum:['business_approvals','account_kyc','location_reviews','support_cases','incidents']})
 queue!:AdminAttentionQueue['queue'];
 @ApiProperty({type:Number}) count!:number;
 @ApiProperty({type:String,format:'date-time',nullable:true}) oldestAt!:string|null;
 @ApiProperty({type:Number}) urgentCount!:number;
}

@ApiTags('admin-operations')
@ApiBearerAuth('session')
@Controller({path:'admin/operations',version:'1'})
@UseGuards(IdentityGuard,AccountGuard,PrivilegedGuard,AdminRateGuard,AdminReadAuditGuard)
export class AdminAttentionController {
 constructor(@Inject(AdminOperationsService)private readonly operations:AdminOperationsService){}

 @Get('attention')
 @Header('Cache-Control','no-store')
 @ApiOkResponse({type:[AdminAttentionQueueView]})
 attention(@Req() request:{identity:VerifiedIdentity}):Promise<AdminAttentionQueue[]>{
  return this.operations.attention(request.identity.subject);
 }
}
