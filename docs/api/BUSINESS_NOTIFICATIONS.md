# Business notification inbox

The Business web and mobile clients share an authenticated, account-wide inbox:

| Method | Endpoint | Response |
| --- | --- | --- |
| GET | /api/v1/business/onboarding/account/notifications?limit=20&offset=0 | `{data:{items,nextOffset}}` |
| GET | /api/v1/business/onboarding/account/notifications/unread-count | `{data:{unread}}` |
| PUT | /api/v1/business/onboarding/account/notifications/{id}/read | `{data:{read:true}}` |

Existing business-scoped list and read endpoints remain supported. GET
`/api/v1/businesses/{businessId}/notifications/unread-count` provides a scoped total.
The account-wide inbox includes account identity decisions, applicant-only business
verification events, operational order/reservation transitions, support replies,
and location request submissions and decisions from authorized businesses. Account
identity notifications are not attached to every business.

The response includes a stable opaque ID, kind, title, description, created_at,
read, businessId and businessName (the latter two are null for account-level notices).
Clients must not infer unread counts from a paginated list. Listing and opening the
inbox do not mark anything read. An explicit read action is idempotent; the server
stores receipts per signed-in subject. Refresh the server count after a successful
read and on foreground/focus or a reasonable polling interval. The web client shows
99+ for counts over 99 while keeping the true count in its accessible description.

Migration 0123 records future order, reservation and verification transitions
transactionally. It backfills currently available operational and verification
records and preserves existing business notification IDs and receipts. It cannot
reconstruct every historical transition that was never stored. New account-level
receipts are separate so KYC notices also work before a business exists. Existing
location review and support records retain their stable IDs and receipts.
