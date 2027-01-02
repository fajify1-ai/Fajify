# Fajify optimization results

Compared with `ab5fce8` on `feat/fajify-performance-optimization`. The repository has a commerce validation checklist and no separate numbered seven-phase specification. This report maps the requested work to seven areas. Results cover a disposable local environment. Production approval is still outstanding.

## Measured changes

The largest improvement was on Business Home. A branch with 5,000 orders and 5,000 reservations previously downloaded two full histories for its tasks. Both exceeded the web proxy's JSON limit and returned HTTP 503. The new summary fits in 720 bytes and preserves exact totals. The task request comparison below is direct to the authenticated API, where both versions can return successful responses. It excludes the other Home widgets, network compression and browser rendering.

| Measurement | ab5fce8 | Candidate |
| --- | ---: | ---: |
| Task response body | 5,216,663 B | 720 B |
| Serial task read p50 / p95 | 430.25 / 720.59 ms | 57.45 / 77.96 ms |
| Six-client task read p50 / p95 | 1,681.21 / 2,820.54 ms | 98.26 / 202.48 ms |
| Completed task reads per second at six clients | 3.49 | 55.17 |
| Admin approval preview body | 7,070 B | 731 B |
| Admin preview p50 / p95 | 16.38 / 27.61 ms | 15.43 / 24.09 ms |
| Admin attention p50 / p95 | 12.92 / 20.65 ms | 18.98 / 31.93 ms |
| Next.js Business dashboard first-load JS | 307 kB | 281 kB |
| Next.js Admin dashboard first-load JS | 261 kB | 239 kB |

One warm-up per operation, 15 serial reads, then six clients with 12 reads each (72 total). A baseline task read fetched the two arrays in parallel. The candidate requested one summary. No errors occurred during either load run. Throughput rose 15.8× and p95 fell 92.8%. Admin used one warm-up and six samples per endpoint within the privileged rate limit. The preview requests five rows instead of 50. Opening the queue or searching still requests the full page. Attention returned 302 B both times and was slower on this sample. Its SQL was unchanged. Recheck it under longer, independent runs before drawing conclusions. All p95 values use nearest rank, which is the maximum for these small serial samples.

## Validation by work area

### 1. Native PostgreSQL query validation

PostgreSQL 16.16 with PostGIS 3.7.1 ran as a native loopback process. Test databases required a matching server-side marker, test name and PostgreSQL major version. The migrator and runtime used separate roles. The seeded fixture had 5,000 rows of each kind at Central, 500 of each at East, tied timestamps, six active orders, five upcoming confirmed reservations and 55 pending applications.

Median execution time from 11 warm `EXPLAIN (ANALYZE, BUFFERS)` samples on the candidate, with the service's transaction-local JIT setting for orders. A page has 25 results and one lookahead. The deep cursor follows row 4,500. No shared blocks required physical reads in the median samples.

| History | Full, ms | First / deep, ms | Status-filtered first / deep, ms | Shared buffer hits, full / first / deep |
| --- | ---: | ---: | ---: | ---: |
| Orders | 73.145 | 0.303 / 0.310 | 0.333 / 0.325 fulfilled | 15,108 / 84 / 86 |
| Reservations | 38.280 | 0.208 / 0.202 | 0.194 / 0.287 completed | 10,120 / 55 / 59 |

The base already supported keyset pages. This comparison validates the choice of query shape. It does not measure a new SQL speedup between commits. Both revisions matched the corresponding slices of the legacy arrays. Authenticated direct API measurements for the existing page routes were mixed.

| 25-row API request | Base p50 / p95, ms | Candidate p50 / p95, ms |
| --- | ---: | ---: |
| Orders first | 33.45 / 40.48 | 33.55 / 62.54 |
| Orders deep | 26.34 / 37.13 | 31.17 / 66.80 |
| Reservations first | 35.56 / 111.32 | 33.63 / 108.91 |
| Reservations deep | 37.74 / 93.65 | 38.05 / 60.90 |

### 2. Financial and permissions integration

The restricted-role integration checks covered concurrent replay, immutable balanced postings, atomic rollback, fixed fees, partial and full refunds, retried attempts, cancellation, staff redaction, tenant isolation, locked revocation, capacity and access scopes. A real one-minute hold expired and released inventory exactly once. No payment provider was contacted. The admin test now provisions typed auth users through the same database trigger as account creation.

### 3. Background coordination

