import {applyDecorators,Body,Controller,Get,Header,HttpCode,Inject,Param,ParseUUIDPipe,Patch,Post,Query,Req,UseGuards,ValidationPipe,type Type} from '@nestjs/common';
import {ApiBearerAuth,ApiBody,ApiOkResponse,ApiParam,ApiProperty,ApiPropertyOptional,ApiQuery,ApiTags} from '@nestjs/swagger';
import {ArrayMaxSize,ArrayUnique,IsArray,IsBoolean,IsIn,IsInt,IsISO8601,IsString,IsUUID,Length,Matches,Max,Min,ValidateIf} from 'class-validator';
import {IdentityGuard} from '../auth/identity.guard';
import {AccountGuard} from '../auth/account.guard';
import {RequireAccountType} from '../auth/account-type.policy';
import {CustomerWriteGuard} from '../customer/customer-write.guard';
import type {VerifiedIdentity} from '../auth/identity.types';
import {CommerceLifecycle} from './commerce-lifecycle.service';

const strict=(expectedType:Type<unknown>)=>new ValidationPipe({expectedType,transform:true,whitelist:true,forbidNonWhitelisted:true});
const branchParams=()=>applyDecorators(ApiParam({name:'businessId',format:'uuid'}),ApiParam({name:'branchId',format:'uuid'}));
const eventParam=()=>ApiParam({name:'eventId',format:'uuid'});
type Authenticated={identity:VerifiedIdentity};
export class TicketQuoteSelection {
 @ApiProperty({type:String,format:'uuid'}) @IsUUID() sourceId!:string;
 @ApiProperty({type:Number,minimum:1,maximum:50}) @IsInt() @Min(1) @Max(50) quantity!:number;
 @ApiPropertyOptional({type:String,format:'uuid'}) @ValidateIf((_,value)=>value!==undefined) @IsUUID() ticketClassId?:string;
 @ApiPropertyOptional({type:String}) @ValidateIf((_,value)=>value!==undefined) @IsString() @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$/) promoCode?:string;
}
export class TicketClassCreate {
 @ApiProperty({type:String}) @IsString() @Length(1,80) name!:string;
 @ApiProperty({type:String,pattern:'^[1-9][0-9]{0,15}$'}) @IsString() @Matches(/^[1-9][0-9]{0,15}$/) priceMinor!:string;
 @ApiProperty({type:Number,minimum:1,maximum:1000000}) @IsInt() @Min(1) @Max(1000000) capacity!:number;
}
class TicketClassUpdate extends TicketClassCreate {
 @ApiProperty({type:Boolean}) @IsBoolean() active!:boolean;
}
class TicketClassView extends TicketClassUpdate {
 @ApiProperty({type:String,format:'uuid'}) id!:string;
 @ApiProperty({type:Number}) held!:number;
 @ApiProperty({type:Number}) issued!:number;
 @ApiProperty({type:Number}) remaining!:number;
}
class TicketClassList {
 @ApiProperty({type:()=>[TicketClassView]}) items!:TicketClassView[];
}
class PublicTicketClassList extends TicketClassList {
 @ApiProperty({type:Boolean}) legacy!:boolean;
}
class PromoCreate {
 @ApiProperty({type:String}) @IsString() @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$/) code!:string;
 @ApiProperty({enum:['percent','fixed']}) @IsIn(['percent','fixed']) discountKind!:'percent'|'fixed';
 @ApiProperty({type:String,pattern:'^[1-9][0-9]{0,15}$'}) @IsString() @Matches(/^[1-9][0-9]{0,15}$/) discountValue!:string;
 @ApiProperty({type:String,format:'date-time'}) @IsISO8601({strict:true}) @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/) expiresAt!:string;
 @ApiProperty({type:Number,minimum:1,maximum:1000000}) @IsInt() @Min(1) @Max(1000000) usageLimit!:number;
 @ApiProperty({type:Number,minimum:1,maximum:1000000}) @IsInt() @Min(1) @Max(1000000) perPersonLimit!:number;
 @ApiProperty({type:[String],description:'Empty list applies to every ticketed event in the selected branch'}) @IsArray() @ArrayMaxSize(100) @ArrayUnique() @IsUUID(undefined,{each:true}) eventIds!:string[];
}
class PromoToggle {
 @ApiProperty({type:Boolean}) @IsBoolean() active!:boolean;
}
class PromoView extends PromoCreate {
 @ApiProperty({type:String,format:'uuid'}) id!:string;
 @ApiProperty({type:Boolean}) active!:boolean;
 @ApiProperty({type:Number}) used!:number;
 @ApiProperty({type:Number}) held!:number;
}
class PromoList {
 @ApiProperty({type:()=>[PromoView]}) items!:PromoView[];
}
class TicketQuoteView {
 @ApiProperty({type:String}) amountMinor!:string;
 @ApiProperty({type:String}) subtotalMinor!:string;
 @ApiProperty({type:String}) discountMinor!:string;
 @ApiProperty({enum:['NGN']}) currency!:'NGN';
 @ApiPropertyOptional({type:String}) ticketClassName?:string;
 @ApiPropertyOptional({type:String}) promoCode?:string;
}

