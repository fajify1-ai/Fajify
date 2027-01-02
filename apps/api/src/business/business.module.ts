import {BranchChanges,BranchChangeController} from './branch-changes';
import {Module} from '@nestjs/common';
import {IdentityModule} from '../auth/identity.module';
import {BusinessController} from './business.controller';
import {BusinessService} from './business.service';
import {ManagementController} from './management.controller';
import {ManagementService} from './management.service';
import {CustomRolesService} from './custom-roles.service';
import {CustomRolesController} from './custom-roles.controller';
import {MerchantActivityController} from './merchant-activity.controller';
import {MerchantActivityService} from './merchant-activity.service';
@Module({imports:[IdentityModule],controllers:[BranchChangeController,BusinessController,ManagementController,CustomRolesController,MerchantActivityController],providers:[BranchChanges,BusinessService,ManagementService,CustomRolesService,MerchantActivityService]})
export class BusinessModule {}
