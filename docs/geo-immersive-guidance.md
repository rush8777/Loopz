# Geo immersive guidance

**Agent → Settings → Advanced → Guidance preferences** controls the presentation for authorized dynamic targets. Cursor follower is the default for newly created agents. A published definition with no guidance preferences continues to use its original outline. The advanced settings and preview are available independently of permission to launch prerecorded guides.

## Runtime and authorization

Geo requests the same scoped highlight grant after a visitor selects **Show me where**. The interface reader retains its selector, semantic identity, destination, uniqueness, visibility, eligibility, and privacy checks. The presentation sits behind that resolver in the lazy reader. It revalidates after scrolling, retains the existing 500 ms bounded local validation, and uses the existing 5 s server reauthorization. Renewals must match the original page, revision, and target. The direct-selector path remains useful on large pages, where the existing 1,400-node cap can reject an unqualified semantic match.

The presentation shares frame scheduling and cached card sizing with the standalone Cursor Follower widget. A single passive pointer listener samples the latest coordinates. Its next frame translates the card against cached viewport and target geometry. Target measurement happens through the shared scroll, resize, and validity update rather than through pointer movement. The same target rectangle positions the outline, anchored instruction, and four spotlight panels. The prerecorded backdrop retains its existing scroll lock. Geo’s panels accept no pointer events and allow normal scrolling and clicking.

Once a target is reachable, cursor mode can set a native triangular CSS cursor on the current eligible element. The tip is the CSS hotspot. The cursor uses the published theme or Geo brand color and has a native fallback. Cursor state is restored when the visitor leaves the element or guidance ends. Text editing, disabled controls, and controls with specialized cursors retain their semantics. Touch and keyboard navigation use anchoring. Reduced-motion and theme motion settings use immediate scrolling. The short instruction uses a live region, published theme tokens, and plain text. The preview mounts the same presentation in a sandboxed frame around a synthetic button.

Accepted adaptive tasks use their current server-provided instruction and the existing continuation state. Each eligible destination requires a page-bound screen grant and a fresh authorization before a presentation resumes. Pause, cancel, route changes, consent withdrawal, identity changes, expiry, invalid targets, competing experiences, and widget destruction end the presentation. A click remains an application interaction. Task completion depends on the existing route and confirmation logic.

## Baseline and delivery size

The base is the verified `dev/ai-theme-studio-v3` head in each repository.

| Repository | Starting commit |
| --- | --- |
| SDK | `8a6dfbd2b8a24ef6ac5c5a622982417f407bc0de` |
| Backend | `70b849b24a1fa06df28566bd34cf1e5f3b380c35` |
| Dashboard | `8d895c7bcca0c98b69bf5dd5e4a26ee07dd1ead6` |

The baseline and updated SDK were rebuilt with Node 24.22.3. Sizes below are bytes from zlib gzip at level 9.

| CDN asset | Baseline | Updated | Change |
| --- | ---: | ---: | ---: |
| Core `sdk.min.js` | 15,095 | 15,095 | 0 |
| Legacy `v1.js` | 15,095 | 15,095 | 0 |
| Experiences | 27,453 | 27,704 | +251 |
| Geo Agent | 17,133 | 17,424 | +291 |
| Interface reader | 4,795 | 7,837 | +3,042 |
| Interface scanner | 12,088 | 12,088 | 0 |
| Visual Editor | 151,823 | 152,087 | +264 |
| Embedded survey runtime | 7,451 | 7,451 | 0 |
| Survey editor | 8,427 | 8,427 | 0 |
| Theme Studio preview | 33,563 | 37,203 | +3,640 |

The CDN path through core, Experiences, Geo, and the reader totals **68,060 bytes**, up from **64,476 bytes**. The **+3,584-byte** increase exceeds the approximately 2 KB target. The reader accounts for most of it through nested-scroll visibility, pointer and touch lifecycle, collision handling, instruction styling, and the spotlight. The remaining 542 bytes cover shared positioning and Geo integration. Keeping presentation inside the existing lazy reader avoids a second request or exposing the code to visitors who never use live guidance. The existing ESM bootstrap and its static runtime chunk grew by 411 gzip bytes combined. The ESM widget and reader chunks grew by 378 and 3,563 bytes respectively. Core CDN, legacy entry, and scanner minified files are byte-identical against the rebuilt baseline.

The SDK production, preview, and ESM artifacts are rebuilt. The package dry-run contains the emitted files and declaration types. There are no new application dependencies, database migrations, or model calls for guidance presentation. No pointer coordinates are sent to the backend.

