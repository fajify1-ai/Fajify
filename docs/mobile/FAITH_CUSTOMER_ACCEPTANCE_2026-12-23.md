# Customer Mobile acceptance worklist — 2026-12-23

Baseline: `943755d` (Dec 21 release). Work is isolated on the contributor QA branch. This is a source audit and a list of remaining verification, not a claim of full screen fidelity or production readiness.

Reference: the published Make prototype and the November Make export. Treat sample merchant data as design examples only. Source-based comparison is separate from device screenshot acceptance.

## Acceptance rule

For every screen: compare layout against the reference, exercise each enabled control, check loading/empty/error and navigation behavior, verify real endpoints and account ownership where supported, run automated checks, and compare the actual Android rendering. Record unsupported actions honestly. No local confirmation or QR may be treated as a live transaction; no production credentials, customer records, or live payment actions are needed for QA.

| Area | Existing code / backend contract (source review only) | Remaining acceptance and gaps |
| --- | --- | --- |
| Splash, onboarding, role selection | Customer composition in `main.dart`, startup restores Better Auth | Compare actual Android screens, light theme, login and session restore; verify lifecycle and role separation. |
| Sign in, registration, recovery, account security | Better Auth, Customer identity and profile; recovery/MFA/OTP deferred by feature configuration | Login and role checks have CI evidence, but physical acceptance and production recovery/provider configuration remain. |
| Home, search, filters, venues | `HomeBusinessRepository`, public `/api/v1/discovery/venues`, venue cover, detail, reviews and offerings | Verify actual Home renders after login, photos when cover exists, query/paging/retry, screen layout; real venues must not be mixed with fake merchant data. Venue category labels are not equivalent to offering taxonomy. |
| Promotions, What's On, event details | Promotions and event offering queries exist; Home demo promotions/events are separate | Audit real Home sections and event selection; no fake coupon or fulfillment claims. |
| Venue details, menus, delivery, offering details | Public detail, catalogue, review and availability reads; product/order and free service reservation handoffs | Test actual UI and quantities, public media, availability, real product cart and free service booking paths using isolated fixtures. |
| Reservation, selection, checkout, confirmation | Customer reservation APIs, availability slots, paid-hold and payment state APIs; local checkout previews separately gated | Verify supported server-confirmed free booking. Paid provider enablement, real transaction authorization and signed payment confirmations require operations approval; no fake success. |
| Cart, global cart, delivery cart, orders, tracking | Customer cart/order repository, history, details, payment state; some design-shaped local cart/checkout views remain demo-only | Map all tap paths to real supported order/cart services, show server state; never use demo totals for server requests. |
| Tickets and QR | Customer tickets API; server-issued credential only | Verify owner-scoped real tickets and empty states; paid fulfillment/provider blocked. |
| Plan for Me, Browse Plans, package detail | Planning/recommendation/saved-plan and public discovery/package quote APIs | Verify each question, selection, quote, saved plan and error/paging path; do not create ride or payment side effects. |
| Wishlist | Customer offering-scoped wishlist API and debug-only venue/demo saves | Verify real offering save/remove and account isolation; venue-only backend saves are not supported. |
| Notifications and offers | Owner-scoped notifications, unread count, individual read, read-all endpoint now present, promotions list | Verify notification details and read states, map remaining supported controls, compare groups/empty states; coupon redemption not established. |
| Profile, edit, settings, invitations, support | Profile read/display-name patch; support case/message/closure; event-specific invitations | Confirm UI routes and supported actions, including display-name edit. Account preference persistence, referral rewards and account deletion not established; do not fake them. |
| Transportation, Create Event, Ride, My Space | Prototype/local and extra routes; Ride/provider or user-created event contract needs confirmation | Inventory all visible screens and actions; wire only matching approved backend contracts. Do not create real bookings or events during QA. |

## Verified so far

- Baseline auth/Home CI: 44 normal and 36 demo checks passed; analyzer initially found two duplicate `accountType` set literals in tests. Corrected in `bc56b16`; rerun passed.
- Venue covers: `94167fb` uses the backend-published `cover` object in cards/detail fallback, safely resolves the exact venue cover route on the API origin, and retains fallback for missing/invalid media. Focused CI run 51328943859: 46 normal, 38 demo, zero analyzer issues.
- Remaining: physical device verification, every screen visual comparison, comprehensive regression test matrix and APK; additional source/contract gaps tracked above. Do not conflate successful unit/widget tests with verified device or production behavior.

## Next verification batch

