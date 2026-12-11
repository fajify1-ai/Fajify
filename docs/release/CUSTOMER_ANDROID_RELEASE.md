# Fajify Customer Android release preparation

Target launch: 31 December 2026. This document records the Android release controls present in this checkout and the remaining company decisions. This is preparation only; it does not authorize publishing.

## Checkout reviewed

The review was performed on `feat/customer-release-preparation` at base commit `8f4d9a419cfa9cdbd8d700403933329320524ed1`. The original workspace was not changed. The customer app currently has namespace and application ID `com.faji.app`, `version: 1.0.0+1`, and a generic Android label `faji_app`. These values, plus the current launcher icon and Flutter launch drawable, need product/brand review. No permanent application ID or version was selected here. Company approval must decide the final ID before a first Play listing; changing the ID later creates a separate Android app.

The release build previously selected the debug signing config. Production signing was not established. The main manifest requests Internet, disables Android backup, declares only the launcher activity exported, and does not opt into cleartext traffic. Debug-only network security configuration is merged from the debug manifest. The profile manifest declares Internet. SDK levels follow the installed Flutter SDK; confirm the resolved min/target/compile SDK against the current Play requirements at final build time. There are no separate customer release-readiness docs in this checkout.

## Signing setup

The Gradle release variant uses a dedicated `production` signing configuration. The release gate checks the Flutter define payload and all four signing inputs, including that the keystore file exists. Debug signing remains the normal debug variant behavior.

An authorized company custodian should create or receive the company-approved upload key outside this repository, enroll the app in Play App Signing, and store the keystore in the approved secrets vault or protected build-agent secret store. The private key must never be checked in or sent in chat. Provide the build agent these environment variables at build time (or equivalent Gradle user properties in `%USERPROFILE%\.gradle\gradle.properties`; never put passwords in this repo):

```powershell
$env:FAJIFY_UPLOAD_STORE_FILE = 'C:\secure\fajify-upload.jks'
$env:FAJIFY_UPLOAD_STORE_PASSWORD = '<retrieve from approved secret store>'
$env:FAJIFY_UPLOAD_KEY_ALIAS = '<approved alias>'
$env:FAJIFY_UPLOAD_KEY_PASSWORD = '<retrieve from approved secret store>'
```

The placeholders above are instructions only; do not paste actual values into shell history or shared logs. Restrict keystore access, keep an independently secured recovery copy, document custody and rotation/recovery, and record the public certificate SHA-256 fingerprint in the company release record. Play App Signing separates the upload key from Google's app-signing key; resetting a lost upload key is a Play Console process. See [Android app signing](https://developer.android.com/studio/publish/app-signing) and [Play App Signing](https://support.google.com/googleplay/android-developer/answer/9842756).

## Build paths and release validation

Run from the repository root in PowerShell, after Flutter/Android SDK installation. Android's `gradlew`, `gradlew.bat`, wrapper JAR and `local.properties` are machine-local/ignored prerequisites and may be absent in a fresh worktree. This worktree has wrapper launchers plus the wrapper JAR from the cached Gradle 9.3.1 distribution; its committed `gradle-wrapper.properties` remains pinned to `gradle-9.3.1-all.zip`. `local.properties` contains only this machine's `sdk.dir` and `flutter.sdk` paths. The release script resolves all paths from `PSScriptRoot`, runs Gradle from the Android project directory, and reports any missing or mismatched prerequisites before invoking a build. It never overwrites existing local properties. The script hashes artifacts, and its validation test task exercises the parser Gradle uses for production:

```powershell
.\scripts\android\customer-mobile-release.ps1 -Artifact development-apk
.\scripts\android\customer-mobile-release.ps1 -Artifact presentation-apk -Demo
.\scripts\android\customer-mobile-release.ps1 -Artifact validation-tests
.\scripts\android\customer-mobile-release.ps1 -Artifact production-apk
.\scripts\android\customer-mobile-release.ps1 -Artifact production-aab
```

