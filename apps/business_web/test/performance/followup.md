# Business V2 follow-up QA

Baseline Business a01bb9d and QA build from 71b9ad1 plus the two changes in this branch. Both authenticated sites used the same aade412 API candidate to isolate client effects. This is local Chromium 133 evidence, with 80 ms network latency and 500,000/200,000 bytes per second down/up. Three observations per cell. Times are medians in ms (min–max). Desktop browser viewport emulation gives no physical-device guarantee. No deployment.

## Home and Events

The loopback API used real Better Auth cookies behind HTTPS, two branches and a distinct concert in each. The first response is the first animation frame with a nonempty destination section. Content timing starts at the captured click, checks a viewport-visible Lagoon concert text node in the destination and waits two more animation frames. Counts exclude initial loading. Each width ran three immediate round trips. These numbers describe warm inventory and do not promise that latency after a long idle period. A catalogue refresh still revalidates inventory.

|Width|Destination|Original first response|QA first response|Original label|QA label|
|---|---|---|---|---|---|
|390|Events|14 (13–15)|15 (15–16)|213 (213–214)|47 (45–47)|
|390|Home|14 (13–14)|15 (14–15)|130 (129–130)|47 (47–49)|
|820|Events|15 (14–17)|14 (7–18)|131 (130–214)|47 (40–48)|
|820|Home|14 (12–14)|15 (14–15)|130 (128–131)|48 (47–56)|
|1440|Events|15 (14–17)|14 (13–15)|131 (130–214)|47 (46–47)|
|1440|Home|14 (11–15)|13 (12–14)|129 (128–130)|46 (45–46)|


Across all widths, the six switches per width triggered 12, 12 and 11 event requests originally and zero in QA. The list and Home now share the same in-memory scoped read. No browser storage or shared response cache was added. The test then delayed East catalogue reads by 600 ms, switched back after 130 ms and entered East again. Each width recorded one cancelled catalogue request and zero sampled frames containing the wrong concert. A separate two-business chooser test delayed catalogue reads by 550 ms and observed zero frames with the previous concert.

## Welcome to login

Fresh browser context, touch on the rendered Welcome link. After the click, the form metric waits for the password field to have height plus two animation frames. Artwork waits for decode plus two frames. These are separate because the artwork can load later.

|Width|Original form|QA form|Original artwork|QA artwork|
|---|---|---|---|---|
|390|131 (130–131)|129 (129–129)|1064 (1063–1081)|795 (782–812)|
|820|133 (130–139)|130 (128–145)|1082 (1079–1111)|795 (778–795)|
|1440|137 (130–138)|134 (131–145)|1071 (1070–1096)|794 (789–799)|

## Direct page traces

Each run uses a fresh context followed by a second visit in the same context. Widths 390, 820 and 1440 have heights 844, 1180 and 900. FCP is first contentful paint. LCP is largest contentful paint. Browser transfer size includes headers and excludes the top-level document. The raw file also includes font and JS counts, image completion, layout-shift sources and long tasks.

|Width|Page|Visit|Original FCP|QA FCP|Original LCP|QA LCP|Original max CLS|QA max CLS|
|---|---|---|---|---|---|---|---|---|
|390|/|cold|300 (296–304)|304 (296–308)|1428 (1400–1432)|1120 (1116–1124)|0.00403|0.00000|
|390|/|repeat|108 (104–112)|120 (120–124)|120 (116–128)|184 (124–188)|0.00090|0.00000|
|390|/login|cold|380 (380–384)|380 (376–388)|380 (380–384)|380 (376–388)|0.00027|0.00027|
|390|/login|repeat|116 (112–120)|124 (124–128)|116 (112–120)|124 (124–128)|0.00059|0.00059|
|820|/|cold|300 (300–308)|308 (308–332)|1436 (1436–1436)|1128 (1116–1128)|0.00000|0.00000|
|820|/|repeat|112 (112–120)|124 (120–128)|144 (120–196)|188 (180–196)|0.00022|0.00000|
|820|/login|cold|388 (384–388)|388 (384–472)|388 (384–388)|388 (384–472)|0.00010|0.00010|
|820|/login|repeat|124 (124–124)|140 (136–148)|124 (124–124)|140 (136–148)|0.00022|0.00022|
|1440|/|cold|304 (304–308)|312 (308–312)|1432 (1428–1440)|1128 (1116–1136)|0.00000|0.00000|
|1440|/|repeat|120 (120–124)|128 (128–128)|148 (128–184)|188 (184–188)|0.00013|0.00000|
|1440|/login|cold|388 (384–424)|392 (388–400)|388 (384–424)|392 (388–400)|0.00006|0.00006|
|1440|/login|repeat|120 (116–124)|136 (136–176)|120 (116–124)|136 (136–176)|0.00013|0.00013|

