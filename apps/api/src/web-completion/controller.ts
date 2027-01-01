import {Body,Controller,Get,Header,HttpCode,Inject,Param,ParseUUIDPipe,Post,Put,Query,Req,UseGuards,BadRequestException} from '@nestjs/common';
import {ApiProperty,ApiPropertyOptional,ApiBearerAuth,ApiBody,ApiTags,ApiParam,ApiQuery,ApiOkResponse} from '@nestjs/swagger';
import {IdentityGuard} from '../auth/identity.guard';
import {AccountGuard} from '../auth/account.guard';
import {ResourceGuard,RequireResource} from '../auth/resource.guard';
import {CustomerWriteGuard} from '../customer/customer-write.guard';
import {RequireAccountType} from '../auth/account-type.policy';
import {PageQuery} from '../customer/customer.dto';
import {pagination,validated} from '../customer/customer-http';
import {IsIn,IsOptional,IsUUID,IsBoolean,Matches} from 'class-validator';
import {WebCompletionService} from './service';
import * as Views from './responses';
import {CartInput,DraftInput,HostedEventInput,InvitationAcceptance,MerchantMessageInput,MerchantSupportInput,PromotionInput,UploadInput} from './dto';
import type {VerifiedIdentity} from '../auth/identity.types';
import {OnboardingPayoutAccounts} from './payout-account';
import {OnboardingNinEvidence} from './nin-evidence';
import type {SchemaObject} from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';
const bankName:SchemaObject={type:'string',maxLength:160},bankCode:SchemaObject={type:'string',pattern:'^[0-9]{3,6}$'},accountNumber:SchemaObject={type:'string',pattern:'^[0-9]{10}$'},bankRevision:SchemaObject={type:'integer',minimum:1};
const bankResult=(schema:SchemaObject):SchemaObject=>({type:'object',additionalProperties:false,required:['data'],properties:{data:schema}});
const ninStatusSchema:SchemaObject={type:'object',additionalProperties:false,required:['status','method','acceptedForV2'],properties:{status:{type:'string',enum:['unverified','pending','verified','rejected']},method:{type:'string',nullable:true,enum:['nin','legacy']},acceptedForV2:{type:'boolean'}}};
const identityFileSchema=(mime:string[]):SchemaObject=>({type:'object',additionalProperties:false,required:['mime','base64'],properties:{mime:{type:'string',enum:mime},base64:{type:'string',writeOnly:true,maxLength:6990508}}});