Expected outputs:

- Development and presentation APK: `apps/customer_mobile/build/app/outputs/flutter-apk/app-debug.apk`
- Production APK: `apps/customer_mobile/build/app/outputs/flutter-apk/app-release.apk`
- Production AAB: `apps/customer_mobile/build/app/outputs/bundle/release/app-release.aab`

The presentation APK intentionally has the debug application ID/signing identity and may enable the explicitly requested discovery demo. Never distribute it as a production release.

Flutter encodes each `--dart-define` as UTF-8 base64, joins encoded values with commas, and passes that string to Gradle as `-Pdart-defines`. The release validator decodes this actual property. It requires exactly `API_BASE_URL=https://api.fajify.com` and `APP_ENV=production`, rejects malformed entries and duplicate protected keys, and rejects enabled demo, mock-service, or deferred-development-auth flags. Optional boolean flags may be absent or exactly `false`. The check does not trust a separate environment variable or Gradle property as a substitute for Flutter's Dart defines.

The Android Components API selects the `release` variant and wires validation as a dependency of all tasks carrying that variant name, including compile, Flutter asset, package, sign, assemble and bundle tasks. Debug and presentation builds do not depend on the release gate. Direct Gradle release tasks without `dart-defines` fail with a missing-defines validation error. A repeatable Gradle validation task also checks rejected signing inputs and nonexistent keystore paths without creating keys. The PowerShell script only supplies the intended defines and hashes artifacts; Gradle remains the enforcement point for direct Flutter and Gradle invocations.

Flags inspected in the reachable customer and embedded business code: `FAJIFY_DISCOVERY_DEMO`, `APP_ENV`, `USE_MOCK_SERVICES`, and `FAJI_DEFERRED_AUTH_FEATURES_ENABLED`. The discovery code also gates demo use with `kDebugMode`; Gradle enforces the release policy separately. `BusinessConfig.problem` in the embedded business package currently treats only `APP_ENV=development` as configured, so owners must update and verify that integration for `APP_ENV=production` before shipping if it is used by the unified customer UI. `FAJI_RECOVERY_URL` is an HTTPS redirect setting rather than a mock flag. Gradle rejects malformed, duplicate, non-HTTPS and localhost recovery URLs, but its approved production host and the recovery flow need integration-owner review before enabling account recovery. The ongoing UI work still needs an integrated review for fixture inventories, mock repositories, fake booking/payment confirmations, simulated tickets/rides, and debug entry points. These Gradle checks cannot certify code still in another worktree.

Expected rejection cases include absent API defines, empty or insecure/unapproved origins, duplicate API/demo flags, demo or mocks enabled, development `APP_ENV`, malformed base64/UTF-8/key-value data, missing signing values, and a nonexistent keystore. Debug without production credentials and presentation debug with demo enabled remain allowed.

For each release candidate, retain the build log, source commit, Flutter/Gradle/JDK/Android SDK versions, artifact SHA-256, `versionName`, `versionCode`, application ID, and signer SHA-256 certificate fingerprint. Verify APK metadata with Android SDK `apkanalyzer` (`manifest application-id`, `manifest version-name`, `manifest version-code`) and verify signatures with `apksigner verify --verbose --print-certs <apk>`. For an AAB, use `jarsigner -verify -verbose -certs <aab>` and Android SDK `bundletool dump manifest --bundle=<aab> --module=base` (or Play Console artifact explorer) to inspect identity and version. Compare the signing certificate to the authorized upload certificate. AAB signing validation does not mean Play distribution has been verified.

## Production API and demo isolation

The Dart app reads `API_BASE_URL` from a compile-time define; its general default is empty. Gradle validates the actual Flutter-encoded value before release-variant tasks. Cleartext stays disabled in the main manifest; do not add trust-all TLS behavior or weaken platform certificate validation. Shared Dart entry points should continue failing closed if future code bypasses the current API client checks.

