# Fajify — Figma → Flutter screen acceptance checklist

Source inventory: November Figma Make export (`src/App.tsx`, `src/screens`), compared with the Customer Flutter source as of 23 Dec 2026. The published current authenticated prototype has not yet been visually verified. This is the initial checklist, not a completion certificate.

**31 exported screen files:** 24 Customer routes, one shared portal, two Ride mode screens, two routed Business screens, two unrouted source files. There are also Flutter-auth/booking/profile screens beyond this export. The user's primary assignment is Customer Mobile; Business-only work is tracked for scope rather than independently rewriting another contributor's product.

**Finish rule:** per screen, confirm its route is reachable from the real app, visually compare with original/current Figma at phone size, exercise each control including errors/empty/loading states, verify supported backend behavior with server-contract tests, add a real Flutter screenshot, and test on Android. Only then tick the final box. No fake success or unapproved payments; list unsupported backend requirements explicitly. All final boxes are initially open.

| Done | Design file / route | Flutter counterpart identified | Backend and acceptance remainder |
|---|---|---|---|
| ☐ | PortalSelectScreen | RoleSelectionScreen | Shared role choice, account access boundaries; compare current portal screen. |
| ☐ | OnboardingScreen | OnboardingScreen; UserAuthScreen | Walk onboarding, registration/sign-in, session restore. Fixture sign-in evidence already captured. |
| ☐ | HomeScreen | UserHomeScreen | Venue data/cover, notifications, offers tests passed; event listing candidate testing; category/filter/query, real device Home load and images. |
| ☐ | RestaurantScreen | VenueDetailScreen + OfferingDetailScreen | Public catalogue, hours, reviews, cover and details; live reservation CTA now selects server service listings, and menu search uses actual branch-scoped queries. |
| ☐ | DeliveryRestaurantScreen | DeliveryRestaurantScreen; offering detail/handoff | Live product menu uses branch-scoped search and typed offerings to actual cart; delivery only if merchant flag confirms. Preview-only branded restaurant stays separate. |
| ☐ | CartScreen | CartScreen; CustomerCartScreen | Server-backed grouping, quantity/removal and atomic branch clear passed full CI (353–365 per mode). Atomic revision-based order endpoint candidate consumes only selected branch; no cart clearing on uncertain response. |
| ☐ | GlobalCartScreen | GlobalCartScreen; CustomerCartScreen | Configured route uses grouped server cart; full CI passed. |
| ☐ | DeliveryCartScreen | DeliveryCartScreen; CustomerCartScreen | Configured route uses server cart totals; full CI passed. Real cart quote merchant-delivery flag and explicit address candidate added; no unverified courier/provider or fee. |
| ☐ | CheckoutScreen | CheckoutScreen; CustomerSelectionHandoffScreen | Live branch quote, explicit order creation, intent/status verification passed full CI; candidate merchant delivery address and atomic cart checkout; paid provider still blocked. |
| ☐ | ReservationScreen | ReservationScreen; BookingReservationScreen; selection handoff | Candidate live slot capacity/guest controls, selected date/time, account and double-submit guards. No fabricated paid reservation; full CI passed. |
| ☐ | TransportationScreen | TransportationPrototypeScreen | Candidate first-party standard ride quote/create/history with exact coordinates and stable idempotency key. Linked from confirmed reservations, My Space and Profile. Real Uber/Bolt provider, map address search, ETA and operational readiness not verified; no fabricated price or ride. |
| ☐ | CreateEventScreen | CustomerCreateEventScreen | Candidate account-scoped hosted event form and server-confirmed private hangout. No venue reservation/payment; full CI passed. |
| ☐ | ConfirmationScreen | ConfirmationScreen; BookingConfirmationScreen | Candidate confirmed-only backend free-reservation reference screen with server guest count; no fabricated ticket/payment; full CI passed. |
| ☐ | EventDetailScreen | CustomerDemoEventDetailScreen; OfferingDetailScreen | Verified backend joins ticket inventory by catalogue ID. Candidate loads real availability, revalidates capacity before review; payment and ticket issuance remain disabled. |
| ☐ | WishlistScreen | WishlistScreen | Authenticated offering wishlist; corrected server-minor-unit currency formatting, false error banner, and pagination. Saved-item open/remove remains account scoped. |
| ☐ | MyTicketsScreen | CustomerTicketsScreen; MyTicketsScreen | Candidate actual paginated owner-scoped ticket list, source-design tabs, detail refresh and local QR encoding of server-only token. No fake ticket; CI pending. |
| ☐ | NotificationsScreen | CustomerNotificationsScreen | Bulk read and group/timestamp fixtures verified; actual notification navigation and visual/device acceptance. |
| ☐ | OffersScreen | CustomerPromotionsScreen | Live API list, Home link and gradient card styling tests green; no fabricated coupon/redemption. |
| ☐ | InviteFriendsScreen | InviteFriendsPrototypeScreen | Candidate live layout uses original two decorative photos; no invented referral code or reward. Candidate real private event invitations: host creation, copy, preview and explicit acceptance only; no purchase/booking. |
| ☐ | HelpScreen | CustomerSupportScreen | Candidate Figma-like topic cards, search and support gradient with real case/message/closure and pagination, account-switch guards. CI pending. |
| ☐ | SettingsScreen | SettingsPrototypeScreen | Candidate production Settings layout keeps unsupported preferences disabled; Account Security and Help navigate to actual routes. |
| ☐ | ProfileScreen | ProfileScreen; CustomerProfileContent | Candidate member badge and activity strip; real account read/edit, bookings/events links, no fabricated counters. Pending account CI. |
| ☐ | PlanForMeScreen | PlanForMeStepOneScreen; PlanResultsScreen | Candidate six-step fixture captures, exact live date/time window and explicit counts/caps, backend recommendation detail navigation with real IDs. Fixed screenshot-detected light-theme contrast and missing emoji glyphs using readable bundled icons; corrected capture pending. Saved Plans candidate adds typed pagination, current server revision edits, preserves location/geo filters and archives only after confirmation; CI pending. |
| ☐ | BrowsePlansScreen | CustomerBrowsePlansScreen | Candidate full package details and guest/date/add-on quote controls; matches backend non-binding estimate. Real budget filter expanded, demo separated; two actual fixture screenshots delivered; full CI passed 368–380 in four modes. |
| ☐ | OrderTrackingScreen | OrderTrackingScreen; CustomerOrdersScreen | Candidate actual status timeline linked from real order detail; manual refresh and account guard. No fabricated location/ETA; full CI passed. |
| ☐ | FajiRideScreen | FajiRidePrototypeScreen | Ride role/presentation; live Ride contract/owner scope not established. |
| ☐ | RideOnboardingScreen | RideOnboardingPrototypeScreen; ride role login | Check role onboarding and provider contract; do not activate unapproved service. |
| — | BusinessOnboardingScreen | Business Mobile (separate collaborator-owned product) | Inventory and shared Customer entry smoke checks only; do not redesign Business without scope. |
| — | VendorDashboardScreen | Business Mobile dashboard | Separate Business module; shared regression tests green. |
| — | VendorOnboardingScreen | Export file, not routed in App.tsx | Determine whether current published design requires it; not count as missing Customer page by default. |
| — | DashboardScreen | Unrouted in export | Determine whether current published design requires it; do not invent new navigation. |

