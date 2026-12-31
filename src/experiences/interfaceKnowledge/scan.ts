import { renderPreview } from "./scanPreview";
import { EditorDock } from "../editor/EditorDock";
import { dockPanelStyles } from "../editor/EditorDockPanelStyles";
import { isStrictlyExcluded, normalizeStaticSemanticLabel, readStrictSemantics, suggestInterfaceLabel } from "../../dom/StrictSemantics";
import { interfaceNodes, isInterfaceCandidate, matchesScreenPage } from "./reader";
import { coarsePosition } from "./geometry";
import { describeControl, MAX_CANDIDATES, navigationTarget, safeTargets, semanticParent } from "./discovery";
import { scanControls, scanDescriptionPanel, scanDescriptionStyles, scanReview } from "./scanDock";
import { resolveHighlightTarget } from "./highlight";
import { moveReviewPanel } from "./scanPanel";
import { scanHighlight } from "./scanHighlight";
import { descriptionFailure, suggestionStatus, scanDescriptionClient, type ScanDescription, type ScanExchange, type ScanSuggestion } from "./scanDescriptions";
import type { ScanRuntime } from "./types";

const noLabels = new Set<string>();
const category = (role: string) => ["navigation", "link", "tab", "menu", "menuitem"].includes(role) ? "Navigation"
  : ["form", "textbox", "combobox", "radio", "checkbox"].includes(role) ? "Forms"
    : role === "table" ? "Data displays" : ["heading", "note"].includes(role) ? "Content" : "Controls";

export const scanner: ScanRuntime = {
  async start(apiBase, token, siteId) {
    if (window !== window.top) return null;
    const endpoint = `${apiBase}/public/interface-editor`;
    const key = "movcues:scan:" + siteId;
    const resumed = token.startsWith("isc_resume_");
    const session = resumed ? token.slice("isc_resume_".length) : undefined;
    const exchanged = session ? null : await fetch(endpoint + "/exchange", { method: "POST", credentials: "omit",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }), signal: AbortSignal.timeout(8000) });
    if (exchanged && !exchanged.ok) return null;
    const access = exchanged ? await exchanged.json() as ScanExchange : undefined;
    if (session || access?.continuous) {
      if (!siteId) return null;
      return learn(endpoint, key, siteId, session ?? access!.token, access?.patterns);
    }
    return access ? mount(endpoint, access) : null;
  },
};