The final integrated app must still be audited for demo fixtures, mock repositories, fake booking/payment confirmations, simulated tickets/rides, and debug entry points before release. Repeat on the signed candidate; this checkout cannot certify UI code still being implemented in another worktree.

## Android configuration and security notes

- Main manifest: Internet permission is needed for the API. `allowBackup=false`; sole activity is the exported launcher. No product deep link filters or extra permissions currently appear in the customer main manifest.
- Cleartext: the main manifest has no cleartext opt-in or debug network security resource; keep it that way. Debug-specific trust configuration must remain debug-only.
- Minimum SDK is at least 23 (or higher if Flutter requires); target and compile SDK follow Flutter SDK defaults and must be captured and rechecked for Play policy at candidate time.
- Plugin merged-manifest review is still required after the final dependency set; inspect all permissions, exported components, providers, receivers, services and deep links in the release merged manifest.
- Backup policy is disabled. Revisit only with a documented privacy/security decision that accounts for auth tokens and customer data; do not enable backup by default.
- Application label/icon/splash are not final-brand approved (`faji_app` label and current launcher assets need review). This task intentionally leaves app identity and assets unchanged.

## Google Play and operations checklist

Complete and attach evidence before the 31 December 2026 target:

- Company-owned Play developer account, verified owner/admin access, billing/contact details, developer verification, app ownership, and confirmed package ID.
- Enable Play App Signing; document upload-key custodian, backup/recovery route and tested access. Confirm whether the upload key/certificate is registered.
- Upload to internal testing and exercise install/update, login, discovery, secure storage, navigation and payment/reservation flows with backend test accounts. Use closed testing when required by this account or release plan.
- Confirm production-track access in the actual Console. Google currently requires newly created personal developer accounts (after 13 Nov 2023) to run a closed test with at least 12 opted-in testers for 14 continuous days and then apply for production access; this does not apply universally, including organization accounts. Check the actual account's Console eligibility and policy state. Source: [Google Play testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465).
- Complete store title, short/full description, category, contact details, app icon, phone/tablet screenshots and feature graphic; use approved brand assets and accurate feature claims.
- Publish a public privacy policy URL and terms URL; complete Data safety and ads declarations, target audience, content rating, app access/reviewer credentials, sensitive permissions declarations, and account deletion both in-app and through a web resource where policy requires. Ensure declarations match actual SDK/data flows. Sources: [Prepare app for review](https://support.google.com/googleplay/android-developer/answer/9859455), [account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111).
- Approve customer support contact, release notes, staged rollout percentage and monitoring window. Define pause/rollback decision owner and procedure; Play rollback may require a higher-version corrective release rather than reinstalling an older version.
- Operations owner signs off crash monitoring and error reporting (no SDK added by this task), backend/API availability and alerting, payment reconciliation, incident response, customer support coverage, privacy approval, refund procedures, account deletion operations, and signing key recovery exercise.

Account-specific tester/production requirements, app access rules, and Console eligibility are not assumed. [Play Console app setup](https://support.google.com/googleplay/android-developer/answer/9859454) is the authoritative account workflow.

## Release evidence and go/no-go

Current local verification is constrained by tools installed on the build machine. Before a release candidate, run configuration validation and all artifact metadata/signature/checksum checks above, then perform native-device acceptance on supported Android versions and devices, including upgrade from the previous production version. Keep the production AAB and its evidence in approved artifact storage; do not send it to Play until a separate release authorization.

**No-go** until the company approves application ID, version/build number, brand label/icon/splash, legal text and URLs; authorized signing credentials are configured; API and demo isolation are verified on the fully integrated candidate; native acceptance and backend/payment operations checks pass; required Play Console declarations and access are ready; and the release owner approves rollout and rollback. A successful local build alone is not a production go decision.
