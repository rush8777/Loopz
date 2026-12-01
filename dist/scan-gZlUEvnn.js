import { E as EditorDock, d as dockTrigger, a as dockPopup } from "./EditorDock-SAgznrZK.js";
import { m as matchesScreenPage, w as walkInterface, n as normalizeStaticSemanticLabel, r as readStrictSemantics } from "./reader-CHRewOzc.js";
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
    function destroy() {
      controller.abort();
      candidates.clear();
      dock.destroy();
    }
    dock.mount(
      `.scan-list{max-height:min(40vh,280px);overflow:auto}.scan-list label{display:grid;gap:4px;margin:8px 0}.scan-list input{padding:6px;border:1px solid #a1a1aa;border-radius:4px;width:95%}.scan-save{padding:7px 12px;border:1px solid #b9c5db;border-radius:7px;background:#f1f5fb;color:#172640;font:inherit;cursor:pointer}`,
      '<span>Interface Scan</span><button type="button" data-scan>Scan</button><button type="button" data-pick>Select element</button><button type="button" data-interact>Interact</button>' + dockTrigger("review", "Review", "Review") + '<button type="button" data-cancel>Cancel</button><span role="status" data-status></span>',
      dockPopup(
        "review",
        "Review interface elements",
        '<div class="dock-pop-body"><p>Enter static labels and select the elements to save.</p><div class="scan-list" data-list></div><button class="scan-save" type="button" data-save>Save draft</button></div>'
      )
    );
    dock.setMode("interface-scan");
    const root = dock.root;
    const find = (selector) => root.querySelector(selector);
    const status = (value) => {
      find("[data-status]").textContent = value;
    };
    const list = find("[data-list]");
    const inputRows = /* @__PURE__ */ new Map();
    let picking = false;
    let saving = false;
    function add(element) {
      if (candidates.has(element) || candidates.size >= 60) return;
      const facts = readStrictSemantics(element, noLabels, true);
      if (!facts) return;
      candidates.set(element, facts);
      const label = document.createElement("label");
      label.textContent = `${facts.role} ${candidates.size}${facts.container ? " · " + facts.container : ""}`;
      const input = document.createElement("input");
      input.maxLength = 100;
      input.placeholder = "Reviewed static label";
      label.append(input);
      list.append(label);
      inputRows.set(element, input);
    }
    root.addEventListener("click", (event) => {
      if (!(event.target instanceof Element)) return;
      const action = event.target.closest("button");
      if (!action) return;
      if (action.matches("[data-cancel]")) {
        destroy();
        return;
      }
      if (!valid()) {
        status("This scan expired or the route changed.");
        return;
      }
      if (action.matches("[data-scan]")) {
        picking = false;
        walkInterface(add, controller.signal);
        dock.show("review");
        status(`${candidates.size} candidates`);
      } else if (action.matches("[data-pick]")) {
        picking = true;
        dock.show(null);
        status("Select a control on this page.");
      } else if (action.matches("[data-interact]")) {
        picking = false;
        dock.show(null);
        status("Open a menu or dialog, then scan again.");
      } else if (action.matches("[data-save]") && !saving) {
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
          status("Review labels against visible static controls before saving.");
          return;
        }
        saving = true;
        void fetch(endpoint + "/draft", { method: "POST", credentials: "omit", headers: {
          Authorization: `Bearer ${access.token}`,
          "Content-Type": "application/json"
        }, body: JSON.stringify({ version: access.version, elements }), signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8e3)]) }).then(async (result) => {
          if (!result.ok) throw new Error("save");
          const { version } = await result.json();
          access.version = version;
          status("Draft saved. Approve it in Knowledge.");
        }).catch(() => status("Couldn’t save. Prepare a new scan if the draft changed.")).finally(() => {
          saving = false;
        });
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
      picking = false;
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
//# sourceMappingURL=scan-gZlUEvnn.js.map
