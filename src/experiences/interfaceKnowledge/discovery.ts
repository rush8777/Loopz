import { composedParent, isApprovedSemanticAttribute, strictSemanticRoute } from "../../dom/StrictSemantics";

export const MAX_CANDIDATES = 160;
const attributes = ["data-movcues-target", "data-testid", "data-qa"];

export function safeTargets(element: Element) {
  const root = element.getRootNode();
  if (root !== document) return [];
  return attributes.flatMap(attribute => {
    const value = element.getAttribute(attribute);
    if (!value || !isApprovedSemanticAttribute(attribute, value, new Set([value]))) return [];
    const selector = `[${attribute}="${value}"]`;
    const matches = document.querySelectorAll(selector);
    return matches.length === 1 && matches[0] === element ? [selector] : [];
  });
}

export function navigationTarget(element: Element) {
  if (!(element instanceof HTMLAnchorElement)) return undefined;
  const url = new URL(element.href);
  if (url.origin !== location.origin || url.search || url.hash) return undefined;
  const path = url.pathname.replace(/\/$/, "") || "/";
  // Slugs may contain private names. Only developer-declared destinations
  // enter the local review and the backend separately checks registration.
  return strictSemanticRoute(url, new Set([element.getAttribute("data-movcues-interface-route") ?? ""])) === path ? path : undefined;
}

export function semanticParent(element: Element, candidates: ReadonlySet<Element>) {
  for (let parent = composedParent(element); parent; parent = composedParent(parent)) {
    if (candidates.has(parent)) return parent;
  }
  // A popup can be portalled outside its invoking control. Accept the
  // forward relationship only when exactly one observed control declares it.
  const popup = element.closest('[role="menu"],[role="listbox"],[role="dialog"],dialog');
  if (!popup?.id) return undefined;
  const root = popup.getRootNode() as Document | ShadowRoot;
  if (root.getElementById(popup.id) !== popup) return undefined;
  const owners = [...candidates].filter(control => control !== element && !popup.contains(control)
    && control.getRootNode() === root && control.getAttribute("aria-controls") === popup.id);
  return owners.length === 1 ? owners[0] : undefined;
}

export function describeControl(role: string, label: string) {
  return !label ? "" : `${role[0].toUpperCase()}${role.slice(1)} labeled ${label}.`;
}
