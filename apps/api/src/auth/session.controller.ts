import {BadRequestException,Controller,Get,Post,Req,UseGuards,Inject} from '@nestjs/common';
import {ApiBearerAuth,ApiOkResponse,ApiOperation,ApiProperty,ApiPropertyOptional,ApiTags} from '@nestjs/swagger';
import {IdentityGuard} from './identity.guard';
import {PrivilegedGuard} from './privileged.guard';
import {AccountGuard} from './account.guard';
import {AccessService} from './access.service';
import type {VerifiedIdentity} from './identity.types';

class BusinessMembershipResponse {
 @ApiProperty({enum:['business']}) resourceType!: 'business';
 @ApiProperty({type:String,format:'uuid'}) resourceId!: string;
 @ApiProperty({enum:['owner','manager','staff']}) role!: 'owner'|'manager'|'staff';
 @ApiProperty({enum:['pending','approved','rejected']}) status!: 'pending'|'approved'|'rejected';
}

class AccountKycResponse {
 @ApiProperty({enum:['unverified','pending','verified','rejected']}) status!: string;
 @ApiProperty({type:String,nullable:true}) rejection_reason!: string|null;
 @ApiProperty({type:String,format:'date-time',nullable:true}) submitted_at!: Date|null;
 @ApiProperty({type:String,format:'date-time',nullable:true}) reviewed_at!: Date|null;
}

class DoorEventAssignmentResponse {
 @ApiProperty({type:String,format:'uuid'}) grantId!:string;
 @ApiProperty({type:String,format:'uuid'}) businessId!:string;
 @ApiProperty({type:String,format:'uuid'}) branchId!:string;
 @ApiProperty({type:String,format:'uuid'}) eventId!:string;
 @ApiProperty({type:String}) businessName!:string;
 @ApiProperty({type:String}) branchName!:string;
 @ApiProperty({type:String}) eventName!:string;
 @ApiProperty({type:String,format:'date-time'}) startsAt!:string;
 @ApiProperty({type:String,format:'date-time'}) endsAt!:string;
}
class MerchantAssignmentResponse {
 @ApiProperty({type:String,format:'uuid'}) grantId!:string;
 @ApiProperty({type:String,format:'uuid'}) businessId!:string;
 @ApiProperty({type:String,format:'uuid'}) branchId!:string;
 @ApiProperty({type:String}) businessName!:string;
 @ApiProperty({type:String}) branchName!:string;
 @ApiProperty({type:String}) roleName!:string;
 @ApiProperty({type:[String]}) permissions!:string[];
 @ApiProperty({type:String,nullable:true,format:'date-time'}) expiresAt!:string|null;
}
class SessionIdentityResponse {
 @ApiProperty({type:String}) subject!: string;
 @ApiProperty({type:()=>[String]}) roles!: string[];
 @ApiPropertyOptional({enum:['customer','business','admin'],nullable:true}) accountType?: 'customer'|'business'|'admin'|null;
 @ApiProperty({type:()=>[BusinessMembershipResponse]}) memberships!: BusinessMembershipResponse[];
 @ApiProperty({type:AccountKycResponse}) accountKyc!: AccountKycResponse;
 @ApiPropertyOptional({type:()=>[DoorEventAssignmentResponse]}) doorEvents?:DoorEventAssignmentResponse[];
 @ApiPropertyOptional({type:()=>[MerchantAssignmentResponse]}) merchantAssignments?:MerchantAssignmentResponse[];
}

/** Server-side proof of verified identity and active Faji account. */
@ApiTags('identity')
@ApiBearerAuth('session')
@Controller({path:'auth',version:'1'})
export class SessionController {
 constructor(@Inject(AccessService) private readonly access:AccessService){}
 @Post('sessions/revoke-current')
 @UseGuards(IdentityGuard,AccountGuard)
 @ApiOperation({summary:'Revoke the current Better Auth session'})
 async revokeCurrent(@Req() req:{identity:VerifiedIdentity}){
  if(!req.identity.sessionId)throw new BadRequestException('Signed session identifier required');
  await this.access.revokeSession(req.identity.subject,req.identity.sessionId);
  return {revoked:true};
 }
 @Get('admin-session')
 @UseGuards(IdentityGuard,AccountGuard,PrivilegedGuard)
 adminSession(@Req() req:{identity:VerifiedIdentity}){
  const {subject,roles,accountType}=req.identity;
  return {subject,roles,accountType};
 }
 @Get('me')
 @UseGuards(IdentityGuard,AccountGuard)
 @ApiOkResponse({type:SessionIdentityResponse})
 @ApiOperation({summary:'Get validated identity and active-account status'})
 async me(@Req() req:{identity:VerifiedIdentity}){
  const memberships=await this.access.approvedBusinessMemberships(req.identity.subject);
  const accountKyc=await this.access.accountKycStatus(req.identity.subject);
  const doorEvents=req.identity.accountType==='business'?await this.access.doorEvents(req.identity.subject):undefined;
  const merchantAssignments=req.identity.accountType==='business'?await this.access.customAssignments(req.identity.subject):undefined;
  return {subject:req.identity.subject,roles:req.identity.roles,accountType:req.identity.accountType,memberships,accountKyc,...(doorEvents?{doorEvents}:{}),...(merchantAssignments?{merchantAssignments}:{})};
 }
}
