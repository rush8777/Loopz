# Manual editing in the experience flow canvas

The flow canvas now opens the existing SDK composition editor inside an individual node. Each on-site node has a Live Editor action. The dashboard continues to own one experience draft, including when editing in the canvas, applying a Geo proposal, or reviewing changes saved on-site.

## Architecture and lifecycle

| Layer | Reused | Change |
| --- | --- | --- |
| SDK | `OnsiteCompositionEditor`, `OnsiteDocument`, `SourceDocumentAdapter`, `SourceStyles`, `ImageFile`, SDK renderers | `manualCanvasEntry` attaches authoring to the actual SDK preview. `WidgetPresentationEditing` keeps local style selectors valid. |
| Dashboard | Flow graph, passive `FlowPreview`, right inspector, Geo flow authoring, revision-aware autosave | `ManualCanvas` hosts the active session. `CanvasDesignProperties` binds inspector controls to that session. `manualCanvas` scopes each update to its original widget or step. |
| Backend | Canonical compilation validation, draft revisions, publishing, template registry | The existing Live Editor launch accepts an optional reviewed revision and stable step ID. Existing clients retain their launch contract. |

The authoring bundle loads only when a node enters editing. Each active iframe uses the existing opaque sandbox. The parent transfers one private `MessagePort` with the experience ID, step ID, session ID, and starting revision. The channel checks identity and message order. The dashboard compares each update with the latest accepted composition for that target before installing it. Closing or switching the editor flushes valid changes and tears down the port, composer, tools, and listeners.

The composer validates and compiles its edited cell document. It sends the changed widget or step to the dashboard. The dashboard writes through the existing composition save path, where server-side compilation, URL, action, scope, and revision checks still apply. Preview DOM, selection markers, and toolbars stay in the authoring frame. Customer pages receive the same compiled builder fields through the existing public manifest.

## Style and history

- Brand and template styles supply defaults. Structured cell styles supply the editable layout and basic appearance. Local presentation CSS takes precedence for its scoped declarations.
- The inspector marks properties controlled by local CSS, including rules for alternate viewport widths. For an exact local ID selector, the user can release a specific declaration to restore the structured control. Shared declarations and unrelated styles stay in place.
- Moving a cell keeps its IDs. Duplicating a cell copies compatible ID-scoped selectors for its new IDs. Deleting a cell removes selectors that require a deleted ID. The existing CSS contract remains the limit.
- Geo receives the current compiled draft, presentation, and selected element. Partial Geo cell-style patches preserve unrelated manual properties. Geo and the manual editor share the same dashboard history, with grouped typing, one transaction per structure change or approved proposal, and a bounded history. The composer retains its validation rollback snapshot.
- Live Editor launches flush the current canvas transaction and save the draft first. Each launch checks the reviewed revision and resolves the requested step by its ID. The dashboard refreshes saved drafts when returning from the popup and uses the existing conflict recovery when a local draft is dirty.
- Existing template capture and re-instantiation keep the current composition and presentation. Default-template previews still render through the SDK.

## Authoring coverage

| Surface | Editing in the flow | Established editing path |
| --- | --- | --- |
| Compatible cell-authored widgets and guide steps | Inline content, cell layout, images, styling, actions, contextual tools, and shared undo/redo | Live Editor for on-site targeting and page context |
| Cell-authored checklists | Expanded, launcher, and completion designs, protected cells, task copy and checklist settings | Full task action and completion configuration in Live Editor |
| Cell-authored survey slides | Existing composition toolbar and selected question label or required state when a compatible SDK preview is available | Survey and Live Editor controls for advanced configuration |
| Structured surveys | Existing question, content, and branching inspector | Website preview through Live Editor |
| Compatible source-authored designs | The original source adapter and its editing restrictions | Live Editor for inherited slot layouts and older unsupported designs |

