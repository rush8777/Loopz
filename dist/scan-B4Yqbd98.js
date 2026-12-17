import { g as geoDockMark, d as dockIcon, E as EditorDock, a as dockPanelStyles } from "./EditorDockPanelStyles-C-ifms_P.js";
import { i as isApprovedSemanticAttribute, c as composedParent, s as strictSemanticRoute, m as matchesScreenPage, a as isStrictlyExcluded, b as interfaceNodes, n as normalizeStaticSemanticLabel, d as isInterfaceCandidate, r as readStrictSemantics, e as suggestInterfaceLabel, f as coarsePosition, g as resolveHighlightTarget } from "./reader-CQp7bDet.js";
import { c as clampPosition, p as positionFrame, s as setRect } from "./module-PABjX8Ht.js";
const MAX_CANDIDATES = 160;
const attributes = ["data-movcues-target", "data-testid", "data-qa"];
function safeTargets(element) {
  const root = element.getRootNode();
  if (root !== document) return [];
  return attributes.flatMap((attribute) => {
    const value = element.getAttribute(attribute);
    if (!value || !isApprovedSemanticAttribute(attribute, value, /* @__PURE__ */ new Set([value]))) return [];
    const selector = `[${attribute}="${value}"]`;
    const matches = document.querySelectorAll(selector);
    return matches.length === 1 && matches[0] === element ? [selector] : [];
  });
}
function navigationTarget(element) {
  if (!(element instanceof HTMLAnchorElement)) return void 0;
  const url = new URL(element.href);
  if (url.origin !== location.origin || url.search || url.hash) return void 0;
  const path = url.pathname.replace(/\/$/, "") || "/";
  return strictSemanticRoute(url, /* @__PURE__ */ new Set([element.getAttribute("data-movcues-interface-route") ?? ""])) === path ? path : void 0;
}
function semanticParent(element, candidates) {
  for (let parent = composedParent(element); parent; parent = composedParent(parent)) {
    if (candidates.has(parent)) return parent;
  }
  const popup = element.closest('[role="menu"],[role="listbox"],[role="dialog"],dialog');
  if (!(popup == null ? void 0 : popup.id)) return void 0;
  const root = popup.getRootNode();
  if (root.getElementById(popup.id) !== popup) return void 0;
  const owners = [...candidates].filter((control) => control !== element && !popup.contains(control) && control.getRootNode() === root && control.getAttribute("aria-controls") === popup.id);
  return owners.length === 1 ? owners[0] : void 0;
}
function describeControl(role, label) {
  return !label ? "" : `${role[0].toUpperCase()}${role.slice(1)} labeled ${label}.`;
}
const scanControls = `
  <div class="dock-group">
    <span class="dock-indicator dock-brand">${geoDockMark}<span class="dock-wide-label">Interface Scan</span></span>
  </div>
  <div class="dock-group dock-modes" role="group" aria-label="Interface scan controls">
    <button type="button" data-scan aria-label="Scan" title="Scan this page">${dockIcon("layers")} Scan</button>
    <button type="button" data-interact aria-pressed="false" aria-label="Interact" title="Interact with the page">${dockIcon("navigate")}<span class="dock-wide-label">Interact</span></button>
  </div>
  <div class="dock-group">
    <button type="button" data-finish data-primary title="Finish and save draft">${dockIcon("check")} Finish</button>
  </div>
  <div class="dock-group">
    <button type="button" data-cancel aria-label="Close Interface Scan" title="Close Interface Scan">${dockIcon("close")}</button>
  </div>`;
const scanReview = `
  <section class="dock-popup scan-review" aria-label="Review interface elements">
    <div class="dock-popup-heading">
      <strong>${geoDockMark} Scanned elements <span data-count>0</span></strong>
      <button type="button" data-move-panel aria-label="Move review panel" title="Drag or use arrow keys to move">⠿</button>
    </div>
    <div class="dock-pop-body">
    <label>Search elements<input type="search" data-search></label>
    <div class="row"><button type="button" data-generate data-primary>Generate AI descriptions</button><button type="button" data-cancel-generation hidden>Cancel generation</button></div>
    <p class="muted" data-generation-progress role="status" hidden></p>
    <div class="row"><button type="button" data-review-all>Include all named controls</button><button type="button" data-clear-review>Clear selection</button></div>
    <ol data-list aria-label="Scanned interface elements"></ol>
    <p class="muted" role="status"><strong data-status>Ready</strong> <span data-scan-message>Scan to find controls.</span></p>
    <button type="button" data-save>Save draft</button>
    </div>
  </section>`;
