# Business pre-release dependency review

This branch starts at 3d9bc6f. The API candidate starts at aade412 and keeps its own lineage. No deployment, production testing, shared tooling upgrade or payment change was performed.

## Runtime findings

- Business now pins Next 15.5.31. GitHub lists 15.5.29 as the first patched release in this major for all three advisories below. That build failed resolving the dynamic loader in this workspace. The next published stable patch, 15.5.31, built and passed. The Business TypeScript project resolves next/server locally so the shared request types agree with the framework used by this app. Other importers retain their lock resolutions.
- The standalone production tree contains one Next version and @next/env at 15.5.31. The source workspace still contains 15.5.28 for other clients, including the shared packages' own installations. Publish the verified standalone artifact with its public and static assets. Do not infer that other apps have been upgraded.
- The server-side image optimizer was potentially exposed under self-hosting despite the UI using plain image tags, no configured remote patterns and no opt-in to SVG processing. The patch covers it. The generated middleware manifest has neither Edge functions nor middleware. The auth proxy writes policy-checked Better Auth cookies using ordinary Response headers. It rejects Domain cookies, requires HttpOnly and SameSite=Lax, requires Secure on HTTPS, strips private token fields and sets no-store. Neither that proxy nor the platform proxy returns a fetched Response unchanged. Platform JSON is parsed and reconstructed, and the public JPEG path checks type and size before returning a new body. Neither proxy copies arbitrary upstream framing headers. The Edge and unchanged-response conditions were not identified in those routes.
- Sharp 0.35.5 still brings semver 7.8.5 into standalone output. Sharp uses Node, package and libvips versions and package-controlled ranges. No request-supplied semver range was identified. The patched 7.8.6 release should be taken in shared dependency maintenance. The same Sharp snapshot is used by unrelated apps, so this is a remaining flagged dependency.
- The Nest API's Better Auth 1.7.25 snapshot no longer selects optional Next and React peers. Its frozen production graph had no Next, React or semver. Runtime js-yaml 5.5.0 under Swagger is outside the affected 4.x range. The API code and external contract are unchanged. A future lock regeneration must check the optional peer graph again.
- The remaining installed findings below are in build or development tools for the inspected targets. Windows process spawning and YAML parsing should be patched in the tooling graph. Do not pass untrusted project inputs to the build. Shared root overrides of glob and minimatch affect other clients. Full glob coverage requires a major upgrade. Review those overrides and migrate the tooling as one independently tested change.

## Primary advisory checks

The npm registry bulk advisory endpoint was queried for the installed public versions, then each unique ID was checked against the GitHub advisory API. The table gives the registry range and GitHub's first fixed release for the relevant line. It includes development tools. Multiple rows for one package must be considered together. The installed tooling versions were cross-spawn 7.0.6, js-yaml 4.3.2, minimatch 11.0.8, @isaacs/nonrecursive-glob-match 1.1.0, glob 14.0.6 and terser 5.51.2.