The first candidate had phone Welcome FCP 384 (380–392) and CLS 0.00403. The QA build removes the competing image preload and specifies the logo aspect ratio. Login still uses high priority for its artwork. SSIM against the original full-size JPEGs using ffmpeg was 0.9681 host, 0.9778 busy, 0.9555 stage and 0.9799 bottles. Compression is lossy. No physical screen or pixel-perfect parity claim.

## Other authenticated routes

Before the inventory-only change, the same API served populated restaurant data to both clients. One loop visited each route three times at each width. The marker was a visible route-specific phrase followed by two animation frames. Menu used the branch's actual item name. Other markers were the reservation introduction, withdrawal summary label, security settings link and revenue label. These Playwright wall times include action overhead and do not measure all secondary fetches.

|Width|View|Original|Candidate|
|---|---|---|---|
|390|Reservations|85 (76–151)|69 (66–70)|
|390|Menu|83 (66–182)|66 (64–67)|
|390|Earnings|69 (66–98)|83 (66–84)|
|390|Account|104 (81–150)|83 (67–84)|
|390|Home|121 (67–180)|67 (65–67)|
|820|Reservations|82 (77–83)|78 (66–84)|
|820|Menu|67 (66–67)|66 (65–68)|
|820|Earnings|66 (66–67)|82 (67–84)|
|820|Account|82 (66–82)|83 (67–84)|
|820|Home|84 (66–100)|67 (66–68)|
|1440|Reservations|83 (77–83)|78 (67–81)|
|1440|Menu|67 (66–83)|67 (66–67)|
|1440|Earnings|83 (66–84)|67 (66–67)|
|1440|Account|84 (83–84)|84 (66–100)|
|1440|Home|83 (67–83)|82 (67–86)|

## Regression and security evidence

Both apps passed npm run lint, npm run typecheck and npm run build. API npm test passed 263 tests. Business passed 84 tests using TSX_TSCONFIG_PATH=test/tsconfig.json node --import tsx --test test/*.test.ts because this workspace disallows the tsx CLI's Unix IPC socket. The Next build warns that the Next ESLint plugin is absent.

PostgreSQL 16.16 and PostGIS 3.7.1 ran on loopback with a disposable marker and distinct owner and runtime roles. The API release's 94 migration scripts applied and replayed with no pending changes. There was no schema change. The API test command was node --import tsx --test --test-concurrency=1 with the database test files. All 57 cases passed after isolating fixtures. Nine authorization, business membership and Better Auth cases included suspended and expired sessions. Event door, merchant activity, custom roles, simulated settlement and ticket links passed one each. Payment simulation passed 19 and web completion passed 24. The Better Auth suite needs its own empty auth database. Use separate marked m5 databases for suites pinning different financial environments or inserting singleton settings. Sharing that state initially gave failures. Email stayed in a loopback SMTP sink and payment transport was simulated.

Browser scenarios covered direct URL denial, secure HttpOnly SameSite=Lax cookies, login and resume, two-branch menu isolation, changing publication and verifying after reload, reading notifications, marking all as read, sign-out, Back, rejected replay of a revoked cookie and a second account denied the first branch with HTTP 403. With session revocation followed by a branch change, a scoped read returned 401, the sign-in prompt appeared and no concert from either branch was seen in sampled frames. Simulated mode sometimes returned 403 for the gated live-settlement read. No live withdrawal was attempted. Registration, email OTP, recovery, encryption, eligibility, ticket issuance, refunds and payout gate checks used API integration fixtures. They were not full interactive browser journeys. Chromium's real Back navigation returned to login without restoring from its back-forward cache. The persisted-event test was synthetic. Hardware, real mail delivery, production latency, field INP, actual back-forward cache restoration and a full visual reference comparison remain open.

### Dependency review

An npm registry advisory lookup for installed public package versions returned entries for Next 15.5.28, cross-spawn 7.0.6, js-yaml 4.3.2, minimatch, glob, semver, terser and @isaacs/nonrecursive-glob-match. This includes build dependencies and is not a reachability assessment. Review Next image, Edge cookie and forwarded response advisories GHSA-7qx7-33qx-rqx2, GHSA-f3mh-rxg3-f5g2 and GHSA-pc58-hwjq before release. Also review Windows process execution and YAML parsing in tooling. No package changes, migrations, provider configuration or policy changes were made here. The API wire contract is unchanged. No native client or production integration sign-off is implied.

### Repeat the public checks

Start the original production build on 127.0.0.1 port 3131 and the candidate on port 3132. From apps/business_web with CHROMIUM_PATH set, run node test/performance/profiles.cjs and node test/performance/cold.cjs separately. profiles.jsonl is the captured direct-visit dataset. The authenticated timings require the separate local API and synthetic fixtures. The earlier dashboard.cjs is a lightweight mock guard check and cannot reproduce authenticated render timings.
