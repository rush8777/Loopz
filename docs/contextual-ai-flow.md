# Contextual AI editing in the flow canvas

Geo is available from the left side of the existing experience flow canvas. Selecting a node sets the editing target. **Focus design** uses the existing canvas viewport to enlarge the node. **Entire flow** is an explicit scope for multi-step cell-based experiences.

## How an approved design reaches the SDK

1. The dashboard saves any outstanding draft edits and sends the current revision and selection to the authenticated editor AI endpoint.
2. The backend checks the site, draft and selected composition. It uses the Live Editor proposal pipeline and limits the available operations to the selected scope. The examples and IDs used for whole-flow editing come from the saved draft.
3. The dashboard loads the dashboard-only SDK authoring bundle. It uses the existing widget, guide, survey or checklist operations to apply the structured proposal to a copy and compile the composition to its runtime HTML, CSS and action bindings.
4. Preview renders the copy through the existing SDK preview. Apply installs it in the real draft and creates one undo entry. Autosave uses the existing revision-checked draft writer to validate the compiled definition and persist it.
5. Review and publish delivers the persisted version through the public experience manifest. The visitor SDK renders that definition through the regular runtime.

## Templates and Theme Studio

**Save as template** uses the existing site template store. New design templates keep reusable copy, assets, composition and local visual overrides. New instances receive fresh IDs and safe action bindings. Selecting a default applies to the site's template selector and Theme Studio gallery. Published versions retain their captured definitions. Migration `0049_default_experience_templates` adds a nullable default association and enforces one default per site and widget type. Existing templates and saved themes are still readable.

Theme Studio edits brand foundations and retains website import, saved themes, site default and desktop and mobile previews. The gallery renders the saved default composition with the selected brand tokens. Saved local cell styles take precedence over inherited brand values. For new retained templates, legacy presentation markup in a brand theme does not replace the template's composition.

## Verification

The Chromium flow test used a deterministic provider with the real dashboard, Fastify server, SQLite draft and publish storage, public manifest and built SDK. It inspected the compiled design in the canvas, the Live Editor, and the isolated demo host, including a page reload and the published button action. It also checked template refresh, fresh IDs, one-step isolation, whole-flow styling, invalid and stale proposals, provider errors, undo and redo. A normal visitor requested neither the AI endpoint nor an authoring or editor bundle.

The prompt's local checkpoints were unavailable from GitHub. The implementation used the published `dev/geo-agent-llm-first` heads, which matched the earlier local checkouts by Git tree.

| Repository | Verified base |
| --- | --- |
| Dashboard | `1a5841d` |
| Backend | `cdb1003` |
| SDK and integration demo | `ec6be8d` |

### Bundle measurements

Minified builds, in bytes. Gzip used level 9.

| Bundle | Raw before | Raw after | Gzip before | Gzip after |
| --- | ---: | ---: | ---: | ---: |
| Core SDK | 49,649 | 49,649 | 15,495 | 15,495 |
| Experience runtime | 106,166 | 106,166 | 30,192 | 30,192 |
| Live Editor | 568,958 | 569,016 | 154,468 | 154,494 |
| Theme preview | 129,299 | 129,299 | 38,542 | 38,542 |
| Geo Agent | 58,968 | 58,968 | 17,941 | 17,941 |
| Dashboard authoring | — | 149,391 | — | 44,386 |

Core and experience runtime artifacts matched byte for byte. Ten alternating Chromium runs per build recorded median SDK initialization through first modal rendering of 77.0 ms before and 87.7 ms after using an intercepted manifest. The timing spread occurred with identical runtime bytes and does not establish a code-induced slowdown.

### Scope and environment

The canvas adapter works with editable cell compositions. Source-authored designs retain the current Live Editor workflow. Structured surveys retain their existing survey-generation workflow. Whole-flow AI handles styling and copy while preserving progression, branching and targeting. The browser tests used a deterministic AI provider because this checkout had no live provider credentials.