- Notifications: use the backend's owner-scoped `PUT /api/v1/customer/notifications/read-all` and reload server timestamps/count; date-grouped cards use API records, not copied prototype messages. Added account-switch guard tests. Candidate, pending CI.
- Visual evidence: the explicit `FAJIFY_CAPTURE_QA` widget test renders sign-in, Home demo and notification fixture screenshots (not physical-device acceptance or live data). CI uploads the PNGs separately so Faith can inspect them. Additional screens will be added as their checks are completed.

## Full matrix investigation

The first complete Notification QA run 51330443618 passed 92 focused tests (one skipped) in both modes, analyzer, three widget screenshots, and debug APK build. Full matrix had four failures per run, all in the embedded Business entry tests (345 passed/16 skipped with demo disabled; 357 passed/4 skipped with demo enabled). The logs show `scripts/business_launcher_source.webp` missing from the Customer root asset namespace, Row overflow at the embedded auth header, and stale expected title `Welcome to Faji Business` vs actual `Welcome to Fajify Business`. Shared Core and standalone Business remained green. Candidate: resolve Business package assets only when embedded, align expected title with approved current branding without removing behavioral assertions, and add the host-widget tests to the focused gate. Improve widget evidence by loading Material icons and precaching bundled demo images; use explicit brand fonts in two animated text widgets and human-readable notification timestamps. Pending rerun; no live fulfillment or physical-device claims.


## Regression gate resolved — 14:12 WAT