## Chromium benchmark

Run `node scripts/benchmarkGeoGuidance.mjs /path/to/rebuilt/baseline/dist` after building both revisions. The benchmark used headless Chromium 158.0.8127.0 on a shared AMD EPYC 9V74 Linux host, an approved control inside a scroll container with a sticky header, 20 bursts of 12 pointer events, and 30 activate/destroy cycles per build and DOM size. Durations are milliseconds. Wall time includes time waiting for the animation frame.

| Additional fixture nodes | Pointer JS p50 / p95 | Frame wall p50 / p95 | Spotlight/geometry JS p50 / p95 | Warm activation p50 / p95 | Visible after smooth scroll |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 0.0 / 0.1 | 16.6 / 16.9 | 0.2 / 0.3 | 0.5 / 0.8 | 231.1 |
| 5,000 | 0.1 / 0.1 | 16.7 / 17.6 | 0.2 / 0.3 | 0.9 / 1.4 | 231.6 |
| 10,000 | 0.1 / 0.3 | 16.6 / 19.5 | 0.2 / 0.2 | 1.2 / 1.8 | 228.7 |

The baseline outline had no pointer positioning work. Its warm activation p50 was 0.2–0.4 ms and its frame wall p50 was 16.6–16.7 ms. Local reader load and evaluation measured 7.1–20.1 ms for the updated bundle and 8.2–25.9 ms for baseline. Those samples use loopback-style fixture routing and do not estimate production transfer latency or model response speed. With reduced motion, the first displayed frame occurred 8.6–13.7 ms after the local authorization handoff. The approved-selector sweep took 0.3–0.6 ms in the three updated fixtures. The 1,000-node semantic fallback took 2.4 ms p95. The same bounded fallback rejected the 5,000- and 10,000-node cases when no approved locator was provided.

Pointer bursts produced 20 scheduled frames, 20 card transform writes, zero target queries, zero layout reads, and zero network requests in each updated fixture. Two stationary frames produced zero additional position updates. After 30 cycles, the instrumentation found zero active window listeners, timers, queued frames, overlays, and cursor overrides. Post-GC JS heap deltas including benchmark instrumentation and initialization were 377–407 KB for guidance and 173–197 KB for baseline. These differences are whole-page heap deltas and do not isolate retained guidance objects.

## Verified results

SDK 516 passed, Backend 652 passed with five existing skips, and Dashboard 359 passed. Production builds completed in all three repositories. The focused guidance suite passed 36 runs across Chromium, Firefox, and WebKit. Each browser also passed the approved-interface workflow, adaptive consent and retry workflow, and dashboard publish-and-preview workflow. Chromium passed four Theme Studio workflows including rendered modal and checklist persistence, draft recovery, and the mock-provider repair flow. Seven Chromium distribution tests exercised ESM, versioned CDN paths, survey preview, and package loading boundaries.

The broader browser run exposed a source-editor workflow timeout, which reproduced on the verified SDK baseline and the updated branch. The Firefox dock resize check passed in isolated runs of both revisions.

## Local verification

1. Install from the lockfiles and run `npm test` and `npm run build` in each repository.
2. Keep sibling checkouts named `Loopz`, `Loopz-Backend`, and `Loopz-Frontend` for the existing integration configuration. Install the Chromium, Firefox, and WebKit browsers through Playwright.
3. In the SDK run `npx playwright test --config playwright.config.ts immersive-guidance` for the presentation fixture.
4. Run `KNOWLEDGE_WORKER_ENABLED=true GEO_AGENT_INTEGRATION=true npx playwright test --config playwright.integration.config.ts adaptive-geo` for adaptive consent and continuation. Run `interface-intelligence`, `geo-agent.spec`, and `geo-guidance` separately if the shared fixture server hits its normal rate limits.
5. Run `THEME_STUDIO_INTEGRATION=true npx playwright test --config playwright.integration.config.ts --project=chromium theme-studio` using rebuilt SDK assets. Each test file can run independently with a clean fixture server. The repair workflow uses the isolated mock provider.
6. In the dashboard open Guidance preferences, choose a mode, save and publish, then open an eligible approved page. Choose **Show me where**, with screen access enabled for that page. Use the advanced preview to check the options before publishing.

Production CDN and deployed dashboard verification require a deployment. The screenshot and benchmark use local browser fixtures and isolated mock services.