## Additional real-app screens and modal states
- ☐ Splash / actual Customer sign-in / register / forgotten password / account-security / recovery and validation.
- ☐ My Space (Flutter extra): candidate live owner-scoped event list/detail and create form, links to real bookings/orders/wishlist/plans; no fabricated totals.
- ☐ Bookings / orders / saved plans / offering selection handoff / booking details: verify server data and navigation in addition to Figma route names.
- ☐ All modal and sub-screen states: Home filters, menu selections, availability, date/time selection, add payment card (provider-gated), QR detail, profile edit, support cases, preference pickers, legal documents, back/navigation, accessible error states.

## Existing test evidence (not full visual sign-off)
- 3dcc5a4: full Customer matrix 349/361 passed, zero failures; Core 22, Business 184; APK and real fixture images for sign-in/Home/notifications.
- 622e42a: full Customer matrix 351/363 passed, zero failures; real offer API Home linkage and Offers widget fixture.
- 5ae288d: What's On catalogue and Offers styling full matrix 352/364 passed, zero failures; fixture evidence delivered.
- 48c8942: server grouped cart integration full matrix 353/365 passed, zero failures; Cart screenshot and APK delivered.
- 8e364345: checkout/reservation/event/tracking customer matrix 364/376 passed; analyzer clean, screenshot fixtures and APK delivered.
- f361788: full 368/380 passed per mode (26/14 skipped), analyzer clean; actual Browse Plans detail/estimate captures delivered, questionnaire contrast fixed next.
- 5acebff: exactly one Saved Plans test source failed to compile in all four modes; 371/383 other tests passed. Corrected parenthesis, generated authentic dependency lock committed.
- ba749a3: 173 focused passes and one skipped, one Help fixture hit-test missed offscreen row; corrected scroll/settle preserving reply/closure assertions.
- b338ce6: atomic revision-based cart checkout and merchant-supported delivery address candidate; fresh CI pending.
- Android physical test outstanding. User-provided latest published Figma source is the final visual authority, not an old export.


