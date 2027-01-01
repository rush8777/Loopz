import { trustedSelector as locator } from "./discovery";
import { resolveHighlightTarget, showInterfaceHighlight } from "./highlight";
import { composedParent, readStrictSemantics, normalizeStaticSemanticLabel, suggestInterfaceLabel } from "../../dom/StrictSemantics";
import { coarsePosition } from "./geometry";
import type { InterfaceReader, ScreenPolicy, ScreenObservation } from "./types";

const candidate = 'a[href],nav,button,input,textarea,select,form,dialog,table,h1,h2,h3,h4,h5,h6,[role]';
const boundary = 'iframe,script,style,template,table,[role="table"],[role="grid"],[role="treegrid"],[data-private],[data-ignore],[data-analytics-ignore],[data-movcues-private],[data-movcues-no-capture],[data-movcues-editor],[data-movcues-geo-agent],[data-movcues-experience],[data-movcues-checklist],[hidden],[inert],[aria-hidden="true"]';
const MAX_NODES = 1400;
const MAX_TIME_MS = 70;

export function matchesScreenPage(pattern: string, pathname: string) {
  const parts = (route: string) => route === "/" ? [] : route.replace(/\/$/, "").slice(1).split("/");
  const expected = parts(pattern);
  const current = parts(pathname);
  return pathname.startsWith("/") && expected.length === current.length && expected.every((segment, i) => segment.startsWith(":")
    ? /^[a-z\d][a-z\d_.~-]{0,79}$/i.test(current[i]) && current[i] !== "." && current[i] !== ".."
    : segment === current[i]);
}

export function* interfaceNodes(root: ParentNode = document): Generator<Element> {
  const queue: Element[] = root.firstElementChild ? [root.firstElementChild] : [];
  while (queue.length) {
    const element = queue.pop()!;
    if (element.nextElementSibling) queue.push(element.nextElementSibling);
    yield element;
    if (element.matches(boundary) || element.localName === "slot" && (element as HTMLSlotElement).assignedNodes().length) continue;
    if (element.firstElementChild) queue.push(element.firstElementChild);
    if (element.shadowRoot?.firstElementChild) queue.push(element.shadowRoot.firstElementChild);
  }
}

export function isInterfaceCandidate(element: Element) {
  return element.matches(candidate);
}

export function walkInterface(visit: (node: Element) => void, signal: AbortSignal, root: ParentNode = document, start = performance.now()) {
  let count = 0;
  for (const element of interfaceNodes(root)) {
    if (++count > MAX_NODES || performance.now() - start >= MAX_TIME_MS || signal.aborted) return false;
    if (isInterfaceCandidate(element)) visit(element);
  }
  return !signal.aborted;
}

function selectedState(element: Element, role: string) {
  if (!["option", "tab"].includes(role)) return;
  const value = element.getAttribute("aria-selected");
  if (value === "true" || value === "false") return value === "true";
  if (role === "option" && element instanceof HTMLOptionElement) return element.selected;
}

function matchesReviewedValue(element: Element, expected: string) {
  if (element instanceof HTMLSelectElement) return !element.multiple && !element.disabled && element.value === expected &&
    element.selectedOptions.length === 1 && !element.selectedOptions[0].disabled && !element.selectedOptions[0].closest("optgroup[disabled]");
  return element instanceof HTMLInputElement && ["number", "text", "search"].includes(element.type) &&
    !element.matches(":disabled") && !element.readOnly && element.value === expected && element.validity.valid;
}