Run [51337841331](https://github.com/fajify1-ai/Fajify/actions/runs/51337841331) on `3dcc5a4`: 98 passed/1 skipped in each focused mode, all four complete Customer modes green (349 passed/16 skipped demo off; 361 passed/4 skipped demo on), Shared Core 22 passed, Business 184 passed/1 skipped; all analyzers clean. Three actual widget captures regenerated with loaded fonts and demo image assets. Android debug APK built. Physical device acceptance still pending.

## Home promotion integration candidate

Home subscribes to the existing account-scoped server promotions controller, independent of venue loading/search. Active server offers are shown in the carousel, linking to the real Offers screen; without a server image or coupon/redemption field the card uses neutral fallback artwork and read-only action. Expired offers remain hidden, errors have independent retry, account switching removes previous offers, and configured sessions do not substitute demo campaigns. The explicit no-controller presentation preview remains separate. Added fixture regressions and Offers screenshot capture. Pending CI. What's On event offerings still require separate contract mapping.


## What's On and Offers UI candidate

Home What's On now reads published event catalogue offerings via `GET /api/v1/discovery/offerings?category=event`, filters incorrect categories and invalid typed destinations, links each card to the existing protected Offering Detail path, and opens a paginated full list. Authenticated catalogue wishlist saves use the true offering ID and do not fabricate a separate event ID, ticket price, event date, artwork or booking. Where the detail response omits a distinct event resource ID, live ticket availability remains unverified. Loading, empty and retry states stay separate from demo content. Offers cards now follow the November Make export's gradient header, rounded card and expiry typography using actual backend text; no promotional coupon code or discount invented. New event Home and updated Offers PNG fixtures are included in CI. Pending verification.

### Event candidate test results
Run 51344901742 failed on two fixture assertions in all configurations: a stubbed event detail route lacked the AppBar back button required by tester.pageBack; the venue pagination mock expected two requests while the new live event feed correctly added one published event GET. Update only these fixture expectations to preserve typed navigation and exact venue paging plus assert the new event request independently. Shared and Business checks passed. Added the separate all-screen checklist at [FAJIFY_FIGMA_SCREEN_CHECKLIST.md](FAJIFY_FIGMA_SCREEN_CHECKLIST.md).


## Live cart candidate

Configured sessions now route Customer cart, global cart and delivery cart to the same revisioned account-scoped server cart instead of demo-only global/delivery transitions. UI groups real quoted lines by branch, displays server totals, supports quantity and explicit item removal, and confirms atomic branch removal (preserves other branch IDs and unknown quotes). Order controls retain existing server checks and are separately keyed by account and branch. No invented promo/service/delivery charges, no provider activation. New widget checks exercise quantity changes, cancel and confirmed branch removal on fake server transport; 06 real widget PNG capture added to CI. Delivery-specific fulfillment and paid checkout remain unverified. Pending CI.


## Hosted events / My Space candidate

Configured Customer sessions now use owner-scoped `GET /api/v1/customer/events`, detail and explicit `POST /api/v1/customer/events` with the exact HostedEventInput contract: name, description, location, future start/end timestamps and capacity. Form uses the design's Plan a Hangout heading and guest/date/time controls plus backend-required fields. No fake venue reservation, fee, ticket or invitation. Account changes invalidate in-flight results; ambiguous creation is not automatically retried and the user must review My Events. The live My Space route lists hosted/joined event records and routes to real bookings, orders, wishlist and saved plans instead of local counts. New fixture tests cover exact JSON, stale response, invalid input, ambiguous POST and UI submit/detail; screenshot tests capture My Space, create form and date controls without writes. CI pending.


## Real order tracking candidate
Configured order detail opens a protected typed order-tracking destination and reads the current server order status. Figma-inspired summary and progress timeline reflect only documented business transition states (placed, accepted, preparing, ready, fulfilled; cancelled separate). Manual refresh and account guard; do not simulate a rider map, transit, ETA, delivery or paid status. Source API item names and imagery are absent, so show actual product ID suffix and quantity/price. Clear stale inline order details on account switch and keep payment/cancellation controls scoped to selected order. Fixture tests verify typed IDs, status refresh, no timer-based fake advance, cancelled and logout states; actual Flutter screenshot 10. Pending CI.


Hosted-event run 51350994092 passed all functional tests (128 focused/1 skipped both modes; 358/370 full passes with 20/8 skipped, zero test failures). The analyzer reported exactly two curly-brace lint issues in the date/time picker and event detail error guard; corrected without changing behavior. Screenshot and APK steps will run after the corrected analyzer passes.


## Free service reservation / real confirmation candidate
Preserve server-revalidated slot capacity through the typed offering handoff, display the selected date/time and capped guest count, disable extra taps while submitting and guard both cart/reservation continuations against account changes. Free service confirmation now uses the actual confirmed reservation record (server reference and guests) and a Figma-shaped confirmation screen; no simulated paid reservation, QR, fee or success. Unconfirmed/ambiguous response must never show confirmation; same request key used for retry. Explicit guest/name confirmation remains. New fixture tests check typed capacity propagation and confirmed/cancelled screen behavior; screenshot 11. CI pending.


## Real checkout and payment-status candidate
Configured cart now opens typed single-branch Checkout review rather than directly placing an order. Real quote lines/subtotal and explicit Place order use server expected-price contract, pending idempotent retry and account isolation. A successful order response is labelled recorded, not paid. Preparing an intent uses a stable request key, verifies order/amount/currency correlation, and refreshes server payment status; simulated status or unverified timestamps never produce payment success, and no card collection or provider activation is implemented. Fixture tests exercise quote review, order, intent, simulated/non-simulated verified status and sign-out; screenshot 12 captures review without writes. CI pending.


The free confirmation test in run 51355966071 passed its reference/guest/confirmed-state assertions, but the Back to Home callback tap was outside the 800×600 test viewport because the ensure-visible scroll had not painted yet. Corrected the fixture to pump and settle the scroll before tapping both real buttons; callback assertions retained. Also corrected order tracking's sole additional curly-brace lint reported in run 51353007450 (functional matrix 360/372 passes, zero failures). Re-run includes the new real checkout batch.


## Browse Plans candidate
Configured Browse Plans no longer mixes bundled demonstration packages with server listings. Budget filters cover all five design values; real package details open a full-screen selection with included items, guest range, optional date/time, permitted add-ons, and explicit server estimate refresh. Any selection change invalidates the prior quote. The package controller clears on account switch; no booking, payment or capacity claim from a non-binding quote. New widget tests cover guest/add-on selection and quote invalidation/refresh; screenshots 13 and 14.


## Plan For Me recommendation candidate
Configured Plan For Me now uses the chosen time-of-day on the selected calendar date, rejects elapsed time, and asks for an exact number of guests and finite maximum budget only when the design's range/open-ended choice cannot map directly to the backend. The server's recommendation exposes distinct catalogue/business/branch/availability IDs; decode and route the real result to protected Offering Detail for revalidation, never infer an event ID or initiate a reservation. Recommendation cards display server price, date, score and reasons, plus saved-plan navigation; fresh and saved-plan results hide old account data. New tests cover time ranges, typed destination and navigation; fixture screenshots 15–20 capture the actual six questionnaire screens and 21 captures real-format recommendation card. Pending CI.


## Real ticket and QR candidate
Configured My Tickets uses typed paginated owner-scoped server list, source-design Upcoming/Orders/Completed/Cancelled controls, refresh/retry and account isolation. Real detail revalidates the same server page before showing any active QR. Only a currently issued backend opaque credential is encoded locally (qr_flutter 4.1.0, pinned); revoked tickets and stale accounts hide the QR. No fake credential, no log/copy, no claim of paid ticket issuance. New dependency lock is uploaded by the approved CI after resolution and should be committed from that generated artifact. Fixture tests cover exact token, revocation and account switch, screenshots 22/23 use only a dummy QA non-redeemable token. Pending CI.