The canvas uses a representative anchor. On-site element capture, advanced source CSS editing, and the full native-task configuration remain in the established editors. The advanced CSS release control applies to exact local ID selectors. Shared declarations and broad shorthands remain visible as controlled properties. No schema or dependency changes were needed.

## Verification

- Backend build passed. Tests recorded 688 passes and 5 skips.
- SDK build passed. All 526 SDK tests passed.
- Dashboard build and typecheck passed. Its 357 passes and six failures match the starting commit. The six failures cover existing Sidebar, Knowledge, Geo dashboard, and publish-dialog expectations.
- Chromium verified manual modal editing, shared undo/redo, dashboard and Live Editor synchronization, and actual published interactions. Additional workflows verified AI → manual → AI editing, two focused repairs, template and default preview persistence, checklist completion, multi-step guide isolation, and the structured survey's protected IDs, branching, submission, and analytics.
- The older survey creation browser test still expects the removed on-site builder option for newly created surveys. This failure reproduced from isolated copies of the three original commits. The current structured survey workflow passed on the demo site.
- Live AI provider credentials were unavailable. Automated generation used the deterministic provider.

## Canvas measurements

Measured once per fixture in the local Chromium development setup. Times are milliseconds from the Playwright action to the relevant DOM checkpoint, or the completion of the keyboard resize command. Initial time ends at the first rendered passive preview. Heap and DOM listener counts are Chrome process samples and include dashboard and passive frame resources. Browser caching, collection timing, and React Flow viewport culling affect the readings.

| Guide steps | First preview | Activate | Select | Type heading | Keyboard resize | Exit editor | Heap passive → active (MiB) | Listeners passive → active | Active editors |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 1,817 | 491 | 147 | 236 | 14 | 168 | 30.5 → 32.7 | 500 → 1,067 | 1 |
| 5 | 1,687 | 400 | 207 | 208 | 33 | 141 | 43.7 → 48.8 | 2,088 → 3,189 | 1 |
| 10 | 1,815 | 592 | 150 | 133 | 79 | 225 | 47.4 → 58.7 | 3,254 → 4,953 | 1 |
| 20 | 2,108 | 557 | 136 | 125 | 13 | 244 | 40.6 → 41.4 | 1,063 → 3,490 | 1 |

Passive rendering uses viewport culling. During editing, the canvas retains the active composition as it moves outside the viewport so it can flush or resume safely. This may temporarily keep more passive cards mounted. The workflow observed no active authoring frames after exit at each size.

## Bundle sizes

Measured on rebuilt SDKs with Node gzip level 9. The core SDK, experience runtime, and Geo Agent hashes matched their baselines.

| Bundle | Before raw | After raw | Before gzip | After gzip |
| --- | ---: | ---: | ---: | ---: |
| Core SDK | 49,649 | 49,649 | 15,495 | 15,495 |
| Experience runtime | 106,459 | 106,459 | 30,287 | 30,287 |
| Live Editor | 570,024 | 570,838 | 154,829 | 155,076 |
| Geo Agent | 58,968 | 58,968 | 17,941 | 17,941 |
| Flow authoring | 149,904 | 150,056 | 44,515 | 44,578 |
| Preview | 130,293 | 130,351 | 38,810 | 38,825 |
| Canvas editor | — | 214,961 | — | 63,419 |

The dedicated canvas editor bundles the existing composition and source adapters for the isolated frame. Ordinary visitors never request it. The flow authoring bundle carries the optional element context and merge semantics. The Live Editor changes include stable step lookup and the composer hooks shared with the canvas.

## Branch checkpoints

| Repository | Foundation | Manual canvas commit |
| --- | --- | --- |
| Backend | `a33280c` | `d86cf29a4cb7d65dfa74f07ce099f7b2b7a9484a` |
| Dashboard | `a0cc543` | `778e379a9b14f702dc35cc6fb2e1d2bc6822face` |
| SDK | `6805457` | Commit containing this report |

The reported branch is `dev/manual-canvas-editor`.
