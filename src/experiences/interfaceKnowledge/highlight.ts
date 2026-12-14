import { composedParent, readStrictSemantics, suggestInterfaceLabel } from "../../dom/StrictSemantics";
import type { GuidancePresentationOptions, HighlightTarget } from "./types";
import { presentGuidance } from "./GuidancePresentation";

type Walk = (visit: (node: Element) => void, signal: AbortSignal) => boolean;
const guidanceConflict = "[data-movcues-experience-root],[data-movcues-editor]";
const trustedSelector = /^\[data-(?:qa|testid|movcues-target)="[a-z][a-z-]{0,29}"\]$/i;

export function resolveHighlightTarget(target: HighlightTarget, signal: AbortSignal, walkInterface: Walk): Element | null {
  if (signal.aborted || target.selectors.some(selector => !trustedSelector.test(selector))) return null;
  const names = new Set([target.label]);
  const parents = new Set(target.parentLabel ? [target.parentLabel] : []);
  function matches(element: Element) {
    if (target.discovered && !target.ordinary && (element.getAttribute("data-movcues-readable") !== "true" ||
      !element.hasAttribute("data-movcues-name"))) return false;
    const facts = readStrictSemantics(element, names, true);
    if (!facts || facts.disabled || facts.role !== target.role || (target.ordinary ? suggestInterfaceLabel(element)?.toLowerCase() !== target.label.toLowerCase() || element.matches('input[type="submit"],button[type="submit"],form button:not([type])') : facts.label !== target.label) ||
      target.container && target.container !== facts.container) return false;
    if (target.destination) {
      if (!(element instanceof HTMLAnchorElement)) return false;
      const url = new URL(element.href);
      if (url.origin !== location.origin || url.search || url.hash || (url.pathname.replace(/\/$/, "") || "/") !== target.destination) return false;
    }
    if (!parents.size) return true;
    for (let parent = composedParent(element); parent; parent = composedParent(parent)) {
      if (readStrictSemantics(parent, parents, true)?.label === target.parentLabel) return true;
    }
    return false;
  }
  const exact = new Set<Element>();
  for (const selector of target.selectors) {
    const elements = document.querySelectorAll(selector);
    if (elements.length > 1 || elements.length === 1 && !matches(elements[0])) return null;
    if (elements.length === 1) exact.add(elements[0]);
  }
  if (exact.size) return exact.size === 1 ? [...exact][0] : null;
  if (target.discovered && !target.ordinary) return null;
  const matchesByMeaning: Element[] = [];
  const complete = walkInterface(element => {
    if (matchesByMeaning.length < 2 && matches(element)) matchesByMeaning.push(element);
  }, signal);
  return complete && matchesByMeaning.length === 1 ? matchesByMeaning[0] : null;
}

export function showInterfaceHighlight(
  target: HighlightTarget, color: string, signal: AbortSignal, onEnd: (reason: "dismissed" | "missing") => void, walkInterface: Walk, presentation?: GuidancePresentationOptions,
) {
  if (document.querySelector(guidanceConflict)) return false;
  const element = resolveHighlightTarget(target, signal, walkInterface);
  if (!element) return false;
  return presentGuidance(element, {
    appearance: { name: "Geo Agent", brandColor: color, theme: "system" }, label: target.label, ...presentation,
  }, signal, () => element.isConnected && !document.querySelector(guidanceConflict) && resolveHighlightTarget(target, signal, walkInterface) === element, onEnd);
}
