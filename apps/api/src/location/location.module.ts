import {PlatformSettingsOwnerGuard} from '../admin/platform-settings-owner.guard';
import {AdminReadAuditGuard} from '../admin/admin-read-audit.guard';
import {Body,Controller,Get,Header,Inject,Module,Param,ParseUUIDPipe,Post,Put,Query,Req,UseGuards} from '@nestjs/common';
import {ApiBearerAuth,ApiBody,ApiCreatedResponse,ApiResponse,ApiOkResponse,ApiParam,ApiTags} from '@nestjs/swagger';
import {IdentityModule} from '../auth/identity.module';
import {IdentityGuard} from '../auth/identity.guard';
import {AccountGuard} from '../auth/account.guard';
import {PrivilegedGuard} from '../auth/privileged.guard';
import {AdminRateGuard} from '../auth/admin-rate.guard';
import {RequireAccountType} from '../auth/account-type.policy';
import {AdminScopeGuard,RequireAdminScope,RequireAdminScopes} from '../admin/admin-scope.guard';
import {pagination,validated} from '../customer/customer-http';
import {PageQuery} from '../customer/customer.dto';
import {LocationQueueView,LocationReviewView,LocationStateView,PlaceResult,LocationDraftInput,LocationRevisionInput,LocationDecisionInput,LocationSearchInput} from './location.dto';
import {BranchLocationService} from './location.service';
import {GooglePlaces,type PlaceSearch} from './location-provider';

import {MappingBudget} from './mapping-budget';

import {MapUpdate} from './settings';
type ActorRequest={identity:{subject:string}};
const PLACE_SEARCH=Symbol('PLACE_SEARCH');

@ApiTags('branch-location') @ApiBearerAuth('session')
@ApiParam({name:'business',required:true,schema:{type:'string',format:'uuid'}})
@ApiParam({name:'branch',required:true,schema:{type:'string',format:'uuid'}})
@Controller({path:'businesses/:business/branches/:branch/location',version:'1'})
@UseGuards(IdentityGuard,AccountGuard) @RequireAccountType('business')
export class BusinessLocationController {
 constructor(@Inject(BranchLocationService) private readonly locations:BranchLocationService){}
 @Header('Cache-Control','no-store') @Get() @ApiOkResponse({type:LocationStateView})
 view(@Req() request:ActorRequest,@Param('business',ParseUUIDPipe) business:string,@Param('branch',ParseUUIDPipe) branch:string){
  return this.locations.view(request.identity.subject,business,branch);
 }
 @Put('draft') @ApiBody({type:LocationDraftInput}) @ApiOkResponse({type:LocationReviewView})
 save(@Req() request:ActorRequest,@Param('business',ParseUUIDPipe) business:string,@Param('branch',ParseUUIDPipe) branch:string,@Body(validated(LocationDraftInput)) input:LocationDraftInput){
  return this.locations.save(request.identity.subject,business,branch,input);
 }
 @Post(':id/submit') @ApiParam({name:'id',required:true,schema:{type:'string',format:'uuid'}}) @ApiBody({type:LocationRevisionInput}) @ApiCreatedResponse({type:LocationReviewView})
 submit(@Req() request:ActorRequest,@Param('business',ParseUUIDPipe) business:string,@Param('branch',ParseUUIDPipe) branch:string,@Param('id',ParseUUIDPipe) id:string,@Body(validated(LocationRevisionInput)) input:LocationRevisionInput){
  return this.locations.submit(request.identity.subject,business,branch,id,input.revision);
 }
}

@ApiTags('location-search') @ApiBearerAuth('session')
@Controller({path:'business/onboarding/location-search',version:'1'})
@UseGuards(IdentityGuard,AccountGuard) @RequireAccountType('business')
class LocationSearchController {
 constructor(@Inject(PLACE_SEARCH)private readonly provider:PlaceSearch){}
 @Header('Cache-Control','no-store') @Post() @ApiBody({type:LocationSearchInput}) @ApiCreatedResponse({type:[PlaceResult]})
 @ApiResponse({status:429,description:'Monthly mapping allowance reached'}) @ApiResponse({status:503,description:'Optional lookup disabled or unavailable'})
 search(@Body(validated(LocationSearchInput)) input:LocationSearchInput){return this.provider.search(input);}
}

@ApiTags('mapping-usage') @ApiBearerAuth('session')
@Controller({path:'mapping/web-load',version:'1'})
@UseGuards(IdentityGuard,AccountGuard)
class WebMapLoadController {
 constructor(@Inject(MappingBudget) private readonly budget:MappingBudget){}
 @Header('Cache-Control','no-store') @Post()
 @ApiCreatedResponse({schema:{type:'object',required:['allowed'],properties:{allowed:{type:'boolean'},browserKey:{type:'string'}}}})
 @ApiResponse({status:429,description:'Monthly mapping allowance reached'})
 @ApiResponse({status:503,description:'Optional web mapping disabled or unavailable'})
 async reserve(){
  const config=await this.budget.settings();
  await this.budget.reserve('web_map',config);
  return {allowed:true,browserKey:config?.browser};
 }
}

@ApiTags('branch-location-review') @ApiBearerAuth('session')
@Controller({path:'admin/governance/location-reviews',version:'1'})
@UseGuards(IdentityGuard,AccountGuard,PrivilegedGuard,AdminScopeGuard,AdminRateGuard,AdminReadAuditGuard)
export class AdminLocationController {
 constructor(@Inject(BranchLocationService) private readonly locations:BranchLocationService){}
 @Header('Cache-Control','no-store') @Get() @ApiOkResponse({type:LocationQueueView}) @pagination() @RequireAdminScope('governance.read')
 queue(@Query(validated(PageQuery)) input:PageQuery){return this.locations.queue(input.limit,input.offset);}
 @Post(':id/decision') @ApiParam({name:'id',required:true,schema:{type:'string',format:'uuid'}}) @ApiBody({type:LocationDecisionInput}) @ApiCreatedResponse({type:LocationReviewView}) @RequireAdminScope('governance.write')
 decide(@Req() request:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Body(validated(LocationDecisionInput)) input:LocationDecisionInput){
  return this.locations.decide(request.identity.subject,id,input);
 }
}

@ApiTags('mapping-settings') @ApiBearerAuth('session')
@Controller({path:'admin/settings/maps',version:'1'})
@UseGuards(IdentityGuard,AccountGuard,PrivilegedGuard,PlatformSettingsOwnerGuard,AdminScopeGuard,AdminRateGuard,AdminReadAuditGuard)
class MapSettingsController {
 constructor(@Inject(MappingBudget) private readonly budget:MappingBudget){}
 @Get() @Header('Cache-Control','no-store') @RequireAdminScope('integrations.read')
 async status(){
  const config=await this.budget.settings();
  return {configured:!!config,enabled:!!config?.enabled};
 }
 @Post() @Header('Cache-Control','no-store') @ApiBody({type:MapUpdate}) @RequireAdminScopes('integrations.read','governance.write')
 save(@Req() request:ActorRequest,@Body(validated(MapUpdate)) input:MapUpdate){
  return this.budget.update(request.identity.subject,input);
 }
}

@Module({imports:[IdentityModule],controllers:[MapSettingsController,BusinessLocationController,LocationSearchController,WebMapLoadController,AdminLocationController],
 providers:[MappingBudget,BranchLocationService,AdminReadAuditGuard,{provide:PLACE_SEARCH,useClass:GooglePlaces}]})
export class LocationModule {}
