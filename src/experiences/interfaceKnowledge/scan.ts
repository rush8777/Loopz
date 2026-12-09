import { EditorDock } from "../editor/EditorDock";
import { dockPanelStyles } from "../editor/EditorDockPanelStyles";
import { isStrictlyExcluded, normalizeStaticSemanticLabel, readStrictSemantics, suggestInterfaceLabel } from "../../dom/StrictSemantics";
import { interfaceNodes, isInterfaceCandidate, matchesScreenPage } from "./reader";
import { coarsePosition } from "./geometry";
import { describeControl, MAX_CANDIDATES, navigationTarget, safeTargets, semanticParent } from "./discovery";
import { scanControls, scanDescriptionPanel, scanDescriptionStyles, scanPopups } from "./scanDock";
import { resolveHighlightTarget } from "./highlight";
import { scanHighlight } from "./scanHighlight";
import { scanDescriptionClient, type ScanDescription, type ScanExchange, type ScanSuggestion } from "./scanDescriptions";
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
    const access = await exchanged.json() as ScanExchange;
    if (!matchesScreenPage(access.route, location.pathname)) return null;
    const controller = new AbortController();
    const client = scanDescriptionClient(endpoint, access, controller.signal);
    const savedControls = new Map((access.elements ?? []).map(element => [element.id, element]));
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
      generation?.abort();
      highlight.hide();
      candidates.clear();
      dock.destroy(animate);
    }
    dock.mount(dockPanelStyles + scanDescriptionStyles, scanControls, scanPopups + scanDescriptionPanel);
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
    const highlight = scanHighlight(find("[data-scan-outline]"), find("[data-scan-outline] span"));
    // Keep fixed geometry independent of the dock's translated frame.
    root.append(find("[data-scan-outline]"), dialog);
    let editing: { element: Element; record: Candidate; preview?: ScanSuggestion; task?: AbortController } | undefined;
    let generation: AbortController | undefined;
    const expiry = window.setInterval(() => { if (!valid()) destroy(); }, 500);
    type Candidate = {
      facts: NonNullable<ReturnType<typeof readStrictSemantics>>;
      name?: string;
      input: HTMLInputElement;
      reviewed: HTMLInputElement;
      edit: HTMLButtonElement;
      description: string;
      saved?: ScanDescription;
      detailStatus: HTMLElement;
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
      if (!editing) highlight.hide();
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
      const { facts, name } = observed;
      const selectors = safeTargets(element);
      const replaced = selectors.length ? [...candidates].find(([node, record]) => !node.isConnected &&
        record.name === name && record.facts.role === facts.role && record.selectors.some(selector => selectors.includes(selector))) : undefined;
      if (replaced) {
        replaced[1].input.closest("li")?.remove();
        candidates.delete(replaced[0]);
      }
      if (candidates.size >= MAX_CANDIDATES) { limited = true; return; }
      const item = document.createElement("li");
      const include = document.createElement("label");
      include.className = "row";
      const reviewed = document.createElement("input");
      reviewed.type = "checkbox";
      reviewed.checked = replaced?.[1].reviewed.checked ?? false;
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
      const sameRole = [...savedControls.values()].filter(saved => saved.role === facts.role);
      const sameLocator = sameRole.filter(saved => saved.selectors.some(selector => selectors.includes(selector)));
      const sameLabel = sameRole.filter(saved => (!selectors.length || !saved.selectors.length)
        && saved.label.toLowerCase() === name?.toLowerCase() && saved.container === facts.container);
      const matches = sameLocator.length ? sameLocator : sameLabel;
      const saved = matches.length === 1 && matches[0].label === name ? matches[0] : undefined;
      const record: Candidate = { facts, name, input, reviewed, edit, saved, description: saved?.description ?? "",
        selectors, region, destination, detail, detailStatus };
      candidates.set(element, record);
      item.append(include, detail, label, edit, detailStatus);
      item.addEventListener("pointerenter", () => { if (!editing && !saving) showHighlight(element, record, false); });
      item.addEventListener("pointerleave", () => { if (!editing) highlight.hide(); });
      item.addEventListener("focusin", () => { if (!editing && !saving) showHighlight(element, record, false); });
      item.addEventListener("focusout", event => {
        if (!editing && !(event.relatedTarget instanceof Node && item.contains(event.relatedTarget))) highlight.hide();
      });
      edit.addEventListener("click", () => openDescription(element, record));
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
        record.edit.disabled = reviewed.disabled;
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

    const describeStatus = (record: Candidate) => record.saved?.goals ? "AI-generated"
      : record.saved?.manuallyEdited ? "Manually edited" : "Needs review";

    function updateDescriptionRow(record: Candidate) {
      record.detailStatus.textContent = describeStatus(record);
    }

    function remember(record: Candidate, saved: ScanDescription) {
      savedControls.set(saved.id, saved);
      record.saved = saved;
      record.description = saved.description;
      updateDescriptionRow(record);
    }

    function showHighlight(element: Element, record: Candidate, scroll: boolean) {
      const label = record.name;
      if (!label) return;
      highlight.show(element, label, current => {
        const observed = inspect(current);
        if (observed?.name === label && observed.facts.role === record.facts.role) return current;
        if (!record.selectors.length) return null;
        return resolveHighlightTarget({ label, role: record.facts.role, selectors: record.selectors,
          container: record.facts.container, destination: record.destination }, controller.signal, () => false);
      }, scroll);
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
      find("[data-description-state]").textContent = record.facts.role + " · " + (suggestion ? "AI-generated" : describeStatus(record));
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

    dialog.addEventListener("cancel", event => {
      if (saving && !editing?.task) event.preventDefault();
    });
    dialog.addEventListener("close", () => {
      const closed = editing;
      closed?.task?.abort();
      editing = undefined;
      highlight.hide();
      if (!valid()) return;
      dock.show("review");
      closed?.record.edit.focus({ preventScroll: true });
      highlight.hide();
    });

    function busy(active: boolean) {
      saving = active;
      saveButton.disabled = finishButton.disabled = generateButton.disabled = active;
      regenerateButton.disabled = confirmEdit.disabled = editText.disabled = active;
    }

    type Selection = Map<Element, Candidate>;
    async function stage(selection: Selection, signal?: AbortSignal) {
      const entries = [...selection];
      const elements = entries.map(([element, record]) => {
        const { facts, name, input, selectors, region, destination, parent } = record;
        const label = normalizeStaticSemanticLabel(input.value);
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
      const encoder = new TextEncoder();
      const sizes = elements.map(element => encoder.encode(JSON.stringify(element)).length + 1);
      for (let start = 0; start < elements.length;) {
        signal?.throwIfAborted();
        let end = start;
        let bytes = 0;
        while (end < elements.length && bytes + sizes[end] <= 65_000) bytes += sizes[end++];
        const response = await client.stage(elements.slice(start, end));
        differences.overflow += response.differences?.overflow ?? 0;
        differences.ambiguous += response.differences?.ambiguous ?? 0;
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
        status("Draft saved", differences?.overflow || differences?.ambiguous
          ? `Draft saved. ${differences.overflow} exceeded the catalog limit and ${differences.ambiguous} had ambiguous identities. Review in Knowledge.`
          : "Draft saved. Approve it in Knowledge.");
        dock.show("status");
      } catch (error) {
        status("Save failed", error instanceof Error ? error.message : "Reopen the scanner to try again.");
        dock.show("status");
      } finally { busy(false); }
    }

    async function generate() {
      if (saving) return;
      refresh();
      const checked = [...candidates].some(([, record]) => record.reviewed.checked);
      const selection = new Map([...candidates].filter(([, record]) => !record.reviewed.disabled &&
        (!checked || record.reviewed.checked) && (!record.saved || record.saved.needsDescription)));
      if (!selection.size) { progressMessage("No eligible controls in this selection."); return; }
      highlight.hide();
      busy(true);
      const task = generation = new AbortController();
      cancelGeneration.hidden = false;
      cancelGeneration.disabled = false;
      let saved = 0, processed = 0, uncertain = 0;
      progressMessage("Preparing controls in the draft…");
      try {
        const staged = await stage(selection, task.signal);
        // Use only identities returned by this revision, never a prior ambiguous match.
        const ids = new Map<string, Candidate>();
        const records = [...selection.values()];
        for (const { index, element } of staged.matches ?? []) {
          if (element.needsDescription) ids.set(element.id, records[index]);
        }
        const missing = selection.size - (staged.matches?.length ?? 0);
        uncertain += missing;
        processed += missing;
        const keys = [...ids.keys()];
        for (let offset = 0; offset < keys.length && !task.signal.aborted; offset += 8) {
          progressMessage(`Generating descriptions · ${processed} of ${keys.length + missing}`);
          const result = await client.enrich(keys.slice(offset, offset + 8), task.signal, seconds =>
            progressMessage(`Rate limited. Resuming in up to ${seconds} seconds…`));
          if (task.signal.aborted) break;
          if (result.suggestions.length) {
            const updates = await client.save(result.suggestions.map(({ id, description, semantic, proof }) =>
              ({ id, description, ai: { semantic, proof } })));
            for (const element of updates) remember(ids.get(element.id)!, element);
            saved += updates.length;
          }
          uncertain += result.uncertain.length;
          processed += result.suggestions.length + result.uncertain.length;
        }
        progressMessage(`${task.signal.aborted ? "Generation cancelled. " : ""}${saved} AI descriptions saved to draft · ${uncertain} need review. Approve changes in Knowledge.`);
      } catch (error) {
        progressMessage(task.signal.aborted ? `Generation cancelled. ${saved} AI descriptions saved to draft.`
          : `${saved} AI descriptions saved. ${error instanceof Error ? error.message : "Generation could not finish."}`);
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
      const description = editText.value.normalize("NFKC").replace(/\s+/g, " ").trim();
      const activePreview = selected.preview?.description === description ? selected.preview : undefined;
      if (!regenerate && record.saved && description === record.description && !activePreview) { dialog.close(); return; }
      busy(true);
      editorMessage(regenerate ? "Generating a grounded suggestion…" : "Saving to draft…");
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
          editorMessage(suggestion ? "Preview ready. Save changes to keep it in the draft."
            : "Geo couldn’t verify a description. Review or edit it manually.");
        } else {
          const [saved] = await client.save([{ id: record.saved.id, description,
            ai: activePreview && { semantic: activePreview.semantic, proof: activePreview.proof } }]);
          remember(record, saved);
          record.reviewed.checked = true;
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
        if (saving) { generation?.abort(); return; }
        destroy(true); return;
      }
      if (action.matches("[data-cancel-generation]")) {
        cancelGeneration.disabled = true;
        generation?.abort();
        return;
      }
      if (action.matches("[data-close-description]")) { editing?.task?.abort(); dialog.close(); return; }
      if (saving && !action.matches("[data-open-popup],[data-dismiss-popup]")) return;
      if (!valid()) { status("Scan expired", "This scan expired or the route changed."); dock.show("status"); return; }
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
      if (event instanceof KeyboardEvent && event.key === "Escape") {
        setMode("review");
        dock.show("review");
        return;
      }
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
      const record = candidates.get(target);
      if (record) openDescription(target, record);
    };
    window.addEventListener("pointerover", event => {
      if (!picking || event.composedPath().includes(dock.host)) return;
      const target = event.composedPath().find(node => node instanceof Element && candidates.has(node));
      if (target instanceof Element) showHighlight(target, candidates.get(target)!, false);
      else highlight.hide();
    }, { capture: true, passive: true, signal: controller.signal });
    for (const type of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "keydown", "auxclick", "contextmenu"]) {
      window.addEventListener(type, select, { capture: true, signal: controller.signal });
    }
    return { destroy };
  },
};
