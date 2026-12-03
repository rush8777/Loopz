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
  const visibilityRules = 'dialog:not([open]),[hidden],[inert],[aria-hidden="true"],';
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
      if (node.matches("svg") && !node.matches(excluded.replace(',[aria-hidden="true"]', "")) && !sensitive.hasPrivacyMarker(node)) continue;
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
  const interfaceRoles = /* @__PURE__ */ new Set([...roles, "navigation", "menu", "combobox", "textbox", "form", "dialog", "heading", "table", "note", "option"]);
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
    if (!role || !(structure ? interfaceRoles : roles).has(role) || role === "link" && element.matches("a:not([href])")) return null;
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
  class FloatingPosition {
    constructor(card, onResize) {
      this.card = card;
      this.width = 0;
      this.height = 0;
      this.transform = "";
      this.measure();
      if (typeof ResizeObserver !== "undefined") {
        this.observer = new ResizeObserver(onResize);
        this.observer.observe(card);
      }
    }
    measure() {
      this.width = this.card.offsetWidth;
      this.height = this.card.offsetHeight;
    }
    move(x, y) {
      const transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0)`;
      if (this.transform === transform) return;
      this.transform = transform;
      this.card.style.transform = transform;
    }
    destroy() {
      var _a;
      (_a = this.observer) == null ? void 0 : _a.disconnect();
    }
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
  const special = 'input,textarea,select,[contenteditable]:not([contenteditable="false"]),[draggable="true"],:disabled,[aria-disabled="true"],[aria-busy="true"],[data-movcues-private],[data-private],[data-movcues-no-capture]';
  const guidanceColor = (color) => /^#[0-9a-f]{6}$/i.test(color) ? color : "#2563eb";
  function guidanceCursor(color) {
    return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='22' height='22' viewBox='0 0 22 22'%3E%3Cpath d='M2 2l17 7-7 3-3 7Z' fill='%23${guidanceColor(color).slice(1)}' stroke='white' stroke-width='2' stroke-linejoin='round'/%3E%3C/svg%3E") 2 2`;
  }
  function manageGuidanceCursor(color, signal) {
    let restore;
    const reset = () => {
      restore == null ? void 0 : restore();
      restore = void 0;
    };
    const cursor = guidanceCursor(color);
    const apply = (element) => {
      reset();
      if (!(element instanceof HTMLElement || element instanceof SVGElement) || element.closest(special)) return;
      const current = getComputedStyle(element).cursor;
      if (!["auto", "default", "pointer"].includes(current)) return;
      const before = element.style.cursor;
      const priority = element.style.getPropertyPriority("cursor");
      element.style.cursor = `${cursor}, ${current}`;
      const applied = element.style.cursor;
      restore = () => {
        if (element.style.cursor !== applied || element.style.getPropertyPriority("cursor")) return;
        if (before) element.style.setProperty("cursor", before, priority);
        else element.style.removeProperty("cursor");
      };
    };
    window.addEventListener("pointerover", (event) => {
      if (!event.buttons && event.pointerType !== "touch") {
        const path = event.composedPath();
        if (path.some((node) => node instanceof Element && node.matches(special))) reset();
        else apply(path.find((node) => node instanceof Element));
      }
    }, { passive: true, signal });
    window.addEventListener("pointerout", (event) => {
      if (!event.relatedTarget) reset();
    }, { passive: true, signal });
    window.addEventListener("pointerdown", reset, { passive: true, signal });
    window.addEventListener("pointerup", (event) => {
      if (event.pointerType !== "touch") apply(document.elementFromPoint(event.clientX, event.clientY) ?? void 0);
    }, { passive: true, signal });
    signal.addEventListener("abort", reset, { once: true });
    return apply;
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
    var _a, _b, _c;
    const settings = options.preferences;
    const legacy = !settings;
    const initial = element.getBoundingClientRect();
    if (signal.aborted || !initial.width || !initial.height || !document.body) return false;
    const { appearance, theme } = options;
    const color = guidanceColor((theme == null ? void 0 : theme.colors.primary) ?? appearance.brandColor);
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
    if (((settings == null ? void 0 : settings.outline) ?? true) || (settings == null ? void 0 : settings.mode) === "highlight" && !panels.length) {
      outline.style.cssText = `position:fixed;pointer-events:none;border-radius:4px;outline:2px solid ${color};outline-offset:4px`;
      root.append(outline);
    }
    const card = document.createElement("div");
    const hasCard = settings && settings.mode !== "highlight";
    const media = typeof matchMedia === "function" ? matchMedia("(any-hover: hover) and (any-pointer: fine)") : void 0;
    const dark = appearance.theme === "dark" || appearance.theme === "system" && typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;
    if (hasCard) {
      const component = (_a = theme == null ? void 0 : theme.components) == null ? void 0 : _a.geo_agent;
      card.dataset.movcuesGuidanceInstruction = "";
      card.setAttribute("role", "status");
      card.style.cssText = "position:fixed;left:0;top:0;box-sizing:border-box;width:max-content;max-width:min(256px,calc(100vw - 16px));padding:8px 11px;overflow-wrap:anywhere;border:1px solid;font:14px/1.4 system-ui,sans-serif;pointer-events:none";
      card.style.background = (component == null ? void 0 : component.background) ?? (theme == null ? void 0 : theme.colors.background) ?? (dark ? "#18181b" : "#fff");
      card.style.color = (component == null ? void 0 : component.text) ?? (theme == null ? void 0 : theme.colors.text) ?? (dark ? "#fafafa" : "#18181b");
      card.style.borderColor = (theme == null ? void 0 : theme.colors.border) ?? (dark ? "#52525b" : "#d4d4d8");
      card.style.borderRadius = `${clampPosition((component == null ? void 0 : component.radius) ?? (theme == null ? void 0 : theme.radii.md) ?? 10, 0, 24)}px`;
      if (theme == null ? void 0 : theme.typography.bodyFontFamily) card.style.fontFamily = theme.typography.bodyFontFamily;
      const identity = document.createElement("strong");
      identity.style.display = "block";
      identity.textContent = appearance.name;
      card.append(identity);
      root.append(card);
    }
    let size;
    let target = initial;
    let visible = true;
    let drawn;
    let geometryDirty = false;
    let measure = false;
    let waiting = false;
    let scrollTimeout = 0;
    let viewportWidth = innerWidth;
    let viewportHeight = innerHeight;
    let viewportX = 0;
    let viewportY = 0;
    let cursorEvents;
    let pointer;
    const frame = positionFrame(update);
    function stop() {
      if (listeners.signal.aborted) return;
      listeners.abort();
      cursorEvents == null ? void 0 : cursorEvents.abort();
      observer == null ? void 0 : observer.disconnect();
      size == null ? void 0 : size.destroy();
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
    function positionCard() {
      if (!size) return;
      const gap = 12;
      const { width, height } = size;
      const x = (pointer == null ? void 0 : pointer.x) ?? target.left;
      const y = (pointer == null ? void 0 : pointer.y) ?? target.top;
      const right = viewportX + viewportWidth - gap;
      const bottom = viewportY + viewportHeight - gap;
      const left = viewportX + gap;
      const top = viewportY + gap;
      const fits = (a, b) => a >= left && b >= top && a + width <= right && b + height <= bottom && (!pointer || !(a <= x && x <= a + width && b <= y && y <= b + height)) && (!visible || a + width <= target.left || a >= target.right || b + height <= target.top || b >= target.bottom);
      const anchored = [
        [clampPosition(target.left, left, right - width), target.bottom + gap],
        [clampPosition(target.left, left, right - width), target.top - height - gap],
        [target.right + gap, clampPosition(target.top, top, bottom - height)],
        [target.left - width - gap, clampPosition(target.top, top, bottom - height)]
      ];
      const candidates = pointer ? [[x + gap, y + gap], [x - width - gap, y + gap], [x + gap, y - height - gap], [x - width - gap, y - height - gap]] : anchored;
      const point = candidates.find(([a, b]) => fits(a, b)) ?? (pointer && anchored.find(([a, b]) => fits(a, b))) ?? [[left, top], [right - width, top], [left, bottom - height], [right - width, bottom - height]].find(([a, b]) => fits(a, b));
      size.move((point == null ? void 0 : point[0]) ?? left, (point == null ? void 0 : point[1]) ?? (target.top < viewportY + viewportHeight / 2 ? Math.max(top, bottom - height) : top));
    }
    function update() {
      if (geometryDirty) {
        geometryDirty = false;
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
        if (waiting && !visible) return;
        if (waiting) {
          settleScroll();
          return;
        }
        drawTarget();
      }
      if (measure && size) {
        measure = false;
        size.measure();
      }
      positionCard();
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
    function enablePointer() {
      if (!hasCard || settings.mode !== "cursor_follow" || !(media == null ? void 0 : media.matches) || cursorEvents) return;
      cursorEvents = new AbortController();
      const cursorSignal = cursorEvents.signal;
      const apply = manageGuidanceCursor(color, cursorSignal);
      if (visible) apply(element);
      window.addEventListener("pointermove", (event) => {
        if (event.pointerType === "touch") return;
        pointer = { x: event.clientX, y: event.clientY };
        frame.request();
      }, { passive: true, signal: cursorSignal });
    }
    function useAnchor() {
      cursorEvents == null ? void 0 : cursorEvents.abort();
      cursorEvents = void 0;
      pointer = void 0;
      frame.request();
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
      if (hasCard && !size) {
        card.append(document.createTextNode(options.instruction || `Select “${options.label}”.`));
        size = new FloatingPosition(card, () => {
          measure = true;
          frame.request();
        });
        measure = false;
      }
      drawTarget();
      positionCard();
      enablePointer();
    }
    const markGeometry = () => {
      geometryDirty = true;
      frame.request();
    };
    const viewportChanged = () => {
      const viewport = window.visualViewport;
      viewportWidth = (viewport == null ? void 0 : viewport.width) ?? innerWidth;
      viewportHeight = (viewport == null ? void 0 : viewport.height) ?? innerHeight;
      viewportX = (viewport == null ? void 0 : viewport.offsetLeft) ?? 0;
      viewportY = (viewport == null ? void 0 : viewport.offsetTop) ?? 0;
      if (hasCard) card.style.maxWidth = `${Math.max(1, Math.min(256, viewportWidth - 24))}px`;
      measure = true;
      markGeometry();
    };
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(markGeometry) : void 0;
    observer == null ? void 0 : observer.observe(element);
    window.addEventListener("scroll", markGeometry, { ...events, capture: true });
    window.addEventListener("resize", viewportChanged, events);
    (_b = window.visualViewport) == null ? void 0 : _b.addEventListener("resize", viewportChanged, events);
    (_c = window.visualViewport) == null ? void 0 : _c.addEventListener("scroll", viewportChanged, events);
    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape") finish("dismissed");
      else if (event.key === "Tab") useAnchor();
    }, events);
    if ((settings == null ? void 0 : settings.mode) === "cursor_follow") {
      media == null ? void 0 : media.addEventListener("change", () => {
        if (media.matches && !waiting) enablePointer();
        else useAnchor();
      }, events);
      window.addEventListener("pointerdown", (event) => {
        if (event.pointerType === "touch") useAnchor();
      }, events);
      window.addEventListener("pointerover", (event) => {
        if (event.pointerType !== "touch" && !waiting) enablePointer();
      }, events);
    }
    if (options.dismissOnTargetClick) window.addEventListener("click", (event) => {
      if (event.isTrusted && event.composedPath().includes(element)) finish("dismissed");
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
    if (hasCard) viewportChanged();
    if (!waiting) show();
    return true;
  }
  const guidanceConflict = "[data-movcues-experience-root],[data-movcues-editor]";
  const trustedSelector = /^\[data-(?:qa|testid|movcues-target)="[a-z][a-z-]{0,29}"\]$/i;
  function resolveHighlightTarget(target, signal, walkInterface2) {
    if (signal.aborted || target.selectors.some((selector) => !trustedSelector.test(selector))) return null;
    const names = /* @__PURE__ */ new Set([target.label]);
    const parents = new Set(target.parentLabel ? [target.parentLabel] : []);
    function matches(element) {
      var _a;
      const facts = readStrictSemantics(element, names, true);
      if (!facts || facts.disabled || facts.role !== target.role || facts.label !== target.label || target.container && target.container !== facts.container) return false;
      if (target.destination) {
        if (!(element instanceof HTMLAnchorElement)) return false;
        const url = new URL(element.href);
        if (url.origin !== location.origin || url.search || url.hash || (url.pathname.replace(/\/$/, "") || "/") !== target.destination) return false;
      }
      if (!parents.size) return true;
      for (let parent = composedParent(element); parent; parent = composedParent(parent)) {
        if (((_a = readStrictSemantics(parent, parents, true)) == null ? void 0 : _a.label) === target.parentLabel) return true;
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
  const locator = /^\[data-(?:qa|testid|movcues-target)="[a-z][a-z-]{0,29}"\]$/i;
  const MAX_NODES = 1400;
  const MAX_TIME_MS = 70;
  function matchesScreenPage(pattern, pathname) {
    const parts = (route) => route === "/" ? [] : route.replace(/\/$/, "").slice(1).split("/");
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
  const reader = {
    highlight(target, color, signal, onEnd, presentation) {
      return showInterfaceHighlight(target, color, signal, onEnd, walkInterface, presentation);
    },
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
      const resolved = /* @__PURE__ */ new Map();
      const directlyFound = /* @__PURE__ */ new Set();
      const ambiguous = /* @__PURE__ */ new Set();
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
      function visit(element) {
        const facts = readStrictSemantics(element, approved, true);
        if (!facts) return;
        if (policy.mode === "live" && ["navigation", "dialog", "menu", "form", "table"].includes(facts.role)) {
          for (let scope = element; scope; scope = composedParent(scope)) {
            if (scope.getAttribute("data-movcues-readable") !== "true") continue;
            structure.add(facts.role);
            break;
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
          observations.set(known.id, {
            id: known.id,
            position,
            ...genericState ? {} : { enabled: !facts.disabled },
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
      const elements = [...observations.values()].filter((value) => !!value && (complete || resolved.has(value.id))).slice(0, 32);
      if (!complete && !elements.length && !structure.size) return null;
      return {
        schemaVersion: 1,
        page: policy.page,
        revision: policy.revision,
        capturedAt: Date.now(),
        elements,
        ...!complete && { complete: false },
        ...structure.size && { structure: [...structure] }
      };
    }
  };
  window.__movcuesInterfaceReader__ = reader;
})();
//# sourceMappingURL=sdk-interface.js.map
