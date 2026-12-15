# Customer mobile M5 payments and tickets

The feature data layer lives under `apps/customer_mobile/lib/features/payments`
and `.../tickets`. It uses the authenticated Customer API foundation as an
injected request function and does not own auth credentials or session storage.

## Confirmed routes and payloads

| Operation | Contract |
| --- | --- |
| `POST /customer/paid-holds` | `{kind: reservation\|ticket, sourceId, quantity, guestName, requestKey}`. `sourceId` is an availability UUID for reservations and event catalogue UUID for tickets. Response includes distinct hold ID and payment intent ID, server hold status/expiry, and optionally server price in minor units. |
| `GET /customer/paid-holds` | `limit` 1–50 (default 20), `offset` 0–10000 (default 0); `{items,nextOffset}`. |
| `POST /customer/paid-holds/{id}/cancellation` | Empty JSON body; server returns the authoritative hold projection. |
| `POST /customer/orders/{id}/payment-intent` | `{requestKey}` only. Response identifies payment intent and order separately, server amount/currency/status, `checkoutEnabled:false`. |
| `POST /customer/orders/{id}/payment-retry` | `{previousPaymentIntentId,requestKey}`; explicit retry only after backend eligibility checks. |
| `POST /customer/payments/{id}/checkout` | `{email}` only. Current server response is `mode:simulated`, `checkoutEnabled:false`; it is not called by the mobile repository. |
| `GET /customer/payments/{id}` | Owned payment status, integer minor amount, currency, creation/verification timestamps and lifecycle events. `succeeded` without `verifiedAt` is not surfaced as verified success. |
| `POST /customer/payments/{id}/refunds` | `{requestKey,amountMinor,reason}`; `amountMinor` is a positive decimal integer string. Request means requested, not paid. |
| `GET /customer/refunds` | Bounded `limit`/`offset`, `{items,nextOffset}`. |
| `GET /customer/tickets` | Bounded `limit`/`offset`, `{items,nextOffset}`. Backend-issued opaque `qrToken` is treated as a credential and never synthesized. |
| `GET /customer/payments/{id}/receipt` | Authenticated owned receipt, returned as `{data:{id,amount_minor,currency,verified_at,filename,contentType,content}}`. Content is bounded and treated as untrusted text. |

The backend also exposes `expectedAmountMinor` / plan fields on internal hold
input types, but the Customer HTTP DTO does not accept them. Mobile does not
send those fields. The server chooses price, business, currency, ownership,
payment reference and confirmation. Ticket status is `issued`, `redeemed` or
`revoked`; there is no hold expiration field on tickets, only event start/end.

## API foundation wiring

After integrating the API foundation branch, pass the existing customer's
`CustomerApiClient.request` tear-off. The `AuthenticatedCustomerRequest` typedef
matches `AuthenticatedCustomerTransport.request`; do not create another
`FajiAuthClient` or secure store. Supply the live signed-in subject callback to
`accountIdentity` so results are discarded if the account changes during a
request:

```dart
final payments = CustomerPaymentsRepository(
  request: customerApi.request,
  accountIdentity: () async => authController.currentCustomerSubject,
);
```

Pass stable request keys generated once per user intent for holds, order intent
preparation/retry and refund requests. The foundation client single-flights
identical concurrent writes and rejects key reuse with changed details. This
feature layer also prevents concurrent duplicate writes in a repository
instance. Writes are never automatically retried after a timeout or network
failure; refresh authoritative state and let the user decide whether to
resubmit with the same intent key.

## UI integration

`CustomerPaymentsRepository.createHold` accepts a reservation availability ID
or event catalogue ID and returns separate `id` (hold), `paymentIntentId`, and
optional `reservationId`. `prepareOrderPayment` takes an order ID; it does not
create an order. `PaymentController.refresh` maps server reads to loading,
pending, failed, and verified-success states. Use `checkoutCapability` to
render the current unavailable state; it deliberately does not call the
simulated checkout endpoint. Never display a browser/local return as proof of
payment. Read the payment status again, and use hold/order/ticket state to
determine fulfillment.

Ticket list paging uses opaque `nextOffset`. A backend-issued ticket credential
is only exposed via `backendIssuedCredential`; do not log it or create QR data
from local reservation details. Receipt content is plain text only and the
model flags server-declared simulation text.

## Production payment enablement

Before any real checkout is enabled, backend/operations must confirm and
approve the production provider, merchant-of-record setup, production provider
credentials and domain, callback configuration, webhook signing and canonical
verification, refund/reconciliation handling, and applicable commercial,
consumer and refund policies. Test and live financial environments require
separate databases. Until those requirements are met, simulated outcomes must
not be represented as live payment success, no card details may be collected,
and no provider SDK or real transaction may be started.
