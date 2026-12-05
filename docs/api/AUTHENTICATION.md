# Fajify authentication integration

Mobile clients use `https://api.fajify.com`. The unified web app at `https://preview.fajify.com` uses its own same-origin `/api/auth/*` proxy and protected application routes. Admin Web uses its separately configured origin and proxy. Local validation used the same NestJS and Better Auth code with migrated PostgreSQL 16/PostGIS. The public deployment still needs acceptance against the revision running on Wilberry.

| Account type | Sign-in audience | Supported clients | Initial application role |
| --- | --- | --- | --- |
| Customer | `customer` | Customer Web and Mobile | `customer` |
| Business | `business` | Business Web and Mobile | `merchant` |
| Admin | `admin` | Admin Web | `platform-admin` through operator provisioning |

An email identifies one account across all three types. Both clients for a type use the same credentials. The server decides the role from the account type. Account type is immutable through registration retries and profile updates. Admin operations require their own scopes and verified Admin sign-in. Admin sessions cannot assume Customer or Business identities. A pending Business account can sign in, submit onboarding and access its own workspace. Activities such as publishing or granting staff access still require Business approval.

## Registration and login

Send `Content-Type: application/json` for writes and `X-Faji-Auth-Audience` with the exact value in the table. Native HTTP clients send bearer credentials on authenticated calls. Web clients use same-origin requests and the browser's `Origin` header for writes. A client that sends cookies or browser fetch metadata must send a trusted origin. Keep approved origins in the server's configured allowlist.

`POST /api/auth/sign-up/email` accepts the following JSON for Customer. For Business, set both the audience and `accountType` to `business`. The required fields are `name`, `email`, `password`, `accountType` and `termsAccepted: true`. Use a fresh valid email and a password of 12 to 128 characters. Optional profile fields are `username`, `registrationPhone` (E.164), `dateOfBirth` (ISO date) and `homeAddress`. The legacy `phoneNumber` input is accepted as an unverified profile phone. Public Admin registration returns 400.

```json
{
  "name": "Integration Test",
  "email": "<unused-test-email>",
  "password": "<unique-test-password>",
  "accountType": "customer",
  "termsAccepted": true
}
```

`POST /api/auth/sign-in/email` accepts `{"email":"<account-email>","password":"<password>"}`. A missing, unknown or mismatched audience fails authentication. The supplied audience must match the stored account type. Admin accounts use this endpoint with the `admin` audience and complete any enrolled second factor. Follow an MFA response with `POST /api/auth/two-factor/verify-totp` using `{"code":"<current-code>","trustDevice":false}` and the same browser cookie context. An enrolled recovery code uses `/api/auth/two-factor/verify-backup-code`. Only persist a session after the factor succeeds.

| Successful operation | HTTP | JSON |
| --- | --- | --- |
| Registration | 200 | `{token, user}` |
| Password login | 200 | `{redirect, token, user}`, with optional `url` for a configured callback |
| Login needs existing second factor | 200 | `{twoFactorRedirect: true, ...}` before a usable session is issued |
| Session lookup | 200 | `{session, user}` or JSON `null` without a current session |
| Identity | 200 | `{subject, accountType, roles, memberships, accountKyc}` |
| Sign out | 200 | `{success: true}` |

The user object includes `id`, `name`, `email`, `emailVerified`, `accountType`, `createdAt`, and `updatedAt`. It can include optional profile and factor fields. The session object includes `id`, `userId`, `expiresAt`, `createdAt`, and `updatedAt`. The native response can include the session token. The web proxy strips token fields before serializing responses to browser JavaScript.

## Session and protected APIs

- On mobile, store the opaque response `token` in platform secure storage scoped to the API and account experience. Send `Authorization: Bearer <token>` and the appropriate audience. Apply a successful `set-auth-token` rotation to the current session only. Keep tokens and passwords out of logs, analytics and crash reports.
- On web, allow the browser to manage the host-scoped Better Auth cookie. The production cookie is Secure, HttpOnly and SameSite=Lax. Use same-origin fetch and preserve the origin check for cookie-authenticated mutations.
- Use `GET /api/auth/get-session` to restore a session and `GET /api/v1/auth/me` to confirm account type and current server-authorized roles. The session expires after seven days and Better Auth can refresh on use after one day. Use the returned expiry as authoritative.
- Use `POST /api/auth/sign-out` with the current bearer token or cookie. Clear credentials from local storage when signed out. A successfully revoked token cannot access protected APIs.
- Customer profile uses `GET /api/v1/customer/profile` and `PATCH /api/v1/customer/profile` with `{"displayName":"Updated name"}`. Both return `{displayName, createdAt}`.
- Business onboarding uses `POST /api/v1/business/onboarding` with `{"displayName":"Example Business"}` and returns 201 with `{id,status}`. The applicant can read it at `GET /api/v1/business/onboarding/<id>`. An enrolled Business can access its own pending workspace subject to membership rules.
- Admin governance reads such as `GET /api/v1/admin/governance/approvals` require an active Admin session, completed sign-in step-up and `governance.read`. The step-up endpoint is `POST /api/auth/faji/step-up` with the password and enrolled factor if applicable.

