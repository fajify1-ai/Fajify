# Commerce performance and operating notes

See [measurements and remaining validation](commerce-performance-results.md) for the isolated test results against `ab5fce8`.

## Client contracts

All paths below are relative to `/api/v1/businesses/{businessId}/branches/{branchId}`. Existing `GET orders` and `GET reservations` return full arrays. Flutter consumers can continue using them.

- Append `/page` to either list for `{items,nextCursor}`. Pass `limit` (1–100, default 25), optional exact `status`, then `before=nextCursor`. Stop at null. Reset cursors on filter or scope changes. A deleted or foreign cursor yields an empty page. Use `record=<uuid>` alone for a single authorized row. Order pages also accept `active=true` in place of a status.
- `GET tasks` returns branch-wide order and reservation totals, active order counts by state, the unexpired confirmed count and up to three arrivals. The database computes them in one statement. `GET orders/counts` returns fulfilled and cancelled totals. No totals are derived from a single history page.
- `GET reservations/calendar` walks a minimal index in 1,000-row pages. The UI waits for the full index for exact calendar and filter counts. Payment breakdowns and seating history come from authorized details on demand. Multi-page reads use separate transactions. Concurrent changes can require another refresh.
- `GET changes` streams a generic `changed` message after committed order and reservation changes. A single PostgreSQL LISTEN session per API process fans out hints to authorized branch subscribers. Subscribers recheck access before delivery. Clients refresh the selected view through guarded routes. The stream has 15-second keepalives, a two-minute lifetime and a three-second reconnect hint. Hidden views disconnect. Existing refresh timers and focus events provide recovery. There is no event replay or persistent client store.

## Rollout prerequisites for a separately approved release

1. Apply migrations through `0161_branch_changes.sql` before new code. Verify runtime SELECT and column-level UPDATE on `commerce_maintenance` for `next_at`, `lease_id` and `lease_until`. Keep PostgreSQL JIT configuration unchanged. Verify triggers, notification queue usage and a direct or session-pooled connection for LISTEN. Budget one extra database connection per subscribed API process.
2. Coordinate the worker and HTTP upgrade. Avoid mixed scheduling implementations. Dedicated workers share the maintenance lease with simulated API timers. Workers can start a scan once per second, simulated fallbacks once per five seconds. A healthy owner renews the two-minute lease every 30 seconds. An abrupt stop can delay recovery until expiry. Monitor oldest pending holds and queue age. Outbox claims and individual jobs remain parallel and transactional. Keep provider idempotency and reconciliation in place even with fenced acknowledgements.
3. If disabling `FAJI_BACKGROUND_JOBS_ENABLED` on the HTTP replicas, first confirm the dedicated process owns business push and has the correct configuration. The flag affects push too. Check cold start, failover, renewal and backlog drain under the actual worker topology.
4. Upgrade APIs before Business Web. Verify event streams through the target proxy with buffering disabled and timeout above the stream lifetime. Check that JSON limits, auth headers and cache controls still apply. Admin previews load five records per eligible queue, expand on intent and use a 30-second freshness check on navigation. Test different staff scopes and revocation on the target deployment.
5. For rollback restore the prior web clients before removing support for new endpoints. Roll back API and worker scheduling together. Keep the additive schema until all dependent processes have stopped. Recheck hold expiry, payment retries, refunds, ledger balances and job depth.

These notes authorize no deployment or production database work.
