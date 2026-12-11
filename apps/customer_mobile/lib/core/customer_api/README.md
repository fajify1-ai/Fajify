# Customer API foundation

`AuthenticatedCustomerTransport` is the small interface for Customer feature repositories; `CustomerApiClient` is its injectable implementation. It delegates every authenticated request to the existing `FajiAuthClient`, which owns Better Auth credentials, secure storage, account audience headers, token rotation, and 401 session invalidation. It never stores credentials or changes `PublicApiClient`.

## Construction and use

```dart
final AuthenticatedCustomerTransport api = CustomerApiClient(
  authClient: existingCustomerFajiAuthClient,
);

final profile = await api.get<CustomerProfileDto>(
  ['customer', 'profile'],
  decode: CustomerProfileDto.fromJson,
);

final order = await api.post<OrderDto>(
  ['customer', 'orders'],
  body: {'branchId': branchId, 'items': items},
  requestKey: requestKey, // requestKey is added to the JSON body
  decode: OrderDto.fromJson,
);

final rows = await api.get<CustomerPage<ReservationDto>>(
  ['customer', 'reservations'],
  queryParameters: {'limit': '20', 'offset': '0'},
  decode: (json) => decodeCustomerPage(
    json,
    ReservationDto.fromJson,
    requestedOffset: 0,
    idOf: (row) => row.id,
  ),
);
```

The constructor requires a `FajiAuthClient` configured with `accountType: 'customer'`. `get`, `post`, `put`, `patch`, `delete`, and the general `request` method take endpoint segments without `/api/v1`; the prefix is added once. Queries are URI encoded. Each call requires a typed decoder. Return `null` from a nullable decoder for an empty 204 response. A `{data, meta?, requestId?}` envelope is unwrapped before decoding.

## Errors and sessions

Catch `CustomerApiError` and switch on `kind`. It preserves only status, validated backend code and request ID; its message is local and safe for customer display. A 401 is classified as `authenticationRequired`; the existing auth client removes its rejected token and the optional `onSessionExpired` callback notifies the app boundary. A 403 remains `accessDenied` and does not sign the user out. Network failures do not clear session state. `FajiAuthClient` enforces its 15-second transport deadline; `timeout` may be shortened on `CustomerApiClient`.

The current `BetterAuthRepository.sessionChanges` stream is empty. Do not rely on it for expiration notifications. Until auth composition adds a session event stream, pass `onSessionExpired` to the client when a feature needs to notify the app-level auth controller. Do not create a second auth client or sign out on transient failures. `FajiAuthClient` also discards a response if its session generation changes while the request is in flight, preventing data from a previous signed-in account from reaching the caller.

Supply `accountIdentity` when the caller can cheaply provide the current signed-in subject. The transport checks the subject before and after the HTTP operation and scopes duplicate-write sharing to that subject. This is an additional guard; UI state should also be cleared when auth changes.

## Transaction safety

The transport never retries writes. Supply a `requestKey` only for an endpoint whose backend contract persists and verifies it. Current Customer reservation/order request DTOs and several other write DTOs use JSON `requestKey`; the transport adds it to the JSON object, validates the backend 8–100 character format, and single-flights only an identical concurrent operation with the same HTTP method, path and key. A different payload with that same active key raises `conflict`. Generate the key once per user intent and retain it when retrying that same operation. Do not pass the key as an HTTP header unless an endpoint contract specifically requires that header.

The transport rejects demo/mock/fixture/simulated/local path IDs, recursively rejects those prefixes in body fields named `id`/`*Id`/`*_id`, and blocks objects marked `isDemo`, `isPlaceholder`, `isMock`, `isLocalOnly` or `isSimulated`. Use `requireLiveId` for resource identifiers supplied by UI/demo models. `isUuid`, `MinorAmount`, `requireCurrencyCode`, `parseApiDateTime`, `decodeStrictEnum` and `decodeCustomerPage` provide shared contract checks. A page decoder rejects non-advancing offsets and can de-duplicate by ID.

## Limitations

The existing `FajiAuthClient.request` returns JSON objects only; current Customer API page/detail responses use object envelopes. If a future endpoint returns a top-level JSON array, extend the shared auth client in a focused change to support `Object?` responses while retaining token rotation and 401 handling. The existing HTTP client has no abort/cancellation API, so caller cancellation is not currently supported; timeout stops awaiting and does not guarantee underlying socket cancellation. The in-memory duplicate guard only prevents concurrent duplicate calls in one client instance; server idempotency remains the transactional guarantee.
