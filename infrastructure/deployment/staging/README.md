# Private staging preparation

This configuration **does not deploy itself**. It publishes only loopback 8443 (TLS ingress) and 8025 (Mailpit). PostgreSQL/PostGIS, Redis, API and five independent Next.js services have no host ports. Do not change bindings to public addresses without separate authorization. No production credentials or data are supported.

## Prepare and review

1. `./prepare-local.sh` generates independent sandbox passwords, an auth secret, an SMS test secret, a 32-byte verification-encryption key and a three-day local TLS certificate. It refuses to overwrite existing secrets. `.secrets/` is host mode 0700 and excluded from Git **and Docker build contexts**. File secrets are readable inside only their assigned service containers. Keep `verification_encryption_key` stable across releases; losing it makes previously encrypted verification evidence unreadable. Use an approved secret manager and managed certificates for a real staging environment.
2. Copy `.env.example` to an ignored `.env`, choosing approved **sandbox** S3 and SMS webhook resources. `smtp_url` defaults to private Mailpit; replace it with approved transactional SMTP credentials when delivery acceptance is authorized. The SMS provider is a generic owned HTTPS webhook accepting `{phoneNumber, code, purpose}` and a bearer credential. It must not log codes and must enforce provider budgets. No provider account is provisioned or contacted by preparation.
3. Review `compose.yaml`, `api.Dockerfile`, `web.Dockerfile`, `read-secrets.mjs`, `init-db.sh` and `nginx.conf`. PostgreSQL creates a non-superuser migration owner and a distinct restricted runtime role. The DBA installs PostGIS. A one-shot migration job runs the full checksummed chain and marker-checked staging grants before API startup. The owner/DBA passwords are never mounted in API/web containers.
4. `docker compose --env-file .env -f compose.yaml config --quiet` validates configuration. `nginx -t` with the mounted sandbox TLS files validates ingress independently. Actual image builds and running the staging stack are separate acceptance steps; **no public deployment was performed**.

For a later authorized private staging session, from this directory:

```sh
docker compose --env-file .env -f compose.yaml build
docker compose --env-file .env -f compose.yaml up -d
```

Map `api.faji.test`, `customer.faji.test`, `business.faji.test`, `ticket.faji.test`, `admin.faji.test` and `dispatch.faji.test` to the private host through approved local DNS/hosts configuration, then use HTTPS port 8443. Trust the test certificate only in the sandbox. Do not disable certificate verification in application code.

## Controls and acceptance gates

- Web cookies are host-only, HttpOnly, Secure and SameSite=Lax. All mutations require an exact approved web origin. The auth proxy validates its upstream, rejects redirects/oversized requests, forwards only auth cookies, recursively removes bearer credentials and sanitizes failures.
- `BETTER_AUTH_URL` is the owned HTTPS API endpoint; `FAJI_WEB_ORIGINS` lists exact browser origins only. Customer preview uses `https://preview.fajify.com`, Business uses `https://business.fajify.com`, Tickets uses `https://ticket.fajify.com`, Rider uses `https://ride.fajify.com`, and the public waitlist uses `https://fajify.com`; each must be explicitly trusted by the API and its same-origin web proxy. Keep `https://admin-dev.fajify.com` in the API-only origin list for the separate Admin app. Do not add the API hostname as a trusted browser origin or set a shared `.fajify.com` authentication-cookie domain. Only the explicitly private API hop may use HTTP (`FAJI_ALLOW_INTERNAL_HTTP=true`). If using separate machines, replace it with TLS.
- Each independent Next.js service has separate `FAJI_API_URL=http://api:3001` and exact `FAJI_WEB_ORIGIN` settings: preview for Customer, business for Business, and ticket for the standalone ticket storefront. Rider has its own exact ride origin. `FAJI_WEB_ORIGIN` remains the canonical fallback; mutation origins must exactly match the API's comma-separated `FAJI_WEB_ORIGINS` allowlist, and each proxy forwards only its validated browser origin. Do not copy `BETTER_AUTH_URL` into a web service. Staging self-registration is approved and the staging compose enables `FAJI_REGISTRATION_ENABLED=true`.
- Nginx trusts forwarded client addresses only from the host gateway (`172.30.88.1`) and overwrites forwarding headers before applying per-client auth/API budgets. Only the isolated, configured app-network CIDR is trusted by the API. Next.js accepts the ingress IP header only with `FAJI_TRUSTED_INGRESS=true`; never expose these Next.js ports directly. Keep the app-network subnet and gateway aligned with the Nginx trusted-proxy entry. When applying the same real-IP settings to a host-specific runtime override, preserve its custom Host and port routing instead of replacing it with this repository's default config.
- PostgreSQL and Redis stay on the isolated data network. Redis requires a mounted password and persists to a named volume. API secret loading happens at runtime; no secret is an image build argument. API/web containers run as the non-root Node user with read-only root filesystems and temporary cache mounts.
- Registration is enabled in the staging compose. Keep `FAJI_REGISTRATION_ENABLED=true` for staging acceptance and restore a policy gate only if registration is intentionally closed in a future environment. Identity import/claims and legacy-provider rollback are not release requirements.
- MFA remains optional for all roles. Admin mutations require recent explicit password proof; enrolled users must also prove their factor. The configured, verified Platform Admin owner can grant or revoke platform-admin access and assign any supported scope through the audited Admin Access screen. No second approver is required; other admins cannot grant privileges or change their own access. Keep `FAJI_PLATFORM_ADMIN_OWNER_EMAIL` aligned with the verified owner account in each environment.
- Validate image builds/startup, health endpoints, restricted grants, SMTP/SMS sandbox delivery, fresh/expired sessions, recovery, optional MFA, ingress budgets, DNS/TLS renewal, backups and restart behavior before declaring staging accepted. The local acceptance harness tests the same application over loopback TLS; it is not evidence that this entire container stack has been deployed.