export const reader: InterfaceReader = {
  resolveExecutionTarget(target, signal) {
    if (target.discovered || target.ordinary) return null;
    if (target.selectors.length) return resolveHighlightTarget(target, signal, () => false);
    if (!target.liveMatch || !["checkbox", "textbox", "combobox", "button"].includes(target.role)) return null;
    // Only native controls are eligible. Recheck their live identities at each
    // dispatch boundary without walking unrelated content or retaining nodes.
    const element = resolveHighlightTarget(target, signal, visit => {
      const inputs = document.getElementsByTagName(target.role === "combobox" ? "select" : target.role === "button" ? "button" : "input");
      if (inputs.length > MAX_NODES) return false;
      const start = performance.now();
      for (const input of inputs) {
        if (signal.aborted || performance.now() - start >= MAX_TIME_MS) return false;
        if (input instanceof HTMLButtonElement || (input instanceof HTMLSelectElement ? !input.multiple :
          target.role === "checkbox" ? input.type === "checkbox" : ["text", "search"].includes(input.type))) visit(input);
      }
      return !signal.aborted;
    });
    if (element instanceof HTMLSelectElement) return !element.multiple ? element : null;
    if (element instanceof HTMLButtonElement) return element.type === "button" && element.hasAttribute("aria-expanded") ? element : null;
    return element instanceof HTMLInputElement && (target.role === "checkbox" ? element.type === "checkbox" :
      ["text", "search"].includes(element.type) && !element.readOnly) ? element : null;
  },
  matchesTransition(transition, signal) {
    const element = resolveHighlightTarget(transition.target, signal, walkInterface);
    return !!element && !!coarsePosition(element) && (!transition.selected || selectedState(element, transition.target.role) === true) &&
      (!transition.expanded || element.getAttribute("aria-expanded") === "true") &&
      (transition.expectedValue === undefined || matchesReviewedValue(element, transition.expectedValue));
  },
  highlight(target, color, signal, onEnd, presentation) { return showInterfaceHighlight(target, color, signal, onEnd, walkInterface, presentation); },
  capture(policy: ScreenPolicy, signal: AbortSignal) {
    const startPath = location.pathname;
    if (!matchesScreenPage(policy.page, startPath) || signal.aborted) return null;
    const approved = new Set(policy.elements.map(element => element.label));
    const allowed = new Map<string, ScreenPolicy["elements"]>();
    for (const element of policy.elements) {
      const key = `${element.role}\n${element.label}`;
      allowed.set(key, [...(allowed.get(key) ?? []), element]);
    }
    const structure = new Set<NonNullable<ScreenObservation["structure"]>[number]>();
    const discovered: NonNullable<ScreenObservation["discovered"]> = [];
    const discoveryRoles = new Set(["button","link","tab","menuitem","combobox","textbox","checkbox","radio","switch","option"]);
    const ordinary = new Map<string, NonNullable<ScreenObservation["discovered"]>[number] | null>();
    const ordinaryLabels = new Map((policy.ordinaryLabels ?? []).map(label => [label.toLowerCase(), label]));
    const observations = new Map<string, ScreenObservation["elements"][number] | null>();
    const resolved = new Map<string, Element>();
    const directlyFound = new Set<Element>();
    const ambiguous = new Set<string>();
    const start = performance.now();
    for (const known of policy.elements) {
      if (signal.aborted || performance.now() - start >= 20) break;
      for (const selector of known.selectors) {
        if (!locator.test(selector)) continue;
        const matches = document.querySelectorAll(selector);
        if (matches.length > 1 || matches.length && resolved.has(known.id) && resolved.get(known.id) !== matches[0]) {
          ambiguous.add(known.id);
        } else if (matches.length === 1) {
          resolved.set(known.id, matches[0]);
          directlyFound.add(matches[0]);
        }
      }
    }
    function visit(element: Element) {
      const facts = readStrictSemantics(element, approved, true);
      if (!facts) return;
      if (policy.mode === "live" && ["navigation", "dialog", "menu", "form", "table"].includes(facts.role)) {
        for (let scope: Element | null = element; scope; scope = composedParent(scope)) {
          if (scope.getAttribute("data-movcues-readable") !== "true") continue;
          structure.add(facts.role as NonNullable<ScreenObservation["structure"]>[number]);
          break;
        }
      }
      if (policy.mode === "live" && policy.discovery && discovered.length < 12 && discoveryRoles.has(facts.role) &&
        element.getAttribute("data-movcues-readable") === "true" && !facts.disabled && !directlyFound.has(element)) {
        const label = normalizeStaticSemanticLabel(element.getAttribute("data-movcues-name"));
        const selector = `[data-movcues-target="${element.getAttribute("data-movcues-target")}"]`;
        if (label && label.length <= 64 && locator.test(selector) && element.hasAttribute("data-movcues-target") &&
          document.querySelectorAll(selector).length === 1 && document.querySelector(selector) === element &&
          !policy.elements.some(known => known.selectors.includes(selector) || known.label === label && known.role === facts.role) && coarsePosition(element)) {
          discovered.push({ label, selector, role: facts.role });
        }
      }
      if (policy.mode === "live" && policy.discovery && ordinaryLabels.size && (["button", "combobox", "option", "tab", "menuitem"].includes(facts.role) ||
        element instanceof HTMLInputElement && !element.readOnly && ["text", "search", "checkbox"].includes(element.type)) && !facts.disabled &&
        !element.matches('input[type="submit"],button[type="submit"],form button:not([type])') && !directlyFound.has(element)) {
        const name = suggestInterfaceLabel(element);
        const label = name && ordinaryLabels.get(name.toLowerCase());
        if (label && !policy.elements.some(known => known.label.toLowerCase() === label.toLowerCase() && known.role === facts.role) &&
          !policy.excluded?.some(known => known.label.toLowerCase() === label.toLowerCase() && known.role === facts.role ||
            known.selectors.some(selector => locator.test(selector) && !!element.closest(selector))) && coarsePosition(element)) {
          const key = facts.role + "\n" + label;
          if (ordinary.has(key)) ordinary.set(key, null);
          else ordinary.set(key, { label, role: facts.role, ordinary: true, container: facts.container,
            selected: selectedState(element, facts.role), expanded: facts.expanded });
        }
      }
      if (!facts.label) return;
      const position = coarsePosition(element);
      if (!position) return;
      const matches = allowed.get(`${facts.role}\n${facts.label}`) ?? [];
      for (const known of matches) {
        if (ambiguous.has(known.id)) continue;
        if (known.container && known.container !== facts.container) continue;
        if (known.selectors.length && resolved.get(known.id) !== element) continue;
        // Ambiguous instances do not provide state evidence.
        if (observations.has(known.id)) { observations.set(known.id, null); continue; }
        const genericState = ["navigation", "heading", "table", "form", "note", "option", "menu", "dialog"].includes(facts.role);
        const selected = selectedState(element, facts.role);
        observations.set(known.id, { id: known.id, position, ...(selected !== undefined && { selected }), ...(genericState ? {} : { enabled: !facts.disabled }),
          ...(known.expectedValue !== undefined && { valueMatched: matchesReviewedValue(element, known.expectedValue) }),
          ...(facts.expanded !== undefined && ["menu", "menuitem", "button", "combobox", "textbox", "tab", "link"].includes(facts.role) && { expanded: facts.expanded }),
          ...(["textbox", "combobox", "checkbox", "radio"].includes(facts.role) && { required: facts.required }),
        });
      }
    }
    for (const element of directlyFound) {
      if (signal.aborted || performance.now() - start >= 40) break;
      visit(element);
    }
    const complete = walkInterface(element => { if (!directlyFound.has(element)) visit(element); }, signal, document, start);
    if (signal.aborted || startPath !== location.pathname) return null;
    if (complete) for (const item of ordinary.values()) {
      if (item && discovered.length < 12 && !discovered.some(marked => marked.label.toLowerCase() === item.label.toLowerCase() && marked.role === item.role)) discovered.push(item);
    }
    const elements = [...observations.values()].filter((value): value is NonNullable<typeof value> =>
      !!value && (complete || resolved.has(value.id))).slice(0, 32);
    if (!complete && !elements.length && !structure.size && !discovered.length) return null;
    return { schemaVersion: 1, page: policy.page, revision: policy.revision, capturedAt: Date.now(), elements,
      ...(discovered.length && { discovered }), ...(!complete && { complete: false as const }), ...(structure.size && { structure: [...structure] }) };
  },
};
