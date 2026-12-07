# Business locations and customer discovery

Use `https://api.fajify.com/api/v1`. The versioned REST schema lives in [OpenAPI](../../packages/api_contracts/openapi.json). Mobile clients use their existing audience-bound bearer sessions. Web uses its existing same-origin proxy and session cookies.

| Audience | Method and path | Result |
| --- | --- | --- |
| Business owner or manager | GET `/businesses/{business}/branches/{branch}/location` | Approved location, current proposal and recent revision history |
| Business owner or manager | PUT `/businesses/{business}/branches/{branch}/location/draft` | Save proposed location with optimistic revision |
| Business owner or manager | POST `/businesses/{business}/branches/{branch}/location/{id}/submit` | Submit an exact saved revision and create a notification |
| Business | POST `/business/onboarding/location-search` | Text search with `query`, or reverse lookup with `latitude` and `longitude` |
| Admin, governance read | GET `/admin/governance/location-reviews` | Pending requests with current and proposed locations, paginated by `limit` and `offset` |
| Admin, governance write | POST `/admin/governance/location-reviews/{id}/decision` | Approve or reject with a reason under existing privileged Admin authentication |
| Customer discovery | GET `/discovery/venues` | Existing published venue discovery, including branch coordinates and optional distance |

Send both finite WGS84 coordinates and an explicit address, city, area and landmark. The landmark can be an empty string. Example draft:

```json
{"revision":0,"address":"12 Example Road","city":"Lagos","area":"Ikeja","landmark":"","latitude":6.5244,"longitude":3.3792}
```

Revision zero opens a draft. Subsequent updates send the current draft revision. Submit with `{"revision":1}` using the revision actually returned by the save. Review with the submitted revision, `decision` (`approved` or `rejected`), and a reason of 8–500 characters. Active drafts and submissions are unique per branch. A matching submit or decision replay returns the prior result. Stale revisions and conflicting decisions fail with HTTP 409. Invalid input returns 400, missing authentication 401, and insufficient audience, ownership or scope 403. An unavailable provider returns 503.

The existing approved data remains visible during draft, pending and rejected states. Rejection records the reason and a business can start a new draft. Approval updates branch address and public coordinates in one transaction, records the decision, and preserves publication and approval gates. Submission and decisions appear in Business notifications. Initial onboarding uses the existing draft and submission routes. Coordinates are stored in the submitted snapshot and copied on Admin approval into an initial branch or an unconfigured setup branch with a unique matching address. Existing configured locations and ambiguous matches are preserved. The owner can use Location & Contact to submit a specific branch for review. Legacy applications can be reviewed and legacy branches without coordinates can acquire a reviewed pin in Settings.

For Flutter, use native map and permission APIs for GPS, pin selection and rendering. Confirm the pin before saving. Store business revisions returned by the API, refresh on 409 and display status and review reasons exactly as reported. Customer discovery accepts paired `latitude` and `longitude` with optional `radiusKm`; the API calculates and sorts by distance when coordinates are supplied. Plot returned branch coordinates independently, omit missing pins and use the existing venue ID for details. Customer GPS is used for the current discovery request.

## Deployment and rollback

Apply forward-only migration `0121_branch_location_reviews.sql` and refresh runtime grants using the existing migration and grant commands. Back up the database before migration. Preserve user records, volumes and existing image tags. Deploy only the API, unified Customer/Business preview and Admin images from the validated release. Verify onboarding, branch update review and published discovery with synthetic data. Roll back to the previous API and web images if needed and retain the additive migration and recorded reviews. During rollback, disable location editing paths if the previous release permits bypassing review.

Set `FAJI_GOOGLE_MAPS_SERVER_KEY` only in the API secret configuration. Restrict it to Places API (New) and Geocoding API and to authorized egress IPs where available. Provide `NEXT_PUBLIC_FAJI_GOOGLE_MAPS_KEY` at web build time, restricted to the Maps JavaScript API and intended preview and Admin HTTP referrers. Use separate credentials for Android package/signing fingerprint and iOS bundle ID when native mapping is integrated. Enable Google billing and configure quotas. Required Google endpoints include `places.googleapis.com`, `maps.googleapis.com` and browser static assets from `maps.gstatic.com`. Authentication, drafts and list browsing remain available during provider outages. An unavailable map is displayed explicitly.

## Acceptance

Local acceptance passed 272 workspace tests and 20 disposable PostgreSQL/PostGIS tests across the web-completion and marketplace suites. The database suite checked onboarding correction and approval, initial branch provisioning, direct-edit rejection, old-location visibility during review, scoped decisions, notifications, distance sorting and branch deactivation. Chromium verified geolocation denial and success, persisted coordinates, the review layout at 390, 768 and 1440 pixels, and a Settings → Location & Contact submission that became current after Admin approval.

The local browser used the missing-provider fallback. Live Google search, map panning and marker placement, and post-deployment discovery still require restricted Google keys and access to the deployed services.