async function learn(endpoint: string, key: string, siteId: string, token: string, patterns?: string[]) {
  const session = new AbortController();
  const headers = { Authorization: "Bearer " + token, "Content-Type": "application/json" };
  const request = (action: string, body: object) => fetch(endpoint + action, {
    method: "POST", credentials: "omit", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(8000),
  });
  let current: { destroy(): void } | null = null;
  let path = "";
  let retry = 0;
  const pages = new Map<string, number>();
  const cacheKey = key + ":pages";
  const patternKey = key + ":routes";
  try {
    if (patterns) {
      sessionStorage.setItem(patternKey, JSON.stringify(patterns));
      sessionStorage.removeItem(cacheKey);
    } else patterns = JSON.parse(sessionStorage.getItem(patternKey) ?? "[]");
    const stored = JSON.parse(sessionStorage.getItem(cacheKey) ?? "[]");
    for (const [id, count] of stored) pages.set(id, count);
    sessionStorage.setItem(key, "isc_resume_" + token);
  } catch { /* The current document can still be scanned. */ }
  const stop = (closeTab = false) => {
    if (session.signal.aborted) return;
    session.abort();
    current?.destroy();
    try {
      sessionStorage.removeItem(key);
      sessionStorage.removeItem(cacheKey);
      sessionStorage.removeItem(patternKey);
      for (const id of pages.keys()) sessionStorage.removeItem("movcues:pending:" + id);
    } catch { /* Storage unavailable. */ }
    void request("/stop", {}).catch(() => {}).finally(() => {
      // The Dashboard deliberately clears opener. Let the browser enforce whether
      // this scanner window is script-closeable, and leave other tabs alone.
      if (closeTab) window.close();
    });
  };
  const learning = { stop, finish: () => stop(true) };
  async function navigate(save = false) {
    if (session.signal.aborted || !save && (path === location.pathname || retry > Date.now())) return;
    current?.destroy();
    current = null;
    path = location.pathname;
    const route = path;
    const matching = (patterns ?? []).filter(pattern => matchesScreenPage(pattern, route));
    if (matching.length > 1 || !matching.length && !/^\/(?:[a-z][a-z-]{0,29}(?:\/[a-z][a-z-]{0,29})*)?\/?$/i.test(route)) return;
    const heading = document.querySelector("h1");
    const name = heading && !isStrictlyExcluded(heading, true) ? suggestInterfaceLabel(heading) : undefined;
    try {
      const response = await request("/resume", { siteId, path: matching[0] ?? route,
        name: matching.length ? undefined : name, ...(save && { save: true }) });
      if (response.status === 404) { stop(); return; }
      if (!response.ok) {
        if (response.status >= 500 || response.status === 429) { path = ""; retry = Date.now() + 5000; }
        return;
      }
      const access = await response.json() as ScanExchange & { newPage?: boolean };
      if (session.signal.aborted || route !== location.pathname) return;
      if (access.newPage) {
        const dock = new EditorDock();
        dock.mount(dockPanelStyles, scanControls, "");
        const notice = dock.root.querySelector<HTMLElement>("[data-learning]")!;
        notice.hidden = false;
        notice.textContent = "Save " + (name || route) + " as a new page?";
        const saveButton = dock.root.querySelector<HTMLButtonElement>("[data-scan]")!;
        saveButton.textContent = "Save page";
        saveButton.setAttribute("aria-label", "Save page");
        saveButton.title = "Save and scan this page";
        const skip = dock.root.querySelector<HTMLButtonElement>("[data-interact]")!;
        skip.textContent = "Skip";
        skip.setAttribute("aria-label", "Skip");
        skip.title = "Continue browsing without saving";
        dock.root.querySelector<HTMLElement>("[data-finish]")!.hidden = true;
        dock.root.querySelector<HTMLElement>("[data-cancel]")!.hidden = true;
        saveButton.onclick = () => { if (route === location.pathname) void navigate(true); };
        skip.onclick = () => {
          notice.textContent = "Page skipped";
          saveButton.hidden = skip.hidden = true;
          const finish = dock.root.querySelector<HTMLButtonElement>("[data-finish]")!;
          finish.hidden = false;
          finish.onclick = learning.finish;
        };
        dock.root.querySelector<HTMLButtonElement>("[data-cancel]")!.onclick = () => stop();
        current = dock;
      } else {
        pages.set(access.pageId!, 0);
        try { sessionStorage.setItem(cacheKey, JSON.stringify([...pages])); } catch { /* Optional recovery. */ }
        current = mount(endpoint, access, learning);
      }
    } catch { path = ""; retry = Date.now() + 5000; }
  }
  await navigate();
  if (session.signal.aborted) return null;
  const timer = window.setInterval(() => void navigate(), 350);
  session.signal.addEventListener("abort", () => clearInterval(timer));
  return { destroy: () => stop() };
}

type Learning = { stop(): void; finish(): void };

