(function() {
  "use strict";
  class EditorDock {
    constructor() {
      this.host = document.createElement("div");
      this.root = this.host.attachShadow({ mode: "open" });
      this.frame = null;
      this.bar = null;
      this.popup = null;
      this.opener = null;
      this.onClick = (event) => {
        var _a;
        if (!(event.target instanceof Element)) return;
        const trigger = event.target.closest("[data-open-popup],[data-dismiss-popup]");
        if (!trigger) return;
        const id = trigger.dataset.openPopup;
        const next = !id || this.popup === id ? null : id;
        this.show(next, id ? trigger : void 0);
        if (next && event instanceof MouseEvent && event.detail === 0) {
          (_a = this.root.querySelector("[data-dock-popup][data-open] [data-dismiss-popup]")) == null ? void 0 : _a.focus({ preventScroll: true });
        }
      };
      this.onKeyDown = (event) => {
        if (event.key !== "Escape" || !this.popup) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        this.show(null);
      };
      this.onOutsidePress = (event) => {
        const path = event.composedPath();
        if (path.includes(this.host)) return;
        if (this.popup === "settings" && path.some((node) => node instanceof HTMLElement && node.matches("[data-movcues-experience],[data-movcues-checklist]"))) return;
        this.show(null);
      };
      this.fit = () => {
        if (!this.frame) return;
        const viewport = window.visualViewport;
        const width = (viewport == null ? void 0 : viewport.width) ?? window.innerWidth;
        const height = (viewport == null ? void 0 : viewport.height) ?? window.innerHeight;
        const offset = (viewport == null ? void 0 : viewport.offsetTop) ?? 0;
        this.frame.style.setProperty("--dock-center", `${((viewport == null ? void 0 : viewport.offsetLeft) ?? 0) + width / 2}px`);
        this.frame.style.setProperty("--dock-offset", `${Math.max(0, window.innerHeight - offset - height)}px`);
        this.frame.style.setProperty("--dock-width", `${Math.max(0, width - 16)}px`);
        this.frame.style.setProperty("--dock-height", `${height}px`);
        this.measure();
      };
      this.host.dataset.movcuesEditor = "";
      this.host.style.cssText = "position:fixed;inset:0;z-index:2147483647;pointer-events:none";
    }
    mount(styles, controls, popups) {
      var _a, _b, _c;
      const existing = this.frame;
      const start = existing == null ? void 0 : existing.getBoundingClientRect();
      (_a = this.observer) == null ? void 0 : _a.disconnect();
      this.popup = null;
      this.opener = null;
      if (!existing) {
        this.root.innerHTML = '<style data-dock-styles></style><div class="dock-frame" data-editor-dock><div class="dock-bar" role="region" aria-label="Movcues Live Editor"></div><div data-dock-popups></div></div>';
        this.frame = this.root.querySelector("[data-editor-dock]");
        this.bar = this.root.querySelector(".dock-bar");
        this.root.addEventListener("click", this.onClick);
        this.root.addEventListener("keydown", this.onKeyDown);
        document.addEventListener("pointerdown", this.onOutsidePress, true);
        window.addEventListener("resize", this.fit);
        (_b = window.visualViewport) == null ? void 0 : _b.addEventListener("resize", this.fit);
        (_c = window.visualViewport) == null ? void 0 : _c.addEventListener("scroll", this.fit);
      }
      this.root.querySelector("style").textContent = styles + DOCK_CSS;
      this.bar.innerHTML = controls;
      this.root.querySelector("[data-dock-popups]").innerHTML = popups;
      if (start && this.frame) {
        this.frame.style.width = start.width + "px";
        this.frame.style.height = start.height + "px";
      }
      if (!this.host.isConnected) (document.body ?? document.documentElement).append(this.host);
      this.fit();
      if (typeof ResizeObserver !== "undefined") {
        this.observer = new ResizeObserver(() => this.measure());
        this.observer.observe(this.bar);
      }
    }
    get activePopup() {
      return this.popup;
    }
    setMode(mode) {
      var _a, _b;
      if (!this.frame || this.frame.dataset.dockMode === mode) return;
      const hadMode = Boolean(this.frame.dataset.dockMode);
      this.frame.dataset.dockMode = mode;
      (_a = this.modeMotion) == null ? void 0 : _a.cancel();
      if (hadMode && ((_b = this.bar) == null ? void 0 : _b.animate) && !this.reducedMotion()) {
        this.modeMotion = this.bar.animate([{ opacity: 0.72, translate: "0 2px" }, { opacity: 1, translate: "none" }], {
          duration: 200,
          easing: "cubic-bezier(.22,.75,.24,1)"
        });
      }
    }
    show(id, opener) {
      var _a;
      if (id === this.popup) return;
      const previous = this.root.querySelector("[data-dock-popup][data-open]");
      const focusedInside = (previous == null ? void 0 : previous.contains(this.root.activeElement)) ?? false;
      if (focusedInside && id === null) (_a = this.opener) == null ? void 0 : _a.focus({ preventScroll: true });
      this.popup = id;
      this.opener = opener ?? (id ? this.root.querySelector(`[data-open-popup="${id}"]:not([hidden])`) : null);
      this.root.querySelectorAll("[data-dock-popup]").forEach((panel) => {
        const active = panel.dataset.dockPopup === id;
        panel.toggleAttribute("data-open", active);
        panel.inert = !active;
        panel.setAttribute("aria-hidden", String(!active));
      });
      this.root.querySelectorAll("[data-open-popup]").forEach((button) => {
        button.setAttribute("aria-expanded", String(button.dataset.openPopup === id));
      });
      if (this.opener && focusedInside) this.opener.focus({ preventScroll: true });
    }
    measure() {
      if (!this.bar || !this.frame) return;
      const { width, height } = this.bar.getBoundingClientRect();
      if (!width || !height) return;
      this.frame.style.width = width + "px";
      this.frame.style.height = height + "px";
    }
    reducedMotion() {
      return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    }
    destroy(animate = false) {
      var _a, _b, _c, _d, _e, _f;
      (_a = this.observer) == null ? void 0 : _a.disconnect();
      this.root.removeEventListener("click", this.onClick);
      this.root.removeEventListener("keydown", this.onKeyDown);
      document.removeEventListener("pointerdown", this.onOutsidePress, true);
      window.removeEventListener("resize", this.fit);
      (_b = window.visualViewport) == null ? void 0 : _b.removeEventListener("resize", this.fit);
      (_c = window.visualViewport) == null ? void 0 : _c.removeEventListener("scroll", this.fit);
      (_d = this.exit) == null ? void 0 : _d.cancel();
      (_e = this.modeMotion) == null ? void 0 : _e.cancel();
      if (animate && ((_f = this.frame) == null ? void 0 : _f.animate) && !this.reducedMotion()) {
        this.frame.inert = true;
        this.exit = this.frame.animate([{ opacity: 1 }, { opacity: 0, translate: "0 6px" }], { duration: 180, easing: "ease-in", fill: "forwards" });
        this.exit.finished.then(() => this.host.remove(), () => this.host.remove());
      } else this.host.remove();
    }
  }
  function dockPopup(id, label, body, mark = "", role = "region") {
    return `<section class="dock-popup" id="movcues-dock-${id}" data-dock-popup="${id}" role="${role}" aria-label="${label}" aria-hidden="true" inert>
    <div class="dock-popup-heading"><strong>${mark}${label}</strong><button type="button" class="dock-button dock-icon" data-dismiss-popup aria-label="Close ${label}" title="Close">${dockIcon("close")}</button></div>
    ${body}
  </section>`;
  }
  function dockTrigger(id, label, content, attrs = "") {
    return `<button type="button" class="dock-button" data-open-popup="${id}" aria-controls="movcues-dock-${id}" aria-expanded="false" aria-label="${label}" title="${label}" ${attrs}>${content}</button>`;
  }
  const glyphs = {
    close: '<path d="m6 6 8 8m0-8-8 8"/>',
    more: '<circle cx="4" cy="10" r=".9"/><circle cx="10" cy="10" r=".9"/><circle cx="16" cy="10" r=".9"/>',
    left: '<path d="m12 5-5 5 5 5"/>',
    right: '<path d="m8 5 5 5-5 5"/>',
    plus: '<path d="M10 5v10m-5-5h10"/>',
    edit: '<path d="m4 13-1 4 4-1L16 7l-3-3-9 9Zm7-7 3 3"/>',
    select: '<path d="m4 3 11 7-5 1.5L8 16 4 3Z"/>',
    navigate: '<path d="M6 10V5a1 1 0 0 1 2 0v4-6a1 1 0 1 1 2 0v6-5a1 1 0 0 1 2 0v5-3a1 1 0 0 1 2 0v6a5 5 0 0 1-5 5h-1c-2 0-3-2-5-5L2 10a1 1 0 0 1 1.5-1.2L6 11"/>',
    play: '<path d="M7 4.5 15 10l-8 5.5z"/>',
    undo: '<path d="M7 4 3 8l4 4M3 8h9a4 4 0 0 1 0 8"/>',
    restart: '<path d="M3 4v5h5M3.4 9a6.5 6.5 0 1 1 .4 4.5"/>',
    target: '<circle cx="10" cy="10" r="5.5"/><path d="M10 2v4m0 8v4M2 10h4m8 0h4"/>',
    layers: '<path d="m3 7 7-4 7 4-7 4-7-4Zm0 4 7 4 7-4M3 15l7 4 7-4"/>',
    check: '<path d="m4 10 4 4 8-8"/>',
    spark: '<path d="M10 2a8 8 0 0 0 8 8 8 8 0 0 0-8 8 8 8 0 0 0-8-8 8 8 0 0 0 8-8Z"/>'
  };
  function dockIcon(name) {
    return `<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${glyphs[name]}</svg>`;
  }
  const geoDockMark = `<span class="dock-brand-mark" aria-hidden="true">
  <svg class="dock-geo-cube" viewBox="0 0 64 64" focusable="false">
    <path fill="#add8f5" d="M4.5 21c0-4 2-7 5.5-9l16.5-9.3a11 11 0 0 1 10.7 0L54 12c3.5 2 5.5 5 5.5 9v21.5c0 3.7-1.9 7-5.2 9l-16.9 9.7a11 11 0 0 1-10.8 0l-17-9.8a10.3 10.3 0 0 1-5.1-8.9Z"/>
    <path fill="#f8fbff" d="M7 16.2c.8-1.6 2-2.9 3.7-3.8l15.8-9.7a11 11 0 0 1 10.7 0L54 12c1.8 1 3.2 2.3 4.1 4L33.6 30.2a3.2 3.2 0 0 1-3.2 0Z"/>
    <path fill="#fff" d="M34.8 29.5 58 16.2c1 1.5 1.5 3 1.5 4.8v21.5c0 3.7-1.9 7-5.2 9l-16.9 9.7c-2.4 1.4-5.4-.3-5.4-3.1V34.4c0-2 1.1-3.9 2.8-4.9Z"/>
    <path fill="none" stroke="#0b365f" stroke-width="3.1" stroke-linecap="round" stroke-linejoin="round" d="M4.5 21c0-4 2-7 5.5-9l16.5-9.3a11 11 0 0 1 10.7 0L54 12c3.5 2 5.5 5 5.5 9v21.5c0 3.7-1.9 7-5.2 9l-16.9 9.7a11 11 0 0 1-10.8 0l-17-9.8a10.3 10.3 0 0 1-5.1-8.9ZM6.1 16l23.4 13.7c1.5.9 3.4.9 5 0L57.9 16M32 31v26.1c0 2.6 1.2 4.4 3.1 4.7"/>
    <g class="dock-geo-gaze" fill="#0b365f">
      <ellipse cx="40" cy="39.4" rx="2.1" ry="2.8" transform="rotate(23 40 39.4)"/>
      <ellipse cx="50.8" cy="34.1" rx="2.1" ry="2.8" transform="rotate(23 50.8 34.1)"/>
    </g>
  </svg>
</span>`;
  const DOCK_CSS = `
.dock-frame{--dock-ink:#172640;--dock-muted:#526480;--dock-accent:#275cdd;--dock-line:#e3eaf5;--dock-ease:cubic-bezier(.22,.75,.24,1);--dock-gap:10px;position:fixed;left:var(--dock-center,50%);bottom:calc(var(--dock-offset,0px) + max(16px,env(safe-area-inset-bottom)));transform:translateX(-50%);max-width:var(--dock-width,calc(100vw - 16px));border:1px solid #dce5f1;border-radius:15px;background:#fff;color:var(--dock-ink);box-shadow:0 12px 38px #13295120,0 2px 6px #13295114;box-sizing:content-box;pointer-events:none;font:500 12px/1.35 ui-sans-serif,system-ui,-apple-system,sans-serif;transition:width 230ms var(--dock-ease),height 230ms var(--dock-ease);animation:dock-enter 230ms var(--dock-ease)}
.dock-frame *{box-sizing:border-box}
.dock-bar{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:5px;width:max-content;max-width:calc(var(--dock-width,100vw - 16px) - 2px);padding:6px;pointer-events:auto;border-radius:inherit}
.dock-group{display:flex;align-items:center;gap:2px;min-width:0}
.dock-group+.dock-group{border-inline-start:1px solid var(--dock-line);padding-inline-start:5px}
.dock-bar .dock-modes{gap:2px;padding:2px;border-radius:10px;background:#f1f5fb}
.dock-bar button,.dock-popup-heading button{display:inline-flex;justify-content:center;align-items:center;gap:5px;min-width:30px;height:33px;padding:0 7px;border:0;border-radius:8px;background:transparent;color:var(--dock-muted);font:inherit;font-weight:650;white-space:nowrap;cursor:pointer;transition:background 190ms ease,color 190ms ease,box-shadow 190ms ease,transform 100ms ease}
.dock-bar button:hover:not(:disabled),.dock-popup-heading button:hover{background:#edf3fe;color:#1d51bc}
.dock-bar button:active:not(:disabled),.dock-popup-heading button:active{transform:scale(.96)}
.dock-bar button:is([aria-pressed=true],[aria-expanded=true]){background:#e8f0ff;color:#1d51bc}
.dock-bar .dock-modes button{height:29px}
.dock-bar .dock-modes button[aria-pressed=true]{background:#fff;color:#204eb8;box-shadow:0 1px 4px #182d5026}
.dock-bar button[data-primary]{background:#2458d3;color:#fff;padding-inline:11px}
.dock-bar button[data-primary]:hover:not(:disabled){background:#1948ba;color:#fff}
.dock-bar button:disabled{opacity:.42;cursor:default}
.dock-bar button:focus-visible,.dock-popup-heading button:focus-visible{outline:2px solid #3674ff;outline-offset:1px}
.dock-frame svg{flex:none}
.dock-bar svg,.dock-popup-heading svg{width:16px;height:16px}
.dock-bar .dock-brand{color:#234caa;letter-spacing:-.02em;font-weight:750;gap:6px}
.dock-brand-mark{display:inline-grid;place-items:center;width:24px;height:24px;border:1px solid #d4e3ff;border-radius:8px;background:linear-gradient(145deg,#f0f5ff,#dce9ff);color:#275cdd}
.dock-frame[data-geo-thinking] .dock-geo-cube{animation:dock-geo-think 2.8s ease-in-out infinite}
.dock-frame[data-geo-thinking] .dock-geo-gaze{animation:dock-geo-scan 2.8s ease-in-out infinite}
.dock-chip{font-variant-numeric:tabular-nums}
.dock-bar .dock-status{padding-inline:7px;font:600 11px/1.2 ui-sans-serif,system-ui}
.dock-status::before,.dock-indicator::before{content:"";width:7px;height:7px;flex:none;border-radius:50%;background:#239166}
.dock-status[data-tone=busy]::before{animation:dock-pulse 1s ease-in-out infinite}
.dock-status[data-tone=busy]::before,.dock-indicator::before{background:#4076ed}
.dock-status[data-tone=warn]::before{background:#bf720c}
.dock-status[data-tone=error]::before{background:#c52d49}
.dock-indicator{display:inline-flex;gap:6px;align-items:center;padding-inline:6px;font-weight:680}
.dock-pop-body{min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:10px 12px}
.dock-popup{position:absolute;z-index:1;left:50%;bottom:calc(100% + var(--dock-gap));transform:translate(-50%,6px) scale(.985);transform-origin:bottom center;display:flex;flex-direction:column;width:min(360px,var(--dock-width,calc(100vw - 16px)));max-height:min(435px,calc(var(--dock-height,100dvh) - 100% - 46px));border:1px solid #dce5f1;border-radius:15px;background:#fff;overflow:hidden;box-shadow:0 14px 38px #13295124,0 2px 7px #13295110;opacity:0;visibility:hidden;pointer-events:none;transition:opacity 190ms ease,transform 220ms var(--dock-ease),visibility 0s linear 220ms}
.dock-popup[data-open]{opacity:1;visibility:visible;transform:translate(-50%,0) scale(1);pointer-events:auto;transition-delay:0s}
.dock-popup-heading{display:flex;flex:none;align-items:center;justify-content:space-between;gap:8px;min-height:42px;padding:4px 8px 4px 13px;border-bottom:1px solid var(--dock-line)}
.dock-popup-heading strong{display:flex;align-items:center;gap:7px;font-size:13px;letter-spacing:-.015em}
.dock-popup-heading button{height:28px;min-width:28px;padding:0}
.dock-pop-body>p:first-child{margin-top:0}
.dock-frame [hidden]{display:none!important}
@keyframes dock-enter{from{opacity:0;translate:0 8px}}
@keyframes dock-pulse{50%{opacity:.48}}
@keyframes dock-geo-think{0%,100%{transform:none}24%{transform:perspective(90px) translateY(-1px) rotate(-8deg) rotateY(-13deg)}50%{transform:translateY(-2px) rotate(-2deg)}76%{transform:perspective(90px) translateY(-1px) rotate(6deg) rotateY(12deg)}}
@keyframes dock-geo-scan{0%,100%{transform:none}24%,34%{transform:translate(-2px,0)}65%,76%{transform:translate(1.5px,-1px)}}
@media(max-width:550px){.dock-frame{bottom:calc(var(--dock-offset,0px) + max(8px,env(safe-area-inset-bottom)));--dock-gap:7px}.dock-bar{gap:3px;padding:5px}.dock-bar button{min-width:29px;padding-inline:5px}.dock-wide-label{display:none}.dock-status-text{max-width:80px;overflow:hidden;text-overflow:ellipsis}.dock-bar .dock-brand{gap:3px}}
@media(prefers-reduced-motion:reduce){.dock-frame,.dock-frame *{animation:none!important;transition:none!important}}
`;
  const dockPanelStyles = `
  :host{all:initial;font:14px/1.45 system-ui,sans-serif;color:#17233b}
  *{box-sizing:border-box}
  [data-dock-popup] .dock-pop-body{display:grid;gap:10px}
  [data-dock-popup] .row:last-child:empty{display:none}
  h2,p,ol{margin:0} h2{font-size:15px}
  label{display:grid;gap:5px;font-size:12px;font-weight:600}
  button,input,select,textarea{font:inherit}
  button{padding:6px 9px;border:1px solid #ccd6e4;background:white;color:#21314d;border-radius:6px;cursor:pointer;font-size:12px}
  button:hover{background:#f3f6fc}
  button[aria-pressed=true],button[data-primary]{background:#1d4ed8;color:white;border-color:#1d4ed8}
  button:disabled{opacity:.55;cursor:default}
  button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid #2563eb;outline-offset:2px}
  ol{list-style:none;padding:0;display:grid;gap:6px}
  li,fieldset{background:#f7f9fc;border:1px solid #e1e8f3;border-radius:7px;padding:8px}
  fieldset{display:grid;gap:7px;min-width:0;margin:0}
  legend{font-weight:650;font-size:12px}
  form,section{display:grid;gap:8px}
  small{display:block;font-size:11px;color:#43546d;overflow-wrap:anywhere}
  .row{display:flex;flex-wrap:wrap;align-items:center;gap:5px}
  .list-head{display:flex;align-items:baseline;gap:7px;overflow-wrap:anywhere}
  .number{font-weight:700;color:#1d4ed8}
  .warning{color:#8d430c}
  .muted{color:#475b75;font-size:12px}
  input,select,textarea{width:100%;min-width:0;padding:6px 7px;border-radius:6px;border:1px solid #ccd6e4;color:#17233b;background:white}
  textarea{resize:vertical}
  [hidden]{display:none!important}
`;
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
  function strictSemanticRoute({ pathname }, approvedPaths) {
    if (!/^\/(?:[a-z][a-z-]{0,29}(?:\/[a-z][a-z-]{0,29})*)?\/?$/i.test(pathname) || pathname === "//" || /(?:^|[\/-])(?:auth|token|password|otp|secret|credential|session)(?=[\/-]|$)/i.test(pathname)) return null;
    const route = pathname.replace(/\/$/, "") || "/";
    return approvedPaths.has(route) ? route : null;
  }
  function isApprovedSemanticAttribute(attribute, value, approvedValues) {
    return ["data-testid", "data-qa", "data-movcues-target"].includes(attribute) && /^[a-z][a-z-]{0,29}$/i.test(value) && !sensitiveText.test(value) && approvedValues.has(value);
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
  const MAX_CANDIDATES = 160;
  const attributes = ["data-movcues-target", "data-testid", "data-qa"];
  function safeTargets(element) {
    const root = element.getRootNode();
    if (root !== document) return [];
    return attributes.flatMap((attribute) => {
      const value = element.getAttribute(attribute);
      if (!value || !isApprovedSemanticAttribute(attribute, value, /* @__PURE__ */ new Set([value]))) return [];
      const selector = `[${attribute}="${value}"]`;
      const matches = document.querySelectorAll(selector);
      return matches.length === 1 && matches[0] === element ? [selector] : [];
    });
  }
  function navigationTarget(element) {
    if (!(element instanceof HTMLAnchorElement)) return void 0;
    const url = new URL(element.href);
    if (url.origin !== location.origin || url.search || url.hash) return void 0;
    const path = url.pathname.replace(/\/$/, "") || "/";
    return strictSemanticRoute(url, /* @__PURE__ */ new Set([element.getAttribute("data-movcues-interface-route") ?? ""])) === path ? path : void 0;
  }
  function semanticParent(element, candidates) {
    for (let parent = composedParent(element); parent; parent = composedParent(parent)) {
      if (candidates.has(parent)) return parent;
    }
    const popup = element.closest('[role="menu"],[role="listbox"],[role="dialog"],dialog');
    if (!(popup == null ? void 0 : popup.id)) return void 0;
    const root = popup.getRootNode();
    if (root.getElementById(popup.id) !== popup) return void 0;
    const owners = [...candidates].filter((control) => control !== element && !popup.contains(control) && control.getRootNode() === root && control.getAttribute("aria-controls") === popup.id);
    return owners.length === 1 ? owners[0] : void 0;
  }
  function describeControl(role, label) {
    return !label ? "" : `${role[0].toUpperCase()}${role.slice(1)} labeled ${label}.`;
  }
  const scanControls = `
  <div class="dock-group">
    <span class="dock-indicator dock-brand">${geoDockMark}<span class="dock-wide-label">Interface Scan</span></span>
  </div>
  <div class="dock-group dock-modes" role="group" aria-label="Interface scan controls">
    <button type="button" data-scan aria-label="Scan" title="Scan this page">${dockIcon("layers")} Scan</button>
    <button type="button" data-interact aria-pressed="false" aria-label="Interact" title="Interact with the page">${dockIcon("navigate")}<span class="dock-wide-label">Interact</span></button>
    <button type="button" data-pick aria-pressed="false" aria-label="Select element" title="Select an element">${dockIcon("select")}</button>
  </div>
  <div class="dock-group">
    ${dockTrigger("review", "Review", dockIcon("target") + '<span class="dock-wide-label">Review</span><span class="dock-chip" data-count>0</span>')}
    <button type="button" data-finish data-primary title="Finish and save draft">${dockIcon("check")} Finish</button>
  </div>
  <div class="dock-group">
    ${dockTrigger("status", "Scan status", '<span class="dock-status-text" data-status role="status" aria-live="polite">Ready</span>')}
    <button type="button" data-cancel aria-label="Close Interface Scan" title="Close Interface Scan">${dockIcon("close")}</button>
  </div>`;
  const scanPopups = dockPopup("review", "Review interface elements", `<div class="dock-pop-body">
    <p class="muted">Review names and descriptions. Include only product controls whose labels are safe to share.</p>
    <p class="muted" data-discovery-summary></p>
    <div class="row"><button type="button" data-review-all>Include all named controls</button><button type="button" data-clear-review>Clear selection</button></div>
    <ol data-list aria-label="Scanned interface elements"></ol>
    <p class="muted" data-scan-message hidden></p>
    <div class="row"><button type="button" data-save data-primary>Save draft</button></div>
  </div>`, geoDockMark) + dockPopup("status", "Scan status", `<div class="dock-pop-body">
    <p class="muted" data-scan-message>Scan the page or select an element to get started.</p>
  </div>`);
  const noLabels = /* @__PURE__ */ new Set();
  const category = (role) => ["navigation", "link", "tab", "menu", "menuitem"].includes(role) ? "Navigation" : ["form", "textbox", "combobox", "radio", "checkbox"].includes(role) ? "Forms" : role === "table" ? "Data displays" : ["heading", "note"].includes(role) ? "Content" : "Controls";
  const scanner = {
    async start(apiBase, token) {
      if (window !== window.top) return null;
      const endpoint = `${apiBase}/public/interface-editor`;
      const exchanged = await fetch(endpoint + "/exchange", {
        method: "POST",
        credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
        signal: AbortSignal.timeout(8e3)
      });
      if (!exchanged.ok) return null;
      const access = await exchanged.json();
      if (!matchesScreenPage(access.route, location.pathname)) return null;
      const controller = new AbortController();
      const path = location.pathname;
      const dock = new EditorDock();
      const candidates = /* @__PURE__ */ new Map();
      let observer;
      let scheduled;
      let traversal;
      let excluded2 = 0;
      const excludedNodes = /* @__PURE__ */ new WeakSet();
      let limited = false;
      const valid = () => !controller.signal.aborted && path === location.pathname && Date.parse(access.expiresAt) > Date.now();
      function stopDiscovery() {
        observer == null ? void 0 : observer.disconnect();
        observer = void 0;
        window.clearTimeout(scheduled);
        window.clearTimeout(traversal);
        scheduled = traversal = void 0;
      }
      function destroy(animate = false) {
        stopDiscovery();
        window.clearInterval(expiry);
        controller.abort();
        candidates.clear();
        dock.destroy(animate);
      }
      dock.mount(dockPanelStyles, scanControls, scanPopups);
      dock.setMode("scan");
      const root = dock.root;
      const find = (selector) => root.querySelector(selector);
      const list = find("[data-list]");
      const expiry = window.setInterval(() => {
        if (!valid()) destroy();
      }, 500);
      const pickButton = find("[data-pick]");
      const interactButton = find("[data-interact]");
      const saveButton = find("[data-save]");
      const finishButton = find("[data-finish]");
      let picking = false;
      let saving = false;
      function setMode(mode) {
        stopDiscovery();
        picking = mode === "select";
        pickButton.setAttribute("aria-pressed", String(picking));
        interactButton.setAttribute("aria-pressed", String(mode === "interact"));
        dock.setMode(mode);
      }
      function status(label, message) {
        find("[data-status]").textContent = label;
        for (const detail of root.querySelectorAll("[data-scan-message]")) {
          detail.textContent = message;
          detail.hidden = !message;
        }
      }
      function inspect(element) {
        const facts = readStrictSemantics(element, noLabels, true);
        if (!facts) return null;
        const name = suggestInterfaceLabel(element);
        if (name && /\b(?:ignore (?:all |any )?(?:previous |prior )?instructions|system prompt|reveal private)\b/i.test(name)) return null;
        return { facts, name };
      }
      function add(element) {
        var _a;
        const observed = inspect(element);
        if (!observed) {
          if (isStrictlyExcluded(element, true) && !excludedNodes.has(element)) {
            excludedNodes.add(element);
            excluded2++;
          }
          return;
        }
        const previous = candidates.get(element);
        if (previous && previous.name === observed.name && previous.facts.role === observed.facts.role) return;
        if (previous) {
          (_a = previous.input.closest("li")) == null ? void 0 : _a.remove();
          candidates.delete(element);
        }
        if (candidates.size >= MAX_CANDIDATES) {
          limited = true;
          return;
        }
        const { facts, name } = observed;
        const item = document.createElement("li");
        const include = document.createElement("label");
        include.className = "row";
        const reviewed = document.createElement("input");
        reviewed.type = "checkbox";
        include.append(reviewed, document.createTextNode("Include reviewed " + (name ?? facts.role)));
        reviewed.style.width = "auto";
        const label = document.createElement("label");
        label.textContent = "Name";
        const input = document.createElement("input");
        input.readOnly = true;
        input.value = name ?? "";
        input.placeholder = "No safe name found";
        label.append(input);
        const descriptionLabel = document.createElement("label");
        descriptionLabel.textContent = "Description";
        const description = document.createElement("textarea");
        description.rows = 2;
        description.maxLength = 360;
        description.value = name ? describeControl(facts.role, name) : "";
        descriptionLabel.append(description);
        const detail = document.createElement("small");
        const selectors = safeTargets(element);
        const region = coarsePosition(element);
        const destination = navigationTarget(element);
        candidates.set(element, { facts, name, input, reviewed, description, selectors, region, destination, detail });
        item.append(include, detail, label, descriptionLabel);
        list.append(item);
      }
      function refresh() {
        const observed = new Set(candidates.keys());
        const byName = /* @__PURE__ */ new Map();
        const nameKey = ({ facts, name }) => facts.role + "\n" + (name == null ? void 0 : name.toLowerCase());
        for (const record of candidates.values()) {
          const key = nameKey(record);
          byName.set(key, (byName.get(key) ?? 0) + 1);
        }
        let attention = 0;
        for (const [element, record] of candidates) {
          const { facts, name, detail, reviewed } = record;
          if (element.isConnected && !isStrictlyExcluded(element, true)) {
            record.selectors = safeTargets(element);
            record.parent = semanticParent(element, observed);
          }
          const ambiguous = (byName.get(nameKey(record)) ?? 0) > 1 && !record.selectors.length;
          reviewed.disabled = ambiguous || !name || isStrictlyExcluded(element, true, false);
          if (reviewed.disabled) {
            reviewed.checked = false;
            attention++;
          }
          detail.textContent = [
            category(facts.role),
            facts.role,
            facts.container,
            ambiguous ? "Ambiguous target" : record.selectors.length ? "Reliable · " + record.selectors.join(" · ") : "Moderate · label and role",
            !element.isConnected || isStrictlyExcluded(element, true) ? "Previously observed" : void 0,
            record.destination
          ].filter(Boolean).join(" · ");
        }
        find("[data-count]").textContent = String(candidates.size);
        find("[data-discovery-summary]").textContent = `${candidates.size} discovered · ${attention} need attention · ${excluded2} excluded${limited ? " · Scan limit reached" : ""}`;
      }
      function discover(done) {
        window.clearTimeout(traversal);
        const nodes = interfaceNodes();
        let count = 0;
        const step = () => {
          traversal = void 0;
          if (!valid()) return;
          const start = performance.now();
          while (performance.now() - start < 8 && count < 12e3 && candidates.size < MAX_CANDIDATES) {
            const next = nodes.next();
            if (next.done) {
              refresh();
              done();
              return;
            }
            count++;
            if (isInterfaceCandidate(next.value)) add(next.value);
          }
          if (count >= 12e3 || candidates.size >= MAX_CANDIDATES) {
            limited = true;
            refresh();
            done();
          } else traversal = window.setTimeout(step, 0);
        };
        step();
      }
      async function saveDraft() {
        if (saving) return;
        refresh();
        const reviewed = new Map([...candidates].filter(([, record]) => record.reviewed.checked));
        const elements = [...reviewed].map(([element, record]) => {
          var _a, _b;
          const { facts, name, input, description, selectors, region, destination, parent } = record;
          const label = normalizeStaticSemanticLabel(input.value);
          const current = inspect(element);
          if (!label || label !== name || current && current.name !== name || isStrictlyExcluded(element, true, false) || element.isConnected && !current && !isStrictlyExcluded(element, true)) return null;
          let ancestor = parent;
          const visited = /* @__PURE__ */ new Set([element]);
          while (ancestor && !reviewed.has(ancestor) && !visited.has(ancestor)) {
            visited.add(ancestor);
            ancestor = (_a = candidates.get(ancestor)) == null ? void 0 : _a.parent;
          }
          const parentLabel = ancestor && !visited.has(ancestor) ? (_b = reviewed.get(ancestor)) == null ? void 0 : _b.name : void 0;
          return {
            label,
            role: facts.role,
            category: category(facts.role),
            container: facts.container,
            description: description.value.trim(),
            selectors,
            region,
            destination,
            ...parentLabel && { parentLabel }
          };
        });
        if (!elements.length || elements.some((element) => !element)) {
          setMode("review");
          dock.show("review");
          status("Review labels", "Select reviewed controls with stable names before saving.");
          return;
        }
        const body = JSON.stringify({ version: access.version, elements });
        if (new TextEncoder().encode(body).byteLength > 65536) {
          setMode("review");
          dock.show("review");
          status("Selection too large", "Save a smaller group of reviewed controls.");
          return;
        }
        saving = saveButton.disabled = finishButton.disabled = true;
        setMode("finish");
        status("Saving…", "Saving the reviewed elements to the draft.");
        try {
          const result = await fetch(endpoint + "/draft", { method: "POST", credentials: "omit", headers: {
            Authorization: `Bearer ${access.token}`,
            "Content-Type": "application/json"
          }, body, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8e3)]) });
          if (!result.ok) throw new Error("save");
          const { version, differences } = await result.json();
          access.version = version;
          status("Draft saved", (differences == null ? void 0 : differences.overflow) || (differences == null ? void 0 : differences.ambiguous) ? `Draft saved. ${differences.overflow} exceeded the catalog limit and ${differences.ambiguous} had ambiguous identities. Review in Knowledge.` : "Draft saved. Approve it in Knowledge.");
          dock.show("status");
        } catch {
          status("Save failed", "Couldn’t save. Prepare a new scan if the draft changed.");
          dock.show("status");
        } finally {
          saving = saveButton.disabled = finishButton.disabled = false;
        }
      }
      root.addEventListener("click", (event) => {
        if (!(event.target instanceof Element)) return;
        const action = event.target.closest("button");
        if (!action) return;
        if (action.matches("[data-cancel]")) {
          destroy(true);
          return;
        }
        if (!valid()) {
          status("Scan expired", "This scan expired or the route changed.");
          dock.show("status");
          return;
        }
        if (action.matches("[data-scan]")) {
          setMode("scan");
          status("Scanning…", "Finding controls on this page.");
          discover(() => {
            setMode("review");
            dock.show("review", action);
            status(`${candidates.size} found`, `${candidates.size} elements found.`);
          });
        } else if (action.matches("[data-pick]")) {
          setMode("select");
          dock.show(null);
          status("Selecting", "Select a control on this page.");
        } else if (action.matches("[data-interact]")) {
          setMode("interact");
          dock.show(null);
          status("Interacting", "Open a menu or dialog to discover more controls.");
          const scanVisible = () => discover(() => status("Interacting", `${candidates.size} elements observed. Open Review when ready.`));
          observer = new MutationObserver(() => {
            if (scheduled !== void 0) return;
            scheduled = window.setTimeout(() => {
              scheduled = void 0;
              scanVisible();
            }, 80);
          });
          observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ["hidden", "open", "inert", "aria-hidden", "aria-expanded", "class", "style"]
          });
          scanVisible();
        } else if (action.matches('[data-open-popup="review"]') && dock.activePopup === "review") {
          setMode("review");
          refresh();
        } else if (action.matches("[data-review-all],[data-clear-review]")) {
          const include = action.matches("[data-review-all]");
          for (const record of candidates.values()) record.reviewed.checked = include && !record.reviewed.disabled;
        } else if (action.matches("[data-save],[data-finish]")) {
          void saveDraft();
        }
      }, { signal: controller.signal });
      const select = (event) => {
        var _a;
        if (!picking || !valid() || event.composedPath().includes(dock.host)) return;
        if (event instanceof KeyboardEvent && !["Enter", " "].includes(event.key)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.type !== "click" && event.type !== "keydown") return;
        const target = event.composedPath().find((node) => node instanceof Element && !!readStrictSemantics(node, noLabels, true));
        if (!(target instanceof Element)) return;
        setMode("review");
        add(target);
        dock.show("review");
        refresh();
        (_a = candidates.get(target)) == null ? void 0 : _a.input.focus();
      };
      for (const type of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "keydown"]) {
        window.addEventListener(type, select, { capture: true, signal: controller.signal });
      }
      return { destroy };
    }
  };
  window.__movcuesInterfaceScanner__ = scanner;
})();
//# sourceMappingURL=sdk-interface-scan.js.map
