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
  const roles$1 = /* @__PURE__ */ new Set(["button", "link", "checkbox", "radio", "switch", "tab", "menuitem", "menuitemcheckbox", "menuitemradio"]);
  const containers = ["nav", "main", "aside", "header", "footer", "form", "fieldset", "section"];
  function composedParent(element) {
    if (element.assignedSlot) return element.assignedSlot;
    if (element.parentElement) return element.parentElement;
    const root = element.getRootNode();
    return "host" in root ? root.host : null;
  }
  const visibilityRules = 'dialog:not([open]),[hidden],[inert],[aria-hidden="true"],';
  const decorativeExclusions = excluded.replace(',[aria-hidden="true"]', "");
  const dataTable = 'table,[role="table"],[role="grid"],[role="treegrid"]';
  const structuralInputTypes = /* @__PURE__ */ new Set([...permittedInputs, "text", "search", "date", "time", "number", "url"]);
  function excludedHere(element, structure, own, includeHidden) {
    var _a;
    const rules = includeHidden ? excluded : excluded.replace(visibilityRules, "");
    if (sensitive.hasPrivacyMarker(element) || element.matches(rules)) return true;
    if (element.matches(dataTable) && (!structure || !own)) return true;
    if (!structure && element.matches("option,textarea,select")) return true;
    if (element.matches("input") && !(structure ? structuralInputTypes : permittedInputs).has(element.type)) return true;
    if (/\b(?:one-time-code|current-password|new-password|cc-[\w-]+|transaction-amount|email|tel[\w-]*)\b/i.test(element.getAttribute("autocomplete") ?? "")) return true;
    if (!includeHidden) return false;
    const style = (_a = element.ownerDocument.defaultView) == null ? void 0 : _a.getComputedStyle(element);
    return (style == null ? void 0 : style.display) === "none" || (style == null ? void 0 : style.visibility) === "hidden" || (style == null ? void 0 : style.visibility) === "collapse" || (style == null ? void 0 : style.contentVisibility) === "hidden" || (style == null ? void 0 : style.opacity) === "0";
  }
  function isStrictlyExcluded(element, structure = false, includeHidden = true) {
    const view = element.ownerDocument.defaultView;
    if (includeHidden && !element.isConnected || !view || view !== view.top) return true;
    const ancestors = [element];
    const visited = /* @__PURE__ */ new Set();
    while (ancestors.length) {
      const node = ancestors.pop();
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
  function normalizeStaticSemanticLabel(text) {
    const value = text == null ? void 0 : text.normalize("NFKC").replace(/\s+/g, " ").trim();
    return value && value.length <= 100 && !sensitiveText.test(value) ? value : void 0;
  }
  function approvedSemanticText(text, approvedLabels) {
    const value = normalizeStaticSemanticLabel(text);
    return value && approvedLabels.has(value) ? value : void 0;
  }
  function staticText(element) {
    let value = "";
    const pending = [element];
    let visited = 0;
    while (pending.length) {
      const node = pending.pop();
      if (++visited > 32) return void 0;
      if (node.nodeType === 3) {
        value += node.nodeValue ?? "";
        if (value.length > 200) return void 0;
        continue;
      }
      if (!(node instanceof Element)) continue;
      if ((node.matches("svg") || node !== element && node.matches('[aria-hidden="true"],img[alt=""]')) && !node.matches(decorativeExclusions) && !sensitive.hasPrivacyMarker(node)) continue;
      if (isStrictlyExcluded(node, true) || node.shadowRoot || node.matches("slot,input,textarea,select,option")) return void 0;
      for (let child = node.lastChild; child; child = child.previousSibling) {
        if (pending.length >= 32) return void 0;
        pending.push(child);
      }
    }
    return value;
  }
  function suggestInterfaceLabel(element) {
    const declared = element.getAttribute("data-movcues-name");
    if (declared !== null) return normalizeStaticSemanticLabel(declared);
    const references = element.getAttribute("aria-labelledby");
    if (references !== null) {
      if (references.length > 200) return void 0;
      const ids = references.trim().split(/\s+/);
      if (ids.length > 3) return void 0;
      const tree = element.getRootNode();
      const labels = ids.map((id) => {
        const target = tree.getElementById(id);
        return target && target !== element ? staticText(target) : void 0;
      });
      if (labels.some((label) => !label)) return void 0;
      return normalizeStaticSemanticLabel(labels.join(" "));
    }
    const explicit = element.getAttribute("aria-label");
    if (explicit !== null) return normalizeStaticSemanticLabel(explicit);
    const associated = element.labels;
    if (associated == null ? void 0 : associated.length) {
      if (associated.length !== 1) return void 0;
      const label = associated[0];
      if (label.contains(element)) {
        if (isStrictlyExcluded(label, true)) return void 0;
        const parts = [];
        if (label.childNodes.length > 16 || element.parentElement !== label) return void 0;
        for (const node of label.childNodes) {
          if (node === element) continue;
          const part = node instanceof Element ? staticText(node) : node.nodeType === 3 ? node.nodeValue : "";
          if (part === void 0) return void 0;
          parts.push(part ?? "");
        }
        return normalizeStaticSemanticLabel(parts.join(" "));
      }
      return normalizeStaticSemanticLabel(staticText(label));
    }
    if (element.matches('nav,form,dialog,table,[role="menu"],[role="dialog"],[role="listbox"],[role="navigation"],[role="table"],[role="grid"]')) return void 0;
    return normalizeStaticSemanticLabel(staticText(element));
  }
  function legacyLeafText(element) {
    if (isStrictlyExcluded(element) || element.shadowRoot || element.matches("slot,input") || element.childElementCount) return void 0;
    let value = "";
    for (const node of element.childNodes) {
      if (node.nodeType !== 3) continue;
      value += node.nodeValue ?? "";
      if (value.length > 200) return void 0;
    }
    return value;
  }
  function legacyLabel(element) {
    const references = element.getAttribute("aria-labelledby");
    if (references !== null) {
      if (references.length > 200) return void 0;
      const ids = references.trim().split(/\s+/);
      if (ids.length > 3) return void 0;
      const tree = element.getRootNode();
      const labels = ids.map((id) => {
        const target = tree.getElementById(id);
        return target ? legacyLeafText(target) : void 0;
      });
      return labels.every(Boolean) ? labels.join(" ") : void 0;
    }
    const explicit = element.getAttribute("aria-label");
    if (explicit !== null) return explicit;
    const associated = element.labels;
    return (associated == null ? void 0 : associated.length) ? associated.length === 1 ? legacyLeafText(associated[0]) : void 0 : legacyLeafText(element);
  }
  const interfaceRoles = /* @__PURE__ */ new Set([...roles$1, "navigation", "menu", "combobox", "textbox", "form", "dialog", "heading", "table", "note", "option"]);
  const structuralRole = (element, inputRole, computed) => {
    if (element.matches("textarea")) return "textbox";
    if (element.matches("select")) return "combobox";
    if (inputRole && !permittedInputs.has(inputRole)) return "textbox";
    if (element.matches(dataTable)) return "table";
    if (element.matches("h1,h2,h3,h4,h5,h6")) return "heading";
    if (element.matches("nav")) return "navigation";
    if (element.matches("form")) return "form";
    if (computed === "listbox") return "menu";
    if (computed === "menuitemcheckbox" || computed === "menuitemradio") return "menuitem";
    if (element.matches("dialog")) return element.hasAttribute("open") ? "dialog" : void 0;
    return computed;
  };
  function readStrictSemantics(element, approvedLabels, structure = false) {
    if (isStrictlyExcluded(element, structure)) return null;
    const computed = computeElementRole(element);
    const inputRole = (computed == null ? void 0 : computed.startsWith("input:")) ? computed.slice(6) : null;
    const baseRole = inputRole && ["submit", "reset", "button"].includes(inputRole) ? "button" : inputRole ?? computed;
    const role = structure ? structuralRole(element, inputRole, baseRole) : baseRole;
    if (!role || !(structure ? interfaceRoles : roles$1).has(role) || role === "link" && element.matches("a:not([href])")) return null;
    let container;
    for (let parent = composedParent(element); parent && !container; parent = composedParent(parent)) {
      container = containers.find((tag) => parent.localName === tag);
    }
    const label = approvedLabels.size ? approvedSemanticText(structure ? suggestInterfaceLabel(element) : legacyLabel(element), approvedLabels) : void 0;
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
  function isStaticSemanticToken(value) {
    return /^[a-z][a-z-]{0,29}$/i.test(value) && !sensitiveText.test(value);
  }
  function isApprovedSemanticAttribute(attribute, value, approvedValues) {
    return ["data-testid", "data-qa", "data-movcues-target"].includes(attribute) && isStaticSemanticToken(value) && approvedValues.has(value);
  }
  const attributes = ["data-movcues-target", "data-testid", "data-qa"];
  const trustedSelector = /^(?:\[(?:data-(?:qa|testid|movcues-target)|id|name)="[a-z][a-z-]{0,29}"\]|a\[href="(?:\.\/|\/)?[a-z][a-z-]{0,29}(?:\/[a-z][a-z-]{0,29})*\/?"\])$/i;
  function safeTargets(element, destination2) {
    const root = element.getRootNode();
    if (root !== document) return [];
    const marked = attributes.flatMap((attribute) => {
      const value = element.getAttribute(attribute);
      if (!value || !isApprovedSemanticAttribute(attribute, value, /* @__PURE__ */ new Set([value]))) return [];
      const selector = `[${attribute}="${value}"]`;
      const matches = document.querySelectorAll(selector);
      return matches.length === 1 && matches[0] === element ? [selector] : [];
    });
    if (marked.length) return marked;
    const native = ["id", "name"].flatMap((attribute) => {
      const value = element.getAttribute(attribute);
      if (!value || !isStaticSemanticToken(value)) return [];
      return [`[${attribute}="${value}"]`];
    });
    if (destination2 && element instanceof HTMLAnchorElement) {
      const href = element.getAttribute("href");
      if (href) native.push(`a[href="${href}"]`);
    }
    return native.filter((selector) => {
      if (selector.length > 58 || !trustedSelector.test(selector)) return false;
      const matches = document.querySelectorAll(selector);
      return matches.length === 1 && matches[0] === element;
    });
  }
  const roles = /* @__PURE__ */ new Set(["link", "button", "textbox", "combobox", "checkbox", "radio", "tab", "option", "heading"]);
  const tags = /* @__PURE__ */ new Set(["a", "button", "input", "textarea", "select", "div", "span", "li", "h1", "h2", "h3", "h4", "h5", "h6"]);
  const types = /* @__PURE__ */ new Set(["text", "search", "number", "checkbox", "radio", "button", "submit", "reset"]);
  const route = /^\/(?:[a-z0-9_][a-z0-9_-]{0,79}(?:\/[a-z0-9_][a-z0-9_-]{0,79})*)?$/i;
  const privateRoute = /(?:^|[/-])(?:auth|password|token|secret|credential|otp|session|security|billing|payment|logout|delete|remove|destroy|publish|deploy|send|transfer|purchase|checkout|reset|disable|revoke|invite)(?=$|[/-])/i;
  function destination(element) {
    if (!(element instanceof HTMLAnchorElement) || element.hasAttribute("download") || element.target && element.target !== "_self" || document.querySelector("base[target]") && !element.target) return;
    try {
      const url = new URL(element.href);
      const path = url.pathname.replace(/\/$/, "") || "/";
      return url.origin === location.origin && !url.search && !url.hash && !url.username && !url.password && route.test(path) && !privateRoute.test(path) ? path : void 0;
    } catch {
      return;
    }
  }
  function ownerForm(element) {
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement || element instanceof HTMLButtonElement) return element.form;
    const form = element.closest("form");
    if (form) return form;
    const popup = element.closest('[role="listbox"]');
    if (!(popup == null ? void 0 : popup.id)) return null;
    const owners = Array.from(document.querySelectorAll("[aria-controls]")).filter((item) => item.getAttribute("aria-controls") === popup.id);
    return owners.length === 1 ? owners[0].closest("form") : null;
  }
  function describe(element, id, label = suggestInterfaceLabel(element)) {
    var _a;
    if (!label || element.getRootNode() !== document) return;
    const facts = readStrictSemantics(element, /* @__PURE__ */ new Set([label]), true);
    if (!facts || !roles.has(facts.role) || facts.label !== label) return;
    const rect = element.getBoundingClientRect(), style = getComputedStyle(element);
    if (!rect.width || !rect.height || style.visibility !== "visible" || style.display === "none" || style.opacity === "0") return;
    const form = ownerForm(element);
    const tag = tags.has(element.localName) ? element.localName : "other";
    const inputType = element instanceof HTMLInputElement || element instanceof HTMLButtonElement ? types.has(element.type) ? element.type : "other" : void 0;
    const submit = element instanceof HTMLButtonElement && element.type !== "button" || element instanceof HTMLInputElement && ["submit", "reset", "image"].includes(element.type);
    const autosave = !!element.closest('[data-autosave],[data-auto-save],[aria-label*="autosave" i],[aria-label*="auto-save" i]') || !!(form == null ? void 0 : form.matches('[data-autosave],[data-auto-save],[aria-label*="autosave" i],[aria-label*="auto-save" i]')) || /\bauto[- ]?sav/i.test(label);
    const explicitSubmit = form && Array.from(form.elements).some((control) => control instanceof HTMLButtonElement && control.type === "submit" || control instanceof HTMLInputElement && control.type === "submit");
    const kind = form ? explicitSubmit && !autosave ? "draft" : "unknown" : "none";
    const parent = element.closest('fieldset,[role="group"],[role="dialog"],dialog,[role="listbox"]');
    const parentLabel = parent && parent !== element ? normalizeStaticSemanticLabel(parent.getAttribute("aria-label") ?? (parent.localName === "fieldset" ? (_a = parent.querySelector("legend")) == null ? void 0 : _a.textContent : void 0)) : void 0;
    const to = destination(element);
    const selectors = safeTargets(element, to).slice(0, 3);
    const selected = element.getAttribute("aria-selected");
    const options = element instanceof HTMLSelectElement && !element.multiple ? Array.from(element.options).filter((option) => !option.disabled && !option.closest("optgroup[disabled]")).map((option) => normalizeStaticSemanticLabel(option.label || option.textContent)).filter((x) => !!x).slice(0, 25) : void 0;
    return {
      id,
      label,
      role: facts.role,
      selectors,
      container: facts.container,
      ...parentLabel && { parentLabel },
      tag,
      ...inputType && { inputType },
      enabled: !facts.disabled && !element.closest('[aria-busy="true"]') && !(element instanceof HTMLInputElement && element.readOnly) && !(element instanceof HTMLTextAreaElement && element.readOnly),
      form: kind,
      submit,
      autosave,
      ...to && { destination: to },
      ...facts.expanded !== void 0 && { expanded: facts.expanded },
      ...selected === "true" || selected === "false" ? { selected: selected === "true" } : {},
      ...options && { options }
    };
  }
  const semanticIdentity = (target) => JSON.stringify([target.label, target.role, target.container, target.parentLabel, target.tag, target.inputType, target.destination]);
  const identity = (target) => JSON.stringify([semanticIdentity(target), target.selectors, target.form, target.submit, target.autosave]);
  let previous, observer, dirty = true, cleanup;
  const invalidate = () => {
    dirty = true;
  };
  function stopObserving() {
    observer == null ? void 0 : observer.disconnect();
    observer = void 0;
    previous = void 0;
    dirty = true;
    for (const event of ["resize", "scroll", "input", "change", "focusin", "focusout", "transitionend", "animationend", "load"]) window.removeEventListener(event, invalidate, true);
  }
  function monitor() {
    if (!observer) {
      observer = new MutationObserver(invalidate);
      observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true });
      for (const event of ["resize", "scroll", "input", "change", "focusin", "focusout", "transitionend", "animationend", "load"]) window.addEventListener(event, invalidate, true);
    }
    clearTimeout(cleanup);
    cleanup = setTimeout(stopObserving, 5e3);
    if (observer.takeRecords().length) dirty = true;
  }
  function rank(entry, terms) {
    const text = [entry.label, entry.parentLabel, entry.destination].join(" ").toLowerCase();
    return terms.reduce((score, term) => score + (text.includes(term) ? 4 : 0), 0) + (entry.container === "form" ? 2 : 0) + (entry.role === "link" ? 1 : 0);
  }
  function captureLive(policy, signal, walk) {
    var _a;
    const initial = location.pathname;
    const terms = (policy.focusTerms ?? []).slice(0, 16).map((term) => term.toLowerCase());
    const key = JSON.stringify([location.href, policy.page, policy.revision, terms, innerWidth, innerHeight]);
    const base = previous && previous.key === key && previous.ticket === policy.liveBase ? previous : void 0;
    if (policy.liveObservationId) monitor();
    else stopObserving();
    let snapshot;
    if (base && !dirty && base.snapshot.complete && performance.now() - base.at < 500 && !((_a = document.getAnimations) == null ? void 0 : _a.call(document).some((animation) => animation.playState === "running"))) {
      snapshot = { ...base.snapshot, capturedAt: Date.now() };
    } else {
      const entries = [];
      const complete = walk((element) => {
        const facts = describe(element, "c" + entries.length);
        if (facts) entries.push(facts);
      }, signal);
      if (signal.aborted || initial !== location.pathname) return null;
      const counts = /* @__PURE__ */ new Map();
      for (const entry of entries) counts.set(semanticIdentity(entry), (counts.get(semanticIdentity(entry)) ?? 0) + 1);
      const eligible = entries.filter((entry) => counts.get(semanticIdentity(entry)) === 1);
      if (terms.length) eligible.sort((a, b) => rank(b, terms) - rank(a, terms));
      const controls = [];
      let bytes = 0;
      const encoder = new TextEncoder();
      for (const entry of eligible.slice(0, 72)) {
        const control = { ...entry, id: "c" + controls.length };
        const size = encoder.encode(JSON.stringify(control)).length;
        if (bytes + size > 25e3) continue;
        bytes += size;
        controls.push(control);
      }
      snapshot = { schemaVersion: 1, page: policy.page, revision: policy.revision, capturedAt: Date.now(), elements: [], live: true, complete, controls };
      dirty = !!(observer == null ? void 0 : observer.takeRecords().length);
    }
    if (signal.aborted || initial !== location.pathname) return null;
    if (policy.liveObservationId) {
      previous = { snapshot, ticket: policy.liveObservationId, key, at: (base == null ? void 0 : base.snapshot.controls) === snapshot.controls ? base.at : performance.now() };
      if ((base == null ? void 0 : base.snapshot.complete) && snapshot.complete) {
        const old = new Map(base.snapshot.controls.map((control) => [control.id, JSON.stringify(control)]));
        const ids = new Set(snapshot.controls.map((control) => control.id));
        const changed = snapshot.controls.filter((control) => old.get(control.id) !== JSON.stringify(control));
        const removed = base.snapshot.controls.filter((control) => !ids.has(control.id)).map((control) => control.id);
        const delta = { ...snapshot, base: base.ticket, removed, controls: changed };
        if (JSON.stringify(delta).length < JSON.stringify(snapshot).length) return delta;
      }
    }
    return snapshot;
  }
  function resolveLive(target, signal, walk, requireState = true) {
    if (signal.aborted) return null;
    const matches = [];
    const expected = identity(target);
    let semanticMatches = 0;
    const complete = walk((element) => {
      const label = suggestInterfaceLabel(element);
      if (label !== target.label) return;
      const facts = describe(element, target.id, label);
      if (facts && semanticIdentity(facts) === semanticIdentity(target)) semanticMatches++;
      if (facts && facts.enabled && identity(facts) === expected && (!requireState || facts.expanded === target.expanded && facts.selected === target.selected && JSON.stringify(facts.options) === JSON.stringify(target.options))) matches.push(element);
    }, signal);
    return complete && semanticMatches === 1 && matches.length === 1 ? matches[0] : null;
  }
  function positionFrame(render) {
    let frame = 0;
    return {
      request() {
        if (!frame) frame = requestAnimationFrame(() => {
          frame = 0;
          render();
        });
      },
      cancel() {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
      }
    };
  }
  const clampPosition = (value, min, max) => Math.max(min, Math.min(value, max));
  const PANEL_NAMES = ["top", "right", "bottom", "left"];
  function setRect(element, left, top, width, height) {
    element.style.left = `${left}px`;
    element.style.top = `${top}px`;
    element.style.width = `${width}px`;
    element.style.height = `${height}px`;
  }
  function positionSpotlight(panels, rect) {
    const viewportWidth = Math.max(0, innerWidth);
    const viewportHeight = Math.max(0, innerHeight);
    const left = clampPosition(rect.left, 0, viewportWidth);
    const right = clampPosition(rect.right, 0, viewportWidth);
    const top = clampPosition(rect.top, 0, viewportHeight);
    const bottom = clampPosition(rect.bottom, 0, viewportHeight);
    const middleHeight = Math.max(0, bottom - top);
    setRect(panels[0], 0, 0, viewportWidth, top);
    setRect(panels[1], right, top, Math.max(0, viewportWidth - right), middleHeight);
    setRect(panels[2], 0, bottom, viewportWidth, Math.max(0, viewportHeight - bottom));
    setRect(panels[3], 0, top, left, middleHeight);
  }
  function mountArrowCursor(color) {
    const cursor = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='22' height='22' viewBox='0 0 22 22'%3E%3Cpath d='M2 2l17 7-7 3-3 7Z' fill='%23${color.slice(1)}' stroke='white' stroke-width='2' stroke-linejoin='round'/%3E%3C/svg%3E") 2 2`;
    const native = ':is(input,textarea,select,[contenteditable]:not([contenteditable="false"]),[draggable="true"],:disabled,[aria-disabled="true"],[aria-busy="true"],[data-private],[data-movcues-private],[data-movcues-no-capture])';
    const style = document.createElement("style");
    style.dataset.movcuesGuidanceCursor = "";
    style.textContent = `html{cursor:${cursor},auto}
    :is(a[href],button,[role="button"],[role="link"]):not(:where(${native},${native} *)){cursor:${cursor},pointer}
    :where(${native}){cursor:auto}`;
    document.head.append(style);
    return style;
  }
  function contains(target, element) {
    for (let node = element; node; node = composedParent(node)) if (node === target) return true;
    return false;
  }
  function reachable(element, rect) {
    var _a, _b;
    const left = Math.max(0, rect.left);
    const right = Math.min(innerWidth, rect.right);
    const top = Math.max(0, rect.top);
    const bottom = Math.min(innerHeight, rect.bottom);
    if (right - left < Math.min(rect.width, 24) || bottom - top < Math.min(rect.height, 24)) return false;
    const x = (left + right) / 2;
    const y = (top + bottom) / 2;
    let hit = document.elementFromPoint(x, y);
    while (hit == null ? void 0 : hit.shadowRoot) {
      const child = (_b = (_a = hit.shadowRoot).elementFromPoint) == null ? void 0 : _b.call(_a, x, y);
      if (!child || child === hit) break;
      hit = child;
    }
    return contains(element, hit);
  }
  function presentGuidance(element, options, signal, validate, onEnd) {
    var _a, _b;
    const settings = options.preferences;
    const legacy = !settings;
    const initial = element.getBoundingClientRect();
    if (signal.aborted || !initial.width || !initial.height || !document.body) return false;
    const { appearance, theme } = options;
    const brand = (theme == null ? void 0 : theme.colors.primary) ?? appearance.brandColor;
    const color = /^#[0-9a-f]{6}$/i.test(brand) ? brand : "#2563eb";
    const listeners = new AbortController();
    const events = { passive: true, signal: listeners.signal };
    const host = document.createElement("div");
    host.dataset.movcuesGuidance = "";
    host.dataset.movcuesTargetHighlight = "";
    host.dataset.private = "";
    host.dataset.movcuesNoCapture = "";
    host.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147480999;pointer-events:none";
    const root = host.attachShadow({ mode: "open" });
    const panels = (settings == null ? void 0 : settings.backdrop.enabled) ? PANEL_NAMES.map((name) => {
      const panel = document.createElement("div");
      panel.dataset.movcuesTargetBackdrop = name;
      const opacity = settings.backdrop.opacity;
      panel.style.cssText = `position:fixed;background:rgba(0,0,0,${Number.isFinite(opacity) ? clampPosition(opacity, 0, 0.75) : 0.4});pointer-events:none`;
      root.append(panel);
      return panel;
    }) : [];
    const outline = document.createElement("div");
    if (((settings == null ? void 0 : settings.outline) ?? true) || (!options.mountFollower || (settings == null ? void 0 : settings.mode) === "highlight") && !panels.length) {
      outline.style.cssText = `position:fixed;pointer-events:none;border-radius:4px;outline:2px solid ${color};outline-offset:4px`;
      root.append(outline);
    }
    const mountFollower = settings && settings.mode !== "highlight" ? options.mountFollower : void 0;
    const media = typeof matchMedia === "function" ? matchMedia("(any-hover: hover) and (any-pointer: fine)") : void 0;
    let follower;
    let cursorStyle;
    let target = initial;
    let visible = true;
    let drawn;
    let waiting = false;
    let scrollTimeout = 0;
    const frame = positionFrame(update);
    function stop() {
      if (listeners.signal.aborted) return;
      listeners.abort();
      observer2 == null ? void 0 : observer2.disconnect();
      follower == null ? void 0 : follower.destroy();
      cursorStyle == null ? void 0 : cursorStyle.remove();
      frame.cancel();
      clearTimeout(scrollTimeout);
      clearInterval(timer);
      signal.removeEventListener("abort", stop);
      host.remove();
    }
    function finish(reason) {
      stop();
      onEnd(reason);
    }
    function update() {
      if (!element.isConnected) {
        finish("missing");
        return;
      }
      target = element.getBoundingClientRect();
      if (!target.width || !target.height) {
        finish("missing");
        return;
      }
      visible = legacy || reachable(element, target);
      if (waiting) {
        if (visible) settleScroll();
        return;
      }
      drawTarget();
      follower == null ? void 0 : follower.setTarget(target);
    }
    function drawTarget() {
      if ((drawn == null ? void 0 : drawn.visible) === visible && drawn.width === innerWidth && drawn.height === innerHeight && drawn.rect.x === target.x && drawn.rect.y === target.y && drawn.rect.width === target.width && drawn.rect.height === target.height) return;
      drawn = { rect: target, visible, width: innerWidth, height: innerHeight };
      if (outline.isConnected) {
        outline.style.visibility = visible ? "" : "hidden";
        setRect(outline, target.left, target.top, target.width, target.height);
      }
      for (const panel of panels) panel.style.visibility = visible ? "" : "hidden";
      if (visible && panels.length) positionSpotlight(panels, target);
    }
    function settleScroll() {
      if (!validate()) {
        finish("missing");
        return;
      }
      clearTimeout(scrollTimeout);
      waiting = false;
      show();
    }
    function show() {
      host.style.visibility = "";
      if (mountFollower && !follower) {
        follower = mountFollower(root, options.cursorDesign, {
          label: appearance.name,
          instruction: options.instruction || `Select “${options.label}”.`,
          target,
          trackPointer: false
        });
        if ((settings == null ? void 0 : settings.mode) === "cursor_follow" && (media == null ? void 0 : media.matches)) setPointerTracking(true);
      }
      drawTarget();
    }
    function setPointerTracking(enabled) {
      if (!follower || enabled === Boolean(cursorStyle)) return;
      follower.setTracking(enabled);
      if (enabled) cursorStyle = mountArrowCursor(color);
      else {
        cursorStyle == null ? void 0 : cursorStyle.remove();
        cursorStyle = void 0;
      }
    }
    const markGeometry = () => frame.request();
    const observer2 = typeof ResizeObserver !== "undefined" ? new ResizeObserver(markGeometry) : void 0;
    observer2 == null ? void 0 : observer2.observe(element);
    window.addEventListener("scroll", markGeometry, { ...events, capture: true });
    window.addEventListener("resize", markGeometry, events);
    (_a = window.visualViewport) == null ? void 0 : _a.addEventListener("resize", markGeometry, events);
    (_b = window.visualViewport) == null ? void 0 : _b.addEventListener("scroll", markGeometry, events);
    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape") finish("dismissed");
      else if (event.key === "Tab") setPointerTracking(false);
    }, events);
    if ((settings == null ? void 0 : settings.mode) === "cursor_follow") {
      media == null ? void 0 : media.addEventListener("change", () => setPointerTracking(media.matches), events);
      window.addEventListener("pointerdown", (event) => {
        if (event.pointerType === "touch") setPointerTracking(false);
      }, events);
      window.addEventListener("pointerover", (event) => {
        if (event.pointerType !== "touch" && (media == null ? void 0 : media.matches)) setPointerTracking(true);
      }, events);
    }
    if (options.dismissOnTargetClick || options.onTargetClick) window.addEventListener("click", (event) => {
      if (!event.isTrusted || !event.composedPath().includes(element)) return;
      if (options.onTargetClick && validate()) options.onTargetClick(element, event);
      if (options.dismissOnTargetClick) finish("dismissed");
    }, { ...events, capture: true });
    if (options.onTargetChange) for (const eventName of ["input", "change"]) window.addEventListener(eventName, (event) => {
      var _a2;
      if (event.isTrusted && event.composedPath().includes(element) && validate()) (_a2 = options.onTargetChange) == null ? void 0 : _a2.call(options, element);
    }, { ...events, capture: true });
    const timer = window.setInterval(() => {
      if (!validate()) finish("missing");
      else markGeometry();
    }, 500);
    signal.addEventListener("abort", stop, { once: true });
    visible = legacy ? initial.bottom > 0 && initial.top < innerHeight && initial.right > 0 && initial.left < innerWidth : reachable(element, initial);
    const shouldScroll = !visible && ((settings == null ? void 0 : settings.autoScroll) ?? true) && typeof element.scrollIntoView === "function";
    if (shouldScroll) {
      const reduced = legacy || (theme == null ? void 0 : theme.motion) === "off" || typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
      waiting = !reduced;
      element.scrollIntoView({ block: "center", inline: "nearest", behavior: reduced ? "instant" : "smooth" });
      target = element.getBoundingClientRect();
      visible = legacy || reachable(element, target);
      if (waiting) {
        const interrupt = () => {
          if (waiting) settleScroll();
        };
        window.addEventListener("wheel", interrupt, { ...events, once: true });
        window.addEventListener("touchstart", interrupt, { ...events, once: true });
        scrollTimeout = window.setTimeout(() => {
          if (waiting) settleScroll();
        }, 650);
      } else if (!validate()) {
        stop();
        return false;
      }
    }
    if (waiting) host.style.visibility = "hidden";
    document.body.append(host);
    if (!waiting) show();
    return true;
  }
  const guidanceConflict = "[data-movcues-experience-root],[data-movcues-editor]";
  function resolveHighlightTarget(target, signal, walkInterface2) {
    if (signal.aborted || target.selectors.some((selector) => !trustedSelector.test(selector))) return null;
    const names = /* @__PURE__ */ new Set([target.label]);
    const parents = new Set(target.parentLabel ? [target.parentLabel] : []);
    function matches(element) {
      var _a, _b;
      if (target.discovered && !target.ordinary && (element.getAttribute("data-movcues-readable") !== "true" || !element.hasAttribute("data-movcues-name"))) return false;
      const facts = readStrictSemantics(element, names, true);
      if (!facts || facts.disabled || facts.role !== target.role || (target.ordinary ? ((_a = suggestInterfaceLabel(element)) == null ? void 0 : _a.toLowerCase()) !== target.label.toLowerCase() || element.matches('input[type="submit"],button[type="submit"],form button:not([type])') : facts.label !== target.label) || target.container && target.container !== facts.container) return false;
      if (target.destination) {
        if (!(element instanceof HTMLAnchorElement)) return false;
        const url = new URL(element.href);
        if (url.origin !== location.origin || url.search || url.hash || (url.pathname.replace(/\/$/, "") || "/") !== target.destination) return false;
      }
      if (!parents.size) return true;
      for (let parent = composedParent(element); parent; parent = composedParent(parent)) {
        if (((_b = readStrictSemantics(parent, parents, true)) == null ? void 0 : _b.label) === target.parentLabel) return true;
      }
      return false;
    }
    const exact = /* @__PURE__ */ new Set();
    for (const selector of target.selectors) {
      const elements = document.querySelectorAll(selector);
      if (elements.length > 1 || elements.length === 1 && !matches(elements[0])) return null;
      if (elements.length === 1) exact.add(elements[0]);
    }
    if (exact.size) return exact.size === 1 ? [...exact][0] : null;
    if (target.discovered && !target.ordinary) return null;
    const matchesByMeaning = [];
    const complete = walkInterface2((element) => {
      if (matchesByMeaning.length < 2 && matches(element)) matchesByMeaning.push(element);
    }, signal);
    return complete && matchesByMeaning.length === 1 ? matchesByMeaning[0] : null;
  }
  function showInterfaceHighlight(target, color, signal, onEnd, walkInterface2, presentation) {
    if (document.querySelector(guidanceConflict)) return false;
    const element = resolveHighlightTarget(target, signal, walkInterface2);
    if (!element) return false;
    return presentGuidance(element, {
      appearance: { name: "Geo Agent", brandColor: color, theme: "system" },
      label: target.label,
      ...presentation
    }, signal, () => element.isConnected && !document.querySelector(guidanceConflict) && resolveHighlightTarget(target, signal, walkInterface2) === element, onEnd);
  }
  function coarsePosition(element) {
    const rect = element.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0 || rect.right <= 0 || rect.bottom <= 0 || rect.top >= window.innerHeight || rect.left >= window.innerWidth) return void 0;
    if (element.closest('dialog,[role="dialog"]')) return "dialog";
    if (element.closest('aside,[role="complementary"]')) return "sidebar";
    if (element.closest("footer")) return "footer";
    if (rect.top > window.innerHeight / 3) return "center";
    const x = (rect.left + rect.right) / 2 / window.innerWidth;
    return x < 1 / 3 ? "top-left" : x > 2 / 3 ? "top-right" : "top-center";
  }
  const candidate = "a[href],nav,button,input,textarea,select,form,dialog,table,h1,h2,h3,h4,h5,h6,[role]";
  const boundary = 'iframe,script,style,template,table,[role="table"],[role="grid"],[role="treegrid"],[data-private],[data-ignore],[data-analytics-ignore],[data-movcues-private],[data-movcues-no-capture],[data-movcues-editor],[data-movcues-geo-agent],[data-movcues-experience],[data-movcues-checklist],[hidden],[inert],[aria-hidden="true"]';
  const MAX_NODES = 1400;
  const MAX_TIME_MS = 70;
  function matchesScreenPage(pattern, pathname) {
    const parts = (route2) => route2 === "/" ? [] : route2.replace(/\/$/, "").slice(1).split("/");
    const expected = parts(pattern);
    const current = parts(pathname);
    return pathname.startsWith("/") && expected.length === current.length && expected.every((segment, i) => segment.startsWith(":") ? /^[a-z\d][a-z\d_.~-]{0,79}$/i.test(current[i]) && current[i] !== "." && current[i] !== ".." : segment === current[i]);
  }
  function* interfaceNodes(root = document) {
    var _a;
    const queue = root.firstElementChild ? [root.firstElementChild] : [];
    while (queue.length) {
      const element = queue.pop();
      if (element.nextElementSibling) queue.push(element.nextElementSibling);
      yield element;
      if (element.matches(boundary) || element.localName === "slot" && element.assignedNodes().length) continue;
      if (element.firstElementChild) queue.push(element.firstElementChild);
      if ((_a = element.shadowRoot) == null ? void 0 : _a.firstElementChild) queue.push(element.shadowRoot.firstElementChild);
    }
  }
  function isInterfaceCandidate(element) {
    return element.matches(candidate);
  }
  function walkInterface(visit, signal, root = document, start = performance.now()) {
    let count = 0;
    for (const element of interfaceNodes(root)) {
      if (++count > MAX_NODES || performance.now() - start >= MAX_TIME_MS || signal.aborted) return false;
      if (isInterfaceCandidate(element)) visit(element);
    }
    return !signal.aborted;
  }
  function walkLiveInterface(visit, signal) {
    const start = performance.now();
    const candidates = document.querySelectorAll(candidate);
    if (candidates.length > MAX_NODES) return false;
    for (const element of candidates) {
      if (signal.aborted || performance.now() - start >= MAX_TIME_MS) return false;
      if (!element.closest(boundary)) visit(element);
    }
    return !signal.aborted;
  }
  function selectedState(element, role) {
    if (!["option", "tab"].includes(role)) return;
    const value = element.getAttribute("aria-selected");
    if (value === "true" || value === "false") return value === "true";
    if (role === "option" && element instanceof HTMLOptionElement) return element.selected;
  }
  function matchesReviewedValue(element, expected) {
    if (element instanceof HTMLSelectElement) return !element.multiple && !element.disabled && element.value === expected && element.selectedOptions.length === 1 && !element.selectedOptions[0].disabled && !element.selectedOptions[0].closest("optgroup[disabled]");
    return element instanceof HTMLInputElement && ["number", "text", "search"].includes(element.type) && !element.matches(":disabled") && !element.readOnly && element.value === expected && element.validity.valid;
  }
  const reader = {
    resolveLiveTarget(target, signal, requireState = true) {
      return resolveLive(target, signal, walkLiveInterface, requireState);
    },
    resolveExecutionTarget(target, signal) {
      return target.selectors.length && !target.discovered ? resolveHighlightTarget(target, signal, () => false) : null;
    },
    matchesTransition(transition, signal) {
      const element = resolveHighlightTarget(transition.target, signal, walkInterface);
      return !!element && !!coarsePosition(element) && (!transition.selected || selectedState(element, transition.target.role) === true) && (!transition.expanded || element.getAttribute("aria-expanded") === "true") && (transition.expectedValue === void 0 || matchesReviewedValue(element, transition.expectedValue));
    },
    highlight(target, color, signal, onEnd, presentation) {
      return showInterfaceHighlight(target, color, signal, onEnd, walkInterface, presentation);
    },
    capture(policy, signal) {
      const startPath = location.pathname;
      if (!matchesScreenPage(policy.page, startPath) || signal.aborted) return null;
      if (policy.live) return captureLive(policy, signal, walkLiveInterface);
      const approved = new Set(policy.elements.map((element) => element.label));
      const allowed = /* @__PURE__ */ new Map();
      for (const element of policy.elements) {
        const key = `${element.role}
${element.label}`;
        allowed.set(key, [...allowed.get(key) ?? [], element]);
      }
      const structure = /* @__PURE__ */ new Set();
      const discovered = [];
      const discoveryRoles = /* @__PURE__ */ new Set(["button", "link", "tab", "menuitem", "combobox", "textbox", "checkbox", "radio", "switch", "option"]);
      const ordinary = /* @__PURE__ */ new Map();
      const ordinaryLabels = new Map((policy.ordinaryLabels ?? []).map((label) => [label.toLowerCase(), label]));
      const observations = /* @__PURE__ */ new Map();
      const resolved = /* @__PURE__ */ new Map();
      const directlyFound = /* @__PURE__ */ new Set();
      const ambiguous = /* @__PURE__ */ new Set();
      const start = performance.now();
      for (const known of policy.elements) {
        if (signal.aborted || performance.now() - start >= 20) break;
        for (const selector of known.selectors) {
          if (!trustedSelector.test(selector)) continue;
          const matches = document.querySelectorAll(selector);
          if (matches.length > 1 || matches.length && resolved.has(known.id) && resolved.get(known.id) !== matches[0]) {
            ambiguous.add(known.id);
          } else if (matches.length === 1) {
            resolved.set(known.id, matches[0]);
            directlyFound.add(matches[0]);
          }
        }
      }
      function visit(element) {
        var _a;
        const facts = readStrictSemantics(element, approved, true);
        if (!facts) return;
        if (policy.mode === "live" && ["navigation", "dialog", "menu", "form", "table"].includes(facts.role)) {
          for (let scope = element; scope; scope = composedParent(scope)) {
            if (scope.getAttribute("data-movcues-readable") !== "true") continue;
            structure.add(facts.role);
            break;
          }
        }
        if (policy.mode === "live" && policy.discovery && discovered.length < 12 && discoveryRoles.has(facts.role) && element.getAttribute("data-movcues-readable") === "true" && !facts.disabled && !directlyFound.has(element)) {
          const label = normalizeStaticSemanticLabel(element.getAttribute("data-movcues-name"));
          const selector = `[data-movcues-target="${element.getAttribute("data-movcues-target")}"]`;
          if (label && label.length <= 64 && trustedSelector.test(selector) && element.hasAttribute("data-movcues-target") && document.querySelectorAll(selector).length === 1 && document.querySelector(selector) === element && !policy.elements.some((known) => known.selectors.includes(selector) || known.label === label && known.role === facts.role) && coarsePosition(element)) {
            discovered.push({ label, selector, role: facts.role });
          }
        }
        if (policy.mode === "live" && policy.discovery && ordinaryLabels.size && ["button", "combobox", "option", "tab", "menuitem"].includes(facts.role) && !facts.disabled && !element.matches('input[type="submit"],button[type="submit"],form button:not([type])') && !directlyFound.has(element)) {
          const name = suggestInterfaceLabel(element);
          const label = name && ordinaryLabels.get(name.toLowerCase());
          if (label && !policy.elements.some((known) => known.label.toLowerCase() === label.toLowerCase() && known.role === facts.role) && !((_a = policy.excluded) == null ? void 0 : _a.some((known) => known.label.toLowerCase() === label.toLowerCase() && known.role === facts.role || known.selectors.some((selector) => trustedSelector.test(selector) && !!element.closest(selector)))) && coarsePosition(element)) {
            const key = facts.role + "\n" + label;
            if (ordinary.has(key)) ordinary.set(key, null);
            else ordinary.set(key, {
              label,
              role: facts.role,
              ordinary: true,
              container: facts.container,
              selected: selectedState(element, facts.role),
              expanded: facts.expanded
            });
          }
        }
        if (!facts.label) return;
        const position = coarsePosition(element);
        if (!position) return;
        const matches = allowed.get(`${facts.role}
${facts.label}`) ?? [];
        for (const known of matches) {
          if (ambiguous.has(known.id)) continue;
          if (known.container && known.container !== facts.container) continue;
          if (known.selectors.length && resolved.get(known.id) !== element) continue;
          if (observations.has(known.id)) {
            observations.set(known.id, null);
            continue;
          }
          const genericState = ["navigation", "heading", "table", "form", "note", "option", "menu", "dialog"].includes(facts.role);
          const selected = selectedState(element, facts.role);
          observations.set(known.id, {
            id: known.id,
            position,
            ...selected !== void 0 && { selected },
            ...genericState ? {} : { enabled: !facts.disabled },
            ...known.expectedValue !== void 0 && { valueMatched: matchesReviewedValue(element, known.expectedValue) },
            ...facts.expanded !== void 0 && ["menu", "menuitem", "button", "combobox", "textbox", "tab", "link"].includes(facts.role) && { expanded: facts.expanded },
            ...["textbox", "combobox", "checkbox", "radio"].includes(facts.role) && { required: facts.required }
          });
        }
      }
      for (const element of directlyFound) {
        if (signal.aborted || performance.now() - start >= 40) break;
        visit(element);
      }
      const complete = walkInterface((element) => {
        if (!directlyFound.has(element)) visit(element);
      }, signal, document, start);
      if (signal.aborted || startPath !== location.pathname) return null;
      if (complete) for (const item of ordinary.values()) {
        if (item && discovered.length < 12 && !discovered.some((marked) => marked.label.toLowerCase() === item.label.toLowerCase() && marked.role === item.role)) discovered.push(item);
      }
      const elements = [...observations.values()].filter((value) => !!value && (complete || resolved.has(value.id))).slice(0, 32);
      if (!complete && !elements.length && !structure.size && !discovered.length) return null;
      return {
        schemaVersion: 1,
        page: policy.page,
        revision: policy.revision,
        capturedAt: Date.now(),
        elements,
        ...discovered.length && { discovered },
        ...!complete && { complete: false },
        ...structure.size && { structure: [...structure] }
      };
    }
  };
  window.__movcuesInterfaceReader__ = reader;
})();
//# sourceMappingURL=sdk-interface.js.map
