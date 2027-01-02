# Fajify Customer Phase 2 — review handoff

**Updated:** 2 January 2027, 08:52 WAT | **Scope:** Flutter and Next.js customer, milestones 2–8.
**Decision:** Ready for continued QA/reviewer testing, **not yet fully accepted or production-ready**. This is a record of frontend delivery and verified evidence, not a claim of provider integration or device acceptance.

## Review links and test evidence

- Mobile: [QA branch](https://github.com/fajify1-ai/Fajify/tree/faith/customer-mobile-qa-20261223), [PR #78](https://github.com/fajify1-ai/Fajify/pull/78). Consolidated UI commit `b652fad`, MFA/plan/QR fixture follow-up `0f979cd`, consent-only booking/ride association `4341708`, and optional authenticator setup/security and approved fixture baseline `419d11b`, followed by M5/M7/M8 integrated update. No merge to main or deployment.
- Web: [separate customer review branch](https://github.com/fajify1-ai/Fajify/tree/faith/customer-web-m5-verified-payments-20270102), last application change `d11c96e299c13c2e81da2c7ea8a23154a073a238`, based on independent web architecture at `ce3bfdb`. No main changes.
- Mobile exact `0f979cd` tree: Flutter analyzer clean, 417 normal-mode passes (56 expected skips), 445 Figma-review passes (28 expected skips), zero failures. Incremental `4341708`: 38 focused booking/ride/activity tests passed (1 expected skip), clean analyzer before integration; optional authenticator enrollment and security: 89 auth tests passed and clean analyzer. Final integrated M5/M7/M8/MFA application source tree: analyzer clean; 443 normal-mode tests (56 expected skips), 471 Figma-review tests (28 expected skips), zero failures. Latest remote CI and device acceptance remain pending.
- [CI evidence for 0f979cd](https://github.com/fajify1-ai/Fajify/actions/runs/53265767380): corrected screenshot and Figma journey checks succeeded. All 48 numbered base fixture screenshots, including #23 QA-only server-format QR, were captured. Additional design captures are fixture evidence, not individually accepted physical screens. All remote jobs passed, including debug APK ([artifact](https://github.com/fajify1-ai/Fajify/actions/runs/53265767380/artifacts/18452523221)) and full customer test matrix. This APK is an earlier matching-SHA build, not the newest M5/M7/M8 update.
- [CI for 4341708](https://github.com/fajify1-ai/Fajify/actions/runs/53265952535) and [CI for 419d11b](https://github.com/fajify1-ai/Fajify/actions/runs/53267272012): newer checks pending at preparation; use the latest branch head for final acceptance.
- Web final source tree: 54/54 automated tests passed; TypeScript, lint and production build passed. Mocked browser checks prepared/syntax-checked but browser execution unavailable; do not count this as physical browser acceptance.

## Milestone acceptance matrix

| Milestone | Implemented/frontend evidence | Remaining acceptance or dependency |
|---|---|---|
| M2 Authentication | Better Auth registration, sign-in, protected routes, profile/session and logout; server-requested optional TOTP or backup-code challenge, Customer-only setup/verify/disable/backup replacement with session/step-up checks and lifecycle redaction; isolated auth regression 89 passed. | Real email verification/reset and SMS delivery depend on approved provider/configuration; test expiry, revocation, recovery and optional enrollment/step-up on authorized test accounts and physical devices; native tests do not establish live provider acceptance. |
| M3 Merchant discovery | Figma discovery cards, search, categories, promotions, media; real venue catalogue/price/availability and compact merchant info disclosure for summary, contact, address and hours, rather than duplicate bottom sections. | Full live merchant catalogue, accessibility and responsive acceptance on both platforms; validate customer-visible details with approved real test merchants. |
| M4 Booking and ordering | Search/unavailable states, restaurant/venue navigation, cart, reservations, delivery/menu and order tracking/history; QA paths tested. | Live signed-in free reservation/order, slot conflicts, server totals and idempotency/offline/reconnect on authorized test data; no fabricated orders. |
| M5 Checkout and tickets | Order-linked intent recovery and stable retry, matching server intent/amount/currency/verification timestamp and receipt mode before live paid confirmation; order itemization from server records, only current issued ticket QR; synthetic reservation QR removed; simulated/test mode distinctly labelled. | Approved staging gateway initiation/secure return/deep links, tampered/expired/abandoned payments, cross-user tests; provider activation owned by Phase 1/operations. |
| M6 Planning | Six-step Plan For Me, Browse Plans, under-₦100,000 filter, actual backend-ranked live results; paid service/package exact plan revision/slot/guests/expected total hold with explicit review and retry key. | Hold is not payment or confirmation. Free/event exact plan revision/slot guarantee unavailable in existing contracts; mobile does not silently substitute; web free exact slot/zero price checked but not atomically bound to plan revision, event review links explicitly to current offering. Validate actual provider-backed holds, feedback/edit/eligibility/reconnect behavior. |
| M7 Rides | Mobile quote, request/history, owner-checked details, timeline, explicit cancellation, bounded foreground reconnect and fresh consented GPS only; web full QA pickup/drop-off, server quote/expiry, stable retry, paged owned history/detail/cancel and reconnect behind explicit default-off server flag. | Web production remains Coming Soon by default; QA entry requires server-side FAJI_CUSTOMER_RIDE_QA=1 in approved non-production only. Reviewed BFF route scope and product/owner sign-off needed for exact live detail/timeline/SSE. No invented fares, driver identity or ETA. Real provider and device GPS/permissions/stale updates/reconnect acceptance outstanding. |
| M8 Integration | Native link existing owned booking to existing owned ride with explicit consent and safe unlink; unified My Activity with booking/order/paid-hold/ride records and partial-error retry, verified payment receipt mode; exact owned notification destinations and contextual booking/order support; web case history/reply/closure, notification filter/paging/read-all and actionable owner-scoped order/reservation/support routes. | End-to-end cross-domain provider test, order-to-delivery orchestration contract not established, web booking-ride BFF route excluded, global historical payment listing and ride-specific support context need reviewed owning contracts. Test session expiry/restart/delayed/partial failures and idempotency in staging. |

## API register (all `/api/v1` unless noted)

Live UI is allowed to read/write only the owning approved contract; fixtures remain explicitly debug/review. These are route families; consult the reviewed OpenAPI for current DTOs, scopes and all optional fields. No provider or real transactions were performed for this handoff.

| Area | Routes / boundary |
|---|---|
| Authentication | Better Auth `/api/auth` registration/sign-in/session plus TOTP `two-factor/verify-totp` and backup-code `two-factor/verify-backup-code` only on server challenge; `/api/v1/auth/me` verifies Customer identity. Recovery/verification delivery configuration remains operator-gated. |
| Discovery | GET `/discovery/venues/{id}`, `/discovery/offerings/{id}`, `/discovery/offerings/{id}/availability`, `/discovery/plans` and current public search queries. Public merchant data only. |
| Booking/order | Customer reservations and orders, current availability, cancellation, cart and cart-revision submission endpoints. Server owns slot/price/status. |
| Payment/ticket | `/customer/paid-holds`, ticket quote, `/customer/payments/{id}`, checkout and receipt, `/customer/tickets`. Never infer paid from submission alone; verified response plus correct ID required. |
| Planning | `/plans`, `/{id}`, `/{id}/recommendations`, archive, revision edit and feedback contracts, `/{id}/booking-holds`; public `/discovery/plans/{id}/quote`. Paid hold submits revision, availability ID, expected minor amount, guest name and request key. |
| Ride | `/customer/rides/quotes`, rides list/create/detail/cancellation/payment-intent; `/rides/{id}/timeline` and events SSE only where approved/allowlisted. Provider and dispatch stay backend-owned. |
| Cross-domain | `/customer/integrations/booking-rides` GET/POST, `/{id}/unlink` PUT with explicit consent on link; association neither books nor cancels a ride. Do not infer order-to-delivery provider contract. |
| Support/notifications | `/customer/support` list/create/detail/messages/closure, `/customer/support-notifications`, `/customer/notifications` all/unread/read plus read/read-all/unread count. Context links only to verified owned reservations/orders; no invented ride-support or movie/promo push contract. |

## Customer screen inventory / acceptance checklist

The original 50-check QA list remains the source for device acceptance. Prior manual acceptance confirmed #1–5 (role/splash, onboarding, sign-in/register/session, home, search/categories). Remaining UI rows have code and/or fixture checks, not blanket user acceptance.

- #6–14: venue details, delivery menu, cart, global cart, delivery cart, checkout, reservations, booking confirmation, transportation.
- #15–23: create event, event detail, My Space, wishlist, My Tickets/QR, notifications, offers/promotions, invite friends, support.
- #24–31: settings, profile, Plan For Me, Browse Plans, saved plans, orders/tracking, bookings, account security/recovery.
- #32–40: prototype alignment and screen journeys, forms/validation, loading/empty/error, account isolation, responsiveness, accessibility/touch targets, poor network and real signed-in flows. Final real-data acceptance pending.
- #41–43: approved payment/issued ticket, fulfillment/ride providers, referral/recovery/preferences. Operator/contract and acceptance dependencies noted above.
- #44–50: final APK/screenshots, physical Android, iPhone if applicable, remaining confirmed UI fixes, full test matrix, known blocker register, reviewed PR/merge. CI is underway; no production release or merge approval claimed.

## Design protection and next steps

The QA workflow includes theme/typography/curves tests, Figma journeys, 48 numbered screenshots and a deliberate reviewed stable-pixel baseline. Five previously accepted auth/onboarding/role fixtures matched byte-for-byte across pinned CI runs 53264583385 and 53265767380 and were visually inspected. Those five deterministic fixture hashes are recorded in `test/visual/approved-ui-baseline.json`; dynamic/mock content and human/device acceptance remain separate. Legitimate changes require before/after evidence and a reviewed baseline update. Do not commit passwords or lock maintainers out. The repository owner must enable required status checks and design review on the appropriate branch/ruleset for enforcement.

1. Wait for final matching-SHA GitHub QA APK, fixture and CI results; do not use an old APK to judge the new code.
2. Test physical Android (and iOS/browser where in scope) with authorized staging test accounts; verify key booking/order/ticket/ride/support journeys and poor-network/permission behavior. Record failures and screenshots without private customer records.
3. Request the team's approved gateway/ride/delivery staging and shared ride/web-route handoffs; resolve the explicit unavailable contracts. Confirm whether web ride is permitted to mount and complete related customer-side acceptance with backend owners.
4. Review the complete PR range (including four pre-existing Business Mobile paths), review the separate web branch, attach evidence and obtain actual reviewer approval. No force push, main merge or production deployment as part of this frontend delivery.
