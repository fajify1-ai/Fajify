# Flutter API Client

Shared public read transport for Flutter applications in this workspace.

`PublicApiClient` builds `/api/v1` URLs from the configured `API_BASE_URL`,
performs GET-only JSON requests, blocks redirects, applies a timeout, and maps
transport and HTTP errors to sanitized `ApiFailure` values. It sends no session
token or cookie. TLS verification uses the platform defaults.

Endpoint-specific DTO decoding and repository policy remain in the consuming
feature package.
