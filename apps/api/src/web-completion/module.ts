import {AdminReadAuditGuard} from '../admin/admin-read-audit.guard';
import {FirebaseSettingsController} from './firebase-settings';
import {BusinessPush} from './business-push';
import {Module} from '@nestjs/common';
import {IdentityModule} from '../auth/identity.module';
import {CustomerModule} from '../customer/customer.module';
import {WebCompletionService} from './service';
import {WebCustomerController,WebMerchantController,WebOnboardingController,WebEventDiscoveryController} from './controller';
@Module({imports:[IdentityModule,CustomerModule],controllers:[FirebaseSettingsController,WebCustomerController,WebMerchantController,WebOnboardingController,WebEventDiscoveryController],providers:[AdminReadAuditGuard,WebCompletionService,BusinessPush],exports:[WebCompletionService]})
export class WebCompletionModule {}
