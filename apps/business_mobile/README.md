# Faji Business Mobile

> **Packaging clarification:** This directory is a current Flutter development module, not a separate Android/iOS app that users must install. The approved delivery target is one Fajify Flutter application with Customer, Business and Ride (Coming Soon) entry points. Consolidation and physical-device acceptance remain implementation tasks. See [unified client experience](../../docs/architecture/UNIFIED_CLIENT_EXPERIENCE.md).

Flutter is native Android/iOS only. Better Auth is the sole provider; registration, login, password recovery, optional MFA and phone verification run inside the app. No external browser or hosted identity service is required.

Verified with **Flutter 3.47.7 / Dart 3.13.5**. The application declares Flutter
>=3.35 / Dart >=3.9; earlier compatible SDKs have not been acceptance-tested.
Dependencies are locked in `pubspec.lock`. Install Android SDK/JDK for Android,
and macOS/Xcode for iOS. Use a device/emulator or Chrome for the interactive demo.

```bash
cd apps/business_mobile
flutter pub get
flutter devices
flutter run -d <device-id> --dart-define-from-file=config/development.json
```

For Chrome use `-d chrome`. The Flutter browser build uses hash routes, for example
`/#/reservations`. Direct protected links return to login first and restore a
validated local destination after successful authentication. Live mode uses
Better Auth and the configured API endpoint. Set `USE_MOCK_SERVICES=true` only
when intentionally running the isolated in-memory sample mode.

Business location search and address detection use the configured Fajify API.
To enable the native pin map, build with `--dart-define=FAJI_NATIVE_MAP_ENABLED=true`
and configure a restricted Maps SDK key for the platform. Supply
`FAJI_ANDROID_MAPS_KEY` to Gradle on Android or `FAJI_IOS_MAPS_KEY` as an Xcode
build setting on iOS. iOS builds using Swift Package Manager should use
`BYPASS_PERMISSION_LOCATION_ALWAYS=1` for foreground-only device location.

For Android/iOS identity integration, create an ignored
`config/development.local.json` and set `USE_MOCK_SERVICES` to
`false`, `API_BASE_URL` to the verified staging API endpoint, and
`ALLOW_LIVE_AUTH_API_ORIGIN` to that endpoint's exact HTTPS origin (scheme,
host, and optional port only). Live authentication fails closed unless the API
endpoint matches this explicit origin allowlist. The committed development
configuration intentionally leaves the allowlist empty. Set `FAJI_RECOVERY_URL`
only to a trusted HTTPS password-recovery page. Run with
`--dart-define-from-file=config/development.local.json`. These settings are
public endpoints, not credentials; never add passwords or secrets to the app or
build defines. Better Auth handles sign-in and identity registration in-app.
Identity registration does not apply for, approve, or grant access to a
merchant account.

`dev.faji.faji_business` is the **provisional development identifier** for Android
and iOS. It is not an approved store identifier. Runners were generated using
Flutter 3.47.7 with Android/iOS/web selected. Launch assets and original geometric
B icons are included; regenerate the development icons using
`python3 scripts/generate_development_icons.py` with Pillow installed. Final brand
artwork and distribution identifiers need product-owner confirmation.

## Demo walkthrough

1. Open the introduction, then login; in sample mode choose **Enter sample merchant session**.
2. Home shows synthetic revenue, table capacity, linked task counts, quick actions,
   a weekly revenue chart and upcoming bookings.
3. Reservations supports calendar month/day selection, all/pending bookings,
   guest capacity and detail pages. The sample clock is Sunday 30 August 2026.
4. Orders supports Active/New/Preparing/Ready/Completed filters and keeps the
   backend Accepted and Cancelled states accessible. Sample Accept → Mark Ready
   → Complete transitions are local and update counts and dashboard summaries.
5. Menu starts with six items. Add/edit an item, enter an exact NGN price and
   toggle availability. Category icons provide a reliable offline image fallback.
6. Services starts with eight capability cards, four active. Confirm/cancel local
   activation previews and check the derived active count. All cards and account
   actions are reachable by scrolling.
7. **View balance** / **Withdraw** open sample earnings. Settings opens profile
   and business setup. The bell opens sample notifications.
8. Reservation and order scan screens have separate contexts. Try `booking-1`
   for guest check-in or `order-1` for recipient verification. `INVALID`, `USED`
   and `FAIL` demonstrate failure cases. Repeating a valid code reports used.
9. Use **Demo controls** for populated/empty/error data, next-write failure, reset
   and logout. The business-name dropdown switches independent synthetic contexts.
10. Log out and verify private data is cleared. Login also includes a wrong-role
    demo to check the access-denied route.