Two worker instances called `tick()` every second and two API replicas called simulated maintenance every fifth second. Each run used 300 synchronized rounds on a separate clone of the same isolated M5 fixture with equivalent access to the lease table. The original runtime grant omitted this table, so the baseline needed an explicit grant to complete the comparison. There was no foreground traffic on the clones. Table counters are asynchronous and may lag the application counters.

| Five-minute window | Base, 300.009 s | Candidate, 300.026 s |
| --- | ---: | ---: |
| Expiry / fulfilment calls | 639 / 639 | 186 / 186 |
| Orders sequential / index scans | 638 / 0 | 186 / 0 |
| Reservations sequential / index scans | 1,914 / 0 | 558 / 0 |
| Paid holds sequential / index scans | 638 / 1,278 | 186 / 373 |

Maintenance calls fell 70.9%. The synchronized harness can fire just before the next eligible second and skip a round. The deployed worker loop waits a second after completing work. This test measures repeated scanning. Steady-state job throughput remains unmeasured. Concurrent database tests also checked outbox deduplication, claim recovery, stale acknowledgements and exhausted retry leases. External calls still require idempotency when a worker crashes between provider success and local acknowledgement.

### 4. Business Web

Home now reads the branch summary. The order workspace requests active rows and terminal counts, loads closed orders in 50-row pages on scroll and keeps the current pages across unchanged refreshes. The calendar downloads a smaller index only while the booking workspace is open. Detail and notification lookups use an exact scoped ID. Secondary screens are loaded on demand. Existing artwork, animation assets and stylesheets were left in place.

Chromium reached Central's first guest in 1,905 ms on the candidate in one authenticated run. The base could not show this data because of the two HTTP 503 responses. At East, where both versions worked, the median time to visible guest data went from 2,503 to 2,101 ms. Encoded JavaScript transferred went from 309,707 to 282,936 bytes. The candidate showed six active orders, five confirmed reservations and 4,994 completed orders. It loaded the 5,000-booking index in five pages. Order and booking details opened successfully.

### 5. Admin Web

The initial JavaScript transfer fell from 262,378 to 240,580 bytes. Navigation caches are in memory and keyed by identity and authorized access. Secondary views are deferred. Permission failures clear queue previews. Visible attention counts refresh on entry and periodically, with duplicate focus events suppressed.

Time to the first visible pending application was mixed. Median 1,680 ms before and 1,820 ms after in the initial run. A second run alternating revisions with the same authenticated session gave 1,679 and 1,687 ms respectively, three samples per side. The attention-only repeat also varied, with nearest-rank p50 of 29.63 and 23.16 ms and maxima of 39.70 and 88.13 ms across eight reads each. Responses were equal. The reduction in transferred data is clear. An Admin render-time improvement is unproven.

### 6. Scoped refresh and real-time updates

The branch stream delivered one generic signal 572 ms after an order transaction touching three rows. A separate fresh seed gave 512 ms. A rollback and a change on another branch produced no signal. Revoking the staff branch grant closed the stream and reconnection returned 403. Anonymous access returned 401. Foreign branch cursors and detail IDs returned empty pages. In Chromium, changing a synthetic order from placed to accepted updated the visible breakdown from six new to five new and one accepted in 885 ms through the proxy. The fixture was restored. The stream timings describe individual local observations.

### 7. Authenticated load and regression

- Local environment with a four-CPU quota, Node 24.22.3, pnpm 9.15.9, optimized Next.js builds and headless Chromium 156. Authentication used Better Auth passwords, cookies and admin step-up. Browser timings are from navigation to visible fixture text plus two animation frames. The first run per revision was a warm-up, followed by three fresh browser contexts per view. The owner ran at 390 × 900 and the admin at 1,440 × 900. The baseline was measured first. Browser timings are noisy and are separate from direct API load.
- Passed 259 scoped API tests, 97 Business Web tests, 35 scoped proxy tests and two new stream proxy tests. API and both web builds, lint, contract generation and route validation passed. The Business build reported the existing Next.js ESLint plugin warning.
- Native integration runs passed 21 finance and worker tests, 19 payment simulation tests, two capacity and isolation tests, one admin acceptance suite and one authentication lifecycle suite. The dedicated worker also exited cleanly with `--once` on a disposable database after applying the restricted grants.
- Browser checks covered revoked-session redirects, ticket-only navigation, Admin queue expansion and search, permission-scoped views and anonymous access. Welcome and login passed in both themes with reduced motion at 390, 820 and 1,440 pixels. The matrix test now targets the current form controls and artwork. Pixel-by-pixel visual approval remains outstanding.
- Deep comparison with the base OpenAPI document preserved all 305 existing path definitions and 301 component schemas. Six paths were added to the contract, including documentation for two pagination routes already implemented at the base. Existing array endpoints were exercised with authenticated sessions. No Flutter source changed.

