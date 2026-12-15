# Business Web and Flutter Business handover

## Shared contract

| Requirement | Existing backend | Integration behavior |
| --- | --- | --- |
| Registration and login | Better Auth email/password and exclusive `business` account type. Registration requires terms; email verification is optional for login. | Web sends Business audience and uses a same-origin cookie. Flutter sends Business audience and stores the native bearer token with secure storage. |
| Dashboard | `GET /api/v1/auth/me` returns subject, account type, roles and eligible memberships. A Business user can have zero memberships. | Both dashboards accept a valid Business account. Flutter separates the dashboard shell from the selected business scope and displays setup or approval state. |
| Setup scope | Pending or rejected owners retain backend-permitted setup tools. Branch/profile records and approval state are shared PostgreSQL data. | Flutter omits the approval-only reservations read from pending workspaces and keeps permitted branch, catalogue, availability and order reads. |
| Transactions | Business services check account status, role, business ownership, branch grants and business approval. Finance has separate authorization and approval checks. | Both clients explain transaction restrictions and avoid presenting approval-only order and reservation actions. Backend checks govern direct API requests. |
| Verification and security | Email verification, account KYC, verification evidence, approval, session revocation and suspension remain enforced where applicable. | Registration and dashboard access do not require completed verification. Neither client fabricates membership, KYC or approval. |

On mobile, headers accompany `/api/auth/sign-up/email`, `/api/auth/sign-in/email`, `/api/auth/get-session` and `/api/auth/sign-out`. The audience header is `x-faji-auth-audience: business`; protected API calls use the session bearer. Registration sends `name`, `email`, `password`, `accountType: business` and `termsAccepted: true`. Web may also collect a phone number. Both clients resolve the same `subject` and membership IDs through the versioned API. See [authentication](AUTHENTICATION.md) and [OpenAPI](../../packages/api_contracts/openapi.json).

The earlier Flutter denial is reproducible in the old route logic, which rejected a valid Business identity solely because it had zero memberships. The original developer account was outside this review. Pending-owner workspaces also used to fail a combined load because it requested approval-only reservations alongside allowed setup data.

## Deploy the reviewed merge commit

Use the existing [Wilberry deployment procedure](../../infrastructure/deployment/staging/README.md). Confirm the deployed commit and migration ledger before comparing the reviewed merge against it:

```bash
git fetch origin main
git rev-parse origin/main
git diff --name-only <deployed-sha> origin/main -- packages/database/migrations
```

PR #55 adds no migration. The base history includes `0121_branch_location_reviews.sql`, `0122_mapping_monthly_usage.sql`, and `0123_merchant_notification_inbox.sql`; apply any outstanding checksummed migrations using the existing deployment job. Use the same API, PostgreSQL/PostGIS database, and existing secrets. Use the unified Customer/Business web build, with `FAJI_API_URL` pointing at the existing private API service and `FAJI_WEB_ORIGIN=https://preview.fajify.com`. Preserve the exact existing browser allowlists and the shared Better Auth URL and secret.

Build Flutter Business for the approved API with `APP_ENV=development`, `USE_MOCK_SERVICES=false`, `API_BASE_URL=https://api.fajify.com/api/v1` and `ALLOW_LIVE_AUTH_API_ORIGIN=https://api.fajify.com`, adjusting both API settings together if the approved origin differs. Keep the origin allowlist explicit. The device must be able to reach the configured HTTPS endpoint.

## Post-deployment acceptance

- Register synthetic account A in Business Web, sign out, sign in again and confirm the dashboard opens before verification. Sign in with A on Flutter and confirm the same backend subject and empty membership list.
- Register synthetic account B in Flutter and sign in again. Confirm that Business Web signs in with B and obtains the same subject. Confirm session restoration after stopping and reopening the app, and verify both clients can logout.
- Add or update allowed setup data on an authorized pending workspace. Verify the same business and branch IDs, contact details and pending status across both clients. Refresh access after switching or recovering a membership.
- On an authorized disposable environment only, confirm an unapproved owner can view allowed setup data and gets a backend denial for order/reservation changes, publication and restricted finance operations. Check that the approved-business controls still work with synthetic data. Do not initiate a real charge, settlement or payout.
- Verify wrong-audience login, invalid credentials, foreign workspace access, session revocation and suspension. Keep all test credentials in an authorized secret channel.

## Physical-device acceptance

Install the approved test build on Android and iOS. Run the registration and bidirectional sign-in checklist, then force-close and reopen the app to exercise platform secure storage. Test expired/revoked sessions, logout, foreground resumption and network loss. Check the pending-workspace notice, approved workflow and profile state on each device. The loopback Flutter test uses an in-memory token store, so it does not exercise Keychain or Android Keystore.

For a disposable loopback backend and unified web app, run the browser test with `web-create <private-fixture-path>`, run Flutter's `test/business_live_auth_test.dart` with `FAJI_DISPOSABLE_BUSINESS_FIXTURE` pointing at the fixture, then run the browser test with `web-check <private-fixture-path>`. Delete the temporary fixture after use.