| HTTP | Expected client behavior |
| --- | --- |
| 400 | Show input guidance for rejected registration fields, mismatched registration audience, public Admin signup or disallowed profile fields. |
| 401 | Use generic credential guidance for sign-in. For authenticated calls, restore the correct session or request sign-in again. |
| 403 | Handle untrusted origins, unavailable registration, or insufficient account/resource privilege. |
| 409 | A Business operation can require approval or a newer onboarding revision. |
| 422 | Duplicate registration returns `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`. Use the original credentials or a previously unused email. |
| 429 | Respect the retry interval. Do not automatically retry credentials in a loop. |

Better Auth errors use top-level `code` and `message` where available. Fajify application API errors can use a nested `error` with `code`, `message`, and `requestId`. A sign-in 401 alone cannot distinguish wrong credentials, the wrong experience, a suspended account, or an unresolved historical account.

New Customer and Business accounts can sign in without email verification, phone verification, SMS, email delivery, OTP or new MFA enrollment. Verification, OTP sign-in and password recovery are deferred for normal onboarding. Preserve existing enrolled-factor challenges and Admin controls. Operators must verify ownership and document the intended account type before resolving a legacy unclassified account. Use the audited Admin governance action with `identity.write` and a verified Admin session. Leave ambiguous accounts restricted.

## cURL

Use a private test shell with `FAJI_TEST_EMAIL` and `FAJI_TEST_PASSWORD` already populated. Set `AUDIENCE=business` to exercise Business. For local validation, override `API` with the local service URL. `jq` keeps response tokens out of the example output.

```bash
API=${API:-https://api.fajify.com}
AUDIENCE=${AUDIENCE:-customer}
login_body=$(jq -nc '{email:env.FAJI_TEST_EMAIL,password:env.FAJI_TEST_PASSWORD}')
registration_body=$(jq -c --arg type "$AUDIENCE" \
  '. + {name:"Integration Test",accountType:$type,termsAccepted:true}' <<< "$login_body")
printf '%s' "$registration_body" | curl -fsS "$API/api/auth/sign-up/email" \
  -H 'Content-Type: application/json' -H "X-Faji-Auth-Audience: $AUDIENCE" \
  --data-binary @- | jq '.user | {accountType,emailVerified}'
TOKEN=$(printf '%s' "$login_body" | curl -fsS "$API/api/auth/sign-in/email" \
  -H 'Content-Type: application/json' -H "X-Faji-Auth-Audience: $AUDIENCE" \
  --data-binary @- | jq -er '.token')
curl -fsS "$API/api/v1/auth/me" -H "Authorization: Bearer $TOKEN" \
  -H "X-Faji-Auth-Audience: $AUDIENCE"
curl -fsS "$API/api/auth/sign-out" -H "Authorization: Bearer $TOKEN" \
  -H "X-Faji-Auth-Audience: $AUDIENCE" -H 'Content-Type: application/json' -d '{}'
unset TOKEN login_body registration_body
```

## Windows PowerShell

Supply the same environment variables in a private PowerShell session. Choose a fresh email for registration.

```powershell
$api = if ($env:FAJI_TEST_API) { $env:FAJI_TEST_API } else { 'https://api.fajify.com' }
$audience = if ($env:FAJI_TEST_AUDIENCE) { $env:FAJI_TEST_AUDIENCE } else { 'customer' }
$headers = @{ 'X-Faji-Auth-Audience' = $audience }
$credentials = @{ email = $env:FAJI_TEST_EMAIL; password = $env:FAJI_TEST_PASSWORD }
$registration = $credentials + @{
  name = 'Integration Test'; accountType = $audience; termsAccepted = $true
}
$created = Invoke-RestMethod -Method Post -Uri "$api/api/auth/sign-up/email" `
  -Headers $headers -ContentType 'application/json' -Body ($registration | ConvertTo-Json)
$created.user | Select-Object accountType, emailVerified
$login = Invoke-RestMethod -Method Post -Uri "$api/api/auth/sign-in/email" `
  -Headers $headers -ContentType 'application/json' -Body ($credentials | ConvertTo-Json)
$headers.Authorization = "Bearer $($login.token)"
Invoke-RestMethod -Uri "$api/api/v1/auth/me" -Headers $headers
Invoke-RestMethod -Method Post -Uri "$api/api/auth/sign-out" `
  -Headers $headers -ContentType 'application/json' -Body '{}'
Remove-Variable login, created, credentials, registration, headers
```
