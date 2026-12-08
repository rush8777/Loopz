import { EditorDock } from "../editor/EditorDock";
import { dockPanelStyles } from "../editor/EditorDockPanelStyles";
import { isStrictlyExcluded, normalizeStaticSemanticLabel, readStrictSemantics, suggestInterfaceLabel } from "../../dom/StrictSemantics";
import { interfaceNodes, isInterfaceCandidate, matchesScreenPage } from "./reader";
import { coarsePosition } from "./geometry";
import { describeControl, MAX_CANDIDATES, navigationTarget, safeTargets, semanticParent } from "./discovery";
import { scanControls, scanPopups } from "./scanDock";
import type { ScanRuntime } from "./types";

const noLabels = new Set<string>();
const category = (role: string) => ["navigation", "link", "tab", "menu", "menuitem"].includes(role) ? "Navigation"
  : ["form", "textbox", "combobox", "radio", "checkbox"].includes(role) ? "Forms"
    : role === "table" ? "Data displays" : ["heading", "note"].includes(role) ? "Content" : "Controls";

export const scanner: ScanRuntime = {
  async start(apiBase, token) {
    if (window !== window.top) return null;
    const endpoint = `${apiBase}/public/interface-editor`;
    const exchanged = await fetch(endpoint + "/exchange", { method: "POST", credentials: "omit",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }), signal: AbortSignal.timeout(8000) });
    if (!exchanged.ok) return null;
    const access = await exchanged.json() as { token: string; route: string; version: number; expiresAt: string };
    if (!matchesScreenPage(access.route, location.pathname)) return null;
    const controller = new AbortController();
    const path = location.pathname;
    const dock = new EditorDock();
    const candidates = new Map<Element, Candidate>();
    let observer: MutationObserver | undefined;
    let scheduled: number | undefined;
    let traversal: number | undefined;
    let excluded = 0;
    const excludedNodes = new WeakSet<Element>();
    let limited = false;
    const valid = () => !controller.signal.aborted && path === location.pathname && Date.parse(access.expiresAt) > Date.now();
    function stopDiscovery() {
      observer?.disconnect();
      observer = undefined;
      window.clearTimeout(scheduled);
      window.clearTimeout(traversal);
      scheduled = traversal = undefined;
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
    const find = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
    const list = find("[data-list]");
    const expiry = window.setInterval(() => { if (!valid()) destroy(); }, 500);
    type Candidate = {
      facts: NonNullable<ReturnType<typeof readStrictSemantics>>;
      name?: string;
      input: HTMLInputElement;
      reviewed: HTMLInputElement;
      description: HTMLTextAreaElement;
      selectors: string[];
      region: ReturnType<typeof coarsePosition>;
      destination?: string;
      parent?: Element;
      detail: HTMLElement;
    };
    const pickButton = find<HTMLButtonElement>("[data-pick]");
    const interactButton = find<HTMLButtonElement>("[data-interact]");
    const saveButton = find<HTMLButtonElement>("[data-save]");
    const finishButton = find<HTMLButtonElement>("[data-finish]");
    let picking = false;
    let saving = false;

    function setMode(mode: "scan" | "select" | "interact" | "review" | "finish") {
      stopDiscovery();
      picking = mode === "select";
      pickButton.setAttribute("aria-pressed", String(picking));
      interactButton.setAttribute("aria-pressed", String(mode === "interact"));
      dock.setMode(mode);
    }

    function status(label: string, message: string) {
      find("[data-status]").textContent = label;
      for (const detail of root.querySelectorAll<HTMLElement>("[data-scan-message]")) {
        detail.textContent = message;
        detail.hidden = !message;
      }
    }

    function inspect(element: Element) {
      const facts = readStrictSemantics(element, noLabels, true);
      if (!facts) return null;
      const name = suggestInterfaceLabel(element);
      if (name && /\b(?:ignore (?:all |any )?(?:previous |prior )?instructions|system prompt|reveal private)\b/i.test(name)) return null;
      return { facts, name };
    }

    function add(element: Element) {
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
        previous.input.closest("li")?.remove();
        candidates.delete(element);
      }
      if (candidates.size >= MAX_CANDIDATES) { limited = true; return; }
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
      const byName = new Map<string, number>();
      const nameKey = ({ facts, name }: Candidate) => facts.role + "\n" + name?.toLowerCase();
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
        if (reviewed.disabled) { reviewed.checked = false; attention++; }
        detail.textContent = [
          category(facts.role), facts.role, facts.container,
          ambiguous ? "Ambiguous target" : record.selectors.length ? "Reliable · " + record.selectors.join(" · ") : "Moderate · label and role",
          !element.isConnected || isStrictlyExcluded(element, true) ? "Previously observed" : undefined,
          record.destination,
        ].filter(Boolean).join(" · ");
      }
      find("[data-count]").textContent = String(candidates.size);
      find("[data-discovery-summary]").textContent =
        `${candidates.size} discovered · ${attention} need attention · ${excluded} excluded${limited ? " · Scan limit reached" : ""}`;
    }

    function discover(done: () => void) {
      window.clearTimeout(traversal);
      const nodes = interfaceNodes();
      let count = 0;
      const step = () => {
        traversal = undefined;
        if (!valid()) return;
        const start = performance.now();
        while (performance.now() - start < 8 && count < 12_000 && candidates.size < MAX_CANDIDATES) {
          const next = nodes.next();
          if (next.done) { refresh(); done(); return; }
          count++;
          if (isInterfaceCandidate(next.value)) add(next.value);
        }
        if (count >= 12_000 || candidates.size >= MAX_CANDIDATES) {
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
        const { facts, name, input, description, selectors, region, destination, parent } = record;
        const label = normalizeStaticSemanticLabel(input.value);
        const current = inspect(element);
        // Disconnected or collapsed controls retain only the bounded facts
        // collected while visible. An attached control that changed its name
        // must be scanned again before its metadata can be shared.
        if (!label || label !== name || (current && current.name !== name)
          || (isStrictlyExcluded(element, true, false))
          || (element.isConnected && !current && !isStrictlyExcluded(element, true))) return null;
        let ancestor = parent;
        const visited = new Set([element]);
        while (ancestor && !reviewed.has(ancestor) && !visited.has(ancestor)) {
          visited.add(ancestor);
          ancestor = candidates.get(ancestor)?.parent;
        }
        const parentLabel = ancestor && !visited.has(ancestor) ? reviewed.get(ancestor)?.name : undefined;
        return { label, role: facts.role, category: category(facts.role), container: facts.container,
          description: description.value.trim(), selectors, region, destination,
          ...(parentLabel && { parentLabel }) };
      });
      if (!elements.length || elements.some(element => !element)) {
        setMode("review");
        dock.show("review");
        status("Review labels", "Select reviewed controls with stable names before saving.");
        return;
      }
      const body = JSON.stringify({ version: access.version, elements });
      if (new TextEncoder().encode(body).byteLength > 65_536) {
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
          Authorization: `Bearer ${access.token}`, "Content-Type": "application/json",
        }, body, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]) });
        if (!result.ok) throw new Error("save");
        const { version, differences } = await result.json() as { version: number; differences?: { overflow: number; ambiguous: number } };
        access.version = version;
        status("Draft saved", differences?.overflow || differences?.ambiguous
          ? `Draft saved. ${differences.overflow} exceeded the catalog limit and ${differences.ambiguous} had ambiguous identities. Review in Knowledge.`
          : "Draft saved. Approve it in Knowledge.");
        dock.show("status");
      } catch {
        status("Save failed", "Couldn’t save. Prepare a new scan if the draft changed.");
        dock.show("status");
      } finally {
        saving = saveButton.disabled = finishButton.disabled = false;
      }
    }

    root.addEventListener("click", event => {
      if (!(event.target instanceof Element)) return;
      const action = event.target.closest("button");
      if (!action) return;
      if (action.matches("[data-cancel]")) { destroy(true); return; }
      if (!valid()) { status("Scan expired", "This scan expired or the route changed."); dock.show("status"); return; }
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
          if (scheduled !== undefined) return;
          scheduled = window.setTimeout(() => { scheduled = undefined; scanVisible(); }, 80);
        });
        observer.observe(document.body, { childList: true, subtree: true, attributes: true,
          attributeFilter: ["hidden", "open", "inert", "aria-hidden", "aria-expanded", "class", "style"] });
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
    const select = (event: Event) => {
      if (!picking || !valid() || event.composedPath().includes(dock.host)) return;
      if (event instanceof KeyboardEvent && !["Enter", " "].includes(event.key)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.type !== "click" && event.type !== "keydown") return;
      const target = event.composedPath().find(node => node instanceof Element && !!readStrictSemantics(node, noLabels, true));
      if (!(target instanceof Element)) return;
      setMode("review");
      add(target);
      dock.show("review");
      refresh();
      candidates.get(target)?.input.focus();
    };
    for (const type of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "keydown"]) {
      window.addEventListener(type, select, { capture: true, signal: controller.signal });
    }
    return { destroy };
  },
};
