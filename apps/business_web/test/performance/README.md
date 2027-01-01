# Business V2 synthetic checks

Use a disposable checkout. Install the locked workspace with pnpm 9.15.9 and filter @faji/business-web... including its dependencies. From apps/business_web run the production build, then serve on loopback with the fixture environment only.

```sh
npm run build
FAJI_API_URL=http://127.0.0.1:3398 FAJI_ALLOW_INTERNAL_HTTP=true FAJI_WEB_ORIGIN=https://localhost node_modules/.bin/next start -H 127.0.0.1 -p 3132
```

Set CHROMIUM_PATH to a compatible Chromium executable. Run these separately while the server is running.

```sh
node test/performance/measure.cjs 3132
node test/performance/matrix.cjs
node test/performance/dashboard.cjs
```

Dashboard starts a synthetic identity endpoint on loopback and intercepts browser API reads. Use exclusively with the local fixture server. The candidate assertions cover no speculative ticket order/reservation reads, no rapid repeat availability read, signed-out redirect and a simulated persisted page restoration after revocation. For the original build omit candidate assertions and reload directly after revocation. This does not exercise real cookie issuance, browser cache admission, or database authorization.

## Observations

Cold Chromium 133, 390 × 844, 80 ms latency, 500,000 B/s download, 200,000 B/s upload. Single local traces against a01bb9d and 7f7788f. Encoded subresources exclude HTML. Long tasks were zero in both traces.

|Metric|Original|Candidate|
|---|---:|---:|
|Welcome resources / bytes|18 / 1,315,495|17 / 542,943|
|Welcome FCP / LCP ms|308 / 1440|384 / 1200|
|Welcome CLS|0|0.00403|
|Login resources / bytes|19 / 922,967|20 / 702,868|
|Login FCP / LCP ms|400 / 400|396 / 396|
|Login CLS|0.00027|0.00027|
|Login artwork response end ms|2057|1620|
|Dashboard Next first load JS|325 kB|295 kB|

The login inputs mounted at 350 and 356 ms. Artwork continued loading afterward. A deferred login card was not reproduced. The first welcome slide is eager. Later slides can still incur the first fetch on touch. Check artifact fidelity and font swaps on real devices before release.

Ticket fixture with workspace delayed 160 ms and remaining responses delayed 80 ms, no network throttle. Initial calls fell from 14 to 8 and totals through Events → Home twice from 30 to 12. Click to tab attribute in ms was 35/24/27/30 and 37/25/28/14. This includes automation overhead and excludes final paint. No field latency conclusion follows.

## Request boundaries

Root and registration consult optionalIdentity, with login and recovery served by the auth shell. The shared auth form handles verification and session establishment. Dashboard and onboarding use requireIdentity. Workspace checks memberships, session selection and active branches. The business workspace and branch list read in parallel. Home consumes overview, finance, catalogue and availability plus restaurant orders and reservations where needed. Events and store previews reuse branch context. Menu and booking edits retain explicit reloads. Account, notification and payout flows keep their existing endpoints and validation. Only three seconds of navigation freshness applies to successful in-memory catalogue and availability reads. There is no persisted payload cache. The same-origin platform proxy and upstream API remain responsible for authorization.

The matrix covers welcome to login and back, reduced motion, input focus and horizontal fit in two themes at three widths. It does not validate actual OTP delivery, registration completion, payments, authorized business switching with live data, or real-device image equivalence.