All financial amounts, approvals, scans and service activations are previews.
Sample business workflows do not call live merchant or payment APIs. Live
identity mode does not make sample records authoritative. No camera permissions or durable business
writes are implemented. Logout and reset restore fixtures. In embedded mode,
customer switching clears the merchant demo session and returns
to the main role-selection screen. The standalone runner retains an explanatory
handoff. See [main-app integration](../../docs/engineering/BUSINESS_MAIN_APP_INTEGRATION.md).

## Configuration

`config/development.json` contains the API endpoint but intentionally has no
live-auth origin allowlist, so it fails closed. An optional
`config/development.local.json` is ignored. Build definitions are visible in the
compiled app and must never contain credentials.

| Define | Setting |
| --- | --- |
| `APP_ENV` | `development` or `production` |
| `USE_MOCK_SERVICES` | `true` for offline sample mode; `false` for Better Auth |
| `API_BASE_URL` | HTTPS API endpoint, including `/api/v1` |
| `ALLOW_LIVE_AUTH_API_ORIGIN` | Exact approved HTTPS API origin; loopback HTTP is allowed only for local development |

Live configuration requires a safe HTTPS API endpoint whose origin matches the
explicit allowlist and fails closed if either is absent or mismatched. Better
Auth opaque session tokens use platform secure storage. New and restored
sessions are validated through `/api/v1/auth/me`. A Business account can open
the dashboard without a membership or completed verification. The server checks
active membership, approval state and role for business-scoped operations. Access is revalidated by the API, and an API `401`
clears the local session.

## Production builds

Use the checked-in `config/production.json` from `apps/business_mobile`.
It disables sample services and pins both the REST endpoint
(`https://api.fajify.com/api/v1`) and the Better Auth origin
(`https://api.fajify.com`). A production build rejects mismatched values.

```bash
flutter build appbundle --release --dart-define-from-file=config/production.json
flutter build ipa --release --dart-define-from-file=config/production.json
```

Android requires the Business upload keystore for `dev.faji.faji_business`.
Configure `storeFile`, `storePassword`, `keyAlias` and `keyPassword` in the
ignored `android/key.properties` through the approved signing environment.
iOS requires macOS with Xcode, an authorized Apple Developer team and
distribution signing for `dev.faji.fajiBusiness`. Keep credentials and
private signing material outside the repository.

## Live Business operations (M3-P3)

With live configuration, the app uses the authenticated Business API for
branches and branch selection, the catalogue (products, services, packages and
events), availability slots, reservations and their permitted status changes,
orders and their server-validated lifecycle, branch hours, event configuration,
package components, owner-managed staff grants, and operational overview
counts. The live dashboard's fulfilled-order total is explicitly not payment
settlement or withdrawable revenue. Customer identities are not displayed in
the list UI.

Branch operations are available from the dashboard. Business owners can
configure staff grants from branch operations; identities must already exist,
and the server verifies scope and role on every call. Managers can manage
branches and operational configuration but cannot grant staff access. Staff
actions remain restricted to server-authorized branch scopes. Branch hours use
the server contract's weekday numbering (Sunday `0` through Saturday `6`) and
minutes from midnight in the branch timezone.

Sample mode remains deterministic and local. Earnings, profile/setup previews,
QR scan previews and synthetic metrics are not live financial, identity,
admission or fulfillment operations; QR routes explain that live verification
is not available instead of simulating success. The client never connects
directly to PostgreSQL and does not replace server-side authorization or
business validation. Event/package writes and live authentication require the
configured Better Auth API. Physical Android acceptance still requires an
approved API environment and a device; this README does not claim that
live-device acceptance has run.

## Customer workflow integration (M4-P3)

The branch-scoped reservation and order inboxes consume the approved merchant
operations endpoints. Reservation details show the submitted guest name when
the server provides it; customer identity subjects are never shown. Reservation
capacity is read from the selected branch's availability records rather than
estimated from a fixed UI value. Order status, total and placement time come
from the server, and permitted status changes are submitted to the server before
the inbox refreshes. Conflicts, expired sessions and network errors remain
visible and can be retried.

The app renders order lines only when a merchant-authorized order response
includes `items`, `order_lines`, or `lines`; it never fabricates private customer
line data. When the contract omits line details, the order detail screen shows
an explicit unavailable-state message instead.

The current merchant order contract does not include approved cancellation
reasons, commission amounts/rates, net earnings, or settlement details. Order
cancellation uses the existing server-validated status transition; it does not
initiate a refund. Live QR recipient verification is not exposed by the Business
API, so scan outcomes remain restricted to clearly labelled demo simulations.

## Code boundaries

- `lib/faji_business.dart`: public host-app entry point.
- `lib/app/`: router, embedded host mode, guarded merchant shell and responsive navigation.
- `lib/core/`: configuration, UI models, session/data controller, repository and
  identity interfaces, deterministic mocks.
