# M8 Customer activity integration

## Confirmed contracts

All operations below require the authenticated Customer audience. The backend derives the account subject from the Better Auth session; clients must not send `customerSubject`.

| Feature | Contract | Behavior |
|---|---|---|
| Wishlist | `GET /api/v1/customer/wishlist?limit=&offset=` | `{items,nextOffset}`; each item is a currently published `business_catalogue` offering plus media and `savedAt`. |
| Wishlist | `PUT /api/v1/customer/wishlist/{id}` | Empty request body; `{changed}` response. `{id}` is `business_catalogue.id` (catalogue/offering UUID), not venue, branch, business, or wishlist-row ID. |
| Wishlist | `DELETE /api/v1/customer/wishlist/{id}` | Empty request body; `{changed}` response. |
| Notifications | `GET /api/v1/customer/notifications?limit=&offset=` | `{items,nextOffset}`; typed `resourceType` is `reservation` or `order`, with `resourceId`. |
| Notifications | `GET /api/v1/customer/notifications/unread-count` | `{unread}` integer. |
| Notifications | `PUT /api/v1/customer/notifications/{id}/read` | Empty request body; returns the notification. |
| Promotions | `GET /api/v1/customer/promotions?limit=&offset=` | `{items,nextOffset}`; server authored fields are `id`, `business_id`, `title`, `description`, `expires_at`. Expired records are filtered server-side; clients also derive `isExpired` because a cached response may age. |
| Support | `GET /api/v1/customer/support?limit=&offset=` | Owner-scoped case page. |
| Support | `POST /api/v1/customer/support` | `{requestKey,category,resourceId?,subject,message}`; categories: reservation, order, account, other. Resource ID is required only for reservation/order. Request key is 8–100 ASCII letters/digits/underscore/hyphen. |
| Support | `GET /api/v1/customer/support/{id}` | Owner-scoped case details. |
| Support | `GET /api/v1/customer/support/{id}/messages?limit=&offset=` | Owner-scoped conversation page. |
| Support | `POST /api/v1/customer/support/{id}/messages` | `{requestKey,message}`; same request-key format and server-side replay/conflict protection. |
| Support | `PUT /api/v1/customer/support/{id}/closure` | Empty request body; idempotently closes the owner’s case. |
| Support notices | `GET /api/v1/customer/support-notifications?limit=&offset=` | Owner-scoped `{items,nextOffset}` with notice `caseId`. |
| Support notices | `PUT /api/v1/customer/support-notifications/{id}/read` | No body; backend rejects non-empty bodies. |

Pagination uses `limit` 1–50 (default 20) and `offset` 0–10000 (default 0). The page cursor is nullable `nextOffset`. These paths, schemas, account guards, and validation rules were checked against the NestJS controllers, DTOs/services, and generated OpenAPI response definitions in `apps/api`.

## Application wiring

Construct one `CustomerApiClient` from the existing customer `FajiAuthClient` and inject that same transport into the repositories. Supply the current authenticated subject as `accountIdentity` at construction when available. Bind/switch controllers whenever the authenticated subject changes; `switchAccount` clears cached records and generation guards discard old in-flight responses.

```dart
final transport = CustomerApiClient(
  authClient: customerAuthClient,
  accountIdentity: () async => currentCustomerSubject,
);
final wishlist = WishlistRepository.instance
  ..bind(api: transport, subject: currentCustomerSubject);
final notifications = CustomerNotificationsController(
  CustomerNotificationsRepository(transport),
)..switchAccount(currentCustomerSubject);
final support = CustomerSupportController(
  CustomerSupportRepository(transport),
)..switchAccount(currentCustomerSubject);
final offers = CustomerPromotionsController(
  CustomerPromotionsRepository(transport),
)..switchAccount(currentCustomerSubject);
```

Generate one support request key for each user intent and retain it for a retry of that same intent. The transport sends writes once and does not auto-retry. The backend persists keys for support case creation and reply. Wishlist writes are idempotent PUT/DELETE operations and use no request key. Controllers expose loading, error, pagination, and account switching. Catch `CustomerApiError` by `kind` when a caller needs distinct auth/access/validation/network handling; do not sign out for access denial or transient network errors.

The legacy wishlist screen adapter maps saved rows to their catalogue ID and rejects placeholder IDs before a live write. The Customer screens can consume the typed `entries`, notifications, support cases/conversations, and promotions lists directly in a later UI integration change.

## Invitations, settings, and unsupported behavior

- Event invitations exist at `POST /api/v1/customer/events/{id}/invitations`, `POST /api/v1/customer/invitations/preview`, and `POST /api/v1/customer/invitations/acceptance`. They are one-use event attendance links; acceptance explicitly does not create a booking. They are not referral invitations or a referral-reward contract.
- Customer account settings currently expose profile `GET /api/v1/customer/profile` and display-name `PATCH /api/v1/customer/profile`. There is no confirmed persistent preference endpoint, so notification/settings preferences are not persisted here.
- No customer account-deletion endpoint is defined in the inspected Customer controllers/OpenAPI.
- No referral rewards, coupon redemption, discount application, push notification delivery, or mark-all-read endpoint is implemented or assumed.
- Customer promotions retrieval is supported. The API does not define customer-side promotion redemption or discount application.

## UI handoff

Create the repositories/controllers at the authenticated customer composition boundary, pass the current subject, and call `switchAccount(null)` on sign-out. On account change, call `bind`/`switchAccount` with the new subject before loading. Use page `nextOffset` to request another page, and use the typed notification resource reference to route to reservation or order detail. Support details/messages use the case UUID. Do not pass venue IDs to wishlist save/remove; pass the offering/catalogue UUID supplied by discovery.
