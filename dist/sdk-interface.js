(function() {
  "use strict";
  const SENSITIVE_INPUT_TYPES = /* @__PURE__ */ new Set(["password", "email", "tel", "credit-card", "cc-number"]);
  const SENSITIVE_TAGS = /* @__PURE__ */ new Set(["INPUT", "TEXTAREA", "SELECT"]);
  const PRIVATE_ATTRIBUTES = ["data-private", "data-ignore", "data-analytics-ignore"];
  class SensitiveElementDetector {
    isSensitiveFormElement(el) {
      const tag = el.tagName;
      if (!SENSITIVE_TAGS.has(tag)) return false;
      if (tag === "INPUT") {
        const type = (el.getAttribute("type") || "text").toLowerCase();
        if (SENSITIVE_INPUT_TYPES.has(type)) return true;
        if (type === "text" || type === "search" || type === "number") return true;
      }
      return tag === "TEXTAREA" || tag === "SELECT" ? false : tag === "INPUT";
    }
    hasPrivacyMarker(el) {
      return PRIVATE_ATTRIBUTES.some((attr) => el.hasAttribute(attr));
    }
    /** Walk up the tree - if any ancestor (or the element itself) is marked private, the whole subtree is private. */
    isWithinPrivateSubtree(el) {
      let node = el;
      while (node) {
        if (this.hasPrivacyMarker(node)) return true;
        node = node.parentElement;
      }
      return false;
    }
  }
  function computeElementRole(el) {
    const explicit = el.getAttribute("role");
    if (explicit) return explicit;
    const tag = el.tagName.toLowerCase();
    if (tag === "button") return "button";
    if (tag === "a") return "link";
    if (tag === "input") return `input:${(el.getAttribute("type") || "text").toLowerCase()}`;
    if (tag === "select") return "select";
    if (tag === "textarea") return "textarea";
    return void 0;
  }
  const sensitive = new SensitiveElementDetector();
  const excluded = [
    "[data-movcues-private]",
    "[data-movcues-no-capture]",
    "[data-movcues-editor]",
    "[data-movcues-experience]",
    "[data-movcues-picker-overlay]",
    "[data-movcues-geo-agent]",
    "[data-movcues-guidance]",
    "[data-movcues-guidance-cancel]",
    "[data-movcues-checklist]",
    "dialog:not([open])",
    "[hidden]",
    "[inert]",
    '[aria-hidden="true"]',
    "[contenteditable]:not([contenteditable=false])",
    "iframe",
    "template",
    "style",
    "script"
  ].join(",");
  const permittedInputs = /* @__PURE__ */ new Set(["button", "submit", "reset", "checkbox", "radio"]);
  const roles = /* @__PURE__ */ new Set(["button", "link", "checkbox", "radio", "switch", "tab", "menuitem", "menuitemcheckbox", "menuitemradio"]);
  const containers = ["nav", "main", "aside", "header", "footer", "form", "fieldset", "section"];
  function composedParent(element) {
    if (element.assignedSlot) return element.assignedSlot;
    if (element.parentElement) return element.parentElement;
    const root = element.getRootNode();
    return "host" in root ? root.host : null;
  }
  const dataTable = 'table,[role="table"],[role="grid"],[role="treegrid"]';
  const structuralInputTypes = /* @__PURE__ */ new Set([...permittedInputs, "text", "search", "date", "time", "number", "url"]);
  function excludedHere(element, structure, own) {
    var _a;
    if (sensitive.hasPrivacyMarker(element) || element.matches(excluded)) return true;
    if (element.matches(dataTable) && (!structure || !own)) return true;
    if (element.matches("option") || !structure && element.matches("textarea,select")) return true;
    if (element.matches("input") && !(structure ? structuralInputTypes : permittedInputs).has(element.type)) return true;
    if (/\b(?:one-time-code|current-password|new-password|cc-[\w-]+|transaction-amount|email|tel[\w-]*)\b/i.test(element.getAttribute("autocomplete") ?? "")) return true;
    const style = (_a = element.ownerDocument.defaultView) == null ? void 0 : _a.getComputedStyle(element);
    return (style == null ? void 0 : style.display) === "none" || (style == null ? void 0 : style.visibility) === "hidden" || (style == null ? void 0 : style.visibility) === "collapse" || (style == null ? void 0 : style.contentVisibility) === "hidden" || (style == null ? void 0 : style.opacity) === "0";
  }
  function isStrictlyExcluded(element, structure = false) {
    const view = element.ownerDocument.defaultView;
    if (!element.isConnected || !view || view !== view.top) return true;
    const ancestors = [element];
    const visited = /* @__PURE__ */ new Set();
    while (ancestors.length) {
      const node = ancestors.pop();
      if (visited.has(node)) continue;
      visited.add(node);
      if (excludedHere(node, structure, node === element)) return true;
      const composed = composedParent(node);
      if (composed) ancestors.push(composed);
      if (node.parentElement && node.parentElement !== composed) ancestors.push(node.parentElement);
    }
    return false;
  }
  const sensitiveText = /[@<>{}\[\]=\u0000-\u001f\u007f]|(?:https?|mailto|tel|javascript|data):|\b(?:bearer|token|api[ _-]?key|password|passcode|secret|credential|otp)\b|\d{4,}|(?:\+?\d[\s().-]*){7,}|[\p{L}\p{N}_-]{28,}/iu;
  function normalizeStaticSemanticLabel(text) {
    const value = text == null ? void 0 : text.normalize("NFKC").replace(/\s+/g, " ").trim();
    return value && value.length <= 100 && !sensitiveText.test(value) ? value : void 0;
  }
  function approvedSemanticText(text, approvedLabels) {
    const value = normalizeStaticSemanticLabel(text);
    return value && approvedLabels.has(value) ? value : void 0;
  }
  function leafText(element) {
    if (isStrictlyExcluded(element) || element.shadowRoot || element.matches("slot,input") || element.childElementCount) return void 0;
    let value = "";
    for (const node of element.childNodes) {
      if (node.nodeType !== 3) continue;
      value += node.nodeValue ?? "";
      if (value.length > 200) return void 0;
    }
    return value;
  }
  function accessibleLabel(element, approved) {
    const references = element.getAttribute("aria-labelledby");
    if (references !== null) {
      if (references.length > 200) return void 0;
      const ids = references.trim().split(/\s+/);
      if (ids.length > 3) return void 0;
      const tree = element.getRootNode();
      const labels = ids.map((id) => {
        const target = tree.getElementById(id);
        return target ? leafText(target) : void 0;
      });
      if (labels.some((label) => !label)) return void 0;
      return approvedSemanticText(labels.join(" "), approved);
    }
    const explicit = element.getAttribute("aria-label");
    if (explicit !== null) return approvedSemanticText(explicit, approved);
    const associated = element.labels;
    if (associated == null ? void 0 : associated.length) {
      const [label] = associated;
      return associated.length === 1 ? approvedSemanticText(leafText(label), approved) : void 0;
    }
    return approvedSemanticText(leafText(element), approved);
  }
  const interfaceRoles = /* @__PURE__ */ new Set([...roles, "navigation", "menu", "combobox", "textbox", "form", "dialog", "heading", "table", "note", "option"]);
  const structuralRole = (element, inputRole, computed) => {
    if (element.matches("textarea")) return "textbox";
    if (element.matches("select")) return "combobox";
    if (inputRole && !permittedInputs.has(inputRole)) return "textbox";
    if (element.matches(dataTable)) return "table";
    if (element.matches("h1,h2,h3,h4,h5,h6")) return "heading";
    if (element.matches("nav")) return "navigation";
    if (element.matches("form")) return "form";
    if (element.matches("dialog")) return element.hasAttribute("open") ? "dialog" : void 0;
    return computed;
  };
  function readStrictSemantics(element, approvedLabels, structure = false) {
    if (isStrictlyExcluded(element, structure)) return null;
    const computed = computeElementRole(element);
    const inputRole = (computed == null ? void 0 : computed.startsWith("input:")) ? computed.slice(6) : null;
    const baseRole = inputRole && ["submit", "reset", "button"].includes(inputRole) ? "button" : inputRole ?? computed;
    const role = structure ? structuralRole(element, inputRole, baseRole) : baseRole;
    if (!role || !(structure ? interfaceRoles : roles).has(role) || role === "link" && element.matches("a:not([href])")) return null;
    let container;
    for (let parent = composedParent(element); parent && !container; parent = composedParent(parent)) {
      container = containers.find((tag) => parent.localName === tag);
    }
    const label = accessibleLabel(element, approvedLabels);
    const expanded = element.getAttribute("aria-expanded");
    return {
      role,
      ...label ? { label } : {},
      ...container ? { container } : {},
      disabled: element.matches(":disabled") || element.getAttribute("aria-disabled") === "true",
      required: element.hasAttribute("required") || element.getAttribute("aria-required") === "true",
      ...expanded === "true" || expanded === "false" ? { expanded: expanded === "true" } : {}
    };
  }
  const candidate = "a[href],nav,button,input,textarea,select,form,dialog,table,h1,h2,h3,h4,h5,h6,[role]";
  const boundary = 'iframe,script,style,template,table,[role="table"],[role="grid"],[role="treegrid"],[data-private],[data-ignore],[data-analytics-ignore],[data-movcues-private],[data-movcues-no-capture],[data-movcues-editor],[data-movcues-geo-agent],[data-movcues-experience],[data-movcues-checklist],[hidden],[inert],[aria-hidden="true"]';
  const MAX_NODES = 1400;
  const MAX_TIME_MS = 70;
  function matchesScreenPage(pattern, pathname) {
    const parts = (route) => route === "/" ? [] : route.replace(/\/$/, "").slice(1).split("/");
    const expected = parts(pattern);
    const current = parts(pathname);
    return pathname.startsWith("/") && expected.length === current.length && expected.every((segment, i) => segment.startsWith(":") ? /^[a-z\d][a-z\d_.~-]{0,79}$/i.test(current[i]) && current[i] !== "." && current[i] !== ".." : segment === current[i]);
  }
  function walkInterface(visit, signal, root = document) {
    var _a;
    const start = performance.now();
    const queue = [root.firstElementChild];
    let count = 0;
    while (queue.length && count < MAX_NODES && performance.now() - start < MAX_TIME_MS && !signal.aborted) {
      const element = queue.pop();
      if (!element) continue;
      count++;
      if (element.nextElementSibling) queue.push(element.nextElementSibling);
      if (element.matches(candidate)) visit(element);
      if (element.matches(boundary) || element.localName === "slot" && element.assignedNodes().length) continue;
      if (element.firstElementChild) queue.push(element.firstElementChild);
      if ((_a = element.shadowRoot) == null ? void 0 : _a.firstElementChild) queue.push(element.shadowRoot.firstElementChild);
    }
    return queue.length === 0 && !signal.aborted;
  }
  const reader = {
    capture(policy, signal) {
      const startPath = location.pathname;
      if (!matchesScreenPage(policy.page, startPath) || signal.aborted) return null;
      const approved = new Set(policy.elements.map((element) => element.label));
      const allowed = /* @__PURE__ */ new Map();
      for (const element of policy.elements) {
        const key = `${element.role}
${element.label}`;
        allowed.set(key, [...allowed.get(key) ?? [], element]);
      }
      const structure = /* @__PURE__ */ new Set();
      const observations = /* @__PURE__ */ new Map();
      const complete = walkInterface((element) => {
        const facts = readStrictSemantics(element, approved, true);
        if (!facts) return;
        if (policy.mode === "live" && element.getAttribute("data-movcues-readable") === "true" && ["navigation", "dialog", "menu", "form", "table"].includes(facts.role)) {
          structure.add(facts.role);
        }
        if (!facts.label) return;
        const matches = allowed.get(`${facts.role}
${facts.label}`) ?? [];
        for (const known of matches) {
          if (known.container && known.container !== facts.container) continue;
          if (known.selectors.length && !known.selectors.some((selector) => /^\[data-(?:qa|testid|movcues-target)="[a-z][a-z-]{0,29}"\]$/i.test(selector) && element.matches(selector))) continue;
          if (observations.has(known.id)) {
            observations.set(known.id, null);
            continue;
          }
          const genericState = ["navigation", "heading", "table", "form", "note", "option", "menu", "dialog"].includes(facts.role);
          observations.set(known.id, {
            id: known.id,
            ...genericState ? {} : { enabled: !facts.disabled },
            ...facts.expanded !== void 0 && ["menu", "menuitem", "button", "combobox", "textbox", "tab", "link"].includes(facts.role) && { expanded: facts.expanded },
            ...["textbox", "combobox", "checkbox", "radio"].includes(facts.role) && { required: facts.required }
          });
        }
      }, signal);
      if (!complete || signal.aborted || startPath !== location.pathname) return null;
      const elements = [...observations.values()].filter((value) => !!value).slice(0, 32);
      return { schemaVersion: 1, page: policy.page, revision: policy.revision, capturedAt: Date.now(), elements, ...structure.size && { structure: [...structure] } };
    }
  };
  window.__movcuesInterfaceReader__ = reader;
})();
//# sourceMappingURL=sdk-interface.js.map