- `lib/features/`: dashboard, reservations, orders, catalogue, branch operations,
  staff management and account UI.
- `lib/shared/business_ui.dart`: Business-local component adapter pending D2's
  reviewed shared Flutter exports. The main customer app now consumes the public Business entry point under the
  product-owner-approved integration; Business does not import customer internals.
- `assets/fonts/`: bundled Roboto Regular/Medium/Bold plus its license, providing
  consistent offline typography. Material icon assets come from Flutter.
- `test/`: controller and widget behavior, including races, guards, write failures,
  context isolation, forms, responsive widths and enlarged system text.
- `integration_test/`: opt-in device/browser walkthrough.
- `scripts/render_review_test.dart`: opt-in labelled visual review renders.

`BetterAuthIdentityService` uses the shared in-app Better Auth client for
registration, sign-in, session restoration, membership validation and logout.
`BusinessApiClient` sends authenticated versioned API requests and parses server
responses into UI models. `MockBusinessRepository` remains the explicit sample
mode adapter; live screens use the Business API repository.

## Verification

From the repository root:

```bash
bash tooling/verify-d3a-m1.sh
# On a machine with the Android toolchain:
bash tooling/verify-d3a-m1.sh --android
# On macOS/Xcode:
bash tooling/verify-d3a-m1.sh --ios
# Add an interactive integration target when available:
bash tooling/verify-d3a-m1.sh --device <device-id>
```

The default script runs dependency resolution, format checks, analysis, all
controller/widget tests, the web build, workspace structure and whitespace checks.
Optional requested gates fail rather than being silently skipped. Web integration
may require a configured browser driver; the device smoke file is also usable on
Android/iOS. See [acceptance evidence](../../docs/engineering/DEVELOPER_3A_M1_ACCEPTANCE.md)
for what has actually run and the remaining platform/browser gates.

Generate visual review PNGs separately with
`flutter test scripts/render_review_test.dart`. These renders are checked in under
`docs/design/business-m1/implementation/` and labelled as widget renders.

## Troubleshooting

- Run commands inside this app; the imported customer workspace has its own
  dependencies and SDK requirements.
- If the app reports configuration errors, use the committed development example.
- An Android SDK, accepted SDK licenses and a compatible JDK are needed for APK
  builds; `flutter doctor -v` identifies missing prerequisites.
- iOS cannot be built or signed from Linux.
- Error data intentionally fails until Retry sample data or a populated scenario
  is selected. A failed write leaves displayed data unchanged and can be retried.
- In container-based automated verification, `CI=true` skips Flutter's cloud
  metadata environment probe. `FLUTTER_SUPPRESS_ANALYTICS=true` disables analytics.
  Some restricted filesystems need `TAR_OPTIONS=--no-same-owner` during SDK setup.

[Execution guide](../../docs/engineering/DEVELOPER_3A_M1_BUSINESS_GUIDE.md) ·
[Original screenshot index](../../docs/design/business-m1/README.md)

## Current integration status — 7 December 2026

- Backend PR [#53](https://github.com/fajify1-ai/Fajify/pull/53) and follow-up
  PR [#54](https://github.com/fajify1-ai/Fajify/pull/54) are merged. Current
  `main` baseline: `b7135231c9b6cb484e829a1029b0346616c854c8`.
- The Business Mobile integration is on
  `feat/business-mobile-clean-integration`; draft technical-review PR
  [#55](https://github.com/fajify1-ai/Fajify/pull/55) is open. It includes the
  shared Better Auth response handling and the current `/api/v1/auth/me`
  membership/KYC contract from `main`.
- Verified on the integrated branch with Flutter 3.47.7 / Dart 3.13.5:
  `flutter pub get`, `flutter analyze --no-pub` (zero issues), and
  `flutter test --no-pub --reporter expanded
  --dart-define=USE_MOCK_SERVICES=true` (70 tests passed).
- Draft PR #55 GitHub CI `node` job passed on the current PR head.
- Backend disposable database regression previously passed 25/25. No database
  migrations are introduced by the Business Mobile PR.
- Private HTTPS integration and physical Android/iOS acceptance remain
  outstanding. Automated checks are not device acceptance. The original
  blocked merchant account remains unconfirmed.
- Remaining work: technical review of PR #55, then perform authorized device
  acceptance against an approved test environment. No private environment or
  production deployment is claimed.

### Resume from a fresh clone

```bash
git clone https://github.com/fajify1-ai/Fajify.git
cd Fajify
git fetch origin
git switch --track origin/feat/business-mobile-clean-integration
cd apps/business_mobile
flutter pub get
flutter analyze --no-pub
flutter test --no-pub --reporter expanded --dart-define=USE_MOCK_SERVICES=true
```

Keep local API configuration and credentials out of Git. Physical-device checks
require an authorized Android/iOS device and an approved private HTTPS API.
