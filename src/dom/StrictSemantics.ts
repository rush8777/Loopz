import { computeElementRole } from "./ElementLabeler";
import { SensitiveElementDetector } from "../privacy/SensitiveElementDetector";

const sensitive = new SensitiveElementDetector();
const excluded = [
  "[data-movcues-private]", "[data-movcues-no-capture]", "[data-movcues-editor]",
  "[data-movcues-experience]", "[data-movcues-picker-overlay]", "[data-movcues-geo-agent]",
  "[data-movcues-guidance]", "[data-movcues-guidance-cancel]", "[data-movcues-checklist]", "dialog:not([open])", "[hidden]", "[inert]", '[aria-hidden="true"]',
  "[contenteditable]:not([contenteditable=false])", "iframe", "template", "style", "script",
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

export function composedParent(element: Element): Element | null {
  if (element.assignedSlot) return element.assignedSlot;
  if (element.parentElement) return element.parentElement;
  const root = element.getRootNode();
  return "host" in root ? (root as ShadowRoot).host : null;
}

const visibilityRules = 'dialog:not([open]),[hidden],[inert],[aria-hidden="true"],';
const decorativeExclusions = excluded.replace(',[aria-hidden="true"]', "");
const dataTable = 'table,[role="table"],[role="grid"],[role="treegrid"]';
const structuralInputTypes = new Set([...permittedInputs, "text", "search", "date", "time", "number", "url"]);

function excludedHere(element: Element, structure: boolean, own: boolean, includeHidden: boolean) {
  const rules = includeHidden ? excluded : excluded.replace(visibilityRules, "");
  if (sensitive.hasPrivacyMarker(element) || element.matches(rules)) return true;
  if (element.matches(dataTable) && (!structure || !own)) return true;
  if (!structure && element.matches("option,textarea,select")) return true;
  if (element.matches("input") && !(structure ? structuralInputTypes : permittedInputs).has((element as HTMLInputElement).type)) return true;
  if (/\b(?:one-time-code|current-password|new-password|cc-[\w-]+|transaction-amount|email|tel[\w-]*)\b/i.test(element.getAttribute("autocomplete") ?? "")) return true;
  if (!includeHidden) return false;
  const style = element.ownerDocument.defaultView?.getComputedStyle(element);
  return style?.display === "none" || style?.visibility === "hidden" || style?.visibility === "collapse"
    || style?.contentVisibility === "hidden" || style?.opacity === "0";
}

export function isStrictlyExcluded(element: Element, structure = false, includeHidden = true): boolean {
  const view = element.ownerDocument.defaultView;
  if (includeHidden && !element.isConnected || !view || view !== view.top) return true;
  // Check both the composed path and light-DOM ownership for slotted nodes.
  const ancestors = [element];
  const visited = new Set<Element>();
  while (ancestors.length) {
    const node = ancestors.pop()!;
    if (visited.has(node)) continue;
    visited.add(node);
    if (excludedHere(node, structure, node === element, includeHidden)) return true;
    const composed = composedParent(node);
    if (composed) ancestors.push(composed);
    if (node.parentElement && node.parentElement !== composed) ancestors.push(node.parentElement);
  }
  return false;
}

const sensitiveText = /[@<>{}\[\]=\u0000-\u001f\u007f]|(?:https?|mailto|tel|javascript|data):|\b(?:bearer|token|api[ _-]?key|password|passcode|secret|credential|otp)\b|\d{4,}|(?:\+?\d[\s().-]*){7,}|[\p{L}\p{N}_-]{28,}/iu;

export function normalizeStaticSemanticLabel(text: string | null | undefined) {
  const value = text?.normalize("NFKC").replace(/\s+/g, " ").trim();
  return value && value.length <= 100 && !sensitiveText.test(value) ? value : undefined;
}

export function approvedSemanticText(text: string | null | undefined, approvedLabels: ReadonlySet<string>): string | undefined {
  const value = normalizeStaticSemanticLabel(text);
  return value && approvedLabels.has(value) ? value : undefined;
}

function staticText(element: Element): string | undefined {
  let value = "";
  const pending: Node[] = [element];
  let visited = 0;
  while (pending.length) {
    const node = pending.pop()!;
    if (++visited > 32) return undefined;
    if (node.nodeType === 3) {
      value += node.nodeValue ?? "";
      if (value.length > 200) return undefined;
      continue;
    }
    if (!(node instanceof Element)) continue;
    // An icon marked as decorative contributes no name. A hidden element
    // that was explicitly referenced as a label still needs to pass the checks below.
    if ((node.matches("svg") || node !== element && node.matches('[aria-hidden="true"],img[alt=""]'))
      && !node.matches(decorativeExclusions) && !sensitive.hasPrivacyMarker(node)) continue;
    if (isStrictlyExcluded(node, true) || node.shadowRoot || node.matches("slot,input,textarea,select,option")) return undefined;
    for (let child = node.lastChild; child; child = child.previousSibling) {
      if (pending.length >= 32) return undefined;
      pending.push(child);
    }
  }
  return value;
}

/** Local suggestions require an explicit admin review. Visitor capture still
 * matches names against its revision allowlist before returning observations. */
export function suggestInterfaceLabel(element: Element): string | undefined {
  const declared = element.getAttribute("data-movcues-name");
  if (declared !== null) return normalizeStaticSemanticLabel(declared);
  const references = element.getAttribute("aria-labelledby");
  if (references !== null) {
    if (references.length > 200) return undefined;
    const ids = references.trim().split(/\s+/);
    if (ids.length > 3) return undefined;
    const tree = element.getRootNode() as Document | ShadowRoot;
    const labels = ids.map(id => {
      const target = tree.getElementById(id);
      return target && target !== element ? staticText(target) : undefined;
    });
    if (labels.some(label => !label)) return undefined;
    return normalizeStaticSemanticLabel(labels.join(" "));
  }
  const explicit = element.getAttribute("aria-label");
  if (explicit !== null) return normalizeStaticSemanticLabel(explicit);
  const associated = (element as HTMLButtonElement).labels;
  if (associated?.length) {
    if (associated.length !== 1) return undefined;
    const label = associated[0];
    // An implicit label may contain the input itself. Read its text siblings.
    if (label.contains(element)) {
      if (isStrictlyExcluded(label, true)) return undefined;
      const parts: string[] = [];
      if (label.childNodes.length > 16 || element.parentElement !== label) return undefined;
      for (const node of label.childNodes) {
        if (node === element) continue;
        const part = node instanceof Element ? staticText(node) : node.nodeType === 3 ? node.nodeValue : "";
        if (part === undefined) return undefined;
        parts.push(part ?? "");
      }
      return normalizeStaticSemanticLabel(parts.join(" "));
    }
    return normalizeStaticSemanticLabel(staticText(label));
  }
  if (element.matches('nav,form,dialog,table,[role="menu"],[role="dialog"],[role="listbox"],[role="navigation"],[role="table"],[role="grid"]')) return undefined;
  return normalizeStaticSemanticLabel(staticText(element));
}

function legacyLeafText(element: Element) {
  if (isStrictlyExcluded(element) || element.shadowRoot || element.matches("slot,input") || element.childElementCount) return undefined;
  let value = "";
  for (const node of element.childNodes) {
    if (node.nodeType !== 3) continue;
    value += node.nodeValue ?? "";
    if (value.length > 200) return undefined;
  }
  return value;
}

function legacyLabel(element: Element) {
  const references = element.getAttribute("aria-labelledby");
  if (references !== null) {
    if (references.length > 200) return undefined;
    const ids = references.trim().split(/\s+/);
    if (ids.length > 3) return undefined;
    const tree = element.getRootNode() as Document | ShadowRoot;
    const labels = ids.map(id => {
      const target = tree.getElementById(id);
      return target ? legacyLeafText(target) : undefined;
    });
    return labels.every(Boolean) ? labels.join(" ") : undefined;
  }
  const explicit = element.getAttribute("aria-label");
  if (explicit !== null) return explicit;
  const associated = (element as HTMLButtonElement).labels;
  return associated?.length
    ? associated.length === 1 ? legacyLeafText(associated[0]) : undefined
    : legacyLeafText(element);
}

const interfaceRoles = new Set([...roles, "navigation", "menu", "combobox", "textbox", "form", "dialog", "heading", "table", "note", "option"]);
const structuralRole = (element: Element, inputRole: string | null, computed?: string) => {
  if (element.matches("textarea")) return "textbox";
  if (element.matches("select")) return "combobox";
  if (inputRole && !permittedInputs.has(inputRole)) return "textbox";
  if (element.matches(dataTable)) return "table";
  if (element.matches("h1,h2,h3,h4,h5,h6")) return "heading";
  if (element.matches("nav")) return "navigation";
  if (element.matches("form")) return "form";
  if (computed === "listbox") return "menu";
  if (computed === "menuitemcheckbox" || computed === "menuitemradio") return "menuitem";
  if (element.matches("dialog")) return element.hasAttribute("open") ? "dialog" : undefined;
  return computed;
};

export function readStrictSemantics(element: Element, approvedLabels: ReadonlySet<string>, structure = false): StrictSemantics | null {
  if (isStrictlyExcluded(element, structure)) return null;
  const computed = computeElementRole(element);
  const inputRole = computed?.startsWith("input:") ? computed.slice(6) : null;
  const baseRole = inputRole && ["submit", "reset", "button"].includes(inputRole) ? "button" : inputRole ?? computed;
  const role = structure ? structuralRole(element, inputRole, baseRole) : baseRole;
  if (!role || !(structure ? interfaceRoles : roles).has(role) || role === "link" && element.matches("a:not([href])")) return null;
  let container: Container | undefined;
  for (let parent = composedParent(element); parent && !container; parent = composedParent(parent)) {
    container = containers.find(tag => parent!.localName === tag);
  }
  const label = approvedLabels.size ? approvedSemanticText(structure ? suggestInterfaceLabel(element) : legacyLabel(element), approvedLabels) : undefined;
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
export function isStaticSemanticToken(value: string) {
  return /^[a-z][a-z-]{0,29}$/i.test(value) && !sensitiveText.test(value);
}

export function isApprovedSemanticAttribute(attribute: string, value: string, approvedValues: ReadonlySet<string>) {
  return ["data-testid", "data-qa", "data-movcues-target"].includes(attribute)
    && isStaticSemanticToken(value) && approvedValues.has(value);
}
