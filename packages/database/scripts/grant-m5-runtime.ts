import {grantTicketEventLinkRuntime} from './grant-ticket-event-link-runtime';
import {grantMerchantLiveSettlementRuntime} from './grant-merchant-live-settlement-runtime';
import {Pool} from 'pg';
import {assertDisposable} from './disposable-target';
import {grantMerchantActivityRuntime} from './grant-merchant-activity-runtime';
import {grantEventDoorRuntime} from './grant-event-door-runtime';
import {grantMerchantCustomRuntime} from './grant-merchant-custom-runtime';
import {grantOnboardingPayoutRuntime} from './grant-onboarding-payout-runtime';
import {grantTicketCommerceRuntime} from './grant-ticket-commerce-runtime';
import {grantPlatformFeeRuntime} from './grant-platform-fee-runtime';
export async function grantM5Runtime(pool:Pool,runtimeUrl:string){
 await assertDisposable(pool);return grantM5RuntimeGrants(pool,runtimeUrl);
}
export async function grantM5RuntimeGrants(pool:Pool,runtimeUrl:string){
 const role=new URL(runtimeUrl).username;if(!/^[a-z_][a-z0-9_]*$/.test(role))throw Error('Invalid runtime role');
 const quoted='"'+role+'"';
 const isolation=process.env.FAJI_ISOLATION_TEST_URL;
 if(isolation){
   const isolationUrl=new URL(isolation);
   const target=new URL(runtimeUrl);
   if(isolationUrl.host!==target.host)throw Error('Isolation sentinel must use the disposable PostgreSQL host');
   if(!/^unrelated_[a-z0-9_]+$/.test(isolationUrl.pathname.slice(1)))throw Error('Invalid isolation sentinel database name');
   await pool.query('REVOKE CONNECT ON DATABASE '+('"'+isolationUrl.pathname.slice(1).replaceAll('"','""')+'"')+' FROM '+quoted);
 }
 await pool.query('GRANT USAGE ON SCHEMA public TO '+quoted);
 if((await pool.query("SELECT to_regclass('merchant_activity') IS NOT NULL AS present")).rows[0].present)await grantMerchantActivityRuntime(pool,runtimeUrl);
 if((await pool.query("SELECT to_regclass('ticket_classes') IS NOT NULL AS present")).rows[0].present)await grantTicketCommerceRuntime(pool,runtimeUrl);
 if((await pool.query("SELECT to_regclass('ticket_event_slugs') IS NOT NULL AS present")).rows[0].present)await grantTicketEventLinkRuntime(pool,runtimeUrl);
 if((await pool.query("SELECT to_regclass('web_onboarding_payout_accounts') IS NOT NULL AS present")).rows[0].present)await grantOnboardingPayoutRuntime(pool,runtimeUrl);
 if((await pool.query("SELECT to_regclass('platform_fee_defaults') IS NOT NULL AS present")).rows[0].present)await grantPlatformFeeRuntime(pool,runtimeUrl);
 await pool.query('GRANT SELECT,INSERT,UPDATE,DELETE ON auth_user,auth_session,auth_account,auth_verification,auth_rate_limit,auth_two_factor TO '+quoted);
 await pool.query('GRANT SELECT,INSERT,UPDATE ON auth_sms_budgets TO '+quoted);
 await pool.query('GRANT SELECT ON application_roles TO '+quoted);
 await pool.query('GRANT SELECT,INSERT,UPDATE (draft_revision,content_hash,snapshot,submitted_at) ON web_business_submissions TO '+quoted);
 await pool.query('GRANT INSERT ON web_business_review_history TO '+quoted);
 // Approval history reads metadata only. Archived application snapshots stay private.
 await pool.query('GRANT SELECT (id, application_id, display_name, submitted_at, reviewer_subject, reviewed_at, review_reason, resubmitted_at) ON web_business_review_history TO '+quoted);
 await pool.query('GRANT SELECT,INSERT,UPDATE ON branch_location_reviews TO '+quoted);
 await pool.query('GRANT SELECT,INSERT,UPDATE ON mapping_monthly_usage,mapping_settings TO '+quoted);
 await pool.query('GRANT SELECT,INSERT ON business_seating_moves TO '+quoted);
 await pool.query('GRANT SELECT,INSERT,UPDATE,DELETE ON merchant_push_devices TO '+quoted);
 await pool.query('GRANT SELECT,INSERT,UPDATE ON business_firebase_settings TO '+quoted);
 await pool.query('GRANT SELECT,UPDATE (revision,draft_config,active_config,tested_at,last_test_at) ON platform_email_settings TO '+quoted);
 await pool.query('GRANT SELECT,INSERT ON merchant_notification_events,merchant_account_notification_reads TO '+quoted);
 if((await pool.query("SELECT to_regclass('event_door_staff') IS NOT NULL AS present")).rows[0].present)await grantEventDoorRuntime(pool,runtimeUrl);
 if((await pool.query("SELECT to_regclass('merchant_custom_roles') IS NOT NULL AS present")).rows[0].present)await grantMerchantCustomRuntime(pool,runtimeUrl);
 if((await pool.query("SELECT to_regclass('merchant_live_recipient_reviews') IS NOT NULL AS present")).rows[0].present)await grantMerchantLiveSettlementRuntime(pool,runtimeUrl);
 await pool.query('GRANT EXECUTE ON FUNCTION faji_merchant_operation_notice(),faji_merchant_submission_notice(uuid,timestamptz),faji_merchant_evidence_notice(),faji_merchant_review_notice(),faji_merchant_kyc_notice() TO '+quoted);
 const mutable=['web_onboarding_drafts','web_business_correction_drafts','web_verification_documents','account_kyc_verifications','account_kyc_documents','web_carts','web_customer_events','web_event_invitations','web_merchant_promotions','web_merchant_support','web_merchant_support_messages','web_merchant_notification_reads','user_profiles','audit_events','account_access','resource_memberships','identity_security_events','revoked_identity_sessions','business_onboarding','outbox_events','business_branches','business_catalogue','business_availability','business_reservations','business_orders','business_order_items','business_branch_hours','business_event_config','business_package_components','customer_request_keys','business_public_profiles','business_public_media','business_public_packages','business_package_addons','customer_wishlist','customer_reviews','customer_notifications','customer_support_cases','customer_support_messages','customer_request_buckets','customer_plans','customer_plan_feedback'];
 await pool.query('GRANT SELECT,INSERT,UPDATE,DELETE ON '+mutable.join(',')+' TO '+quoted);
 await pool.query('GRANT SELECT,INSERT ON waitlist_signups TO '+quoted);
 await pool.query('GRANT SELECT,INSERT ON business_waitlist_signups TO '+quoted);
 await pool.query('GRANT SELECT,INSERT,UPDATE,DELETE ON waitlist_rate_buckets TO '+quoted);
 if((await pool.query("SELECT to_regclass('commerce_maintenance') IS NOT NULL AS present")).rows[0].present)
  await pool.query('GRANT SELECT,UPDATE (next_at,lease_id,lease_until) ON commerce_maintenance TO '+quoted);
 const state=['payment_intents','payment_terms','checkout_sessions','ticket_inventory','paid_holds','issued_tickets','finance_refunds','merchant_recipients','settlement_batches','finance_disputes','finance_jobs','finance_reconciliation_cases','payment_order_current','package_component_holds'];
 await pool.query('GRANT SELECT,INSERT,UPDATE ON '+state.join(',')+' TO '+quoted);
 const immutable=['payment_receipts','payment_lifecycle_events','ledger_entries','ledger_accounts','payment_order_links','payment_order_attempts','finance_policies','finance_postings','finance_account_owners','payment_fees','finance_environment','settlement_items','settlement_fees','settlement_fee_returns','finance_consumed_events','finance_operation_events','customer_plan_hold_links','customer_plan_evaluations','ride_payment_links'];
 await pool.query('GRANT SELECT,INSERT ON '+immutable.join(',')+' TO '+quoted);
 await pool.query('GRANT SELECT,INSERT,DELETE ON settlement_claims TO '+quoted);
 await pool.query('GRANT SELECT (reservation_id,status) ON customer_booking_ride_links TO '+quoted);
 await pool.query('GRANT SELECT,UPDATE (id) ON active_businesses TO '+quoted);
 await pool.query('GRANT SELECT ON customer_catalogue,finance_all_postings,finance_order_links TO '+quoted);
 await pool.query('GRANT SELECT,INSERT,UPDATE (revoked_at,accepted_at) ON admin_staff_invitations TO '+quoted);
 await pool.query('GRANT SELECT,INSERT,UPDATE (superseded_at,completed_at) ON admin_staff_password_resets TO '+quoted);
 await pool.query('GRANT SELECT ON admin_scope_grants,admin_scope_grant_events TO '+quoted);
 await pool.query('GRANT SELECT ON platform_admin_owner TO '+quoted);
 await pool.query('GRANT EXECUTE ON FUNCTION faji_admin_set_access(varchar,varchar,boolean,varchar[],varchar) TO '+quoted);
 await pool.query('GRANT EXECUTE ON FUNCTION resolve_unclassified_account_type(text,text,text,text) TO '+quoted);
 await pool.query('GRANT SELECT,INSERT ON admin_action_events,admin_command_receipts TO '+quoted);
 await pool.query('GRANT SELECT,INSERT,UPDATE ON admin_marketplace_restrictions,admin_incidents,admin_monitor_signals,admin_alerts TO '+quoted);
 await pool.query('GRANT SELECT,INSERT,UPDATE ON customer_support_notifications TO '+quoted);
 await pool.query('GRANT EXECUTE ON FUNCTION m8_notify_support_reply() TO '+quoted);
 await pool.query('GRANT EXECUTE ON FUNCTION m8_prevent_restricted_reactivation() TO '+quoted);
 await pool.query('GRANT EXECUTE ON FUNCTION faji_customer_notification() TO '+quoted);
}
async function main(){
 if(!process.env.FAJI_DATABASE_URL||!process.env.FAJI_RUNTIME_DATABASE_URL)throw Error('Explicit disposable migration/runtime URLs required');
 const pool=new Pool({connectionString:process.env.FAJI_DATABASE_URL});try{await grantM5Runtime(pool,process.env.FAJI_RUNTIME_DATABASE_URL);}finally{await pool.end();}
}
if(require.main===module)main().catch(()=>{console.error('M5 disposable grants failed; connection details withheld');process.exitCode=1;});
