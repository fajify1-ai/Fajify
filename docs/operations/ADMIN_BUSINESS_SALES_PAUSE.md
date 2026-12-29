# Business-wide sales pause

The Admin business directory can pause new commerce for one approved, active business without suspending the owner's identity, changing its approval, or deactivating its branches.

- A staff administrator needs both `governance.read` and `governance.write`, recent password and enrolled-factor verification, an impact preview, and an audit reason. The preview reports counts (not guest identities); changed commitments or pause revisions invalidate it. Retries use the original request key.
- A paused business disappears from customer discovery, event availability and promotions. New customer and staff orders, reservations and paid holds are blocked, as are new simulated purchases of previously unpaid commitments. Existing paid orders, eligible confirmed reservations, same-price moves, refunds/cancellation and issued tickets remain governed by their existing rules. Staff can keep managing the merchant workspace. Independently restricted/inactive branches remain restricted; business restoration does not enable them or unpublished offerings.
- An unpaid hold is not a paid commitment. While paused it cannot be captured. It can expire or be cancelled normally, or resume checkout after restoration if still valid. Do not promise a booking for an expired hold.
- The pause is additive migration `0144_business_sales_suspension.sql`, after the current Admin integration migrations. Keep the full prior migration filenames and checksums. The migration adds a flag and revision and retains existing catalogue view columns/grants. It does not update existing approval, branch, listing or identity state. A new simulated purchase receipt is also guarded in the database; this is not permission to run an older application image against a live paused merchant.

## Acceptance before release

Use an explicitly marked disposable PostgreSQL 16/PostGIS database and distinct owner/runtime roles; run both clean-install and upgrade from the integrated Admin base. Apply/reapply migrations and existing runtime grants and compare full migration ledgers and effective schema. From `apps/api` run:

```sh
node --import tsx --test test/admin-business-suspension-acceptance.ts
node --import tsx --test test/admin-directory-acceptance.ts
node --import tsx --test test/web-completion.database.test.ts
node --import tsx --test test/payment-simulation.database.test.ts
```

Use separate fixture databases; the payment simulation fixture requires a `fajify_m5_test_*` marker. The pause fixture waits for its synthetic ticket's actual admission window instead of changing a committed schedule. Only simulated money and synthetic accounts may be used. Disable external mail and providers.

Verify the exact candidate browser route and scope, read-only directory access, password/second factor, stale impact, pause/restore, a paid order transition, existing ticket admission exactly once, a paid reservation move, denied unpaid capture/new order/hold, unaffected control venue, and preservation of a prior branch restriction. Verify the matching Admin web/API pair before rollout. If an image rollback is needed while a merchant is paused, the database blocks new commitments and simulated receipts, but older images do not have the pause controls/new API checks; use the reviewed compatible pair to restore the workflow. Staging/production rollback and physical device behavior remain separate acceptance.
