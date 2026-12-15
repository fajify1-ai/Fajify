# Customer reservation data integration

## UI integration

Use `ReservationController` with an `ApiCustomerReservationRepository`. Call
`setAccount(session.subject)` after Customer sign-in or restore, and
`setAccount(null)` on logout/account switch. Bind the controller's availability,
history, creation, and cancellation states to the UI. Use
`refreshAvailability(offeringId)` after selecting an offering or when a slot
may have changed. A local `ReservationAvailability.canFit` is only a display
check; the server is authoritative at submission.

Create with a newly generated request key matching
`^[A-Za-z0-9_-]{8,100}$`. Retain that key and the exact request fields after an
ambiguous network failure. Retry those same fields with the same key; do not
create a new key until the user changes the operation. Only `create` returning
a `ReservationRecord` with `confirmed` is successful. It does not imply payment,
a hold, refund, ticket or QR issuance. Keep local demo records in the separate
demo path and never pass demo IDs to this repository.

The current presentation `BookingRepository`, `ConfirmedBooking`, and mock
payment service are legacy presentation/demo adapters. The existing booking
screens must be reconciled by the UI worktree; they should consume this
controller/repository rather than treating those local types as production
reservations. Discovery and Better Auth remain intact.

## API foundation integration

`ReservationTransport` is the small seam to preserve. The current
`FajiAuthReservationTransport` delegates protected requests to the existing
`FajiAuthClient`; it does not own tokens, auth state, session storage, or generic
HTTP error handling. The shared foundation adapter must:

- attach the active Customer bearer session and Customer audience;
- expose `requireCustomer(expectedSubject)` using the existing session and
  identity checks;
- preserve method, path, JSON body, successful JSON map and typed auth/network
  failures, without logging credentials or response bodies;
- when available, throw `ReservationTransportException` with HTTP status for
  reservation conflicts (409), missing records (404), forbidden access (403),
  validation errors (400/422), rate limits (429), and service failures (5xx);
- reject 401/403 and malformed/non-JSON responses safely;
- allow the repository to retry an ambiguous create with the same body and
  idempotency request key.

Public availability continues through `HomeBusinessRepository` and the shared
public API client. No weekday mapping is introduced. Cancellation may be
attempted only for a confirmed record; the backend decides eligibility and the
repository verifies the returned state by fetching detail again.

## Contract notes

Create body: `requestKey` (8–100 ASCII letters, digits, `_` or `-`),
`availabilityId` (UUID), `guests` (integer 1–10,000), `guestName` (nonblank,
1–120 characters). Reservation response fields are `id`, `businessId`,
`branchId`, `availabilityId`, `guests`, nullable `guestName`, `status`, and
`createdAt`. The response does not currently include `catalogueId` or
`offeringId`; those are not inferred. Availability returns `id`, `catalogueId`,
`startsAt`, `endsAt`, `remaining`, and `nextOffset`.

M5 owns paid holds and payment-dependent confirmation. M4 does not implement
payment, refunds, tickets, or redeemable QR values.
