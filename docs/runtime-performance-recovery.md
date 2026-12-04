# Runtime delivery and conversation continuity

## Baselines

All changes target `dev/geo-agent-immersive-guidance`. The same fixture and distribution artifact names were used for each compatible revision.

| Baseline | SDK | Backend | Dashboard |
|---|---|---|---|
| Before Geo | `d8913a7` | `23cdd9c` | — |
| Initial immersive guidance | `533e176` | `4901848` | — |
| Starting branch | `faab0db` | `19c9b42` | `5218c5c` |

## Confirmed causes

- The Experiences script had to finish loading before the client requested the manifest. Geo added a third serial dependency because the launcher needs its own script after successful eligibility.
- The manifest performed one published-version read and one impression read per ordinary experience. The impression read returned rows from every visitor. Both costs existed before Geo and grew with catalog size and history.
- Geo restoration could put its script and authorization request on the delivery path for checklists and ordinary experiences. Route liveness checks also gated route handling. The updated SDK delivers the checklist and reconciles the launcher before a restoration can claim the shared experience renderer. It waits only when the claim and the next ordinary experience could use that renderer. Active Geo-owned steps still require a successful check before progression on the new route.
- The mounted chat invalidated restored state on SPA navigation and could receive a route-specific denial while re-fetching history. That denial removed the previous tab state. A temporary manifest server error also looked like a manifest with no eligible agent. The fixture reproduced chat loss on both immersive baselines. Production traces would be needed to determine which agent IDs, revisions and persistence settings were involved in the reported incident.

## Delivery changes

The core starts the manifest and Experiences script together for CDN installs. The runtime consumes the initial request when its site, identity, session, page, trigger and active ordinary guide still match. Route or identity changes invalidate pending delivery. Matching evaluations share work. An analytics ingestion acknowledgement schedules a fresh read after any in-flight read so that newly committed events can affect targeting. Event leases are revalidated in groups of four and retain their original expiry. The existing periodic Geo refresh reuses a compatible pending read.

The Backend joins published definitions and reuses them for checklist delivery. It applies inexpensive filters, reads only required visitor-specific impression columns, and skips impression queries for unrestricted candidates. It reuses segment membership for the current request and resolved visitor. The impression predicate retains the existing anonymous-or-resolved-user matching, including continuing an eligible survey or guide.

Tab persistence keeps each conversation scoped to the site, widget, published version and owner. Eligible SPA navigation keeps valid messages in memory. Route-specific screen context uses the existing authorized conversation endpoint with `screenOnly=1`, which returns without querying chat history. A genuine reload or remount can restore history. The server still validates visitor tokens and consent. Anonymous tokens expire under the existing policy, and the server issues a new anonymous owner on renewal. Verified renewal can keep a conversation when the authenticated subject remains the same.

Geo Action Intelligence, immersive presentation and approved target resolution remain in the optional runtime. No new dependencies, database migrations, polling loops, AI calls or deployment changes were introduced.

## Local database benchmark

Each row reports 30 measured manifest requests after five warm-ups against local file-backed libSQL. Each experience had 500 impressions for other visitors and one for the fixture visitor in a different session. The manifest applied the once-per-session rule. SQL statements are client execute calls. Heap delta in the benchmark output includes garbage collection and is diagnostic only.

| Published experiences | Before Geo p50 / p95 ms | Initial immersive p50 / p95 ms | Starting branch p50 / p95 ms | Updated p50 / p95 ms | Starting → updated SQL statements | Starting → updated impression rows |
|---:|---:|---:|---:|---:|---:|---:|
| 0 | 3 / 4 | 2 / 3 | 2 / 3 | 2 / 3 | 6 → 4 | 0 → 0 |
| 1 | 10 / 19 | 10 / 14 | 10 / 14 | 2 / 3 | 8 → 5 | 501 → 1 |
| 10 | 70 / 84 | 72 / 78 | 72 / 82 | 5 / 9 | 26 → 5 | 5,010 → 10 |
| 50 | 353 / 416 | 388 / 576 | 360 / 515 | 10 / 14 | 106 → 5 | 25,050 → 50 |
| 100 | 702 / 829 | 765 / 902 | 754 / 1,089 | 20 / 29 | 206 → 5 | 50,100 → 100 |

All four variants returned 60,535 response bytes and 100 published version rows in the largest case. SQLite used the existing lookup index on site, experience and anonymous ID for the optimized anonymous query. The identified-user predicate can still examine more rows inside the database because it also matches the resolved user ID. Hosted Turso latency and query plans were unavailable.

Run from the Backend repository with `NODE_ENV=test node --import tsx scripts/benchmark-runtime-delivery.ts`. Use the same script in each baseline checkout. It records SQL counts, buckets, returned rows, query plans, CPU time and heap delta without logging identity credentials or chat content.

## Local browser benchmark

Chromium ran on the shared Linux test host at 3× CPU throttling, a 1,100 × 800 viewport, a 180 ms delay per uncached script and a 240 ms manifest delay. Cold runs use a fresh browser context. Warm runs reload in the same context. Each column contains 12 cold runs, 12 warm runs and 12 local guide transitions. The mock HTTP server supplied identical eligible definitions. It did not run a hosted database or a model.