type AuthRequest={identity:{subject:string}};
class DeviceInput {
 @ApiProperty({type:String,format:'uuid'}) @IsUUID('4') installation!:string;
 @ApiProperty({type:Boolean}) @IsBoolean() enabled!:boolean;
 @ApiPropertyOptional({type:String,writeOnly:true}) @IsOptional() @Matches(/^[A-Za-z0-9:_-]{32,4096}$/) token?:string;
}
class NotificationQuery extends PageQuery {
 @IsOptional() @IsIn(['all','unread','read']) state:'all'|'unread'|'read'='all';
}
@ApiTags('web-customer-journeys') @ApiBearerAuth('session') @Controller({path:'customer',version:'1'}) @UseGuards(IdentityGuard,AccountGuard,CustomerWriteGuard) @RequireAccountType('customer')
export class WebCustomerController {
 constructor(@Inject(WebCompletionService)private readonly service:WebCompletionService){}
 @Header('Cache-Control','no-store') @Get('cart') @Views.journeyResponse(Views.WebCart) async cart(@Req()r:AuthRequest){return {data:await this.service.cart(r.identity.subject)};}
 @Put('cart') @ApiBody({type:CartInput}) @Views.journeyResponse(Views.WebCart) async setCart(@Req()r:AuthRequest,@Body(validated(CartInput))input:CartInput){return {data:await this.service.saveCart(r.identity.subject,input)};}
 @Header('Cache-Control','no-store') @Get('events') @pagination() @Views.journeyResponse(Views.WebHostedEvents) async events(@Req()r:AuthRequest,@Query(validated(PageQuery))page:PageQuery){return {data:await this.service.events(r.identity.subject,page)};}
 @Header('Cache-Control','no-store') @Get('events/:id') @Views.journeyResponse(Views.WebHostedEvent) async eventDetail(@Req()r:AuthRequest,@Param('id',ParseUUIDPipe)id:string){return {data:await this.service.event(r.identity.subject,id)};}
 @HttpCode(200) @Post('events') @ApiBody({type:HostedEventInput}) @Views.journeyResponse(Views.WebHostedEvent) async event(@Req()r:AuthRequest,@Body(validated(HostedEventInput))input:HostedEventInput){return {data:await this.service.createEvent(r.identity.subject,input)};}
 @HttpCode(200) @Post('events/:id/invitations') @Views.journeyResponse(Views.WebInvitation) async invite(@Req()r:AuthRequest,@Param('id',ParseUUIDPipe)id:string){return {data:await this.service.invite(r.identity.subject,id)};}
 @HttpCode(200) @Post('invitations/preview') @ApiBody({type:InvitationAcceptance}) @Views.journeyResponse(Views.WebHostedEvent) async preview(@Req()r:AuthRequest,@Body(validated(InvitationAcceptance))input:InvitationAcceptance){return {data:await this.service.previewInvite(r.identity.subject,input.token)};}
 @HttpCode(200) @Post('invitations/acceptance') @ApiBody({type:InvitationAcceptance}) @Views.journeyResponse(Views.WebInvitationAccepted) async accept(@Req()r:AuthRequest,@Body(validated(InvitationAcceptance))input:InvitationAcceptance){return {data:await this.service.acceptInvite(r.identity.subject,input.token)};}
 @Header('Cache-Control','no-store') @Get('promotions') @pagination() @Views.journeyResponse(Views.WebPromotions) async promotions(@Query(validated(PageQuery))page:PageQuery){return {data:await this.service.promotions(undefined,page)};}
 @Header('Cache-Control','no-store') @Get('payments/:id/receipt') @Views.journeyResponse(Views.WebReceipt) async receipt(@Req()r:AuthRequest,@Param('id',ParseUUIDPipe)id:string){return {data:await this.service.receipt(r.identity.subject,id)};}
}
@ApiTags('web-onboarding') @ApiBearerAuth('session') @Controller({path:'business/onboarding',version:'1'}) @UseGuards(IdentityGuard,AccountGuard,CustomerWriteGuard) @RequireAccountType('business')
export class WebOnboardingController {
 constructor(@Inject(WebCompletionService)private readonly service:WebCompletionService,@Inject(OnboardingPayoutAccounts)private readonly payout:OnboardingPayoutAccounts,@Inject(OnboardingNinEvidence)private readonly nin:OnboardingNinEvidence){}
 @Header('Cache-Control','no-store') @Get('draft/current/payout-account')
 @ApiOkResponse({schema:bankResult({type:'object',nullable:true,additionalProperties:false,required:['bankName','accountName','accountNumber','draftRevision','verification','locked'],properties:{bankName,accountName:bankName,accountNumber,bankCode,draftRevision:bankRevision,verification:{type:'string',enum:['manual']},locked:{type:'boolean'}}})})
 async payoutAccount(@Req()r:{identity:VerifiedIdentity}){return {data:await this.payout.read(r.identity)};}
 @Header('Cache-Control','no-store') @Put('draft/current/payout-account')
 @ApiBody({schema:{oneOf:[{type:'object',additionalProperties:false,required:['draftRevision','bankName','accountName','accountNumber'],properties:{draftRevision:{type:'integer',minimum:1},bankName:{type:'string',maxLength:160},accountName:{type:'string',maxLength:160},accountNumber:{type:'string',pattern:'^[0-9]{10}$'},bankCode:{type:'string',pattern:'^[0-9]{3,6}$'}}},{type:'object',additionalProperties:false,required:['draftRevision','clear'],properties:{draftRevision:{type:'integer',minimum:1},clear:{type:'boolean',enum:[true]}}}]}})
 @ApiOkResponse({schema:bankResult({type:'object',additionalProperties:false,required:['draftRevision','verification'],properties:{draftRevision:bankRevision,verification:{type:'string',nullable:true,enum:['manual']}}})})
 async savePayoutAccount(@Req()r:{identity:VerifiedIdentity},@Body()input:unknown){return {data:await this.payout.write(r.identity,input)};}
 @Header('Cache-Control','no-store') @Get('draft/current/payout-account/banks')
 @ApiOkResponse({schema:bankResult({type:'array',items:{type:'object',additionalProperties:false,required:['name','code'],properties:{name:bankName,code:bankCode}}})})
 async payoutBanks(@Req()r:{identity:VerifiedIdentity}){return {data:await this.payout.banks(r.identity)};}
 @Header('Cache-Control','no-store') @HttpCode(200) @Post('draft/current/payout-account/resolve')
 @ApiBody({schema:{type:'object',additionalProperties:false,required:['draftRevision','bankCode','accountNumber'],properties:{draftRevision:{type:'integer',minimum:1},bankCode:{type:'string',pattern:'^[0-9]{3,6}$'},accountNumber:{type:'string',pattern:'^[0-9]{10}$'}}}})
 @ApiOkResponse({schema:bankResult({type:'object',additionalProperties:false,required:['bankCode','accountNumber','accountName'],properties:{bankCode,accountNumber,accountName:bankName}})})
 async resolvePayoutAccount(@Req()r:{identity:VerifiedIdentity},@Body()input:unknown){return {data:await this.payout.resolve(r.identity,input)};}
 @Header('Cache-Control','no-store') @Get(':id/payout-account')
 @ApiParam({name:'id',required:true,schema:{type:'string',format:'uuid'}})
 @ApiOkResponse({schema:bankResult({type:'object',nullable:true,properties:{bankName,accountName:bankName,accountLast4:{type:'string',pattern:'^[0-9]{4}$'},verification:{type:'string',enum:['manual']}}})})
 async applicationPayout(@Req()r:{identity:VerifiedIdentity},@Param('id',ParseUUIDPipe) id:string){return {data:await this.payout.applicationBank(r.identity,id)};}
 @Header('Cache-Control','no-store') @Put(':id/payout-account')
 @ApiParam({name:'id',required:true,schema:{type:'string',format:'uuid'}})
 @ApiBody({schema:{type:'object',additionalProperties:false,required:['bankName','accountName','accountNumber'],properties:{bankName,accountName:bankName,accountNumber,bankCode}}})
 @ApiOkResponse({schema:bankResult({type:'object',properties:{bankName,accountName:bankName,accountLast4:{type:'string',pattern:'^[0-9]{4}$'},verification:{type:'string',enum:['manual']}}})})
 async saveApplicationPayout(@Req()r:{identity:VerifiedIdentity},@Param('id',ParseUUIDPipe) id:string,@Body()input:unknown){return {data:await this.payout.applicationBank(r.identity,id,input)};}
 @Header('Cache-Control','no-store') @Get('draft/current') @ApiQuery({name:'newBusiness',required:false,type:String}) @Views.journeyResponse(Views.WebDraftView) async draft(@Req()r:AuthRequest,@Query('newBusiness') newBusiness?:string){return {data:await this.service.draft(r.identity.subject,newBusiness==='true')};}
 @Put('draft/current') @ApiBody({type:DraftInput}) @Views.journeyResponse(Views.WebDraftView) async save(@Req()r:AuthRequest,@Body(validated(DraftInput))input:DraftInput){return {data:await this.service.saveDraft(r.identity.subject,input)};}
 @Header('Cache-Control','no-store') @Get(':id/correction-draft') @Views.journeyResponse(Views.WebDraftView)
 async correction(@Req()r:AuthRequest,@Param('id',ParseUUIDPipe)id:string){return {data:await this.service.correction(r.identity.subject,id)};}
 @Put(':id/correction-draft') @ApiBody({type:DraftInput}) @Views.journeyResponse(Views.WebDraftView)
 async saveCorrection(@Req()r:AuthRequest,@Param('id',ParseUUIDPipe)id:string,@Body(validated(DraftInput))input:DraftInput){return {data:await this.service.saveCorrection(r.identity.subject,id,input)};}
 @Header('Cache-Control','no-store') @Get('account/notifications') @pagination() @Views.journeyResponse(Views.WebMerchantNotifications) async inbox(@Req()r:AuthRequest,@Query(validated(NotificationQuery))query:NotificationQuery){return {data:await this.service.notifications(r.identity.subject,null,query,query.state)};}
 @Header('Cache-Control','no-store') @Get('account/notifications/unread-count') @Views.journeyResponse(Views.WebNotificationUnread) async unread(@Req()r:AuthRequest){return {data:await this.service.unreadNotifications(r.identity.subject)};}
 @Get('account/notifications/device') @Header('Cache-Control','no-store')
 async deviceConfig(){return {data:await this.service.pushConfiguration()};}
 @Put('account/notifications/device') @ApiBody({type:DeviceInput}) @Header('Cache-Control','no-store')
 async device(@Req()r:AuthRequest,@Body(validated(DeviceInput))input:DeviceInput){
  if(input.enabled&&!input.token)throw new BadRequestException('Device token required');
  return {data:await this.service.pushDevice(r.identity.subject,input.installation,input.enabled?input.token:undefined)};
 }
 @Put('account/notifications/read-all') @Views.journeyResponse(Views.WebNotificationRead) async readAll(@Req()r:AuthRequest){return {data:await this.service.readAllNotifications(r.identity.subject,null)};}
 @Put('account/notifications/:id/read') @Views.journeyResponse(Views.WebNotificationRead) async read(@Req()r:AuthRequest,@Param('id')id:string){return {data:await this.service.readNotification(r.identity.subject,null,id)};}
 @Header('Cache-Control','no-store') @Get('applications/mine') @pagination() @Views.journeyResponse(Views.WebApplications) async applications(@Req()r:AuthRequest,@Query(validated(PageQuery))page:PageQuery){return {data:await this.service.applications(r.identity.subject,page)};}
 @Header('Cache-Control','no-store') @Get('account/kyc/nin')
 @ApiOkResponse({schema:bankResult(ninStatusSchema)})
 async ninStatus(@Req()r:{identity:VerifiedIdentity}){return {data:await this.nin.status(r.identity)};}
 @Header('Cache-Control','no-store') @HttpCode(200) @Post('account/kyc/nin')
 @ApiBody({schema:{type:'object',additionalProperties:false,required:['draftRevision','nin','dateOfBirth','ninSlip','selfie'],properties:{draftRevision:{type:'integer',minimum:1},nin:{type:'string',pattern:'^[0-9]{11}$',writeOnly:true},dateOfBirth:{type:'string',format:'date',writeOnly:true},ninSlip:identityFileSchema(['image/jpeg','image/png','application/pdf']),selfie:identityFileSchema(['image/jpeg','image/png'])}}})
 @ApiOkResponse({schema:bankResult(ninStatusSchema)})
 async submitNin(@Req()r:{identity:VerifiedIdentity},@Body()input:unknown){return {data:await this.nin.submit(r.identity,input)};}
 @Header('Cache-Control','no-store') @Get('account/kyc') async kyc(@Req()r:AuthRequest){return {data:await this.service.kyc(r.identity.subject)};}
 @HttpCode(200) @Post('account/kyc/documents') @ApiBody({type:UploadInput}) async uploadKyc(@Req()r:AuthRequest,@Body(validated(UploadInput))input:UploadInput){if(input.documentType)throw new BadRequestException('Account identity documents do not use a business document type');return {data:await this.service.uploadKyc(r.identity.subject,input)};}
 @Header('Cache-Control','no-store') @Get('account/kyc/documents/:documentId') async kycDocument(@Req()r:AuthRequest,@Param('documentId',ParseUUIDPipe)id:string){return {data:await this.service.kycDocument(r.identity.subject,r.identity.subject,id)};}
 @Header('Cache-Control','no-store') @Get(':id/verification-documents') @Views.journeyResponse(Views.WebDocuments) async documents(@Req()r:AuthRequest,@Param('id',ParseUUIDPipe)id:string){return {data:await this.service.documents(r.identity.subject,id)};}
 @HttpCode(200) @Post(':id/verification-documents') @ApiBody({type:UploadInput}) @Views.journeyResponse(Views.WebUploadResult) async upload(@Req()r:AuthRequest,@Param('id',ParseUUIDPipe)id:string,@Body(validated(UploadInput))input:UploadInput){return {data:await this.service.upload(r.identity.subject,id,input)};}
 @Header('Cache-Control','no-store') @Get(':id/verification-documents/:documentId') @Views.journeyResponse(Views.WebDocumentFile) async document(@Req()r:AuthRequest,@Param('id',ParseUUIDPipe)id:string,@Param('documentId',ParseUUIDPipe)document:string){return {data:await this.service.document(r.identity.subject,id,document)};}
}
@ApiTags('web-merchant-journeys') @ApiBearerAuth('session') @Controller({path:'businesses/:businessId',version:'1'}) @UseGuards(IdentityGuard,AccountGuard,ResourceGuard,CustomerWriteGuard) @RequireAccountType('business') @RequireResource('business','businessId','owner','manager')
export class WebMerchantController {
 constructor(@Inject(WebCompletionService)private readonly service:WebCompletionService){}
 @Header('Cache-Control','no-store') @Get('branches/:branchId/packages/:id/public-options') @Views.journeyResponse(Views.WebPackageOptions) async options(@Req()r:AuthRequest,@Param('businessId',ParseUUIDPipe)b:string,@Param('branchId',ParseUUIDPipe)branch:string,@Param('id',ParseUUIDPipe)id:string){return {data:await this.service.packageOptions(r.identity.subject,b,branch,id)};}
 @Header('Cache-Control','no-store') @Get('branches/:branchId/public-profile') @Views.journeyResponse(Views.WebPublicProfile) async publicProfile(@Req()r:AuthRequest,@Param('businessId',ParseUUIDPipe)b:string,@Param('branchId',ParseUUIDPipe)branch:string){return {data:await this.service.publicProfile(r.identity.subject,b,branch)};}
 @Header('Cache-Control','no-store') @Get('branches/:branchId/catalogue/:id/media') @Views.journeyResponse(Views.WebMedia) async media(@Req()r:AuthRequest,@Param('businessId',ParseUUIDPipe)b:string,@Param('branchId',ParseUUIDPipe)branch:string,@Param('id',ParseUUIDPipe)id:string){return {data:await this.service.catalogueMedia(r.identity.subject,b,branch,id)};}
 @Header('Cache-Control','no-store') @Get('reports') @Views.journeyResponse(Views.WebReport) async report(@Req()r:AuthRequest,@Param('businessId',ParseUUIDPipe)b:string){return {data:await this.service.reporting(r.identity.subject,b)};}
 @Header('Cache-Control','no-store') @Get('health') @Views.journeyResponse(Views.WebReport) async health(@Req()r:AuthRequest,@Param('businessId',ParseUUIDPipe)b:string){return {data:await this.service.reporting(r.identity.subject,b)};}
 @Header('Cache-Control','no-store') @Get('notifications') @pagination() @Views.journeyResponse(Views.WebMerchantNotifications) async notifications(@Req()r:AuthRequest,@Param('businessId',ParseUUIDPipe)b:string,@Query(validated(NotificationQuery))query:NotificationQuery){return {data:await this.service.notifications(r.identity.subject,b,query,query.state)};}
 @Header('Cache-Control','no-store') @Get('notifications/unread-count') @Views.journeyResponse(Views.WebNotificationUnread) async unread(@Req()r:AuthRequest,@Param('businessId',ParseUUIDPipe)b:string){return {data:await this.service.unreadNotifications(r.identity.subject,b)};}
 @Put('notifications/read-all') @Views.journeyResponse(Views.WebNotificationRead) async readAll(@Req()r:AuthRequest,@Param('businessId',ParseUUIDPipe)b:string){return {data:await this.service.readAllNotifications(r.identity.subject,b)};}
 @Put('notifications/:id/read') @Views.journeyResponse(Views.WebNotificationRead) async read(@Req()r:AuthRequest,@Param('businessId',ParseUUIDPipe)b:string,@Param('id')id:string){return {data:await this.service.readNotification(r.identity.subject,b,id)};}
 @Header('Cache-Control','no-store') @Get('support') @pagination() @Views.journeyResponse(Views.WebSupportCases) async support(@Req()r:AuthRequest,@Param('businessId',ParseUUIDPipe)b:string,@Query(validated(PageQuery))page:PageQuery){return {data:await this.service.support(r.identity.subject,b,page)};}
 @HttpCode(200) @Post('support') @ApiBody({type:MerchantSupportInput}) @Views.journeyResponse(Views.WebSupportCase) async createSupport(@Req()r:AuthRequest,@Param('businessId',ParseUUIDPipe)b:string,@Body(validated(MerchantSupportInput))input:MerchantSupportInput){return {data:await this.service.createSupport(r.identity.subject,b,input)};}
 @Header('Cache-Control','no-store') @Get('support/:id/messages') @Views.journeyResponse(Views.WebSupportMessages) async thread(@Req()r:AuthRequest,@Param('businessId',ParseUUIDPipe)b:string,@Param('id',ParseUUIDPipe)id:string,@Query(validated(PageQuery))page:PageQuery){return {data:await this.service.thread(r.identity.subject,b,id,undefined,page)};}
 @HttpCode(200) @Post('support/:id/messages') @ApiBody({type:MerchantMessageInput}) @Views.journeyResponse(Views.WebSupportMessages) async reply(@Req()r:AuthRequest,@Param('businessId',ParseUUIDPipe)b:string,@Param('id',ParseUUIDPipe)id:string,@Body(validated(MerchantMessageInput))input:MerchantMessageInput){return {data:await this.service.thread(r.identity.subject,b,id,input.message)};}
 @Header('Cache-Control','no-store') @Get('promotions') @pagination() @Views.journeyResponse(Views.WebPromotions) async promotions(@Req()r:AuthRequest,@Param('businessId',ParseUUIDPipe)b:string,@Query(validated(PageQuery))page:PageQuery){await this.service.scope(r.identity.subject,b);return {data:await this.service.promotions(b,page)};}
 @HttpCode(200) @Post('promotions') @ApiBody({type:PromotionInput}) @Views.journeyResponse(Views.WebPromotion) async promotion(@Req()r:AuthRequest,@Param('businessId',ParseUUIDPipe)b:string,@Body(validated(PromotionInput))input:PromotionInput){return {data:await this.service.createPromotion(r.identity.subject,b,input)};}
}

@ApiTags('web-discovery') @Controller({path:'discovery/events',version:'1'})
export class WebEventDiscoveryController {
 constructor(@Inject(WebCompletionService)private readonly service:WebCompletionService){}
 @Header('Cache-Control','no-store') @Get(':id/availability') @Views.journeyResponse(Views.WebEventAvailability) availability(@Param('id',ParseUUIDPipe)id:string){return this.service.eventAvailability(id).then(data=>({data}));}
}