function mount(endpoint: string, access: ScanExchange, learning?: Learning) {
    if (!matchesScreenPage(access.route, location.pathname)) return null;
    const controller = new AbortController();
    const client = scanDescriptionClient(endpoint, access, controller.signal);
    const destinationRoutes = new Set(access.destinationRoutes);
    const savedControls = new Map((access.elements ?? []).map(element => [element.id, element]));
    const path = location.pathname;
    const dock = new EditorDock();
    const candidates = new Map<Element, Candidate>();
    let scheduled: number | undefined;
    let traversal: number | undefined;
    const valid = () => !controller.signal.aborted && path === location.pathname && Date.parse(access.expiresAt) > Date.now();
    function stopDiscovery() {
      window.clearTimeout(scheduled);
      window.clearTimeout(traversal);
      scheduled = traversal = undefined;
    }
    function destroy(animate = false) {
      stopDiscovery();
      window.clearInterval(expiry);
      controller.abort();
      generation?.abort();
      candidates.clear();
      dock.destroy(animate);
    }
    dock.mount(dockPanelStyles + scanDescriptionStyles, scanControls, scanReview + scanDescriptionPanel);
    dock.setMode("scan");
    const root = dock.root;
    const find = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
    const list = find("[data-list]");
    const dialog = find<HTMLDialogElement>("dialog");
    const editText = find<HTMLTextAreaElement>("[data-description-text]");
    const regenerateButton = find<HTMLButtonElement>("[data-regenerate]");
    const confirmEdit = find<HTMLButtonElement>("[data-save-description]");
    const generateButton = find<HTMLButtonElement>("[data-generate]");
    const cancelGeneration = find<HTMLButtonElement>("[data-cancel-generation]");
    const progress = find("[data-generation-progress]");
    const panel = find(".scan-review");
    root.append(find(".scan-marks"), find("[data-scan-outline]"), panel, dialog);
    const reveal = moveReviewPanel(panel, find("[data-move-panel]"), controller.signal);
    let editing: { element: Element; record: Candidate; preview?: ScanSuggestion; task?: AbortController } | undefined;
    let hovered: Candidate | undefined;
    let interacting = false;
    const live = new Map<Element, Candidate>();
    const highlight = scanHighlight(find("[data-scan-outline]"), root.querySelector("[data-scan-marks]")!, visibleTargets, controller.signal,
      target => live.get(target)?.saved?.suggestedRisk);
    const geometry = new MutationObserver(highlight.update);
    geometry.observe(document.body, { subtree: true, childList: true, attributes: true });
    controller.signal.addEventListener("abort", () => geometry.disconnect());
    let generation: AbortController | undefined;
    const expiry = window.setInterval(() => {
      if (Date.parse(access.expiresAt) <= Date.now() && learning) learning.stop();
      else if (!valid()) destroy();
    }, 500);
    type Candidate = {
      facts: NonNullable<ReturnType<typeof readStrictSemantics>>;
      name?: string;
      item: HTMLLIElement;
      identifiable?: boolean;
      reviewed: HTMLInputElement;
      edit: HTMLButtonElement;
      description: string;
      saved?: ScanDescription;
      detailStatus: HTMLElement;
      failure?: string;
      selectors: string[];
      region: ReturnType<typeof coarsePosition>;
      destination?: string;
      parent?: Element;
      detail: HTMLElement;
    };
    const interactButton = find<HTMLButtonElement>("[data-interact]");
    const saveButton = find<HTMLButtonElement>("[data-save]");
    if (access.autoApprove) saveButton.textContent = "Save scan";
    const finishButton = find<HTMLButtonElement>("[data-finish]");
    let picking = false;
    let saving = false;
    const search = find<HTMLInputElement>("[data-search]");
    function filter() {
      const query = search.value.trim().toLowerCase();
      let visible = 0;
      for (const record of candidates.values()) {
        record.item.hidden = ![record.name, record.description, record.facts.role].join(" ").toLowerCase().includes(query);
        if (!record.item.hidden) visible++;
      }
      const empty = find("[data-empty]");
      empty.hidden = visible > 0;
      empty.querySelector("span")!.textContent = candidates.size ? "No matching elements" : "No elements scanned";
    }
    search.addEventListener("input", filter, { signal: controller.signal });

    function setMode(mode: "scan" | "interact" | "review") {
      stopDiscovery();
      picking = mode === "review";
      interacting = mode === "interact";
      interactButton.setAttribute("aria-pressed", String(mode === "interact"));
      dock.setMode(mode);
      highlight.show();
    }

    function status(label: string, message: string) {
      find("[data-status]").textContent = label;
      find("[data-scan-message]").textContent = message;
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
      if (!observed) return;
      const previous = candidates.get(element);
      if (previous && previous.name === observed.name && previous.facts.role === observed.facts.role) return;
      if (previous) {
        previous.item.remove();
        candidates.delete(element);
      }
      const { facts, name } = observed;
      const destination = navigationTarget(element, destinationRoutes);
      const selectors = safeTargets(element, destination);
      const replaced = selectors.length ? [...candidates].find(([node, record]) => !node.isConnected &&
        record.name === name && record.facts.role === facts.role && record.selectors.some(selector => selectors.includes(selector))) : undefined;
      if (replaced) {
        replaced[1].item.remove();
        candidates.delete(replaced[0]);
      }
      if (candidates.size >= MAX_CANDIDATES) return;
      const item = document.createElement("li");
      const include = document.createElement("label");
      include.className = "scan-include";
      const reviewed = document.createElement("input");
      reviewed.type = "checkbox";
      reviewed.checked = replaced?.[1].reviewed.checked ?? false;
      reviewed.setAttribute("aria-label", "Include reviewed " + (name ?? facts.role));
      include.title = "Include " + (name ?? facts.role);
      include.append(reviewed);
      const edit = document.createElement("button");
      edit.type = "button";
      edit.dataset.editDescription = "";
      edit.textContent = name ?? facts.role;
      edit.setAttribute("aria-label", "Edit description for " + (name ?? facts.role));
      const detailStatus = document.createElement("small");
      const detail = document.createElement("small");
      detailStatus.className = "scan-provenance";
      const region = coarsePosition(element);
      const sameRole = [...savedControls.values()].filter(saved => saved.role === facts.role);
      const sameLocator = sameRole.filter(saved => saved.selectors.some(selector => selectors.includes(selector)));
      const sameLabel = sameRole.filter(saved => (!selectors.length || !saved.selectors.length)
        && saved.label.toLowerCase() === name?.toLowerCase() && saved.container === facts.container);
      const matches = sameLocator.length ? sameLocator : sameLabel;
      const saved = matches.length === 1 && matches[0].label === name ? matches[0] : undefined;
      if (access.autoApprove && !replaced) reviewed.checked = saved?.readable ?? !saved;
      const record: Candidate = { facts, name, item, reviewed, edit, saved, description: saved?.description ?? "",
        selectors, region, destination, detail, detailStatus };
      candidates.set(element, record);
      const info = document.createElement("div");
      info.className = "scan-item-info";
      info.append(edit, detail, detailStatus);
      item.append(info, include);
      updateDescriptionRow(record);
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
      for (const [element, record] of candidates) {
        const { facts, name, detail, reviewed } = record;
        if (element.isConnected && !isStrictlyExcluded(element, true)) {
          record.destination = navigationTarget(element, destinationRoutes);
          record.selectors = safeTargets(element, record.destination);
          record.parent = semanticParent(element, observed);
        }
        const ambiguous = (byName.get(nameKey(record)) ?? 0) > 1 && !record.selectors.length;
        record.identifiable = !!name && !ambiguous && !isStrictlyExcluded(element, true, false);
        reviewed.disabled = !record.identifiable;
        if (reviewed.disabled) reviewed.checked = false;
        record.edit.disabled = !record.identifiable;
        detail.textContent = ambiguous ? "Duplicate label · add a unique target and rescan"
          : !name ? "Add an accessible label and rescan" : facts.role;
      }
      find("[data-count]").textContent = String(candidates.size);
      filter();
      highlight.update();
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
          refresh();
          done();
        } else traversal = window.setTimeout(step, 0);
      };
      step();
    }

    const describeStatus = (record: Candidate) => record.saved?.goals ? suggestionStatus(record.saved.provenance)
      : record.saved?.manuallyEdited ? "Manually edited" : "Needs review";

    function updateDescriptionRow(record: Candidate) {
      const risk = record.saved?.suggestedRisk;
      record.detailStatus.textContent = describeStatus(record) + (risk ? " · Risk: " + risk : "");
      if (risk) find("[data-risk-legend]").hidden = false;
      record.detailStatus.title = record.failure ?? "";
    }

    function remember(record: Candidate, saved: ScanDescription) {
      savedControls.set(saved.id, saved);
      record.saved = saved;
      record.failure = undefined;
      record.description = saved.description;
      updateDescriptionRow(record);
      highlight.update();
    }

    function visibleTargets() {
      live.clear();
      if (!picking && find("[data-risk-legend]").hidden) return live.keys();
      for (const [element, record] of candidates) {
        if (!record.identifiable || !record.name || !picking && !record.saved?.suggestedRisk) continue;
        const current = inspect(element);
        const target = current?.name === record.name && current?.facts.role === record.facts.role ? element
          : !element.isConnected && record.selectors.length ? resolveHighlightTarget({
            label: record.name, role: record.facts.role, selectors: record.selectors, container: record.facts.container,
            destination: record.destination,
          }, controller.signal, () => false) : null;
        if (target) live.set(target, record);
      }
      return live.keys();
    }

    function emphasize(target?: Element, record?: Candidate, scroll = false) {
      hovered = record;
      highlight.show(target, record?.name, scroll, record && (() => {
        for (const [node, candidate] of live) if (candidate === record) return node;
      }));
      if (scroll && target) reveal(target.getBoundingClientRect());
    }

    function progressMessage(message: string) {
      progress.hidden = false;
      progress.textContent = message;
    }

    function editorMessage(message: string) {
      const info = find("[data-description-message]");
      info.hidden = !message;
      info.textContent = message;
    }

    function renderEditor(record: Candidate, suggestion?: ScanSuggestion) {
      editText.value = suggestion?.description ?? record.description;
      find("[data-description-state]").textContent = record.facts.role + " · " + (suggestion ? suggestionStatus(suggestion.semantic.evidence?.kind) : describeStatus(record));
      const phrases = find("[data-description-goals]");
      const goals = suggestion?.semantic.goals ?? record.saved?.goals ?? [];
      phrases.hidden = !goals.length;
      phrases.querySelector("ul")!.replaceChildren(...goals.map(text => {
        const item = document.createElement("li");
        item.textContent = text;
        return item;
      }));
    }

    function openDescription(element: Element, record: Candidate) {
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

    dialog.addEventListener("cancel", event => {
      if (saving && !editing?.task) event.preventDefault();
    });
    dialog.addEventListener("close", () => {
      const closed = editing;
      closed?.task?.abort();
      editing = undefined;
      closed?.record.edit.removeAttribute("aria-current");
      if (valid()) closed?.record.edit.focus({ preventScroll: true });
      emphasize();
    });

    function busy(active: boolean) {
      saving = active;
      saveButton.disabled = finishButton.disabled = generateButton.disabled = active;
      regenerateButton.disabled = confirmEdit.disabled = editText.disabled = active;
    }

    type Selection = Map<Element, Candidate>;
    async function stage(selection: Selection, signal?: AbortSignal, publish = false) {
      const entries = [...selection];
      const elements = entries.map(([element, record]) => {
        const { facts, name, selectors, region, destination, parent } = record;
        const label = normalizeStaticSemanticLabel(name);
        const current = inspect(element);
        // Collapsed controls retain the facts collected while they were visible.
        if (!label || label !== name || (current && current.name !== name)
          || isStrictlyExcluded(element, true, false)
          || (element.isConnected && !current && !isStrictlyExcluded(element, true))) {
          throw new Error("Scan again to review controls with changed or unsafe names.");
        }
        let ancestor = parent;
        const visited = new Set([element]);
        while (ancestor && !selection.has(ancestor) && !candidates.get(ancestor)?.saved && !visited.has(ancestor)) {
          visited.add(ancestor);
          ancestor = candidates.get(ancestor)?.parent;
        }
        const parentLabel = ancestor && !visited.has(ancestor) ? candidates.get(ancestor)?.name : undefined;
        return { label, role: facts.role, category: category(facts.role), container: facts.container,
          description: describeControl(facts.role, label), selectors, region, destination, ...(parentLabel && { parentLabel }) };
      });
      const matches: { index: number; element: ScanDescription }[] = [];
      const differences = { overflow: 0, ambiguous: 0 };
      let automatic = publish;
      const encoder = new TextEncoder();
      const sizes = elements.map(element => encoder.encode(JSON.stringify(element)).length + 1);
      for (let start = 0; start < elements.length;) {
        signal?.throwIfAborted();
        let end = start;
        let bytes = 0;
        while (end < elements.length && bytes + sizes[end] <= 55_000) bytes += sizes[end++];
        const response = await client.stage(elements.slice(start, end), publish, publish && start === 0 && end === elements.length && candidates.size < MAX_CANDIDATES && selection.size === [...candidates.values()].filter(record => !record.reviewed.disabled).length);
        automatic = automatic && !!response.automatic;
        differences.overflow += response.differences?.overflow ?? 0;
        differences.ambiguous += response.differences?.ambiguous ?? 0;
        for (const match of response.matches ?? []) {
          const index = match.index + start;
          remember(entries[index][1], match.element);
          matches.push({ index, element: match.element });
        }
        start = end;
      }
      return { differences, matches, automatic };
    }

    async function enrichStaged(selection: Selection, staged: Awaited<ReturnType<typeof stage>>, task: AbortSignal, progress = { saved: 0 }, regenerate = false) {
      const ids = new Map<string, Candidate>();
      const records = [...selection.values()];
      for (const { index, element } of staged.matches) {
        if (element.manuallyEdited) continue;
        if (element.needsDescription || regenerate && element.provenance) {
          ids.set(element.id, records[index]);
        }
      }
      let saved = 0, processed = selection.size - staged.matches.length, uncertain = processed, interfaceBased = 0;
      const keys = [...ids.keys()];
      for (let offset = 0; offset < keys.length; offset += 8) {
        task.throwIfAborted();
        progressMessage(`Generating descriptions · ${processed} of ${keys.length + selection.size - staged.matches.length}`);
        const result = await client.enrich(keys.slice(offset, offset + 8), task, seconds =>
          progressMessage(`Rate limited. Resuming in up to ${seconds} seconds…`), regenerate);
        task.throwIfAborted();
        for (const id of result.uncertain) {
          const record = ids.get(id);
          if (record) { record.failure = descriptionFailure(result.diagnostics?.find(item => item.id === id)?.reason); updateDescriptionRow(record); }
        }
        if (result.suggestions.length) {
          const updates = await client.save(result.suggestions.map(({ id, description, semantic, proof }) =>
            ({ id, description, ai: { semantic, proof } })));
          for (const element of updates) { const record = ids.get(element.id); if (record) remember(record, element); }
          saved += updates.length;
          progress.saved = saved;
          interfaceBased += updates.filter(element => element.provenance === "observed").length;
        }
        uncertain += result.uncertain.length;
        processed += result.suggestions.length + result.uncertain.length;
      }
      return { saved, uncertain, interfaceBased };
    }

    // Compare the observed identity to the saved scan, excluding transient state and values.
    function changed(record: Candidate) {
      const saved = record.saved;
      if (!saved) return true;
      const parent = record.parent && candidates.get(record.parent);
      const parentLabel = parent && (parent.reviewed.checked || parent.saved) ? parent.name : undefined;
      return saved.label !== record.name || saved.role !== record.facts.role || saved.container !== record.facts.container ||
        saved.destination !== record.destination || saved.parentLabel !== parentLabel ||
        JSON.stringify(saved.selectors) !== JSON.stringify(record.selectors);
    }

    let lastFingerprint = "";
    async function saveDraft() {
      if (saving) return false;
      refresh();
      const fingerprint = learning ? JSON.stringify([...candidates.values()].filter(record => record.reviewed.checked)
        .map(record => [record.facts.role, record.name, record.facts.container, record.selectors,
          record.destination, record.parent && candidates.get(record.parent)?.name])) : "";
      if (learning && !picking && fingerprint === lastFingerprint) return true;
      const selection = new Map([...candidates].filter(([, record]) => record.reviewed.checked &&
        (!learning || picking || changed(record))));
      if (learning && !selection.size) {
        lastFingerprint = fingerprint;
        status("Up to date", "No interface changes.");
        return true;
      }
      if (!selection.size) {
        setMode("review");
        status("Review labels", "Select reviewed controls with stable names before saving.");
        return false;
      }
      busy(true);
      emphasize();
      status("Saving…", "Saving the reviewed elements to the draft.");
      const task = generation = new AbortController();
      try {
        const staged = await stage(selection, task.signal, access.autoApprove);
        if (valid() && !task.signal.aborted) {
          try {
            const labels = new Map<Element, string>();
            for (const [element, record] of candidates) {
              if (record.saved && (record.reviewed.checked || record.saved.readable)) {
                labels.set(element, record.saved.label);
              }
            }
            const image = renderPreview(labels);
            if (image) await client.savePreview(image);
          } catch {
            if (valid()) status("Draft saved", "The page preview could not be updated.");
            return false;
          }
        }
        if (learning) {
          lastFingerprint = fingerprint;
        }
        const { differences, automatic } = staged;
        const exceptions = staged.matches.filter(({ element }) => !element.readable).length;
        status(automatic ? "Scan saved" : "Draft saved", differences.overflow || differences.ambiguous
          ? `Draft saved. ${differences.overflow} exceeded the catalog limit and ${differences.ambiguous} had ambiguous identities. Review in Knowledge.`
          : automatic ? `Eligible controls saved.${exceptions ? ` ${exceptions} require review.` : ""} Review exceptions in Knowledge.` : "Draft saved. Approve it in Knowledge.");
        return true;
      } catch (error) {
        status(task.signal.aborted ? "Draft saved" : "Save failed", task.signal.aborted
          ? "Generation cancelled. Staged descriptions remain in the draft." : error instanceof Error ? error.message : "Reopen the scanner to try again.");
      } finally {
        generation = undefined;
        cancelGeneration.hidden = true;
        busy(false);
      }
    }

    async function generate() {
      if (saving) return;
      refresh();
      const checked = [...candidates].some(([, record]) => record.reviewed.checked);
      const selection = new Map([...candidates].filter(([, record]) => !record.reviewed.disabled &&
        (!checked || record.reviewed.checked) && !record.saved?.manuallyEdited &&
        (!record.saved || record.saved.needsDescription || checked && !!record.saved.provenance)));
      if (!selection.size) {
        progressMessage(checked ? "Manual descriptions are preserved. Select an AI description to regenerate it."
          : "Select previously generated controls to refresh their descriptions.");
        return;
      }
      emphasize();
      busy(true);
      const task = generation = new AbortController();
      cancelGeneration.hidden = false;
      cancelGeneration.disabled = false;
      progressMessage("Preparing controls in the draft…");
      const progress = { saved: 0 };
      try {
        const staged = await stage(selection, task.signal);
        const { saved, uncertain, interfaceBased } = await enrichStaged(selection, staged, task.signal, progress, checked);
        progressMessage(`${saved} descriptions saved to draft${interfaceBased ? ` · ${interfaceBased} interface-based` : ""}${uncertain ? ` · ${uncertain} unavailable` : ""}. ${access.autoApprove ? "Save the scan to approve eligible controls." : "Review and approve in Knowledge."}`);
      } catch (error) {
        progressMessage(task.signal.aborted ? `Generation cancelled. ${progress.saved} descriptions saved to draft.`
          : `${progress.saved} descriptions saved. ${error instanceof Error ? error.message : "Generation could not finish."}`);
      } finally {
        generation = undefined;
        cancelGeneration.hidden = true;
        busy(false);
      }
    }

    async function changeDescription(regenerate: boolean) {
      const selected = editing;
      if (saving || !selected) return;
      const { element, record } = selected;
      if (!record.identifiable || isStrictlyExcluded(element, true, false)) return;
      const description = editText.value.normalize("NFKC").replace(/\s+/g, " ").trim();
      const activePreview = selected.preview?.description === description ? selected.preview : undefined;
      if (!regenerate && record.saved && description === record.description && !activePreview) { dialog.close(); return; }
      busy(true);
      editorMessage(regenerate ? "Generating a description suggestion…" : "Saving to draft…");
      const close = find<HTMLButtonElement>("[data-close-description]");
      close.disabled = !regenerate;
      const task = selected.task = regenerate ? new AbortController() : undefined;
      try {
        const result = !record.saved ? await stage(new Map([[element, record]])) : undefined;
        if ((result && !result.matches?.length) || !record.saved) throw new Error("This control has no unique draft identity.");
        if (task) {
          task.signal.throwIfAborted();
          const enriched = await client.enrich([record.saved.id], task.signal, seconds =>
            editorMessage(`Rate limited. Resuming in up to ${seconds} seconds…`), true);
          task.signal.throwIfAborted();
          const suggestion = enriched.suggestions[0];
          selected.preview = suggestion ?? activePreview;
          if (suggestion) renderEditor(record, suggestion);
          record.failure = suggestion ? undefined : descriptionFailure(enriched.diagnostics?.find(item => item.id === record.saved!.id)?.reason);
          updateDescriptionRow(record);
          editorMessage(suggestion ? "Preview ready. Save changes to keep it in the draft."
            : record.failure!);
        } else {
          const [saved] = await client.save([{ id: record.saved.id, description,
            ai: activePreview && { semantic: activePreview.semantic, proof: activePreview.proof } }]);
          remember(record, saved);
          filter();
          progressMessage("Description saved to draft. Approve changes in Knowledge.");
          dialog.close();
        }
      } catch (error) {
        if (!task?.signal.aborted) editorMessage(error instanceof Error ? error.message : "The change could not finish.");
      } finally {
        selected.task = undefined;
        close.disabled = false;
        busy(false);
      }
    }

    root.addEventListener("click", event => {
      if (!(event.target instanceof Element)) return;
      const action = event.target.closest("button");
      if (!action) return;
      if (action.matches("[data-cancel]")) {
        if (learning) learning.stop(); else destroy(true);
        return;
      }
      if (action.matches("[data-finish]")) {
        if (saving || !valid()) return;
        const needsSave = !learning || picking && [...candidates.values()].some(record => record.reviewed.checked);
        const finish = () => {
          if (!valid()) return;
          if (learning) learning.finish();
          else { destroy(); window.close(); }
        };
        if (needsSave) void saveDraft().then(saved => { if (saved) finish(); });
        else if (find("[data-status]").textContent !== "Save failed") finish();
        return;
      }
      if (action.matches("[data-cancel-generation]")) {
        cancelGeneration.disabled = true;
        generation?.abort();
        return;
      }
      if (action.matches("[data-close-description]")) { editing?.task?.abort(); dialog.close(); return; }
      if (saving) return;
      if (!valid()) { status("Scan expired", "This scan expired or the route changed."); return; }
      if (action.matches("[data-edit-description]")) {
        visibleTargets();
        for (const [original, record] of candidates) if (record.edit === action) {
          const target = [...live].find(([, candidate]) => candidate === record)?.[0] ?? original;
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
        if (interactButton.getAttribute("aria-pressed") === "true") { setMode("review"); return; }
        setMode("interact");
        status("Interacting", "Open a menu or dialog to discover more controls.");
        if (learning) schedule(); else discover(() => {});
      } else if (action.matches("[data-review-all],[data-clear-review]")) {
        const include = action.matches("[data-review-all]");
        for (const record of candidates.values()) record.reviewed.checked = include && !record.reviewed.disabled;
      } else if (action.matches("[data-save]")) {
        void saveDraft();
      }
    }, { signal: controller.signal });
    function panelHover(event: PointerEvent) {
      if (editing || !picking) return;
      const row = (event.target as Element).closest("li");
      for (const [target, record] of live) if (record.item === row) {
        if (hovered !== record) emphasize(target, record);
        return;
      }
      emphasize();
    }
    list.addEventListener("pointerover", panelHover);
    list.addEventListener("pointerleave", () => { if (!editing) emphasize(); });

    function websiteTarget(event: Event) {
      return event.composedPath().find(node => node instanceof Element && live.has(node)) as Element | undefined;
    }
    const select = (event: Event) => {
      if (editing || !valid() || event.composedPath().includes(dock.host)) return;
      if (!learning && interacting && (event.type === "click" || event.type === "keydown")) {
        window.clearTimeout(scheduled);
        scheduled = window.setTimeout(() => discover(() => {}), 120);
      }
      if (!picking) return;
      if (event instanceof KeyboardEvent && !["Enter", " "].includes(event.key)) return;
      const target = websiteTarget(event);
      if (!target) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.type === "click" || event.type === "keydown") {
        const record = live.get(target)!;
        if (inspect(target)?.name === record.name) openDescription(target, record);
      }
    };
    window.addEventListener("pointerover", event => {
      if (!picking || editing || event.composedPath().includes(dock.host)) return;
      const target = websiteTarget(event);
      const record = target && live.get(target);
      if (hovered !== record) emphasize(target, record);
    }, { capture: true, passive: true, signal: controller.signal });
    for (const type of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "keydown", "auxclick", "contextmenu"]) {
      window.addEventListener(type, select, { capture: true, signal: controller.signal });
    }
    function schedule() {
      if (!learning || !interacting || !valid()) return;
      window.clearTimeout(scheduled);
      scheduled = window.setTimeout(() => {
        if (saving || editing) { schedule(); return; }
        for (const [node, record] of candidates) {
          if (!node.isConnected || !inspect(node)) {
            record.item.remove();
            candidates.delete(node);
          }
        }
        discover(() => {
          if (!valid() || !interacting) return;
          for (const [element, record] of candidates) {
            record.reviewed.checked = element.isConnected && !!record.identifiable && !!inspect(element)?.name;
          }
          void saveDraft();
        });
      }, 350);
    }
    if (learning) {
      find("[data-cancel]").hidden = true;
      setMode("interact");
      const observer = new MutationObserver(records => {
        if (records.some(record => !dock.host.contains(record.target) && !(record.target instanceof Element && record.target.closest("[data-movcues-editor]")))) schedule();
      });
      observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "aria-expanded", "aria-hidden", "open", "class", "id", "name", "href", "role", "aria-label"] });
      controller.signal.addEventListener("abort", () => observer.disconnect());
      schedule();
    }
    return { destroy };
}
