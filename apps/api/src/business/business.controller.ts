import {HistoryContract,CalendarContract,OrderCountsContract,TasksContract} from './history-contracts';
import {historyPage,historyResult} from './history';
import {BranchLocationInput} from "../location/location.dto";
import {Query,BadRequestException,Body,Controller,Get,Inject,Param,Patch,Post,Req,UseGuards,ParseUUIDPipe,ValidationPipe} from '@nestjs/common';
import {ApiParam,ApiCreatedResponse,ApiBearerAuth,ApiTags,ApiProperty,ApiPropertyOptional,ApiBody} from '@nestjs/swagger';
import {IsArray,ArrayMaxSize,ArrayMinSize,Equals,IsBoolean,IsEmail,IsIn,IsInt,IsISO8601,IsOptional,IsString,IsUUID,Length,Matches,Max,Min,ValidateNested} from 'class-validator';
import {Type} from 'class-transformer';
import {IdentityGuard} from '../auth/identity.guard';
import {AccountGuard} from '../auth/account.guard';
import {ResourceGuard,RequireResource} from '../auth/resource.guard';
import {RequireAccountType} from '../auth/account-type.policy';
import {BusinessService} from './business.service';
import type {VerifiedIdentity} from '../auth/identity.types';
class LocatedBranch extends BranchLocationInput {
 @ApiProperty({type:String}) @IsString() @Length(2,120) name!:string;
 @ApiProperty({type:String}) @IsEmail() @Length(3,254) contactEmail!:string;
 @ApiPropertyOptional({type:String}) @IsOptional() @Matches(/^[A-Za-z_]+\/[A-Za-z_]+(?:\/[A-Za-z_]+)?$/) timezone?:string;
}
class ArchiveBranch {
 @ApiProperty({type:Boolean}) @Equals(true) confirmed!:boolean;
}
class BranchInput{
 @ApiProperty({type:String}) @IsString() @Length(2,120) name!:string;
 @ApiPropertyOptional({type:String}) @IsOptional() @IsEmail() contactEmail?:string;
 @ApiPropertyOptional({type:String}) @IsOptional() @IsString() @Length(1,2000) address?:string;
 @ApiPropertyOptional({type:String}) @IsOptional() @Matches(/^[A-Za-z_]+\/[A-Za-z_]+(?:\/[A-Za-z_]+)?$/) timezone?:string;
}
class BranchPresentation {
 @ApiProperty({type:String}) @IsIn(['profile','contact','cover','logo','photo1','photo2','photo3','photo4','photo5','photo6']) section!:string;
 @ApiProperty({type:String}) @IsString() @Length(0,44000) value!:string;
 @ApiPropertyOptional({type:String}) @IsOptional() @IsString() @Length(0,254) email?:string;
 @ApiPropertyOptional({type:String}) @IsOptional() @IsString() @Matches(/^[a-zA-Z0-9_.]{0,30}$/) instagram?:string;
 @ApiPropertyOptional({type:Number}) @IsOptional() @IsInt() @Min(1000) @Max(9999) year?:number;
}
class ServiceSetting {
 @ApiProperty({type:String,enum:['service','product','package','event','ride','addons','delivery','loyalty','merchant_delivery']})
 @IsIn(['service','product','package','event','ride','addons','delivery','loyalty','merchant_delivery']) key!:string;
 @ApiProperty({type:Boolean}) @IsBoolean() enabled!:boolean;
}
class MenuSubmission {
 @ApiProperty({type:String}) @IsUUID() requestKey!:string;
 @ApiPropertyOptional({type:String}) @IsOptional() @IsUUID() id?:string;
 @ApiProperty({type:String}) @IsString() @Length(2,160) name!:string;
 @ApiProperty({type:String}) @IsIn(['product','service','package','event']) kind!:string;
 @ApiProperty({type:String}) @IsString() @Length(1,50) category!:string;
 @ApiProperty({type:String}) @IsString() @Length(0,4000) description!:string;
 @ApiProperty({type:String}) @IsString() @Length(0,56000) @Matches(/^(?:data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2})?$/) photo!:string;
 @ApiProperty({type:Number}) @IsInt() @Min(0) @Max(9007199254740991) priceMinor!:number;
 @ApiProperty({type:Boolean}) @IsBoolean() published!:boolean;
}
class ItemInput{
 @ApiProperty({type:String}) @IsString() @Length(2,160) name!:string;
 @ApiPropertyOptional({type:String}) @IsOptional() @IsString() @Length(0,4000) description?:string;
 @ApiProperty({type:String}) @IsIn(['product','service','package','event']) kind!:string;
 @ApiProperty({type:Number}) @IsInt() @Min(0) @Max(9007199254740991) priceMinor!:number;
 @ApiPropertyOptional({type:String}) @IsOptional() @Matches(/^[A-Z]{3}$/) currency?:string;
 @ApiPropertyOptional({type:Boolean}) @IsOptional() @IsBoolean() published?:boolean;
}
class SpecialDate {
 @ApiProperty({type:String}) @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsISO8601({strict:true}) date!:string;
 @ApiProperty({type:Boolean}) @IsBoolean() closed!:boolean;
 @ApiPropertyOptional({type:Number}) @IsOptional() @IsInt() @Min(1) @Max(9007199254740991) priceMinor?:number;
 @ApiPropertyOptional({type:Number}) @IsOptional() @IsInt() @Min(0) @Max(1439) open?:number;
 @ApiPropertyOptional({type:Number}) @IsOptional() @IsInt() @Min(1) @Max(1440) close?:number;
}
class CalendarInput {
 @ApiPropertyOptional({type:Number}) @IsOptional() @IsInt() @Min(1) @Max(50) minParty?:number;
 @ApiPropertyOptional({type:Number}) @IsOptional() @IsInt() @Min(1) @Max(50) maxParty?:number;
 @ApiPropertyOptional({type:Number}) @IsOptional() @IsInt() @Min(1) @Max(90) advanceDays?:number;
 @ApiPropertyOptional({type:Number}) @IsOptional() @IsInt() @Min(1) @Max(9007199254740991) weekendMinor?:number;
 @ApiPropertyOptional({type:()=>[SpecialDate]}) @IsOptional() @IsArray() @ArrayMaxSize(366) @ValidateNested({each:true}) @Type(()=>SpecialDate) specialDates?:SpecialDate[];
 @ApiProperty({type:String}) @IsString() @Length(2,160) name!:string;
 @ApiProperty({type:Number}) @IsInt() @Min(1) @Max(9007199254740991) priceMinor!:number;
 @ApiProperty({type:Number}) @IsInt() @Min(1) @Max(1000000) capacity!:number;
 @ApiProperty({type:Number}) @IsInt() @Min(0) @Max(1439) opensMinute!:number;
 @ApiProperty({type:Number}) @IsInt() @Min(1) @Max(1440) closesMinute!:number;
 @ApiProperty({type:Number}) @IsInt() @Min(15) @Max(720) duration!:number;
}
class SlotInput{
 @ApiProperty({type:String}) @IsUUID() catalogueId!:string;
 @ApiProperty({type:String}) @IsISO8601({strict:true}) startsAt!:string;
 @ApiProperty({type:String}) @IsISO8601({strict:true}) endsAt!:string;
 @ApiProperty({type:Number}) @IsInt() @Min(1) @Max(1000000) capacity!:number;
}
class ReservationInput{
 @ApiPropertyOptional({type:String}) @IsOptional() @Matches(/^[A-Za-z0-9_-]{8,100}$/) requestKey?:string;
 @ApiProperty({type:String}) @IsUUID() availabilityId!:string;
 @ApiProperty({type:String}) @IsString() @Length(1,255) customerSubject!:string;
 @ApiProperty({type:Number}) @IsInt() @Min(1) @Max(10000) guests!:number;
}
class OrderLine{
 @ApiProperty({type:String}) @IsUUID() catalogueId!:string;
 @ApiProperty({type:Number}) @IsInt() @Min(1) @Max(10000) quantity!:number;
}
class OrderInput{
 @ApiPropertyOptional({type:String}) @IsOptional() @IsString() @Length(1,100) customerName?:string;
 @ApiPropertyOptional({type:String}) @IsOptional() @Matches(/^[A-Za-z0-9_-]{8,100}$/) requestKey?:string;
 @ApiProperty({type:String}) @IsString() @Length(1,255) customerSubject!:string;
 @ApiProperty({type:()=>[OrderLine]}) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ValidateNested({each:true}) @Type(()=>OrderLine) items!:OrderLine[];
}
class PickupProof {
 @ApiProperty({type:String}) @Matches(/^[A-F0-9]{16}$/) code!:string;
}
class OrderTransition { @ApiProperty({enum:['accepted','preparing','ready','fulfilled','cancelled']}) @IsIn(['accepted','preparing','ready','fulfilled','cancelled']) status!:'accepted'|'preparing'|'ready'|'fulfilled'|'cancelled';
 @ApiPropertyOptional({enum:['item_unavailable','unable_to_fulfil','other']})
 @IsOptional() @IsIn(['item_unavailable','unable_to_fulfil','other'])
 cancellationReason?:'item_unavailable'|'unable_to_fulfil'|'other';
}
class ReservationTransition { @ApiProperty({enum:['checked_in','completed','cancelled','missed_order']}) @IsIn(['checked_in','completed','cancelled','missed_order']) status!:'checked_in'|'completed'|'cancelled'|'missed_order';
 @ApiPropertyOptional({type:Boolean}) @IsOptional() @IsBoolean() fullSimulatedRefund?:boolean;
}
type Request={identity:VerifiedIdentity};
@ApiTags('merchant-operations') @ApiBearerAuth('session')
@Controller({path:'businesses/:businessId',version:'1'})
@UseGuards(IdentityGuard,AccountGuard,ResourceGuard)
@RequireAccountType('business')
export class BusinessController{
 constructor(@Inject(BusinessService)private readonly service:BusinessService){}
 @Get('deleted-branches') @RequireResource('business','businessId','owner')
 deletedBranches(@Req()r:Request,@Param('businessId')b:string){
  return this.service.deletedBranches(r.identity.subject,b);
 }
 @Post('branches/:branchId/restore') @RequireResource('business','businessId','owner')
 @ApiParam({name:'businessId',type:String}) @ApiParam({name:'branchId',type:String})
 restoreBranch(@Req()r:Request,@Param('businessId')b:string,@Param('branchId',new ParseUUIDPipe())v:string){
  return this.service.restoreBranch(r.identity.subject,b,v);
 }
 @Post('branches/located') @RequireResource('business','businessId','owner','manager')
 @ApiParam({name:'businessId',type:String}) @ApiBody({type:LocatedBranch})
 located(@Req()r:Request,@Param('businessId')b:string,@Body(new ValidationPipe({expectedType:LocatedBranch,whitelist:true,forbidNonWhitelisted:true,transform:true}))input:LocatedBranch){
  return this.service.createBranch(r.identity.subject,b,input);
 }
 @Post('branches/:branchId/archive') @RequireResource('business','businessId','owner')
 @ApiParam({name:'businessId',type:String}) @ApiParam({name:'branchId',type:String}) @ApiBody({type:ArchiveBranch})
 archive(@Req()r:Request,@Param('businessId')b:string,@Param('branchId',new ParseUUIDPipe())v:string,@Body(new ValidationPipe({expectedType:ArchiveBranch,whitelist:true,forbidNonWhitelisted:true,transform:true}))input:ArchiveBranch){
  return this.service.archiveBranch(r.identity.subject,b,v,input.confirmed);
 }
 @Post('branches') @RequireResource('business','businessId','owner','manager')
 @ApiBody({type:BranchInput})
 branch(@Req()r:Request,@Param('businessId')b:string,@Body(new ValidationPipe({expectedType:BranchInput,whitelist:true,forbidNonWhitelisted:true,transform:true}))i:BranchInput){return this.service.createBranch(r.identity.subject,b,i);}
 @Get('branches') @RequireResource('business','businessId','owner','manager','staff')
 branches(@Req()r:Request,@Param('businessId')b:string){return this.service.branches(r.identity.subject,b);}
 @Get('branches/:branchId/presentation') @RequireResource('business','businessId','owner','manager')
 @ApiParam({name:'businessId',type:String}) @ApiParam({name:'branchId',type:String})
 presentation(@Req()r:Request,@Param('businessId')b:string,@Param('branchId',new ParseUUIDPipe())v:string){
  return this.service.presentation(r.identity.subject,b,v);
 }
 @Patch('branches/:branchId/presentation') @RequireResource('business','businessId','owner','manager')
 @ApiParam({name:'businessId',type:String}) @ApiParam({name:'branchId',type:String})
 @ApiBody({type:BranchPresentation})
 savePresentation(@Req()r:Request,@Param('businessId')b:string,@Param('branchId',new ParseUUIDPipe())v:string,
 @Body(new ValidationPipe({expectedType:BranchPresentation,whitelist:true,forbidNonWhitelisted:true,transform:true}))i:BranchPresentation){
  return this.service.presentation(r.identity.subject,b,v,i);
 }
 @Get('branches/:branchId/services') @RequireResource('business','businessId','owner','manager','staff')
 @ApiParam({name:'businessId',type:String}) @ApiParam({name:'branchId',type:String})
 services(@Req()r:Request,@Param('businessId')b:string,@Param('branchId',new ParseUUIDPipe())v:string){
  return this.service.services(r.identity.subject,b,v);
 }
 @Patch('branches/:branchId/services') @RequireResource('business','businessId','owner','manager')
 @ApiParam({name:'businessId',type:String}) @ApiParam({name:'branchId',type:String})
 @ApiBody({type:ServiceSetting})
 updateService(@Req()r:Request,@Param('businessId')b:string,@Param('branchId',new ParseUUIDPipe())v:string,
 @Body(new ValidationPipe({expectedType:ServiceSetting,whitelist:true,forbidNonWhitelisted:true,transform:true}))i:ServiceSetting){
  return this.service.services(r.identity.subject,b,v,i);
 }
 @Post('branches/:branchId/menu') @RequireResource('business','businessId','owner','manager')
 @ApiParam({name:'businessId',type:String}) @ApiParam({name:'branchId',type:String})
 @ApiBody({type:MenuSubmission})
 saveMenu(@Req()r:Request,@Param('businessId')b:string,@Param('branchId',new ParseUUIDPipe())v:string,
 @Body(new ValidationPipe({expectedType:MenuSubmission,whitelist:true,forbidNonWhitelisted:true,transform:true}))i:MenuSubmission){
  return this.service.saveMenu(r.identity.subject,b,v,i);
 }
 @Post('branches/:branchId/catalogue') @RequireResource('business','businessId','owner','manager')
 @ApiBody({type:ItemInput})
 item(@Req()r:Request,@Param('businessId')b:string,@Param('branchId',new ParseUUIDPipe())v:string,@Body(new ValidationPipe({expectedType:ItemInput,whitelist:true,forbidNonWhitelisted:true,transform:true}))i:ItemInput){return this.service.createItem(r.identity.subject,b,v,i);}
 @Get('branches/:branchId/catalogue') @RequireResource('business','businessId','owner','manager','staff')
 items(@Req()r:Request,@Param('businessId')b:string,@Param('branchId',new ParseUUIDPipe())v:string){return this.service.items(r.identity.subject,b,v);}
 @Post('branches/:branchId/reservation-calendar') @RequireResource('business','businessId','owner','manager')
 @ApiBody({type:CalendarInput})
 calendar(@Req()r:Request,@Param('businessId')b:string,@Param('branchId',new ParseUUIDPipe())v:string,@Body(new ValidationPipe({expectedType:CalendarInput,whitelist:true,forbidNonWhitelisted:true,transform:true}))i:CalendarInput){return this.service.calendar(r.identity.subject,b,v,i);}
 @Post('branches/:branchId/availability') @RequireResource('business','businessId','owner','manager')
 @ApiBody({type:SlotInput})
 slot(@Req()r:Request,@Param('businessId')b:string,@Param('branchId',new ParseUUIDPipe())v:string,@Body(new ValidationPipe({expectedType:SlotInput,whitelist:true,forbidNonWhitelisted:true,transform:true}))i:SlotInput){
  if(Date.parse(i.startsAt)<=Date.now())throw new BadRequestException('Choose a start time in the future');
  return this.service.createSlot(r.identity.subject,b,v,i);
 }
 @Get('branches/:branchId/availability') @RequireResource('business','businessId','owner','manager','staff')
 slots(@Req()r:Request,@Param('businessId')b:string,@Param('branchId',new ParseUUIDPipe())v:string){return this.service.slots(r.identity.subject,b,v);}
 @Post('branches/:branchId/reservations') @RequireResource('business','businessId','owner','manager','staff')
 @ApiBody({type:ReservationInput})
 reserve(@Req()r:Request,@Param('businessId')b:string,@Param('branchId',new ParseUUIDPipe())v:string,@Body(new ValidationPipe({expectedType:ReservationInput,whitelist:true,forbidNonWhitelisted:true,transform:true}))i:ReservationInput){return this.service.reserve(r.identity.subject,b,v,i);}
 @Get('branches/:branchId/tasks') @RequireResource('business','businessId','owner','manager','staff')
 @TasksContract()
 tasks(@Req()r:Request,@Param('businessId')b:string,@Param('branchId',new ParseUUIDPipe())v:string){
  return this.service.tasks(r.identity.subject,b,v);
 }
 @Get('branches/:branchId/reservations/calendar') @RequireResource('business','businessId','owner','manager','staff')
 @CalendarContract()
 async bookingIndex(@Req()r:Request,@Param('businessId')b:string,@Param('branchId',new ParseUUIDPipe())v:string,@Query('before')before?:string){
  const page={...historyPage({before},[]),limit:1000};
  return historyResult(await this.service.bookingIndex(r.identity.subject,b,v,page),page.limit);
 }
 @Get('branches/:branchId/reservations/page') @RequireResource('business','businessId','owner','manager','staff')
 @HistoryContract('reservations')
 async reservationsPage(@Req()r:Request,@Param('businessId')b:string,@Param('branchId',new ParseUUIDPipe())v:string,@Query()query:Record<string,unknown>){
  const page=historyPage(query,'confirmed checked_in completed cancelled missed_order'.split(' '));
  return historyResult(await this.service.reservations(r.identity.subject,b,v,page),page.limit);
 }
 @Get('branches/:branchId/reservations') @RequireResource('business','businessId','owner','manager','staff')
 reservations(@Req()r:Request,@Param('businessId')b:string,@Param('branchId',new ParseUUIDPipe())v:string){return this.service.reservations(r.identity.subject,b,v);}
 @Patch('branches/:branchId/reservations/:id/status') @RequireResource('business','businessId','owner','manager','staff')
 @ApiBody({type:ReservationTransition})
 reservationStatus(@Req()r:Request,@Param('businessId')b:string,@Param('branchId',new ParseUUIDPipe())v:string,@Param('id',new ParseUUIDPipe())id:string,@Body(new ValidationPipe({expectedType:ReservationTransition,whitelist:true,forbidNonWhitelisted:true,transform:true}))i:ReservationTransition){return this.service.reservationStatus(r.identity.subject,b,v,id,i.status,i.fullSimulatedRefund);}
 @Post('branches/:branchId/orders') @RequireResource('business','businessId','owner','manager','staff')
 @ApiBody({type:OrderInput})
 placeOrder(@Req()r:Request,@Param('businessId')b:string,@Param('branchId',new ParseUUIDPipe())v:string,@Body(new ValidationPipe({expectedType:OrderInput,whitelist:true,forbidNonWhitelisted:true,transform:true}))i:OrderInput){return this.service.placeOrder(r.identity.subject,b,v,i);}
 @Get('branches/:branchId/orders/counts') @RequireResource('business','businessId','owner','manager','staff')
 @OrderCountsContract()
 orderCounts(@Req()r:Request,@Param('businessId')b:string,@Param('branchId',new ParseUUIDPipe())v:string){
  return this.service.orderCounts(r.identity.subject,b,v);
 }
 @Get('branches/:branchId/orders/page') @RequireResource('business','businessId','owner','manager','staff')
 @HistoryContract('orders')
 async ordersPage(@Req()r:Request,@Param('businessId')b:string,@Param('branchId',new ParseUUIDPipe())v:string,@Query()query:Record<string,unknown>){
  const page=historyPage(query,'placed accepted preparing ready fulfilled cancelled'.split(' '));
  if(query.active!==undefined){
   if(query.active!=='true'||page.status||page.record)throw new BadRequestException('Invalid active order filter');
   page.active=true;
  }
  return historyResult(await this.service.orders(r.identity.subject,b,v,page),page.limit);
 }
 @Get('branches/:branchId/orders') @RequireResource('business','businessId','owner','manager','staff')
 orders(@Req()r:Request,@Param('businessId')b:string,@Param('branchId',new ParseUUIDPipe())v:string){return this.service.orders(r.identity.subject,b,v);}
 @Post('branches/:branchId/orders/:id/pickup') @RequireResource('business','businessId','owner','manager','staff')
 @ApiParam({name:'businessId',type:String,format:'uuid'})
 @ApiParam({name:'branchId',type:String,format:'uuid'})
 @ApiParam({name:'id',type:String,format:'uuid'})
 @ApiCreatedResponse({schema:{type:'object',required:['id','status'],properties:{id:{type:'string',format:'uuid'},status:{type:'string',enum:['fulfilled']}}}})
 @ApiBody({type:PickupProof})
 async pickup(@Req()r:Request,@Param('businessId')b:string,@Param('branchId',new ParseUUIDPipe())v:string,@Param('id',new ParseUUIDPipe())id:string,@Body(new ValidationPipe({expectedType:PickupProof,whitelist:true,forbidNonWhitelisted:true,transform:true}))i:PickupProof){
  const order=await this.service.orderStatus(r.identity.subject,b,v,id,'fulfilled',i.code);
  return {id:order.id,status:order.status};
 }
 @Patch('branches/:branchId/orders/:id/status') @RequireResource('business','businessId','owner','manager','staff')
 @ApiBody({type:OrderTransition})
 orderStatus(@Req()r:Request,@Param('businessId')b:string,@Param('branchId',new ParseUUIDPipe())v:string,@Param('id',new ParseUUIDPipe())id:string,@Body(new ValidationPipe({expectedType:OrderTransition,whitelist:true,forbidNonWhitelisted:true,transform:true}))i:OrderTransition){return this.service.orderStatus(r.identity.subject,b,v,id,i.status,undefined,i.cancellationReason);}
}
