import { computeElementRole } from "./ElementLabeler";
import { SensitiveElementDetector } from "../privacy/SensitiveElementDetector";

const sensitive = new SensitiveElementDetector();
const excluded = [
  "[data-movcues-private]", "[data-movcues-no-capture]", "[data-movcues-editor]",
  "[data-movcues-experience]", "[data-movcues-picker-overlay]", "[data-movcues-geo-agent]",
  "[data-movcues-guidance]", "[data-movcues-guidance-cancel]", "[hidden]", "[inert]", '[aria-hidden="true"]',
  "[contenteditable]:not([contenteditable=false])", "table", '[role="table"]', '[role="grid"]',
  '[role="treegrid"]', "textarea", "select", "option", "iframe", "template", "style", "script",
].join(",");
const permittedInputs = new Set(["button", "submit", "reset", "checkbox", "radio"]);
const roles = new Set(["button", "link", "checkbox", "radio", "switch", "tab", "menuitem", "menuitemcheckbox", "menuitemradio"]);
const containers = ["nav", "main", "aside", "header", "footer", "form", "fieldset", "section"] as const;
type Container = typeof containers[number];

export type StrictSemantics = {
  role: string;
  label?: string;
  container?: Container;
  disabled: boolean;
  required: boolean;
  expanded?: boolean;
};

function composedParent(element: Element): Element | null {
  if (element.assignedSlot) return element.assignedSlot;
  if (element.parentElement) return element.parentElement;
  const root = element.getRootNode();
  return "host" in root ? (root as ShadowRoot).host : null;
}

function excludedHere(element: Element) {
  if (sensitive.hasPrivacyMarker(element) || element.matches(excluded)) return true;
  if (element.matches("input") && !permittedInputs.has((element as HTMLInputElement).type)) return true;
  if (/\b(?:one-time-code|current-password|new-password|cc-[\w-]+|transaction-amount|email|tel[\w-]*)\b/i.test(element.getAttribute("autocomplete") ?? "")) return true;
  const style = element.ownerDocument.defaultView?.getComputedStyle(element);
  return style?.display === "none" || style?.visibility === "hidden" || style?.visibility === "collapse"
    || style?.contentVisibility === "hidden" || style?.opacity === "0";
}

export function isStrictlyExcluded(element: Element): boolean {
  const view = element.ownerDocument.defaultView;
  if (!element.isConnected || !view || view !== view.top) return true;
  // Check both the composed path and light-DOM ownership for slotted nodes.
  const ancestors = [element];
  const visited = new Set<Element>();
  while (ancestors.length) {
    const node = ancestors.pop()!;
    if (visited.has(node)) continue;
    visited.add(node);
    if (excludedHere(node)) return true;
    const composed = composedParent(node);
    if (composed) ancestors.push(composed);
    if (node.parentElement && node.parentElement !== composed) ancestors.push(node.parentElement);
  }
  return false;
}

const sensitiveText = /[@<>{}\[\]=\u0000-\u001f\u007f]|(?:https?|mailto|tel):|\b(?:bearer|token|api[ _-]?key|password|passcode|secret|credential|otp)\b|\d{4,}|(?:\+?\d[\s().-]*){7,}|[\p{L}\p{N}_-]{28,}/iu;

export function approvedSemanticText(text: string | null | undefined, approvedLabels: ReadonlySet<string>): string | undefined {
  const value = text?.normalize("NFKC").replace(/\s+/g, " ").trim();
  return value && value.length <= 100 && !sensitiveText.test(value) && approvedLabels.has(value) ? value : undefined;
}

function leafText(element: Element): string | undefined {
  // Resolve simple, visible labels only. Never read aggregate textContent or a
  // form control's value, and never follow nested accessible-name references.
  if (isStrictlyExcluded(element) || element.shadowRoot || element.matches("slot,input") || element.childElementCount) return undefined;
  let value = "";
  for (const node of element.childNodes) {
    if (node.nodeType !== 3) continue;
    value += node.nodeValue ?? "";
    if (value.length > 200) return undefined;
  }
  return value;
}

function accessibleLabel(element: Element, approved: ReadonlySet<string>) {
  const references = element.getAttribute("aria-labelledby");
  if (references !== null) {
    if (references.length > 200) return undefined;
    const ids = references.trim().split(/\s+/);
    if (ids.length > 3) return undefined;
    const tree = element.getRootNode() as Document | ShadowRoot;
    const labels = ids.map(id => {
      const target = tree.getElementById(id);
      return target ? leafText(target) : undefined;
    });
    if (labels.some(label => !label)) return undefined;
    return approvedSemanticText(labels.join(" "), approved);
  }
  const explicit = element.getAttribute("aria-label");
  if (explicit !== null) return approvedSemanticText(explicit, approved);
  const associated = (element as HTMLButtonElement).labels;
  if (associated?.length) {
    const [label] = associated;
    return associated.length === 1 ? approvedSemanticText(leafText(label), approved) : undefined;
  }
  return approvedSemanticText(leafText(element), approved);
}

export function readStrictSemantics(element: Element, approvedLabels: ReadonlySet<string>): StrictSemantics | null {
  if (isStrictlyExcluded(element)) return null;
  const computed = computeElementRole(element);
  const inputRole = computed?.startsWith("input:") ? computed.slice(6) : null;
  const role = inputRole && ["submit", "reset", "button"].includes(inputRole) ? "button" : inputRole ?? computed;
  if (!role || !roles.has(role) || role === "link" && element.matches("a:not([href])")) return null;
  let container: Container | undefined;
  for (let parent = composedParent(element); parent && !container; parent = composedParent(parent)) {
    container = containers.find(tag => parent!.localName === tag);
  }
  const label = accessibleLabel(element, approvedLabels);
  const expanded = element.getAttribute("aria-expanded");
  return {
    role, ...(label ? { label } : {}), ...(container ? { container } : {}),
    disabled: element.matches(":disabled") || element.getAttribute("aria-disabled") === "true",
    required: element.hasAttribute("required") || element.getAttribute("aria-required") === "true",
    ...(expanded === "true" || expanded === "false" ? { expanded: expanded === "true" } : {}),
  };
}

/** Routes must match a reviewed static path. Never serialize a dynamic segment, origin, query or fragment. */
export function strictSemanticRoute({ pathname }: Pick<Location, "pathname">, approvedPaths: ReadonlySet<string>): string | null {
  if (!/^\/(?:[a-z][a-z-]{0,29}(?:\/[a-z][a-z-]{0,29})*)?\/?$/i.test(pathname)
    || pathname === "//" || /(?:^|[\/-])(?:auth|token|password|otp|secret|credential|session)(?=[\/-]|$)/i.test(pathname)) return null;
  const route = pathname.replace(/\/$/, "") || "/";
  return approvedPaths.has(route) ? route : null;
}

/** Use only reviewed, static selector attributes. No attribute data is returned by readStrictSemantics. */
export function isApprovedSemanticAttribute(attribute: string, value: string, approvedValues: ReadonlySet<string>) {
  return ["data-testid", "data-qa", "data-movcues-target"].includes(attribute)
    && /^[a-z][a-z-]{0,29}$/i.test(value) && !sensitiveText.test(value) && approvedValues.has(value);
}
