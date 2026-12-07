# Contextual Geo design

Advanced design generation runs in the experience canvas on `dev/contextual-ai-experience-editor`. The current cell document and the affected widget or step's scoped CSS travel together through one proposal, one preview and one Apply action.

## Historical audit

| Repository | Commits reviewed | Relevant design behavior |
| --- | --- | --- |
| Backend | `5957a53`, `70b849b`, `9eb6c69` | Scoped presentation contracts, focused repair and compatibility validation for source layouts |
| SDK | `3bd90a7`, `c13372c`, `8a6dfbd`, `92fc611`, `660f8b1` | Runtime presentation mounting, browser inspection, checklist cascade, source projection and keyboard editing |
| Dashboard | `5d41680`, `9d4497a`, `8d895c7` | Original design conversation, SDK inspection handshake and draft persistence |

The contextual canvas originally accepted typed composition changes. The advanced CSS contract, browser inspection feedback and two-repair budget were available in the earlier design route. The canvas shared the SDK composition operations but its flow request omitted those design capabilities.

## Proposal and persistence

- The backend supplies the current composition, stable cell and block IDs, widget hooks, current local styles, active editing scope and optional reference image. The proposal may include typed cell operations, CSS for in-scope widgets or steps, or both.
- `runEditorAiTurn` validates the candidate and allows one generation plus two focused repairs within the existing deadline. The repair receives the actual rejected candidate, its attempt number and the validation diagnostics. Repeated failures terminate early. Usage from all completed generations is recorded.
- The dashboard mounts the exact candidate in the SDK preview at desktop and mobile widths, then reports rendering, overflow and protected-control failures through the existing inspection endpoint. The editor displays whether browser verification was available. Approval requires the same draft revision and editing scope as the proposal.
- The existing cell compiler continues producing canonical HTML, CSS and action bindings. Compatible local presentation CSS is persisted alongside that compiled composition. The real SDK and Live Editor reuse the existing presentation mount and cascade. Checklist defaults use the same specificity pattern as the existing item styles so approved title and progress CSS can take effect. A text-only edit leaves the presentation in place.
- Template capture and re-instantiation remap scoped selectors to the newly generated cell and block IDs. Theme Studio uses the saved design in its SDK-powered default preview. Switching the default does not rewrite published versions.

## Module changes

- Backend `themeProposal.ts`, `presentation.ts` and `presentationCss.ts` moved to `designProposal.ts`, `widgetPresentation.ts` and `widgetPresentationCss.ts`. Shared diagnostics and the CSS contract use design and widget names. Brand token types, persisted schema names and existing endpoint paths retain their theme names.
- `designRepair.ts` shares explicit design requirement checks and diagnostic signatures. `designInspection.ts` shares the existing pending-inspection handshake with the contextual flow route.
- The dashboard's old Theme Studio proposal wrapper, its proposal-only types and its unused scope comparison functions were removed after checking consumers across the three repositories. The backend endpoint remains available for deployed clients. The legacy source adapter, slot layout compatibility and saved presentation readers remain in use.

## Verification

The deterministic Chromium workflow renders approved gradients, shadows, backdrop blur and responsive scoped styles in the dashboard preview, the actual Live Editor, and the published SDK. It validates a reference image transfer, server and browser repairs, revision conflicts, selected-step isolation, entire-guide styling, repeated generation, Live Editor text editing and template re-instantiation. The native checklist case checks the published progress color, unchanged task bindings and completion interaction. Existing SDK tests also cover source layout compatibility, image edits, composition changes and undo/redo.

The backend suite recorded 687 passes and 5 skips. All 522 SDK tests passed. Dashboard typecheck passed, and the dashboard suite recorded 357 passes and 6 failures. The six identical failures reproduced at the original dashboard commit in the Sidebar, Knowledge, Geo Agent dashboard and publishing dialog tests.

Live provider credentials were unavailable. The fixture proves the input, repair, approval and rendering pipeline. Visual quality from a live provider remains unmeasured.

## Bundle sizes

Bytes from before and after builds, using Node gzip level 9. The core and Geo Agent bundles are byte-identical.

| Bundle | Before raw | After raw | Before gzip | After gzip |
| --- | ---: | ---: | ---: | ---: |
| Core SDK | 49,649 | 49,649 | 15,495 | 15,495 |
| Experiences | 106,166 | 106,459 | 30,192 | 30,287 |
| Live Editor | 569,016 | 570,024 | 154,494 | 154,829 |
| Geo Agent | 58,968 | 58,968 | 17,941 | 17,941 |
| Flow authoring | 149,391 | 149,904 | 44,386 | 44,515 |
| Preview | 129,299 | 130,293 | 38,542 | 38,810 |

The existing runtime bundles own rendering. Candidate views run only in the dashboard. Visitors make the same requests as before, with approved CSS included in the existing experience definition.

## Limits

The contextual flow panel supports compatible cell-authored experiences. Native structured survey editing and existing source-authored designs continue through their established editors. The flow panel uses the canonical cell document for structural changes. Saved source layouts continue through the source adapter and existing layout fingerprint checks. Browser checks use a representative target for anchored widgets and the available preview viewport and time budget.

## Branch checkpoints

| Repository | Starting commit | Updated branch |
| --- | --- | --- |
| Backend | `25f21b6` | `a33280cb9456565c3d18bd1665f84cde0f8170eb` |
| Dashboard | `c5b31b5` | `a0cc5433efe2f26474ec53e3ca44dfad5c8e916c` |
| SDK | `f14ce64` | Commit containing this report |
