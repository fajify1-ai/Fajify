import {Module} from '@nestjs/common';
import {IdentityModule} from '../auth/identity.module';
import {CustomerModule} from '../customer/customer.module';
import {CustomerSupportNotificationsController,SupportNoticeEmptyBodyGuard} from './customer-support-notifications.controller';
import {CustomerBookingRideController,BookingRideEmptyBodyGuard} from './customer-booking-ride.controller';
import {CustomerBookingRideService} from './customer-booking-ride.service';
import {CustomerSupportNotificationsService} from './customer-support-notifications.service';
import {AdminAttentionController} from './admin-attention.controller';
import {AdminOperationsController} from './admin.controller';
import {AcceptAdminInvitationController} from './admin-invitations.controller';
import {AdminInvitationsService} from './admin-invitations.service';
import {CompleteStaffPasswordResetController} from './admin-staff-passwords.controller';
import {AdminStaffPasswordsService} from './admin-staff-passwords.service';
import {AdminProviderSettingsController} from './admin-provider-settings.controller';
import {AdminEmailSettingsController} from './admin-email-settings.controller';
import {AdminAccessController} from './admin-access.controller';
import {AdminGovernanceController,AdminSupportController,AdminIncidentController,AdminKycController} from './admin-workflows.controller';
import {AdminDirectoryController} from './admin-directory.controller';
import {AdminDirectoryService} from './admin-directory.service';
import {AdminInsightsController} from './admin-insights.controller';
import {AdminOperationsService} from './admin.service';
import {AdminAccessService,PlatformAdminOwnerGuard} from './admin-access.service';
import {AdminCommandService} from './admin-command.service';
import {AdminScopeGuard} from './admin-scope.guard';
import {AdminGovernanceService} from './admin-governance.service';
import {AdminSupportService} from './admin-support.service';
import {AdminIncidentService} from './admin-incidents.service';
import {AdminInsightsService} from './admin-insights.service';
import {AdminMonitorService} from './admin-monitor.service';
import {AdminEmptyBodyGuard} from './admin-empty-body.guard';
import {AdminReadAuditGuard} from './admin-read-audit.guard';
import {WaitlistController,AdminWaitlistController} from './waitlist.controller';
import {WaitlistService} from './waitlist.service';
import {WebCompletionModule} from '../web-completion/module';

@Module({
 imports:[IdentityModule,CustomerModule,WebCompletionModule],
 controllers:[AdminProviderSettingsController,AdminEmailSettingsController,CustomerSupportNotificationsController,CustomerBookingRideController,AdminOperationsController,AdminAttentionController,AdminAccessController,AcceptAdminInvitationController,CompleteStaffPasswordResetController,AdminGovernanceController,AdminSupportController,AdminIncidentController,AdminKycController,AdminInsightsController,AdminDirectoryController,WaitlistController,AdminWaitlistController],
 providers:[CustomerBookingRideService,BookingRideEmptyBodyGuard,CustomerSupportNotificationsService,SupportNoticeEmptyBodyGuard,WaitlistService,AdminReadAuditGuard,AdminEmptyBodyGuard,AdminScopeGuard,AdminOperationsService,AdminAccessService,AdminInvitationsService,AdminStaffPasswordsService,PlatformAdminOwnerGuard,AdminCommandService,AdminGovernanceService,AdminSupportService,
  AdminIncidentService,AdminInsightsService,AdminDirectoryService,AdminMonitorService]
})
export class AdminOperationsModule {}
