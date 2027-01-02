# Commerce history and simulated maintenance

Existing orders and reservations GET routes still return complete arrays.
Append /page to either branch list path for {items,nextCursor}. Pass limit
(1–100, default 25), an optional exact status and before=nextCursor.
Stop at null. Reset the cursor on branch or filter changes. A deleted or
out-of-scope cursor yields an empty page. Use the existing full list or a
dedicated aggregate for totals. Never calculate totals from a single page.

## Isolated release checks

1. Apply 0160 before starting updated APIs. Confirm the runtime role can
   SELECT and UPDATE commerce_maintenance. The migration seeds planner
   statistics for both order link tables. It does not change global JIT.
2. Use EXPLAIN (ANALYZE, BUFFERS) on disposable data for both list shapes
   with and without filters. Compare first and deep pages with full
   history, including refunds, payment retries and role-specific fields.
   Measure on native PostgreSQL before claiming a latency improvement.
3. In simulated mode the API fallback timers share a five-second schedule.
   A failed process loses ownership after two minutes. Keep intent locks
   and idempotency checks because an overlong job can outlive its lease.
   Avoid mixing old and new timer implementations during rollouts.
4. For dedicated m5-worker operation disable fallback timers on every HTTP
   replica using FAJI_BACKGROUND_JOBS_ENABLED=false. This setting also
   affects push delivery. Confirm the worker owns push before switching.
   The worker runs its own tick independently of the API fallback lease.
5. Record deltas of pg_stat_user_tables.seq_scan and idx_scan for
   business_orders, business_reservations and paid_holds over equal
   five-minute windows under identical traffic. Check expiration delays,
   fulfilment, worker restart and outstanding jobs before promotion.
6. Roll back the API image if needed. Leave the additive table until all
   updated instances have stopped. No client should require /page before
   the API rollout.
