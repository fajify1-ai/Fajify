# Scoped Registration Email and Provider Settings release
This branch is based on the exact deployed shared API/Admin lineage `6c6fd016fa8b6b3eb5b8b8207873697085562107`, preserving its existing SES, staff invitation/reset, MFA, suspension, payment and wait-list behavior. It is not a rollback image or a merge of the separate Admin development branch.

Before any live replacement:
1. Confirm the authorized Head Administrator, active managed SES (or existing SMTP configuration) and existing verification-document encryption root. The root key is not stored in the dashboard; status only is displayed.
2. Apply only the new additive 0146 platform SMS settings migration after verifying the existing migration inventory. Existing 0145 managed email settings must remain unchanged.
3. Run the incremental `packages/database/scripts/grant-platform-provider-runtime.ts` with the existing migration/runtime URLs. This helper grants only the new SMS settings and existing email settings columns, leaving general role permissions unchanged.
4. Build the shared API and scoped Admin webapp from this lineage. Build the Business webapp from feat/business-web-v2, enable its registration flag only after the API is verified and existing secure storage is available. Existing SMS remains optional; do not enable or configure it for registration.
5. Smoke-check the shared API and approved Head Administrator access, then use an explicitly authorized test mailbox to verify real delivery. Keep Customer/Flutter, wait-list and unrelated Admin code unchanged. Do not create an additional VM rollback image if not requested.

No live credential changes, provider calls or deployments are part of this source candidate.