class EventLinkInput {
 @ApiProperty({type:String,minLength:3,maxLength:64,description:'Unique event link letters, numbers and single hyphens; case-normalized'}) @IsString() @Length(3,64) slug!:string;
}
class MerchantEventLinkView {
 @ApiProperty({type:String,nullable:true}) slug!:string|null;
 @ApiProperty({type:String,nullable:true}) url!:string|null;
 @ApiProperty({type:Boolean}) published!:boolean;
}
class PublicEventLinkRef {
 @ApiProperty({type:String}) slug!:string;
 @ApiProperty({type:String,format:'uuid'}) eventId!:string;
}
class PublicEventLinkView extends PublicEventLinkRef {
 @ApiProperty({type:()=>[PublicEventLinkRef],maxItems:12}) relatedEvents!:PublicEventLinkRef[];
}

@ApiTags('merchant-ticketing') @ApiBearerAuth('session')
@Controller({path:'businesses/:businessId/branches/:branchId',version:'1'})
@UseGuards(IdentityGuard,AccountGuard,CustomerWriteGuard) @RequireAccountType('business')
export class MerchantTicketCommerceController {
 constructor(@Inject(CommerceLifecycle)readonly commerce:CommerceLifecycle){}
 @Get('events/:eventId/public-link') @Header('Cache-Control','no-store') @branchParams() @eventParam() @ApiOkResponse({type:MerchantEventLinkView})
 link(@Req()r:Authenticated,@Param('businessId',ParseUUIDPipe)b:string,@Param('branchId',ParseUUIDPipe)branch:string,@Param('eventId',ParseUUIDPipe)event:string){
  return this.commerce.merchantLink(r.identity,b,branch,event);
 }
 @Patch('events/:eventId/public-link') @Header('Cache-Control','no-store') @branchParams() @eventParam() @ApiBody({type:EventLinkInput}) @ApiOkResponse({type:MerchantEventLinkView})
 updateLink(@Req()r:Authenticated,@Param('businessId',ParseUUIDPipe)b:string,@Param('branchId',ParseUUIDPipe)branch:string,@Param('eventId',ParseUUIDPipe)event:string,@Body(strict(EventLinkInput))i:EventLinkInput){
  return this.commerce.setMerchantLink(r.identity,b,branch,event,i.slug);
 }
 @Get('events/:eventId/admissions') @Header('Cache-Control','no-store') @branchParams() @eventParam()
 @ApiQuery({name:'offset',required:false,schema:{type:'integer',minimum:0,maximum:1000000}})
 @ApiQuery({name:'limit',required:false,schema:{type:'integer',minimum:0,maximum:50}})
 @ApiOkResponse({schema:{type:'object',required:['total','checkedIn','items','nextOffset'],properties:{
  total:{type:'integer'},checkedIn:{type:'integer'},
  items:{type:'array',items:{type:'object',required:['key','name','ticketClassName','status'],properties:{
   key:{type:'string'},name:{type:'string'},ticketClassName:{type:'string',nullable:true},status:{type:'string',enum:['issued','redeemed']}
  }}},nextOffset:{type:'integer',nullable:true}
 }}})
 admissions(@Req()r:Authenticated,@Param('businessId',ParseUUIDPipe)b:string,@Param('branchId',ParseUUIDPipe)branch:string,@Param('eventId',ParseUUIDPipe)event:string,@Query()query:Record<string,unknown>){
  return this.commerce.merchantAdmissions(r.identity,b,branch,event,query);
 }
 @Get('events/:eventId/ticket-classes') @Header('Cache-Control','no-store') @branchParams() @eventParam() @ApiOkResponse({type:TicketClassList})
 classes(@Req()r:Authenticated,@Param('businessId',ParseUUIDPipe)b:string,@Param('branchId',ParseUUIDPipe)branch:string,@Param('eventId',ParseUUIDPipe)event:string){
  return this.commerce.merchantClasses(r.identity,b,branch,event);
 }
 @Post('events/:eventId/ticket-classes') @HttpCode(200) @branchParams() @eventParam() @ApiBody({type:TicketClassCreate}) @ApiOkResponse({type:TicketClassView})
 createClass(@Req()r:Authenticated,@Param('businessId',ParseUUIDPipe)b:string,@Param('branchId',ParseUUIDPipe)branch:string,@Param('eventId',ParseUUIDPipe)event:string,@Body(strict(TicketClassCreate))i:TicketClassCreate){
  return this.commerce.saveClass(r.identity,b,branch,event,i);
 }
 @Patch('events/:eventId/ticket-classes/:classId') @branchParams() @eventParam() @ApiParam({name:'classId',format:'uuid'}) @ApiBody({type:TicketClassUpdate}) @ApiOkResponse({type:TicketClassView})
 updateClass(@Req()r:Authenticated,@Param('businessId',ParseUUIDPipe)b:string,@Param('branchId',ParseUUIDPipe)branch:string,@Param('eventId',ParseUUIDPipe)event:string,@Param('classId',ParseUUIDPipe)id:string,@Body(strict(TicketClassUpdate))i:TicketClassUpdate){
  return this.commerce.saveClass(r.identity,b,branch,event,i,id);
 }
 @Get('promo-codes') @Header('Cache-Control','no-store') @branchParams() @ApiOkResponse({type:PromoList})
 promos(@Req()r:Authenticated,@Param('businessId',ParseUUIDPipe)b:string,@Param('branchId',ParseUUIDPipe)branch:string){
  return this.commerce.merchantPromos(r.identity,b,branch);
 }
 @Post('promo-codes') @HttpCode(200) @branchParams() @ApiBody({type:PromoCreate}) @ApiOkResponse({type:PromoView})
 createPromo(@Req()r:Authenticated,@Param('businessId',ParseUUIDPipe)b:string,@Param('branchId',ParseUUIDPipe)branch:string,@Body(strict(PromoCreate))i:PromoCreate){
  return this.commerce.savePromo(r.identity,b,branch,i);
 }
 @Patch('promo-codes/:promoId') @branchParams() @ApiParam({name:'promoId',format:'uuid'}) @ApiBody({type:PromoToggle}) @ApiOkResponse({type:PromoView})
 togglePromo(@Req()r:Authenticated,@Param('businessId',ParseUUIDPipe)b:string,@Param('branchId',ParseUUIDPipe)branch:string,@Param('promoId',ParseUUIDPipe)id:string,@Body(strict(PromoToggle))i:PromoToggle){
  return this.commerce.setPromoActive(r.identity,b,branch,id,i.active);
 }
}
@ApiTags('customer-ticketing') @ApiBearerAuth('session')
@Controller({path:'customer',version:'1'}) @UseGuards(IdentityGuard,AccountGuard,CustomerWriteGuard) @RequireAccountType('customer')
export class CustomerTicketQuoteController {
 constructor(@Inject(CommerceLifecycle)readonly commerce:CommerceLifecycle){}
 @Post('paid-holds/ticket-quote') @HttpCode(200) @Header('Cache-Control','no-store') @ApiBody({type:TicketQuoteSelection}) @ApiOkResponse({type:TicketQuoteView})
 quote(@Req()r:Authenticated,@Body(strict(TicketQuoteSelection))i:TicketQuoteSelection){return this.commerce.quoteTicket(r.identity,i);}
}
@ApiTags('public-ticketing')
@Controller({path:'discovery/events',version:'1'})
export class PublicTicketCommerceController {
 constructor(@Inject(CommerceLifecycle)readonly commerce:CommerceLifecycle){}
 @Get('by-slug/:slug') @Header('Cache-Control','no-store') @ApiParam({name:'slug',type:String}) @ApiOkResponse({type:PublicEventLinkView})
 resolveLink(@Param('slug')slug:string){return this.commerce.publicEventLink(slug);}
 @Get(':eventId/ticket-classes') @Header('Cache-Control','no-store') @eventParam() @ApiOkResponse({type:PublicTicketClassList})
 classes(@Param('eventId',ParseUUIDPipe)event:string){return this.commerce.publicTicketClasses(event);}
}