## Outstanding work before production consideration

1. Run a longer soak and peak-load test against production-sized disposable data with realistic arrival rates, payment joins, distinct sessions and network latency. Recheck the slower order-page p95s and Admin attention tail. Measure calendar refresh cost on much larger branches. No production capacity estimate follows from this six-client sample.
2. Verify the real ingress and PostgreSQL pooler support long-lived streaming, direct LISTEN sessions, disconnects, connection limits and failover. Exercise worker process termination during long jobs and multi-replica push delivery with provider sandboxes. The local tests establish transactional safeguards. They cannot guarantee exactly-once external effects.
3. Run existing released Flutter clients on devices against a separately approved test environment. Compare visual and animation behavior with the product baseline on target devices. Contract preservation, native bearer tests and browser regressions do not cover a full device matrix.
4. Review the [operating notes](commerce-performance.md), migration and rollback sequence, role grants, push ownership and release monitoring. No production database was accessed, no merge or deployment was performed, and production deployment requires separate approval.

## Repeating the measurements

Use a clean test shell with synthetic credentials. Install from the frozen lockfile and build the API and both web apps in separate base and candidate worktrees. The following commands run from the candidate root. Set `BASE` to the absolute path of the `ab5fce8` worktree. Use only isolated PostgreSQL 16 on 127.0.0.1 with PostGIS and pg_trgm, a dedicated database named `fajify_m5_test_<suffix>` and the database comment `fajify:m5:disposable`. Set `FAJI_DISPOSABLE_DATABASE` to that exact name, `FAJI_DATABASE_URL` to the migrator URL and `FAJI_RUNTIME_DATABASE_URL` to the restricted URL. Use the repository's standard local test configuration for the authentication secret and service settings. Keep delivery disabled. Never reuse the fixture passwords elsewhere.

```sh
export NODE_ENV=test FAJI_PAYMENT_MODE=simulated
(cd packages/database && node --import tsx scripts/migrate.ts && node --import tsx scripts/grant-m5-runtime.ts)
(cd apps/api && node --import tsx scripts/seed-commerce-performance.ts)
(cd apps/api && node --import tsx scripts/explain-commerce.ts)
```

Run the two loopback API processes in separate shells with the same test settings. The optional path selects the built base API. Use the same marked database for both API versions.

```sh
(cd apps/api && node --import tsx scripts/serve-commerce-benchmark.ts 3421 "$BASE/apps/api")
(cd apps/api && node --import tsx scripts/serve-commerce-benchmark.ts 3422)
```

Run benchmarks serially on an idle host. Allow the privileged rate-limit window to clear between runs. The stream check briefly revokes the synthetic staff grant and restores it.

```sh
node apps/api/scripts/bench-commerce.cjs 3421
sleep 62
node apps/api/scripts/bench-commerce.cjs 3422 --candidate
(cd apps/api && node --import tsx scripts/check-commerce-stream.ts 3422)
```

For browser checks, serve the built Business and Admin apps on 127.0.0.1. Point the base pair at the base API and the candidate pair at the candidate API via `FAJI_API_URL`. Use the local settings `FAJI_ALLOW_INTERNAL_HTTP=true`, `FAJI_WEB_ORIGIN=https://localhost` and a local `CHROMIUM_PATH`. The three arguments are API, Business and Admin ports. Keep the same quiet interval after any previous admin requests.

```sh
node tooling/commerce-performance-browser.cjs 3421 3431 3441 --baseline
sleep 62
node tooling/commerce-performance-browser.cjs 3422 3432 3442
```

For scan counts, use separate, freshly marked clones of the same M5 acceptance fixture with the updated grants on both. Point the test database variables at the corresponding clone before each command. The worker harness advances jobs and changes lease state. Use `--smoke` for a six-second wiring check. The default measures five minutes.

```sh
(cd apps/api && node --import tsx scripts/bench-commerce-workers.ts "$BASE/apps/api/dist")
(cd apps/api && node --import tsx scripts/bench-commerce-workers.ts)
```
