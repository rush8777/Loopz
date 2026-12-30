import { composedParent, isApprovedSemanticAttribute, isStaticSemanticToken, strictSemanticRoute } from "../../dom/StrictSemantics";

export const MAX_CANDIDATES = 160;
const attributes = ["data-movcues-target", "data-testid", "data-qa"];

export const trustedSelector = /^(?:\[(?:data-(?:qa|testid|movcues-target)|id|name)="[a-z][a-z-]{0,29}"\]|(?:(?:nav|aside|main|header|footer|section|article|dialog) )?a\[href="(?:\.\/|\/)?[a-z][a-z-]{0,29}(?:\/[a-z][a-z-]{0,29})*\/?"\])$/i;

export function safeTargets(element: Element, destination?: string) {
  const root = element.getRootNode();
  if (root !== document) return [];
  const marked = attributes.flatMap(attribute => {
    const value = element.getAttribute(attribute);
    if (!value || !isApprovedSemanticAttribute(attribute, value, new Set([value]))) return [];
    const selector = `[${attribute}="${value}"]`;
    const matches = document.querySelectorAll(selector);
    return matches.length === 1 && matches[0] === element ? [selector] : [];
  });
  if (marked.length) return marked;

  // Native attributes are usable only when they identify one control in this document.
  const native = ["id", "name"].flatMap(attribute => {
    const value = element.getAttribute(attribute);
    if (!value || !isStaticSemanticToken(value)) return [];
    return [`[${attribute}="${value}"]`];
  });
  if (destination && element instanceof HTMLAnchorElement) {
    const href = element.getAttribute("href");
    if (href) native.push(`a[href="${href}"]`);
  }
  const unique = native.filter(selector => {
    if (selector.length > 58 || !trustedSelector.test(selector)) return false;
    const matches = document.querySelectorAll(selector);
    return matches.length === 1 && matches[0] === element;
  });
  if (unique.length || !destination || !(element instanceof HTMLAnchorElement)) return unique;

  // A shared route can have distinct navigation and content links. Only use
  // a semantic region if it identifies this exact anchor across the document.
  const anchor = `a[href="${element.getAttribute("href")}"]`;
  if (!trustedSelector.test(anchor)) return [];
  for (const region of ["nav", "aside", "main", "header", "footer", "section", "article", "dialog"]) {
    if (!element.closest(region)) continue;
    const selector = `${region} ${anchor}`;
    if (selector.length > 58) continue;
    const matches = document.querySelectorAll(selector);
    if (matches.length === 1 && matches[0] === element) return [selector];
  }
  return [];
}

export function navigationTarget(element: Element, registered?: ReadonlySet<string>) {
  if (!(element instanceof HTMLAnchorElement) || !element.hasAttribute("href")) return undefined;
  let url: URL;
  try {
    url = new URL(element.href);
  } catch {
    return undefined;
  }
  if (!url || url.origin !== location.origin || url.username || url.password || url.search || url.hash) return undefined;
  const declared = element.getAttribute("data-movcues-interface-route");
  // Explicit declarations take precedence. Never transmit an unmatched URL.
  const allowed = declared === null ? registered : new Set([declared]);
  return allowed ? strictSemanticRoute(url, allowed) ?? undefined : undefined;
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
