# Fajify web follow-up · 14 December 2026

Reviewed the web and API workflows at 27bf8be plus the social UI change. The review used existing defensive regression tests, local browser fixtures and implementation tracing. No Flutter review, live probing, credential inspection or external money movement was performed. This is not a security certification.

## Findings for release review

1. **High priority — simulated refunds lack a complete local settlement path.** In apps/api/src/payments, FinanceLedger.approveRefund queues an approved refund. FinanceJobs.run sends refund jobs to FinancialOperations.submitRefund. That method checks the gateway environment and calls the provider adapter. The simulation skip in the payment job is separate. The M5 simulated refund test stops after approval. A worker without gateway configuration can fail here, and matching test configuration could attempt an external sandbox request. No real transfer was observed or tested. Implement a simulation-only refund outcome with balanced postings and test the complete worker cycle with zero outbound requests, including retries.
2. **High priority — recovery is disabled.** The credential screens offer Forgot password, while apps/customer_web/app/recover/page.tsx renders DeferredDelivery. The customer auth route explicitly declines delivery-dependent requests. A user who forgets a password cannot recover via the advertised path. Enable and verify recovery delivery or mark it unavailable at the point of entry. Test single-use expiry and session invalidation when enabled.
3. **Medium — payout totals can be incomplete.** FinancialOperations.simulatedFunds considers up to 100 candidate intents. The business screen calls this Full amount. Test with more than 100 eligible transactions and either support a complete balance or label each batch explicitly.
4. **Medium — admin reports combine simulation and settlement figures.** AdminInsightsService sums successful settlement batches without separating simulated payouts. A general notice appears on the finance screen. Separate totals by execution mode before enabling live operations.
5. **Medium — ride history stops after the first page.** Rides.tsx reads customer/rides without offset or nextOffset handling. The controller defaults to 20 rides. Verify that a customer can retrieve the 21st trip and its payment record after adding pagination.
6. **Registration — policies are plain text.** CustomerAuthScreen requires consent but the Terms and Privacy text has no links. Link approved documents and preserve entered form values when reading them.

## Checks

The API unit and HTTP tests covered account separation, suspension, membership checks, authorization and failure handling. Shared web tests covered the route allowlist, cookies and response handling. Customer and business component tests ran separately. The social buttons are disabled, outside the form and have no provider integrations. Browser checks exercised login and registration for both account types in both themes at 320, 390, 768, 1024 and 1440 pixels with synthetic responses. Authenticated live sessions, delivery providers and production infrastructure remain unverified.
