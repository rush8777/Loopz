import { g as geoDockMark, d as dockIcon, a as dockTrigger, b as dockPopup, E as EditorDock, c as dockPanelStyles } from "./EditorDockPanelStyles-CWIGVhON.js";
import { i as isApprovedSemanticAttribute, c as composedParent, s as strictSemanticRoute, m as matchesScreenPage, a as interfaceNodes, b as isStrictlyExcluded, n as normalizeStaticSemanticLabel, r as readStrictSemantics, d as isInterfaceCandidate, e as suggestInterfaceLabel, f as coarsePosition } from "./reader-Bwsds6p3.js";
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
    <p class="muted">Review names and descriptions. Include only product controls whose labels are safe to share.</p>
    <p class="muted" data-discovery-summary></p>
    <div class="row"><button type="button" data-review-all>Include all named controls</button><button type="button" data-clear-review>Clear selection</button></div>
    <ol data-list aria-label="Scanned interface elements"></ol>
    <p class="muted" data-scan-message hidden></p>
    <div class="row"><button type="button" data-save data-primary>Save draft</button></div>
  </div>`, geoDockMark) + dockPopup("status", "Scan status", `<div class="dock-pop-body">
    <p class="muted" data-scan-message>Scan the page or select an element to get started.</p>
  </div>`);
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
      candidates.clear();
      dock.destroy(animate);
    }
    dock.mount(dockPanelStyles, scanControls, scanPopups);
    dock.setMode("scan");
    const root = dock.root;
    const find = (selector) => root.querySelector(selector);
    const list = find("[data-list]");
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
      var _a;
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
      if (candidates.size >= MAX_CANDIDATES) {
        limited = true;
        return;
      }
      const { facts, name } = observed;
      const item = document.createElement("li");
      const include = document.createElement("label");
      include.className = "row";
      const reviewed = document.createElement("input");
      reviewed.type = "checkbox";
      include.append(reviewed, document.createTextNode("Include reviewed " + (name ?? facts.role)));
      reviewed.style.width = "auto";
      const label = document.createElement("label");
      label.textContent = "Name";
      const input = document.createElement("input");
      input.readOnly = true;
      input.value = name ?? "";
      input.placeholder = "No safe name found";
      label.append(input);
      const descriptionLabel = document.createElement("label");
      descriptionLabel.textContent = "Description";
      const description = document.createElement("textarea");
      description.rows = 2;
      description.maxLength = 360;
      description.value = name ? describeControl(facts.role, name) : "";
      descriptionLabel.append(description);
      const detail = document.createElement("small");
      const selectors = safeTargets(element);
      const region = coarsePosition(element);
      const destination = navigationTarget(element);
      candidates.set(element, { facts, name, input, reviewed, description, selectors, region, destination, detail });
      item.append(include, detail, label, descriptionLabel);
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
    async function saveDraft() {
      if (saving) return;
      refresh();
      const reviewed = new Map([...candidates].filter(([, record]) => record.reviewed.checked));
      const elements = [...reviewed].map(([element, record]) => {
        var _a, _b;
        const { facts, name, input, description, selectors, region, destination, parent } = record;
        const label = normalizeStaticSemanticLabel(input.value);
        const current = inspect(element);
        if (!label || label !== name || current && current.name !== name || isStrictlyExcluded(element, true, false) || element.isConnected && !current && !isStrictlyExcluded(element, true)) return null;
        let ancestor = parent;
        const visited = /* @__PURE__ */ new Set([element]);
        while (ancestor && !reviewed.has(ancestor) && !visited.has(ancestor)) {
          visited.add(ancestor);
          ancestor = (_a = candidates.get(ancestor)) == null ? void 0 : _a.parent;
        }
        const parentLabel = ancestor && !visited.has(ancestor) ? (_b = reviewed.get(ancestor)) == null ? void 0 : _b.name : void 0;
        return {
          label,
          role: facts.role,
          category: category(facts.role),
          container: facts.container,
          description: description.value.trim(),
          selectors,
          region,
          destination,
          ...parentLabel && { parentLabel }
        };
      });
      if (!elements.length || elements.some((element) => !element)) {
        setMode("review");
        dock.show("review");
        status("Review labels", "Select reviewed controls with stable names before saving.");
        return;
      }
      const body = JSON.stringify({ version: access.version, elements });
      if (new TextEncoder().encode(body).byteLength > 65536) {
        setMode("review");
        dock.show("review");
        status("Selection too large", "Save a smaller group of reviewed controls.");
        return;
      }
      saving = saveButton.disabled = finishButton.disabled = true;
      setMode("finish");
      status("Saving…", "Saving the reviewed elements to the draft.");
      try {
        const result = await fetch(endpoint + "/draft", { method: "POST", credentials: "omit", headers: {
          Authorization: `Bearer ${access.token}`,
          "Content-Type": "application/json"
        }, body, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8e3)]) });
        if (!result.ok) throw new Error("save");
        const { version, differences } = await result.json();
        access.version = version;
        status("Draft saved", (differences == null ? void 0 : differences.overflow) || (differences == null ? void 0 : differences.ambiguous) ? `Draft saved. ${differences.overflow} exceeded the catalog limit and ${differences.ambiguous} had ambiguous identities. Review in Knowledge.` : "Draft saved. Approve it in Knowledge.");
        dock.show("status");
      } catch {
        status("Save failed", "Couldn’t save. Prepare a new scan if the draft changed.");
        dock.show("status");
      } finally {
        saving = saveButton.disabled = finishButton.disabled = false;
      }
    }
    root.addEventListener("click", (event) => {
      if (!(event.target instanceof Element)) return;
      const action = event.target.closest("button");
      if (!action) return;
      if (action.matches("[data-cancel]")) {
        destroy(true);
        return;
      }
      if (!valid()) {
        status("Scan expired", "This scan expired or the route changed.");
        dock.show("status");
        return;
      }
      if (action.matches("[data-scan]")) {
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
      var _a;
      if (!picking || !valid() || event.composedPath().includes(dock.host)) return;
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
      (_a = candidates.get(target)) == null ? void 0 : _a.input.focus();
    };
    for (const type of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "keydown"]) {
      window.addEventListener(type, select, { capture: true, signal: controller.signal });
    }
    return { destroy };
  }
};
export {
  scanner
};
//# sourceMappingURL=scan-NS_wP7Z0.js.map
