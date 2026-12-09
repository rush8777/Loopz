import { g as geoDockMark, d as dockIcon, a as dockTrigger, b as dockPopup, E as EditorDock, c as dockPanelStyles } from "./EditorDockPanelStyles-CWIGVhON.js";
import { i as isApprovedSemanticAttribute, c as composedParent, s as strictSemanticRoute, m as matchesScreenPage, a as interfaceNodes, b as isStrictlyExcluded, r as readStrictSemantics, n as normalizeStaticSemanticLabel, d as isInterfaceCandidate, e as coarsePosition, f as suggestInterfaceLabel, g as resolveHighlightTarget } from "./reader-LO_1w2ag.js";
import { p as positionFrame, s as setRect, c as clampPosition } from "./module-YYLALRkX.js";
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
    <button type="button" data-pick aria-pressed="false" aria-label="Select element" title="Select an element">${dockIcon("select")}</button>
  </div>
  <div class="dock-group">
    ${dockTrigger("review", "Review", dockIcon("target") + '<span class="dock-wide-label">Review</span><span class="dock-chip" data-count>0</span>')}
    <button type="button" data-finish data-primary title="Finish and save draft">${dockIcon("check")} Finish</button>
  </div>
  <div class="dock-group">
    ${dockTrigger("status", "Scan status", '<span class="dock-status-text" data-status role="status" aria-live="polite">Ready</span>')}
    <button type="button" data-cancel aria-label="Close Interface Scan" title="Close Interface Scan">${dockIcon("close")}</button>
  </div>`;
const scanPopups = dockPopup("review", "Review interface elements", `<div class="dock-pop-body">
    <p class="muted">Select controls to generate descriptions for, or leave the selection empty to generate for all eligible controls.</p>
    <p class="muted" data-discovery-summary></p>
    <div class="row"><button type="button" data-review-all>Include all named controls</button><button type="button" data-clear-review>Clear selection</button></div>
    <div class="row"><button type="button" data-generate data-primary>Generate AI descriptions</button><button type="button" data-cancel-generation hidden>Cancel generation</button></div>
    <p class="muted" data-generation-progress role="status" hidden></p>
    <ol data-list aria-label="Scanned interface elements"></ol>
    <p class="muted" data-scan-message hidden></p>
    <div class="row"><button type="button" data-save data-primary>Save draft</button></div>
  </div>`, geoDockMark) + dockPopup("status", "Scan status", `<div class="dock-pop-body">
    <p class="muted" data-scan-message>Scan the page or select an element to get started.</p>
  </div>`);
const scanDescriptionPanel = `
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
function scanHighlight(outline, caption) {
  let clear = () => {
  };
  return {
    hide() {
      clear();
    },
    show(initial, label, resolve, scroll) {
      clear();
      let target = initial;
      caption.textContent = label;
      const events = new AbortController();
      const frame = positionFrame(render);
      const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(frame.request) : void 0;
      observer == null ? void 0 : observer.observe(initial);
      function render() {
        const next = resolve(target ?? initial);
        if (next !== target) {
          observer == null ? void 0 : observer.disconnect();
          if (next) observer == null ? void 0 : observer.observe(next);
          target = next;
        }
        const rect = target == null ? void 0 : target.getBoundingClientRect();
        outline.hidden = !rect || rect.width < 1 || rect.height < 1 || rect.bottom <= 0 || rect.right <= 0 || rect.top >= innerHeight || rect.left >= innerWidth;
        if (!rect || outline.hidden) return;
        setRect(outline, rect.left, rect.top, rect.width, rect.height);
        const left = clampPosition(rect.left, 4, Math.max(4, innerWidth - caption.offsetWidth - 4));
        caption.style.left = `${left - rect.left}px`;
        caption.style.top = rect.top >= 26 ? "-26px" : "2px";
      }
      for (const name of ["resize", "scroll"]) window.addEventListener(
        name,
        frame.request,
        { capture: true, passive: true, signal: events.signal }
      );
      const check = window.setInterval(frame.request, 500);
      clear = () => {
        events.abort();
        window.clearInterval(check);
        observer == null ? void 0 : observer.disconnect();
        frame.cancel();
        outline.hidden = true;
      };
      if (scroll) initial.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
      render();
    }
  };
}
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
    let observer;
    let scheduled;
    let traversal;
    let excluded = 0;
    const excludedNodes = /* @__PURE__ */ new WeakSet();
    let limited = false;
    const valid = () => !controller.signal.aborted && path === location.pathname && Date.parse(access.expiresAt) > Date.now();
    function stopDiscovery() {
      observer == null ? void 0 : observer.disconnect();
      observer = void 0;
      window.clearTimeout(scheduled);
      window.clearTimeout(traversal);
      scheduled = traversal = void 0;
    }
    function destroy(animate = false) {
      stopDiscovery();
      window.clearInterval(expiry);
      controller.abort();
      generation == null ? void 0 : generation.abort();
      highlight.hide();
      candidates.clear();
      dock.destroy(animate);
    }
    dock.mount(dockPanelStyles + scanDescriptionStyles, scanControls, scanPopups + scanDescriptionPanel);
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
    const highlight = scanHighlight(find("[data-scan-outline]"), find("[data-scan-outline] span"));
    root.append(find("[data-scan-outline]"), dialog);
    let editing;
    let generation;
    const expiry = window.setInterval(() => {
      if (!valid()) destroy();
    }, 500);
    const pickButton = find("[data-pick]");
    const interactButton = find("[data-interact]");
    const saveButton = find("[data-save]");
    const finishButton = find("[data-finish]");
    let picking = false;
    let saving = false;
    function setMode(mode) {
      stopDiscovery();
      if (!editing) highlight.hide();
      picking = mode === "select";
      pickButton.setAttribute("aria-pressed", String(picking));
      interactButton.setAttribute("aria-pressed", String(mode === "interact"));
      dock.setMode(mode);
    }
    function status(label, message) {
      find("[data-status]").textContent = label;
      for (const detail of root.querySelectorAll("[data-scan-message]")) {
        detail.textContent = message;
        detail.hidden = !message;
      }
    }
    function inspect(element) {
      const facts = readStrictSemantics(element, noLabels, true);
      if (!facts) return null;
      const name = suggestInterfaceLabel(element);
      if (name && /\b(?:ignore (?:all |any )?(?:previous |prior )?instructions|system prompt|reveal private)\b/i.test(name)) return null;
      return { facts, name };
    }
    function add(element) {
      var _a, _b;
      const observed = inspect(element);
      if (!observed) {
        if (isStrictlyExcluded(element, true) && !excludedNodes.has(element)) {
          excludedNodes.add(element);
          excluded++;
        }
        return;
      }
      const previous = candidates.get(element);
      if (previous && previous.name === observed.name && previous.facts.role === observed.facts.role) return;
      if (previous) {
        (_a = previous.input.closest("li")) == null ? void 0 : _a.remove();
        candidates.delete(element);
      }
      const { facts, name } = observed;
      const selectors = safeTargets(element);
      const replaced = selectors.length ? [...candidates].find(([node, record2]) => !node.isConnected && record2.name === name && record2.facts.role === facts.role && record2.selectors.some((selector) => selectors.includes(selector))) : void 0;
      if (replaced) {
        (_b = replaced[1].input.closest("li")) == null ? void 0 : _b.remove();
        candidates.delete(replaced[0]);
      }
      if (candidates.size >= MAX_CANDIDATES) {
        limited = true;
        return;
      }
      const item = document.createElement("li");
      const include = document.createElement("label");
      include.className = "row";
      const reviewed = document.createElement("input");
      reviewed.type = "checkbox";
      reviewed.checked = (replaced == null ? void 0 : replaced[1].reviewed.checked) ?? false;
      include.append(reviewed, document.createTextNode("Include reviewed " + (name ?? facts.role)));
      reviewed.style.width = "auto";
      const label = document.createElement("label");
      label.textContent = "Name";
      const input = document.createElement("input");
      input.readOnly = true;
      input.value = name ?? "";
      input.placeholder = "No safe name found";
      label.append(input);
      const edit = document.createElement("button");
      edit.type = "button";
      edit.dataset.editDescription = "";
      edit.textContent = "Edit description";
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
        input,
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
      item.append(include, detail, label, edit, detailStatus);
      item.addEventListener("pointerenter", () => {
        if (!editing && !saving) showHighlight(element, record, false);
      });
      item.addEventListener("pointerleave", () => {
        if (!editing) highlight.hide();
      });
      item.addEventListener("focusin", () => {
        if (!editing && !saving) showHighlight(element, record, false);
      });
      item.addEventListener("focusout", (event) => {
        if (!editing && !(event.relatedTarget instanceof Node && item.contains(event.relatedTarget))) highlight.hide();
      });
      edit.addEventListener("click", () => openDescription(element, record));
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
      let attention = 0;
      for (const [element, record] of candidates) {
        const { facts, name, detail, reviewed } = record;
        if (element.isConnected && !isStrictlyExcluded(element, true)) {
          record.selectors = safeTargets(element);
          record.parent = semanticParent(element, observed);
        }
        const ambiguous = (byName.get(nameKey(record)) ?? 0) > 1 && !record.selectors.length;
        reviewed.disabled = ambiguous || !name || isStrictlyExcluded(element, true, false);
        if (reviewed.disabled) {
          reviewed.checked = false;
          attention++;
        }
        record.edit.disabled = reviewed.disabled;
        detail.textContent = [
          category(facts.role),
          facts.role,
          facts.container,
          ambiguous ? "Ambiguous target" : record.selectors.length ? "Reliable · " + record.selectors.join(" · ") : "Moderate · label and role",
          !element.isConnected || isStrictlyExcluded(element, true) ? "Previously observed" : void 0,
          record.destination
        ].filter(Boolean).join(" · ");
      }
      find("[data-count]").textContent = String(candidates.size);
      find("[data-discovery-summary]").textContent = `${candidates.size} discovered · ${attention} need attention · ${excluded} excluded${limited ? " · Scan limit reached" : ""}`;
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
          limited = true;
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
    }
    function remember(record, saved) {
      savedControls.set(saved.id, saved);
      record.saved = saved;
      record.description = saved.description;
      updateDescriptionRow(record);
    }
    function showHighlight(element, record, scroll) {
      const label = record.name;
      if (!label) return;
      highlight.show(element, label, (current) => {
        const observed = inspect(current);
        if ((observed == null ? void 0 : observed.name) === label && observed.facts.role === record.facts.role) return current;
        if (!record.selectors.length) return null;
        return resolveHighlightTarget({
          label,
          role: record.facts.role,
          selectors: record.selectors,
          container: record.facts.container,
          destination: record.destination
        }, controller.signal, () => false);
      }, scroll);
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
      if (saving || generation || record.reviewed.disabled || dialog.open) return;
      setMode("review");
      dock.show(null);
      editing = { element, record };
      find("[data-description-title]").textContent = record.name ?? record.facts.role;
      renderEditor(record);
      editorMessage("");
      showHighlight(element, record, true);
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
      highlight.hide();
      if (!valid()) return;
      dock.show("review");
      closed == null ? void 0 : closed.record.edit.focus({ preventScroll: true });
      highlight.hide();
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
        const { facts, name, input, selectors, region, destination, parent } = record;
        const label = normalizeStaticSemanticLabel(input.value);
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
        dock.show("review");
        status("Review labels", "Select reviewed controls with stable names before saving.");
        return;
      }
      busy(true);
      setMode("finish");
      status("Saving…", "Saving the reviewed elements to the draft.");
      try {
        const { differences } = await stage(selection);
        status("Draft saved", (differences == null ? void 0 : differences.overflow) || (differences == null ? void 0 : differences.ambiguous) ? `Draft saved. ${differences.overflow} exceeded the catalog limit and ${differences.ambiguous} had ambiguous identities. Review in Knowledge.` : "Draft saved. Approve it in Knowledge.");
        dock.show("status");
      } catch (error) {
        status("Save failed", error instanceof Error ? error.message : "Reopen the scanner to try again.");
        dock.show("status");
      } finally {
        busy(false);
      }
    }
    async function generate() {
      var _a;
      if (saving) return;
      refresh();
      const checked = [...candidates].some(([, record]) => record.reviewed.checked);
      const selection = new Map([...candidates].filter(([, record]) => !record.reviewed.disabled && (!checked || record.reviewed.checked) && (!record.saved || record.saved.needsDescription)));
      if (!selection.size) {
        progressMessage("No eligible controls in this selection.");
        return;
      }
      highlight.hide();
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
      var _a, _b;
      const selected = editing;
      if (saving || !selected) return;
      const { element, record } = selected;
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
          editorMessage(suggestion ? "Preview ready. Save changes to keep it in the draft." : "Geo couldn’t verify a description. Review or edit it manually.");
        } else {
          const [saved] = await client.save([{
            id: record.saved.id,
            description,
            ai: activePreview && { semantic: activePreview.semantic, proof: activePreview.proof }
          }]);
          remember(record, saved);
          record.reviewed.checked = true;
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
      var _a;
      if (!(event.target instanceof Element)) return;
      const action = event.target.closest("button");
      if (!action) return;
      if (action.matches("[data-cancel]")) {
        if (saving) {
          generation == null ? void 0 : generation.abort();
          return;
        }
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
      if (saving && !action.matches("[data-open-popup],[data-dismiss-popup]")) return;
      if (!valid()) {
        status("Scan expired", "This scan expired or the route changed.");
        dock.show("status");
        return;
      }
      if (action.matches("[data-generate]")) {
        void generate();
      } else if (action.matches("[data-regenerate],[data-save-description]")) {
        void changeDescription(action.matches("[data-regenerate]"));
      } else if (action.matches("[data-scan]")) {
        setMode("scan");
        status("Scanning…", "Finding controls on this page.");
        discover(() => {
          setMode("review");
          dock.show("review", action);
          status(`${candidates.size} found`, `${candidates.size} elements found.`);
        });
      } else if (action.matches("[data-pick]")) {
        setMode("select");
        dock.show(null);
        status("Selecting", "Select a control on this page.");
      } else if (action.matches("[data-interact]")) {
        setMode("interact");
        dock.show(null);
        status("Interacting", "Open a menu or dialog to discover more controls.");
        const scanVisible = () => discover(() => status("Interacting", `${candidates.size} elements observed. Open Review when ready.`));
        observer = new MutationObserver(() => {
          if (scheduled !== void 0) return;
          scheduled = window.setTimeout(() => {
            scheduled = void 0;
            scanVisible();
          }, 80);
        });
        observer.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["hidden", "open", "inert", "aria-hidden", "aria-expanded", "class", "style"]
        });
        scanVisible();
      } else if (action.matches('[data-open-popup="review"]') && dock.activePopup === "review") {
        setMode("review");
        refresh();
      } else if (action.matches("[data-review-all],[data-clear-review]")) {
        const include = action.matches("[data-review-all]");
        for (const record of candidates.values()) record.reviewed.checked = include && !record.reviewed.disabled;
      } else if (action.matches("[data-save],[data-finish]")) {
        void saveDraft();
      }
    }, { signal: controller.signal });
    const select = (event) => {
      if (!picking || !valid() || event.composedPath().includes(dock.host)) return;
      if (event instanceof KeyboardEvent && event.key === "Escape") {
        setMode("review");
        dock.show("review");
        return;
      }
      if (event instanceof KeyboardEvent && !["Enter", " "].includes(event.key)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.type !== "click" && event.type !== "keydown") return;
      const target = event.composedPath().find((node) => node instanceof Element && !!readStrictSemantics(node, noLabels, true));
      if (!(target instanceof Element)) return;
      setMode("review");
      add(target);
      dock.show("review");
      refresh();
      const record = candidates.get(target);
      if (record) openDescription(target, record);
    };
    window.addEventListener("pointerover", (event) => {
      if (!picking || event.composedPath().includes(dock.host)) return;
      const target = event.composedPath().find((node) => node instanceof Element && candidates.has(node));
      if (target instanceof Element) showHighlight(target, candidates.get(target), false);
      else highlight.hide();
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
//# sourceMappingURL=scan-DBqu29u5.js.map