const scanDescriptionPanel = `
  <svg class="scan-marks" aria-hidden="true"><path data-scan-marks fill="none" stroke="#7898f2" stroke-opacity=".65"/></svg>
  <div class="scan-outline" data-scan-outline hidden><span aria-hidden="true"></span></div>
  <dialog class="dock-popup scan-description" aria-labelledby="scan-description-title" aria-describedby="scan-description-state">
    <div class="dock-popup-heading">
      <strong id="scan-description-title" data-description-title></strong>
    </div>
    <div class="dock-pop-body">
      <p class="muted" id="scan-description-state" data-description-state></p>
      <label>Description<textarea data-description-text rows="4" maxlength="360" autofocus></textarea></label>
      <section data-description-goals hidden>
        <small>Suggested search phrases</small>
        <ul></ul>
      </section>
      <p class="muted" data-description-message role="status" hidden></p>
      <div class="row scan-description-actions">
        <button type="button" data-regenerate>Regenerate</button>
        <button type="button" data-close-description>Cancel</button>
        <button type="button" data-save-description data-primary>Save changes</button>
      </div>
    </div>
  </dialog>`;
const scanDescriptionStyles = `
  .dock-popup.scan-review{position:fixed;inset:8px 8px auto auto;width:min(320px,calc(100vw - 16px));height:min(530px,calc(100dvh - 72px));max-height:none;transform:none;opacity:1;visibility:visible;pointer-events:auto;transition:none;--dock-line:#e3eaf5}
  .scan-review .dock-pop-body{display:flex;flex-direction:column;gap:8px;flex:1}
  .scan-review [data-move-panel]{cursor:grab;touch-action:none;font-size:18px;color:#526480}
  .scan-review [data-move-panel]:active{cursor:grabbing}
  .scan-review ol{overflow:auto;min-height:min(72px,20dvh);flex:1;align-content:start}
  .scan-review li:has([aria-current=true]){border-color:#7898f2}
  .scan-marks{position:fixed;inset:0;width:100%;height:100%;pointer-events:none}
  .scan-outline{position:fixed;pointer-events:none;z-index:1;outline:2px solid #7898f2;outline-offset:2px;border-radius:5px}
  .scan-outline span{position:absolute;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:min(280px,90vw);padding:3px 7px;border-radius:4px;background:#262b3c;color:#fff;font:500 11px/16px system-ui}
  .dock-popup.scan-description{position:fixed;inset:0;margin:auto;width:min(420px,calc(100% - 28px));max-height:calc(100% - 28px);transform:none;opacity:1;visibility:visible;overflow:auto;pointer-events:auto}
  .scan-description::backdrop{background:#10182830}
  .scan-description:not([open]){display:none}
  .dock-popup.scan-description .dock-pop-body{display:grid;gap:10px}
  .scan-description textarea{resize:vertical}
  .scan-description ul{margin:4px 0 0;padding-inline-start:20px}
  .scan-description li{margin:0}
  .scan-description-actions{flex-wrap:wrap;justify-content:flex-end}
  .scan-description-actions [data-regenerate]{margin-inline-end:auto}
  .scan-description-actions [data-primary],[data-generate][data-primary]{background:#262b3c;color:white;border-color:transparent}
  .scan-description [hidden],.scan-outline[hidden],[data-cancel-generation][hidden]{display:none}
  [data-edit-description]{text-align:start}
`;
const gap = 8;
const dockSpace = 64;
const directions = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0]
};
function moveReviewPanel(panel, handle, signal) {
  let drag;
  let position;
  function limits() {
    return [
      Math.max(gap, innerWidth - panel.offsetWidth - gap),
      Math.max(gap, innerHeight - panel.offsetHeight - dockSpace)
    ];
  }
  function fit(left, top) {
    const [right, bottom] = limits();
    panel.style.inset = `${clampPosition(top, gap, bottom)}px auto auto ${clampPosition(left, gap, right)}px`;
  }
  function move(left, top) {
    const [right, bottom] = limits();
    position = [clampPosition(left, gap, right), clampPosition(top, gap, bottom)];
    fit(...position);
  }
  handle.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    const box = panel.getBoundingClientRect();
    drag = { id: event.pointerId, x: event.clientX - box.left, y: event.clientY - box.top };
    handle.setPointerCapture(event.pointerId);
  }, { signal });
  handle.addEventListener("pointermove", (event) => {
    if ((drag == null ? void 0 : drag.id) === event.pointerId) move(event.clientX - drag.x, event.clientY - drag.y);
  }, { signal });
  handle.addEventListener("lostpointercapture", () => {
    drag = void 0;
  }, { signal });
  handle.addEventListener("keydown", (event) => {
    const delta = directions[event.key];
    if (!delta) return;
    event.preventDefault();
    const box = panel.getBoundingClientRect();
    move(box.left + delta[0] * 24, box.top + delta[1] * 24);
  }, { signal });
  window.addEventListener("resize", () => {
    if (position) fit(...position);
  }, { signal });
  return (target) => {
    const box = panel.getBoundingClientRect();
    const covers = (x, y) => x < target.right && x + box.width > target.left && y < target.bottom && y + box.height > target.top;
    if (!covers(box.left, box.top)) return;
    const [right, bottom] = limits();
    for (const [x, y] of [[gap, box.top], [right, box.top], [box.left, gap], [box.left, bottom]]) {
      if (!covers(x, y)) {
        move(x, y);
        return;
      }
    }
  };
}
function scanHighlight(outline, marks, targets, signal) {
  let current;
  const caption = outline.firstElementChild;
  const frame = positionFrame(() => {
    const visible = targets();
    const selected = current == null ? void 0 : current();
    let path = "";
    outline.hidden = true;
    for (const target of visible) {
      const { left, top, width, height, right, bottom } = target.getBoundingClientRect();
      if (width < 1 || height < 1 || right <= 0 || bottom <= 0 || left >= innerWidth || top >= innerHeight) continue;
      if (target === selected) {
        setRect(outline, left, top, width, height);
        outline.hidden = false;
      } else {
        path += `M${left} ${top}h${width}v${height}h${-width}Z`;
      }
    }
    marks.setAttribute("d", path);
  });
  for (const event of ["scroll", "resize"]) window.addEventListener(
    event,
    frame.request,
    { capture: true, passive: true, signal }
  );
  signal.addEventListener("abort", frame.cancel);
  return {
    update: frame.request,
    show(target, label = "", scroll = false, resolve) {
      current = resolve ?? (target && (() => target));
      caption.textContent = label;
      if (scroll) target == null ? void 0 : target.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
      frame.request();
    }
  };
}
const reasons = {
  no_relevant_knowledge: "No relevant product knowledge found. Add or sync public documentation.",
  insufficient_evidence: "Geo found documentation but could not confidently match it to this control.",
  ambiguous_control: "Multiple controls match the evidence. Review the control context.",
  conflicting_evidence: "Product documentation conflicts. Review the sources.",
  retrieval_unavailable: "Knowledge retrieval did not finish. Try again.",
  grounding_rejected: "The suggested description could not be verified against its source.",
  knowledge_not_indexed: "Public knowledge is not indexed. Sync it in Knowledge first."
};
const descriptionFailure = (reason) => reasons[reason ?? ""] ?? "Geo couldn’t verify a description. Review or edit it manually.";
class ScanRequestError extends Error {
  constructor(status, message, retryAfter) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}
