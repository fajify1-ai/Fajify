# Zero-cost-first mapping

The target Google Maps Platform bill is $0. GPS and manually entered WGS84 coordinates work independently of Google. PostgreSQL/PostGIS supplies geographic filtering and distance sorting from approved, published locations. Map rendering, text search and reverse geocoding are optional. There are no autocomplete, directions, route matrix or navigation calls in this feature.

## Application limits

| Operation | API runtime setting | Default | Maximum accepted value |
| --- | --- | --- | --- |
| Interactive Maps JavaScript loads | `FAJI_MAPS_WEB_MONTHLY_LIMIT` | 0 | 9,000 |
| Places API (New) Text Search Pro | `FAJI_MAPS_SEARCH_MONTHLY_LIMIT` | 0 | 4,500 |
| Geocoding API reverse lookups | `FAJI_MAPS_REVERSE_MONTHLY_LIMIT` | 0 | 9,000 |

An unset, zero or invalid limit closes that operation. Start with all three at zero. Enable each operation only after verifying the current pricing, console quotas and account-wide usage. A shared Postgres counter atomically reserves each attempt before starting any provider request or web SDK load. Reservations are independent per operation and roll over on the first day of the month in America/Los_Angeles. Failed attempts remain counted because an upstream request may have been billable. The API fails closed if the counter is unavailable.

Signed-in web clients call `POST /api/v1/mapping/web-load` only on **Open interactive map**. Browsing lists, viewing approval records, selecting GPS and changing marker pages do not automatically start or reload the SDK. A client-side Google error leaves the underlying view usable. The optional lookup route makes a single provider call after a deliberate submission. HTTP 429 means an allowance is exhausted. HTTP 503 means that feature is disabled or unavailable. Business users can continue entering address fields and confirming GPS or manual coordinates. Customers can continue browsing and using PostGIS filters. Admin can still review stored coordinates.

Apply migration `0122_mapping_monthly_usage.sql` and refresh the database runtime grants. All API replicas spending the same allowance must use the same counter database. Inventory all other projects, environments and apps under the billing account that may use the same SKUs. Never reset the active counter on redeploy, restore or key rotation. After a restore that may lose usage rows, leave optional operations disabled until billing usage is reconciled.

## Google Cloud setup

- Check the current [SKU pricing](https://developers.google.com/maps/billing-and-pricing/pricing) and [billing and quota guidance](https://developers.google.com/maps/billing-and-pricing/manage-costs). The ceilings above are conservative relative to the standard 10,000 Dynamic Maps, 5,000 Text Search Pro and 10,000 Geocoding monthly free-use tiers. Verify current terms, SKU classification and other consumption for the actual billing account before enabling anything.
- Establish a dedicated project and allocate usage across all keys, projects and client builds on the billing account. In **Google Maps Platform → Quotas**, set enforceable quotas for each applicable billable request metric. For example, if isolated and unused elsewhere, an enforceable daily limit of 300 Dynamic Maps loads, 150 Text Search requests and 300 Geocoding requests fits those tiers even in a 31-day month. Use lower quotas for shared SKUs or if the available quota metric counts a different unit. A per-minute quota and billing alerts alone cannot cap monthly spend. If a hard daily or equivalent safe cap is unavailable, leave that feature disabled.
- Restrict the browser key `NEXT_PUBLIC_FAJI_GOOGLE_MAPS_KEY` to Maps JavaScript API and exact HTTPS referrers for the intended web builds. Keep it out of builds until the project quota is verified. Use a separate secret `FAJI_GOOGLE_MAPS_SERVER_KEY` for authorized server egress IPs, restricted to Places API (New) and Geocoding API as applicable. Keep the server key in the API secret configuration.
- For future Flutter applications, use the official `google_maps_flutter` plugin to render with the native Google Maps SDKs. Use distinct Android and iOS keys restricted to their respective Maps SDKs. Restrict Android keys by package name and signing certificate SHA-1 and iOS keys by bundle identifier. Check that the native Maps SDK SKU is free for the intended usage before enabling it. Use device GPS and the existing Fajify GET discovery endpoints. Keep optional search on the Fajify API and its shared budget. Keep paid native features disabled.
- Use usage dashboards and budget alerts to detect abnormal use. A browser key can be used independently of the app's reservation endpoint, subject to Google's restrictions. Google Cloud quotas provide the external enforcement layer. Optional operations stay off until that layer is configured and verified. Billing-account enrollment, paid plans, and chargeable features require separate authorization.

The API's `PlaceSearch` interface and separate web renderer keep provider integrations replaceable. GPS, coordinates, approvals, publication, and discovery contracts continue to work with the optional providers disabled.
