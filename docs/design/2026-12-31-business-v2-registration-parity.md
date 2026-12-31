# Fajify Business V2 — registration UI parity

Reference: [Fajify Business prototype](https://claude.ai/artifact/UgCrge6JMJzr4t2goYHZ1D#welcome). Reviewed 31 December 2026, on the dark and light themes, with the owner view. The reference's center-right screen navigator is inspection tooling, not the application UI. It is absent from this implementation.

Baseline: deployed Business V2 revision `7ccdea45f6a12a6fb6827f10481f5790b9c25fdd`. It still uses the legacy eight-step `BusinessOnboardingScreen` (category, multi-services, scale, contact, business details, evidence, location, review) after the connected registration form. That is not the prototype's sequence or geometry. The connected authentication deliberately requires 12-character passwords and has a confirmation field; the reference shows eight characters and a NIN field. This phase creates the **visual contract and private interactive review**, not a replacement for production registration. No API, database, credentials, legal or commercial contract, deployment, or other product surface is changed.

## Measured design contract

Measurements are CSS pixels, excluding the artifact's external header. At a 1363px reference viewport, setup content is 508px inside a 540px outer width (16px gutters), while the business-purpose and venue-choice pages are 728px within 760px. Auth glass is 620px (578px interior), centered at the top for sign-up and vertically for OTP. On most setup steps progress starts 30px from the top, with 40px circular back, 12px gap and 6px line; title starts at y=92, subtitle at y=126, first control at y=162. Reference shows progress `1/9` through `9/9` with ten-percentage-point increments. Detail headers use 40px back + 20px/700 dark, 600 light inline title. The reference uses Montserrat 400/500/600/700, 1.45 line height, 21px/700 dark, 600 light setup heading, 23px/600 auth heading; labels 11px/400 uppercase (ordinary), 13px/500 (auth); central CTA 15px/600 and 50px tall, 14px dark / pill light. Input 42px / 10px radius ordinary, 51.2px / 999px radius auth. Focus ring red. Setup cards 18px dark, 22px light radius, 18px padding, 12px between adjacent cards. Icons 44px square, 12px radius, 20px red outline. Chips 30px high, 12px type, 5px × 11px padding. Toggle 44×26px.
- Dark: surface #191919, input #111111, chip #141414, border #2b2b2b, primary text #f5f5f5, secondary #a3a3a3, subtle text #e5e5e5, primary #fa3f38, progress #e22b25, accent #ff7069, red icon tint #2b201f, selected tile #1a0e0e, positive #4ade80.
- Light: canvas #f7f7f7, surface/input white, border #ececec (input #e4e4e4), primary #1c1c1e, secondary #737373, selected tile #fff5f4, red #fa3f38, positive background #ecf8f0 / border #bfe6cb. Light CTAs are pills.
- Auth: exact existing bottles asset; vertical overlay black 55%/25%/70%, dark glass rgba(18,18,18,.58), white 14% border, blur 24px and saturate 1.4; light glass white 70%, white 60% border, inputs white 85%. 28px outer radius, 22px × 20px card padding.
- Original prototype venue/food images are mirrored and downsampled with EXIF removed (dining, reserved, pod, dance, plate).

## Screen comparison and corrections

| Reference screen (step) | Existing connected V2 gap | Registration review implementation |
|---|---|---|
| Sign up (1/9) | Confirmation field/12-character validation and no NIN; different arrangement | Exact 620px glass and progress; five fields in order, NIN caption, policy underlines, lock icon, button and Google/Apple arrangement. Real security requirements deliberately remain unchanged in production. |
| Check your phone (2/9) | No registration SMS step | Centered glass, six equal 56px code boxes, focused red edge, Confirm and underlined resend. |
| What do you want to do? (3/9) | Old category + multi-service selection; emoji tiles, eight services | Three 235px/157px tiles desktop, outlined icons, single purpose, category chips in exact order, muted explanation. Takeaway disabled as in reference. |
| Your fees (4/9) | Missing in legacy wizard | Distinct restaurant 30% and ticket 8% reference fee layouts, VAT row and example; actual contract not altered. |
| Your place, reservation (5/9) | Business name/CAC then address much later | Name then address then two original 96px photos and Add photo tile, then Continue. |
| Opening hours | Not in registration wizard | Seven compact rows, three selectors for each open/close time, daily toggles, 30px fields, Save and continue. |
| Tables and seats (6/9) | Absent | Two 78px counter cards; 40px circles; 62px calculated-capacity card. |
| Booking rules (7/9) | Absent | 1/1.5/2/3-hour and 3/10/30-day chips, table fee and four cancellation rows in the reference sequence. |
| Food add-ons (8/9) | Absent | Preorder switch and 76px card; 73px list rows, actual reference Jollof photo, red price and toggles, secondary Add food item, Continue. |
| Do you have your own place? (5/9 ticket path) | Absent | Two 358px ×139px tiles. Yes opens venue details; No jumps directly to payout, matching reference. |
| Your place, tickets (6/9) | Absent | Place name, address, capacity, two original photos and add tile. |
| Where should we pay you? (9/9) | No registration payout step | Bank select, account field, green match example, lock/owner row; sample lookup only, never sent. |
| Verify your business | Legacy unified evidence step, later review summary | Standalone checklist (72–73px rows) with owner ID, CAC, location, bank; status badges; submit. |
| Owner ID | Legacy file picker only | NIN/BVN chips, number, DOB, 120px selfie tile, compact privacy note and CTA. |
| Business registration | Combined with generic details and evidence | CAC yes/not yet, RC/BN, certificate name, 120px certificate status tile, caption. |
| Confirm your location | Legacy address/map workflow separate | Exact address order, 200px styled map, location CTA, 120px storefront card and submit. Owner ID advances directly to CAC, CAC to Location, and the completed location form to In review, matching the observed reference navigation. In review only: no device location or capture. |
| Verification in review | Legacy application status differs | Centered 72px hourglass, 21px/700 title, 275px checklist card, sample dashboard CTA. |
| Which business? | Real authorized selector lacks unpublished aggregate and per-business performance data | Additional direct review screen matches prototype's aggregate card and two rows with fictional amounts; not used as live login selection. |

At 320px the reference's fixed multi-column cards require responsive reflow. The review deliberately wraps cards and text with 12–16px gutters, switches 2/3-choice tiles to vertically stacked rows, and keeps the same order, typography, proportions and colors. The private review has no extra on-page review menu.

## Backend phase (not implemented here)

Reconcile the real Better Auth signup and password policy, verified-phone challenge/resend, NIN/BVN verification and sensitive-data minimization/retention, single-business purpose vs existing draft schema, business category mapping, reservation/calendar capacity and per-guest vs prototype per-table fees, branch creation and schedule persistence, food preorders, ticket organizers with/without fixed venue, verified payout recipient, CAC/selfie/location evidence and status transitions. Verify actual payout/fee/cancellation terms and policy copy before exposing them as contractual terms. External providers, Google/Apple, ID match, real OTP and payouts must remain unavailable until explicitly supported. The review never calls any real provider or API and stores none of the entered values; the live application continues using the existing secure registration workflow until backend integration and regression testing pass.

## Verification
- 18 primary screens in both visual themes at 320, 390, 768 and 1363px: 144/144 Chromium layout checks (heading type and weight, width, and horizontal overflow).
- Observed desktop widths: signup 620×916.1 (reference 620×916.1), OTP glass 620×341.9 (reference about 620×340), goal tile 234.7×157 (reference 235×157), venue option 358×139.1 (reference 358×139), verification checklist 508×293 (reference 508×293), review card 508×275 (reference 508×275).
- Walked email registration using fictional credentials, code input with six-digit paste, terms and privacy dialogs, both restaurant and fixed-venue ticket setup through in-review, no-fixed-venue ticket navigation, opening-hours switch, table counter, booking chips, and menu add/toggle. No production endpoints or real identity records were used.
- Both app typechecks, changed-file ESLint, and 58/58 existing Business unit tests passed. Full Business lint identified two existing unrelated baseline issues in AccountHome.tsx and ReferenceTeam.tsx; not changed in this registration-only pass.
- Site packaging excludes the QA harness; review source is isolated from production. The added Next route is protected by the existing design-review environment gate.