## Original artwork inventory
96 of 104 distinct photo references in the November source match bundled Flutter photos; all 18 Home photo references match. Missing Customer URLs (five) return HTTP 404: photo-1535400255456-984e5f9c61fe, photo-1587138739292-b2c0f2a4e1f6, photo-1619740455993-9d9f9e6bf6a0, photo-1619531038896-5e0e29e52d64, photo-1517517883105-97f843e384ac. Three other unavailable references are Vendor-only. The export also includes image imports used as screenshot design references, not necessarily original independent assets. Use bundled art where appropriate; live catalogue imagery must reflect actual server-published merchant media.


## Screen-by-screen evidence index (not pixel-match or device sign-off)

Capture filenames use numbered real Flutter widget fixtures. Old screenshots are not proof of a later revision. Publication requires the candidate CI screenshot stage to pass and images to be inspected.

| Screen | Actual capture numbers | Current limitation |
|---|---|---|
| Portal, onboarding, sign-in | 38, 37, 01, 40–41 | Role sign-in and approved account-provider behavior; physical device pending. |
| Home & What's On | 02, 05 | Server-published listings only; explicit Home demo art is not live catalogue proof. |
| Venue, delivery menu | 35, 39 | Real branch/catalogue queries; delivery eligibility is verified at checkout. |
| Cart, global cart, delivery cart | 06, 33 | Grouped server cart; merchant delivery address only. |
| Reservation and confirmation | 11 | Confirmed free-service record only; paid provider blocked. |
| Checkout | 12, 33 | Single venue summary, address eligibility and atomic cart revision write. |
| Transport | 32 | First-party server fare; no map/third-party provider or guaranteed ETA. |
| Create Event, My Space | 07–09, 28–29 | Host event and one-use invitation; no copied referral code or merchant reservation. |
| Event Detail | 34 | Catalogue inventory verified; payment/ticket issuing blocked. |
| Wishlist | 36 | Saved published offering only, account-scoped. |
| My Tickets | 22–23 | Server-issued QR only; capture dummy non-redeemable credential. |
| Notifications & Offers | 03–04 | Real account-specific server data; fixtures do not prove real notifications. |
| Invite Friends | 26, 28–29 | Source art, private attendance link, no referral reward service. |
| Help & Support | 30–31 | Real request/message/closure; no promised response time. |
| Settings & Profile | 25, 24 | Enabled account controls only, unverified preferences disabled and totals blank. |
| Plan For Me | 15–21 | Six-step flow and actual server recommendations; revised contrast/icons. |
| Browse Plans | 13–14 | Non-binding package quote, no package checkout. |
| Order Tracking | 10 | Real server status only; no fake courier map. |
| Saved Plans | 27 | Revisioned edit/archive and owner-scoped pages. |

Driver onboarding/dashboard belong to the distinct Ride role, do not authorize sensitive driver-data collection using a Customer credential. Business screens remain separate collaborator scope.