Do not run `docker compose down -v` on a shared staging environment: it deletes persistent database/Redis volumes. Use `tooling/backup-rehearsal.sh` and the database backup/restore procedures; never replace persistent data as a routine code deployment step.

## Registration and Business verification release

Apply migration `0119_business_review_history.sql` through the existing migration
job. It adds a review revision and preserves the previous rejected snapshot,
decision, and reviewer when an applicant resubmits. The migration job also
refreshes restricted runtime grants. Preserve the existing verification
encryption key and back up the database before applying the migration.

From the exact merged checkout, use the deployment's existing env file and
Compose overrides. Check free disk space with `df -h` and `docker system df`.
Record current service image IDs and take a verified private database backup
using the deployment's existing backup procedure. Build serially on Wilberry:

```bash
stack=(docker compose -p fajify-private-staging --env-file "$env_file"
       -f infrastructure/deployment/staging/compose.yaml -f "$runtime_override")
"${stack[@]}" config --quiet
COMPOSE_PARALLEL_LIMIT=1 "${stack[@]}" build migrate api admin
"${stack[@]}" run --rm migrate
"${stack[@]}" up -d --no-deps api admin
"${stack[@]}" ps
```

Use the paths and service names from the running deployment. For a separately
managed Customer preview, build the image from the same merged checkout:

```bash
docker build -f infrastructure/deployment/staging/web.Dockerfile \
  --build-arg WEB_APP=customer_web -t "$preview_image" .
```

Set `preview_image` to the new release tag in the existing preview service
definition, then recreate that service through its existing deployment command.
Keep its bindings and Caddy route.
Build Business using `--build-arg WEB_APP=business_web` and Ticket using `--build-arg WEB_APP=ticket_web`; each receives its own image and exact host origin. Shared package updates are tested across all consumers. Keep the pre-release images available for application
rollback and preserve all persistent volumes.

At both web and API ingress, allow up to 7,200,000 bytes on the two verification
upload routes only. The JSON upload wraps at most 5 MiB of validated evidence
in base64. Keep normal request limits elsewhere and keep private document
responses uncached. Verify the host-specific ingress configuration before
reloading it, including continued routing of the public waitlist.

Admin application detail includes a `reviewRevision`, private document
metadata and byte sizes. Send that revision with the review decision. A stale
decision returns HTTP 409. An applicant can submit corrections with
`POST /api/v1/business/onboarding/{id}/resubmit` using the same application ID
and existing evidence. GET and PUT `/api/v1/business/onboarding/{id}/correction-draft`
read and save the application-specific form. A supplied `draftRevision` must
identify the current complete correction draft. The backend checks ownership, rejection status, KYC and
required evidence before returning the application to the queue. Preserve the
Admin governance scopes and step-up requirements.

Business V2 and Customer are separate Next.js applications and images. Ticketing is its own storefront app; Admin and Rider/Dispatch remain independent. All five consume the one shared API. Build from the same verified Git commit, keeping deployment paths, persistent data, exact host allowlists, and host-only auth cookies distinct. No frontend imports another frontend workspace. The public waitlist and Flutter applications are outside the web split and retain their own existing deployment. Refer to [application architecture](../../../docs/engineering/APPLICATION_ARCHITECTURE.md) for the authoritative workspace mapping.
