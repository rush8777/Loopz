import { g as geoDockMark, d as dockIcon, a as dockTrigger, b as dockPopup, E as EditorDock, c as dockPanelStyles } from "./EditorDockPanelStyles-CWIGVhON.js";
import { m as matchesScreenPage, w as walkInterface, r as readStrictSemantics, n as normalizeStaticSemanticLabel } from "./reader-BhObnvwR.js";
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
    <p class="muted">Enter static labels for the elements you want to save.</p>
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
    const valid = () => !controller.signal.aborted && path === location.pathname && Date.parse(access.expiresAt) > Date.now();
    function destroy(animate = false) {
      controller.abort();
      candidates.clear();
      dock.destroy(animate);
    }
    dock.mount(dockPanelStyles, scanControls, scanPopups);
    dock.setMode("scan");
    const root = dock.root;
    const find = (selector) => root.querySelector(selector);
    const list = find("[data-list]");
    const inputRows = /* @__PURE__ */ new Map();
    const pickButton = find("[data-pick]");
    const interactButton = find("[data-interact]");
    const saveButton = find("[data-save]");
    const finishButton = find("[data-finish]");
    let picking = false;
    let saving = false;
    function setMode(mode) {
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
    function add(element) {
      if (candidates.has(element) || candidates.size >= 60) return;
      const facts = readStrictSemantics(element, noLabels, true);
      if (!facts) return;
      candidates.set(element, facts);
      const item = document.createElement("li");
      const label = document.createElement("label");
      label.textContent = `${facts.role} ${candidates.size}${facts.container ? " · " + facts.container : ""}`;
      const input = document.createElement("input");
      input.maxLength = 100;
      input.placeholder = "Reviewed static label";
      label.append(input);
      item.append(label);
      list.append(item);
      inputRows.set(element, input);
      find("[data-count]").textContent = String(candidates.size);
    }
    async function saveDraft() {
      if (saving) return;
      const reviewed = [...inputRows].filter(([, input]) => input.value.trim());
      const elements = reviewed.map(([element, input]) => {
        const label = normalizeStaticSemanticLabel(input.value);
        const facts = label ? readStrictSemantics(element, /* @__PURE__ */ new Set([label]), true) : null;
        return label && (facts == null ? void 0 : facts.label) === label ? {
          label,
          role: facts.role,
          category: category(facts.role),
          container: facts.container,
          description: "",
          selectors: []
        } : null;
      });
      if (!elements.length || elements.some((element) => !element)) {
        setMode("review");
        dock.show("review");
        status("Review labels", "Review labels against visible static controls before saving.");
        return;
      }
      saving = saveButton.disabled = finishButton.disabled = true;
      setMode("finish");
      status("Saving…", "Saving the reviewed elements to the draft.");
      try {
        const result = await fetch(endpoint + "/draft", { method: "POST", credentials: "omit", headers: {
          Authorization: `Bearer ${access.token}`,
          "Content-Type": "application/json"
        }, body: JSON.stringify({ version: access.version, elements }), signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8e3)]) });
        if (!result.ok) throw new Error("save");
        const { version } = await result.json();
        access.version = version;
        status("Draft saved", "Draft saved. Approve it in Knowledge.");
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
        walkInterface(add, controller.signal);
        setMode("review");
        dock.show("review", action);
        status(`${candidates.size} found`, `${candidates.size} elements found.`);
      } else if (action.matches("[data-pick]")) {
        setMode("select");
        dock.show(null);
        status("Selecting", "Select a control on this page.");
      } else if (action.matches("[data-interact]")) {
        setMode("interact");
        dock.show(null);
        status("Interacting", "Open a menu or dialog, then scan again.");
      } else if (action.matches('[data-open-popup="review"]') && dock.activePopup === "review") {
        setMode("review");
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
      (_a = inputRows.get(target)) == null ? void 0 : _a.focus();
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
//# sourceMappingURL=scan-GPRQAF7n.js.map