|Package|GitHub advisory|Severity|Affected range|First fix|
|---|---|---|---|---|
|@isaacs/nonrecursive-glob-match|[GHSA-69rp-mmxg-f33g](https://github.com/advisories/GHSA-69rp-mmxg-f33g)|moderate|>=1.0.1 <=1.1.10|1.1.11|
|cross-spawn|[GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m)|critical|>=7.0.0 <7.1.0|7.1.0|
|cross-spawn|[GHSA-m6qr-m48x-3xhh](https://github.com/advisories/GHSA-m6qr-m48x-3xhh)|high|>=7.0.4 <7.1.0|7.1.0|
|cross-spawn|[GHSA-w3gc-668g-rf8f](https://github.com/advisories/GHSA-w3gc-668g-rf8f)|high|>=7.0.0 <7.1.1|7.1.1|
|js-yaml|[GHSA-2xrw-5p2q-h55j](https://github.com/advisories/GHSA-2xrw-5p2q-h55j)|high|>=4.0.0 <4.3.3|4.3.3|
|minimatch|[GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w)|low|>=11.0.6 <=11.0.9|11.0.10|
|minimatch|[GHSA-p9q2-3w37-w9wr](https://github.com/advisories/GHSA-p9q2-3w37-w9wr)|moderate|>=11.0.0 <11.0.25|11.0.25|
|minimatch|[GHSA-49wm-jrhm-7jr8](https://github.com/advisories/GHSA-49wm-jrhm-7jr8)|low|>=11.0.3 <=11.0.11|11.0.12|
|minimatch|[GHSA-2mvf-44v5-7m6v](https://github.com/advisories/GHSA-2mvf-44v5-7m6v)|low|>=11.0.6 <=11.0.10|11.0.11|
|minimatch|[GHSA-69rp-mmxg-f33g](https://github.com/advisories/GHSA-69rp-mmxg-f33g)|moderate|>=11.0.0 <=11.0.22|11.0.23|
|minimatch|[GHSA-x3pc-7mcg-p4r2](https://github.com/advisories/GHSA-x3pc-7mcg-p4r2)|moderate|>=11.0.8 <11.0.14|11.0.14|
|next|[GHSA-7qx7-33qx-rqx2](https://github.com/advisories/GHSA-7qx7-33qx-rqx2)|moderate|>=15.0.0 <=15.5.28|15.5.29|
|next|[GHSA-f3mh-rxg3-f5g2](https://github.com/advisories/GHSA-f3mh-rxg3-f5g2)|moderate|>=15.0.0 <=15.5.28|15.5.29|
|next|[GHSA-pc58-hwjq-p385](https://github.com/advisories/GHSA-pc58-hwjq-p385)|moderate|<=15.5.28|15.5.29|
|semver|[GHSA-rfgr-cjwv-66j6](https://github.com/advisories/GHSA-rfgr-cjwv-66j6)|moderate|>=7.0.0 <7.8.6|7.8.6|
|glob|[GHSA-ph72-6qx5-m2gq](https://github.com/advisories/GHSA-ph72-6qx5-m2gq)|moderate|>=10.4.0 <=15.0.4|15.0.5|
|glob|[GHSA-c2rc-mfgr-7g6v](https://github.com/advisories/GHSA-c2rc-mfgr-7g6v)|moderate|>=14.0.0 <14.0.9|14.0.9|
|glob|[GHSA-hp5p-9wvv-f553](https://github.com/advisories/GHSA-hp5p-9wvv-f553)|moderate|>=14.0.6 <14.0.8|14.0.8|
|glob|[GHSA-w4g8-mp59-hhc3](https://github.com/advisories/GHSA-w4g8-mp59-hhc3)|low|>=9.2.0 <15.0.14|15.0.14|
|terser|[GHSA-6jpm-p5cq-9q44](https://github.com/advisories/GHSA-6jpm-p5cq-9q44)|moderate|>=5.0.0 <5.51.3|5.51.3|


## Repeated browser verification

Local Chromium 133 at 80 ms latency, 500,000 bytes/s down and 200,000 up. The original column is the QA candidate 3d9bc6f, the patched column this release. Each cell reports the median of three observations with the observed minimum and maximum in ms. See security-profiles.jsonl for raw traces, including CLS and long tasks. The same profiles.cjs and cold.cjs scripts run against the original and patched production builds on ports 3131 and 3132.

The logo was the repeat Welcome LCP element. Its max-age=0 response and the first background incurred conditional requests. Only those two public paths now have a one-hour lifetime. The browser transferred zero bytes for them on measured repeat visits. Replacing either file in place could take up to one hour to reach a returning browser. Protected responses remain uncached.

|Width|Page|Visit|Original FCP|Patched FCP|Original LCP|Patched LCP|
|---|---|---|---|---|---|---|
|390|/|cold|308 (308–320)|308 (304–312)|1124 (1116–1128)|1116 (1116–1128)|
|390|/|repeat|116 (116–124)|120 (116–144)|144 (140–188)|120 (116–144)|
|390|/login|cold|388 (384–404)|384 (380–384)|388 (384–404)|384 (380–384)|
|390|/login|repeat|128 (124–128)|124 (124–132)|128 (124–128)|124 (124–132)|
|820|/|cold|308 (304–316)|308 (308–312)|1128 (1128–1132)|1128 (1120–1132)|
|820|/|repeat|128 (124–128)|140 (124–140)|184 (148–188)|140 (124–140)|
|820|/login|cold|396 (388–420)|400 (392–420)|396 (388–420)|400 (392–420)|
|820|/login|repeat|140 (132–148)|136 (136–152)|140 (132–148)|136 (136–152)|
|1440|/|cold|312 (308–320)|312 (312–312)|1132 (1132–1136)|1140 (1128–1156)|
|1440|/|repeat|128 (124–132)|128 (128–128)|188 (188–188)|128 (128–128)|
|1440|/login|cold|392 (392–416)|400 (400–412)|392 (392–416)|400 (400–412)|
|1440|/login|repeat|144 (136–144)|140 (136–144)|144 (136–144)|140 (136–144)|

### Cold Welcome tap to login

The form metric checks the password field's layout and two animation frames. The artwork metric waits for image decode and two frames.

|Width|Original form|Patched form|Original artwork|Patched artwork|
|---|---|---|---|---|
|390|130 (126–145)|130 (127–130)|793 (779–797)|781 (777–797)|
|820|130 (130–130)|132 (131–150)|797 (797–799)|797 (795–814)|
|1440|132 (132–145)|131 (130–132)|828 (795–829)|786 (762–788)|

### Populated local ticket workspace

The first response is a nonempty destination section on an animation frame. The content metric waits for the correct concert name inside the destination viewport and two animation frames. Each run used real local HTTPS login, synthetic identities and PostgreSQL fixtures, three immediate Home and Events round trips, then a delayed branch read with a switch back.

|Width|Destination|Patched first response|Patched concert|
|---|---|---|---|
|390|Events|14 (14–15)|47 (47–47)|
|390|Home|14 (14–14)|47 (47–47)|
|820|Events|14 (13–14)|47 (47–47)|
|820|Home|13 (12–14)|46 (45–47)|
|1440|Events|14 (13–15)|47 (46–47)|
|1440|Home|15 (14–15)|46 (46–47)|

The three profiles had zero additional inventory requests during rapid toggles, one cancelled delayed catalogue read each and zero sampled wrong-concert frames. Other checks covered a second business, authenticated menu writes and reload, reservations, earnings and account navigation, notification reads, sign-out, Back, revoked-cookie replay, a mid-switch 401 and cross-account 403. Simulated payment mode kept live settlement gated. Chromium did not restore a persisted history entry during actual logout.

### Regression commands

- pnpm 9.15.9 filtered frozen installs for both target graphs.
- npm run lint, npm run typecheck and npm run build for both apps. Next warned the Next ESLint plugin was not configured.
- Business TSX_TSCONFIG_PATH=test/tsconfig.json node --import tsx --test test/*.test.ts passed 84 tests. Shared web auth and UI node --conditions=react-server --import tsx --test test/*.test.ts passed 16 and 22 tests respectively.
- API npm test passed 263 tests. Its ten database test files passed 57 cases in disposable PostgreSQL 16 databases with PostGIS and distinct roles. All 94 migrations replayed without pending work. No provider traffic or production data was used.
- Physical devices, actual production traffic, live mail delivery, native app compatibility in the field and genuine persisted browser restoration remain unverified.
