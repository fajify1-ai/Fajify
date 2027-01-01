# Application architecture

All services are sourced from this monorepo. Frontends are independently built, released, routed and authenticated; they do not import another frontend application. The API, database migration chain and shared contracts remain authoritative for every client.

| Application | Workspace | Deployment host | Image build argument |
| --- | --- | --- | --- |
| Business V2 | `apps/business_web` | `business.fajify.com` | `WEB_APP=business_web` |
| Customer | `apps/customer_web` | `preview.fajify.com` | `WEB_APP=customer_web` |
| Ticket storefront | `apps/ticket_web` | `ticket.fajify.com` | `WEB_APP=ticket_web` |
| Admin | `apps/admin_web` | `admin-dev.fajify.com` | `WEB_APP=admin_web` |
| Rider/Dispatch | `apps/ride_dispatch_web` | `ride.fajify.com` | `WEB_APP=ride_dispatch_web` |
| Shared API | `apps/api` | `api.fajify.com` | API Dockerfile runtime target |

Flutter clients, worker and the public waitlist retain their existing boundaries and release processes. The shared API is the sole authority for data, authentication, roles, branch and business membership, verification and financial operations. Shared frontend utilities in `packages/web_auth` and `packages/web_ui` retain explicit audiences. Generated OpenAPI, web contracts and route rules must agree with the API; database changes belong in `packages/database`.

Install once with `pnpm install --frozen-lockfile`. An independent web build uses `pnpm --filter ./apps/business_web build` (substitute the other app directory), or the generic `infrastructure/deployment/staging/web.Dockerfile` with the corresponding build argument. Do not build Customer and run its image as Business. Test the API and every shared-package consumer before promoting any changes; pin each released image to its tested source SHA.

Use exact approved host origins and host-only cookies, never a cross-domain cookie. Web requests go through the same-origin audience-specific bridge to the API. Sensitive responses are not cached; all access decisions are enforced at the API independently of frontend route guards. Business V2 uses native Business routes with fixed-host compatibility for previous URLs; Customer uses its own existing paths. Route each hostname directly to its respective image and leave the public waitlist host untouched.

See the private staging [configuration](../../infrastructure/deployment/staging/README.md). Deployment and migration are separate acceptance steps; no new production instance is implied by this architecture.