function scanDescriptionClient(endpoint, access, session) {
  async function request(path, data, signal) {
    const body = JSON.stringify({ version: access.version, ...data });
    if (path === "/draft" && new TextEncoder().encode(body).byteLength > 65536) {
      throw new Error("Save a smaller selection of reviewed controls.");
    }
    const deadline = AbortSignal.timeout(path === "/enrich" ? 2e4 : 8e3);
    const result = await fetch(endpoint + path, {
      method: "POST",
      credentials: "omit",
      headers: { Authorization: `Bearer ${access.token}`, "Content-Type": "application/json" },
      body,
      signal: AbortSignal.any(signal ? [session, signal, deadline] : [session, deadline])
    });
    if (!result.ok) {
      const payload = await result.json().catch(() => ({}));
      const message = result.status === 409 ? "This draft changed. Open a new scan from Knowledge before editing again." : result.status === 404 ? "This scan session is unavailable. Open a new scan from Knowledge." : result.status === 400 ? "Check that the description contains only safe product information." : payload.error === "geo_agent_daily_limit" ? "This site has reached its daily AI limit." : result.status === 429 ? "The AI request limit was reached." : "The request did not finish. Try again.";
      const retry = result.status === 429 && payload.error !== "geo_agent_daily_limit" ? Number(result.headers.get("Retry-After")) || 60 : 0;
      throw new ScanRequestError(result.status, message, retry);
    }
    return result.json();
  }
  return {
    async stage(elements) {
      const result = await request("/draft", { elements });
      access.version = result.version;
      return result;
    },
    async enrich(ids, signal, waiting, regenerate = false) {
      for (; ; ) {
        try {
          return await request(
            "/enrich",
            { ids, ...regenerate && { regenerate: true } },
            signal
          );
        } catch (error) {
          if (!(error instanceof ScanRequestError) || !error.retryAfter || Date.now() + error.retryAfter * 1e3 >= Date.parse(access.expiresAt)) throw error;
          waiting(error.retryAfter);
          await new Promise((resolve, reject) => {
            const abort = () => {
              clearTimeout(timer);
              reject(signal.reason);
            };
            const timer = window.setTimeout(() => {
              signal.removeEventListener("abort", abort);
              resolve();
            }, error.retryAfter * 1e3);
            signal.addEventListener("abort", abort, { once: true });
            if (signal.aborted) abort();
          });
        }
      }
    },
    async save(changes) {
      const result = await request("/descriptions", { changes });
      access.version = result.version;
      return result.elements;
    }
  };
}
const noLabels = /* @__PURE__ */ new Set();
const category = (role) => ["navigation", "link", "tab", "menu", "menuitem"].includes(role) ? "Navigation" : ["form", "textbox", "combobox", "radio", "checkbox"].includes(role) ? "Forms" : role === "table" ? "Data displays" : ["heading", "note"].includes(role) ? "Content" : "Controls";
const scanner = {
  async start(apiBase, token) {
    if (window !== window.top) return null;
    const endpoint = `${apiBase}/public/interface-editor`;
    const exchanged = await fetch(endpoint + "/exchange", {
      method: "POST",
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
      signal: AbortSignal.timeout(8e3)
    });
    if (!exchanged.ok) return null;
    const access = await exchanged.json();
    if (!matchesScreenPage(access.route, location.pathname)) return null;
    const controller = new AbortController();
    const client = scanDescriptionClient(endpoint, access, controller.signal);
    const savedControls = new Map((access.elements ?? []).map((element) => [element.id, element]));
    const path = location.pathname;
    const dock = new EditorDock();
    const candidates = /* @__PURE__ */ new Map();
    let scheduled;
    let traversal;
    const valid = () => !controller.signal.aborted && path === location.pathname && Date.parse(access.expiresAt) > Date.now();
    function stopDiscovery() {
      window.clearTimeout(scheduled);
      window.clearTimeout(traversal);
      scheduled = traversal = void 0;
    }
    function destroy(animate = false) {
      stopDiscovery();
      window.clearInterval(expiry);
      controller.abort();
      generation == null ? void 0 : generation.abort();
      candidates.clear();
      dock.destroy(animate);
    }
    dock.mount(dockPanelStyles + scanDescriptionStyles, scanControls, scanReview + scanDescriptionPanel);
    dock.setMode("scan");
    const root = dock.root;
    const find = (selector) => root.querySelector(selector);
    const list = find("[data-list]");
    const dialog = find("dialog");
    const editText = find("[data-description-text]");
    const regenerateButton = find("[data-regenerate]");
    const confirmEdit = find("[data-save-description]");
    const generateButton = find("[data-generate]");
    const cancelGeneration = find("[data-cancel-generation]");
    const progress = find("[data-generation-progress]");
    const panel = find(".scan-review");
    root.append(find(".scan-marks"), find("[data-scan-outline]"), panel, dialog);
    const reveal = moveReviewPanel(panel, find("[data-move-panel]"), controller.signal);
    let editing;
    let hovered;
    let interacting = false;
    const live = /* @__PURE__ */ new Map();
    const highlight = scanHighlight(find("[data-scan-outline]"), root.querySelector("[data-scan-marks]"), visibleTargets, controller.signal);
    const geometry = new MutationObserver(highlight.update);
    geometry.observe(document.body, { subtree: true, childList: true, attributes: true });
    controller.signal.addEventListener("abort", () => geometry.disconnect());
    let generation;
    const expiry = window.setInterval(() => {
      if (!valid()) destroy();
    }, 500);
    const interactButton = find("[data-interact]");
    const saveButton = find("[data-save]");
    const finishButton = find("[data-finish]");
    let picking = false;
    let saving = false;
    const search = find("[data-search]");
    function filter() {
      const query = search.value.trim().toLowerCase();
      for (const record of candidates.values()) record.item.hidden = ![record.name, record.description, record.facts.role].join(" ").toLowerCase().includes(query);
    }
    search.addEventListener("input", filter, { signal: controller.signal });
    function setMode(mode) {
      stopDiscovery();
      picking = mode === "review";
      interacting = mode === "interact";
      interactButton.setAttribute("aria-pressed", String(mode === "interact"));
      dock.setMode(mode);
      highlight.show();
    }
    function status(label, message) {
      find("[data-status]").textContent = label;
      find("[data-scan-message]").textContent = message;
    }
    function inspect(element) {
      const facts = readStrictSemantics(element, noLabels, true);
      if (!facts) return null;
      const name = suggestInterfaceLabel(element);
      if (name && /\b(?:ignore (?:all |any )?(?:previous |prior )?instructions|system prompt|reveal private)\b/i.test(name)) return null;
      return { facts, name };
    }
    function add(element) {
      const observed = inspect(element);
      if (!observed) return;
      const previous = candidates.get(element);
      if (previous && previous.name === observed.name && previous.facts.role === observed.facts.role) return;
      if (previous) {
        previous.item.remove();
        candidates.delete(element);
      }
      const { facts, name } = observed;
      const selectors = safeTargets(element);
      const replaced = selectors.length ? [...candidates].find(([node, record2]) => !node.isConnected && record2.name === name && record2.facts.role === facts.role && record2.selectors.some((selector) => selectors.includes(selector))) : void 0;
      if (replaced) {
        replaced[1].item.remove();
        candidates.delete(replaced[0]);
      }
      if (candidates.size >= MAX_CANDIDATES) return;
      const item = document.createElement("li");
      const include = document.createElement("label");
      include.className = "row";
      const reviewed = document.createElement("input");
      reviewed.type = "checkbox";
      reviewed.checked = (replaced == null ? void 0 : replaced[1].reviewed.checked) ?? false;
      include.append(reviewed, document.createTextNode("Include reviewed " + (name ?? facts.role)));
      reviewed.style.width = "auto";
      const edit = document.createElement("button");
      edit.type = "button";
      edit.dataset.editDescription = "";
      edit.textContent = name ?? facts.role;
      edit.setAttribute("aria-label", "Edit description for " + (name ?? facts.role));
      const detailStatus = document.createElement("small");
      const detail = document.createElement("small");
      const region = coarsePosition(element);
      const destination = navigationTarget(element);
      const sameRole = [...savedControls.values()].filter((saved2) => saved2.role === facts.role);
      const sameLocator = sameRole.filter((saved2) => saved2.selectors.some((selector) => selectors.includes(selector)));
      const sameLabel = sameRole.filter((saved2) => (!selectors.length || !saved2.selectors.length) && saved2.label.toLowerCase() === (name == null ? void 0 : name.toLowerCase()) && saved2.container === facts.container);
      const matches = sameLocator.length ? sameLocator : sameLabel;
      const saved = matches.length === 1 && matches[0].label === name ? matches[0] : void 0;
      const record = {
        facts,
        name,
        item,
        reviewed,
        edit,
        saved,
        description: (saved == null ? void 0 : saved.description) ?? "",
        selectors,
        region,
        destination,
        detail,
        detailStatus
      };
      candidates.set(element, record);
      item.append(edit, detailStatus, include, detail);
      updateDescriptionRow(record);
      list.append(item);
    }
    function refresh() {
      const observed = new Set(candidates.keys());
      const byName = /* @__PURE__ */ new Map();
      const nameKey = ({ facts, name }) => facts.role + "\n" + (name == null ? void 0 : name.toLowerCase());
      for (const record of candidates.values()) {
        const key = nameKey(record);
        byName.set(key, (byName.get(key) ?? 0) + 1);
      }
      for (const [element, record] of candidates) {
        const { facts, name, detail, reviewed } = record;
        if (element.isConnected && !isStrictlyExcluded(element, true)) {
          record.selectors = safeTargets(element);
          record.parent = semanticParent(element, observed);
        }
        const ambiguous = (byName.get(nameKey(record)) ?? 0) > 1 && !record.selectors.length;
        record.identifiable = !!name && !ambiguous && !isStrictlyExcluded(element, true, false);
        reviewed.disabled = !record.identifiable;
        if (reviewed.disabled) reviewed.checked = false;
        record.edit.disabled = !record.identifiable;
        detail.textContent = ambiguous ? "Duplicate label · add a unique target and rescan" : !name ? "Add an accessible label and rescan" : facts.role;
      }
      find("[data-count]").textContent = String(candidates.size);
      filter();
      highlight.update();
    }
    function discover(done) {
      window.clearTimeout(traversal);
      const nodes = interfaceNodes();
      let count = 0;
      const step = () => {
        traversal = void 0;
        if (!valid()) return;
        const start = performance.now();
        while (performance.now() - start < 8 && count < 12e3 && candidates.size < MAX_CANDIDATES) {
          const next = nodes.next();
          if (next.done) {
            refresh();
            done();
            return;
          }
          count++;
          if (isInterfaceCandidate(next.value)) add(next.value);
        }
        if (count >= 12e3 || candidates.size >= MAX_CANDIDATES) {
          refresh();
          done();
        } else traversal = window.setTimeout(step, 0);
      };
      step();
    }
    const describeStatus = (record) => {
      var _a, _b;
      return ((_a = record.saved) == null ? void 0 : _a.goals) ? "AI-generated" : ((_b = record.saved) == null ? void 0 : _b.manuallyEdited) ? "Manually edited" : "Needs review";
    };
    function updateDescriptionRow(record) {
      record.detailStatus.textContent = describeStatus(record);
      record.detailStatus.title = record.failure ?? "";
    }
    function remember(record, saved) {
      savedControls.set(saved.id, saved);
      record.saved = saved;
      record.failure = void 0;
      record.description = saved.description;
      updateDescriptionRow(record);
    }
    function visibleTargets() {
      live.clear();
      if (!picking) return live.keys();
      for (const [element, record] of candidates) {
        if (!record.identifiable || !record.name) continue;
        const current = inspect(element);
        const target = (current == null ? void 0 : current.name) === record.name && (current == null ? void 0 : current.facts.role) === record.facts.role ? element : !element.isConnected && record.selectors.length ? resolveHighlightTarget({
          label: record.name,
          role: record.facts.role,
          selectors: record.selectors,
          container: record.facts.container,
          destination: record.destination
        }, controller.signal, () => false) : null;
        if (target) live.set(target, record);
      }
      return live.keys();
    }
    function emphasize(target, record, scroll = false) {
      hovered = record;
      highlight.show(target, record == null ? void 0 : record.name, scroll, record && (() => {
        for (const [node, candidate] of live) if (candidate === record) return node;
      }));
      if (scroll && target) reveal(target.getBoundingClientRect());
    }
    function progressMessage(message) {
      progress.hidden = false;
      progress.textContent = message;
    }
    function editorMessage(message) {
      const info = find("[data-description-message]");
      info.hidden = !message;
      info.textContent = message;
    }
    function renderEditor(record, suggestion) {
      var _a;
      editText.value = (suggestion == null ? void 0 : suggestion.description) ?? record.description;
      find("[data-description-state]").textContent = record.facts.role + " · " + (suggestion ? "AI-generated" : describeStatus(record));
      const phrases = find("[data-description-goals]");
      const goals = (suggestion == null ? void 0 : suggestion.semantic.goals) ?? ((_a = record.saved) == null ? void 0 : _a.goals) ?? [];
      phrases.hidden = !goals.length;
      phrases.querySelector("ul").replaceChildren(...goals.map((text) => {
        const item = document.createElement("li");
        item.textContent = text;
        return item;
      }));
    }
    function openDescription(element, record) {
      if (saving || generation || !record.identifiable || dialog.open) return;
      setMode("review");
      editing = { element, record };
      find("[data-description-title]").textContent = record.name ?? record.facts.role;
      renderEditor(record);
      editorMessage(record.failure ?? "");
      record.edit.setAttribute("aria-current", "true");
      emphasize(element, record, true);
      dialog.showModal();
    }
    dialog.addEventListener("cancel", (event) => {
      if (saving && !(editing == null ? void 0 : editing.task)) event.preventDefault();
    });
    dialog.addEventListener("close", () => {
      var _a;
      const closed = editing;
      (_a = closed == null ? void 0 : closed.task) == null ? void 0 : _a.abort();
      editing = void 0;
      closed == null ? void 0 : closed.record.edit.removeAttribute("aria-current");
      if (valid()) closed == null ? void 0 : closed.record.edit.focus({ preventScroll: true });
      emphasize();
    });
    function busy(active) {
      saving = active;
      saveButton.disabled = finishButton.disabled = generateButton.disabled = active;
      regenerateButton.disabled = confirmEdit.disabled = editText.disabled = active;
    }
    async function stage(selection, signal) {
      var _a, _b;
      const entries = [...selection];
      const elements = entries.map(([element, record]) => {
        var _a2, _b2, _c;
        const { facts, name, selectors, region, destination, parent } = record;
        const label = normalizeStaticSemanticLabel(name);
        const current = inspect(element);
        if (!label || label !== name || current && current.name !== name || isStrictlyExcluded(element, true, false) || element.isConnected && !current && !isStrictlyExcluded(element, true)) {
          throw new Error("Scan again to review controls with changed or unsafe names.");
        }
        let ancestor = parent;
        const visited = /* @__PURE__ */ new Set([element]);
        while (ancestor && !selection.has(ancestor) && !((_a2 = candidates.get(ancestor)) == null ? void 0 : _a2.saved) && !visited.has(ancestor)) {
          visited.add(ancestor);
          ancestor = (_b2 = candidates.get(ancestor)) == null ? void 0 : _b2.parent;
        }
        const parentLabel = ancestor && !visited.has(ancestor) ? (_c = candidates.get(ancestor)) == null ? void 0 : _c.name : void 0;
        return {
          label,
          role: facts.role,
          category: category(facts.role),
          container: facts.container,
          description: describeControl(facts.role, label),
          selectors,
          region,
          destination,
          ...parentLabel && { parentLabel }
        };
      });
      const matches = [];
      const differences = { overflow: 0, ambiguous: 0 };
      const encoder = new TextEncoder();
      const sizes = elements.map((element) => encoder.encode(JSON.stringify(element)).length + 1);
      for (let start = 0; start < elements.length; ) {
        signal == null ? void 0 : signal.throwIfAborted();
        let end = start;
        let bytes = 0;
        while (end < elements.length && bytes + sizes[end] <= 65e3) bytes += sizes[end++];
        const response = await client.stage(elements.slice(start, end));
        differences.overflow += ((_a = response.differences) == null ? void 0 : _a.overflow) ?? 0;
        differences.ambiguous += ((_b = response.differences) == null ? void 0 : _b.ambiguous) ?? 0;
        for (const match of response.matches ?? []) {
          const index = match.index + start;
          remember(entries[index][1], match.element);
          matches.push({ index, element: match.element });
        }
        start = end;
      }
      return { differences, matches };
    }
    async function saveDraft() {
      if (saving) return;
      refresh();
      const selection = new Map([...candidates].filter(([, record]) => record.reviewed.checked));
      if (!selection.size) {
        setMode("review");
        status("Review labels", "Select reviewed controls with stable names before saving.");
        return;
      }
      busy(true);
      emphasize();
      status("Saving…", "Saving the reviewed elements to the draft.");
      try {
        const { differences } = await stage(selection);
        status("Draft saved", (differences == null ? void 0 : differences.overflow) || (differences == null ? void 0 : differences.ambiguous) ? `Draft saved. ${differences.overflow} exceeded the catalog limit and ${differences.ambiguous} had ambiguous identities. Review in Knowledge.` : "Draft saved. Approve it in Knowledge.");
      } catch (error) {
        status("Save failed", error instanceof Error ? error.message : "Reopen the scanner to try again.");
      } finally {
        busy(false);
      }
    }
    async function generate() {
      var _a, _b, _c;
      if (saving) return;
      refresh();
      const checked = [...candidates].some(([, record]) => record.reviewed.checked);
      const selection = new Map([...candidates].filter(([, record]) => !record.reviewed.disabled && (!checked || record.reviewed.checked) && (!record.saved || record.saved.needsDescription)));
      if (!selection.size) {
        progressMessage("No eligible controls in this selection.");
        return;
      }
      emphasize();
      busy(true);
      const task = generation = new AbortController();
      cancelGeneration.hidden = false;
      cancelGeneration.disabled = false;
      let saved = 0, processed = 0, uncertain = 0;
      progressMessage("Preparing controls in the draft…");
      try {
        const staged = await stage(selection, task.signal);
        const ids = /* @__PURE__ */ new Map();
        const records = [...selection.values()];
        for (const { index, element } of staged.matches ?? []) {
          if (element.needsDescription) ids.set(element.id, records[index]);
        }
        const missing = selection.size - (((_a = staged.matches) == null ? void 0 : _a.length) ?? 0);
        uncertain += missing;
        processed += missing;
        const keys = [...ids.keys()];
        for (let offset = 0; offset < keys.length && !task.signal.aborted; offset += 8) {
          progressMessage(`Generating descriptions · ${processed} of ${keys.length + missing}`);
          const result = await client.enrich(keys.slice(offset, offset + 8), task.signal, (seconds) => progressMessage(`Rate limited. Resuming in up to ${seconds} seconds…`));
          if (task.signal.aborted) break;
          for (const id of result.uncertain) {
            const record = ids.get(id);
            if (record) {
              record.failure = descriptionFailure((_c = (_b = result.diagnostics) == null ? void 0 : _b.find((item) => item.id === id)) == null ? void 0 : _c.reason);
              updateDescriptionRow(record);
            }
          }
          if (result.suggestions.length) {
            const updates = await client.save(result.suggestions.map(({ id, description, semantic, proof }) => ({ id, description, ai: { semantic, proof } })));
            for (const element of updates) remember(ids.get(element.id), element);
            saved += updates.length;
          }
          uncertain += result.uncertain.length;
          processed += result.suggestions.length + result.uncertain.length;
        }
        progressMessage(`${task.signal.aborted ? "Generation cancelled. " : ""}${saved} AI descriptions saved to draft · ${uncertain} need review. Approve changes in Knowledge.`);
      } catch (error) {
        progressMessage(task.signal.aborted ? `Generation cancelled. ${saved} AI descriptions saved to draft.` : `${saved} AI descriptions saved. ${error instanceof Error ? error.message : "Generation could not finish."}`);
      } finally {
        generation = void 0;
        cancelGeneration.hidden = true;
        busy(false);
      }
    }
    async function changeDescription(regenerate) {
      var _a, _b, _c, _d;
      const selected = editing;
      if (saving || !selected) return;
      const { element, record } = selected;
      if (!record.identifiable || isStrictlyExcluded(element, true, false)) return;
      const description = editText.value.normalize("NFKC").replace(/\s+/g, " ").trim();
      const activePreview = ((_a = selected.preview) == null ? void 0 : _a.description) === description ? selected.preview : void 0;
      if (!regenerate && record.saved && description === record.description && !activePreview) {
        dialog.close();
        return;
      }
      busy(true);
      editorMessage(regenerate ? "Generating a grounded suggestion…" : "Saving to draft…");
      const close = find("[data-close-description]");
      close.disabled = !regenerate;
      const task = selected.task = regenerate ? new AbortController() : void 0;
      try {
        const result = !record.saved ? await stage(/* @__PURE__ */ new Map([[element, record]])) : void 0;
        if (result && !((_b = result.matches) == null ? void 0 : _b.length) || !record.saved) throw new Error("This control has no unique draft identity.");
        if (task) {
          task.signal.throwIfAborted();
          const enriched = await client.enrich([record.saved.id], task.signal, (seconds) => editorMessage(`Rate limited. Resuming in up to ${seconds} seconds…`), true);
          task.signal.throwIfAborted();
          const suggestion = enriched.suggestions[0];
          selected.preview = suggestion ?? activePreview;
          if (suggestion) renderEditor(record, suggestion);
          record.failure = suggestion ? void 0 : descriptionFailure((_d = (_c = enriched.diagnostics) == null ? void 0 : _c.find((item) => item.id === record.saved.id)) == null ? void 0 : _d.reason);
          updateDescriptionRow(record);
          editorMessage(suggestion ? "Preview ready. Save changes to keep it in the draft." : record.failure);
        } else {
          const [saved] = await client.save([{
            id: record.saved.id,
            description,
            ai: activePreview && { semantic: activePreview.semantic, proof: activePreview.proof }
          }]);
          remember(record, saved);
          filter();
          progressMessage("Description saved to draft. Approve changes in Knowledge.");
          dialog.close();
        }
      } catch (error) {
        if (!(task == null ? void 0 : task.signal.aborted)) editorMessage(error instanceof Error ? error.message : "The change could not finish.");
      } finally {
        selected.task = void 0;
        close.disabled = false;
        busy(false);
      }
    }
    root.addEventListener("click", (event) => {
      var _a, _b;
      if (!(event.target instanceof Element)) return;
      const action = event.target.closest("button");
      if (!action) return;
      if (action.matches("[data-cancel]")) {
        destroy(true);
        return;
      }
      if (action.matches("[data-cancel-generation]")) {
        cancelGeneration.disabled = true;
        generation == null ? void 0 : generation.abort();
        return;
      }
      if (action.matches("[data-close-description]")) {
        (_a = editing == null ? void 0 : editing.task) == null ? void 0 : _a.abort();
        dialog.close();
        return;
      }
      if (saving) return;
      if (!valid()) {
        status("Scan expired", "This scan expired or the route changed.");
        return;
      }
      if (action.matches("[data-edit-description]")) {
        visibleTargets();
        for (const [original, record] of candidates) if (record.edit === action) {
          const target = ((_b = [...live].find(([, candidate]) => candidate === record)) == null ? void 0 : _b[0]) ?? original;
          openDescription(target, record);
          break;
        }
      } else if (action.matches("[data-generate]")) {
        void generate();
      } else if (action.matches("[data-regenerate],[data-save-description]")) {
        void changeDescription(action.matches("[data-regenerate]"));
      } else if (action.matches("[data-scan]")) {
        setMode("scan");
        status("Scanning…", "Finding controls on this page.");
        discover(() => {
          setMode("review");
          status(`${candidates.size} found`, `${candidates.size} elements found.`);
        });
      } else if (action.matches("[data-interact]")) {
        if (interactButton.getAttribute("aria-pressed") === "true") {
          setMode("review");
          return;
        }
        setMode("interact");
        status("Interacting", "Open a menu or dialog to discover more controls.");
        discover(() => {
        });
      } else if (action.matches("[data-review-all],[data-clear-review]")) {
        const include = action.matches("[data-review-all]");
        for (const record of candidates.values()) record.reviewed.checked = include && !record.reviewed.disabled;
      } else if (action.matches("[data-save],[data-finish]")) {
        void saveDraft();
      }
    }, { signal: controller.signal });
    function panelHover(event) {
      if (editing || !picking) return;
      const row = event.target.closest("li");
      for (const [target, record] of live) if (record.item === row) {
        if (hovered !== record) emphasize(target, record);
        return;
      }
      emphasize();
    }
    list.addEventListener("pointerover", panelHover);
    list.addEventListener("pointerleave", () => {
      if (!editing) emphasize();
    });
    function websiteTarget(event) {
      return event.composedPath().find((node) => node instanceof Element && live.has(node));
    }
    const select = (event) => {
      var _a;
      if (editing || !valid() || event.composedPath().includes(dock.host)) return;
      if (interacting && (event.type === "click" || event.type === "keydown")) {
        window.clearTimeout(scheduled);
        scheduled = window.setTimeout(() => discover(() => {
        }), 120);
      }
      if (!picking) return;
      if (event instanceof KeyboardEvent && !["Enter", " "].includes(event.key)) return;
      const target = websiteTarget(event);
      if (!target) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.type === "click" || event.type === "keydown") {
        const record = live.get(target);
        if (((_a = inspect(target)) == null ? void 0 : _a.name) === record.name) openDescription(target, record);
      }
    };
    window.addEventListener("pointerover", (event) => {
      if (!picking || editing || event.composedPath().includes(dock.host)) return;
      const target = websiteTarget(event);
      const record = target && live.get(target);
      if (hovered !== record) emphasize(target, record);
    }, { capture: true, passive: true, signal: controller.signal });
    for (const type of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "keydown", "auxclick", "contextmenu"]) {
      window.addEventListener(type, select, { capture: true, signal: controller.signal });
    }
    return { destroy };
  }
};
export {
  scanner
};
//# sourceMappingURL=scan-B4Yqbd98.js.map
