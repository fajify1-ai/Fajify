# Customer orders and cart integration

## Feature entry points

- Build `FajiAuthCustomerTransport` with the customer `FajiAuthClient` and inject it into `ApiCustomerCartRepository` and `ApiCustomerOrdersRepository`.
- Observe `CartController` for `CartLoadState`, `cart`, and `errorMessage`. Call `load(subject)` after authentication; call `clearAccount()` as soon as sign-out or account switching begins.
- Cart actions are `add(catalogueId)`, `remove(catalogueId)`, and `setQuantity(catalogueId, quantity)`. The controller uses optimistic intent replay after one revision conflict and refreshes server quotes after every save.
- Read `CustomerCart.subtotalMinor` as `BigInt` and `currency` together. It is null when a quote is missing or the cart mixes currencies. `checkoutEnabled` comes directly from the server and is currently false.
- Prepare one branch order with `CreateOrderRequest.fromBranchCart(cart, branchId:, requestKey:)`. This includes only quoted cart lines for that branch and uses the quoted `price_minor` as each `expectedPriceMinor`. Present any other branch separately.
- Observe `OrdersController`; call `loadHistory`, `detail`, `cancel`, and `submit`. A request key must remain unchanged when reconciling an ambiguous order submission. Do not create a replacement key just because a call timed out.
- Order totals, statuses, and cancellation results are server responses. Do not infer a placed order from cart totals.

## Shared API foundation transport requirement

`CustomerApiTransport.send` is the feature boundary. The replacement adapter must use the existing Better Auth secure session and customer audience, not read/store credentials independently. It receives `expectedSubject` and must reject if the current identity differs before sending and after completion. It must return decoded JSON objects and retain HTTP status semantics:

- `401` unauthenticated/session invalid; `403` forbidden; `404` resource unavailable; `409` cart revision, price, stock, or state conflict; `400`/`422` validation; timeout/network; and `5xx` unavailable.
- The current `FajiAuthClient.request` is reusable for authenticated requests, but its thrown exception does not expose `404` or `409` status codes. Its current adapter therefore cannot enable revision-conflict replay or distinguish a not-found result. The API foundation should expose typed status errors (including `statusCode`) at this narrow boundary.
- Transport timeout is an unknown result for `POST /orders`. The request object retains its key. Reconcile by retrying the same payload with the same key; the server fingerprints and replays the prior order for that key.

## Contract and product limitations

The cart routes are implemented by `WebCustomerController` and return `{data: {revision, items, quotes, checkoutEnabled}}`. A cart line is `{catalogueId, quantity}`. The PUT uses `{revision, items}` and the server returns `409` for a stale revision. Quotes include snake-case `branch_id`, names, media, string `price_minor`, and currency.

Orders use `CustomerController`: create with `{branchId, requestKey, items:[{catalogueId, quantity, expectedPriceMinor}]}`; history is `?limit=&offset=`; detail and cancellation use UUID order IDs. Creation permits one branch only. Supported status values are `placed`, `accepted`, `preparing`, `ready`, `fulfilled`, and `cancelled`. Price and order totals are minor-unit strings, with the backend authoritative for final totals.

The confirmed contract does not establish delivery addresses, delivery charges/zones, courier assignment/tracking, delivery ETA, or fulfillment-mode selection. `checkoutEnabled: false` means the app must not present combined cart checkout. The existing order placement route remains available for its backend-supported merchant workflow. Payment intents, paid holds, verified checkout, refunds, and ticket issuance are outside this integration.