| Visitor measurement, ms p50 / p95 | Before Geo | Initial immersive | Starting branch | Updated | Updated without eligible Geo |
|---|---:|---:|---:|---:|---:|
| Cold ordinary widget visible | 758 / 997 | 748 / 846 | 755 / 796 | 547 / 607 | 548 / 654 |
| Warm ordinary widget visible | 337 / 523 | 359 / 495 | 378 / 676 | 314 / 367 | 306 / 339 |
| Cold Geo launcher visible | — | 925 / 1,045 | 932 / 1,048 | 726 / 787 | — |
| Warm Geo launcher visible | — | 360 / 517 | 383 / 702 | 315 / 405 | — |
| Cold chat usable after opening | — | 1,063 / 1,293 | 1,060 / 1,571 | 846 / 916 | — |
| Warm chat usable after opening | — | 462 / 667 | 495 / 924 | 421 / 509 | — |
| Ordinary SPA guide step transition | 65 / 159 | 65 / 139 | 93 / 125 | 63 / 85 | 66 / 87 |

Chat usable is measured from navigation to the composer becoming available after the benchmark opens the launcher. The guide fixture has both targets ready and uses no configured delay. Geo-owned steps still incur required server authorization.

| Chromium behavioral observation | Starting branch | Updated |
|---|---:|---:|
| Completed manifests observed at first rendering, each sample | 1 | 1 |
| Cancelled manifest responses across the run | 27 | 13 |
| Full history requests on the eligible SPA navigation | 1 | 0 |
| Chat retained after simulated temporary failure | No | Yes |
| Conversation creation requests during continuity scenario | 1 | 1 |
| Long tasks across sampled cold loads | 15 | 12 |
| Long tasks across sampled warm loads | 1 | 1 |

The cancellation metric includes requests interrupted by leaving or closing a document. The same fixture also records one conversation creation over the navigations and reload in each verified browser, with history restored only when the widget truly remounts or reloads. Browser measurements include scheduling noise. A 12-sample p95 is the slowest observation.

One cold waterfall from each revision shows the overlap directly. Times are milliseconds from navigation.

| Resource | Starting branch request → response end | Updated request → response end |
|---|---:|---:|
| Core | 23 → 213 | 21 → 215 |
| Experiences | 269 → 456 | 280 → 465 |
| Manifest | 466 → 719 | 283 → 525 |
| Geo | 733 → 940 | 534 → 716 |

### Shipped assets

Each cell is raw / gzip / Brotli bytes from the CDN artifacts. Compression in the benchmark uses Node defaults.

| Asset | Before Geo | Starting branch | Updated |
|---|---:|---:|---:|
| Core | 45,881 / 14,262 / 12,800 | 48,192 / 15,117 / 13,528 | 49,649 / 15,519 / 13,888 |
| Experiences | 80,907 / 22,594 / 19,950 | 98,718 / 27,773 / 24,448 | 100,524 / 28,529 / 25,007 |
| Geo | — | 56,906 / 17,460 / 15,422 | 58,794 / 17,914 / 15,821 |
| Interface reader | — | 20,722 / 7,839 / 6,989 | 20,722 / 7,839 / 6,989 |

Analytic-only installs use the core. The updated cold browser transferred 44,648 bytes of scripts when only Experiences was eligible and 62,862 with Geo. An equivalent cold Geo run on the starting branch transferred 61,250 bytes. The warm fixture transferred zero script bytes. The unchanged interface reader is on demand and is excluded from these startup totals.

Run from the SDK repository with `node scripts/benchmarkRuntimeStartup.mjs .`. Pass a baseline directory containing its `dist` and add `no-geo` as the next argument when testing a site without Geo. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` if using a system browser. The script prints browser resource timings, transferred bytes, completed and cancelled requests, first visible UI and long tasks. The mock rate and compression settings do not characterize a production CDN.

### Warm SPA delivery

A separate 12-sample run measured from an SPA route change until a different eligible ordinary widget became visible. Starting-branch latency was 276 / 309 ms p50 / p95. Updated latency was 266 / 316 ms. The median improved by 10 ms. The slowest observation increased by 7 ms and exceeded the 300 ms target by 16 ms. Each route still required the fixture's 240 ms fresh eligibility request. The single slowest observation is sensitive to browser scheduling.

Use `BENCH_SPA=1` with the startup benchmark to add this route transition.

## Verification

| Repository | Implementation commit verified on the branch | Results |
|---|---|---|
| SDK | `4fc9826` | 518 unit tests, production and preview builds, and the npm package dry run |
| Backend | `0fc1466` | 1,003 tests passed and 5 skipped. A follow-up run passed all 34 focused tests with the final identity and screen-context assertions |
| Dashboard | `2f74396` | 359 tests and production build |

The three new browser regressions and the existing mobile chat workflow passed in Chromium, Firefox and WebKit. Chromium also passed eight integrations covering published guide consent, continuation, cancellation, missing targets, adaptive task continuation, live highlighting, chat publishing, and Theme Studio preview and persistence.

For the browser regressions, run `npx playwright test tests/browser/runtime-delivery.spec.ts tests/browser/geo-agent-widget.spec.ts --workers=1` in the SDK checkout. For Geo integrations, run `GEO_AGENT_INTEGRATION=true KNOWLEDGE_WORKER_ENABLED=true npx playwright test --config playwright.integration.config.ts --project=chromium geo-guidance.spec.ts`. Keep the Backend and Dashboard sibling checkouts on the same branch. These integrations use the isolated fixture provider.

The reported 2–5 second customer delay and the exact published configuration behind the reported reset were unavailable for production verification. Hosted database latency, live authorization timing, and detailed time spent inside every rendering stage remain unmeasured. The results are from local database and controlled browser fixtures.
