import { readStrictSemantics } from "../../dom/StrictSemantics";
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

export function walkInterface(visit: (node: Element) => void, signal: AbortSignal, root: ParentNode = document) {
  const start = performance.now();
  const queue: (Element | null)[] = [root.firstElementChild];
  let count = 0;
  while (queue.length && count < MAX_NODES && performance.now() - start < MAX_TIME_MS && !signal.aborted) {
    const element = queue.pop();
    if (!element) continue;
    count++;
    if (element.nextElementSibling) queue.push(element.nextElementSibling);
    if (element.matches(candidate)) visit(element);
    if (element.matches(boundary) || element.localName === "slot" && (element as HTMLSlotElement).assignedNodes().length) continue;
    if (element.firstElementChild) queue.push(element.firstElementChild);
    if (element.shadowRoot?.firstElementChild) queue.push(element.shadowRoot.firstElementChild);
  }
  return queue.length === 0 && !signal.aborted;
}

export const reader: InterfaceReader = {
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
    const observations = new Map<string, ScreenObservation["elements"][number] | null>();
    const complete = walkInterface(element => {
      const facts = readStrictSemantics(element, approved, true);
      if (!facts) return;
      if (policy.mode === "live" && element.getAttribute("data-movcues-readable") === "true"
        && ["navigation", "dialog", "menu", "form", "table"].includes(facts.role)) {
        structure.add(facts.role as NonNullable<ScreenObservation["structure"]>[number]);
      }
      if (!facts.label) return;
      const matches = allowed.get(`${facts.role}\n${facts.label}`) ?? [];
      for (const known of matches) {
        if (known.container && known.container !== facts.container) continue;
        if (known.selectors.length && !known.selectors.some(selector =>
          /^\[data-(?:qa|testid|movcues-target)="[a-z][a-z-]{0,29}"\]$/i.test(selector) && element.matches(selector))) continue;
        // Ambiguous instances do not provide state evidence.
        if (observations.has(known.id)) { observations.set(known.id, null); continue; }
        const genericState = ["navigation", "heading", "table", "form", "note", "option", "menu", "dialog"].includes(facts.role);
        observations.set(known.id, { id: known.id, ...(genericState ? {} : { enabled: !facts.disabled }),
          ...(facts.expanded !== undefined && ["menu", "menuitem", "button", "combobox", "textbox", "tab", "link"].includes(facts.role) && { expanded: facts.expanded }),
          ...(["textbox", "combobox", "checkbox", "radio"].includes(facts.role) && { required: facts.required }),
        });
      }
    }, signal);
    if (!complete || signal.aborted || startPath !== location.pathname) return null;
    const elements = [...observations.values()].filter((value): value is NonNullable<typeof value> => !!value).slice(0, 32);
    return { schemaVersion: 1, page: policy.page, revision: policy.revision, capturedAt: Date.now(), elements, ...(structure.size && { structure: [...structure] }) };
  },
};
