# Web workflow review · 14 December 2026

Scope includes the business, customer and admin web apps, shared web UI, Nest API and PostgreSQL. Flutter, production records, live credentials and the public waitlist were excluded. Tests used synthetic identities and disposable databases. This is functional QA and defensive control verification. Live security, bank transfers, physical cameras and Google billing were outside the test environment.

## Follow-up on PR 60

- Owner withdrawals now use simulated checkout proceeds. Fulfilment, settlement delay, refunds, recovery debt and outstanding cases affect eligibility. A withdrawal is recorded in the ledger and settlement history without queueing a transfer. The admin simulation outcome still determines customer capture. Bank setup stays separate.
- Reservation admission uses the database clock from 30 minutes before the slot until its end, exclusive. Both status updates and guest ID admission use the same rule. Event tickets retain their event window.
- Event input and display use Lagos time. The packages page links to Menu when no package or event exists. Flexible planning uses zero as the no-limit budget value.
- Customer order history exposes the current payment attempt, simulation submission and failed-attempt retry. The merchant sees payment status when checking handoff. An order without a payment intent still requires manual collection confirmation.
- Migration 0132 adds optional branch-managed delivery. Existing branches default to pickup. Platform courier and loyalty requests remain separate from branch delivery. No external courier service is provisioned.
- Customer rides use the existing fare, request, history, cancellation and completed-trip payment endpoints. Tariffs, maps, dispatch coverage and operator finance configuration are environment dependencies. The web bridge keeps driver and dispatch operations private.
- Authentication uses one responsive form for the four unified routes. To run browser regression, start a local customer web production build on port 3916 and run node apps/customer_web/test/auth-responsive.browser.mjs with Playwright Chromium installed. The test intercepts authentication requests and checks routing and feedback.

Apply 0131 and 0132 before rollout. Test against a migrated preview with separate customer, merchant and administrator identities before sign-off. This review does not establish live payment readiness.

## Original findings before follow-up

| Priority | Evidence and impact | Recommended acceptance check |
|---|---|---|
| High before real-money launch | Business Payouts.tsx sends a support request and explicitly reports no transfer. CommerceLifecycleService.checkout uses simulation. Accounting tests cannot establish live bank delivery. | Keep simulation clearly labelled. Exercise a provider sandbox through approval, transfer, failure and reconciliation before enabling withdrawals. |
| High product decision | Guest admission in apps/api/src/payments/commerce-lifecycle.service.ts checks confirmed reservation status but has no arrival window equivalent to the event path. The guest ID lifecycle test admits a future reservation. | Agree early and late arrival limits. Apply the same rule to manual ID, QR and status updates, including rescheduled visits. |
| High operational decision | PickupVerifier and business order status distinguish recipient identity from payment. A successful pickup check alone does not establish collection of money. | Show payment and collection state beside handoff. Test prepaid, unpaid and pay-at-pickup orders against an explicit policy. |
| Medium | Business Features.tsx converts event input using the device timezone. Client.tsx uses Lagos time for slots. A 19:00 Lagos event on 20 Dec converted to 18:00 UTC in Lagos, 19:00 UTC on a UTC device and 00:00 UTC the following day in New York. | Convert using the branch timezone and show it in the editor. Verify the same instant in the customer listing and calendar. |
| Medium | ExperienceSettings maps only packages and events. With neither present the editor has no creation prompt. | Link the empty state to Menu creation and return to the selected branch. |
| Medium | ServicesView.tsx records delivery and loyalty requests. Admin insights reports requests. CustomerApp.tsx directs transportation, orderTracking, deliveryRestaurant and deliveryCart to Coming Soon and rejects flexible budgets. | Differentiate requested and enabled services. Hide incomplete entry points or label them before selection. Verify activation and customer availability together. |

## Changes and access lifecycle

Business and branch confirmations now describe the recovery period. Migration 0131 records previous branch activation. Apply it before releasing the API. Owners can recover a branch for 720 hours using the database clock. The parent business must be available. Default and only branches remain protected. Previously archived branches without an activation snapshot restore paused. Pending location approval is preserved.

Archive now removes the business staff role when the final branch grant is removed. Other assignments remain. Restore deliberately leaves previous staff grants revoked. Owners must reassign staff. The admin business report distinguishes recoverable and expired records. Expired records remain for history and disappear from owner recovery. The report excludes retired businesses from active branch counts.

## Test evidence and limits

- API unit and HTTP tests covered role and account controls, validation, payments, check-in and privileged operations. Authentication database fixtures were updated for the active businesses view.
- PostgreSQL acceptance covered customer order to merchant inbox, booking to calendar and admin report, branch publishing, pickup, concurrent admission, refunds, ledger integrity, staff scope, incident handling, support and moderation. Use a fresh marked database for incident tests because the suite expects its first alert to be new.
- Planning ran on a separate marked M6 database. The fixture now submits a location for approval and uses the supported simulated payment path. Duplicate success still has to create a single reservation without releasing package capacity. This replaces the obsolete provider checkout scenario and leaves real provider integration unverified.
- The marketplace test covers two concurrent restore attempts, active and paused branches, staff with one or multiple assignments, owner checks, recovery at 719 hours, denial at 720 hours and admin history.
- Chromium exercised cancellation, deletion, countdown and restoration of a pending branch through Nest and PostgreSQL with fixture authentication. Layout checks covered 320, 390, 768 and 1440 pixels in both themes. Separate staff and admin Maps component checks used intercepted HTTP responses. Admin sign-in and live Maps were not exercised.
- Before release, repeat the three-role journey on a migrated preview with test accounts, physical camera permissions, location review and a provider sandbox. Keep synthetic test failures and raw database diagnostics out of shared logs.
