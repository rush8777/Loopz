import { i as isSourceAuthored, p as postcss, v as validateSourceMarkup, a as applySourceMarkup, c as cloneOnsite, b as checklistCopy, d as parentCell, s as sourceComponentKind, e as sourceElement, f as sourceContext, g as findCell, S as SourceStyles, o as onsiteId, h as compileOnsiteDocument, j as emptyCell, k as createBlock, r as remapSourceSelector, O as ONSITE_LIMITS, l as onsiteImageSourceIsSafe, m as findBlock, n as resizeSiblings, q as onsiteDocumentFromBuilder, t as migrateV1Builder, Q as QUESTION_TYPES, u as validateOnsiteDocument, w as validateOnsiteSurveyDocument, x as validateOnsiteChecklistDocument, y as cellForBlock, z as insertAdjacentCell, A as duplicateCell, B as splitCell, C as insertEdgeCell, D as duplicateChecklistCell, E as duplicateSurveyCell, F as listBlocks, G as removeCell, H as moveCell, I as newSurveyQuestion, J as surveyQuestionErrors, K as sanitizeRichText, L as applyOnsiteDocument, M as aiDocumentContext, N as duplicateDocument, P as createOnsiteDocument } from "./SurveyEditing-ByOcki6n.js";
import { C as ChecklistRenderer, s as setChecklistProgress, l as loadSdkBundle, b as surveyBundleUrl, c as computeElementRole, d as computeElementLabel, S as SensitiveElementDetector, f as findTarget, R as RouteObserver, E as ExperienceRenderer, e as builderLinkUrlIsSafe, g as builderImageUrlIsSafe, h as sanitizeBuilderHtml, j as exchangeEditorSession, k as clearEditorContinuation, m as isChecklistDefinition, i as isGuideDefinition, o as ordinaryButtonActionsFor, n as EXPERIENCE_PRESETS, r as resolvedTheme, p as authoringThemeSnapshot, q as guideStepRequiresTarget, t as guideInteractionTarget, u as matchesGuideTargetPage, v as readEditorContinuation, w as getGuideStepPattern, x as guideStepConfigurationErrors, y as matchesGuideRoute, z as storeEditorContinuation } from "./module-BTejPK_P.js";
import { b as surveyBranchErrors } from "./SurveyLogic-tBHPXudV.js";
import { a as applyEditorAiProposal, g as guideAiContext, e as editorAiContext, b as applyGuideAiProposal } from "./AiEditing-DKOnpnr6.js";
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
function panelIcon(name) {
  const paths = {
    properties: '<path d="M4 7h9m4 0h3M4 17h3m4 0h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    ai: '<path d="m12 3 2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4L12 3Zm7-1 .8 2.2L22 5l-2.2.8L19 8l-.8-2.2L16 5l2.2-.8L19 2Z"/>',
    send: '<path d="M12 19V5m-6 6 6-6 6 6"/>',
    zap: '<path d="m13 2-9 12h8l-1 8 9-12h-8z"/>'
  };
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
}
const EDITOR_PANEL_DESIGN = `
:host{--ep-ink:#202e44;--ep-muted:#62718a;--ep-line:rgba(111,135,174,.18);--ep-blue:#3269ee;--ep-surface:rgba(249,251,255,.93)}
.editor-properties .section{gap:6px;padding:12px 12px;border-color:var(--ep-line);background:transparent}
.editor-properties .content-heading{align-items:center;gap:8px;margin-bottom:9px}
.editor-properties .content-heading strong{display:block;margin-top:3px;font-size:16px;font-weight:650;letter-spacing:-.45px;color:var(--ep-ink);line-height:1.25}
.editor-properties .eyebrow{font-size:9px;font-weight:700;letter-spacing:1.65px;text-transform:uppercase;color:#7a89a2}
.editor-properties label{grid-template-columns:88px minmax(0,1fr);gap:8px;margin:0;padding:5px 0;font-size:11px;color:#596981;align-items:center}
.editor-properties input,.editor-properties select{min-width:0;min-height:32px;border:1px solid #dbe3f0;border-radius:8px;padding:6px 8px;background:rgba(255,255,255,.86);color:var(--ep-ink);font:11px/1.4 ui-sans-serif,system-ui,sans-serif;box-shadow:0 1px 2px #20386004}
.editor-properties input:hover,.editor-properties select:hover{border-color:#b4c6e6}
.editor-properties input[type=color]{width:100%;height:32px;padding:4px;cursor:pointer}
.editor-properties input[type=color]::-webkit-color-swatch-wrapper{padding:0}
.editor-properties input[type=color]::-webkit-color-swatch{border:0;border-radius:5px}
.editor-properties .secondary-button{min-height:29px;padding:5px 9px;border:1px solid #d8e2f1;border-radius:8px;background:rgba(255,255,255,.75);color:#50627e;font-size:10px;box-shadow:0 1px 2px #263a5c05}
.editor-properties .secondary-button:hover{border-color:#abc0e6;background:#fff;color:#245bd0}
.editor-properties .secondary-button:disabled{opacity:.4;cursor:not-allowed}
.editor-properties .muted,.editor-properties .hint{font-size:10px;line-height:1.5;color:var(--ep-muted)}
.editor-properties .hint{padding:8px 12px;margin:0}
.editor-properties .history-row{gap:6px;flex-wrap:wrap}
.editor-properties .number{gap:7px}
.theme-group-title{margin:14px 0 6px;padding-top:12px;border-top:1px solid var(--ep-line);font-size:9px;font-weight:700;letter-spacing:1.1px;text-transform:uppercase;color:#7a89a2}
.appearance-heading{display:flex;align-items:center;justify-content:space-between;gap:8px}
.appearance-heading a{color:var(--ep-blue);font-size:11px;text-decoration:underline;text-underline-offset:2px}
.theme-swatches{display:flex;gap:4px}
.theme-swatches i{display:block;width:15px;height:15px;border:1px solid var(--ep-line);border-radius:50%}
.appearance-template{display:grid;gap:5px}
.appearance-template p:empty{display:none}
.visual-overrides{margin-top:5px;font-size:11px;color:var(--ep-muted)}
.visual-overrides summary{cursor:pointer;padding:5px 0}
.visual-overrides label{margin-top:4px}
.editor-properties .live summary{font-size:11px;color:#71809a}
[data-dock-popup=geo]{max-height:min(460px,calc(var(--dock-height,100dvh) - 100% - 46px))}
[data-dock-popup=geo] .ai-panel{min-height:0;overflow:auto;display:flex;flex-direction:column;gap:0;padding:10px 11px;background:linear-gradient(#f7faff,#fff);border:0}
.ai-panel .content-heading{margin:0 4px 10px}
.ai-panel .content-heading strong{font-size:21px}
.ai-panel [data-ai-context]{flex:none;max-width:100%;margin:0 4px 10px;padding:7px 10px;border:1px solid #dce5f2;border-radius:8px;background:#ffffff70;font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ai-chat-history{display:flex;flex-direction:column;gap:9px;min-height:0;max-height:245px;padding:3px 3px 10px;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#c4d1e6 transparent}
.ai-empty-state{display:grid;place-items:center;gap:13px;flex:none;margin:3px auto 1px;text-align:center}
.ai-empty-state p{max-width:220px;margin:0;font-size:12px;line-height:1.6;color:#7a89a1}
.ai-chat-history:has([data-ai-message-id]) .ai-empty-state{display:none}
.ai-chat-message{display:block;flex:none;max-width:100%;padding:0 2px;border:0;border-radius:0;background:transparent;color:var(--ep-ink)}
.ai-chat-message--user{align-self:stretch;max-width:100%;padding:0;border:0;border-radius:0;background:transparent;color:#26384f;box-shadow:none}
.ai-chat-message__role{display:block;margin-bottom:5px;font-size:9px;font-weight:700;letter-spacing:1.1px;text-transform:uppercase;color:#7a89a1}
.ai-chat-message--user .ai-chat-message__role{color:#76849b}
.ai-chat-message p{font-size:12px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere;letter-spacing:-.1px}
.ai-composer{position:relative;flex:none;display:flex;flex-direction:column;align-items:stretch;gap:0;padding:11px;border:1px solid #ffffffd9;border-radius:15px;background:linear-gradient(140deg,#fff9,#e8edf8d9);box-shadow:0 3px 12px #3c5b8d0a,inset 0 1px 0 #fff}
.ai-composer:focus-within{border-color:#a8bff3;box-shadow:0 0 0 3px #3269ee0d}
.ai-panel textarea{display:block;flex:none;min-height:35px;max-height:125px;margin:0;width:100%;padding:3px 2px 10px;resize:vertical;border:0;border-radius:0;background:transparent;box-shadow:none;font:13px/1.7 ui-sans-serif,system-ui,sans-serif;color:#26384f}
.ai-panel textarea:focus-visible{outline:none}
.ai-panel textarea::placeholder{color:#8a97ac}
.ai-composer-footer{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ai-composer-note{display:flex;align-items:center;gap:6px;color:#7b89a1;font-size:10px}
.ai-composer-note svg{width:13px;height:13px}
.ai-proposal-actions{display:flex;flex-wrap:wrap;gap:6px;padding:9px 0 2px;border-top:1px solid #dbe5f5}
.ai-proposal-actions .secondary-button{min-height:29px;padding:5px 9px;border-radius:8px;background:#fff;color:#5c6f8d;font-size:10px;box-shadow:none}
.ai-proposal-actions [data-ai-apply]{border-color:#3269ee;background:#3269ee;color:#fff}
.ai-proposal-actions [data-ai-apply]:hover{background:#245bd0;color:#fff}
.ai-composer [data-ai-send]{display:grid;place-items:center;min-width:35px;min-height:34px;width:35px;height:34px;padding:0;border:1px solid #2d5fdd;border-radius:10px;background:linear-gradient(150deg,#4d7dfa,#2f63e6);color:#fff;box-shadow:0 3px 7px #3269ee24}
.ai-composer [data-ai-send]:hover{background:#2658d7;color:#fff}
.ai-composer [data-ai-send] svg{width:20px;height:20px}
.ai-composer [data-ai-send]:disabled{opacity:.4}
.ai-status{flex:none;min-height:0;margin:0;padding:0 4px;font-size:11px;line-height:1.5;color:#647690}
.ai-status:not(:empty){padding:8px 4px}
.ai-proposal{display:grid;gap:6px;flex:none;max-height:190px;overflow:auto;margin:2px 2px 0;padding:0 0 1px;border:0;background:transparent;box-shadow:none}
.ai-proposal .ai-chat-message__role{margin:0}
.ai-proposal strong{font-size:12px;line-height:1.55;color:#314562}
.ai-proposal ul{display:grid;gap:3px;margin:0;padding-left:16px;font-size:10px;line-height:1.55;color:#617493}
.ai-proposal .muted{margin:0;font-size:10px;line-height:1.5}
.ai-chat-message .ai-progress[data-ai-progress]{display:flex;align-items:center;gap:8px;margin-top:8px;padding:0;border:0;background:transparent;box-shadow:none}
.ai-progress-current{min-width:0;font-size:11px;line-height:1.45;color:#526b98}
.ai-progress[data-status=active] .ai-progress-current{background:linear-gradient(105deg,#526b98 0%,#526b98 35%,#d8e5ff 50%,#526b98 65%,#526b98 100%);background-size:240% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:ep-status-shine 3s ease-in-out infinite}
.ai-progress-elapsed{margin-left:auto;font-size:10px;color:#8a97ad;font-variant-numeric:tabular-nums}
.ai-progress details{display:none}
@keyframes ep-status-shine{to{background-position:-240% 0}}
.editor-toolbar{border-radius:15px;background:rgba(249,251,255,.95);border-color:#fff;box-shadow:0 8px 30px #243d701c;-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px)}
.editor-toolbar .modebar{gap:3px;padding:6px;background:#edf2fa75}
.editor-toolbar .modebar button{border-radius:8px;border-color:transparent;background:transparent;color:#697a95}
.editor-toolbar .modebar button.active{background:#fff;border-color:#d9e3f4;color:#3269ee}
.editor-properties :is(button,input,select,summary):focus-visible{outline:2px solid #3269ee;outline-offset:3px}
[data-dock-popup=geo] .ai-chat-message{padding:7px 8px;border-radius:8px;background:#fff;border:1px solid #e7edf7}
[data-dock-popup=geo] .ai-chat-message--user{align-self:flex-end;background:#ebf2ff;border-color:#e2ecff}
[data-dock-popup=geo] .ai-composer{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:4px 8px;padding:7px 8px}
[data-dock-popup=geo] .ai-composer textarea{min-height:44px;padding:2px 1px;line-height:1.42}
[data-dock-popup=geo] .ai-composer-footer{grid-column:2;grid-row:1;justify-content:flex-end;align-self:end;gap:4px}
[data-dock-popup=geo] .ai-proposal-actions{grid-column:1/-1}
[data-dock-popup=geo] .ai-composer [data-ai-cancel],[data-dock-popup=geo] .ai-composer [data-ai-retry]{min-width:auto;min-height:28px;padding:4px 8px;color:#325483;background:#fff}
`;
class EditorHistory {
  constructor(keyOf = JSON.stringify) {
    this.keyOf = keyOf;
    this.entries = [];
    this.index = -1;
    this.coalescing = false;
  }
  endGroup() {
    this.coalescing = false;
  }
  reset(value) {
    this.coalescing = false;
    this.entries = [];
    this.index = -1;
    this.record(value);
  }
  record(value, coalesce = false) {
    var _a;
    const key = this.keyOf(value);
    if (((_a = this.entries[this.index]) == null ? void 0 : _a.key) === key) {
      this.entries[this.index].value = structuredClone(value);
      if (!coalesce) this.coalescing = false;
      return;
    }
    if (coalesce && this.coalescing && this.index > 0 && this.index === this.entries.length - 1) {
      this.entries[this.index] = { value: structuredClone(value), key };
      return;
    }
    this.coalescing = coalesce;
    this.entries.splice(this.index + 1);
    this.entries.push({ value: structuredClone(value), key });
    while (this.entries.length > 50 || this.entries.length > 1 && this.entries.reduce((bytes, entry) => bytes + entry.key.length * 2, 0) > 8e6) this.entries.shift();
    this.index = this.entries.length - 1;
  }
  canUndo() {
    return this.index > 0;
  }
  canRedo() {
    return this.index >= 0 && this.index < this.entries.length - 1;
  }
  undo() {
    this.coalescing = false;
    return this.canUndo() ? structuredClone(this.entries[--this.index].value) : void 0;
  }
  redo() {
    this.coalescing = false;
    return this.canRedo() ? structuredClone(this.entries[++this.index].value) : void 0;
  }
}
const esc = (value) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
class ChecklistEditor {
  constructor(root, definition, references, options) {
    var _a, _b, _c;
    this.root = root;
    this.definition = definition;
    this.references = references;
    this.options = options;
    this.renderer = new ChecklistRenderer();
    this.step = document.createElement("div");
    this.task = document.createElement("div");
    this.tools = document.createElement("div");
    this.style = document.createElement("style");
    this.view = "expanded";
    this.preview = false;
    this.completed = /* @__PURE__ */ new Set();
    this.sample = /* @__PURE__ */ new Map();
    this.onChange = (event) => {
      var _a2, _b2, _c2, _d;
      const input = event.target;
      if (!input.matches("[data-checklist-view]") && !this.options.canEdit()) return;
      if (input.matches("[data-checklist-view]")) {
        if (this.options.flush()) {
          this.view = input.value;
          this.options.render();
        }
        return;
      }
      const c = this.options.composer();
      if (!c) return;
      const item = c.getSelectedTask();
      if (input.matches("[data-checklist-sample]") && item) {
        this.sample.set(item.id, input.value);
        (_a2 = this.options.composer()) == null ? void 0 : _a2.refreshChecklist();
        return;
      }
      if (input.matches("[data-checklist-view-width]")) {
        c.updateChecklistViewWidth(Number(input.value));
        return;
      }
      if (input.matches("[data-checklist-font]")) {
        c.updateBlock({ fontSize: Number(input.value) });
        return;
      }
      if (input.matches("[data-checklist-color]")) {
        c.updateBlock({ color: input.value });
        return;
      }
      if (input.matches("[data-checklist-indicator]")) {
        c.updateBlock({ indicator: input.value });
        return;
      }
      if (input.matches("[data-checklist-launcher-label]")) {
        c.updateBlock({ text: input.value });
        return;
      }
      if (this.step.contains(input)) {
        c.updateChecklist((next2) => {
          if (input.matches("[data-checklist-title]")) next2.title = input.value;
          if (input.matches("[data-checklist-description]")) next2.description = input.value;
          if (input.matches("[data-checklist-completion-title]")) next2.completionMessage.title = input.value;
          if (input.matches("[data-checklist-completion-description]")) next2.completionMessage.description = input.value;
          if (input.matches("[data-checklist-ack]")) next2.completionMessage.acknowledgeLabel = input.value;
          if (input.matches("[data-checklist-position]")) next2.behavior.position = input.value;
          if (input.matches("[data-checklist-order]")) next2.behavior.order = input.value;
          if (input.matches("[data-checklist-initial]")) next2.behavior.initialState = input.value;
          if (input.matches("[data-checklist-dismissible]")) next2.behavior.dismissible = input.checked;
          if (input.matches("[data-checklist-remaining]")) next2.behavior.showRemainingCount = input.checked;
        });
        return;
      }
      if (!item || !this.task.contains(input)) return;
      const next = structuredClone(item);
      if (input.matches("[data-checklist-task-title]")) next.title = input.value;
      if (input.matches("[data-checklist-task-description]")) next.description = input.value;
      if (input.matches("[data-checklist-action]")) next.action = input.value === "none" ? { type: "none" } : input.value === "launch_guide" ? { type: "launch_guide", experienceId: ((_b2 = this.references.guides[0]) == null ? void 0 : _b2.id) ?? "" } : { type: input.value, url: input.value === "navigate" ? "/" : location.origin };
      if (input.matches("[data-checklist-action-guide]")) next.action = { type: "launch_guide", experienceId: input.value };
      if (input.matches("[data-checklist-url]") && "url" in next.action) next.action.url = input.value;
      if (input.matches("[data-checklist-condition]")) next.completion = input.value === "item_clicked" ? { type: "item_clicked" } : input.value === "segment" ? { type: "segment", segmentId: ((_c2 = this.references.segments[0]) == null ? void 0 : _c2.id) ?? "" } : { type: "guide_completed", experienceId: ((_d = this.references.guides[0]) == null ? void 0 : _d.id) ?? "" };
      if (input.matches("[data-checklist-segment]")) next.completion = { type: "segment", segmentId: input.value };
      if (input.matches("[data-checklist-completion-guide]")) next.completion = { type: "guide_completed", experienceId: input.value };
      if (next.action.type === "launch_guide" && !next.action.experienceId || next.completion.type === "segment" && !next.completion.segmentId || next.completion.type === "guide_completed" && !next.completion.experienceId) {
        this.options.error(["Select a Guide or Segment from this site."]);
        return;
      }
      c.updateChecklist((value) => {
        value.items = value.items.map((task) => task.id === next.id ? next : task);
      });
      this.sync();
    };
    this.onClick = (event) => {
      var _a2, _b2, _c2;
      const button = (_b2 = (_a2 = event.target) == null ? void 0 : _a2.closest) == null ? void 0 : _b2.call(_a2, "button");
      if (!button) return;
      if (button.matches("[data-checklist-reset]")) {
        this.completed.clear();
        this.sample.clear();
        this.view = "expanded";
        this.options.render();
        return;
      }
      if (!this.options.canEdit()) return;
      if (button.matches("[data-checklist-add]")) {
        this.view = "expanded";
        const c = this.options.composer();
        if (c == null ? void 0 : c.insertTask()) this.sync();
      }
      if (button.matches("[data-checklist-task-move]")) (_c2 = this.options.composer()) == null ? void 0 : _c2.move(Number(button.dataset.checklistTaskMove));
    };
    this.step.dataset.checklistInspector = "";
    this.step.innerHTML = '<label>View width<input type="number" data-checklist-view-width min="120" max="720"></label><small>Width for the selected visual state. It automatically fits small screens.</small><label>Checklist title<input data-checklist-title maxlength="160"></label><label>Description<textarea data-checklist-description rows="3" maxlength="2000"></textarea></label><label>Position<select data-checklist-position><option value="bottom-right">Bottom right</option><option value="bottom-left">Bottom left</option></select></label><label>Task order<select data-checklist-order><option value="any">Any order</option><option value="sequential">In order</option></select></label><small>In order unlocks each task after the previous task is completed.</small><label>Start as<select data-checklist-initial><option value="expanded">Expanded</option><option value="collapsed">Collapsed</option></select></label><label class="check"><input type="checkbox" data-checklist-dismissible> Allow dismissal</label><label class="check"><input type="checkbox" data-checklist-remaining> Show remaining count</label><label>Completion title<input data-checklist-completion-title maxlength="160"></label><label>Completion message<textarea data-checklist-completion-description rows="3" maxlength="2000"></textarea></label><label>Done button<input data-checklist-ack maxlength="80"></label><button type="button" class="secondary-button" data-checklist-add>Add task</button>';
    this.task.dataset.block = "checklist_task,checklist_text,checklist_control,checklist_progress";
    this.task.innerHTML = '<div data-checklist-task-fields><label>Task title<input data-checklist-task-title maxlength="200"></label><label>Description<textarea data-checklist-task-description rows="3" maxlength="1000"></textarea></label><label>Action<select data-checklist-action><option value="none">No action</option><option value="launch_guide">Launch Guide</option><option value="navigate">Go to a page</option><option value="open_url">Open external URL</option></select></label><label data-checklist-guide-field>Guide<select data-checklist-action-guide></select></label><label data-checklist-url-field>Page URL<input data-checklist-url type="url" maxlength="2000" placeholder="/getting-started"></label><label>Complete when<select data-checklist-condition><option value="item_clicked">Task clicked</option><option value="segment">Matches saved Segment</option><option value="guide_completed">Guide completed</option></select></label><label data-checklist-segment-field>Segment<select data-checklist-segment></select></label><label data-checklist-completion-guide-field>Guide<select data-checklist-completion-guide></select></label><small data-checklist-action-note></small><label>Sample status<select data-checklist-sample><option value="available">Available</option><option value="completed">Completed</option><option value="locked">Locked</option></select></label><label>Status icon<select data-checklist-indicator><option value="check">Check</option><option value="star">Star</option><option value="rocket">Rocket</option><option value="heart">Heart</option><option value="info">Info</option><option value="warning">Warning</option><option value="sparkles">Sparkles</option><option value="arrow">Arrow</option></select></label><div class="history-row"><button type="button" class="secondary-button compact" data-checklist-task-move="-1">Move earlier</button><button type="button" class="secondary-button compact" data-checklist-task-move="1">Move later</button></div></div><label data-checklist-launcher-field>Launcher label<input data-checklist-launcher-label maxlength="200"></label><label>Font size<input type="number" data-checklist-font min="10" max="48"></label><label>Color<input type="color" data-checklist-color></label>';
    this.tools.dataset.checklistTools = "";
    this.tools.innerHTML = '<select aria-label="Checklist visual state" data-checklist-view><option value="expanded">Expanded</option><option value="launcher">Collapsed</option><option value="completion">Completed</option></select><button type="button" class="secondary-button compact" data-checklist-add aria-label="Add Checklist task">＋ Task</button><button type="button" class="secondary-button compact" data-checklist-reset>Reset simulation</button><span data-checklist-preview-note hidden>Simulated progress</span>';
    (_a = this.root.querySelector("[data-inspector=step]")) == null ? void 0 : _a.append(this.step);
    (_b = this.root.querySelector("[data-inspector=block]")) == null ? void 0 : _b.append(this.task);
    (_c = this.root.querySelector("[data-checklist-settings]") ?? this.root.querySelector("[data-editor-toolbar]")) == null ? void 0 : _c.append(this.tools);
    const guideOptions = '<option value="">Select Guide</option>' + references.guides.map((g) => `<option value="${esc(g.id)}">${esc(g.name)}${g.status === "published" ? "" : " (not published)"}</option>`).join("");
    this.task.querySelectorAll("[data-checklist-action-guide],[data-checklist-completion-guide]").forEach((select) => select.innerHTML = guideOptions);
    this.task.querySelector("[data-checklist-segment]").innerHTML = '<option value="">Select Segment</option>' + references.segments.map((segment) => `<option value="${esc(segment.id)}">${esc(segment.name)}</option>`).join("");
    this.style.textContent = "[data-checklist-inspector],[data-block^=checklist_task]{display:grid;gap:8px}[data-checklist-inspector] small,[data-checklist-action-note]{font-size:11px;color:#64748b}[data-checklist-inspector] textarea,[data-block^=checklist_task] textarea{width:100%;min-width:0;box-sizing:border-box;border:1px solid #d7dce3;border-radius:6px;font:12px ui-sans-serif,system-ui;padding:7px}[data-checklist-tools]{display:flex;flex-wrap:wrap;align-items:center;gap:4px;min-width:0;max-width:100%;padding:0 6px 6px}[data-checklist-tools] select{width:auto;max-width:100%;font-size:11px}[data-checklist-tools] span{font-size:10px;color:#64748b}[data-checklist-task-fields]{display:grid;gap:8px}";
    this.root.append(this.style);
    root.addEventListener("change", this.onChange);
    root.addEventListener("click", this.onClick);
  }
  sync() {
    var _a, _b, _c;
    const source = isSourceAuthored(this.definition.builder);
    this.root.querySelectorAll("[data-checklist-add],[data-checklist-task-move],[data-checklist-view-width],[data-checklist-indicator],[data-checklist-launcher-label]").forEach((control) => {
      control.disabled = source;
      control.title = source ? "Protected source task structure is preserved. Use the element inspector for visual styles." : "";
    });
    const c = this.options.composer(), task = c == null ? void 0 : c.getSelectedTask(), block = c == null ? void 0 : c.getSelectedBlock();
    this.task.querySelector("[data-checklist-task-fields]").hidden = !task;
    this.value("[data-checklist-view]", this.view);
    this.root.querySelector("[data-checklist-preview-note]").hidden = !this.preview;
    this.root.querySelectorAll("[data-checklist-add]").forEach((button) => {
      button.disabled = !this.options.canEdit() || this.definition.items.length >= 20;
    });
    const d = this.definition;
    this.value("[data-checklist-view-width]", String(((_b = (_a = c == null ? void 0 : c.getDocument().root.children) == null ? void 0 : _a.find((cell) => cell.checklistRole === this.view)) == null ? void 0 : _b.checklistWidth) ?? (this.view === "launcher" ? 220 : 360)));
    this.value("[data-checklist-title]", d.title);
    this.value("[data-checklist-description]", d.description ?? "");
    this.value("[data-checklist-position]", d.behavior.position);
    this.value("[data-checklist-order]", d.behavior.order);
    this.value("[data-checklist-initial]", d.behavior.initialState);
    this.check("[data-checklist-dismissible]", d.behavior.dismissible);
    this.check("[data-checklist-remaining]", d.behavior.showRemainingCount);
    this.value("[data-checklist-completion-title]", d.completionMessage.title);
    this.value("[data-checklist-completion-description]", d.completionMessage.description ?? "");
    this.value("[data-checklist-ack]", d.completionMessage.acknowledgeLabel);
    if (task) {
      this.value("[data-checklist-task-title]", task.title);
      this.value("[data-checklist-task-description]", task.description ?? "");
      this.value("[data-checklist-action]", task.action.type);
      this.value("[data-checklist-action-guide]", task.action.type === "launch_guide" ? task.action.experienceId : "");
      this.value("[data-checklist-url]", "url" in task.action ? task.action.url : "");
      this.value("[data-checklist-condition]", task.completion.type);
      this.value("[data-checklist-segment]", task.completion.type === "segment" ? task.completion.segmentId : "");
      this.value("[data-checklist-completion-guide]", task.completion.type === "guide_completed" ? task.completion.experienceId : "");
      this.value("[data-checklist-sample]", this.sample.get(task.id) ?? "available");
      this.hide("[data-checklist-guide-field]", task.action.type !== "launch_guide");
      this.hide("[data-checklist-url-field]", !["navigate", "open_url"].includes(task.action.type));
      this.hide("[data-checklist-segment-field]", task.completion.type !== "segment");
      this.hide("[data-checklist-completion-guide-field]", task.completion.type !== "guide_completed");
      const note = this.task.querySelector("[data-checklist-action-note]");
      note.textContent = task.action.type === "launch_guide" && ((_c = this.references.guides.find((g) => g.id === ("experienceId" in task.action ? task.action.experienceId : ""))) == null ? void 0 : _c.status) !== "published" ? "Publish the selected Guide before publishing this Checklist." : "Completion is verified by the server. Sample status changes only this editor.";
    }
    this.hide("[data-checklist-launcher-field]", (block == null ? void 0 : block.type) !== "checklist_text" || block.role !== "launcher-label");
    if (block == null ? void 0 : block.type.startsWith("checklist_")) {
      const visual = block;
      this.value("[data-checklist-font]", String(visual.fontSize));
      this.value("[data-checklist-color]", visual.color ?? "#111827");
      if (block.type === "checklist_task") this.value("[data-checklist-indicator]", block.indicator);
      if (block.type === "checklist_text" && block.role === "launcher-label") this.value("[data-checklist-launcher-label]", block.text ?? d.title);
    }
  }
  render(id, versionId, preview) {
    var _a, _b;
    this.preview = preview;
    const completed = this.view === "completion" ? this.definition.items.map((item) => item.id) : this.definition.items.filter((item) => this.completed.has(item.id)).map((item) => item.id);
    const ids = new Set(completed);
    let unlocked = true;
    const progress = { stateId: "editor-only", collapsed: this.view === "launcher", dismissed: false, complete: this.view === "completion", completionAcknowledged: false, completedItemIds: completed, items: this.definition.items.map((item) => {
      const state = ids.has(item.id) ? "completed" : this.definition.behavior.order === "sequential" && !unlocked ? "locked" : "available";
      if (!ids.has(item.id)) unlocked = false;
      return { id: item.id, state };
    }) };
    const mounted = this.renderer.render({ id, versionId, kind: "checklist", priority: 0, definition: this.definition, progress }, { onOpen: () => this.transition("expanded"), onCollapse: () => this.transition("launcher"), onDismiss: () => this.renderer.destroy(), onAcknowledge: () => this.renderer.destroy(), onItemClick: (itemId) => {
      this.completed.add(itemId);
      if (this.definition.items.every((item) => this.completed.has(item.id))) this.view = "completion";
      this.options.render();
    } });
    const host = this.host(id);
    if (host && document.body && !document.body.contains(host)) document.body.append(host);
    const surface = (_a = host == null ? void 0 : host.shadowRoot) == null ? void 0 : _a.querySelector(".surface"), style = (_b = host == null ? void 0 : host.shadowRoot) == null ? void 0 : _b.querySelector("style");
    if (surface) surface.dataset.movcuesBuilderSurface = "";
    if (style) style.dataset.movcuesBuilderStyle = "";
    this.sync();
    return mounted;
  }
  applyDesign(id) {
    var _a;
    const host = this.host(id), root = host == null ? void 0 : host.shadowRoot;
    if (!host || !root) return;
    host.style.left = this.definition.behavior.position === "bottom-left" ? "16px" : "auto";
    host.style.right = this.definition.behavior.position === "bottom-right" ? "16px" : "auto";
    root.querySelectorAll("[data-movcues-checklist-view]").forEach((view) => view.classList.toggle("is-active", view.dataset.movcuesChecklistView === this.view));
    let available = true;
    root.querySelectorAll("[data-movcues-checklist-item-id]").forEach((node) => {
      const explicit = this.sample.get(node.dataset.movcuesChecklistItemId);
      node.dataset.state = explicit ?? (this.definition.behavior.order === "sequential" && !available ? "locked" : "available");
      if (node.dataset.state !== "completed") available = false;
    });
    const checklist = root.querySelector('[data-movcues-checklist-role="root"]');
    const completed = this.definition.items.filter((item) => this.sample.get(item.id) === "completed").length;
    if (checklist) setChecklistProgress(checklist, completed, this.definition.items.length);
    root.querySelectorAll("[data-movcues-checklist-role=dismiss]").forEach((node) => node.hidden = !this.definition.behavior.dismissible);
    const count = root.querySelector("[data-movcues-checklist-role=remaining-count]");
    if (count) count.textContent = this.definition.behavior.showRemainingCount ? String(this.definition.items.length) : "";
    (_a = this.options.composer()) == null ? void 0 : _a.setChecklistView(this.view);
  }
  host(id) {
    return Array.from(document.querySelectorAll("[data-movcues-checklist]")).find((host) => host.dataset.movcuesChecklist === id) ?? null;
  }
  transition(view) {
    this.view = view;
    this.options.render();
  }
  getView() {
    return this.view;
  }
  setDefinition(value) {
    this.definition = value;
  }
  value(selector2, value) {
    const input = this.root.querySelector(selector2);
    if (input && this.root.activeElement !== input) input.value = value;
  }
  check(selector2, value) {
    const input = this.root.querySelector(selector2);
    if (input) input.checked = value;
  }
  hide(selector2, value) {
    const element = this.task.querySelector(selector2);
    if (element) element.hidden = value;
  }
  destroyView() {
    this.renderer.destroy();
  }
  destroy() {
    this.renderer.destroy();
    this.root.removeEventListener("change", this.onChange);
    this.root.removeEventListener("click", this.onClick);
    this.step.remove();
    this.task.remove();
    this.tools.remove();
    this.style.remove();
  }
}
const loadLegacySurveyEditor = () => window.__movcuesLegacySurveyEditor__ ?? loadSdkBundle(
  surveyBundleUrl("survey-editor"),
  () => window.__movcuesLegacySurveyEditor__,
  "legacy survey editor",
  { timeoutMs: 8e3 }
);
const EDITOR_AI_STREAM_MEDIA_TYPE = "application/x-ndjson";
function parseEditorAiStreamEvent(line) {
  const value = JSON.parse(line);
  if (!value || typeof value !== "object" || !["progress", "heartbeat", "result", "error"].includes(value.type ?? "") || typeof value.requestId !== "string" || !value.requestId || !Number.isSafeInteger(value.sequence) || (value.sequence ?? 0) < 1 || !Number.isFinite(value.elapsedMs) || (value.elapsedMs ?? -1) < 0) throw new Error("The AI progress stream contained an invalid event.");
  if (value.type === "progress" && (!["creating", "checking", "repairing", "rechecking", "ready"].includes(value.stage ?? "") || typeof value.detail !== "string" || ![1, 2].includes(value.attempt ?? 0))) throw new Error("The AI progress stream contained an invalid progress update.");
  if (value.type === "result" && (!value.result || typeof value.result.conversationId !== "string" || typeof value.result.revision !== "number" || typeof value.result.markdown !== "string")) throw new Error("The AI progress stream contained an invalid result.");
  if (value.type === "error" && (typeof value.error !== "string" || typeof value.message !== "string")) throw new Error("The AI progress stream contained an invalid error.");
  return value;
}
function editorAiErrorMessage(body) {
  var _a, _b;
  if (body == null ? void 0 : body.message) return body.message;
  if (!(body == null ? void 0 : body.error)) return "Geo could not complete this request.";
  const details = [
    ...((_a = body.details) == null ? void 0 : _a.formErrors) ?? [],
    ...Object.entries(((_b = body.details) == null ? void 0 : _b.fieldErrors) ?? {}).flatMap(([field, errors]) => errors.map((error) => `${field}: ${error}`))
  ].join(" ");
  return `AI request rejected: ${body.error}${details ? ` — ${details}` : ""}`;
}
class EditorBridge {
  constructor(apiBase, sessionId, accessToken) {
    this.apiBase = apiBase;
    this.sessionId = sessionId;
    this.accessToken = accessToken;
  }
  headers() {
    return { "Content-Type": "application/json", Authorization: `Bearer ${this.accessToken}` };
  }
  async load() {
    const response = await fetch(`${this.apiBase}/public/experience-editor/${encodeURIComponent(this.sessionId)}/draft`, { headers: this.headers(), credentials: "omit" });
    if ([401, 403, 404, 410].includes(response.status)) throw new EditorSessionExpiredError();
    if (!response.ok) throw new Error("Draft could not be loaded");
    return response.json();
  }
  async loadLayoutTemplate(id) {
    const response = await fetch(
      `${this.apiBase}/public/experience-editor/${encodeURIComponent(this.sessionId)}/layout-templates/${encodeURIComponent(id)}`,
      { headers: this.headers(), credentials: "omit" }
    );
    if (!response.ok) throw new Error("The template is unavailable. Reload the editor to refresh the library.");
    return (await response.json()).template;
  }
  /** Validate session liveness without downloading a full guide every 15 seconds.
   * A 404 falls back to the old draft endpoint during a staggered deployment. */
  async checkSession() {
    const response = await fetch(`${this.apiBase}/public/experience-editor/${encodeURIComponent(this.sessionId)}/status`, {
      headers: this.headers(),
      credentials: "omit",
      cache: "no-store"
    });
    if (response.status === 404) {
      await this.load();
      return;
    }
    if ([401, 403, 410].includes(response.status)) throw new EditorSessionExpiredError();
    if (!response.ok) throw new Error("Editor session could not be checked");
  }
  async save(definition, revision) {
    const response = await fetch(`${this.apiBase}/public/experience-editor/${encodeURIComponent(this.sessionId)}/draft`, { method: "PATCH", headers: this.headers(), credentials: "omit", body: JSON.stringify({ definition, revision }) });
    if (!response.ok) {
      const body2 = await response.json().catch(() => null);
      if (response.status === 409 && (body2 == null ? void 0 : body2.error) === "draft_conflict") throw new DraftConflictError(body2.currentRevision);
      if (response.status === 401 || response.status === 404 || response.status === 410 || response.status === 403 && (body2 == null ? void 0 : body2.error) === "invalid_editor_access") throw new EditorSessionExpiredError();
      throw new Error((body2 == null ? void 0 : body2.error) ? `Draft could not be saved: ${body2.error}` : "Draft could not be saved");
    }
    const body = await response.json();
    return body.version;
  }
  loadCapture() {
    return this.captureRequest("", "GET");
  }
  saveCapture(checkpoint, checkpointRevision) {
    return this.captureRequest("", "PUT", { ...checkpoint, checkpointRevision });
  }
  planCapture(input, signal) {
    return this.captureRequest("/plan", "POST", input, signal);
  }
  previewCapture(input, signal) {
    return this.captureRequest("/preview", "POST", input, signal);
  }
  applyCapture(input) {
    return this.captureRequest("/apply", "POST", input);
  }
  async captureRequest(action, method, input, signal) {
    const bodyText = input === void 0 ? void 0 : JSON.stringify(input);
    const keepalive = method === "PUT" && bodyText !== void 0 && new Blob([bodyText]).size < 6e4;
    const response = await fetch(`${this.apiBase}/public/experience-editor/${encodeURIComponent(this.sessionId)}/guide-capture${action}`, {
      method,
      headers: this.headers(),
      credentials: "omit",
      cache: "no-store",
      ...bodyText !== void 0 ? { body: bodyText } : {},
      keepalive,
      signal
    });
    const body = await response.json().catch(() => null);
    if (response.status === 401 || response.status === 410 || (body == null ? void 0 : body.error) === "invalid_editor_access") throw new EditorSessionExpiredError();
    if (!response.ok) throw new CaptureRequestError(body == null ? void 0 : body.error, (body == null ? void 0 : body.message) ?? "Guided Capture could not complete the request. Try again.");
    return body;
  }
  async chat(input, signal, onEvent) {
    var _a, _b, _c;
    const response = await fetch(`${this.apiBase}/public/experience-editor/${encodeURIComponent(this.sessionId)}/ai/chat`, { method: "POST", headers: { ...this.headers(), Accept: `${EDITOR_AI_STREAM_MEDIA_TYPE}, application/json` }, credentials: "omit", body: JSON.stringify(input), signal });
    const streaming = response.ok && ((_c = (_b = (_a = response.headers) == null ? void 0 : _a.get) == null ? void 0 : _b.call(_a, "content-type")) == null ? void 0 : _c.toLowerCase().includes(EDITOR_AI_STREAM_MEDIA_TYPE));
    if (streaming) return consumeEditorAiStream(response, onEvent);
    const body = await response.json().catch(() => null);
    if (response.status === 409 && (body == null ? void 0 : body.error) === "draft_conflict") throw new DraftConflictError(body.currentRevision);
    if ([401, 403, 404, 410].includes(response.status) && (body == null ? void 0 : body.error) !== "conversation_not_found") throw new EditorSessionExpiredError();
    if (!response.ok) throw new EditorAiRequestError(editorAiErrorMessage(body), body == null ? void 0 : body.conversationId);
    return body;
  }
}
async function consumeEditorAiStream(response, onEvent) {
  if (!response.body) throw new EditorAiRequestError("The AI progress stream ended before a result was received.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffered = "";
  let requestId = "";
  let sequence = 0;
  let terminal = null;
  const accept = (line) => {
    if (!line.trim()) return;
    if (line.length > 35e4) throw new EditorAiRequestError("The AI progress stream contained an oversized event.");
    const event = parseEditorAiStreamEvent(line);
    if (requestId && event.requestId !== requestId) throw new EditorAiRequestError("The AI progress stream changed request identity.");
    if (event.sequence <= sequence) throw new EditorAiRequestError("The AI progress stream contained a stale or duplicate update.");
    if (terminal) throw new EditorAiRequestError("The AI progress stream contained more than one terminal event.");
    requestId = event.requestId;
    sequence = event.sequence;
    try {
      onEvent == null ? void 0 : onEvent(event);
    } catch {
    }
    if (event.type === "result" || event.type === "error") terminal = event;
  };
  while (true) {
    const { value, done } = await reader.read();
    buffered += decoder.decode(value, { stream: !done });
    let newline;
    while ((newline = buffered.indexOf("\n")) >= 0) {
      const line = buffered.slice(0, newline);
      buffered = buffered.slice(newline + 1);
      accept(line);
    }
    if (done) break;
  }
  buffered += decoder.decode();
  if (buffered.trim()) accept(buffered);
  const completed = terminal;
  if (!completed) throw new EditorAiRequestError("The AI progress stream was interrupted before completion.");
  if (completed.type === "error") throw new EditorAiRequestError(completed.message, completed.conversationId);
  return completed.result;
}
class DraftConflictError extends Error {
  constructor(currentRevision) {
    super("Draft changed in another editor");
    this.currentRevision = currentRevision;
  }
}
class EditorSessionExpiredError extends Error {
  constructor() {
    super("Editor session expired");
  }
}
class EditorAiRequestError extends Error {
  constructor(message, conversationId) {
    super(message);
    this.conversationId = conversationId;
  }
}
class CaptureRequestError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}
class HighlightOverlay {
  constructor() {
    this.element = document.createElement("div");
    this.element.dataset.movcuesPickerOverlay = "";
    this.element.style.cssText = "position:fixed;pointer-events:none;z-index:2147483646;border:2px solid #2563eb;background:rgba(37,99,235,.12);display:none;box-sizing:border-box";
    document.documentElement.appendChild(this.element);
  }
  show(target) {
    const rect = target.getBoundingClientRect();
    Object.assign(this.element.style, { display: "block", left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
  }
  hide() {
    this.element.style.display = "none";
  }
  destroy() {
    this.element.remove();
  }
}
const STABLE_DATA_ATTRS = ["data-testid", "data-test", "data-qa", "data-cy", "data-analytics-id"];
const SEMANTIC_ATTRS = ["role", "aria-label", "name", "type", "href"];
const DYNAMIC_CLASS_PATTERN = /^(css-|sc-|jsx-|_|[a-z0-9]{6,}$)/i;
const UTILITY_CLASS_PATTERN = /^(sm:|md:|lg:|xl:|2xl:|hover:|focus:|active:|disabled:|dark:|-?(m|p)[trblxy]?-|w-|h-|min-|max-|inset-|top-|right-|bottom-|left-|z-|gap-|space-|grid|flex|items-|justify-|text-|font-|leading-|tracking-|bg-|border|rounded|shadow|opacity-|transition|duration-|absolute$|relative$|fixed$|sticky$|hidden$|block$|inline)/;
class TargetSelectorGenerator {
  generate(element, allow = () => true) {
    const verified = [];
    const seen = /* @__PURE__ */ new Set();
    const add = (selector2, reliability) => {
      if (!selector2 || seen.has(selector2)) return;
      seen.add(selector2);
      if (uniquelyMatches(selector2, element)) verified.push({ selector: selector2, reliability });
    };
    const tag = element.tagName.toLowerCase();
    const id = allowedValue(element, "id", allow);
    if (id) add(`${tag}#${cssIdentifier(id)}`, "reliable");
    for (const selector2 of attributeSelectors(element, STABLE_DATA_ATTRS, allow)) add(selector2, "reliable");
    const semantics = attributeSelectors(element, SEMANTIC_ATTRS, allow);
    for (const selector2 of semantics) add(selector2, "moderate");
    for (const selector2 of attributeCombinations(element, SEMANTIC_ATTRS, allow)) add(selector2, "moderate");
    for (const selector2 of classSelectors(element, allow)) add(selector2, "moderate");
    const childSelectors = [...semantics, ...attributeCombinations(element, SEMANTIC_ATTRS, allow), ...classSelectors(element, allow), tag];
    let ancestor = element.parentElement;
    let depth = 1;
    while (ancestor && ancestor !== document.documentElement && depth <= 4) {
      const relation = depth === 1 ? " > " : " ";
      for (const parentSelector of identitySelectors(ancestor, allow)) {
        for (const childSelector of childSelectors) add(`${parentSelector}${relation}${childSelector}`, "moderate");
      }
      ancestor = ancestor.parentElement;
      depth++;
    }
    for (const selector2 of structuralSelectors(element)) add(selector2, "fragile");
    const primary = verified[0];
    if (!primary) throw new Error("Could not generate a unique selector for the selected element");
    return { primarySelector: primary.selector, fallbackSelectors: verified.slice(1, 6).map((item) => item.selector), reliability: primary.reliability };
  }
  describe(element) {
    return {
      ...this.generate(element),
      label: computeElementLabel(element),
      role: computeElementRole(element),
      tagName: element.tagName.toLowerCase()
    };
  }
}
function attributeSelectors(element, attributes, allow) {
  const tag = element.tagName.toLowerCase();
  return attributes.flatMap((attribute) => {
    const value = allowedValue(element, attribute, allow);
    return value ? [`${tag}[${attribute}="${cssString(value)}"]`] : [];
  });
}
function attributeCombinations(element, attributes, allow) {
  const tag = element.tagName.toLowerCase();
  const present = attributes.flatMap((attribute) => {
    const value = allowedValue(element, attribute, allow);
    return value ? [{ attribute, value }] : [];
  });
  const selectors = [];
  for (let first = 0; first < present.length; first++) {
    for (let second = first + 1; second < present.length; second++) {
      selectors.push(`${tag}[${present[first].attribute}="${cssString(present[first].value)}"][${present[second].attribute}="${cssString(present[second].value)}"]`);
    }
  }
  return selectors;
}
function classSelectors(element, allow) {
  const tag = element.tagName.toLowerCase();
  const classes = (element.getAttribute("class") ?? "").split(/\s+/).filter((value) => isStableClass(value) && allow("class", value)).slice(0, 4);
  if (!classes.length) return [];
  const selectors = [`${tag}.${classes.map(cssIdentifier).join(".")}`];
  if (classes.length > 1) {
    for (let first = 0; first < classes.length; first++) for (let second = first + 1; second < classes.length; second++) selectors.push(`${tag}.${cssIdentifier(classes[first])}.${cssIdentifier(classes[second])}`);
  }
  selectors.push(...classes.map((value) => `${tag}.${cssIdentifier(value)}`));
  return [...new Set(selectors)];
}
function identitySelectors(element, allow) {
  const tag = element.tagName.toLowerCase();
  const selectors = [];
  const id = allowedValue(element, "id", allow);
  if (id) selectors.push(`${tag}#${cssIdentifier(id)}`);
  selectors.push(...attributeSelectors(element, STABLE_DATA_ATTRS, allow), ...attributeSelectors(element, SEMANTIC_ATTRS, allow), ...attributeCombinations(element, SEMANTIC_ATTRS, allow), ...classSelectors(element, allow));
  return [...new Set(selectors)];
}
function structuralSelectors(element) {
  const selectors = [];
  const parts = [];
  let node = element;
  while (node && node !== document.documentElement) {
    const parent = node.parentElement;
    let part = node.tagName.toLowerCase();
    if (parent) {
      const siblings = Array.from(parent.children).filter((sibling) => sibling.tagName === node.tagName);
      if (siblings.length > 1) part += `:nth-of-type(${siblings.indexOf(node) + 1})`;
    }
    parts.unshift(part);
    selectors.push(parts.join(" > "));
    node = parent;
  }
  return selectors;
}
function uniquelyMatches(selector2, selected) {
  try {
    const matches = document.querySelectorAll(selector2);
    return matches.length === 1 && matches[0] === selected;
  } catch {
    return false;
  }
}
function allowedValue(element, attribute, allow) {
  const value = element.getAttribute(attribute);
  return value && value.length <= 160 && allow(attribute, value) ? value : null;
}
function isStableClass(value) {
  const unescaped = value.replace(/\\/g, "");
  return !!unescaped && !/^\d/.test(unescaped) && !DYNAMIC_CLASS_PATTERN.test(unescaped) && !UTILITY_CLASS_PATTERN.test(unescaped);
}
function cssIdentifier(value) {
  return typeof CSS !== "undefined" && CSS.escape ? CSS.escape(value) : value.replace(/[^a-zA-Z0-9_-]/g, "\\$&");
}
function cssString(value) {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/[\r\n\f]/g, " ");
}
class ElementPicker {
  constructor() {
    this.overlay = null;
    this.generator = new TargetSelectorGenerator();
    this.resolve = null;
    this.shiftPassthrough = false;
    this.move = (event) => {
      var _a, _b, _c;
      if (this.shiftPassthrough || event.shiftKey) {
        (_a = this.overlay) == null ? void 0 : _a.hide();
        return;
      }
      const target = document.elementFromPoint(event.clientX, event.clientY);
      if (target && !isMovcuesSurface(target)) (_b = this.overlay) == null ? void 0 : _b.show(target);
      else (_c = this.overlay) == null ? void 0 : _c.hide();
    };
    this.click = (event) => {
      var _a;
      if (this.shiftPassthrough || event.shiftKey || event.composedPath().some((item) => item instanceof Element && isMovcuesSurface(item))) return;
      const target = document.elementFromPoint(event.clientX, event.clientY);
      if (!target || isMovcuesSurface(target)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      try {
        this.finish(this.generator.describe(target));
      } catch {
        (_a = this.overlay) == null ? void 0 : _a.hide();
      }
    };
    this.keyDown = (event) => {
      var _a;
      if (event.key === "Escape") this.finish(null);
      else if (event.key === "Shift") {
        this.shiftPassthrough = true;
        (_a = this.overlay) == null ? void 0 : _a.hide();
      }
    };
    this.keyUp = (event) => {
      if (event.key === "Shift") this.shiftPassthrough = false;
    };
    this.resetPassthrough = () => {
      this.shiftPassthrough = false;
    };
  }
  pick() {
    this.cancel();
    this.overlay = new HighlightOverlay();
    document.addEventListener("pointermove", this.move, true);
    document.addEventListener("click", this.click, true);
    document.addEventListener("keydown", this.keyDown, true);
    document.addEventListener("keyup", this.keyUp, true);
    window.addEventListener("blur", this.resetPassthrough);
    document.addEventListener("visibilitychange", this.resetPassthrough);
    return new Promise((resolve) => {
      this.resolve = resolve;
    });
  }
  cancel() {
    if (this.resolve) this.finish(null);
    else this.cleanup();
  }
  finish(value) {
    const resolve = this.resolve;
    this.resolve = null;
    this.cleanup();
    resolve == null ? void 0 : resolve(value);
  }
  cleanup() {
    var _a;
    document.removeEventListener("pointermove", this.move, true);
    document.removeEventListener("click", this.click, true);
    document.removeEventListener("keydown", this.keyDown, true);
    document.removeEventListener("keyup", this.keyUp, true);
    window.removeEventListener("blur", this.resetPassthrough);
    document.removeEventListener("visibilitychange", this.resetPassthrough);
    this.shiftPassthrough = false;
    (_a = this.overlay) == null ? void 0 : _a.destroy();
    this.overlay = null;
  }
}
function isMovcuesSurface(element) {
  if (element.closest("[data-movcues-editor],[data-movcues-experience],[data-movcues-picker-overlay]")) return true;
  const root = element.getRootNode();
  return root instanceof ShadowRoot && isMovcuesSurface(root.host);
}
const captureStyles = `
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
const captureControls = `
  <div class="dock-group">${dockTrigger("generate", "Plan a guide with Geo", geoDockMark + "<span>Geo</span>", "data-capture-geo")}</div>
  <div class="dock-group dock-modes" data-capture-modes role="group" aria-label="Capture mode">
    <button type="button" data-mode="select" title="Select elements ? Shift + F8">${dockIcon("select")} Select</button>
    <button type="button" data-mode="navigate" title="Navigate ? Shift + F8">${dockIcon("navigate")} Navigate</button>
  </div>
  <div class="dock-group" data-capture-actions>
    ${dockTrigger("targets", "Captured elements", '<span class="dock-chip" data-capture-count>0 elements</span>')}
    <button type="button" data-undo-target aria-label="Undo last selection" title="Undo last selection">${dockIcon("undo")}</button>
    ${dockTrigger("generate", "Generate guide", dockIcon("spark") + " Generate", "data-generate data-primary")}
  </div>
  <div class="dock-group" data-capture-review hidden>
    <span class="dock-indicator" data-capture-stage></span>
    <button type="button" data-previous aria-label="Previous step" title="Previous step" hidden>${dockIcon("left")}</button>
    <span class="dock-chip" data-preview-position hidden></span>
    <button type="button" data-next aria-label="Next step" title="Next step" hidden>${dockIcon("right")}</button>
    ${dockTrigger("generate", "Review guide generation", "Review")}
  </div>
  <div class="dock-group">
    ${dockTrigger("capture-status", "Capture status", '<span class="dock-status-text" data-checkpoint>Restoring?</span>', "data-capture-status")}
    <button type="button" data-close aria-label="Close Guided Capture" title="Close Guided Capture">${dockIcon("close")}</button>
  </div>`;
const capturePopups = dockPopup("targets", "Captured elements", `<div class="dock-pop-body">
    <p class="muted" data-instructions role="status"></p>
    <ol data-targets aria-label="Captured elements"></ol>
    <div class="row"><button type="button" data-restart>Restart capture</button><button type="button" data-discard>Discard and close</button></div>
    <small>Shift + F8 switches modes. Shift + Tab also works in menus and listboxes.</small>
  </div>`) + dockPopup("generate", "Generate a guide", `<div class="dock-pop-body">
    <section data-capture hidden>
      <form data-prompt-form>
        <label>What should this guide help users do?
          <textarea data-prompt rows="3" maxlength="2000" required placeholder="Help new customers create their first invoice."></textarea>
        </label>
        <div class="row"><button type="submit" data-primary data-plan>Plan with Geo</button></div>
      </form>
    </section>
    <section data-plan-panel hidden>
      <h2>Review the plan</h2>
      <div data-plan-steps></div>
      <div class="row"><button type="button" data-compile data-primary>Generate preview</button><button type="button" data-edit-capture>Back to capture</button></div>
    </section>
    <section data-preview hidden>
      <h2>Design preview</h2>
      <p class="muted">Inspect layouts here. Apply the draft to test the full journey in the editor.</p>
      <p data-preview-details class="muted"></p>
      <p data-preview-target class="muted" role="status"></p>
      <div class="row"><button type="button" data-apply data-primary>Apply to draft</button><button type="button" data-edit-plan>Edit plan</button></div>
    </section>
    <p class="muted" data-workflow-message role="status" aria-live="polite" hidden></p>
    <div class="row"><button type="button" data-cancel hidden>Stop</button></div>
  </div>`, geoDockMark) + dockPopup("capture-status", "Capture status", `<div class="dock-pop-body">
    <p class="muted" data-message role="status" aria-live="polite">Restoring capture?</p>
    <p class="muted" data-checkpoint-details role="status"></p>
    <div class="row">
      <button type="button" data-retry hidden>Retry checkpoint</button>
      <button type="button" data-refresh hidden>Load latest checkpoint</button>
      <button type="button" data-reload hidden>Retry loading capture</button>
    </div>
  </div>`);
function captureHtml(text) {
  return text.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
}
const selector = new TargetSelectorGenerator();
const privateElement = new SensitiveElementDetector();
const editable = "[contenteditable]:not([contenteditable=false])";
const explicitlyPrivate = "[data-movcues-private],input[type=password],input[type=hidden],[autocomplete=current-password],[autocomplete=new-password],[autocomplete=one-time-code]";
const menuItem = "[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio],[role=option]";
const interactive = `button,input,select,textarea,a[href],[role=button],[role=link],[role=checkbox],[role=combobox],[role=tab],[role=switch],${menuItem},${editable}`;
const nonTextInputTypes = /* @__PURE__ */ new Set(["button", "submit", "reset", "image", "checkbox", "radio", "range", "color", "file"]);
function isCaptureTextInput(path) {
  return path.some((node) => node instanceof Element && (node.matches("textarea,[role=textbox],[role=searchbox]") || node instanceof HTMLInputElement && !nonTextInputTypes.has(node.type) || node instanceof HTMLElement && node.isContentEditable));
}
function captureTargetFor(node) {
  if (!(node instanceof Element) || isMovcuesSurface(node) || node.closest(explicitlyPrivate) || privateElement.isWithinPrivateSubtree(node)) return null;
  const target = node.closest(interactive) ?? node;
  return target === document.body || target === document.documentElement ? null : target;
}
function guideCapturePath(url = location) {
  const hash = url.hash.split("?")[0];
  const path = `${url.pathname}${hash.startsWith("#/") ? hash : ""}`;
  if (path.length > 350 || !/^\/(?!\/)[a-z0-9/_~.%+-]*(?:#\/[a-z0-9/_~.%+-]*)?$/i.test(path)) return null;
  if (/%(?![\da-f]{2})|%(?:25|2f|3f|23|40|5c)|[a-f\d]{24,}|[\da-z_-]{40,}|(?:^|[\/_-])(?:token|secret|password|credential)(?:[\/_-]|$)/i.test(path)) return null;
  return path;
}
function allowSelectorAttribute(attribute, value) {
  return attribute !== "href" && attribute !== "aria-label" && /^[a-z_][\w-]{0,30}$/i.test(value) && !/token|secret|credential|password|session[_-]?id|\d{4,}/i.test(value);
}
function labelText(element) {
  if (isMovcuesSurface(element) || privateElement.isWithinPrivateSubtree(element) || element.closest(editable) || element.matches("input,select,textarea")) return void 0;
  const nodes = Array.from(element.childNodes);
  if (element.matches(`button,a[href],[role=button],[role=link],label,${menuItem}`)) {
    return nodes.map((node) => node instanceof Element ? node.matches("span,strong,em") ? labelText(node) : "" : node.nodeType === Node.TEXT_NODE ? node.textContent : "").filter(Boolean).join(" ");
  }
  return nodes.filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent).join(" ");
}
function safeLabel(text) {
  const value = text == null ? void 0 : text.replace(/\s+/g, " ").trim();
  if (!value || value.length > 100 || /(?:\+?\d[\s().-]*){7,}/.test(value) || /[@<>\u0000-\u001f]|https?:|\d{4,}|[\da-z_-]{32,}/i.test(value)) return void 0;
  return value;
}
function safeElementText(element) {
  if (!element || element.closest(explicitlyPrivate) || privateElement.isWithinPrivateSubtree(element)) return void 0;
  return safeLabel(labelText(element));
}
function referenceText(element, attribute) {
  const ids = (element.getAttribute(attribute) ?? "").trim().split(/\s+/).slice(0, 3);
  return safeLabel(ids.map((id) => safeElementText(element.ownerDocument.getElementById(id))).filter(Boolean).join(" "));
}
function semanticContext(element, submit) {
  const inputType = element instanceof HTMLInputElement ? element.type : void 0;
  const kind = submit ? "submit" : element.matches('a[href],[role="link"],[role="tab"]') ? "navigation" : element.matches('select,[role="combobox"],[aria-haspopup="listbox"]') ? "dropdown" : element.matches('input[type="checkbox"],input[type="radio"],[role="checkbox"],[role="switch"]') ? "checkbox" : element.matches('button,input[type="button"],[role="button"]') ? "action" : element.matches(`input,textarea,${editable}`) ? "text_input" : "information";
  const section = element.closest("fieldset,section,[role='group'],form");
  const form = element.closest("form");
  return {
    kind,
    description: referenceText(element, "aria-describedby"),
    section: safeElementText((section == null ? void 0 : section.querySelector(":scope > legend,:scope > h1,:scope > h2,:scope > h3")) ?? null),
    form: form && !privateElement.isWithinPrivateSubtree(form) ? safeLabel(form.getAttribute("aria-label")) ?? referenceText(form, "aria-labelledby") : void 0,
    inputType,
    required: element.hasAttribute("required") || element.getAttribute("aria-required") === "true" || void 0,
    disabled: element.matches(":disabled") || element.getAttribute("aria-disabled") === "true" || void 0
  };
}
function describeCaptureTarget(element, id, pagePath) {
  var _a;
  const generated = selector.generate(element, allowSelectorAttribute);
  const tagName = element.tagName.toLowerCase();
  const role = (_a = computeElementRole(element)) == null ? void 0 : _a.split(":")[0];
  const formControl = element.matches(`input,textarea,select,${editable}`);
  const submit = Boolean(element instanceof HTMLButtonElement && element.type === "submit" && element.form || element instanceof HTMLInputElement && element.type === "submit");
  const labels = "labels" in element ? element.labels : null;
  const associatedLabel = labels ? safeLabel(Array.from(labels).slice(0, 3).map(safeElementText).filter(Boolean).join(" ")) : void 0;
  const ordinaryLabel = referenceText(element, "aria-labelledby") ?? safeLabel(element.getAttribute("aria-label")) ?? associatedLabel ?? safeElementText(element) ?? (formControl ? safeLabel(element.getAttribute("placeholder")) : void 0);
  const label = submit ? safeLabel(`Submit: ${ordinaryLabel ?? "form"}`) ?? "Submit form" : ordinaryLabel ?? (formControl ? "Field" : void 0);
  if (generated.primarySelector.length > 240) throw new Error("This element has a long or unstable selector. Choose an element with a stable ID.");
  return {
    id,
    semantics: semanticContext(element, submit),
    target: {
      ...generated,
      fallbackSelectors: generated.fallbackSelectors.filter((value) => value.length <= 240),
      tagName,
      role: role && /^[a-z-]{1,40}$/.test(role) ? role : void 0,
      label,
      targetContext: { pagePath }
    }
  };
}
const surfaceSelector = 'dialog[open],[role="dialog"][aria-modal="true"],[role="menu"][data-state="open"]';
const linkSelector = 'a[href],[role="link"]';
const choiceSelector = 'select,input[type="checkbox"],input[type="radio"],[role="checkbox"],[role="switch"],[role="tab"]';
const controlSelector = `button,[role="button"],input[type="button"],input[type="submit"],${linkSelector},${choiceSelector}`;
class GuideCaptureJourney {
  constructor(targets, record) {
    this.targets = targets;
    this.record = record;
    this.active = false;
    this.path = null;
    this.frame = 0;
    this.observeClick = (event) => {
      var _a;
      if (!event.isTrusted) return;
      this.routeChanged();
      const path = this.path;
      const element = captureTargetFor(event.target);
      if (!path || !(element == null ? void 0 : element.matches(controlSelector))) return;
      const control = element.matches(linkSelector) ? "link" : element.matches(choiceSelector) ? "choice" : "button";
      const targetId = (_a = this.targets().find((item) => item.target.targetContext.pagePath === path && findTarget(item.target) === element)) == null ? void 0 : _a.id;
      const afterClick = this.record({ type: "click", path, control, targetId });
      this.recentClick = { sequence: afterClick, path, time: performance.now() };
      cancelAnimationFrame(this.frame);
      if (control === "link") return;
      const before = document.querySelector(surfaceSelector);
      const alreadyExpanded = element.getAttribute("aria-expanded") === "true";
      this.frame = requestAnimationFrame(() => {
        if (!this.active || guideCapturePath() !== path) return;
        const shown = document.querySelector(surfaceSelector);
        if (shown && shown !== before && captureTargetFor(shown)) {
          this.record({ type: "ui", path, afterClick, surface: shown.getAttribute("role") === "menu" ? "menu" : "dialog" });
        } else if (!alreadyExpanded && element.getAttribute("aria-expanded") === "true") {
          this.record({ type: "ui", path, afterClick, surface: "expanded" });
        }
      });
    };
  }
  activate(previousPath) {
    if (this.active) return;
    this.active = true;
    this.path = previousPath ?? guideCapturePath();
    window.addEventListener("click", this.observeClick, { capture: true, passive: true });
    this.routeChanged();
  }
  stop() {
    if (!this.active) return;
    this.active = false;
    this.recentClick = void 0;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    window.removeEventListener("click", this.observeClick, true);
  }
  routeChanged() {
    if (!this.active) return;
    const from = this.path;
    const to = guideCapturePath();
    this.path = to;
    if (from && to && from !== to) {
      const click = this.recentClick;
      const afterClick = (click == null ? void 0 : click.path) === from && performance.now() - click.time <= 2500 ? click.sequence : void 0;
      this.record({ type: "route", from, to, afterClick });
    }
    if (from !== to) this.recentClick = void 0;
  }
}
const interceptedEvents = ["pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend", "click", "auxclick", "dblclick", "contextmenu", "keydown"];
const hoverEvents = ["pointermove", "pointerover", "pointerout", "pointerenter", "pointerleave", "mousemove", "mouseover", "mouseout", "mouseenter", "mouseleave"];
class GuideCaptureSelection {
  constructor(onSelect) {
    this.onSelect = onSelect;
    this.surface = document.createElement("div");
    this.observer = new MutationObserver(() => {
      if (!this.mutationTimer) this.mutationTimer = window.setTimeout(() => {
        this.mutationTimer = 0;
        this.refresh();
      }, 100);
    });
    this.mutationTimer = 0;
    this.frame = 0;
    this.enabled = false;
    this.targets = [];
    this.markers = /* @__PURE__ */ new Map();
    this.invalidate = () => {
      var _a;
      (_a = this.hover) == null ? void 0 : _a.hide();
      this.refresh();
    };
    this.move = (event) => {
      var _a, _b;
      const path = event.composedPath();
      if (!path.some((node) => node instanceof Element && isMovcuesSurface(node))) event.stopImmediatePropagation();
      if (event.type !== "pointermove") return;
      const element = captureTargetFor(event.target);
      if (element) (_a = this.hover) == null ? void 0 : _a.show(element);
      else (_b = this.hover) == null ? void 0 : _b.hide();
    };
    this.intercept = (event) => {
      const path = event.composedPath();
      if (path.some((node) => node instanceof Element && isMovcuesSurface(node))) return;
      if (event instanceof KeyboardEvent && (!["Enter", " "].includes(event.key) || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || isCaptureTextInput(path) || path.some((node) => node instanceof HTMLSelectElement))) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event instanceof KeyboardEvent && event.repeat) return;
      if (event.type !== "click" && event.type !== "keydown") return;
      const element = captureTargetFor(event.target);
      if (element) this.onSelect(element);
    };
    this.surface.dataset.movcuesPickerOverlay = "";
    document.documentElement.append(this.surface);
    window.addEventListener("scroll", this.invalidate, { capture: true, passive: true });
    window.addEventListener("resize", this.invalidate);
  }
  setEnabled(enabled) {
    var _a;
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    if (enabled) {
      this.hover = new HighlightOverlay();
      for (const type of hoverEvents) window.addEventListener(type, this.move, { capture: true, passive: true });
      window.addEventListener("blur", this.invalidate);
      document.addEventListener("visibilitychange", this.invalidate);
      for (const type of interceptedEvents) window.addEventListener(type, this.intercept, { capture: true, passive: false });
    } else {
      (_a = this.hover) == null ? void 0 : _a.destroy();
      this.hover = void 0;
      for (const type of hoverEvents) window.removeEventListener(type, this.move, true);
      window.removeEventListener("blur", this.invalidate);
      document.removeEventListener("visibilitychange", this.invalidate);
      for (const type of interceptedEvents) window.removeEventListener(type, this.intercept, true);
    }
  }
  setTargets(targets) {
    if (targets === this.targets) return;
    const hadTargets = this.targets.length > 0;
    if (targets.length && !hadTargets) {
      this.observer.observe(document.body ?? document.documentElement, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["class", "id", "hidden", "style", "aria-hidden", "data-testid", "data-test", "data-qa", "data-cy"]
      });
    } else if (!targets.length && hadTargets) {
      this.observer.disconnect();
      clearTimeout(this.mutationTimer);
      this.mutationTimer = 0;
    }
    this.targets = targets;
    const ids = new Set(targets.map((target) => target.id));
    for (const [id, marker] of this.markers) if (!ids.has(id)) {
      marker.remove();
      this.markers.delete(id);
    }
    this.refresh();
  }
  refresh() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.placeMarkers();
    });
  }
  destroy() {
    this.setEnabled(false);
    this.observer.disconnect();
    clearTimeout(this.mutationTimer);
    cancelAnimationFrame(this.frame);
    window.removeEventListener("scroll", this.invalidate, true);
    window.removeEventListener("resize", this.invalidate);
    this.surface.remove();
    this.markers.clear();
  }
  placeMarkers() {
    const path = guideCapturePath();
    this.targets.forEach(({ id, target }, index) => {
      const found = path === target.targetContext.pagePath ? findTarget(target) : null;
      const element = found && !isMovcuesSurface(found) ? found : null;
      const rect = element == null ? void 0 : element.getBoundingClientRect();
      let marker = this.markers.get(id);
      if (!rect || !rect.width || !rect.height || rect.bottom <= 0 || rect.right <= 0 || rect.top >= innerHeight || rect.left >= innerWidth) {
        if (marker) marker.hidden = true;
        return;
      }
      if (!marker) {
        marker = document.createElement("div");
        marker.dataset.movcuesCaptureMarker = id;
        marker.setAttribute("aria-hidden", "true");
        marker.style.cssText = "position:fixed;pointer-events:none;z-index:2147483646;box-sizing:border-box;border:2px solid #2563eb";
        const number = document.createElement("span");
        number.style.cssText = "position:absolute;top:0;left:0;min-width:20px;padding:2px 4px;border-radius:0 0 6px 0;background:#1d4ed8;color:white;font:700 12px/16px system-ui;text-align:center";
        marker.append(number);
        this.surface.append(marker);
        this.markers.set(id, marker);
      }
      marker.hidden = false;
      marker.firstElementChild.textContent = String(index + 1);
      Object.assign(marker.style, { top: `${rect.top}px`, left: `${rect.left}px`, width: `${rect.width}px`, height: `${rect.height}px` });
    });
  }
}
const advanceLabels = {
  unconfigured: "Choose how to advance",
  button: "Guide button",
  element_click: "Website element click",
  element_hover: "Website element hover",
  route: "Observed route change",
  custom_event: "Confirmed application event"
};
class GuidedCaptureController {
  constructor(bridge, session, draft, applied, closed, dock = new EditorDock()) {
    this.bridge = bridge;
    this.draft = draft;
    this.applied = applied;
    this.closed = closed;
    this.dock = dock;
    this.listeners = new AbortController();
    this.route = new RouteObserver();
    this.preview = new ExperienceRenderer();
    this.journey = new GuideCaptureJourney(() => this.checkpoint.targets, (observation) => this.recordObservation(observation));
    this.saveTimer = 0;
    this.ticketRevision = -1;
    this.checkpoint = { mode: "navigate", targets: [] };
    this.checkpointRevision = 0;
    this.prompt = "";
    this.pending = false;
    this.localSaved = false;
    this.checkpointError = false;
    this.index = 0;
    this.state = "loading";
    this.busy = false;
    this.reconnecting = false;
    this.destroyed = false;
    this.flushCheckpoint = () => {
      if (this.state !== "loading") this.writeLocal();
      void this.syncCheckpoint();
    };
    this.preserveModeButtonFocus = (event) => {
      if (this.state !== "capture" || this.busy || event.button !== 0) return;
      const modeButton = event.composedPath().some((node) => node instanceof HTMLButtonElement && node.getRootNode() === this.root && node.hasAttribute("data-mode"));
      if (!modeButton) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    this.handleModeShortcut = (event) => {
      if (this.state !== "capture" || this.busy || !event.cancelable || event.defaultPrevented || event.isComposing || !event.shiftKey || event.altKey || event.ctrlKey || event.metaKey || event.key !== "Tab" && event.key !== "F8") return;
      const path = event.composedPath();
      if (path.some((node) => node instanceof Element && isMovcuesSurface(node))) return;
      if (event.key === "Tab") {
        const matches = (selector2) => path.some((node) => node instanceof Element && node.matches(selector2));
        if (isCaptureTextInput(path) || matches('select,[role="grid"],[role="tree"],[role="toolbar"],[role="tablist"],[aria-keyshortcuts~="Shift+Tab" i]') || !matches('[role="menu"],[role="listbox"]')) return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) this.setMode(this.checkpoint.mode === "navigate" ? "select" : "navigate");
    };
    this.handleClick = (event) => {
      var _a;
      const button = event.target.closest("button");
      if (!button) return;
      const action = button.dataset;
      if ("close" in action) {
        if (!this.busy || this.request) {
          this.flushCheckpoint();
          this.closed();
        }
        return;
      }
      if ("cancel" in action) {
        (_a = this.request) == null ? void 0 : _a.abort();
        return;
      }
      if (this.busy) return;
      if ("reload" in action) {
        void this.restore();
        return;
      }
      if ("refresh" in action) {
        this.plan = void 0;
        this.candidate = void 0;
        void this.restore(true);
        return;
      }
      if ("retry" in action) {
        void this.retryCheckpoint();
        return;
      }
      if ("undoTarget" in action) {
        const last = this.checkpoint.targets[this.checkpoint.targets.length - 1];
        if (last) this.removeTarget(last.id);
      }
      if ("restart" in action && window.confirm("Clear the captured elements and start again?")) this.restart();
      if ("discard" in action && window.confirm("Discard this capture and close the editor?")) void this.discard();
      if (action.mode === "select" || action.mode === "navigate") this.setMode(action.mode);
      if (action.earlier) this.moveTarget(action.earlier, -1);
      if (action.later) this.moveTarget(action.later, 1);
      if (action.remove) this.removeTarget(action.remove);
      if (action.replace) {
        this.replacement = action.replace;
        this.setMode("select");
        this.message("Select the replacement element on this page.");
      }
      if ("compile" in action) void this.compile();
      if ("editCapture" in action) {
        this.state = "capture";
        this.plan = void 0;
        this.message("");
        this.workflowChanged();
        this.update();
      }
      if ("editPlan" in action) {
        this.state = "plan";
        this.candidate = void 0;
        this.preview.destroy();
        this.message("");
        this.workflowChanged();
        this.update();
      }
      if ("previous" in action) this.previewStep(-1);
      if ("next" in action) this.previewStep(1);
      if ("apply" in action) void this.apply();
    };
    this.handleInput = (event) => {
      var _a;
      const input = event.target;
      const { prompt, heading, body, eventName, delay, timeout, hoverDuration } = input.dataset;
      if (prompt !== void 0) {
        this.prompt = input.value;
        this.workflowChanged();
        return;
      }
      const row = input.closest("[data-plan-step]");
      const step = row && ((_a = this.plan) == null ? void 0 : _a.steps[Number(row.dataset.planStep)]);
      if (!step) return;
      if (heading !== void 0) step.heading = input.value;
      if (body !== void 0) step.body = input.value;
      if (eventName !== void 0 && step.advance.type === "custom_event") step.advance.eventName = input.value;
      if (input instanceof HTMLInputElement) {
        if (delay !== void 0) step.delayMs = input.valueAsNumber;
        if (timeout !== void 0 && step.missingTarget) step.missingTarget.timeoutMs = input.valueAsNumber;
        if (hoverDuration !== void 0 && step.advance.type === "element_hover") step.advance.durationMs = input.valueAsNumber;
      }
      this.workflowChanged();
    };
    this.handleChange = (event) => {
      var _a, _b, _c;
      const select = event.target;
      if (!(select instanceof HTMLSelectElement)) return;
      const row = select.closest("[data-plan-step]");
      const index = row ? Number(row.dataset.planStep) : -1;
      const step = (_a = this.plan) == null ? void 0 : _a.steps[index];
      if (!step) return;
      const type = select.value;
      if ("advance" in select.dataset) {
        const firstOther = this.checkpoint.targets.find((item) => item.target.targetContext.pagePath !== this.pathFor(step.targetId));
        step.advance = type === "route" ? { type, targetId: (firstOther == null ? void 0 : firstOther.id) ?? "" } : type === "custom_event" ? { type, eventName: "" } : type === "element_hover" ? { type, durationMs: 500 } : type === "element_click" ? { type } : { type: "button" };
      }
      if ("variant" in select.dataset) {
        step.variant = select.value ? select.value : void 0;
      }
      if ("routeTarget" in select.dataset && step.advance.type === "route") step.advance.targetId = select.value;
      if ("missing" in select.dataset) {
        const action = select.value;
        step.missingTarget = action === "wait" || action === "skip" || action === "dismiss" ? { action, timeoutMs: ((_b = step.missingTarget) == null ? void 0 : _b.timeoutMs) ?? 5e3 } : null;
      }
      this.workflowChanged();
      this.renderPlan();
      (_c = this.root.querySelector(`[data-plan-step="${index}"] [data-${Object.keys(select.dataset)[0].replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase())}]`)) == null ? void 0 : _c.focus();
    };
    this.root = dock.root;
    this.previousKey = `movcues:guide-capture:${draft.experience.id}:${session.sessionId}`;
    this.key = `movcues:guide-capture:${draft.experience.id}`;
    this.revision = draft.version.revision;
  }
  mount() {
    var _a;
    this.dock.host.dataset.movcuesGuideCapture = "";
    this.dock.mount(captureStyles, captureControls, capturePopups);
    const signal = this.listeners.signal;
    this.root.addEventListener("click", this.handleClick, { signal });
    this.root.addEventListener("input", this.handleInput, { signal });
    this.root.addEventListener("change", this.handleChange, { signal });
    (_a = this.root.querySelector("form")) == null ? void 0 : _a.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.planGuide();
    });
    this.selection = new GuideCaptureSelection((element) => this.select(element));
    this.unsubscribe = this.route.onChange(() => {
      var _a2;
      this.journey.routeChanged();
      (_a2 = this.selection) == null ? void 0 : _a2.refresh();
      if (this.state === "preview") this.renderPreview();
      this.writeLocal();
    });
    window.addEventListener("pagehide", this.flushCheckpoint);
    window.addEventListener("keydown", this.handleModeShortcut, true);
    window.addEventListener("pointerdown", this.preserveModeButtonFocus, true);
    window.addEventListener("mousedown", this.preserveModeButtonFocus, true);
    this.route.start();
    this.update();
    void this.restore();
  }
  expire() {
    var _a, _b, _c;
    if (this.state === "expired") return;
    this.removeModeListeners();
    (_a = this.request) == null ? void 0 : _a.abort();
    this.journey.stop();
    clearTimeout(this.saveTimer);
    (_b = this.selection) == null ? void 0 : _b.destroy();
    this.selection = void 0;
    this.preview.destroy();
    (_c = this.unsubscribe) == null ? void 0 : _c.call(this);
    this.route.stop();
    this.state = "expired";
    this.busy = false;
    this.message("This editor session expired. Resume Guided Capture from the dashboard to continue with your saved selections.");
    this.update();
  }
  setReconnecting(reconnecting) {
    this.reconnecting = reconnecting;
    this.updateDockStatus();
  }
  destroy(keepDock = false) {
    var _a, _b, _c;
    this.listeners.abort();
    window.removeEventListener("pagehide", this.flushCheckpoint);
    this.removeModeListeners();
    this.journey.stop();
    clearTimeout(this.saveTimer);
    this.destroyed = true;
    (_a = this.request) == null ? void 0 : _a.abort();
    (_b = this.selection) == null ? void 0 : _b.destroy();
    this.preview.destroy();
    (_c = this.unsubscribe) == null ? void 0 : _c.call(this);
    this.route.stop();
    delete this.dock.host.dataset.movcuesGuideCapture;
    if (!keepDock) this.dock.destroy();
  }
  async restore(discardLocal = false) {
    this.toggle("[data-reload]", false);
    this.journey.stop();
    this.preview.destroy();
    this.candidate = void 0;
    this.message("Restoring capture…");
    const local = discardLocal ? null : this.readLocal();
    try {
      const remote = await this.bridge.loadCapture();
      if (this.destroyed || this.state === "expired") return;
      this.adopt(remote);
      this.state = "capture";
      this.navigationPath = local == null ? void 0 : local.navigationPath;
      if ((local == null ? void 0 : local.pending) && !sameCheckpoint(local.checkpoint, this.checkpoint)) {
        if (local.baseRevision === remote.checkpointRevision || local.sending && sameCheckpoint(local.sending, this.checkpoint)) {
          this.checkpoint = local.checkpoint;
          this.pending = true;
          void this.syncCheckpoint();
        } else {
          this.checkpoint = local.checkpoint;
          this.pending = true;
          this.checkpointError = true;
          this.message("A newer checkpoint is available. Load it to continue, or keep this tab open to review your local selections.");
        }
      }
      const workflow = this.checkpoint.workflow;
      this.prompt = (workflow == null ? void 0 : workflow.prompt) ?? (local == null ? void 0 : local.prompt) ?? "";
      const field = this.root.querySelector("[data-prompt]");
      if (field) field.value = this.prompt;
      this.plan = (workflow == null ? void 0 : workflow.plan) ? structuredClone(workflow.plan) : void 0;
      if (this.plan && (workflow == null ? void 0 : workflow.stage) !== "capture") {
        this.state = "plan";
        this.renderPlan();
      }
      if (!this.checkpointError) this.message("");
      this.renderTargets();
      this.update();
      if (this.plan) this.dock.show("generate");
      this.writeLocal();
      if (this.plan && (workflow == null ? void 0 : workflow.draftRevision) !== this.revision) {
        this.message("The guide draft changed. Review your restored plan before generating a fresh preview.");
      } else if ((workflow == null ? void 0 : workflow.stage) === "preview" && !this.checkpointError && !this.busy) {
        await this.compile(workflow.previewStepId);
      }
    } catch (error) {
      if (this.destroyed) return;
      this.report(error);
      if (this.state !== "expired") this.toggle("[data-reload]", true);
    }
  }
  adopt(remote) {
    var _a;
    const fresh = remote.checkpointRevision === 0 && !remote.targets.length && !((_a = remote.observations) == null ? void 0 : _a.length) && !remote.workflow;
    this.checkpoint = { mode: fresh ? "navigate" : remote.mode, targets: remote.targets, observations: remote.observations, workflow: remote.workflow };
    this.revision = remote.revision;
    this.checkpointRevision = remote.checkpointRevision;
    this.pending = false;
    this.checkpointError = false;
    this.sending = void 0;
  }
  readLocal() {
    var _a;
    try {
      const item = JSON.parse(sessionStorage.getItem(this.key) ?? sessionStorage.getItem(this.previousKey) ?? "null");
      if (item && typeof item.prompt === "string" && Number.isInteger(item.baseRevision) && Array.isArray((_a = item.checkpoint) == null ? void 0 : _a.targets)) return item;
    } catch {
    }
    return null;
  }
  writeLocal() {
    try {
      const local = {
        checkpoint: this.checkpoint,
        baseRevision: this.checkpointRevision,
        pending: this.pending,
        sending: this.sending,
        prompt: this.prompt,
        navigationPath: this.state === "capture" && this.checkpoint.mode === "navigate" ? guideCapturePath() : void 0
      };
      sessionStorage.setItem(this.key, JSON.stringify(local));
      this.localSaved = true;
    } catch {
      this.localSaved = false;
    }
  }
  recordObservation(observation) {
    var _a;
    const history2 = this.checkpoint.observations ?? [];
    const sequence = (((_a = history2[history2.length - 1]) == null ? void 0 : _a.sequence) ?? 0) + 1;
    this.checkpoint = { ...this.checkpoint, observations: [...history2.slice(-31), { ...observation, sequence }] };
    this.queueCheckpoint();
    return sequence;
  }
  workflowChanged() {
    var _a, _b;
    if (this.state === "expired" || this.state === "loading") return;
    this.checkpoint = { ...this.checkpoint, workflow: {
      stage: this.state,
      prompt: this.prompt,
      draftRevision: this.revision,
      plan: this.plan ? structuredClone(this.plan) : void 0,
      previewStepId: this.state === "preview" ? (_b = (_a = this.candidate) == null ? void 0 : _a.definition.steps[this.index]) == null ? void 0 : _b.id : void 0
    } };
    this.queueCheckpoint();
  }
  queueCheckpoint() {
    this.pending = true;
    this.writeLocal();
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => void this.syncCheckpoint(), 200);
  }
  checkpointChanged(checkpoint) {
    this.checkpoint = checkpoint;
    this.pending = true;
    this.writeLocal();
    this.renderTargets();
    this.update();
    void this.syncCheckpoint();
  }
  async syncCheckpoint() {
    clearTimeout(this.saveTimer);
    if (this.checkpointError || this.destroyed || this.state === "expired") return false;
    if (this.inFlight) {
      const saved2 = await this.inFlight;
      return saved2 && (this.pending ? this.syncCheckpoint() : true);
    }
    if (!this.pending) return true;
    const snapshot = this.checkpoint;
    this.sending = snapshot;
    this.writeLocal();
    const operation = this.bridge.saveCapture(snapshot, this.checkpointRevision).then((remote) => {
      this.checkpointRevision = remote.checkpointRevision;
      this.pending = snapshot !== this.checkpoint;
      this.sending = void 0;
      this.writeLocal();
      return true;
    }).catch((error) => {
      if (!this.destroyed) {
        this.checkpointError = true;
        this.report(error);
      }
      return false;
    });
    this.inFlight = operation;
    this.update();
    const saved = await operation;
    this.inFlight = void 0;
    if (!this.destroyed) this.update();
    return saved && (this.pending ? this.syncCheckpoint() : true);
  }
  async retryCheckpoint() {
    try {
      const remote = await this.bridge.loadCapture();
      if (this.destroyed || this.state === "expired") return;
      if (sameCheckpoint(remote, this.checkpoint)) {
        this.adopt(remote);
        this.writeLocal();
      } else if (remote.checkpointRevision === this.checkpointRevision || this.sending && sameCheckpoint(this.sending, remote)) {
        this.revision = remote.revision;
        this.checkpointRevision = remote.checkpointRevision;
        this.checkpointError = false;
        await this.syncCheckpoint();
      } else {
        this.message("A newer checkpoint exists. Load it before making further changes.");
        return;
      }
      if (!this.checkpointError && this.state === "capture") this.message("");
      this.update();
    } catch (error) {
      this.report(error);
    }
  }
  select(element) {
    const path = guideCapturePath();
    if (!path) {
      this.message("This URL contains a route that Guided Capture cannot store safely. Choose another page.");
      return;
    }
    const selected = this.checkpoint.targets;
    if (selected.length >= 20 && !this.replacement) {
      this.message("You can capture up to 20 elements. Remove an element to continue.");
      return;
    }
    try {
      const id = this.replacement ?? "c-" + Array.from(crypto.getRandomValues(new Uint32Array(3)), (part) => part.toString(36)).join("-");
      const target = describeCaptureTarget(element, id, path);
      if (selected.some((item) => item.id !== id && item.target.targetContext.pagePath === path && item.target.primarySelector === target.target.primarySelector)) {
        this.message("This element is already in your capture.");
        return;
      }
      const targets = this.replacement ? selected.map((item) => item.id === id ? target : item) : [...selected, target];
      this.replacement = void 0;
      this.message("");
      this.checkpointChanged({ ...this.checkpoint, targets });
      this.recordObservation({ type: "target", path, targetId: id });
    } catch (error) {
      this.report(error);
    }
  }
  moveTarget(id, offset) {
    var _a;
    const list = [...this.checkpoint.targets];
    const from = list.findIndex((item) => item.id === id);
    const to = from + offset;
    if (from < 0 || to < 0 || to >= list.length) return;
    [list[from], list[to]] = [list[to], list[from]];
    this.checkpointChanged({ ...this.checkpoint, targets: list });
    (_a = this.root.querySelector(`[data-${offset < 0 ? "earlier" : "later"}="${id}"]:not(:disabled)`)) == null ? void 0 : _a.focus();
  }
  renderTargets() {
    const { targets } = this.checkpoint;
    const list = this.root.querySelector("[data-targets]");
    if (!list) return;
    list.innerHTML = targets.length ? targets.map(({ id, target }, index) => {
      const name = captureHtml(target.label ?? target.role ?? target.tagName);
      const warning = target.reliability !== "reliable";
      return `<li><div class="list-head"><span class="number">${index + 1}</span><strong>${name}</strong></div>
        <small>${captureHtml(target.targetContext.pagePath)}</small>
        <small class="${warning ? "warning" : ""}">${target.reliability === "fragile" ? "Fragile selector · page layout changes may break this target" : target.reliability === "moderate" ? "Moderate reliability · verify after layout changes" : "Reliable selector"}</small>
        <div class="row">
          <button type="button" data-earlier="${id}" aria-label="Move element ${index + 1} earlier" ${index === 0 ? "disabled" : ""}>↑</button>
          <button type="button" data-later="${id}" aria-label="Move element ${index + 1} later" ${index === targets.length - 1 ? "disabled" : ""}>↓</button>
          <button type="button" data-replace="${id}" aria-label="Replace element ${index + 1}">Replace</button>
          <button type="button" data-remove="${id}" aria-label="Remove element ${index + 1}">Remove</button>
        </div></li>`;
    }).join("") : '<li class="muted">Select the first element in the workflow.</li>';
  }
  setMode(mode) {
    if (this.state !== "capture" || this.busy || this.checkpoint.mode === mode) return;
    if (mode === "navigate") this.replacement = void 0;
    else this.journey.routeChanged();
    this.checkpointChanged({ ...this.checkpoint, mode });
  }
  removeModeListeners() {
    window.removeEventListener("keydown", this.handleModeShortcut, true);
    window.removeEventListener("pointerdown", this.preserveModeButtonFocus, true);
    window.removeEventListener("mousedown", this.preserveModeButtonFocus, true);
  }
  removeTarget(id) {
    if (this.replacement === id) this.replacement = void 0;
    this.checkpointChanged({ ...this.checkpoint, targets: this.checkpoint.targets.filter((item) => item.id !== id) });
  }
  restart() {
    this.replacement = void 0;
    this.plan = void 0;
    this.prompt = "";
    const field = this.root.querySelector("[data-prompt]");
    if (field) field.value = "";
    this.message("");
    this.checkpointChanged({ mode: "navigate", targets: [] });
  }
  async discard() {
    this.busy = true;
    this.restart();
    const saved = await this.syncCheckpoint();
    if (this.destroyed) return;
    this.busy = false;
    this.update();
    if (!saved) return;
    try {
      sessionStorage.removeItem(this.key);
      sessionStorage.removeItem(this.previousKey);
    } catch {
    }
    this.closed();
  }
  async planGuide() {
    if (this.busy || this.state !== "capture" || !this.checkpoint.targets.length || !this.prompt.trim()) return;
    await this.run("Geo is planning your guide…", async (signal) => {
      if (!await this.syncCheckpoint() || signal.aborted) return;
      const { plan } = await this.bridge.planCapture({ ...this.revisions(), prompt: this.prompt.trim() }, signal);
      if (signal.aborted || this.destroyed) return;
      this.plan = plan;
      this.state = "plan";
      this.workflowChanged();
      this.renderPlan();
      this.message("");
    });
  }
  revisions() {
    return { revision: this.revision, checkpointRevision: this.checkpointRevision };
  }
  renderPlan() {
    const container = this.root.querySelector("[data-plan-steps]");
    if (!container || !this.plan) return;
    container.innerHTML = this.plan.steps.map((step, index) => {
      const target = this.checkpoint.targets.find((target2) => target2.id === step.targetId);
      const name = target ? `Anchored tooltip · ${target.target.label ?? target.target.tagName} · ${target.target.targetContext.pagePath}` : "Modal";
      const advance = step.advance;
      const variants = step.pattern === "anchored_card" ? [["action", "Action tooltip"], ["information", "Informational tooltip"]] : index === 0 ? [["welcome", "Welcome modal"]] : index === this.plan.steps.length - 1 ? [["completion", "Completion modal"]] : [];
      const types = ["button", "route", "custom_event"];
      if (step.pattern === "anchored_card" && index < this.plan.steps.length - 1) types.splice(1, 0, "element_click", "element_hover");
      if (advance.type === "unconfigured") types.unshift("unconfigured");
      return `<fieldset data-plan-step="${index}"><legend>${index + 1}. ${captureHtml(name)}</legend>
        <small>${captureHtml(step.purpose)}</small>
        <label>Heading <input maxlength="140" data-heading value="${captureHtml(step.heading)}"></label>
        <label>Description <textarea maxlength="500" rows="2" data-body>${captureHtml(step.body)}</textarea></label>
        ${advance.type === "unconfigured" ? `<small class="warning">${captureHtml(advance.reason)}</small>` : ""}
        ${variants.length ? `<label>Template <select data-variant><option value="">Automatic</option>${variants.map(([key, label]) => `<option value="${key}" ${step.variant === key ? "selected" : ""}>${label}</option>`).join("")}</select></label>` : ""}
        <label>Advance when <select data-advance>${types.map((type) => `<option value="${type}" ${advance.type === type ? "selected" : ""}>${advanceLabels[type]}</option>`).join("")}</select></label>
        ${advance.type === "route" ? this.routeOptions(step, advance.targetId) : ""}
        ${advance.type === "custom_event" ? `<label>Verified event name <input maxlength="200" data-event-name value="${captureHtml(advance.eventName)}"></label>` : ""}
        ${advance.type === "element_hover" ? `<label>Hover duration (ms) <input type="number" min="100" max="60000" data-hover-duration value="${advance.durationMs ?? 500}"></label>` : ""}
        <label>Delay (ms) <input type="number" min="0" max="30000" data-delay value="${step.delayMs}"></label>
        ${step.pattern === "anchored_card" ? this.missingTargetOptions(step) : ""}
        </fieldset>`;
    }).join("");
  }
  routeOptions(step, targetId) {
    const routes = this.checkpoint.targets.filter((target) => target.target.targetContext.pagePath !== this.pathFor(step.targetId));
    const options = routes.map(({ id, target }) => `<option value="${id}" ${id === targetId ? "selected" : ""}>${captureHtml(target.targetContext.pagePath)}</option>`);
    return `<label>Destination <select data-route-target><option value="">Choose a captured page</option>${options.join("")}</select></label>`;
  }
  missingTargetOptions(step) {
    const options = ["", "wait", "skip", "dismiss"].map((action) => {
      var _a;
      return `<option value="${action}" ${action === (((_a = step.missingTarget) == null ? void 0 : _a.action) ?? "") ? "selected" : ""}>${action || "Use default"}</option>`;
    });
    return `<label>If the element is missing <select data-missing>${options.join("")}</select></label>
      ${step.missingTarget ? `<label>Target timeout (ms) <input type="number" min="100" max="60000" data-timeout value="${step.missingTarget.timeoutMs}"></label>` : ""}`;
  }
  pathFor(id) {
    var _a;
    return (_a = this.checkpoint.targets.find((item) => item.id === id)) == null ? void 0 : _a.target.targetContext.pagePath;
  }
  async compile(restoredStepId) {
    const plan = this.plan;
    if (!plan || this.busy) return;
    if (plan.steps.some((step) => step.advance.type === "unconfigured")) {
      this.message("Choose how to advance each step marked for configuration.");
      return;
    }
    await this.run("Generating an editable guide…", async (signal) => {
      if (!await this.syncCheckpoint() || signal.aborted) return;
      const revisions = this.revisions();
      const candidate = await this.bridge.previewCapture({ ...revisions, plan }, signal);
      if (signal.aborted || this.destroyed) return;
      this.candidate = candidate;
      this.ticketRevision = revisions.checkpointRevision;
      this.index = Math.max(0, candidate.definition.steps.findIndex((step) => step.id === restoredStepId));
      this.state = "preview";
      if (!restoredStepId) this.workflowChanged();
      this.message("");
      this.renderPreview();
    });
  }
  previewStep(offset) {
    const index = this.index + offset;
    if (!this.candidate || index < 0 || index >= this.candidate.definition.steps.length) return;
    this.index = index;
    this.workflowChanged();
    this.renderPreview();
    this.update();
  }
  renderPreview() {
    var _a, _b, _c, _d;
    if (!this.candidate) return;
    const { definition } = this.candidate;
    const step = definition.steps[this.index];
    const path = (_b = (_a = step.target) == null ? void 0 : _a.targetContext) == null ? void 0 : _b.pagePath;
    const planned = (_c = this.plan) == null ? void 0 : _c.steps[this.index];
    const advance = planned == null ? void 0 : planned.advance;
    const details = this.root.querySelector("[data-preview-details]");
    const targetStatus = this.root.querySelector("[data-preview-target]");
    const destination = (advance == null ? void 0 : advance.type) === "route" ? this.pathFor(advance.targetId) : void 0;
    const observed = destination && ((_d = this.checkpoint.observations) == null ? void 0 : _d.some((item) => item.type === "route" && item.to === destination && (!path || item.from === path)));
    if (details && advance) {
      const how = destination ? `${advanceLabels[advance.type]} to ${destination} · ${observed ? "observed during capture" : "author-configured route"}` : advance.type === "custom_event" ? `${advanceLabels[advance.type]} “${advance.eventName}”` : advanceLabels[advance.type];
      details.textContent = `${path ?? "Modal without an anchor"} · ${how}`;
    }
    if (targetStatus) targetStatus.textContent = path ? "Locating target…" : "Target-free modal";
    const position = this.root.querySelector("[data-preview-position]");
    if (position) position.textContent = `${this.index + 1} of ${definition.steps.length} · ${step.label ?? step.content.heading}`;
    this.preview.destroy();
    if (path && guideCapturePath() !== path) {
      if (targetStatus) targetStatus.textContent = "Target is on a different page";
      this.message(`Navigate to ${path} in your application to see this tooltip.`);
      return;
    }
    this.message("");
    const noop = () => {
    };
    const inspection = { ...definition, steps: definition.steps.map((item) => item.id !== step.id ? item : {
      ...item,
      advance: { type: "button" },
      presentation: void 0
    }) };
    this.preview.render({ id: this.draft.experience.id, versionId: this.draft.version.id, kind: "guide", widgetType: null, priority: 0, definition: inspection }, {
      onVisible: () => {
        if (targetStatus && path) targetStatus.textContent = "Target found";
      },
      onDismiss: noop,
      onAction: noop,
      onComplete: noop,
      onUnavailable: () => {
        if (targetStatus) targetStatus.textContent = "Target missing";
        this.message("The target is missing on this page. You can return to capture and replace it.");
      }
    }, step.id);
  }
  async apply() {
    const candidate = this.candidate;
    const plan = this.plan;
    if (!candidate || !plan || this.busy) return;
    this.busy = true;
    this.message("Applying the guide to your draft…");
    this.update();
    try {
      if (!await this.syncCheckpoint() || this.destroyed) return;
      const revisions = this.revisions();
      if (this.ticketRevision !== revisions.checkpointRevision) {
        const fresh = await this.bridge.previewCapture({ ...revisions, plan }, AbortSignal.timeout(15e3));
        this.candidate = fresh;
        this.ticketRevision = revisions.checkpointRevision;
      }
      const { version } = await this.bridge.applyCapture({ ...revisions, plan, previewTicket: this.candidate.previewTicket });
      if (!this.destroyed) this.finish(version);
    } catch (error) {
      if (this.destroyed) return;
      let latest;
      try {
        latest = await this.bridge.load();
      } catch {
      }
      if (latest && !latest.guidedCapture && latest.version.revision === this.revision + 1 && JSON.stringify(latest.version.definition) === JSON.stringify(candidate.definition)) {
        this.finish(latest.version);
        return;
      }
      this.report(error);
      if (error instanceof CaptureRequestError && ["capture_conflict", "draft_conflict", "stale_preview"].includes(error.code ?? "")) {
        this.preview.destroy();
        this.candidate = void 0;
        this.plan = void 0;
        await this.restore();
        this.message("The draft or checkpoint changed. Review the recovered work before generating a fresh preview.");
      }
    } finally {
      this.busy = false;
      if (!this.destroyed) this.update();
    }
  }
  finish(version) {
    try {
      sessionStorage.removeItem(this.key);
      sessionStorage.removeItem(this.previousKey);
    } catch {
    }
    this.applied(version);
  }
  async run(message, task) {
    const request = new AbortController();
    this.request = request;
    this.busy = true;
    this.message(message);
    this.update();
    try {
      await task(request.signal);
      if (request.signal.aborted && this.state !== "expired" && !this.destroyed) this.message("Request canceled. Your capture is still available.");
    } catch (error) {
      if (!this.destroyed) {
        if (request.signal.aborted && this.state !== "expired") this.message("Request canceled. Your capture is still available.");
        else if (!request.signal.aborted) {
          if (error instanceof CaptureRequestError && error.code === "capture_conflict") {
            this.plan = void 0;
            this.candidate = void 0;
            await this.restore();
            this.message("The draft or checkpoint changed. Review the recovered work before generating a fresh preview.");
          } else this.report(error);
        }
      }
    } finally {
      this.request = void 0;
      this.busy = false;
      if (!this.destroyed) this.update();
    }
  }
  report(error) {
    if (error instanceof EditorSessionExpiredError) {
      this.expire();
      return;
    }
    this.message(error instanceof Error ? error.message : "Guided Capture could not continue. Try again.");
  }
  toggle(selector2, shown) {
    const element = this.root.querySelector(selector2);
    if (element) element.hidden = !shown;
  }
  message(text) {
    for (const status of this.root.querySelectorAll("[data-message],[data-workflow-message]")) {
      status.textContent = text;
      status.hidden = !text;
    }
    this.updateDockStatus();
  }
  update() {
    var _a, _b, _c, _d;
    this.toggle("[data-capture-modes]", this.state === "capture");
    this.toggle("[data-capture-actions]", this.state === "capture");
    this.toggle("[data-capture-review]", this.state === "plan" || this.state === "preview");
    for (const selector2 of ["[data-previous]", "[data-next]", "[data-preview-position]"]) this.toggle(selector2, this.state === "preview");
    const stage = this.root.querySelector("[data-capture-stage]");
    const mode = this.state === "capture" ? this.checkpoint.mode : this.state;
    this.dock.setMode(mode);
    if (stage) stage.textContent = this.state === "preview" ? "Preview" : "Plan";
    const count = this.root.querySelector("[data-capture-count]");
    const total = this.checkpoint.targets.length;
    const label = `${total} element${total === 1 ? "" : "s"}`;
    if (count && count.textContent !== label) {
      count.textContent = label;
      (_a = count.animate) == null ? void 0 : _a.call(count, [{ opacity: 0.45 }, { opacity: 1 }], { duration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 200 });
    }
    const generate = this.root.querySelector("[data-generate]");
    if (generate) generate.disabled = this.busy || !total || this.checkpointError;
    const undo = this.root.querySelector("[data-undo-target]");
    if (undo) undo.disabled = this.busy || !total;
    this.toggle("[data-capture]", this.state === "capture");
    this.toggle("[data-plan-panel]", this.state === "plan");
    this.toggle("[data-preview]", this.state === "preview");
    this.toggle("[data-retry]", this.checkpointError);
    this.toggle("[data-refresh]", this.checkpointError);
    this.toggle("[data-cancel]", Boolean(this.request));
    const active = this.state === "capture" && this.checkpoint.mode === "select" && !this.busy;
    (_b = this.selection) == null ? void 0 : _b.setEnabled(active);
    (_c = this.selection) == null ? void 0 : _c.setTargets(this.state === "capture" ? this.checkpoint.targets : []);
    if (this.state === "capture" && this.checkpoint.mode === "navigate" && !this.busy) {
      const path = this.navigationPath;
      this.navigationPath = void 0;
      this.journey.activate(path);
    } else this.journey.stop();
    const instructions = this.root.querySelector("[data-instructions]");
    if (instructions) instructions.textContent = this.checkpoint.mode === "select" ? "Select Elements mode. Click the elements you want to capture." : "Navigate mode. Use your website as usual.";
    this.root.querySelectorAll("[data-mode]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.mode === this.checkpoint.mode));
      button.disabled = this.busy;
    });
    const checkpoint = this.root.querySelector("[data-checkpoint-details]");
    if (checkpoint) checkpoint.textContent = this.checkpointError ? this.localSaved ? "Saved in this tab. The server checkpoint needs attention." : "The latest selection could not be saved. Keep this tab open and retry." : this.inFlight || this.pending ? "Saving capture…" : this.checkpoint.targets.length ? "Capture saved" : "";
    this.updateDockStatus();
    const planButton = this.root.querySelector("[data-plan]");
    if (planButton) planButton.disabled = this.busy || !this.checkpoint.targets.length || this.checkpointError;
    this.root.querySelectorAll("[data-apply],[data-edit-plan],[data-compile],[data-edit-capture],[data-prompt],[data-plan-steps] input,[data-plan-steps] textarea,[data-plan-steps] select").forEach((control) => {
      control.disabled = this.busy || control.matches("[data-apply],[data-compile]") && this.checkpointError;
    });
    const previous = this.root.querySelector("[data-previous]");
    const next = this.root.querySelector("[data-next]");
    if (previous) previous.disabled = this.busy || this.index === 0;
    if (next) next.disabled = this.busy || this.index >= (((_d = this.candidate) == null ? void 0 : _d.definition.steps.length) ?? 0) - 1;
  }
  updateDockStatus() {
    var _a, _b;
    const status = this.root.querySelector("[data-capture-status]");
    const label = this.root.querySelector("[data-checkpoint]");
    if (!status || !label) return;
    const message = (_a = this.root.querySelector("[data-message]")) == null ? void 0 : _a.textContent;
    const working = this.busy || this.inFlight || this.pending && !this.checkpointError;
    const attention = this.checkpointError || this.state === "expired" || Boolean(message && !working && message !== "Restoring capture…");
    status.classList.add("dock-status");
    const progress = this.busy && this.request ? this.state === "capture" ? "Planning…" : "Generating…" : "Saving…";
    status.dataset.tone = attention ? "warn" : working || this.reconnecting ? "busy" : "ok";
    label.textContent = this.state === "expired" ? "Expired" : attention ? "Review status" : working ? progress : this.reconnecting ? "Reconnecting…" : this.state === "loading" ? "Restoring…" : this.checkpoint.targets.length ? "Capture saved" : "Ready";
    status.title = message || label.textContent;
    (_b = this.root.querySelector("[data-editor-dock]")) == null ? void 0 : _b.toggleAttribute("data-geo-thinking", this.busy);
  }
}
function sameCheckpoint(left, right) {
  const canonical = (state) => JSON.stringify(
    { mode: state.mode, targets: state.targets, observations: state.observations, workflow: state.workflow },
    (_key, value) => value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]])) : value
  );
  return canonical(left) === canonical(right);
}
function editorSelection(root) {
  var _a;
  return ((_a = root.getSelection) == null ? void 0 : _a.call(root)) ?? window.getSelection();
}
function editorRange(root) {
  const selection = editorSelection(root);
  if (!selection) return null;
  const composed = selection;
  if (composed.getComposedRanges) {
    try {
      const value = composed.getComposedRanges({ shadowRoots: [root] })[0];
      if (value && root.contains(value.startContainer) && root.contains(value.endContainer)) {
        const range = document.createRange();
        range.setStart(value.startContainer, value.startOffset);
        range.setEnd(value.endContainer, value.endOffset);
        return range;
      }
    } catch {
    }
  }
  return selection.rangeCount ? selection.getRangeAt(0) : null;
}
function setEditorRange(root, range) {
  const selection = editorSelection(root);
  if (!selection) return;
  if (selection.setBaseAndExtent) selection.setBaseAndExtent(range.startContainer, range.startOffset, range.endContainer, range.endOffset);
  else {
    selection.removeAllRanges();
    selection.addRange(range);
  }
}
const SELECTABLE = "[data-movcues-content],[data-movcues-action-id],img";
const MAX_HISTORY_BYTES = 2e6;
function componentPlainText(element) {
  const readChildren = (parent) => {
    let result = "";
    for (const node of Array.from(parent.childNodes)) {
      if (node.nodeType === Node.TEXT_NODE) {
        result += node.textContent ?? "";
        continue;
      }
      if (node instanceof Element && node.tagName === "BR") {
        result += "\n";
        continue;
      }
      const block = node instanceof Element && /^(LI|P|DIV|UL|OL)$/.test(node.tagName);
      if (block && result && !result.endsWith("\n")) result += "\n";
      result += readChildren(node);
      if (block && !result.endsWith("\n")) result += "\n";
    }
    return result;
  };
  return readChildren(element).trim();
}
const ALIGNMENT_CLASSES = ["movcues-align-left", "movcues-align-center", "movcues-align-right"];
class OnsiteContentEditor {
  constructor(root, builder, content, callbacks) {
    this.root = root;
    this.builder = builder;
    this.content = content;
    this.callbacks = callbacks;
    this.selected = null;
    this.hovered = null;
    this.frame = 0;
    this.composing = false;
    this.savedRange = null;
    this.history = [];
    this.transactionTimer = 0;
    this.pending = false;
    this.errors = [];
    this.fieldErrors = /* @__PURE__ */ new Map();
    this.deferredFinish = false;
    this.tabStops = /* @__PURE__ */ new Map();
    this.historyIndex = -1;
    this.onFocus = (event) => {
      const component = this.componentFrom(event);
      if (!component || component === this.selected || this.composing) return;
      this.finishEditing(true);
      this.selected = component;
      this.savedRange = null;
      this.renderOutline();
      this.emitSelection();
    };
    this.onPointerOver = (event) => {
      const component = this.componentFrom(event);
      if (!component || component === this.hovered) return;
      this.hovered = component;
      this.renderOutline();
    };
    this.onPointerOut = (event) => {
      var _a;
      const related = event.relatedTarget;
      if (related instanceof Node && ((_a = this.hovered) == null ? void 0 : _a.contains(related))) return;
      this.hovered = null;
      this.renderOutline();
    };
    this.onClick = (event) => {
      const component = this.componentFrom(event);
      if (!component) {
        this.finishEditing(true);
        return;
      }
      if (component === this.selected && this.isEditing()) {
        if (event.target.closest("a")) event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      if (this.composing) return;
      this.finishEditing(true);
      this.selected = component;
      this.savedRange = null;
      this.renderOutline();
      this.emitSelection();
    };
    this.onDoubleClick = (event) => {
      const component = this.componentFrom(event);
      if (!component || this.composing) return;
      event.stopImmediatePropagation();
      if (component === this.selected && this.isEditing()) return;
      this.finishEditing(true);
      this.selected = component;
      this.editSelected();
    };
    this.onOutsidePointer = (event) => {
      const path = event.composedPath();
      if (path.includes(this.root.host) || path.some((node) => node instanceof HTMLElement && node.hasAttribute("data-movcues-editor"))) return;
      this.finishEditing(true);
    };
    this.onInput = (event) => {
      var _a;
      if (!((_a = this.selected) == null ? void 0 : _a.contains(event.target)) || this.composing) return;
      this.sanitizeActive();
      this.rememberSelection();
      this.commit(true);
    };
    this.onCompositionStart = () => {
      this.beforeOperation();
      this.composing = true;
    };
    this.onCompositionEnd = () => {
      this.composing = false;
      this.sanitizeActive();
      this.rememberSelection();
      this.commit();
      if (this.deferredFinish) {
        this.deferredFinish = false;
        this.finishEditing(true);
      }
    };
    this.onBeforeInput = (event) => {
      const input = event;
      if (/^(insertFromDrop|insertFromPaste|insertHTML)$/.test(input.inputType)) event.preventDefault();
      const formatting = { formatBold: "strong", formatItalic: "em", formatUnderline: "u" };
      if (input.inputType in formatting) {
        event.preventDefault();
        this.rememberSelection();
        this.formatInline(formatting[input.inputType]);
      }
    };
    this.onDrop = (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    this.onKeyDown = (event) => {
      const keyEvent = event;
      if (this.composing || keyEvent.isComposing || keyEvent.keyCode === 229) return;
      if ((keyEvent.ctrlKey || keyEvent.metaKey) && keyEvent.key.toLowerCase() === "a" && this.isEditing() && this.selected) {
        keyEvent.preventDefault();
        const range = document.createRange();
        range.selectNodeContents(this.selected);
        setEditorRange(this.root, range);
        this.savedRange = range.cloneRange();
        return;
      }
      if ((keyEvent.key === "Enter" || keyEvent.key === " ") && this.selected && !this.isEditing() && this.selectionKind(this.selected) !== "image") {
        keyEvent.preventDefault();
        this.editSelected();
        return;
      }
      if (keyEvent.key === "Escape") {
        keyEvent.preventDefault();
        const component = this.selected;
        this.deselect();
        component == null ? void 0 : component.focus({ preventScroll: true });
        return;
      }
      if ((keyEvent.ctrlKey || keyEvent.metaKey) && keyEvent.key.toLowerCase() === "z") {
        keyEvent.preventDefault();
        keyEvent.shiftKey ? this.redo() : this.undo();
        return;
      }
      if ((keyEvent.ctrlKey || keyEvent.metaKey) && keyEvent.key.toLowerCase() === "y") {
        keyEvent.preventDefault();
        this.redo();
        return;
      }
      if (keyEvent.key === "Enter" && this.selected && (this.selected.matches("[data-movcues-content=heading]") || this.selected.matches("[data-movcues-action-id]"))) {
        keyEvent.preventDefault();
        this.finishEditing(true);
      }
    };
    this.onPaste = (event) => {
      var _a, _b;
      if (!this.isEditing() || this.composing) return;
      const paste = event;
      const text = (_a = paste.clipboardData) == null ? void 0 : _a.getData("text/plain");
      if (text === void 0) return;
      const range = editorRange(this.root);
      if (!range || !((_b = this.selected) == null ? void 0 : _b.contains(range.commonAncestorContainer))) return;
      paste.preventDefault();
      this.beforeOperation();
      range.deleteContents();
      const node = document.createTextNode(text);
      range.insertNode(node);
      range.setStartAfter(node);
      range.collapse(true);
      setEditorRange(this.root, range);
      this.savedRange = range.cloneRange();
      this.commit();
    };
    this.rememberSelection = () => {
      var _a;
      const range = editorRange(this.root);
      if (range && ((_a = this.selected) == null ? void 0 : _a.contains(range.commonAncestorContainer))) this.savedRange = range.cloneRange();
    };
    this.scheduleOutline = () => {
      cancelAnimationFrame(this.frame);
      this.frame = requestAnimationFrame(() => this.renderOutline());
    };
    this.surface = root.querySelector("[data-movcues-builder-surface]");
    this.style = document.createElement("style");
    this.style.dataset.movcuesAuthoringStyle = "";
    this.style.textContent = `[data-movcues-authoring-outline]{position:fixed;z-index:2147483646;pointer-events:none;border:1.5px solid #2563eb;border-radius:5px;box-shadow:0 0 0 2px rgba(37,99,235,.12);transition:none}[data-movcues-authoring-outline][data-hover]{border-style:dashed;opacity:.72}`;
    this.outline = document.createElement("div");
    this.outline.dataset.movcuesAuthoringOutline = "";
    this.outline.hidden = true;
  }
  start() {
    if (!this.surface) return false;
    this.root.append(this.style, this.outline);
    this.makeFocusable();
    this.root.addEventListener("focusin", this.onFocus, true);
    this.root.addEventListener("pointerover", this.onPointerOver, true);
    this.root.addEventListener("pointerout", this.onPointerOut, true);
    this.root.addEventListener("click", this.onClick, true);
    this.root.addEventListener("dblclick", this.onDoubleClick, true);
    this.root.addEventListener("input", this.onInput, true);
    this.root.addEventListener("compositionstart", this.onCompositionStart, true);
    this.root.addEventListener("compositionend", this.onCompositionEnd, true);
    this.root.addEventListener("keydown", this.onKeyDown, true);
    this.root.addEventListener("keyup", this.rememberSelection, true);
    this.root.addEventListener("mouseup", this.rememberSelection, true);
    this.root.addEventListener("paste", this.onPaste, true);
    this.root.addEventListener("drop", this.onDrop, true);
    this.root.addEventListener("beforeinput", this.onBeforeInput, true);
    this.root.addEventListener("touchend", this.rememberSelection, true);
    document.addEventListener("pointerdown", this.onOutsidePointer, true);
    window.addEventListener("scroll", this.scheduleOutline, true);
    window.addEventListener("resize", this.scheduleOutline);
    this.pushHistory();
    return true;
  }
  destroy() {
    var _a, _b;
    cancelAnimationFrame(this.frame);
    this.flush();
    clearTimeout(this.transactionTimer);
    this.finishEditing(false);
    (_a = this.selected) == null ? void 0 : _a.removeAttribute("contenteditable");
    (_b = this.selected) == null ? void 0 : _b.removeAttribute("spellcheck");
    this.composing = false;
    this.selected = null;
    this.hovered = null;
    this.savedRange = null;
    this.history = [];
    this.historyIndex = -1;
    this.root.removeEventListener("focusin", this.onFocus, true);
    for (const [element, original] of this.tabStops) {
      if (original === null) element.removeAttribute("tabindex");
      else element.setAttribute("tabindex", original);
    }
    this.tabStops.clear();
    this.root.removeEventListener("pointerover", this.onPointerOver, true);
    this.root.removeEventListener("pointerout", this.onPointerOut, true);
    this.root.removeEventListener("click", this.onClick, true);
    this.root.removeEventListener("dblclick", this.onDoubleClick, true);
    this.root.removeEventListener("input", this.onInput, true);
    this.root.removeEventListener("compositionstart", this.onCompositionStart, true);
    this.root.removeEventListener("compositionend", this.onCompositionEnd, true);
    this.root.removeEventListener("keydown", this.onKeyDown, true);
    this.root.removeEventListener("keyup", this.rememberSelection, true);
    this.root.removeEventListener("mouseup", this.rememberSelection, true);
    this.root.removeEventListener("paste", this.onPaste, true);
    this.root.removeEventListener("drop", this.onDrop, true);
    this.root.removeEventListener("beforeinput", this.onBeforeInput, true);
    this.root.removeEventListener("touchend", this.rememberSelection, true);
    document.removeEventListener("pointerdown", this.onOutsidePointer, true);
    window.removeEventListener("scroll", this.scheduleOutline, true);
    window.removeEventListener("resize", this.scheduleOutline);
    this.outline.remove();
    this.style.remove();
    this.callbacks.onSelectionChange(null);
  }
  editSelected() {
    if (!this.selected || this.selectionKind(this.selected) === "image") return;
    if (this.isEditing()) {
      this.selected.focus({ preventScroll: true });
      return;
    }
    this.selected.setAttribute("contenteditable", "true");
    this.selected.setAttribute("spellcheck", "true");
    this.selected.focus({ preventScroll: true });
    const current = this.history[this.historyIndex];
    if (current) Object.assign(current, this.selectionState());
    this.emitSelection();
  }
  deselect() {
    if (this.composing) {
      this.deferredFinish = true;
      return;
    }
    this.finishEditing(true);
    this.selected = null;
    this.savedRange = null;
    this.renderOutline();
    this.callbacks.onSelectionChange(null);
  }
  formatInline(tag) {
    this.wrapSelection(tag);
  }
  applyLink(url) {
    var _a, _b, _c, _d;
    if (this.composing || !this.selected || this.selectionKind(this.selected) !== "text" || !builderLinkUrlIsSafe(url) || !this.restoreSelection()) return false;
    const range = editorRange(this.root);
    if (!range || range.collapsed || !((_a = this.selected) == null ? void 0 : _a.contains(range.commonAncestorContainer))) return false;
    if (((_b = this.selected) == null ? void 0 : _b.closest("a")) || ((_c = range.startContainer.parentElement) == null ? void 0 : _c.closest("a")) || ((_d = range.endContainer.parentElement) == null ? void 0 : _d.closest("a")) || range.cloneContents().querySelector("a")) return false;
    this.beforeOperation();
    const anchor = document.createElement("a");
    anchor.href = url;
    if (/^https?:\/\//i.test(url)) {
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
    }
    anchor.append(range.extractContents());
    range.insertNode(anchor);
    range.selectNodeContents(anchor);
    setEditorRange(this.root, range);
    this.savedRange = range.cloneRange();
    this.commit();
    return true;
  }
  setAlignment(alignment) {
    if (this.composing || !this.selected || this.selectionKind(this.selected) !== "text") return;
    this.beforeOperation();
    this.selected.classList.remove(...ALIGNMENT_CLASSES);
    this.selected.classList.add(`movcues-align-${alignment}`);
    this.commit();
  }
  toggleList(kind) {
    if (this.composing || !this.selected || this.selected.getAttribute("data-movcues-content") !== "body") return;
    this.beforeOperation();
    let component = this.selected;
    if (component.tagName === "P") {
      const replacement = document.createElement("div");
      for (const attribute of Array.from(component.attributes)) replacement.setAttribute(attribute.name, attribute.value);
      replacement.append(...Array.from(component.childNodes));
      this.tabStops.delete(component);
      replacement.removeAttribute("tabindex");
      component.replaceWith(replacement);
      component = replacement;
      this.selected = replacement;
      this.makeFocusable();
    }
    const existing = component.querySelector("ul,ol");
    if (existing) {
      if (existing.tagName.toLowerCase() !== kind) {
        const list = document.createElement(kind);
        list.append(...Array.from(existing.childNodes));
        existing.replaceWith(list);
      } else {
        const fragment = document.createDocumentFragment();
        Array.from(existing.children).forEach((item, i) => {
          if (i) fragment.append(document.createElement("br"));
          fragment.append(...Array.from(item.childNodes));
        });
        existing.replaceWith(fragment);
      }
    } else {
      const list = document.createElement(kind);
      let item = document.createElement("li");
      list.append(item);
      for (const node of Array.from(component.childNodes)) {
        if (node instanceof Element && node.tagName === "BR") {
          item = document.createElement("li");
          list.append(item);
        } else if (node instanceof Element && /^(P|DIV)$/.test(node.tagName)) {
          if (item.childNodes.length) {
            item = document.createElement("li");
            list.append(item);
          }
          item.append(...Array.from(node.childNodes));
        } else item.append(node);
      }
      component.replaceChildren(list);
    }
    this.savedRange = null;
    this.commit();
    component.focus({ preventScroll: true });
  }
  updateImage(src, alt) {
    if (!this.selected || this.selected.tagName !== "IMG" || !builderImageUrlIsSafe(src) || alt.length > 500) return false;
    this.beforeOperation();
    if (src) this.selected.setAttribute("src", src);
    else this.selected.removeAttribute("src");
    this.selected.setAttribute("alt", alt);
    this.commit();
    this.emitSelection();
    return true;
  }
  undo() {
    return this.moveHistory(-1);
  }
  redo() {
    return this.moveHistory(1);
  }
  canUndo() {
    return this.pending || this.historyIndex > 0;
  }
  canRedo() {
    return !this.pending && this.historyIndex >= 0 && this.historyIndex < this.history.length - 1;
  }
  makeFocusable() {
    var _a;
    (_a = this.surface) == null ? void 0 : _a.querySelectorAll(SELECTABLE).forEach((element) => {
      if (!this.tabStops.has(element)) this.tabStops.set(element, element.getAttribute("tabindex"));
      element.setAttribute("tabindex", "0");
    });
  }
  componentFrom(event) {
    if (!this.surface) return null;
    const target = event.target;
    if (!(target instanceof Element)) return null;
    const component = target.closest(SELECTABLE);
    return component && this.surface.contains(component) ? component : null;
  }
  selectionKind(component) {
    return component.tagName === "IMG" ? "image" : component.hasAttribute("data-movcues-action-id") ? "button" : "text";
  }
  emitSelection() {
    if (!this.selected) return this.callbacks.onSelectionChange(null);
    const kind = this.selectionKind(this.selected);
    this.callbacks.onSelectionChange({ kind, label: kind === "image" ? "Image" : this.selected.getAttribute("data-movcues-content") ?? `${this.selected.getAttribute("data-movcues-action-id") ?? "button"} button`, editing: this.isEditing(), ...kind === "image" ? { src: this.selected.getAttribute("src") ?? "", alt: this.selected.getAttribute("alt") ?? "" } : {} });
  }
  isEditing() {
    var _a;
    return ((_a = this.selected) == null ? void 0 : _a.getAttribute("contenteditable")) === "true";
  }
  isComposing() {
    return this.composing;
  }
  finishEditing(commit) {
    var _a, _b;
    if (this.composing) {
      this.deferredFinish = true;
      return;
    }
    if (!this.isEditing()) return;
    if (commit) this.flush();
    (_a = this.selected) == null ? void 0 : _a.removeAttribute("contenteditable");
    (_b = this.selected) == null ? void 0 : _b.removeAttribute("spellcheck");
    this.emitSelection();
  }
  restoreSelection() {
    var _a;
    if (!this.savedRange || !((_a = this.selected) == null ? void 0 : _a.contains(this.savedRange.commonAncestorContainer))) {
      this.savedRange = null;
      return false;
    }
    this.selected.focus({ preventScroll: true });
    setEditorRange(this.root, this.savedRange);
    return true;
  }
  wrapSelection(tag) {
    var _a;
    if (this.composing || !this.restoreSelection()) return;
    const range = editorRange(this.root);
    if (!range || range.collapsed || !((_a = this.selected) == null ? void 0 : _a.contains(range.commonAncestorContainer))) return;
    if (range.cloneContents().querySelector("ul,ol,li,div,p,button,img")) return;
    this.beforeOperation();
    const wrapper = document.createElement(tag);
    wrapper.append(range.extractContents());
    range.insertNode(wrapper);
    range.selectNodeContents(wrapper);
    setEditorRange(this.root, range);
    this.savedRange = range.cloneRange();
    this.commit();
  }
  serialize() {
    if (!this.surface) return this.builder.html;
    const clone = this.surface.cloneNode(true);
    clone.querySelectorAll("[contenteditable],[spellcheck],[tabindex]").forEach((element) => {
      element.removeAttribute("contenteditable");
      element.removeAttribute("spellcheck");
      element.removeAttribute("tabindex");
    });
    return clone.innerHTML;
  }
  syncStructuredContent(only) {
    var _a, _b;
    if (!this.surface) return;
    if (!only) this.fieldErrors.clear();
    for (const [marker, limit] of [["heading", 160], ["body", 2e3], ["primary", 80], ["secondary", 80]]) {
      if (only && (only.getAttribute("data-movcues-content") ?? only.getAttribute("data-movcues-action-id")) !== marker) continue;
      const element = only ?? this.surface.querySelector(`[data-movcues-content="${marker}"],[data-movcues-action-id="${marker}"]`);
      if (!element) continue;
      const errors = [];
      const value = componentPlainText(element);
      if (marker === "heading" || marker === "body") this.content[marker] = value;
      else {
        const action = marker === "primary" ? this.content.primaryAction : this.content.secondaryAction;
        if (action) action.label = value;
      }
      if (!value) errors.push(`${marker}: enter text before saving.`);
      if (value.length > limit) errors.push(`${marker}: use at most ${limit} characters (${value.length} entered).`);
      this.fieldErrors.set(marker, errors);
    }
    this.errors = Array.from(this.fieldErrors.values()).flat();
    (_b = (_a = this.callbacks).onValidation) == null ? void 0 : _b.call(_a, this.errors);
  }
  snapshot() {
    var _a;
    const content = JSON.parse(JSON.stringify(this.content));
    for (const marker of ["heading", "body", "primary", "secondary"]) {
      const element = (_a = this.surface) == null ? void 0 : _a.querySelector(`[data-movcues-content="${marker}"],[data-movcues-action-id="${marker}"]`);
      if (!element) continue;
      const text = componentPlainText(element);
      if (marker === "heading" || marker === "body") content[marker] = text;
      else {
        const action = marker === "primary" ? content.primaryAction : content.secondaryAction;
        if (action) action.label = text;
      }
    }
    return { builder: { ...this.builder, html: this.serialize() }, content };
  }
  getValidation() {
    this.syncStructuredContent();
    return [...this.errors];
  }
  /** Flush DOM into the draft before saving or replacing a rendered step. */
  flush() {
    if (this.composing) return false;
    clearTimeout(this.transactionTimer);
    this.transactionTimer = 0;
    if (this.pending) {
      this.pending = false;
      this.syncStructuredContent();
      this.builder.html = this.serialize();
      this.builder.projectData = { ...this.builder.projectData, movcues: { authoringSurface: "onsite", schemaVersion: 1 } };
      this.pushHistory();
      this.emitSelection();
    }
    return true;
  }
  commit(typing = false) {
    this.pending = true;
    this.syncStructuredContent(typing ? this.selected : void 0);
    if (typing) {
      clearTimeout(this.transactionTimer);
      this.transactionTimer = window.setTimeout(() => this.flush(), 300);
    } else this.flush();
    this.callbacks.onChange();
    this.scheduleOutline();
  }
  sanitizeActive() {
    if (!this.selected || !this.selected.childElementCount) return;
    const wrapper = document.createElement("section");
    wrapper.className = "movcues-widget";
    wrapper.innerHTML = this.selected.innerHTML;
    const nodes = sanitizeBuilderHtml(wrapper.outerHTML);
    const safe = nodes == null ? void 0 : nodes.find((node) => node instanceof HTMLElement);
    if (!safe) return;
    if (this.selectionKind(this.selected) === "button") {
      safe.querySelectorAll("ul,ol,li,div,p,button,a,img").forEach((node) => node.replaceWith(document.createTextNode(node.textContent ?? "")));
    }
    safe.querySelectorAll("[data-movcues-content],[data-movcues-action-id]").forEach((node) => {
      node.removeAttribute("data-movcues-content");
      node.removeAttribute("data-movcues-action-id");
    });
    if (safe.innerHTML !== this.selected.innerHTML) {
      const caret = this.selectionOffsets();
      this.selected.innerHTML = safe.innerHTML;
      this.savedRange = null;
      this.restoreOffsets(caret.start, caret.end);
    }
  }
  beforeOperation() {
    this.flush();
    const current = this.history[this.historyIndex];
    if (current) Object.assign(current, this.selectionState());
  }
  selectionOffsets() {
    const range = editorRange(this.root);
    if (!this.selected || !range || !this.selected.contains(range.commonAncestorContainer)) return { start: 0, end: 0 };
    const prefix = range.cloneRange();
    prefix.selectNodeContents(this.selected);
    prefix.setEnd(range.startContainer, range.startOffset);
    return { start: prefix.toString().length, end: prefix.toString().length + range.toString().length };
  }
  selectionState() {
    return { key: this.componentKey(this.selected), editing: this.isEditing(), ...this.selectionOffsets() };
  }
  restoreOffsets(start, end) {
    if (!this.selected) return;
    const walker = document.createTreeWalker(this.selected, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let node;
    while (node = walker.nextNode()) nodes.push(node);
    if (!nodes.length) {
      this.selected.append(document.createTextNode(""));
      nodes.push(this.selected.firstChild);
    }
    const locate = (offset) => {
      for (const text of nodes) {
        if (offset <= text.length) return [text, offset];
        offset -= text.length;
      }
      const last = nodes[nodes.length - 1];
      return [last, last.length];
    };
    const range = document.createRange();
    range.setStart(...locate(start));
    range.setEnd(...locate(end));
    setEditorRange(this.root, range);
    this.savedRange = range.cloneRange();
  }
  pushHistory() {
    var _a;
    const html = this.builder.html;
    if (((_a = this.history[this.historyIndex]) == null ? void 0 : _a.html) === html) return;
    const content = JSON.parse(JSON.stringify(this.content));
    this.history.splice(this.historyIndex + 1);
    this.history.push({ html, content, ...this.selectionState(), bytes: (html.length + JSON.stringify(content).length) * 2 });
    while (this.history.length > 1 && (this.history.length > 50 || this.history.reduce((n, entry) => n + entry.bytes, 0) > MAX_HISTORY_BYTES)) this.history.shift();
    this.historyIndex = this.history.length - 1;
  }
  moveHistory(delta) {
    if (this.composing) return false;
    this.flush();
    const next = this.historyIndex + delta;
    if (!this.surface || next < 0 || next >= this.history.length) return false;
    const state = this.history[next];
    this.historyIndex = next;
    this.savedRange = null;
    this.hovered = null;
    this.surface.innerHTML = state.html;
    this.tabStops.clear();
    this.makeFocusable();
    this.builder.html = state.html;
    for (const key of Object.keys(this.content)) delete this.content[key];
    Object.assign(this.content, JSON.parse(JSON.stringify(state.content)));
    this.selected = this.findByKey(state.key);
    if (state.editing && this.selected) {
      this.editSelected();
      this.restoreOffsets(state.start, state.end);
    }
    this.syncStructuredContent();
    this.renderOutline();
    this.emitSelection();
    this.callbacks.onChange();
    return true;
  }
  componentKey(component) {
    if (!component || !this.surface) return null;
    const marker = component.getAttribute("data-movcues-content") ?? component.getAttribute("data-movcues-action-id");
    if (marker) return `${component.tagName}:${marker}`;
    return component.tagName === "IMG" ? `IMG:${Array.from(this.surface.querySelectorAll("img")).indexOf(component)}` : null;
  }
  findByKey(key) {
    if (!key || !this.surface) return null;
    const [tag, marker] = key.split(":");
    if (tag === "IMG") return this.surface.querySelectorAll("img")[Number(marker)] ?? null;
    return Array.from(this.surface.querySelectorAll(SELECTABLE)).find((element) => (element.getAttribute("data-movcues-content") ?? element.getAttribute("data-movcues-action-id")) === marker) ?? null;
  }
  renderOutline() {
    const component = this.selected ?? this.hovered;
    if (!(component == null ? void 0 : component.isConnected)) {
      this.outline.hidden = true;
      return;
    }
    const rect = component.getBoundingClientRect();
    this.outline.hidden = false;
    this.outline.toggleAttribute("data-hover", !this.selected);
    Object.assign(this.outline.style, { left: `${rect.left - 2}px`, top: `${rect.top - 2}px`, width: `${rect.width + 4}px`, height: `${rect.height + 4}px` });
  }
}
const cells = (cell) => [cell, ...(cell.children ?? []).flatMap(cells)];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const parse = (html) => {
  const template = document.createElement("template");
  template.innerHTML = html;
  const root = template.content.firstElementChild;
  if (!(root instanceof HTMLElement)) throw new Error("Source has no widget root.");
  return root;
};
class SourceDocumentAdapter {
  constructor(builder, content, options) {
    this.builder = builder;
    this.content = content;
    this.options = options;
    this.duplicates = /* @__PURE__ */ new Map();
    this.pendingHtml = /* @__PURE__ */ new Map();
    this.root = parse(builder.html);
    const metadata = builder.projectData.movcues;
    this.upgraded = metadata.sourceEditabilityVersion !== 1;
    if (this.upgraded) {
      const previous = this.root.cloneNode(true);
      this.addLegacyIdentities(this.root);
      const before = [previous, ...Array.from(previous.querySelectorAll("*"))], after = [this.root, ...Array.from(this.root.querySelectorAll("*"))];
      postcss.parse(builder.css).walkRules((rule) => {
        for (const selector2 of rule.selectors) if (before.some((element, index) => element.matches(selector2) !== after[index].matches(selector2))) throw new Error("Editing identities would change this legacy design's CSS selectors. Its original source is preserved.");
      });
    }
    const errors = validateSourceMarkup(this.operation(this.root.outerHTML), { ...options, editable: true });
    if (errors.length) throw new Error(`This source design cannot be edited safely: ${errors.join(" ")} Its original source is preserved.`);
    if (this.upgraded) applySourceMarkup(builder, content, this.operation(this.root.outerHTML), options);
    this.view = this.project();
  }
  setContracts(questions, items) {
    if (questions) this.options.survey = { questions };
    if (items) this.options.checklist = { items };
  }
  getDocument() {
    return cloneOnsite(this.view);
  }
  snapshot() {
    return { builder: cloneOnsite(this.builder), content: cloneOnsite(this.content) };
  }
  restore(snapshot, view) {
    Object.assign(this.builder, cloneOnsite(snapshot.builder));
    Object.assign(this.content, cloneOnsite(snapshot.content));
    this.root = parse(this.builder.html);
    this.view = cloneOnsite(view);
    this.duplicates.clear();
    this.pendingHtml.clear();
  }
  captureButtonHtml(blockId, html) {
    this.pendingHtml.set(blockId, html);
  }
  refresh() {
    this.root = parse(this.builder.html);
    this.view = this.project();
  }
  synchronizeQuestion(next, current, questions) {
    const options = (question) => "options" in question ? question.options.map((option) => option.id) : question.type === "rating" ? [question.min, question.max] : [];
    if (next.id !== current.id || next.type !== current.type || !same(options(next), options(current))) throw new Error("Source question type and answer identities are protected. Its label, input settings and visual styles remain editable.");
    const root = this.root.cloneNode(true), group = root.querySelector(`[data-movcues-question-id="${next.id}"]`);
    if (!group) throw new Error("The canonical question is missing from this source design.");
    const label = Array.from(group.children).find((element) => element.tagName === "P");
    if (!label) throw new Error("The canonical question label is missing.");
    label.textContent = `${next.label}${next.required ? " *" : ""}`;
    if (next.type === "short_text" || next.type === "long_text") {
      const input = group.querySelector("[data-movcues-question-input]");
      input.setAttribute("aria-label", next.label);
      input.setAttribute("placeholder", next.placeholder ?? "");
      input.setAttribute("maxlength", String(next.maxLength ?? 1e4));
      if (next.required) input.setAttribute("aria-required", "true");
      else input.removeAttribute("aria-required");
    } else if ("options" in next) for (const option of next.options) {
      const node = group.querySelector(`[data-movcues-option-id="${option.id}"]`);
      if (node) node.textContent = option.label;
    }
    const contract = { ...this.options, survey: { questions }, previousHtml: "" };
    applySourceMarkup(this.builder, this.content, this.operation(root.outerHTML), contract);
    this.options.survey = { questions };
    this.refresh();
  }
  synchronizeChecklist(next) {
    var _a;
    if (!same(next.items.map((item) => item.id), (_a = this.options.checklist) == null ? void 0 : _a.items.map((item) => item.id))) throw new Error("Protected source task identities must remain unchanged.");
    const root = this.root.cloneNode(true), copy = checklistCopy(next);
    const text = (selector2, value) => {
      var _a2;
      const element = root.querySelector(selector2);
      if (!element || element.textContent === value) return;
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      const nodes = [];
      let node;
      while (node = walker.nextNode()) if ((_a2 = node.textContent) == null ? void 0 : _a2.trim()) nodes.push(node);
      if (nodes.length > 1) throw new Error("This protected label contains composed text. Use AI to change it while retaining its design.");
      if (nodes[0]) nodes[0].textContent = value;
      else element.append(document.createTextNode(value));
    };
    for (const [role, value] of Object.entries(copy)) if (role !== "remaining-count") text(`[data-movcues-checklist-role="${role}"]`, value);
    text('[data-movcues-checklist-role="completion-acknowledge"]', next.completionMessage.acknowledgeLabel);
    for (const item of next.items) for (const role of ["title", "description"]) text(`[data-movcues-checklist-item-id="${item.id}"] [data-movcues-checklist-item-role="${role}"]`, item[role] ?? "");
    applySourceMarkup(this.builder, this.content, this.operation(root.outerHTML), this.options);
    this.refresh();
  }
  duplicate(from, to) {
    this.duplicates.set(to, from);
  }
  removeCell(view, id) {
    const parent = parentCell(view, id);
    if (!(parent == null ? void 0 : parent.children)) return false;
    parent.children = parent.children.filter((cell) => cell.id !== id);
    return true;
  }
  isProtected(cellId) {
    const element = this.element(cellId);
    return !!element && (sourceComponentKind(sourceElement(element)) === "protected" || !!element.querySelector("[data-movcues-question-id],[data-movcues-survey-controls],[data-movcues-checklist-role],[data-movcues-checklist-view],[data-movcues-checklist-item-id]"));
  }
  componentIsCell(id) {
    var _a;
    return Boolean((_a = this.element(id)) == null ? void 0 : _a.dataset.movcuesBlockId);
  }
  canResize(parentId) {
    const el = this.element(parentId);
    return !!el && this.styles().value(el, "display") === "flex";
  }
  validate(view) {
    try {
      this.candidate(view);
      return [];
    } catch (error) {
      return [error instanceof Error ? error.message : "Invalid source edit."];
    }
  }
  apply(view) {
    if (!same(view, this.view)) {
      const operation = this.candidate(view);
      applySourceMarkup(this.builder, this.content, operation, { ...this.options, previousHtml: this.builder.html });
      this.root = parse(this.builder.html);
      this.view = cloneOnsite(view);
      this.duplicates.clear();
      this.pendingHtml.clear();
    }
    return { html: this.builder.html, css: this.builder.css, content: this.content };
  }
  operation(html = this.builder.html, css = this.builder.css) {
    return { type: "replace_markup", html, css, actionBindings: sourceContext(this.builder, this.options.guide).actionBindings };
  }
  prepareSurface(surface) {
    for (const cell of cells(this.view.root)) {
      const el = this.element(cell.id, surface.querySelector(".movcues-widget"));
      if (el && !el.dataset.movcuesNodeId) el.dataset.movcuesNodeId = cell.id;
    }
  }
  element(id, root = this.root) {
    var _a;
    const elements = [root, ...Array.from(root.querySelectorAll("*"))];
    const node = elements.find((el) => el.dataset.movcuesNodeId === id);
    if (node) return node;
    const block = this.view && ((_a = findCell(this.view, id)) == null ? void 0 : _a.block);
    return block ? elements.find((el) => el.dataset.movcuesBlockId === block.id) : void 0;
  }
  styles() {
    return new SourceStyles(this.builder.css, this.root);
  }
  addLegacyIdentities(element) {
    var _a, _b;
    const facts = sourceElement(element);
    const kind = sourceComponentKind(facts);
    (_a = element.dataset).movcuesNodeId || (_a.movcuesNodeId = onsiteId("cell"));
    if (kind !== "layout" || facts.text.trim() && !element.classList.contains("movcues-widget")) {
      (_b = element.dataset).movcuesBlockId || (_b.movcuesBlockId = onsiteId("block"));
      return;
    }
    Array.from(element.children).forEach((child) => this.addLegacyIdentities(child));
  }
  project() {
    const styles = this.styles();
    const projectCell = (element) => {
      var _a;
      const value = (property) => styles.value(element, property);
      const number = (property, fallback) => Number.parseFloat(value(property) ?? "") || fallback;
      const cell = { ...emptyCell(), id: element.dataset.movcuesNodeId ?? `view_${element.dataset.movcuesBlockId}`, direction: value("flex-direction") === "row" || (((_a = value("grid-template-columns")) == null ? void 0 : _a.split(/\s+/).length) ?? 0) > 1 ? "row" : "column" };
      const basis = value("flex-basis"), width = value("width"), fixed = (basis == null ? void 0 : basis.endsWith("px")) ? basis : (width == null ? void 0 : width.endsWith("px")) ? width : void 0;
      const grow = Number.parseFloat(value("flex-grow") ?? "0");
      cell.sizing = fixed ? { mode: "fixed", value: Math.max(24, Math.min(1200, Number.parseFloat(fixed))) } : grow > 0 ? { mode: "flexible", weight: grow } : { mode: "hug" };
      cell.responsiveStack = element.dataset.movcuesResponsiveStack === "true";
      cell.gap = Math.min(96, Math.max(0, number("gap", 0)));
      cell.padding = { top: number("padding-top", number("padding", 0)), right: number("padding-right", number("padding", 0)), bottom: number("padding-bottom", number("padding", 0)), left: number("padding-left", number("padding", 0)) };
      cell.style = { background: value("background") ?? value("background-color"), borderWidth: number("border-width", 0), borderRadius: number("border-radius", 0) };
      const facts = sourceElement(element), kind = sourceComponentKind(facts);
      if (kind === "layout") {
        const children = Array.from(element.children);
        if (children.length === 1 && children[0].dataset.movcuesBlockId && !children[0].dataset.movcuesNodeId) cell.block = projectCell(children[0]).block;
        else cell.children = children.map(projectCell);
        return cell;
      }
      const id = element.dataset.movcuesBlockId, fontSize = number("font-size", 15), color = value("color");
      if (kind === "protected") {
        const role = element.dataset.movcuesChecklistRole;
        cell.block = element.dataset.movcuesQuestionId ? { id, type: "question", questionId: element.dataset.movcuesQuestionId, fontSize, color } : element.hasAttribute("data-movcues-survey-controls") ? { id, type: "survey_controls" } : element.dataset.movcuesChecklistItemId ? { id, type: "checklist_task", itemId: element.dataset.movcuesChecklistItemId, fontSize, color, indicator: "check" } : role && ["title", "description", "launcher-label", "remaining-count", "completion-title", "completion-description"].includes(role) ? { id, type: "checklist_text", role, fontSize, color } : role && ["collapse", "dismiss", "completion-acknowledge"].includes(role) ? { id, type: "checklist_control", role, fontSize, color } : { id, type: "checklist_progress", fontSize, color };
      } else if (element.tagName === "IMG") cell.block = { ...createBlock("image"), id, type: "image", src: element.getAttribute("src") ?? "", alt: element.getAttribute("alt") ?? "", fit: value("object-fit") === "contain" ? "contain" : "cover", width: 100, radius: number("border-radius", 0) };
      else if (element.tagName === "BUTTON") {
        const actionId = element.dataset.movcuesActionId, action = this.operation().actionBindings[actionId];
        cell.block = { ...createBlock("button", this.options.guide), id, type: "button", label: element.textContent ?? "", action: { id: actionId, ...action }, variant: "primary", width: "hug", radius: number("border-radius", 8), paddingX: number("padding-left", 16), paddingY: number("padding-top", 9) };
      } else if (element.tagName === "HR") cell.block = { id, type: "divider", orientation: "horizontal", thickness: number("height", 1), color: value("background") ?? "#dbe2ea" };
      else if (element.classList.contains("movcues-spacer")) cell.block = { id, type: "spacer", size: number("height", 24) };
      else if (element.classList.contains("movcues-icon") || element.getAttribute("role") === "img") cell.block = { id, type: "icon", icon: element.getAttribute("aria-label") ?? "info", size: fontSize, color };
      else {
        const base = { id, html: element.innerHTML, fontSize, weight: number("font-weight", 400), color, lineHeight: number("line-height", 1.5) };
        cell.block = /^H[1-4]$/.test(element.tagName) ? { ...base, type: "heading", level: Number(element.tagName[1]) } : { ...base, type: "text" };
      }
      return cell;
    };
    return { schemaVersion: 2, id: "source_inspector_view", root: projectCell(this.root) };
  }
  candidate(view) {
    var _a, _b, _c, _d, _e, _f;
    const root = this.root.cloneNode(true), styles = new SourceStyles(this.builder.css, root);
    const old = new Map(cells(this.view.root).map((cell) => [cell.id, cell]));
    const original = new Map(cells(this.view.root).map((cell) => [cell.id, this.element(cell.id, root)]));
    const nextIds = new Set(cells(view.root).map((cell) => cell.id));
    const parent = (doc, id) => cells(doc.root).find((cell) => {
      var _a2;
      return (_a2 = cell.children) == null ? void 0 : _a2.some((child) => child.id === id);
    });
    for (const cell of old.values()) if (this.isProtected(cell.id)) {
      const next = findCell(view, cell.id);
      if (!next || !same(next.block, cell.block) && cell.block && !same({ ...next.block, fontSize: void 0, color: void 0, align: void 0 }, { ...cell.block, fontSize: void 0, color: void 0, align: void 0 }) || ((_a = parent(view, cell.id)) == null ? void 0 : _a.id) !== ((_b = parent(this.view, cell.id)) == null ? void 0 : _b.id)) throw new Error("Protected Survey/Checklist components must keep their structure and parent. Style their container instead.");
      const before = (_d = (_c = parent(this.view, cell.id)) == null ? void 0 : _c.children) == null ? void 0 : _d.filter((value) => this.isProtected(value.id)).map((value) => value.id);
      const after = (_f = (_e = parent(view, cell.id)) == null ? void 0 : _e.children) == null ? void 0 : _f.filter((value) => this.isProtected(value.id)).map((value) => value.id);
      if (!same(before, after)) throw new Error("Protected component order cannot be changed visually.");
    }
    const operation = this.operation();
    operation.actionBindings = {};
    const build = (cell) => {
      var _a2;
      let element = original.get(cell.id);
      const previous = old.get(cell.id);
      if (!element) {
        const duplicatedFrom = this.duplicates.get(cell.id);
        if (duplicatedFrom) {
          const from = findCell(this.view, duplicatedFrom);
          if (this.isProtected(from.id)) throw new Error("Protected components cannot be duplicated.");
          this.cloneDuplicate(from, cell, original, old, styles, root);
          element = original.get(cell.id);
        }
      }
      if (!element) {
        element = document.createElement("div");
        element.dataset.movcuesNodeId = cell.id;
      }
      if (cell.block) {
        const previousBlock = (previous == null ? void 0 : previous.block) ?? ((_a2 = old.get(cell.id)) == null ? void 0 : _a2.block);
        let component = element.dataset.movcuesBlockId === cell.block.id ? element : element.querySelector(`[data-movcues-block-id="${cell.block.id}"]`);
        if (!component) {
          component = this.newBlock(cell.block, styles);
          if (element === root) throw new Error("The widget root must remain a layout.");
          element.replaceChildren(component);
        }
        this.updateBlock(component, cell.block, previousBlock, styles);
        if (cell.block.type === "button") {
          const { id, ...action } = cell.block.action;
          operation.actionBindings[id] = action;
        }
      } else {
        const children = (cell.children ?? []).map(build);
        if (element.children.length !== children.length || children.some((child, index) => child !== element.children[index])) element.replaceChildren(...children);
      }
      this.updateCell(element, cell, previous ?? old.get(cell.id), styles);
      return element;
    };
    const built = build(view.root);
    if (built !== root) throw new Error("The source root identity must remain stable.");
    for (const [id, element] of original) if (!nextIds.has(id) && element !== root) element.remove();
    styles.removeIdentities(Array.from(old.values()).filter((cell) => !nextIds.has(cell.id)).flatMap((cell) => [cell.id, ...cell.block ? [cell.block.id] : []]));
    operation.html = root.outerHTML;
    operation.css = styles.toString();
    const errors = validateSourceMarkup(operation, { ...this.options, editable: true, previousHtml: this.builder.html });
    if (errors.length) throw new Error(errors.join(" "));
    return operation;
  }
  cloneDuplicate(from, to, elements, old, styles, root) {
    const element = elements.get(from.id).cloneNode(true);
    const mapping = /* @__PURE__ */ new Map();
    const map = (a, b) => {
      var _a;
      mapping.set(a.id, b.id);
      if (a.block && b.block) {
        mapping.set(a.block.id, b.block.id);
        if (a.block.type === "button" && b.block.type === "button") mapping.set(a.block.action.id, b.block.action.id);
      }
      (_a = a.children) == null ? void 0 : _a.forEach((child, index) => map(child, b.children[index]));
    };
    map(from, to);
    for (const el of [element, ...Array.from(element.querySelectorAll("*"))]) {
      el.removeAttribute("id");
      for (const key of ["data-movcues-node-id", "data-movcues-block-id", "data-movcues-action-id"]) {
        const value = el.getAttribute(key);
        if (value && mapping.has(value)) el.setAttribute(key, mapping.get(value));
      }
    }
    const register = (cell) => {
      var _a;
      const el = this.element(cell.id, element) ?? [element, ...Array.from(element.querySelectorAll("*"))].find((el2) => {
        var _a2;
        return el2.dataset.movcuesBlockId === ((_a2 = cell.block) == null ? void 0 : _a2.id);
      });
      elements.set(cell.id, el);
      old.set(cell.id, cloneOnsite(cell));
      (_a = cell.children) == null ? void 0 : _a.forEach(register);
    };
    register(to);
    const sheet = postcss.parse(styles.toString()), additions = postcss.root();
    sheet.each((node) => {
      const copy = node.clone();
      let found = false;
      const remap = (rule) => {
        let changed = false;
        for (const key of ["node", "block"]) {
          const selector2 = remapSourceSelector(rule.selector, `data-movcues-${key}-id`, mapping);
          if (selector2 !== rule.selector) {
            rule.selector = selector2;
            changed = true;
          }
        }
        if (!changed) rule.remove();
        else found = true;
      };
      if (copy.type === "rule") remap(copy);
      else if (copy.type === "atrule") copy.walkRules(remap);
      else return;
      if (found) additions.append(copy);
    });
    for (const node of additions.nodes) styles.append(node);
  }
  newBlock(block, styles) {
    if (["question", "survey_controls", "checklist_task", "checklist_text", "checklist_control", "checklist_progress"].includes(block.type)) throw new Error("Insert protected components through their canonical editor.");
    const compiled = compileOnsiteDocument({ schemaVersion: 2, id: "source_insert", root: emptyCell(block) }, this.options.widgetType);
    const element = parse(compiled.html).querySelector(`[data-movcues-block-id="${block.id}"]`);
    const css = postcss.parse(compiled.css);
    css.walkRules((rule) => {
      var _a;
      if (((_a = rule.parent) == null ? void 0 : _a.type) === "root" && rule.selector.includes(`[data-movcues-block-id="${block.id}"]`)) styles.append(rule.clone());
    });
    return element;
  }
  updateCell(el, cell, before, styles) {
    var _a, _b;
    const changed = (key) => !before || !same(cell[key], before[key]);
    if (!before || changed("direction")) {
      styles.set(el, "display", "flex");
      styles.set(el, "flex-direction", cell.direction);
    }
    if (changed("align")) styles.set(el, "align-items", cell.align);
    if (changed("justify")) styles.set(el, "justify-content", cell.justify);
    if (changed("gap")) styles.set(el, "gap", `${cell.gap}px`);
    if (changed("padding")) {
      for (const side of ["top", "right", "bottom", "left"]) if (!before || cell.padding[side] !== before.padding[side]) styles.set(el, `padding-${side}`, `${cell.padding[side]}px`);
    }
    if (changed("sizing")) {
      const size = cell.sizing;
      el.dataset.movcuesSizing = size.mode;
      if (size.mode === "fixed") {
        styles.set(el, "flex-basis", `${size.value}px`);
        const parent = el.parentElement;
        if (!parent || styles.value(parent, "display") !== "flex") styles.set(el, "width", `${size.value}px`);
      } else styles.set(el, "flex", size.mode === "hug" ? "0 0 auto" : `${size.weight} 1 0px`);
    }
    if (changed("style")) for (const [key, property, unit] of [["background", "background", ""], ["borderWidth", "border-width", "px"], ["borderColor", "border-color", ""], ["borderRadius", "border-radius", "px"]]) {
      const value = (_a = cell.style) == null ? void 0 : _a[key];
      if (value !== void 0 && value !== ((_b = before == null ? void 0 : before.style) == null ? void 0 : _b[key])) {
        styles.set(el, property, `${value}${unit}`);
        if (key === "borderWidth") styles.set(el, "border-style", "solid");
      }
    }
    if (changed("responsiveStack")) styles.responsiveStack(el, Boolean(cell.responsiveStack));
  }
  updateBlock(el, block, before, styles) {
    var _a, _b;
    const current = block, previous = before;
    const changed = (key) => previous && !same(current[key], previous[key]);
    if ((block.type === "text" || block.type === "heading") && changed("html")) {
      el.innerHTML = block.html;
    }
    if (block.type === "button" && changed("label")) {
      const edited = this.pendingHtml.get(block.id);
      if (edited !== void 0) el.innerHTML = edited;
      else {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        const nodes = [];
        let node;
        while (node = walker.nextNode()) if (((_a = node.textContent) == null ? void 0 : _a.trim()) && !((_b = node.parentElement) == null ? void 0 : _b.closest('[aria-hidden="true"],[role="img"]'))) nodes.push(node);
        if (nodes.length > 1) throw new Error("This button has composed text. Double-click its label to edit it while preserving its markup.");
        if (nodes[0]) nodes[0].textContent = block.label;
        else el.append(document.createTextNode(block.label));
      }
    }
    if (block.type === "image") {
      if (changed("src")) el.setAttribute("src", block.src);
      if (changed("alt")) el.setAttribute("alt", block.alt);
    }
    const properties = [["align", "text-align", ""], ["fontSize", "font-size", "px"], ["lineHeight", "line-height", ""], ["weight", "font-weight", ""], ["color", block.type === "divider" ? "background" : "color", ""], ["background", "background", ""], ["radius", "border-radius", "px"], ["fit", "object-fit", ""]];
    for (const [key, property, unit] of properties) if (changed(key) && current[key] !== void 0) styles.set(el, property, `${current[key]}${unit}`);
    if (block.type === "button") {
      if (changed("paddingX")) {
        styles.set(el, "padding-left", `${block.paddingX}px`);
        styles.set(el, "padding-right", `${block.paddingX}px`);
      }
      if (changed("paddingY")) {
        styles.set(el, "padding-top", `${block.paddingY}px`);
        styles.set(el, "padding-bottom", `${block.paddingY}px`);
      }
      if (changed("width")) styles.set(el, "width", block.width === "full" ? "100%" : "auto");
      if (changed("variant")) {
        styles.set(el, "background", block.variant === "primary" ? "#2563eb" : "transparent");
        styles.set(el, "border", block.variant === "outline" ? "1px solid currentColor" : "0");
      }
    }
    if (block.type === "image" && changed("width")) styles.set(el, "width", `${block.width}%`);
    if (block.type === "divider" && changed("thickness")) styles.set(el, "height", `${block.thickness}px`);
    if (block.type === "spacer" && changed("size")) styles.set(el, "height", `${block.size}px`);
    if (block.type === "icon" && changed("size")) styles.set(el, "font-size", `${block.size}px`);
    if (block.type === "icon" && changed("icon")) {
      const compiled = this.newBlock(block, new SourceStyles("", this.root));
      el.innerHTML = compiled.innerHTML;
      el.setAttribute("aria-label", block.icon);
    }
  }
}
async function prepareImageFile(file) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) throw new Error("Choose a PNG, JPG or WebP image.");
  if (!file.size || file.size > 10 * 1024 * 1024) throw new Error("Choose an image smaller than 10 MB.");
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    await new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        image.onload = image.onerror = null;
        reject(new Error("Image took too long to open. Try another file."));
      }, 15e3);
      image.onload = () => {
        clearTimeout(timer);
        resolve();
      };
      image.onerror = () => {
        clearTimeout(timer);
        reject(new Error("This image could not be opened. Try another PNG, JPG or WebP file."));
      };
      image.src = url;
    });
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 4e7) throw new Error("This image is too large. Choose an image under 40 megapixels.");
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser could not prepare the image.");
    let scale = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight));
    for (let attempt = 0; attempt < 8; attempt++) {
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const src = canvas.toDataURL("image/webp", Math.max(0.45, 0.85 - attempt * 0.08));
      if (src.length <= ONSITE_LIMITS.maxInlineImage && onsiteImageSourceIsSafe(src)) return src;
      scale *= 0.8;
    }
    throw new Error("This image is too detailed to save. Try a smaller image or use an image URL.");
  } finally {
    image.onload = image.onerror = null;
    URL.revokeObjectURL(url);
  }
}
const BLOCK_LABEL = { checklist_task: "Task", checklist_text: "Checklist text", checklist_control: "Checklist control", checklist_progress: "Progress", question: "Question", survey_controls: "Survey controls", heading: "Heading", text: "Text", button: "Button", image: "Image", divider: "Divider", spacer: "Spacer", icon: "Icon" };
const HISTORY_LIMIT = 50;
const HISTORY_BYTES = 2e6;
class OnsiteCompositionEditor {
  constructor(root, builder, content, widgetType, guide, callbacks, survey, checklist) {
    var _a, _b;
    this.root = root;
    this.builder = builder;
    this.content = content;
    this.widgetType = widgetType;
    this.guide = guide;
    this.callbacks = callbacks;
    this.survey = survey;
    this.checklist = checklist;
    this.source = null;
    this.edgeButtons = [];
    this.insertion = null;
    this.paletteAnchor = null;
    this.toolFrame = 0;
    this.handles = [];
    this.selection = { kind: "step", label: "Step" };
    this.history = [];
    this.historyIndex = -1;
    this.historyBytes = 0;
    this.compileTimer = 0;
    this.typingTimer = 0;
    this.composing = false;
    this.resizeCleanup = null;
    this.resizeFrame = 0;
    this.destroyed = false;
    this.compiledState = "";
    this.imageFileTarget = null;
    this.imageRequest = 0;
    this.imagePlaceholders = /* @__PURE__ */ new Map();
    this.imageDropTarget = null;
    this.savedRange = null;
    this.moveSource = null;
    this.checklistView = "expanded";
    this.rememberSelection = () => {
      var _a2;
      const range = editorRange(this.root);
      if (range && ((_a2 = this.surface) == null ? void 0 : _a2.contains(range.commonAncestorContainer))) this.savedRange = range.cloneRange();
    };
    this.onSurfaceClick = (event) => {
      const element = event.target instanceof Element ? event.target : null;
      if (!element) return;
      const blockElement = element.closest("[data-movcues-block-id]");
      const cellElement = element.closest("[data-movcues-node-id]");
      if (this.moveSource && cellElement) {
        event.preventDefault();
        event.stopImmediatePropagation();
        this.moveTo(cellElement.dataset.movcuesNodeId);
        return;
      }
      if (blockElement && cellElement) {
        const block = findBlock(this.document, blockElement.dataset.movcuesBlockId);
        if (block) this.select({ kind: "block", label: BLOCK_LABEL[block.type], cellId: cellElement.dataset.movcuesNodeId, blockId: block.id, blockType: block.type });
      } else if (cellElement) this.select({ kind: "cell", label: "Cell", cellId: cellElement.dataset.movcuesNodeId });
      else this.selectStep();
      if (blockElement == null ? void 0 : blockElement.hasAttribute("data-movcues-image-placeholder")) this.chooseImageFile(blockElement.dataset.movcuesBlockId);
      if (element.closest("[data-movcues-empty-cell]")) this.openPalette(element.closest("[data-movcues-empty-cell]"));
      if (blockElement == null ? void 0 : blockElement.matches("button,a")) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    this.onImageDragOver = (event) => {
      var _a2, _b2, _c;
      if (this.moveSource && ((_a2 = event.dataTransfer) == null ? void 0 : _a2.types.includes("application/x-movcues-cell"))) {
        event.preventDefault();
        event.stopPropagation();
        this.clearImageDrop();
        const target2 = event.target instanceof Element ? event.target.closest("[data-movcues-node-id]") : null;
        const source = findCell(this.document, this.moveSource);
        if (target2 && source && target2.dataset.movcuesNodeId !== this.document.root.id && !findCell({ ...this.document, root: source }, target2.dataset.movcuesNodeId)) {
          this.imageDropTarget = target2;
          const row = ((_b2 = parentCell(this.document, target2.dataset.movcuesNodeId)) == null ? void 0 : _b2.direction) === "row";
          target2.setAttribute("data-movcues-insertion-edge", this.dropBefore(target2, event) ? row ? "left" : "top" : row ? "right" : "bottom");
          event.dataTransfer.dropEffect = "move";
        } else event.dataTransfer.dropEffect = "none";
        return;
      }
      if (!((_c = event.dataTransfer) == null ? void 0 : _c.types.includes("Files"))) return;
      event.preventDefault();
      event.stopPropagation();
      const target = event.target instanceof Element ? event.target.closest("[data-movcues-block-id]") : null;
      const block = target ? findBlock(this.document, target.dataset.movcuesBlockId) : null;
      this.clearImageDrop();
      event.dataTransfer.dropEffect = (block == null ? void 0 : block.type) === "image" ? "copy" : "none";
      if (target && (block == null ? void 0 : block.type) === "image") {
        this.imageDropTarget = target;
        target.setAttribute("data-movcues-image-drop", "");
      }
    };
    this.onImageDragLeave = (event) => {
      var _a2;
      if (!(event.relatedTarget instanceof Node) || !((_a2 = this.imageDropTarget) == null ? void 0 : _a2.contains(event.relatedTarget))) this.clearImageDrop();
    };
    this.onMoveDragStart = (event) => {
      if (!(event.target instanceof Element) || !event.target.closest('[data-command="move"]')) return;
      const cell = this.getSelectedCell();
      if (!cell || cell === this.document.root || !event.dataTransfer) {
        event.preventDefault();
        return;
      }
      this.moveSource = cell.id;
      event.dataTransfer.setData("application/x-movcues-cell", cell.id);
      event.dataTransfer.effectAllowed = "move";
    };
    this.cancelMove = () => {
      var _a2, _b2;
      this.moveSource = null;
      this.clearImageDrop();
      (_a2 = this.surface) == null ? void 0 : _a2.removeAttribute("data-movcues-moving");
      (_b2 = this.toolbar.querySelector('[data-command="move"]')) == null ? void 0 : _b2.setAttribute("aria-pressed", "false");
    };
    this.onImageDrop = (event) => {
      var _a2, _b2;
      if (this.moveSource && ((_a2 = event.dataTransfer) == null ? void 0 : _a2.types.includes("application/x-movcues-cell"))) {
        event.preventDefault();
        event.stopPropagation();
        const target2 = event.target instanceof Element ? event.target.closest("[data-movcues-node-id]") : null;
        if (target2) this.moveTo(target2.dataset.movcuesNodeId, this.dropBefore(target2, event));
        this.cancelMove();
        return;
      }
      if (!((_b2 = event.dataTransfer) == null ? void 0 : _b2.files.length)) return;
      event.preventDefault();
      event.stopPropagation();
      this.clearImageDrop();
      const target = event.target instanceof Element ? event.target.closest("[data-movcues-block-id]") : null;
      const block = target ? findBlock(this.document, target.dataset.movcuesBlockId) : null;
      if ((block == null ? void 0 : block.type) !== "image") {
        this.callbacks.onValidation(["Drop the file onto an image block."]);
        return;
      }
      if (event.dataTransfer.files.length !== 1) {
        this.callbacks.onValidation(["Choose one image at a time."]);
        return;
      }
      void this.setImageFile(event.dataTransfer.files[0], block.id);
    };
    this.onDoubleClick = (event) => {
      const element = event.target instanceof Element ? event.target.closest("[data-movcues-block-id]") : null;
      const block = element ? findBlock(this.document, element.dataset.movcuesBlockId) : null;
      if (element && ((block == null ? void 0 : block.type) === "heading" || (block == null ? void 0 : block.type) === "text" || (block == null ? void 0 : block.type) === "button")) {
        element.contentEditable = "true";
        element.focus();
      }
    };
    this.onInput = (event) => {
      var _a2;
      const element = event.target instanceof Element ? event.target.closest("[data-movcues-block-id]") : null;
      const block = element ? findBlock(this.document, element.dataset.movcuesBlockId) : null;
      if (!block || !element) return;
      if (block.type === "heading" || block.type === "text") block.html = this.source ? element.innerHTML : sanitizeRichText(element.innerHTML);
      else if (block.type === "button") {
        (_a2 = this.source) == null ? void 0 : _a2.captureButtonHtml(block.id, element.innerHTML);
        block.label = (element.textContent ?? "").slice(0, this.source ? 1e4 : 80);
      } else return;
      this.scheduleCompile();
      this.positionTools();
      this.callbacks.onChange(true);
      clearTimeout(this.typingTimer);
      this.typingTimer = window.setTimeout(() => this.pushHistory(), 300);
    };
    this.onBlur = (event) => {
      const element = event.target instanceof HTMLElement ? event.target : null;
      if (element == null ? void 0 : element.isContentEditable) {
        this.rememberSelection();
        if (event.relatedTarget) element.contentEditable = "false";
        this.flush();
        this.pushHistory();
      }
    };
    this.onCompositionStart = () => {
      this.composing = true;
    };
    this.onCompositionEnd = () => {
      this.composing = false;
      this.scheduleCompile();
    };
    this.onSurfaceKeyDown = (event) => {
      var _a2, _b2;
      if (this.composing) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (event.key === "Escape") {
        this.cancelMove();
        if (target == null ? void 0 : target.isContentEditable) target.blur();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a" && (target == null ? void 0 : target.isContentEditable)) {
        event.preventDefault();
        const range = document.createRange();
        range.selectNodeContents(target);
        setEditorRange(this.root, range);
        this.savedRange = range.cloneRange();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        event.stopImmediatePropagation();
        event.shiftKey ? this.redo() : this.undo();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && ["b", "i", "u"].includes(event.key.toLowerCase())) {
        event.preventDefault();
        this.rememberSelection();
        this.formatInline(event.key.toLowerCase() === "b" ? "strong" : event.key.toLowerCase() === "i" ? "em" : "u");
        return;
      }
      if (this.source && event.key === "Enter" && (target == null ? void 0 : target.isContentEditable) && ["heading", "text"].includes(((_a2 = this.getSelectedBlock()) == null ? void 0 : _a2.type) ?? "")) {
        const range = editorRange(this.root);
        if (range && target.contains(range.commonAncestorContainer)) {
          event.preventDefault();
          const br = document.createElement("br");
          range.deleteContents();
          range.insertNode(br);
          range.setStartAfter(br);
          range.collapse(true);
          setEditorRange(this.root, range);
          target.dispatchEvent(new Event("input", { bubbles: true }));
          return;
        }
      }
      if (target == null ? void 0 : target.isContentEditable) return;
      if (this.moveSource && event.key === "Tab" && (target == null ? void 0 : target.hasAttribute("data-movcues-node-id"))) {
        const destinations = this.moveDestinations();
        const index = destinations.indexOf(target);
        (_b2 = destinations[(index + (event.shiftKey ? -1 : 1) + destinations.length) % destinations.length]) == null ? void 0 : _b2.focus({ preventScroll: true });
        event.preventDefault();
        return;
      }
      if (event.key === "Enter" && (target == null ? void 0 : target.matches("[data-movcues-node-id]"))) {
        event.preventDefault();
        if (this.moveSource) this.moveTo(target.dataset.movcuesNodeId);
        else target.click();
      }
      if (event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
        event.preventDefault();
        this.move(event.key === "ArrowUp" ? -1 : 1);
      } else if (event.ctrlKey || event.metaKey) {
        if (event.key === "ArrowUp") {
          this.selectParent();
          event.preventDefault();
        }
        if (event.key === "ArrowDown") {
          this.selectChild();
          event.preventDefault();
        }
      }
    };
    this.onPaste = (event) => {
      const target = event.target instanceof HTMLElement ? event.target.closest('[contenteditable="true"]') : null;
      if (!target || !event.clipboardData) return;
      const range = editorRange(this.root);
      if (!range || !target.contains(range.commonAncestorContainer)) return;
      event.preventDefault();
      const text = document.createTextNode(event.clipboardData.getData("text/plain"));
      range.deleteContents();
      range.insertNode(text);
      range.setStartAfter(text);
      range.collapse(true);
      setEditorRange(this.root, range);
      target.dispatchEvent(new Event("input", { bubbles: true }));
    };
    this.onToolbarClick = (event) => {
      var _a2, _b2, _c;
      const button = event.target instanceof Element ? event.target.closest("button[data-command]") : null;
      if (!button || button.disabled) return;
      event.preventDefault();
      event.stopPropagation();
      const command = button.dataset.command;
      if (command === "add") {
        if (this.palette.hidden) this.openPalette(button);
        else this.closePalette();
      } else if (command === "columns") this.split("row");
      else if (command === "rows") this.split("column");
      else if (command === "parent") this.selectParent();
      else if (command === "duplicate") this.duplicate();
      else if (command === "delete") this.remove();
      else if (command === "move-up") this.move(-1);
      else if (command === "move-down") this.move(1);
      else if (command === "move") {
        if (this.moveSource) this.cancelMove();
        else {
          this.moveSource = ((_a2 = this.getSelectedCell()) == null ? void 0 : _a2.id) ?? null;
          (_b2 = this.surface) == null ? void 0 : _b2.setAttribute("data-movcues-moving", "");
          button.setAttribute("aria-pressed", "true");
          button.title = "Choose a destination cell, or press Escape to cancel";
          if (event.detail === 0) (_c = this.moveDestinations()[0]) == null ? void 0 : _c.focus({ preventScroll: true });
        }
      }
    };
    this.onPaletteClick = (event) => {
      var _a2;
      const button = event.target instanceof Element ? event.target.closest("[data-insert-block],[data-insert-question],[data-insert-task]") : null;
      if (!button) return;
      event.preventDefault();
      event.stopPropagation();
      if (button.hasAttribute("data-insert-task") ? this.insertTask(this.insertion ?? void 0) : button.dataset.insertQuestion ? this.insertQuestion(button.dataset.insertQuestion, this.insertion ?? void 0) : this.insertBlock(button.dataset.insertBlock, this.insertion ?? void 0)) {
        this.closePalette();
        const block = this.getSelectedBlock();
        const element = block ? (_a2 = this.surface) == null ? void 0 : _a2.querySelector(`[data-movcues-block-id="${block.id}"]`) : null;
        if (element) {
          element.tabIndex = -1;
          element.focus({ preventScroll: true });
        }
      }
    };
    this.dismissPalette = (event) => {
      if (!this.palette.hidden && !event.composedPath().some((node) => node === this.palette || node === this.paletteAnchor)) this.closePalette();
    };
    this.onPaletteKeyDown = (event) => {
      if (event.key === "Escape" && this.moveSource) {
        this.cancelMove();
        event.preventDefault();
      }
      if (event.key !== "Escape" || this.palette.hidden) return;
      const anchor = this.paletteAnchor;
      this.closePalette();
      anchor == null ? void 0 : anchor.focus({ preventScroll: true });
      event.preventDefault();
    };
    this.positionTools = () => {
      cancelAnimationFrame(this.toolFrame);
      this.toolFrame = requestAnimationFrame(() => {
        if (!this.destroyed) this.updateToolPositions();
      });
    };
    this.startResize = (event) => {
      var _a2, _b2, _c;
      if (this.composing) return;
      const handle = event.currentTarget;
      const firstId = handle.dataset.first;
      const secondId = handle.dataset.second;
      const first = (_a2 = this.surface) == null ? void 0 : _a2.querySelector(`[data-movcues-node-id="${firstId}"]`);
      const second = (_b2 = this.surface) == null ? void 0 : _b2.querySelector(`[data-movcues-node-id="${secondId}"]`);
      if (!first || !second) return;
      if (!this.beforeTransaction()) return;
      const row = handle.dataset.movcuesResizeHandle === "row";
      const a = first.getBoundingClientRect();
      const b = second.getBoundingClientRect();
      const start = row ? event.clientX : event.clientY;
      const total = row ? a.width + b.width : a.height + b.height;
      const initial = row ? a.width : a.height;
      let ratio = initial / total * 2;
      const move = (next) => {
        ratio = Math.max(0.1, Math.min(1.9, (initial + (row ? next.clientX : next.clientY) - start) / total * 2));
        cancelAnimationFrame(this.resizeFrame);
        this.resizeFrame = requestAnimationFrame(() => {
          first.style.flex = `${ratio} 1 0px`;
          second.style.flex = `${2 - ratio} 1 0px`;
          this.positionHandles();
        });
      };
      const finish = (save) => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", stop);
        window.removeEventListener("pointercancel", cancel);
        cancelAnimationFrame(this.resizeFrame);
        this.resizeFrame = 0;
        this.resizeCleanup = null;
        if (save && !this.destroyed && resizeSiblings(this.document, firstId, secondId, ratio)) this.commit(this.selection);
        else {
          first.style.flex = "";
          second.style.flex = "";
        }
      };
      const stop = () => finish(true);
      const cancel = () => finish(false);
      (_c = this.resizeCleanup) == null ? void 0 : _c.call(this);
      this.resizeCleanup = cancel;
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", stop);
      window.addEventListener("pointercancel", cancel);
    };
    this.resizeWithKeyboard = (event) => {
      var _a2;
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
      const handle = event.currentTarget;
      const first = findCell(this.document, handle.dataset.first);
      const weight = (first == null ? void 0 : first.sizing.mode) === "flexible" ? first.sizing.weight : 1;
      const increase = event.key === "ArrowRight" || event.key === "ArrowDown";
      if (!this.beforeTransaction()) return;
      if (resizeSiblings(this.document, handle.dataset.first, handle.dataset.second, weight + (increase ? 0.1 : -0.1))) this.commit(this.selection);
      (_a2 = this.root.querySelector(`[data-movcues-resize-handle][data-first="${handle.dataset.first}"][data-second="${handle.dataset.second}"]`)) == null ? void 0 : _a2.focus({ preventScroll: true });
      event.preventDefault();
    };
    this.source = isSourceAuthored(builder) ? new SourceDocumentAdapter(builder, content, { widgetType, guide, survey: survey ? { questions: survey.step.questions } : void 0, checklist: checklist ? { items: checklist.items } : void 0 }) : null;
    const existing = ((_a = this.source) == null ? void 0 : _a.getDocument()) ?? onsiteDocumentFromBuilder(builder);
    this.document = existing ?? migrateV1Builder(builder, content, widgetType, guide) ?? (() => {
      throw new Error("This v1 layout cannot be converted safely. Continue editing it with the compatibility editor.");
    })();
    this.migrated = ((_b = this.source) == null ? void 0 : _b.upgraded) ?? !existing;
    this.surface = root.querySelector("[data-movcues-builder-surface]");
    this.toolbar = document.createElement("div");
    this.toolbar.dataset.movcuesCompositionToolbar = "";
    this.palette = document.createElement("div");
    this.palette.dataset.movcuesBlockPalette = "";
    this.palette.hidden = true;
    this.imageInput = document.createElement("input");
    this.imageInput.type = "file";
    this.imageInput.accept = "image/png,image/jpeg,image/webp";
    this.imageInput.hidden = true;
    this.imageInput.dataset.movcuesImageFile = "";
    this.imageInput.addEventListener("change", () => {
      var _a2;
      const id = this.imageFileTarget;
      this.imageFileTarget = null;
      const file = (_a2 = this.imageInput.files) == null ? void 0 : _a2[0];
      if (id && file) void this.setImageFile(file, id);
    });
  }
  start() {
    if (!this.surface) return;
    const repaired = this.repairDocumentStructure();
    this.compileAndPatch();
    const style = document.createElement("style");
    style.dataset.movcuesCompositionStyle = "";
    style.textContent = AUTHORING_STYLE;
    this.root.append(style);
    this.toolbar.setAttribute("role", "toolbar");
    this.toolbar.setAttribute("aria-label", "Selected element tools");
    const tools = [
      ["add", "Add block", '<path d="M8 3v10M3 8h10"/>'],
      ["columns", "Split into columns", '<rect x="2" y="2" width="12" height="12" rx="1"/><path d="M8 2v12"/>'],
      ["rows", "Split into rows", '<rect x="2" y="2" width="12" height="12" rx="1"/><path d="M2 8h12"/>'],
      ["parent", "Select parent", '<path d="M8 13V3m-4 4 4-4 4 4"/>'],
      ["duplicate", "Duplicate", '<rect x="6" y="6" width="8" height="8" rx="1"/><path d="M10 4V2H2v8h2"/>'],
      ["move-up", "Move before", '<path d="M13 8H3m4-4L3 8l4 4"/>'],
      ["move-down", "Move after", '<path d="M3 8h10M9 4l4 4-4 4"/>'],
      ["move", "Move to another cell: drag or click, then choose a cell", '<path d="M8 2v12M2 8h12m-4-4 4 4-4 4M6 4 2 8l4 4"/>'],
      ["delete", "Delete", '<path d="m4 4 8 8m0-8-8 8"/>']
    ];
    this.toolbar.innerHTML = tools.map(([command, label, icon]) => `<button type="button" data-command="${command}" title="${label}" aria-label="${label}"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${icon}</svg></button>`).join("");
    this.toolbar.querySelector('[data-command="move"]').draggable = true;
    this.palette.innerHTML = Object.keys(BLOCK_LABEL).filter((type) => type !== "question" && type !== "survey_controls" && !type.startsWith("checklist_") && !(this.checklist && type === "button")).map((type) => `<button type="button" data-insert-block="${type}">${BLOCK_LABEL[type]}</button>`).join("");
    if (this.survey && !this.source) this.palette.insertAdjacentHTML("beforeend", QUESTION_TYPES.map((type) => `<button type="button" data-insert-question="${type}">${{ single_choice: "Single choice", multiple_choice: "Multiple choice", short_text: "Short text", long_text: "Long text", rating: "Rating", nps: "NPS" }[type]}</button>`).join(""));
    this.root.append(this.toolbar, this.palette, this.imageInput);
    const edgeLabels = { top: "Add above", right: "Add to the right", bottom: "Add below", left: "Add to the left" };
    this.edgeButtons = ["top", "right", "bottom", "left"].map((edge) => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.movcuesInsertEdge = edge;
      button.textContent = "+";
      button.title = edgeLabels[edge];
      button.setAttribute("aria-label", edgeLabels[edge]);
      button.setAttribute("aria-expanded", "false");
      button.addEventListener("click", () => {
        const cell = this.getSelectedCell();
        if (this.paletteAnchor === button && !this.palette.hidden) this.closePalette();
        else if (cell) this.openPalette(button, { cellId: cell.id, edge });
      });
      this.root.append(button);
      return button;
    });
    if (this.checklist && !this.source) this.palette.insertAdjacentHTML("afterbegin", '<button type="button" data-insert-task>Task</button>');
    this.surface.addEventListener("click", this.onSurfaceClick);
    this.surface.addEventListener("dblclick", this.onDoubleClick);
    this.surface.addEventListener("input", this.onInput);
    this.surface.addEventListener("blur", this.onBlur, true);
    this.surface.addEventListener("compositionstart", this.onCompositionStart);
    this.surface.addEventListener("compositionend", this.onCompositionEnd);
    this.surface.addEventListener("keydown", this.onSurfaceKeyDown);
    this.surface.addEventListener("dragover", this.onImageDragOver);
    this.surface.addEventListener("dragleave", this.onImageDragLeave);
    this.surface.addEventListener("drop", this.onImageDrop);
    this.surface.addEventListener("keyup", this.rememberSelection);
    this.surface.addEventListener("mouseup", this.rememberSelection);
    this.surface.addEventListener("paste", this.onPaste);
    this.toolbar.addEventListener("dragstart", this.onMoveDragStart);
    this.toolbar.addEventListener("dragend", this.cancelMove);
    this.toolbar.addEventListener("click", this.onToolbarClick);
    this.palette.addEventListener("click", this.onPaletteClick);
    this.root.addEventListener("scroll", this.positionTools, true);
    window.addEventListener("scroll", this.positionTools, true);
    window.addEventListener("resize", this.positionTools);
    window.addEventListener("pointerdown", this.dismissPalette, true);
    window.addEventListener("keydown", this.onPaletteKeyDown);
    this.select({ kind: "step", label: "Step" });
    this.pushHistory();
    if (this.migrated || repaired) this.callbacks.onChange();
  }
  restoreBuilder(builder, content) {
    var _a;
    Object.assign(this.builder, cloneOnsite(builder));
    for (const key of Object.keys(this.content)) Reflect.deleteProperty(this.content, key);
    Object.assign(this.content, cloneOnsite(content));
    this.source = isSourceAuthored(this.builder) ? new SourceDocumentAdapter(this.builder, this.content, { widgetType: this.widgetType, guide: this.guide, survey: this.survey ? { questions: this.survey.step.questions } : void 0, checklist: this.checklist ? { items: this.checklist.items } : void 0 }) : null;
    this.document = ((_a = this.source) == null ? void 0 : _a.getDocument()) ?? onsiteDocumentFromBuilder(this.builder);
    this.compileAndPatch();
    this.restoreSelection(this.selection);
    this.callbacks.onChange();
  }
  isSource() {
    return Boolean(this.source);
  }
  getDocument() {
    return this.document;
  }
  getSelection() {
    return this.selection;
  }
  getSelectedCell() {
    const id = this.selection.kind === "step" ? this.checklist && !this.source ? this.document.root.children.find((cell) => cell.checklistRole === this.checklistView).id : this.document.root.id : this.selection.cellId;
    return findCell(this.document, id);
  }
  getSelectedBlock() {
    return this.selection.kind === "block" ? findBlock(this.document, this.selection.blockId) : null;
  }
  canUndo() {
    if (this.callbacks.canUndo) return this.callbacks.canUndo();
    return this.historyIndex > 0 || this.historyIndex >= 0 && this.historyState() !== this.historyState(this.history[this.historyIndex]);
  }
  canRedo() {
    if (this.callbacks.canRedo) return this.callbacks.canRedo();
    return this.historyIndex >= 0 && this.historyIndex < this.history.length - 1 && this.historyState() === this.historyState(this.history[this.historyIndex]);
  }
  isComposing() {
    return this.composing;
  }
  getValidation() {
    var _a, _b;
    if (this.source) {
      this.source.setContracts((_a = this.survey) == null ? void 0 : _a.step.questions, (_b = this.checklist) == null ? void 0 : _b.items);
      return this.source.validate(this.document);
    }
    return [...validateOnsiteDocument(this.document).errors, ...this.survey ? validateOnsiteSurveyDocument(this.document, this.surveyContext()) : [], ...this.checklist ? validateOnsiteChecklistDocument(this.document, this.checklist) : []];
  }
  /** Commits an already-reviewed AI proposal as one undoable transaction. */
  applyAiProposal(proposal) {
    if (this.guide || this.survey || this.checklist || this.composing || !this.beforeTransaction()) return false;
    try {
      this.document = applyEditorAiProposal(this.document, proposal);
      return this.commit(this.selection);
    } catch (error) {
      const previous = this.history[this.historyIndex];
      if (previous) this.document = cloneOnsite(previous.document);
      this.callbacks.onValidation([error instanceof Error ? error.message : "AI proposal is invalid."]);
      return false;
    }
  }
  flush() {
    var _a, _b;
    if (this.composing) return false;
    clearTimeout(this.compileTimer);
    this.compileTimer = 0;
    this.repairDocumentStructure();
    const state = this.historyState();
    if (state === this.compiledState) return true;
    const errors = this.getValidation();
    this.callbacks.onValidation(errors);
    if (errors.length) return false;
    try {
      const compiled = this.compile();
      Object.assign(this.content, compiled.content);
      this.compiledState = state;
      (_b = (_a = this.callbacks).onTransaction) == null ? void 0 : _b.call(_a);
      return true;
    } catch (error) {
      this.callbacks.onValidation([error instanceof Error ? error.message : "Source edit failed."]);
      return false;
    }
  }
  snapshot() {
    this.flush();
    return { builder: cloneOnsite(this.builder), content: cloneOnsite(this.content) };
  }
  undo() {
    if (this.callbacks.onUndo) {
      this.callbacks.onUndo();
      return;
    }
    if (this.composing) return;
    if (!this.flush()) {
      clearTimeout(this.typingTimer);
      const current = this.history[this.historyIndex];
      if (current) this.restore(current);
      return;
    }
    this.pushHistory();
    if (!this.canUndo()) return;
    clearTimeout(this.typingTimer);
    this.historyIndex--;
    this.restore(this.history[this.historyIndex]);
  }
  redo() {
    if (this.callbacks.onRedo) {
      this.callbacks.onRedo();
      return;
    }
    if (!this.canRedo() || this.composing) return;
    this.historyIndex++;
    this.restore(this.history[this.historyIndex]);
  }
  restoreSelection(selection) {
    if (selection.kind === "block") {
      const cell = cellForBlock(this.document, selection.blockId);
      if (cell == null ? void 0 : cell.block) {
        this.select({ ...selection, cellId: cell.id, blockType: cell.block.type });
        return;
      }
    } else if (selection.kind === "step" || findCell(this.document, selection.cellId)) {
      this.select(selection);
      return;
    }
    this.selectStep();
  }
  selectStep() {
    this.select({ kind: "step", label: "Step" });
  }
  selectParent() {
    var _a;
    if (this.selection.kind === "block") {
      const cell = ((_a = this.source) == null ? void 0 : _a.componentIsCell(this.selection.cellId)) ? parentCell(this.document, this.selection.cellId) : findCell(this.document, this.selection.cellId);
      cell ? this.select({ kind: "cell", label: "Cell", cellId: cell.id }) : this.selectStep();
      return;
    }
    if (this.selection.kind === "cell") {
      const parent = parentCell(this.document, this.selection.cellId);
      parent ? this.select({ kind: "cell", label: "Parent cell", cellId: parent.id }) : this.selectStep();
    }
  }
  selectChild() {
    var _a;
    if (this.selection.kind === "step") {
      this.select({ kind: "cell", label: "Root cell", cellId: this.document.root.id });
      return;
    }
    if (this.selection.kind !== "cell") return;
    const cell = findCell(this.document, this.selection.cellId);
    if (!cell) return;
    if (cell.block) this.select({ kind: "block", label: BLOCK_LABEL[cell.block.type], cellId: cell.id, blockId: cell.block.id, blockType: cell.block.type });
    else if ((_a = cell.children) == null ? void 0 : _a[0]) {
      const child = cell.children[0];
      this.select(this.source && child.block ? { kind: "block", label: BLOCK_LABEL[child.block.type], cellId: child.id, blockId: child.block.id, blockType: child.block.type } : { kind: "cell", label: "Child cell", cellId: child.id });
    }
  }
  insertBlock(type, insertion) {
    const cell = this.getSelectedCell();
    if (!cell || this.composing) return false;
    if (!this.beforeTransaction()) return false;
    const block = createBlock(type, this.guide);
    if (insertion) {
      const candidate = cloneOnsite(this.document);
      const id = insertAdjacentCell(candidate, insertion.cellId, insertion.edge);
      if (!id) return false;
      findCell(candidate, id).block = block;
      const validation = this.source ? (() => {
        const errors = this.source.validate(candidate);
        return { valid: !errors.length, errors };
      })() : validateOnsiteDocument(candidate);
      this.callbacks.onValidation(validation.errors);
      if (!validation.valid) return false;
      this.document = candidate;
      return this.commit({ kind: "block", label: BLOCK_LABEL[type], cellId: id, blockId: block.id, blockType: type });
    }
    if (cell.children) {
      const added2 = emptyCell(block);
      cell.children.push(added2);
      return this.commit({ kind: "block", label: BLOCK_LABEL[type], cellId: added2.id, blockId: block.id, blockType: type });
    }
    if (!cell.block) {
      cell.block = block;
      return this.commit({ kind: "block", label: BLOCK_LABEL[type], cellId: cell.id, blockId: block.id, blockType: type });
    }
    const addedId = duplicateCell(this.document, cell.id) ?? splitCell(this.document, cell.id, "column");
    const added = addedId ? findCell(this.document, addedId) : null;
    if (!added) return false;
    delete added.children;
    added.block = block;
    return this.commit({ kind: "block", label: BLOCK_LABEL[type], cellId: added.id, blockId: block.id, blockType: type });
  }
  split(direction) {
    const cell = this.getSelectedCell();
    if (!cell || this.composing) return false;
    if (!this.beforeTransaction()) return false;
    const id = this.source ? insertAdjacentCell(this.document, cell.id, direction === "row" ? "right" : "bottom") : splitCell(this.document, cell.id, direction);
    if (!id) return false;
    return this.commit({ kind: "cell", label: direction === "row" ? "Right cell" : "Lower cell", cellId: id });
  }
  addEdge(edge) {
    if (this.composing) return;
    if (!this.beforeTransaction()) return;
    const id = insertEdgeCell(this.document, edge);
    this.commit({ kind: "cell", label: `${edge} cell`, cellId: id });
  }
  duplicate() {
    var _a;
    const cell = this.getSelectedCell();
    if (!cell || cell === this.document.root || this.composing) return false;
    if (!this.beforeTransaction()) return false;
    if (this.checklist && !this.source) {
      const duplicated = duplicateChecklistCell(this.document, this.checklist, cell.id);
      if (!duplicated) {
        this.callbacks.onValidation(["Required Checklist components cannot be duplicated."]);
        return false;
      }
      this.document = duplicated.document;
      this.checklist.items = duplicated.items;
      this.commit({ kind: "cell", label: "Duplicated cell", cellId: duplicated.cellId });
      return true;
    }
    if (this.survey && !this.source) {
      const duplicated = duplicateSurveyCell(this.document, this.survey.step.questions, cell.id);
      if (!duplicated) return false;
      this.document = duplicated.document;
      this.survey.step.questions = duplicated.questions;
      return this.commit({ kind: "cell", label: "Duplicated cell", cellId: duplicated.cellId });
    }
    const id = duplicateCell(this.document, cell.id);
    if (!id) return false;
    (_a = this.source) == null ? void 0 : _a.duplicate(cell.id, id);
    return this.commit({ kind: "cell", label: "Duplicated cell", cellId: id });
  }
  remove() {
    const cell = this.getSelectedCell();
    if (!cell || cell === this.document.root || this.composing) return false;
    if (!this.beforeTransaction()) return false;
    if (this.survey && listBlocks(cell).some((block) => block.type === "survey_controls")) {
      this.callbacks.onValidation(["Keep the Survey navigation block so visitors can continue or submit."]);
      return false;
    }
    if (this.checklist && !this.source) {
      const components = listBlocks(cell);
      if (cell.checklistRole || components.some((block) => block.type.startsWith("checklist_") && block.type !== "checklist_task")) {
        this.callbacks.onValidation(["Keep the required Checklist views and controls. You can style or move them within their view."]);
        return false;
      }
      const removedTasks = new Set(components.filter((block) => block.type === "checklist_task").map((block) => block.itemId));
      if (this.checklist.items.length - removedTasks.size < 1) {
        this.callbacks.onValidation(["Keep at least one task in this Checklist."]);
        return false;
      }
      this.checklist.items = this.checklist.items.filter((item) => !removedTasks.has(item.id));
    }
    const removed = new Set(listBlocks(cell).filter((block) => block.type === "question").map((block) => block.type === "question" ? block.questionId : ""));
    const parent = parentCell(this.document, cell.id);
    if (!(this.source ? this.source.removeCell(this.document, cell.id) : removeCell(this.document, cell.id))) return false;
    if (this.survey && !this.source) {
      this.survey.step.questions = this.survey.step.questions.filter((question) => !removed.has(question.id));
      if (this.survey.step.branching) this.survey.step.branching.rules = this.survey.step.branching.rules.filter((rule) => !removed.has(rule.questionId));
    }
    return this.commit(parent ? { kind: "cell", label: "Parent cell", cellId: parent.id } : { kind: "step", label: "Step" });
  }
  move(delta) {
    const cell = this.getSelectedCell();
    if (!cell || this.composing) return false;
    if (!this.beforeTransaction()) return false;
    if (!moveCell(this.document, cell.id, delta)) return false;
    return this.commit(this.selection);
  }
  /** Move the existing subtree; never regenerate its cell/block/action IDs. */
  moveTo(targetId, before = false, sourceId = this.moveSource ?? ((_a) => (_a = this.getSelectedCell()) == null ? void 0 : _a.id)()) {
    if (!sourceId || sourceId === targetId || this.composing) return false;
    const candidate = cloneOnsite(this.document);
    const source = findCell(candidate, sourceId);
    const target = findCell(candidate, targetId);
    const from = parentCell(candidate, sourceId);
    if (!source || !target || !(from == null ? void 0 : from.children) || findCell({ ...candidate, root: source }, targetId)) return false;
    from.children.splice(from.children.indexOf(source), 1);
    if (!from.children.length) delete from.children;
    if (!target.block && !target.children) target.children = [source];
    else {
      const to = parentCell(candidate, targetId);
      if (!(to == null ? void 0 : to.children)) return false;
      to.children.splice(to.children.indexOf(target) + (before ? 0 : 1), 0, source);
    }
    const validation = this.source ? (() => {
      const errors = this.source.validate(candidate);
      return { valid: !errors.length, errors };
    })() : validateOnsiteDocument(candidate);
    this.callbacks.onValidation(validation.errors);
    if (!validation.valid) return false;
    if (!this.beforeTransaction()) return false;
    this.document = candidate;
    this.cancelMove();
    return this.commit(source.block ? { kind: "block", label: BLOCK_LABEL[source.block.type], cellId: source.id, blockId: source.block.id, blockType: source.block.type } : { kind: "cell", label: "Cell", cellId: source.id });
  }
  checklistState() {
    const value = this.checklist;
    return cloneOnsite({ title: value.title, description: value.description, items: value.items, behavior: value.behavior, completionMessage: value.completionMessage });
  }
  updateChecklistViewWidth(width) {
    if (this.source || !this.checklist || !this.beforeTransaction()) return;
    const view = this.document.root.children.find((cell) => cell.checklistRole === this.checklistView);
    view.checklistWidth = width;
    this.commit(this.selection);
  }
  refreshChecklist() {
    var _a, _b;
    (_b = (_a = this.callbacks).onPatch) == null ? void 0 : _b.call(_a);
    this.callbacks.onSelectionChange(this.selection);
  }
  setChecklistView(view) {
    this.checklistView = view;
  }
  getSelectedTask() {
    var _a;
    const block = this.getSelectedBlock();
    return (block == null ? void 0 : block.type) === "checklist_task" ? ((_a = this.checklist) == null ? void 0 : _a.items.find((item) => item.id === block.itemId)) ?? null : null;
  }
  updateChecklist(update) {
    if (!this.checklist || !this.beforeTransaction()) return false;
    const next = this.checklistState();
    update(next);
    if (!next.title.trim() || next.title.length > 160 || !next.completionMessage.title.trim() || !next.completionMessage.acknowledgeLabel.trim() || next.completionMessage.acknowledgeLabel.length > 80 || next.items.some((item) => {
      var _a;
      return !item.title.trim() || item.title.length > 200 || (((_a = item.description) == null ? void 0 : _a.length) ?? 0) > 1e3 || item.action.type === "none" && item.completion.type !== "item_clicked";
    })) {
      this.callbacks.onValidation(["Use a title and valid task settings. Tasks without an action must complete when clicked."]);
      return false;
    }
    if (this.source) {
      try {
        this.source.synchronizeChecklist(next);
        this.document = this.source.getDocument();
      } catch (error) {
        this.callbacks.onValidation([error instanceof Error ? error.message : "Checklist update failed."]);
        return false;
      }
    }
    Object.assign(this.checklist, next);
    return this.commit(this.selection);
  }
  insertTask(insertion) {
    if (this.source || !this.checklist || this.checklist.items.length >= 20 || !this.beforeTransaction()) return false;
    let container;
    const visit = (cell2) => {
      var _a;
      if (cell2.checklistRole === "items") container = cell2;
      (_a = cell2.children) == null ? void 0 : _a.forEach(visit);
    };
    visit(this.document.root);
    if (!container) return false;
    const item = { id: onsiteId("item"), title: "New task", description: "Describe the next step.", action: { type: "none" }, completion: { type: "item_clicked" } };
    let cell;
    if (insertion) {
      let target = findCell(this.document, insertion.cellId);
      while (target && target !== container) target = parentCell(this.document, target.id);
      if (!target) {
        this.callbacks.onValidation(["Insert tasks inside the Expanded task list."]);
        return false;
      }
      const id = insertAdjacentCell(this.document, insertion.cellId, insertion.edge);
      if (!id) return false;
      cell = findCell(this.document, id);
      cell.block = { id: onsiteId("block"), type: "checklist_task", itemId: item.id, fontSize: 14, indicator: "check" };
    } else {
      cell = emptyCell({ id: onsiteId("block"), type: "checklist_task", itemId: item.id, fontSize: 14, indicator: "check" });
      container.children.push(cell);
    }
    cell.sizing = { mode: "hug" };
    this.checklist.items.push(item);
    this.checklistView = "expanded";
    this.commit({ kind: "block", label: "Task", cellId: cell.id, blockId: cell.block.id, blockType: "checklist_task" });
    return true;
  }
  surveyContext() {
    return this.survey ? { questions: this.survey.step.questions, submitLabel: this.survey.config.submitLabel } : void 0;
  }
  historyState(entry) {
    return JSON.stringify(this.checklist ? { document: (entry == null ? void 0 : entry.document) ?? this.document, checklist: entry ? entry.checklist : this.checklistState() } : this.survey ? entry ? { document: entry.document, questions: entry.questions, branching: entry.branching } : { document: this.document, questions: this.survey.step.questions, branching: this.survey.step.branching } : (entry == null ? void 0 : entry.document) ?? this.document);
  }
  getSelectedQuestion() {
    var _a;
    const block = this.getSelectedBlock();
    return (block == null ? void 0 : block.type) === "question" ? ((_a = this.survey) == null ? void 0 : _a.step.questions.find((question) => question.id === block.questionId)) ?? null : null;
  }
  refreshSurvey() {
    if (this.source) {
      this.source.refresh();
      this.document = this.source.getDocument();
    }
    this.compileAndPatch();
    this.select(this.selection);
  }
  insertQuestion(type, insertion) {
    if (this.source || !this.survey || !QUESTION_TYPES.includes(type) || this.survey.step.questions.length >= 20 || !this.beforeTransaction()) return false;
    const selected = this.getSelectedCell();
    if (!selected) return false;
    const candidate = cloneOnsite(this.document), question = newSurveyQuestion(type);
    const block = { id: onsiteId("block"), type: "question", questionId: question.id, fontSize: 14 };
    let cell = findCell(candidate, selected.id);
    if (insertion) {
      const id = insertAdjacentCell(candidate, insertion.cellId, insertion.edge);
      if (!id) return false;
      cell = findCell(candidate, id);
    } else if (cell.children) {
      const added = emptyCell();
      cell.children.push(added);
      cell = added;
    } else if (cell.block) {
      const id = insertAdjacentCell(candidate, cell.id, "bottom");
      if (!id) return false;
      cell = findCell(candidate, id);
    }
    cell.block = block;
    cell.sizing = { mode: "hug" };
    const questions = [...this.survey.step.questions, question];
    const errors = [...validateOnsiteDocument(candidate).errors, ...validateOnsiteSurveyDocument(candidate, { questions })];
    if (errors.length) {
      this.callbacks.onValidation(errors);
      return false;
    }
    this.document = candidate;
    this.survey.step.questions = questions;
    return this.commit({ kind: "block", label: "Question", cellId: cell.id, blockId: block.id, blockType: block.type });
  }
  updateStepHeading(label) {
    if (!this.survey || !this.beforeTransaction()) return false;
    const heading = listBlocks(this.document.root).find((block) => block.type === "heading");
    if ((heading == null ? void 0 : heading.type) !== "heading") {
      this.callbacks.onValidation(["Insert a Heading block to set the step heading."]);
      return false;
    }
    heading.html = escapeHtmlAttribute(label.slice(0, 160));
    return this.commit(this.selection);
  }
  updateBranching(branching) {
    if (!this.survey || !this.beforeTransaction()) return false;
    const step = { ...this.survey.step, branching: cloneOnsite(branching) };
    const errors = surveyBranchErrors({ ...this.survey.config, steps: this.survey.config.steps.map((value) => value.id === step.id ? step : value) });
    if (errors.length) {
      this.callbacks.onValidation(errors);
      return false;
    }
    this.survey.step.branching = step.branching;
    return this.commit(this.selection);
  }
  updateQuestion(question) {
    const current = this.getSelectedQuestion();
    if (!this.survey || !current || current.id !== question.id || !this.beforeTransaction()) return false;
    const questions = this.survey.step.questions.map((value) => value.id === question.id ? cloneOnsite(question) : value);
    const errors = surveyQuestionErrors(questions);
    if (errors.length) {
      this.callbacks.onValidation(errors);
      return false;
    }
    if (this.source) {
      try {
        this.source.synchronizeQuestion(question, current, questions);
        this.document = this.source.getDocument();
      } catch (error) {
        this.callbacks.onValidation([error instanceof Error ? error.message : "Question update failed."]);
        return false;
      }
    }
    this.survey.step.questions = questions;
    if (this.survey.step.branching) this.survey.step.branching.rules = this.survey.step.branching.rules.filter((rule) => {
      if (rule.questionId !== question.id) return true;
      const step = { ...this.survey.step, branching: { rules: [rule] } };
      return !surveyBranchErrors({ ...this.survey.config, steps: this.survey.config.steps.map((value) => value.id === step.id ? step : value) }).length;
    });
    return this.commit(this.selection);
  }
  updateCell(update) {
    const cell = this.getSelectedCell();
    if (!cell || this.composing) return;
    if (!this.beforeTransaction()) return;
    Object.assign(cell, cloneOnsite(update));
    this.commit(this.selection);
  }
  updateBlock(update) {
    const block = this.getSelectedBlock();
    if (!block || this.composing) return;
    if (!this.beforeTransaction()) return;
    Object.assign(block, cloneOnsite(update));
    this.commit(this.selection);
  }
  chooseImageFile(blockId) {
    const block = blockId ? findBlock(this.document, blockId) : this.getSelectedBlock();
    if ((block == null ? void 0 : block.type) !== "image" || this.destroyed) return;
    this.imageFileTarget = block.id;
    this.imageInput.value = "";
    this.imageInput.click();
  }
  setImageSource(src) {
    var _a;
    if (((_a = this.getSelectedBlock()) == null ? void 0 : _a.type) !== "image") return false;
    if (!onsiteImageSourceIsSafe(src)) {
      this.callbacks.onValidation(["Use an HTTP(S) image URL, a /path on your site, or choose an image file."]);
      return false;
    }
    this.callbacks.onValidation([]);
    this.updateBlock({ src });
    return true;
  }
  async setImageFile(file, blockId) {
    var _a, _b, _c, _d, _e;
    const block = blockId ? findBlock(this.document, blockId) : this.getSelectedBlock();
    if ((block == null ? void 0 : block.type) !== "image" || this.destroyed) return false;
    const request = ++this.imageRequest;
    const id = block.id;
    const previousSrc = block.src;
    const placeholder = (_a = this.surface) == null ? void 0 : _a.querySelector(`[data-movcues-image-placeholder][data-movcues-block-id="${id}"]`);
    if (placeholder) {
      placeholder.disabled = true;
      placeholder.setAttribute("aria-busy", "true");
    }
    (_c = (_b = this.callbacks).onImageStatus) == null ? void 0 : _c.call(_b, "Preparing image…");
    try {
      const src = await prepareImageFile(file);
      if (this.destroyed || request !== this.imageRequest) return false;
      const current = findBlock(this.document, id);
      if ((current == null ? void 0 : current.type) !== "image" || current.src !== previousSrc) return false;
      const candidate = cloneOnsite(this.document);
      const image = findBlock(candidate, id);
      if ((image == null ? void 0 : image.type) !== "image") return false;
      image.src = src;
      const validation = this.source ? (() => {
        const errors = this.source.validate(candidate);
        return { valid: !errors.length, errors };
      })() : validateOnsiteDocument(candidate);
      this.callbacks.onValidation(validation.errors);
      if (!validation.valid) return false;
      if (!this.flush()) return false;
      this.document = candidate;
      return this.commit(this.selection);
    } catch (error) {
      if (!this.destroyed && request === this.imageRequest) this.callbacks.onValidation([error instanceof Error ? error.message : "Image could not be added. Try another file."]);
      return false;
    } finally {
      if (placeholder) {
        placeholder.disabled = false;
        placeholder.removeAttribute("aria-busy");
      }
      if (!this.destroyed && request === this.imageRequest) (_e = (_d = this.callbacks).onImageStatus) == null ? void 0 : _e.call(_d, "");
      this.imageInput.value = "";
    }
  }
  updateButtonAction(action) {
    const block = this.getSelectedBlock();
    if ((block == null ? void 0 : block.type) !== "button") return;
    if (!this.beforeTransaction()) return;
    block.action = { id: block.action.id, ...action };
    this.commit(this.selection);
  }
  editSelected() {
    var _a;
    if (this.selection.kind !== "block") return;
    const block = this.getSelectedBlock();
    if (!block || !["heading", "text", "button"].includes(block.type)) return;
    const element = (_a = this.surface) == null ? void 0 : _a.querySelector(`[data-movcues-block-id="${block.id}"]`);
    if (element) {
      element.contentEditable = "true";
      element.focus();
    }
  }
  setAlignment(align) {
    this.updateBlock({ align });
  }
  formatInline(tag) {
    return this.wrapSelection(tag);
  }
  toggleList(tag) {
    const block = this.getSelectedBlock();
    if ((block == null ? void 0 : block.type) !== "text" || this.composing) return false;
    if (!this.beforeTransaction()) return false;
    const current = block.html.trim();
    block.html = current.startsWith(`<${tag}>`) ? current.replace(new RegExp(`^<${tag}><li>|</li></${tag}>$`, "g"), "") : `<${tag}><li>${current}</li></${tag}>`;
    return this.commit(this.selection);
  }
  applyLink(url) {
    if (!builderLinkUrlIsSafe(url)) return false;
    return this.wrapSelection("a", url);
  }
  wrapSelection(tag, href) {
    var _a, _b, _c;
    if (this.composing) return false;
    const block = this.getSelectedBlock();
    if (!block || block.type !== "heading" && block.type !== "text") return false;
    const element = (_a = this.surface) == null ? void 0 : _a.querySelector(`[data-movcues-block-id="${block.id}"]`);
    if (!element) return false;
    if (!this.beforeTransaction()) return false;
    if (this.savedRange && element.contains(this.savedRange.commonAncestorContainer)) {
      setEditorRange(this.root, this.savedRange);
    }
    const range = editorRange(this.root);
    const selectedInside = range && element.contains(range.commonAncestorContainer) && !range.collapsed;
    if (tag === "a" && (selectedInside ? (range == null ? void 0 : range.cloneContents().querySelector("a")) || ((_b = range == null ? void 0 : range.startContainer.parentElement) == null ? void 0 : _b.closest("a")) || ((_c = range == null ? void 0 : range.endContainer.parentElement) == null ? void 0 : _c.closest("a")) : element.querySelector("a"))) return false;
    if (selectedInside && range) {
      const wrapper = document.createElement(tag);
      if (tag === "a" && href) {
        wrapper.setAttribute("href", href);
        if (/^https?:\/\//i.test(href)) {
          wrapper.setAttribute("target", "_blank");
          wrapper.setAttribute("rel", "noopener noreferrer");
        }
      }
      try {
        range.surroundContents(wrapper);
      } catch {
        wrapper.append(range.extractContents());
        range.insertNode(wrapper);
      }
      block.html = this.source ? element.innerHTML : sanitizeRichText(element.innerHTML);
    } else {
      const open = tag === "a" ? `<a href="${escapeHtmlAttribute(href ?? "")}"${/^https?:\/\//i.test(href ?? "") ? ' target="_blank" rel="noopener noreferrer"' : ""}>` : `<${tag}>`;
      block.html = `${open}${block.html}</${tag}>`;
    }
    if (!selectedInside) element.innerHTML = block.html;
    element.contentEditable = "true";
    element.focus({ preventScroll: true });
    this.rememberSelection();
    this.flush();
    this.pushHistory();
    this.callbacks.onChange();
    this.positionTools();
    return true;
  }
  select(selection) {
    var _a, _b, _c, _d;
    this.closePalette();
    this.selection = selection;
    (_a = this.surface) == null ? void 0 : _a.querySelectorAll("[data-movcues-editor-selected]").forEach((element) => element.removeAttribute("data-movcues-editor-selected"));
    const target = selection.kind === "block" ? (_b = this.surface) == null ? void 0 : _b.querySelector(`[data-movcues-block-id="${selection.blockId}"]`) : selection.kind === "cell" ? (_c = this.surface) == null ? void 0 : _c.querySelector(`[data-movcues-node-id="${selection.cellId}"]`) : (_d = this.surface) == null ? void 0 : _d.querySelector(".movcues-widget");
    target == null ? void 0 : target.setAttribute("data-movcues-editor-selected", selection.kind);
    this.syncToolbarState();
    this.callbacks.onSelectionChange(selection);
    this.renderResizeHandles();
    this.positionTools();
  }
  beforeTransaction() {
    clearTimeout(this.typingTimer);
    this.repairDocumentStructure();
    if (!this.flush()) return false;
    this.pushHistory();
    return true;
  }
  commit(selection) {
    this.repairDocumentStructure();
    if (this.checklist && !this.source) {
      const byId = new Map(this.checklist.items.map((item) => [item.id, item]));
      this.checklist.items = listBlocks(this.document.root).filter((block) => block.type === "checklist_task").map((block) => byId.get(block.itemId)).filter(Boolean);
    }
    const errors = this.getValidation();
    const validation = { valid: !errors.length, errors };
    if (!validation.valid) {
      const previous = this.history[this.historyIndex];
      if (previous) {
        this.document = cloneOnsite(previous.document);
        if (this.checklist && previous.checklist) Object.assign(this.checklist, cloneOnsite(previous.checklist));
        if (this.survey && previous.questions) {
          this.survey.step.questions = cloneOnsite(previous.questions);
          this.survey.step.branching = previous.branching ? cloneOnsite(previous.branching) : void 0;
        }
        this.compileAndPatch();
        this.select(previous.selection);
      }
      this.callbacks.onValidation(validation.errors);
      return false;
    }
    if (this.historyState() === this.compiledState) {
      this.select(selection);
      return true;
    }
    this.selection = selection;
    this.compileAndPatch();
    this.pushHistory();
    this.callbacks.onChange();
    this.select(selection);
    return true;
  }
  compileAndPatch() {
    var _a, _b, _c, _d, _e, _f, _g;
    const compiled = this.compile();
    Object.assign(this.content, compiled.content);
    this.compiledState = this.historyState();
    const template = document.createElement("template");
    template.innerHTML = compiled.html;
    (_a = this.surface) == null ? void 0 : _a.replaceChildren(...Array.from(template.content.childNodes));
    if (this.surface) (_b = this.source) == null ? void 0 : _b.prepareSurface(this.surface);
    this.imagePlaceholders.clear();
    (_c = this.surface) == null ? void 0 : _c.querySelectorAll("[data-movcues-question-input]").forEach((input) => {
      input.readOnly = true;
      input.tabIndex = -1;
    });
    this.savedRange = null;
    (_d = this.surface) == null ? void 0 : _d.querySelectorAll("[data-movcues-node-id]").forEach((cell) => {
      cell.tabIndex = 0;
      if (!cell.hasAttribute("data-movcues-block-id")) cell.setAttribute("aria-label", "Layout cell");
      if (!cell.children.length && !cell.hasAttribute("data-movcues-block-id")) {
        const add = document.createElement("button");
        add.type = "button";
        add.dataset.movcuesEmptyCell = "";
        add.textContent = "+ Add content";
        cell.append(add);
      }
    });
    (_e = this.surface) == null ? void 0 : _e.querySelectorAll('img[data-movcues-block-id][src=""]').forEach((image) => {
      const placeholder = document.createElement("button");
      placeholder.type = "button";
      placeholder.className = image.className;
      placeholder.dataset.movcuesBlockId = image.dataset.movcuesBlockId;
      if (image.dataset.movcuesNodeId) placeholder.dataset.movcuesNodeId = image.dataset.movcuesNodeId;
      placeholder.dataset.movcuesImagePlaceholder = "";
      placeholder.setAttribute("aria-label", "Choose image");
      placeholder.innerHTML = '<svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 5-5 4 4 3-3 6 6"/></svg><span>Drop an image or click to browse</span>';
      image.replaceWith(placeholder);
      this.imagePlaceholders.set(placeholder, image);
    });
    const style = this.root.querySelector("style[data-movcues-builder-style]");
    if (style) style.textContent = `${compiled.css}
[data-movcues-builder-surface]{position:relative;overflow:visible;contain:layout style}[data-movcues-builder-surface]>.movcues-widget{position:relative!important;inset:auto!important}`;
    (_g = (_f = this.callbacks).onPatch) == null ? void 0 : _g.call(_f);
  }
  scheduleCompile() {
    clearTimeout(this.compileTimer);
    this.compileTimer = window.setTimeout(() => {
      if (!this.destroyed && !this.composing) this.flush();
    }, 160);
  }
  compile() {
    return this.source ? this.source.apply(this.document) : applyOnsiteDocument(this.builder, this.document, this.widgetType, this.surveyContext(), this.checklist);
  }
  repairDocumentStructure() {
    if (this.source) return false;
    let repaired = false;
    const blockIds = /* @__PURE__ */ new Set();
    const repair = (cell) => {
      var _a;
      if (cell.children && cell.block) {
        const block = cell.block;
        delete cell.block;
        if (!cell.children.some((child) => listBlocks(child).some((candidate) => candidate.id === block.id))) cell.children.unshift(emptyCell(block));
        repaired = true;
      }
      (_a = cell.children) == null ? void 0 : _a.forEach(repair);
      if (!cell.block) return;
      if (blockIds.has(cell.block.id)) {
        cell.block.id = onsiteId("block");
        if (cell.block.type === "button") cell.block.action.id = onsiteId("action");
        repaired = true;
      }
      blockIds.add(cell.block.id);
    };
    repair(this.document.root);
    return repaired;
  }
  pushHistory() {
    var _a, _b;
    const document2 = cloneOnsite(this.document), questions = this.survey ? cloneOnsite(this.survey.step.questions) : void 0, branching = ((_a = this.survey) == null ? void 0 : _a.step.branching) ? cloneOnsite(this.survey.step.branching) : void 0;
    const bytes = this.historyState().length;
    const entry = { source: (_b = this.source) == null ? void 0 : _b.snapshot(), document: document2, questions, branching, checklist: this.checklist ? this.checklistState() : void 0, selection: cloneOnsite(this.selection), bytes };
    if (this.historyIndex >= 0 && this.historyState(this.history[this.historyIndex]) === this.historyState()) return;
    if (this.callbacks.onUndo) {
      this.history = [entry];
      this.historyIndex = 0;
      this.historyBytes = bytes;
      return;
    }
    if (this.historyIndex < this.history.length - 1) {
      this.historyBytes -= this.history.slice(this.historyIndex + 1).reduce((sum, item) => sum + item.bytes, 0);
      this.history.splice(this.historyIndex + 1);
    }
    this.history.push(entry);
    this.historyBytes += bytes;
    while (this.history.length > HISTORY_LIMIT || this.historyBytes > HISTORY_BYTES) {
      const removed = this.history.shift();
      this.historyBytes -= (removed == null ? void 0 : removed.bytes) ?? 0;
    }
    this.historyIndex = this.history.length - 1;
  }
  restore(entry) {
    this.document = cloneOnsite(entry.document);
    if (this.source && entry.source) this.source.restore(entry.source, this.document);
    if (this.checklist && entry.checklist) Object.assign(this.checklist, cloneOnsite(entry.checklist));
    if (this.survey && entry.questions) {
      this.survey.step.questions = cloneOnsite(entry.questions);
      this.survey.step.branching = entry.branching ? cloneOnsite(entry.branching) : void 0;
    }
    this.compileAndPatch();
    this.selection = cloneOnsite(entry.selection);
    this.callbacks.onChange();
    this.select(this.selection);
  }
  clearImageDrop() {
    var _a, _b;
    (_a = this.imageDropTarget) == null ? void 0 : _a.removeAttribute("data-movcues-image-drop");
    (_b = this.imageDropTarget) == null ? void 0 : _b.removeAttribute("data-movcues-insertion-edge");
    this.imageDropTarget = null;
  }
  dropBefore(target, event) {
    const rect = target.getBoundingClientRect();
    const parent = parentCell(this.document, target.dataset.movcuesNodeId);
    return (parent == null ? void 0 : parent.direction) === "row" ? event.clientX < rect.left + rect.width / 2 : event.clientY < rect.top + rect.height / 2;
  }
  moveDestinations() {
    var _a;
    const source = this.moveSource ? findCell(this.document, this.moveSource) : null;
    return source ? Array.from(((_a = this.surface) == null ? void 0 : _a.querySelectorAll("[data-movcues-node-id]")) ?? []).filter((cell) => cell.dataset.movcuesNodeId !== this.document.root.id && !findCell({ ...this.document, root: source }, cell.dataset.movcuesNodeId)) : [];
  }
  openPalette(anchor, insertion = null) {
    var _a, _b, _c;
    this.closePalette();
    this.insertion = insertion;
    this.paletteAnchor = anchor;
    this.palette.hidden = false;
    anchor.setAttribute("aria-expanded", "true");
    if (insertion) (_b = (_a = this.surface) == null ? void 0 : _a.querySelector(`[data-movcues-node-id="${insertion.cellId}"]`)) == null ? void 0 : _b.setAttribute("data-movcues-insertion-edge", insertion.edge);
    this.positionTools();
    (_c = this.palette.querySelector("button")) == null ? void 0 : _c.focus({ preventScroll: true });
  }
  closePalette() {
    var _a, _b;
    this.palette.hidden = true;
    (_a = this.paletteAnchor) == null ? void 0 : _a.setAttribute("aria-expanded", "false");
    this.paletteAnchor = null;
    this.insertion = null;
    (_b = this.surface) == null ? void 0 : _b.querySelectorAll("[data-movcues-insertion-edge]").forEach((element) => element.removeAttribute("data-movcues-insertion-edge"));
  }
  syncToolbarState() {
    var _a;
    const cell = this.getSelectedCell();
    const atRoot = !cell || cell === this.document.root;
    for (const command of ["delete", "duplicate", "move"]) {
      const button = this.toolbar.querySelector(`[data-command="${command}"]`);
      if (!button) continue;
      const protectedSource = cell && ((_a = this.source) == null ? void 0 : _a.isProtected(cell.id));
      button.disabled = atRoot || Boolean(protectedSource);
      button.title = protectedSource ? "Protected functional structure is preserved; its visual styles remain editable" : atRoot ? "Select an element to use this action" : command === "delete" ? "Delete selected element (Undo is available)" : "Duplicate";
    }
  }
  updateToolPositions() {
    var _a, _b, _c;
    const cell = this.getSelectedCell();
    const target = cell ? (_a = this.surface) == null ? void 0 : _a.querySelector(`[data-movcues-node-id="${cell.id}"]`) : null;
    const widget = (_b = this.surface) == null ? void 0 : _b.querySelector(".movcues-widget");
    if (!target || !widget) {
      this.toolbar.hidden = true;
      this.edgeButtons.forEach((button) => {
        button.hidden = true;
      });
      this.closePalette();
      return;
    }
    const rect = target.getBoundingClientRect();
    const bounds = this.availableCanvasBounds();
    const visible = rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth;
    this.toolbar.hidden = !visible;
    this.edgeButtons.forEach((button) => {
      button.hidden = !visible;
    });
    if (!visible) {
      this.closePalette();
      return;
    }
    this.toolbar.style.maxWidth = `${bounds.right - bounds.left}px`;
    const toolbarRect = this.toolbar.getBoundingClientRect();
    const widgetRect = widget.getBoundingClientRect();
    const point = placeOutside(widgetRect, toolbarRect, bounds);
    this.toolbar.style.transform = `translate(${point.left}px,${point.top}px)`;
    const blockRect = (cell == null ? void 0 : cell.block) ? (_c = target.querySelector("[data-movcues-block-id]")) == null ? void 0 : _c.getBoundingClientRect() : null;
    const edges = { left: Math.min(rect.left, (blockRect == null ? void 0 : blockRect.left) ?? rect.left), right: Math.max(rect.right, (blockRect == null ? void 0 : blockRect.right) ?? rect.right), top: Math.min(rect.top, (blockRect == null ? void 0 : blockRect.top) ?? rect.top), bottom: Math.max(rect.bottom, (blockRect == null ? void 0 : blockRect.bottom) ?? rect.bottom) };
    for (const button of this.edgeButtons) {
      const edge = button.dataset.movcuesInsertEdge;
      const x = edge === "left" ? edges.left - 16 : edge === "right" ? edges.right + 16 : (edges.left + edges.right) / 2;
      const y = edge === "top" ? edges.top - 16 : edge === "bottom" ? edges.bottom + 16 : (edges.top + edges.bottom) / 2;
      button.style.transform = `translate(${Math.max(2, Math.min(innerWidth - 26, x - 12))}px,${Math.max(2, Math.min(innerHeight - 26, y - 12))}px)`;
    }
    if (!this.palette.hidden && this.paletteAnchor) {
      const palettePoint = placeOutside(this.paletteAnchor.getBoundingClientRect(), this.palette.getBoundingClientRect(), bounds);
      this.palette.style.transform = `translate(${palettePoint.left}px,${palettePoint.top}px)`;
    }
    this.positionHandles();
  }
  availableCanvasBounds() {
    var _a, _b, _c;
    const inset = 6;
    const editorRoot = (_a = document.querySelector("[data-movcues-editor]")) == null ? void 0 : _a.shadowRoot;
    const panel = (_b = editorRoot == null ? void 0 : editorRoot.querySelector("aside")) == null ? void 0 : _b.getBoundingClientRect();
    const controls = (_c = editorRoot == null ? void 0 : editorRoot.querySelector("[data-editor-toolbar]")) == null ? void 0 : _c.getBoundingClientRect();
    let left = inset;
    let right = innerWidth - inset;
    let top = inset;
    let bottom = innerHeight - inset;
    if (panel && panel.width > 0 && panel.height > 0) {
      if (panel.left < innerWidth / 2 && innerWidth - panel.right > 240) left = Math.max(left, panel.right + inset);
      else if (panel.left >= innerWidth / 2 && panel.left > 240) right = Math.min(right, panel.left - inset);
      else if (panel.width > innerWidth / 2) bottom = Math.min(bottom, panel.top - inset);
    }
    if (controls && controls.height > 0) top = Math.max(top, controls.bottom + inset);
    return { left, right: Math.max(left, right), top, bottom: Math.max(top + 36, bottom) };
  }
  renderResizeHandles() {
    this.handles.forEach((handle) => handle.remove());
    this.handles = [];
    const cell = this.getSelectedCell();
    const parent = cell ? parentCell(this.document, cell.id) : null;
    if (!cell || !(parent == null ? void 0 : parent.children) || this.source && !this.source.canResize(parent.id)) return;
    const index = parent.children.indexOf(cell);
    for (const firstIndex of [index - 1, index]) {
      const first = parent.children[firstIndex];
      const second = parent.children[firstIndex + 1];
      if (!first || !second) continue;
      const handle = document.createElement("button");
      handle.type = "button";
      handle.dataset.movcuesResizeHandle = parent.direction;
      handle.dataset.first = first.id;
      handle.dataset.second = second.id;
      handle.textContent = parent.direction === "row" ? "↔" : "↕";
      handle.setAttribute("aria-label", `Resize ${parent.direction === "row" ? "columns" : "rows"}`);
      handle.addEventListener("pointerdown", this.startResize);
      handle.addEventListener("keydown", this.resizeWithKeyboard);
      this.root.append(handle);
      this.handles.push(handle);
    }
    this.positionHandles();
  }
  positionHandles() {
    var _a;
    for (const handle of this.handles) {
      const first = (_a = this.surface) == null ? void 0 : _a.querySelector(`[data-movcues-node-id="${handle.dataset.first}"]`);
      if (!first) continue;
      const rect = first.getBoundingClientRect();
      const row = handle.dataset.movcuesResizeHandle === "row";
      handle.style.transform = `translate(${row ? rect.right - 5 : rect.left + rect.width / 2 + 16}px,${row ? rect.top + rect.height / 2 + 16 : rect.bottom - 5}px)`;
    }
  }
  destroy() {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q;
    this.destroyed = true;
    this.imageRequest++;
    clearTimeout(this.compileTimer);
    clearTimeout(this.typingTimer);
    cancelAnimationFrame(this.toolFrame);
    cancelAnimationFrame(this.resizeFrame);
    (_a = this.resizeCleanup) == null ? void 0 : _a.call(this);
    this.closePalette();
    this.clearImageDrop();
    (_b = this.surface) == null ? void 0 : _b.removeEventListener("click", this.onSurfaceClick);
    (_c = this.surface) == null ? void 0 : _c.removeEventListener("dblclick", this.onDoubleClick);
    (_d = this.surface) == null ? void 0 : _d.removeEventListener("input", this.onInput);
    (_e = this.surface) == null ? void 0 : _e.removeEventListener("blur", this.onBlur, true);
    (_f = this.surface) == null ? void 0 : _f.removeEventListener("compositionstart", this.onCompositionStart);
    (_g = this.surface) == null ? void 0 : _g.removeEventListener("compositionend", this.onCompositionEnd);
    (_h = this.surface) == null ? void 0 : _h.removeEventListener("keydown", this.onSurfaceKeyDown);
    (_i = this.surface) == null ? void 0 : _i.removeEventListener("dragover", this.onImageDragOver);
    (_j = this.surface) == null ? void 0 : _j.removeEventListener("dragleave", this.onImageDragLeave);
    (_k = this.surface) == null ? void 0 : _k.removeEventListener("drop", this.onImageDrop);
    (_l = this.surface) == null ? void 0 : _l.removeEventListener("keyup", this.rememberSelection);
    (_m = this.surface) == null ? void 0 : _m.removeEventListener("mouseup", this.rememberSelection);
    (_n = this.surface) == null ? void 0 : _n.removeEventListener("paste", this.onPaste);
    this.toolbar.removeEventListener("dragstart", this.onMoveDragStart);
    this.toolbar.removeEventListener("dragend", this.cancelMove);
    this.cancelMove();
    this.savedRange = null;
    (_o = this.surface) == null ? void 0 : _o.querySelectorAll("[data-movcues-empty-cell]").forEach((element) => element.remove());
    (_p = this.surface) == null ? void 0 : _p.querySelectorAll("[data-movcues-node-id]").forEach((cell) => {
      cell.removeAttribute("tabindex");
      cell.removeAttribute("aria-label");
      cell.removeAttribute("data-movcues-editor-selected");
    });
    this.imagePlaceholders.forEach((image, placeholder) => placeholder.replaceWith(image));
    this.imagePlaceholders.clear();
    this.imageInput.remove();
    this.toolbar.remove();
    this.palette.remove();
    this.edgeButtons.forEach((button) => button.remove());
    this.handles.forEach((handle) => handle.remove());
    (_q = this.root.querySelector("style[data-movcues-composition-style]")) == null ? void 0 : _q.remove();
    this.root.removeEventListener("scroll", this.positionTools, true);
    window.removeEventListener("scroll", this.positionTools, true);
    window.removeEventListener("resize", this.positionTools);
    window.removeEventListener("pointerdown", this.dismissPalette, true);
    window.removeEventListener("keydown", this.onPaletteKeyDown);
  }
}
function placeOutside(rect, size, bounds) {
  const clampX = (x) => Math.max(bounds.left, Math.min(bounds.right - size.width, x));
  const clampY = (y) => Math.max(bounds.top, Math.min(bounds.bottom - size.height, y));
  const candidates = [
    { left: clampX(rect.left), top: rect.bottom + 10 },
    { left: clampX(rect.left), top: rect.top - size.height - 10 },
    { left: rect.right + 10, top: clampY(rect.top) },
    { left: rect.left - size.width - 10, top: clampY(rect.top) }
  ];
  return candidates.find((p) => p.left >= bounds.left && p.left + size.width <= bounds.right && p.top >= bounds.top && p.top + size.height <= bounds.bottom) ?? { left: clampX(rect.left), top: clampY(rect.bottom + 10) };
}
const AUTHORING_STYLE = `
[data-movcues-empty-cell]{width:100%;min-height:54px;border:1px dashed #94a3b8;border-radius:6px;background:#f8fafc;color:#64748b;font:12px ui-sans-serif,system-ui;cursor:pointer}[data-movcues-moving] [data-movcues-node-id]:hover{outline:2px dashed #2563eb;outline-offset:-2px}[data-command=move][aria-pressed=true]{background:#eff6ff;color:#1d4ed8}[data-movcues-node-id]:focus-visible{outline:2px solid #2563eb;outline-offset:2px}
[data-movcues-editor-selected=step]{outline:2px solid #2563eb!important;outline-offset:3px}[data-movcues-editor-selected=cell]{outline:2px solid #0ea5e9!important;outline-offset:-2px}[data-movcues-editor-selected=block]{outline:2px solid #2563eb!important;outline-offset:2px}
[data-movcues-composition-toolbar],[data-movcues-block-palette],[data-movcues-resize-handle],[data-movcues-insert-edge]{box-sizing:border-box;position:fixed;left:0;top:0;z-index:2147483646;pointer-events:auto;font:12px/1.2 ui-sans-serif,system-ui,sans-serif}
[data-movcues-composition-toolbar]{display:flex;gap:1px;max-width:calc(100vw - 12px);overflow:auto;padding:3px;border:1px solid #dbe2ea;border-radius:8px;background:#fff;box-shadow:0 4px 14px rgba(15,23,42,.14)}[data-movcues-composition-toolbar] button,[data-movcues-block-palette] button{min-height:28px;padding:5px 7px;border:0;border-radius:5px;background:transparent;color:#334155;font:600 11px inherit;cursor:pointer}[data-movcues-composition-toolbar] button{flex:none;width:26px;padding:0;font-size:16px}[data-movcues-composition-toolbar] button:hover:not(:disabled),[data-movcues-block-palette] button:hover{background:#eff6ff;color:#1d4ed8}[data-movcues-composition-toolbar] button:disabled{cursor:not-allowed;opacity:.42}
[data-movcues-composition-toolbar] svg{display:block;margin:auto}
[data-movcues-builder-surface] [data-movcues-question-input]{pointer-events:none}
[data-movcues-image-placeholder]{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:120px;padding:16px;border:1px dashed #94a3b8!important;background:#f8fafc;color:#64748b;font:12px/1.4 ui-sans-serif,system-ui,sans-serif;cursor:pointer;white-space:normal}[data-movcues-image-placeholder] svg{flex:none}[data-movcues-image-placeholder]:hover,[data-movcues-image-drop]{outline:2px solid #2563eb!important;outline-offset:2px;background:#eff6ff}[data-movcues-image-placeholder][aria-busy=true]{opacity:.6;cursor:wait}[data-movcues-image-file][hidden]{display:none!important}
[data-movcues-insert-edge]{width:24px;height:24px;padding:0;border:1px solid #93c5fd;border-radius:50%;background:#fff;color:#2563eb;box-shadow:0 2px 6px rgba(15,23,42,.12);font-size:18px;cursor:pointer}[data-movcues-insert-edge]:hover,[data-movcues-insert-edge][aria-expanded=true]{background:#2563eb;color:#fff}
[data-movcues-insertion-edge=top]{box-shadow:inset 0 3px #2563eb}[data-movcues-insertion-edge=bottom]{box-shadow:inset 0 -3px #2563eb}[data-movcues-insertion-edge=left]{box-shadow:inset 3px 0 #2563eb}[data-movcues-insertion-edge=right]{box-shadow:inset -3px 0 #2563eb}
[data-movcues-composition-toolbar][hidden],[data-movcues-block-palette][hidden],[data-movcues-insert-edge][hidden]{display:none!important}
[data-movcues-composition-toolbar] button:focus-visible,[data-movcues-block-palette] button:focus-visible,[data-movcues-insert-edge]:focus-visible{outline:2px solid #2563eb;outline-offset:2px}
[data-movcues-block-palette]{display:grid;grid-template-columns:repeat(2,minmax(76px,1fr));gap:3px;width:180px;padding:6px;border:1px solid #dbe2ea;border-radius:9px;background:#fff;box-shadow:0 12px 30px rgba(15,23,42,.2)}[data-movcues-block-palette][hidden]{display:none}
[data-movcues-resize-handle]{width:28px;height:28px;padding:0;border:2px solid #fff;border-radius:50%;background:#2563eb;color:#fff;box-shadow:0 2px 8px rgba(15,23,42,.25);cursor:col-resize}[data-movcues-resize-handle=column]{cursor:row-resize}[contenteditable=true]{cursor:text!important;outline:2px solid #60a5fa!important;outline-offset:2px}
`;
function escapeHtmlAttribute(value) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}
const isDocumentOperation = (operation) => ["update_text", "update_block", "update_cell", "update_button_action", "insert_block", "remove_cell", "duplicate_cell", "move_cell"].includes(operation.type);
function documentFor(definition) {
  const document2 = onsiteDocumentFromBuilder(definition.builder);
  if (!document2 || document2.schemaVersion !== 4) throw new Error("This Checklist has no editable schema-v4 document.");
  return document2;
}
function itemCell(document2, itemId) {
  let found = null;
  const visit = (cell) => {
    var _a, _b;
    if (((_a = cell.block) == null ? void 0 : _a.type) === "checklist_task" && cell.block.itemId === itemId) found = cell;
    (_b = cell.children) == null ? void 0 : _b.forEach(visit);
  };
  visit(document2.root);
  return found;
}
function itemContainer(document2) {
  let found = null;
  const visit = (cell) => {
    var _a;
    if (cell.checklistRole === "items") found = cell;
    (_a = cell.children) == null ? void 0 : _a.forEach(visit);
  };
  visit(document2.root);
  return found;
}
function insertReference(document2, itemId, afterItemId) {
  const container = itemContainer(document2);
  if (!(container == null ? void 0 : container.children)) throw new Error("Checklist task container is missing.");
  const target = afterItemId ? itemCell(document2, afterItemId) : null;
  if (afterItemId && (!target || parentCell(document2, target.id) !== container)) throw new Error("Checklist task insertion point no longer exists.");
  const cell = { ...emptyCell({ id: onsiteId("block"), type: "checklist_task", itemId, fontSize: 14, indicator: "check" }), sizing: { mode: "hug" } };
  container.children.splice(target ? container.children.indexOf(target) + 1 : container.children.length, 0, cell);
}
function removeReference(document2, itemId) {
  const cell = itemCell(document2, itemId);
  if (!cell || !removeCell(document2, cell.id)) throw new Error("Checklist task reference no longer exists.");
}
function moveReference(document2, itemId, beforeItemId) {
  const container = itemContainer(document2), source = itemCell(document2, itemId), target = beforeItemId ? itemCell(document2, beforeItemId) : null;
  if (!(container == null ? void 0 : container.children) || !source || parentCell(document2, source.id) !== container || beforeItemId && (!target || parentCell(document2, target.id) !== container)) throw new Error("Checklist task move target is invalid.");
  container.children.splice(container.children.indexOf(source), 1);
  container.children.splice(target ? container.children.indexOf(target) : container.children.length, 0, source);
}
function validateResource(item, references, warnings) {
  if (item.action.type === "launch_guide") {
    const experienceId = item.action.experienceId, guide = references.guides.find((value) => value.id === experienceId);
    if (!guide) throw new Error(`Unknown site Guide: ${experienceId}`);
    if (guide.status !== "published") warnings.push(`Guide “${guide.name}” is not published and cannot currently launch for visitors.`);
  }
  if (item.completion.type === "guide_completed") {
    const experienceId = item.completion.experienceId, guide = references.guides.find((value) => value.id === experienceId);
    if (!guide) throw new Error(`Unknown site Guide: ${experienceId}`);
    if (guide.status !== "published") warnings.push(`Guide “${guide.name}” is not published, so Guide-completion progress cannot currently occur.`);
  }
  if (item.completion.type === "segment") {
    const segmentId = item.completion.segmentId;
    if (!references.segments.some((value) => value.id === segmentId)) throw new Error(`Unknown site Segment: ${segmentId}`);
  }
  if (item.action.type === "navigate" && !/^\/(?!\/)/.test(item.action.url)) throw new Error("Checklist navigation must use a safe site-relative path.");
  if (item.action.type === "open_url" && !/^https?:\/\//i.test(item.action.url)) throw new Error("Checklist external URLs must use HTTP or HTTPS.");
  if (item.action.type === "none" && item.completion.type !== "item_clicked") throw new Error("A task without an action must use click completion.");
}
function validateAndCompile(definition, document2, references, warnings) {
  if (!definition.title.trim() || definition.title.length > 160 || !definition.completionMessage.title.trim() || !definition.completionMessage.acknowledgeLabel.trim() || definition.completionMessage.acknowledgeLabel.length > 80) throw new Error("Checklist and completion copy is invalid.");
  definition.items.forEach((item) => {
    var _a;
    if (!item.title.trim() || item.title.length > 200 || (((_a = item.description) == null ? void 0 : _a.length) ?? 0) > 1e3) throw new Error("Checklist task copy is invalid.");
    validateResource(item, references, warnings);
  });
  const errors = [...validateOnsiteDocument(document2).errors, ...validateOnsiteChecklistDocument(document2, definition)];
  if (errors.length) throw new Error(errors.join(" "));
  applyOnsiteDocument(definition.builder, document2, "checklist", void 0, definition);
}
function applyChecklistAiProposal(source, proposal, references) {
  var _a, _b, _c;
  if (!proposal.operations.length || proposal.operations.length > 30) throw new Error("AI proposal has an invalid operation count.");
  const definition = cloneOnsite(source), document2 = cloneOnsite(documentFor(definition)), affected = /* @__PURE__ */ new Set(), warnings = [], visual = [];
  const item = (id) => {
    const value = definition.items.find((entry) => entry.id === id);
    if (!value) throw new Error(`Checklist task no longer exists: ${id}`);
    return value;
  };
  const replacement = proposal.operations.find((operation) => operation.type === "replace_markup");
  if (replacement) {
    if (proposal.operations.length !== 1 || replacement.stepId) throw new Error("A Checklist source replacement must be one atomic widget-scoped operation.");
    definition.items.forEach((value) => validateResource(value, references, warnings));
    const content = { heading: definition.title, body: definition.description ?? "" };
    applySourceMarkup(definition.builder, content, replacement, { widgetType: "checklist", guide: false, checklist: { items: definition.items.map((value) => ({ id: value.id })) } });
    definition.title = content.heading;
    definition.description = content.body || void 0;
    return { definition, affectedItemIds: definition.items.map((value) => value.id), order: definition.items.map((value) => value.id), warnings: [.../* @__PURE__ */ new Set([...warnings, "This Checklist now uses Source mode; protected tasks, views, and completion controls remain canonical."])] };
  }
  for (const operation of proposal.operations) {
    if (isDocumentOperation(operation)) {
      visual.push(operation);
      continue;
    }
    if (operation.type === "generate_checklist") {
      if (!operation.items.length || operation.items.length > 20) throw new Error("A Checklist needs 1–20 tasks.");
      definition.title = ((_a = operation.title) == null ? void 0 : _a.trim().slice(0, 160)) || definition.title;
      definition.description = ((_b = operation.description) == null ? void 0 : _b.trim().slice(0, 2e3)) || definition.description;
      const container = itemContainer(document2);
      if (!container) throw new Error("Checklist task container is missing.");
      container.children = [];
      definition.items = operation.items.map((value) => ({ ...cloneOnsite(value), id: onsiteId("item") }));
      definition.items.forEach((value) => insertReference(document2, value.id));
      definition.items.forEach((value) => affected.add(value.id));
      warnings.push("The complete Checklist task list was replaced.");
    } else if (operation.type === "add_checklist_task") {
      if (definition.items.length >= 20) throw new Error("A Checklist supports up to 20 tasks.");
      if (operation.afterItemId) item(operation.afterItemId);
      const created = { ...cloneOnsite(operation.item), id: onsiteId("item") }, index = operation.afterItemId ? definition.items.findIndex((value) => value.id === operation.afterItemId) + 1 : definition.items.length;
      definition.items.splice(index, 0, created);
      insertReference(document2, created.id, operation.afterItemId);
      affected.add(created.id);
    } else if (operation.type === "duplicate_checklist_task") {
      if (definition.items.length >= 20) throw new Error("A Checklist supports up to 20 tasks.");
      const original = item(operation.itemId), created = { ...cloneOnsite(original), id: onsiteId("item") }, after = operation.afterItemId ?? original.id;
      item(after);
      definition.items.splice(definition.items.findIndex((value) => value.id === after) + 1, 0, created);
      insertReference(document2, created.id, after);
      affected.add(created.id);
    } else if (operation.type === "remove_checklist_task") {
      if (definition.items.length <= 1) throw new Error("The final Checklist task cannot be removed.");
      item(operation.itemId);
      definition.items = definition.items.filter((value) => value.id !== operation.itemId);
      removeReference(document2, operation.itemId);
      affected.add(operation.itemId);
      warnings.push("A Checklist task and its existing visitor progress reference were removed.");
    } else if (operation.type === "move_checklist_task") {
      const value = item(operation.itemId);
      if (operation.beforeItemId) item(operation.beforeItemId);
      definition.items.splice(definition.items.indexOf(value), 1);
      const index = operation.beforeItemId ? definition.items.findIndex((entry) => entry.id === operation.beforeItemId) : definition.items.length;
      definition.items.splice(index, 0, value);
      moveReference(document2, value.id, operation.beforeItemId);
      affected.add(value.id);
      if (definition.behavior.order === "sequential") warnings.push("Task order changed for a sequential Checklist, changing visitor progression.");
    } else if (operation.type === "update_checklist_task") {
      const value = item(operation.itemId);
      if (operation.patch.title !== void 0) value.title = operation.patch.title.trim().slice(0, 200);
      if (operation.patch.description !== void 0) value.description = operation.patch.description === null ? void 0 : operation.patch.description.trim().slice(0, 1e3);
      affected.add(value.id);
    } else if (operation.type === "update_checklist_task_action") {
      const value = item(operation.itemId);
      value.action = cloneOnsite(operation.action);
      affected.add(value.id);
      warnings.push("A task click action changed.");
    } else if (operation.type === "update_checklist_task_completion") {
      const value = item(operation.itemId);
      value.completion = cloneOnsite(operation.completion);
      affected.add(value.id);
      warnings.push("A task completion condition changed; visitor progress behavior may differ.");
    } else if (operation.type === "update_checklist_behavior") {
      const oldOrder = definition.behavior.order;
      Object.assign(definition.behavior, cloneOnsite(operation.patch));
      if (operation.patch.order && operation.patch.order !== oldOrder) warnings.push("Checklist progression order changed.");
    } else if (operation.type === "update_checklist_completion_message") Object.assign(definition.completionMessage, cloneOnsite(operation.patch));
    else if (operation.type === "update_checklist_visual_state") {
      const view = (_c = document2.root.children) == null ? void 0 : _c.find((cell) => cell.checklistRole === operation.view);
      if (!view) throw new Error(`Checklist visual state is missing: ${operation.view}`);
      view.checklistWidth = operation.width;
    } else if (operation.type === "update_checklist_style") {
      const block = findBlock(document2, operation.blockId);
      if (!block || !block.type.startsWith("checklist_")) throw new Error("Checklist style target no longer exists.");
      const patch = operation.patch, visual2 = block;
      if (patch.fontSize !== void 0) visual2.fontSize = patch.fontSize;
      if (patch.color !== void 0) visual2.color = patch.color;
      if (block.type === "checklist_task" && patch.indicator !== void 0) block.indicator = patch.indicator;
      if (block.type === "checklist_text" && patch.text !== void 0) block.text = patch.text.slice(0, 200);
    } else throw new Error("Unsupported Checklist AI operation.");
  }
  const finalDocument = visual.length ? applyEditorAiProposal(document2, { summary: proposal.summary, operations: visual }) : document2;
  validateAndCompile(definition, finalDocument, references, warnings);
  return { definition, affectedItemIds: [...affected], order: definition.items.map((value) => value.id), warnings: [...new Set(warnings)] };
}
function checklistAiContext(input) {
  const document2 = documentFor(input.checklist), blockId = input.selection.kind === "block" ? input.selection.blockId : void 0, selected = blockId ? listBlocks(document2.root).find((block) => block.id === blockId) : void 0, selectedItemId = (selected == null ? void 0 : selected.type) === "checklist_task" ? selected.itemId : void 0;
  return { experience: { ...input.experience, kind: "checklist", widgetType: null }, revision: input.revision, currentView: input.currentView, selection: cloneOnsite(input.selection), selectedItemId, checklist: { title: input.checklist.title, description: input.checklist.description, totalTasks: input.checklist.items.length, behavior: cloneOnsite(input.checklist.behavior), completionMessage: cloneOnsite(input.checklist.completionMessage), items: input.checklist.items.map((item, index) => ({ ...cloneOnsite(item), position: index })) }, resources: { guides: input.references.guides.map((value) => ({ id: value.id, name: value.name, status: value.status })), segments: input.references.segments.map((value) => ({ id: value.id, name: value.name })) }, currentDocument: aiDocumentContext(document2), source: sourceContext(input.checklist.builder, false), targeting: cloneOnsite(input.checklist.targeting), theme: cloneOnsite(input.theme) };
}
class EditorModeController {
  constructor(apiBase, loadSurvey, loadLegacySurvey = loadLegacySurveyEditor) {
    this.apiBase = apiBase;
    this.loadLegacySurvey = loadLegacySurvey;
    this.dock = null;
    this.root = null;
    this.picker = new ElementPicker();
    this.capture = null;
    this.contentEditor = null;
    this.compositionEditor = null;
    this.componentSelection = null;
    this.compositionSelection = null;
    this.routeObserver = new RouteObserver();
    this.routeUnsubscribe = null;
    this.mutationObserver = null;
    this.expiryTimer = 0;
    this.validationTimer = 0;
    this.saveTimer = 0;
    this.saveInFlight = null;
    this.targetRefreshTimer = 0;
    this.selectionGeneration = 0;
    this.bridge = null;
    this.session = null;
    this.draft = null;
    this.definition = null;
    this.guide = null;
    this.survey = null;
    this.legacySurveyEditor = null;
    this.structuredSurveyPreview = false;
    this.surveyEditor = null;
    this.checklist = null;
    this.checklistEditor = null;
    this.stepIndex = 0;
    this.mode = "design";
    this.dirty = false;
    this.editGeneration = 0;
    this.history = new EditorHistory((value) => JSON.stringify(value.definition));
    this.historyTyping = false;
    this.restoringHistory = false;
    this.preferredSelection = null;
    this.aiPreviewLocation = null;
    this.saveState = "clean";
    this.reconnecting = false;
    this.recoveryDraft = null;
    this.lifecycle = 0;
    this.previewRendered = false;
    this.previewGeneration = 0;
    this.currentPath = "";
    this.guidePreviewComplete = false;
    this.guidePreviewEntryPath = "";
    this.guidePreviewClickPending = false;
    this.guidePreviewDestination = null;
    this.previewConsentVersion = 0;
    this.previewDevice = "desktop";
    this.previewReturnMode = "design";
    this.aiRetryPrompt = "";
    this.aiMessages = [];
    this.aiProposal = null;
    this.aiResolvedTargets = /* @__PURE__ */ new Map();
    this.aiPreviewOriginal = null;
    this.aiPreviewCandidate = null;
    this.aiPreviewReturnMode = null;
    this.surveyAiPreviewOriginal = null;
    this.surveyAiPreviewCandidate = null;
    this.checklistAiPreviewOriginal = null;
    this.checklistAiPreviewCandidate = null;
    this.widgetAiPreviewOriginal = null;
    this.widgetAiPreviewCandidate = null;
    this.aiAbort = null;
    this.aiRequestGeneration = 0;
    this.aiMessageSequence = 0;
    this.aiProgressTimer = 0;
    this.persistBeforePageLeave = () => this.updateContinuation();
    this.restoreAfterBackNavigation = (event) => {
      var _a;
      if (!event.persisted || !this.guidePreviewDestination) return;
      this.clearGuidePreviewNavigation();
      (_a = this.dock) == null ? void 0 : _a.show(null);
      this.updateContinuation();
    };
    this.protectUnsavedChanges = (event) => {
      var _a, _b;
      if (!this.dirty && !this.saveInFlight && !((_a = this.contentEditor) == null ? void 0 : _a.isComposing()) && !((_b = this.compositionEditor) == null ? void 0 : _b.isComposing())) return;
      event.preventDefault();
      event.returnValue = "";
    };
    this.completeGuidePreviewNavigation = () => {
      var _a, _b;
      if (((_a = this.guidePreviewDestination) == null ? void 0 : _a.href) !== location.href) return;
      this.currentPath = currentPagePath();
      this.clearGuidePreviewNavigation();
      (_b = this.dock) == null ? void 0 : _b.show(null);
      this.startGuidePreview();
    };
    this.protectPreviewSubmission = (event) => {
      if (this.mode !== "preview") return;
      event.preventDefault();
      this.setText("[data-trigger-status]", "Form submission is disabled in preview. Use Next to continue safely.");
    };
    this.protectPreviewNavigation = (event) => {
      if (this.mode !== "preview") return;
      const link = event.composedPath().find((node) => node instanceof HTMLAnchorElement);
      if (!link) return;
      try {
        const url = new URL(link.href, location.href);
        if (url.origin !== location.origin || !["http:", "https:"].includes(url.protocol) || link.target === "_blank" || link.hasAttribute("download")) {
          event.preventDefault();
          this.setText("[data-trigger-status]", "External navigation is disabled in preview. Use Next to continue safely.");
        }
      } catch {
        event.preventDefault();
      }
    };
    this.preview = new ExperienceRenderer(loadSurvey);
  }
  async start(rawToken) {
    const exchanged = await exchangeEditorSession(this.apiBase, rawToken);
    if (!exchanged) return false;
    return this.startAuthenticatedSession(exchanged.session, exchanged.draft);
  }
  /** The core SDK exchanges the one-time token while the editor bundle downloads. */
  async startAuthenticatedSession(session, draft) {
    if (!validSession(session)) return false;
    try {
      const clean = new URL(location.href);
      const requestedStep = Number(clean.searchParams.get("movcues_editor_step") ?? "0");
      clean.searchParams.delete("movcues_editor_token");
      clean.searchParams.delete("movcues_editor_step");
      history.replaceState(history.state, "", clean.toString());
      return await this.activate(session, { requestedStep, launchPath: currentPagePath() }, draft);
    } catch {
      this.destroy();
      return false;
    }
  }
  async resume(continuation) {
    return this.resumeWithDraft(continuation);
  }
  /** Use a fresh server draft already fetched in parallel with the editor bundle. */
  async resumeWithDraft(continuation, draft) {
    if (!validSession(continuation.session)) {
      clearEditorContinuation();
      return false;
    }
    try {
      return await this.activate(continuation.session, { restoredState: continuation.editorState }, draft);
    } catch {
      this.destroy();
      return false;
    }
  }
  async activate(session, options, prefetchedDraft, reuseDock = false) {
    var _a, _b, _c, _d, _e, _f;
    this.teardown(false, reuseDock);
    const bridge = new EditorBridge(this.apiBase, session.sessionId, session.accessToken);
    let draft;
    try {
      draft = prefetchedDraft ?? await bridge.load();
    } catch {
      clearEditorContinuation();
      return false;
    }
    if (draft.experience.kind === "checklist" && draft.experience.builderMode !== "onsite") {
      clearEditorContinuation();
      return false;
    }
    this.bridge = bridge;
    this.session = session;
    this.draft = draft;
    this.checklist = isChecklistDefinition(draft.version.definition) ? draft.version.definition : null;
    this.definition = this.checklist ? checklistEditorAdapter(this.checklist) : draft.version.definition;
    this.guide = isGuideDefinition(this.definition) ? this.definition : null;
    this.survey = !this.guide && draft.experience.widgetType === "survey" ? this.definition.survey ?? null : null;
    this.structuredSurveyPreview = ((_a = this.survey) == null ? void 0 : _a.presentation) === "structured";
    if (this.survey && !this.structuredSurveyPreview && draft.experience.builderMode === "onsite") {
      const adapter = await this.loadLegacySurvey();
      if (this.bridge !== bridge || !adapter) return false;
      this.legacySurveyEditor = adapter;
    }
    const selectableSteps = ((_b = this.guide) == null ? void 0 : _b.steps) ?? ((_c = this.survey) == null ? void 0 : _c.steps);
    const restored = ((_d = options.restoredState) == null ? void 0 : _d.experienceId) === draft.experience.id ? options.restoredState : void 0;
    this.guideLaunchPath = this.guide ? options.launchPath ?? (restored == null ? void 0 : restored.guideLaunchPath) : void 0;
    const restoredIndex = selectableSteps && (restored == null ? void 0 : restored.selectedStepId) ? selectableSteps.findIndex((step) => step.id === restored.selectedStepId) : -1;
    this.stepIndex = selectableSteps ? restoredIndex >= 0 ? restoredIndex : clampStep(options.requestedStep ?? 0, selectableSteps.length) : 0;
    this.currentPath = currentPagePath();
    const restoredMode = restored == null ? void 0 : restored.mode;
    this.mode = restoredMode === "select" ? "target" : restoredMode === "design" || restoredMode === "target" || restoredMode === "navigate" || restoredMode === "preview" ? restoredMode : draft.experience.builderMode === "onsite" ? "design" : "target";
    const preview = this.mode === "preview" && restoredIndex >= 0 && ((_e = restored == null ? void 0 : restored.guidePreview) == null ? void 0 : _e.versionId) === draft.version.id ? restored.guidePreview : void 0;
    this.previewReturnMode = (preview == null ? void 0 : preview.returnMode) === "design" || (preview == null ? void 0 : preview.returnMode) === "target" || (preview == null ? void 0 : preview.returnMode) === "navigate" ? preview.returnMode : draft.experience.builderMode === "onsite" ? "design" : "target";
    if (((_f = restored == null ? void 0 : restored.guidePreview) == null ? void 0 : _f.starting) && (!preview || this.currentPath !== preview.entryPath)) this.mode = this.previewReturnMode;
    if (this.structuredSurveyPreview) {
      this.mode = "preview";
      this.previewReturnMode = "navigate";
    }
    this.guidePreviewClickPending = false;
    this.guidePreviewEntryPath = (preview == null ? void 0 : preview.clickPending) ? this.currentPath : (preview == null ? void 0 : preview.entryPath) ?? this.currentPath;
    this.guidePreviewComplete = (preview == null ? void 0 : preview.completed) ?? false;
    if (preview && !preview.starting && this.guide && this.matchesPreviewRoute(this.currentPath)) {
      this.guidePreviewEntryPath = this.currentPath;
      if (this.stepIndex + 1 < this.guide.steps.length) this.stepIndex++;
      else this.guidePreviewComplete = true;
    }
    this.history.reset({ definition: cloneOnsite(this.checklist ?? this.definition), selection: null, stepIndex: this.stepIndex });
    this.updateContinuation();
    this.dock ?? (this.dock = new EditorDock());
    if (draft.guidedCapture && this.guide && draft.experience.builderMode === "onsite") {
      this.capture = new GuidedCaptureController(bridge, session, draft, (version) => {
        void this.activate(session, { requestedStep: 0, launchPath: this.guideLaunchPath }, { ...draft, guidedCapture: false, version }, true);
      }, () => {
        var _a2;
        (_a2 = window.opener) == null ? void 0 : _a2.focus();
        this.teardown(true, false, true);
      }, this.dock);
      this.capture.mount();
    } else this.mount();
    this.expiryTimer = window.setTimeout(() => this.expireSession(), Math.max(0, Date.parse(session.expiresAt) - Date.now()));
    this.validationTimer = window.setInterval(() => {
      void this.validateSession(bridge);
    }, 15e3);
    return true;
  }
  async validateSession(bridge) {
    var _a;
    try {
      await bridge.checkSession();
      if (this.bridge !== bridge || !this.reconnecting) return;
      this.reconnecting = false;
    } catch (error) {
      if (this.bridge !== bridge) return;
      if (error instanceof EditorSessionExpiredError) {
        this.expireSession();
        return;
      }
      this.reconnecting = true;
    }
    (_a = this.capture) == null ? void 0 : _a.setReconnecting(this.reconnecting);
    this.showSaveState();
  }
  mount() {
    var _a;
    if (!this.draft || !this.definition) return;
    const dock = this.dock;
    this.root = dock.root;
    if (this.structuredSurveyPreview) {
      this.mountSurveyPreview(dock);
      return;
    }
    const { controls, popups } = this.panelMarkup(this.draft);
    dock.mount(STYLE + GUIDE_STYLE + EDITOR_PANEL_DESIGN, controls, popups);
    if (this.guide) (_a = this.root.querySelector('[data-inspector="step"]')) == null ? void 0 : _a.insertAdjacentHTML("beforeend", this.guideBehaviorMarkup());
    if (this.survey && this.legacySurveyEditor) this.surveyEditor = new this.legacySurveyEditor.SurveyEditor(this.root, this.survey, {
      index: () => this.stepIndex,
      composer: () => this.compositionEditor,
      canEdit: () => this.mode === "design" && this.saveState !== "expired",
      flush: () => this.flushContent(),
      changed: () => this.changed(false),
      error: (errors) => this.showValidation(errors),
      stepsChanged: (index) => {
        var _a2;
        (_a2 = this.compositionEditor) == null ? void 0 : _a2.destroy();
        this.compositionEditor = null;
        this.compositionSelection = null;
        this.stepIndex = index;
        this.changed();
        this.refreshStepBar();
      }
    });
    if (this.checklist) this.checklistEditor = new ChecklistEditor(this.root, this.checklist, this.draft.references ?? { guides: [], segments: [] }, {
      composer: () => this.compositionEditor,
      canEdit: () => this.mode === "design" && this.saveState !== "expired",
      flush: () => this.flushContent(),
      changed: () => this.changed(false),
      render: () => {
        this.renderPreview();
        this.syncPanel();
      },
      error: (errors) => this.showValidation(errors)
    });
    this.bindPanel();
    this.syncPanel();
    this.applyMode();
    this.routeUnsubscribe = this.routeObserver.onChange(() => this.onRouteChange());
    this.routeObserver.start();
    window.addEventListener("pagehide", this.persistBeforePageLeave);
    window.addEventListener("pageshow", this.restoreAfterBackNavigation);
    document.addEventListener("click", this.protectPreviewNavigation, true);
    document.addEventListener("submit", this.protectPreviewSubmission, true);
    window.addEventListener("beforeunload", this.protectUnsavedChanges);
    this.configureDiagnostics();
  }
  mountSurveyPreview(dock) {
    var _a, _b;
    dock.mount(STYLE, `<div class="dock-group"><span class="dock-indicator">Survey preview</span>
      <select aria-label="Preview step" data-survey-preview-step></select>
      <button type="button" data-reset-preview aria-label="Restart preview">${dockIcon("restart")}</button>
      <button type="button" data-close aria-label="Close preview">${dockIcon("close")}</button>
      <span data-preview-limit role="status"></span></div>`, "");
    dock.setMode("preview");
    const select = dock.root.querySelector("[data-survey-preview-step]");
    const restart = () => {
      this.setText("[data-preview-limit]", "");
      this.renderPreview();
    };
    this.survey.steps.forEach((step, index) => select.add(new Option(step.content.heading || `Step ${index + 1}`, String(index))));
    select.value = String(this.stepIndex);
    select.addEventListener("change", () => {
      this.stepIndex = Number(select.value);
      this.updateContinuation();
      restart();
    });
    (_a = dock.root.querySelector("[data-reset-preview]")) == null ? void 0 : _a.addEventListener("click", restart);
    (_b = dock.root.querySelector("[data-close]")) == null ? void 0 : _b.addEventListener("click", () => void this.close());
    this.routeUnsubscribe = this.routeObserver.onChange(() => this.onRouteChange());
    this.routeObserver.start();
    this.renderPreview();
  }
  panelMarkup(draft) {
    var _a, _b, _c, _d, _e, _f, _g;
    const selectableSteps = ((_a = this.guide) == null ? void 0 : _a.steps) ?? ((_b = this.survey) == null ? void 0 : _b.steps);
    const aiEligible = draft.experience.builderMode === "onsite" && ["guide", "widget", "checklist"].includes(draft.experience.kind);
    const stepMarkup = selectableSteps ? `<section class="step-navigator dock-pop-body" data-guide><div class="step-flow" data-step-flow>${this.stepButtons()}</div>${this.guide ? `<div class="step-bar-actions" data-step-bar-actions><button type="button" class="secondary-button compact step-bar-action" data-add-step="modal" aria-label="Add modal step" title="Add modal step"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="3"/><path d="M12 8v8M8 12h8"/></svg></button><button type="button" class="secondary-button compact step-bar-action" data-add-step="anchored_card" aria-label="Add anchored step" title="Add anchored step"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M15 15l4 4"/></svg></button><button type="button" class="secondary-button compact step-bar-action" data-duplicate-step aria-label="Duplicate selected step" title="Duplicate selected step"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="11" height="11" rx="1"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg></button><button type="button" class="secondary-button compact step-bar-action" data-step-left aria-label="Move step earlier" title="Move step earlier"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6M8 12h10"/></svg></button><button type="button" class="secondary-button compact step-bar-action" data-step-right aria-label="Move step later" title="Move step later"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 6 6 6-6 6M16 12H6"/></svg></button><button type="button" class="secondary-button compact step-bar-action step-bar-delete" data-delete-step aria-label="Delete selected step" title="Delete selected step"${this.guide.steps.length <= 1 ? " disabled" : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M9 7l1-2h4l1 2m-9 0 1 13h10l1-13"/></svg></button></div>` : ""}</section>` : "";
    const designDisabled = draft.experience.builderMode !== "onsite" ? ' disabled title="Content is edited in the GrapesJS Dashboard Builder"' : "";
    const geoMark = geoDockMark;
    const settings = dockTrigger("settings", "Properties", panelIcon("properties") + '<span class="dock-wide-label">Settings</span>', 'data-inspector-tab="properties"');
    const geo = aiEligible ? dockTrigger("geo", "AI assistant", geoMark + "Geo", 'data-inspector-tab="ai" data-geo') : `<span class="dock-brand-mark" title="Movcues">${panelIcon("ai")}</span>`;
    const controls = `
      <div class="dock-group" data-design-controls>${geo}</div>
      <div class="dock-group dock-modes" data-design-controls role="group" aria-label="Editor mode">
        <button type="button" data-mode="design" aria-label="Edit" title="Edit"${designDisabled}>${dockIcon("edit")}<span>Edit</span></button>
        <button type="button" data-mode="target" aria-label="Target" title="Reselect page target">${dockIcon("target")}</button>
        <button type="button" data-mode="navigate" aria-label="Navigate" title="Navigate">${dockIcon("navigate")}<span>Navigate</span></button>
      </div>
      ${selectableSteps ? `<div class="dock-group" data-design-controls>
        <button type="button" data-dock-step="-1" aria-label="Previous step" title="Previous step">${dockIcon("left")}</button>
        ${dockTrigger("steps", "Manage steps", '<span class="dock-chip" data-step-label></span>')}
        <button type="button" data-dock-step="1" aria-label="Next step" title="Next step">${dockIcon("right")}</button>
        ${dockTrigger("steps", "Add step", dockIcon("plus"), "data-open-add")}
      </div>` : ""}
      <div class="dock-group" data-design-controls>${settings}
        <button type="button" data-mode="preview" aria-label="Preview" title="Preview">${dockIcon("play")}<span class="dock-wide-label">Preview</span></button>
      </div>
      <div class="dock-group" data-preview-dock hidden>
        <span class="dock-indicator">Preview</span>
        ${this.guide ? `<div class="dock-group" data-guide-preview hidden>
          <button type="button" data-preview-back aria-label="Previous preview step" title="Previous preview step">${dockIcon("left")}</button>
          <span class="dock-chip" data-preview-step></span>
          <button type="button" data-preview-next aria-label="Next preview step" title="Next preview step">${dockIcon("right")}</button>
          <button type="button" data-preview-start data-preview-reset data-reset-preview aria-label="Restart preview from the first step" title="Restart preview">${dockIcon("restart")}</button>
          <button type="button" data-preview-test hidden>Test event</button>
        </div>` : `<button type="button" data-reset-preview aria-label="Restart preview" title="Restart preview">${dockIcon("restart")}</button>`}
        ${dockTrigger("preview", "Preview status", dockIcon("more"), "data-preview-status-button")}
        ${aiEligible ? dockTrigger("geo", "Review Geo proposal", geoMark, "data-preview-geo hidden") : ""}
        <button type="button" data-exit-preview>Exit preview</button>
      </div>
      <div class="dock-group">
        ${dockTrigger("status", "Draft status", '<span class="dock-status-text" data-save-state role="status" aria-live="polite">Draft saved</span>', "data-dock-save-state")}
        <button type="button" data-save data-primary aria-label="Save draft">Save</button>
        ${dockTrigger("session", "Editor actions", dockIcon("more"), "data-session-actions")}
        <button type="button" data-close aria-label="Close editor" title="Close editor">${dockIcon("close")}</button>
      </div>`;
    const geoMarkup = `
        <section class="section ai-panel" data-ai-panel>
          <p class="muted" data-ai-context>Choose an element or ask about the whole widget.</p>
          <div class="ai-chat-history" data-ai-history aria-label="AI chat history" aria-live="polite"><div class="ai-empty-state"><p>Ask Geo to change the copy, layout, or behavior.</p></div><article class="ai-proposal" data-ai-proposal hidden><span class="ai-chat-message__role">Geo</span><strong data-ai-summary></strong><ul data-ai-operations></ul><p class="muted">Review the update, then apply it when you’re ready.</p></article></div>
          <form class="ai-composer" data-ai-form><textarea data-ai-prompt aria-label="Describe your design change" maxlength="4000" rows="2" placeholder="Ask Geo…"></textarea><div class="ai-proposal-actions" data-ai-proposal-actions hidden><button type="button" class="secondary-button" data-ai-target hidden>Select target</button><button type="button" class="secondary-button" data-ai-preview hidden>Preview design</button><button type="button" class="secondary-button" data-ai-apply>Apply</button><button type="button" class="secondary-button" data-ai-discard>Discard</button></div><div class="ai-composer-footer"><button type="button" class="secondary-button compact" data-ai-retry hidden>Retry</button><button type="button" class="secondary-button compact" data-ai-cancel hidden>Stop</button><button type="submit" class="secondary-button" data-ai-send aria-label="Send message" title="Send message">${panelIcon("send")}</button></div></form>
          <div class="ai-status" data-ai-status role="status" aria-live="polite"></div>
        </section>
      `;
    const properties = `<main class="dock-pop-body editor-properties">
        <div data-checklist-settings></div>
        <div class="notice" data-route-notice hidden><b>Page changed</b><span data-route-change></span></div>
        <section class="section composition-inspector" data-composition-inspector hidden>
          <div data-inspector="step"><label>Step label<input data-step-name type="text" maxlength="80" placeholder="Step label"></label></div>
          <div data-inspector="cell" hidden>
            <label>Direction<select data-cell-direction><option value="column">Column</option><option value="row">Row</option></select></label>
            <label>Size<select data-cell-size><option value="flexible">Flexible</option><option value="hug">Hug content</option><option value="fixed">Fixed</option></select></label>
            <label data-fixed-size hidden>Fixed size<div class="number"><input data-cell-fixed type="number" min="24" max="1200"><span>px</span></div></label>
            <label>Align<select data-cell-align><option value="stretch">Stretch</option><option value="start">Start</option><option value="center">Center</option><option value="end">End</option></select></label>
            <label>Gap<div class="number"><input data-cell-gap type="number" min="0" max="96"><span>px</span></div></label>
            <label>Padding<div class="number"><input data-cell-padding type="number" min="0" max="128"><span>px</span></div></label>
            <details class="visual-overrides"><summary>Advanced cell styles</summary><label>Background<input data-cell-background type="color" value="#ffffff"></label><label>Border<div class="number"><input data-cell-border type="number" min="0" max="16"><span>px</span></div></label><label>Radius<div class="number"><input data-cell-radius type="number" min="0" max="100"><span>px</span></div></label></details>
            <label class="check"><input data-cell-stack type="checkbox"> Stack on narrow screens</label>
          </div>
          <div data-inspector="block" hidden>
            <div data-block="heading,text"><div class="formatbar"><button type="button" data-v2-format="strong"><b>B</b></button><button type="button" data-v2-format="em"><i>I</i></button><button type="button" data-v2-format="u"><u>U</u></button><button type="button" data-v2-list="ul">• List</button><button type="button" data-v2-list="ol">1. List</button></div><div class="link-row"><input data-v2-link-url aria-label="Link URL" type="text" inputmode="url" placeholder="https://… or /path"><button type="button" class="secondary-button compact" data-v2-apply-link>Link</button></div><details class="visual-overrides"><summary>Advanced text styles</summary><label>Font size<div class="number"><input data-block-font-size type="number" min="10" max="72"><span>px</span></div></label><label>Line height<input data-block-line-height type="number" min="0.9" max="3" step="0.05"></label><label>Weight<select data-block-weight><option value="400">Regular</option><option value="500">Medium</option><option value="600">Semibold</option><option value="700">Bold</option></select></label><label>Text color<input data-block-color type="color"></label></details></div>
            <div data-block="button"><label>Label<input data-button-label type="text" maxlength="80"></label><label>Variant<select data-button-variant><option value="primary">Primary</option><option value="secondary">Secondary</option><option value="outline">Outline</option></select></label><label>Action<select data-button-action>${ordinaryButtonActionsFor(this.guide ? "guide" : "widget").map((action) => `<option value="${action.type}">${action.label}</option>`).join("")}</select></label><label data-action-url hidden>URL<input data-button-url type="url" placeholder="https://example.com/path"></label><label data-action-event hidden>Event<input data-button-event type="text" maxlength="200" placeholder="feature_clicked"></label><p class="muted" data-action-status role="status" aria-live="polite"></p><details class="visual-overrides"><summary>Button colors</summary><label>Background<input data-button-background type="color"></label><label>Text color<input data-button-color type="color"></label></details><label>Width<select data-button-width><option value="hug">Hug content</option><option value="full">Full width</option></select></label><details class="visual-overrides"><summary>Button spacing and radius</summary><label>Horizontal pad<div class="number"><input data-button-padding-x type="number" min="4" max="48"><span>px</span></div></label><label>Vertical pad<div class="number"><input data-button-padding-y type="number" min="4" max="32"><span>px</span></div></label><label>Radius<div class="number"><input data-button-radius type="number" min="0" max="48"><span>px</span></div></label></details></div>
            <div data-block="image"><button type="button" class="secondary-button" data-choose-image>Choose image</button><p class="muted">PNG, JPG or WebP · up to 10 MB. You can also drop a file onto the image.</p><p class="muted" data-image-status role="status" aria-live="polite"></p><label>Image URL<input data-v2-image-src type="url" placeholder="https://… (optional)"></label><label>Alt text<input data-v2-image-alt type="text" maxlength="500"></label><label>Fit<select data-image-fit><option value="cover">Cover</option><option value="contain">Contain</option></select></label><label>Width<div class="number"><input data-image-width type="number" min="1" max="100"><span>%</span></div></label><label>Radius<div class="number"><input data-image-radius type="number" min="0" max="100"><span>px</span></div></label></div>
            <div data-block="divider"><label>Thickness<div class="number"><input data-divider-thickness type="number" min="1" max="16"><span>px</span></div></label><label>Color<input data-divider-color type="color"></label></div>
            <div data-block="spacer"><label>Space<div class="number"><input data-spacer-size type="number" min="4" max="240"><span>px</span></div></label></div>
            <div data-block="icon"><label>Icon<select data-icon-name><option value="check">Check</option><option value="star">Star</option><option value="info">Info</option><option value="warning">Warning</option><option value="sparkles">Sparkles</option><option value="arrow">Arrow</option><option value="heart">Heart</option><option value="rocket">Rocket</option></select></label><label>Size<div class="number"><input data-icon-size type="number" min="12" max="96"><span>px</span></div></label><label>Color<input data-icon-color type="color"></label></div>
            <label>Alignment<select data-block-align><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label>
          </div>
          <div class="history-row"><button type="button" class="secondary-button compact" data-v2-undo>Undo</button><button type="button" class="secondary-button compact" data-v2-redo>Redo</button></div>
        </section>
        <section class="section content-inspector" data-content-inspector hidden>
          <div class="content-heading"><div><div class="eyebrow">Content</div><strong data-component-label>Nothing selected</strong></div><button type="button" class="secondary-button compact" data-edit-component>Edit</button></div>
          <div class="formatbar" data-text-controls><button type="button" data-format="strong" aria-label="Bold"><b>B</b></button><button type="button" data-format="em" aria-label="Italic"><i>I</i></button><button type="button" data-format="u" aria-label="Underline"><u>U</u></button><button type="button" data-list="ul" aria-label="Bulleted list">• List</button><button type="button" data-list="ol" aria-label="Numbered list">1. List</button></div>
          <div class="format-row" data-text-controls><label>Align<select data-text-align><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label></div>
          <div class="link-row" data-text-controls><input data-link-url aria-label="Link URL" type="text" inputmode="url" placeholder="https://… or /path"><button type="button" class="secondary-button compact" data-apply-link>Link</button></div>
          <div class="image-controls" data-image-controls hidden><label>Source URL<input data-image-src type="text" inputmode="url"></label><label>Alt text<input data-image-alt type="text" maxlength="500"></label><button type="button" class="secondary-button" data-apply-image>Apply image</button></div>
          <div class="history-row"><button type="button" class="secondary-button compact" data-undo disabled>Undo</button><button type="button" class="secondary-button compact" data-redo disabled>Redo</button></div>
        </section>

        <section class="section" data-step-only data-for="target">
          <div class="eyebrow">Target</div><strong class="truncate" data-target-label>Not selected</strong><div class="reliability" data-reliability></div>
          <button class="secondary-button" type="button" data-pick>Reselect target</button>
        </section>
        <details class="section settings-disclosure" data-step-only data-layering-section><summary>Layering</summary><div>
          <label>Policy<select data-layer-mode><option value="auto">Automatic</option><option value="relative">Relative to an element</option><option value="always_on_top">Always on top</option><option value="custom">Advanced / Custom</option></select></label>
          <div class="muted" data-layer-description></div>
          <div data-layer-relative hidden><strong class="truncate" data-layer-target>Not selected</strong><button class="secondary-button" type="button" data-pick-layer>Select element from page</button><label>Relationship<select data-layer-relation><option value="above">Above</option><option value="below">Below</option></select></label></div>
          <label data-layer-custom hidden>Custom z-index<input data-layer-z-index type="number" min="1" max="2147483647"></label>
        </div></details>
        <details class="section settings-disclosure" data-step-only data-close-button-section><summary>Behavior</summary><div>
          <label class="check"><input data-show-close-button type="checkbox"> Show close button</label>
        </div></details>
        <details class="section settings-disclosure" data-step-only data-placement-section><summary>Placement</summary><div>
          <div data-for="anchored"><div class="placement-grid">${placementButton("top", "Top")}${placementButton("left", "Left")}${placementButton("auto", "Auto")}${placementButton("right", "Right")}${placementButton("bottom", "Bottom")}</div><label>Alignment<select data-alignment><option value="start">Start</option><option value="center">Center</option><option value="end">End</option></select></label><label>Offset<div class="number"><input data-offset type="number" min="0" max="100"><span>px</span></div></label></div>
          <div data-for="toast"><label>Position<select data-toast-position><option value="top-left">Top left</option><option value="top-right">Top right</option><option value="bottom-left">Bottom left</option><option value="bottom-right">Bottom right</option></select></label><label>Auto-dismiss<div class="number"><input data-auto-dismiss type="number" min="500" placeholder="Disabled"><span>ms</span></div></label></div>
          <div data-for="modal"><label>Layout<select data-modal-layout><option value="center">Centered</option><option value="fullscreen">Fullscreen</option></select></label></div>
          <div data-for="backdrop"><label class="check"><input data-backdrop type="checkbox"> Backdrop</label><label>Backdrop opacity<input data-backdrop-opacity type="number" min="0" max="0.9" step="0.05"></label><label class="check"><input data-close-backdrop type="checkbox"> Dismiss on backdrop click</label></div>
          <div data-for="slideout"><label>Position<select data-slideout-position><option value="top-left">Top left</option><option value="top-right">Top right</option><option value="center-left">Center left</option><option value="center-right">Center right</option><option value="bottom-left">Bottom left</option><option value="bottom-right">Bottom right</option></select></label></div>
          <div data-for="banner"><label>Display<select data-banner-display-mode><option value="inline">Inline with page</option><option value="overlay">Overlay viewport</option></select></label><label>Position<select data-banner-position><option value="top">Top</option><option value="bottom">Bottom</option></select></label></div>
          <div data-for="cursor"><label>X offset<div class="number"><input data-cursor-x type="number"><span>px</span></div></label><label>Y offset<div class="number"><input data-cursor-y type="number"><span>px</span></div></label></div>
          <div data-for="hotspot"><label>Beacon style<select data-hotspot-style><option value="pulse">Pulse</option><option value="dot">Dot</option><option value="question">Question mark</option></select></label><label>Beacon color<input data-hotspot-color type="color"></label></div>
        </div></details>
        <section class="section" data-step-only data-step-summary hidden><div class="eyebrow">Step</div><dl><dt>Advances on</dt><dd data-advance></dd><dt>Dismissible</dt><dd data-dismissible></dd></dl></section>
        <details class="section settings-disclosure" data-step-only><summary>Experience rules</summary><dl data-configured></dl></details>
        <section class="section theme-panel" data-theme-section aria-label="Appearance">
          <div class="appearance-heading"><strong>Appearance</strong><a data-manage-themes target="_blank" rel="noopener noreferrer" hidden>Manage themes</a></div>
          <label>Theme<select data-theme-source aria-label="Theme"><option value="template">Template defaults</option><option value="site"${((_c = draft.references) == null ? void 0 : _c.siteTheme) ? "" : " disabled"}>Site default</option><option value="snapshot" disabled>Saved snapshot</option><optgroup label="Built-in presets"><option value="minimal">Editorial</option><option value="modern">Glacier</option><option value="soft">Botanical</option><option value="dark">Midnight</option></optgroup>${((_e = (_d = draft.references) == null ? void 0 : _d.stylePresets) == null ? void 0 : _e.length) ? `<optgroup label="Saved themes">${draft.references.stylePresets.map((style) => `<option value="saved:${escapeText(style.id)}">${escapeText(style.name)}</option>`).join("")}</optgroup>` : ""}</select></label>
          <div class="appearance-heading"><div class="theme-swatches" aria-label="Theme colors"><i data-theme-swatch="background"></i><i data-theme-swatch="text"></i><i data-theme-swatch="primary"></i></div><button type="button" class="secondary-button compact" data-theme-reset>Reset overrides</button></div>
          ${((_g = (_f = draft.references) == null ? void 0 : _f.layoutTemplates) == null ? void 0 : _g.length) ? `<div data-layout-controls class="appearance-template" hidden><label>Template<select data-layout-template aria-label="Template"><option value="">Current layout</option>${draft.references.layoutTemplates.map((template) => `<option value="${escapeText(template.id)}">${escapeText(template.name)}</option>`).join("")}</select></label><button type="button" class="secondary-button compact" data-apply-layout>Apply layout</button><p class="muted" data-layout-status role="status" aria-live="polite"></p></div>` : ""}
          <details class="visual-overrides"><summary>Advanced customization</summary>
          <div class="theme-group-title">Color palette</div><label>Primary<input type="color" data-theme-primary></label><label>Secondary / surface<input type="color" data-theme-secondary></label><label>Background<input type="color" data-theme-background></label><label>Text<input type="color" data-theme-text></label>
          <div class="theme-group-title">Typography</div><label>Body font<input type="text" maxlength="200" data-theme-body-font></label><label>Heading font<input type="text" maxlength="200" data-theme-heading-font></label>
          <label>Body size<div class="number"><input type="number" min="8" max="72" data-theme-body-size><span>px</span></div></label><label>Heading size<div class="number"><input type="number" min="10" max="72" data-theme-heading-size><span>px</span></div></label>
          <div class="theme-group-title">Shape & spacing</div><label>Radius<div class="number"><input type="number" min="0" max="48" data-theme-radius><span>px</span></div></label><label>Button radius<div class="number"><input type="number" min="0" max="48" data-theme-button-radius><span>px</span></div></label><label>Shadow<select data-theme-shadow><option value="theme">Theme shadow</option><option value="none">None</option><option value="soft">Soft</option><option value="strong">Strong</option></select></label><label>Spacing<div class="number"><input type="number" min="0" max="64" data-theme-spacing><span>px</span></div></label>
          </details>
          <p class="muted" data-style-status role="status" hidden></p>
        </section>
        <details class="section live"><summary>Connection & target status</summary><div class="status-ok">✓ SDK/editor connected</div><div data-preview-status></div><div data-live-target></div><div class="status-ok">✓ Current page available</div><code data-current-path></code><div data-missing-selector hidden><span>Target selector</span><code></code><button class="secondary-button" type="button" data-pick>Reselect target</button></div></details>
        <p class="hint" data-mode-hint></p>
      </main>`;
    const recovery = `<div class="dock-pop-body" data-status-content>
      <p class="muted" data-connection-status>Editor connected</p>
        <p class="hint status-error" role="alert" data-content-error hidden></p>
        <div class="save-recovery" data-save-recovery hidden><button type="button" class="secondary-button" data-retry-save>Retry save</button><button type="button" class="secondary-button" data-reload-draft hidden>Reload latest</button><button type="button" class="secondary-button" data-export-draft>Copy / Export unsaved draft</button><button type="button" class="secondary-button" data-discard-draft>Discard and close</button><span data-recovery-message>Local edits are preserved.</span></div>
      </div>`;
    const preview = `<div class="dock-pop-body">
      <p class="muted" data-trigger-status role="status" aria-live="polite"></p>
      <p class="hint"data-preview-limit>${this.guide ? "Test this Guide on the page. No production events or progress are recorded. External links are disabled. Website interactions can still run your site's JavaScript." : this.survey ? "Preview tests the full Survey. No responses, production events or progress are recorded. Website interactions can still run your site's JavaScript." : "Preview tests this step only. Links and external actions are disabled. Website interactions can still run your site's JavaScript."}</p>
      <div data-preview-checklist></div>
    </div>`;
    const previewConsent = `<div class="dock-pop-body preview-consent">
      <p>Open the Guide’s starting page in this tab and preview from step 1.</p>
      <code data-preview-destination></code>
      <p class="hint status-error" data-preview-consent-status role="status" hidden></p>
      <div class="preview-consent-actions">
        <button type="button" class="secondary-button" data-dismiss-popup data-preview-cancel>Cancel</button>
        <button type="button" class="secondary-button" data-preview-confirm>Go to start &amp; preview</button>
      </div>
    </div>`;
    const session = `<div class="dock-pop-body dock-session" aria-label="Editor actions">
      <strong class="truncate">${escapeText(draft.experience.name)}</strong>
      <div class="history-row"><button type="button" class="secondary-button" data-global-undo>Undo</button><button type="button" class="secondary-button" data-global-redo>Redo</button></div>
      <button type="button" class="secondary-button" data-return-dashboard>Return to dashboard</button>
    </div>`;
    return {
      controls,
      popups: (aiEligible ? dockPopup("geo", "Geo", geoMarkup, geoMark) : "") + dockPopup("settings", "Properties", properties) + (selectableSteps ? dockPopup("steps", this.guide ? "Guide steps" : "Survey steps", stepMarkup) : "") + dockPopup("status", "Draft status", recovery) + dockPopup("preview", "Journey preview", preview) + (this.guide ? dockPopup("preview-start", "Start Guide preview", previewConsent, "", "dialog") : "") + dockPopup("session", "Movcues Live Editor", session)
    };
  }
  stepButtons() {
    var _a, _b;
    const steps = ((_a = this.guide) == null ? void 0 : _a.steps) ?? ((_b = this.survey) == null ? void 0 : _b.steps) ?? [];
    return steps.map((step, index) => `<button class="step" type="button" data-step="${index}" aria-label="Open step ${index + 1}"><span>${index + 1}</span><small>${escapeText("label" in step && typeof step.label === "string" && step.label.trim() ? step.label : "content" in step && step.content.heading.trim() ? step.content.heading : `Step ${index + 1}`)}</small><i data-step-icon>○</i></button>`).join("");
  }
  bindPanel() {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _A, _B, _C, _D, _E;
    const root = this.root;
    root.querySelectorAll("[data-inspector-tab=ai],[data-preview-geo]").forEach((button) => button.addEventListener("click", () => this.syncAiPanel()));
    root.querySelectorAll("[data-dock-step]").forEach((button) => button.addEventListener("click", () => this.switchStep(this.stepIndex + Number(button.dataset.dockStep))));
    (_a = root.querySelector("[data-exit-preview]")) == null ? void 0 : _a.addEventListener("click", () => {
      if (this.aiPreviewReturnMode) this.discardAiPreview();
      else this.setMode(this.previewReturnMode);
    });
    (_b = root.querySelector("[data-ai-form]")) == null ? void 0 : _b.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.sendAiPrompt();
    });
    (_c = root.querySelector("[data-ai-retry]")) == null ? void 0 : _c.addEventListener("click", () => {
      const field = root.querySelector("[data-ai-prompt]");
      if (field && !field.value.trim()) field.value = this.aiRetryPrompt;
      void this.sendAiPrompt();
    });
    (_d = root.querySelector("[data-ai-cancel]")) == null ? void 0 : _d.addEventListener("click", () => this.cancelAiRequest());
    (_e = root.querySelector("[data-ai-target]")) == null ? void 0 : _e.addEventListener("click", () => this.resolveAiGuideTarget());
    (_f = root.querySelector("[data-ai-preview]")) == null ? void 0 : _f.addEventListener("click", () => this.checklist ? this.previewAiChecklistProposal() : this.survey ? this.previewAiSurveyProposal() : this.guide ? this.previewAiGuideProposal() : this.previewAiWidgetSourceProposal());
    (_g = root.querySelector("[data-ai-apply]")) == null ? void 0 : _g.addEventListener("click", () => this.applyAiProposal());
    (_h = root.querySelector("[data-ai-discard]")) == null ? void 0 : _h.addEventListener("click", () => this.discardAiProposal());
    root.querySelectorAll("[data-mode]").forEach((button) => button.addEventListener("click", () => {
      if (button.dataset.mode === "preview" && this.guide) this.requestGuidePreview(button);
      else this.setMode(button.dataset.mode);
    }));
    (_i = root.querySelector("[data-preview-confirm]")) == null ? void 0 : _i.addEventListener("click", (event) => {
      void this.confirmGuidePreview(event.currentTarget);
    });
    root.querySelectorAll("[data-pick]").forEach((button) => button.addEventListener("click", () => {
      if (this.mode !== "target") this.setMode("target");
      else this.startPicker();
    }));
    (_j = root.querySelector("[data-pick-layer]")) == null ? void 0 : _j.addEventListener("click", () => this.startLayerPicker());
    root.querySelectorAll("[data-step]").forEach((button) => button.addEventListener("click", () => this.switchStep(Number(button.dataset.step))));
    (_k = root.querySelector("[data-save]")) == null ? void 0 : _k.addEventListener("click", () => void this.persist());
    (_l = root.querySelector("[data-close]")) == null ? void 0 : _l.addEventListener("click", () => void this.close());
    (_m = root.querySelector("[data-return-dashboard]")) == null ? void 0 : _m.addEventListener("click", () => {
      var _a2;
      (_a2 = window.opener) == null ? void 0 : _a2.focus();
      void this.close();
    });
    (_n = root.querySelector("[data-retry-save]")) == null ? void 0 : _n.addEventListener("click", () => void this.persist());
    (_o = root.querySelector("[data-reload-draft]")) == null ? void 0 : _o.addEventListener("click", () => {
      if (window.confirm("Reloading discards local edits. Copy / Export them first if you need them. Reload latest?")) {
        this.recoveryDraft = null;
        window.location.reload();
      }
    });
    (_p = root.querySelector("[data-export-draft]")) == null ? void 0 : _p.addEventListener("click", () => this.exportRecovery());
    (_q = root.querySelector("[data-discard-draft]")) == null ? void 0 : _q.addEventListener("click", () => {
      if (window.confirm("Discard unsaved edits and close?")) {
        this.recoveryDraft = null;
        this.destroy();
      }
    });
    if (!this.guide) (_r = root.querySelector("[data-reset-preview]")) == null ? void 0 : _r.addEventListener("click", () => this.renderPreview());
    (_s = root.querySelector("[data-global-undo]")) == null ? void 0 : _s.addEventListener("click", () => this.globalUndo());
    (_t = root.querySelector("[data-global-redo]")) == null ? void 0 : _t.addEventListener("click", () => this.globalRedo());
    root.querySelectorAll("[data-add-step]").forEach((button) => button.addEventListener("click", () => this.addGuideStep(button.dataset.addStep)));
    (_u = root.querySelector("[data-duplicate-step]")) == null ? void 0 : _u.addEventListener("click", () => this.duplicateGuideStep());
    (_v = root.querySelector("[data-delete-step]")) == null ? void 0 : _v.addEventListener("click", () => this.deleteGuideStep());
    (_w = root.querySelector("[data-step-left]")) == null ? void 0 : _w.addEventListener("click", () => this.moveGuideStep(-1));
    (_x = root.querySelector("[data-step-right]")) == null ? void 0 : _x.addEventListener("click", () => this.moveGuideStep(1));
    (_y = root.querySelector("[data-step-name]")) == null ? void 0 : _y.addEventListener("change", (event) => {
      if (!this.guide) return;
      this.guide.steps[this.stepIndex].label = event.currentTarget.value.trim().slice(0, 80) || void 0;
      this.changed();
      this.refreshStepBar();
    });
    (_z = root.querySelector("[data-edit-component]")) == null ? void 0 : _z.addEventListener("click", () => {
      var _a2, _b2;
      (_a2 = this.compositionEditor) == null ? void 0 : _a2.editSelected();
      (_b2 = this.contentEditor) == null ? void 0 : _b2.editSelected();
    });
    root.querySelectorAll("[data-format]").forEach((button) => button.addEventListener("click", () => {
      var _a2, _b2;
      (_a2 = this.compositionEditor) == null ? void 0 : _a2.formatInline(button.dataset.format);
      (_b2 = this.contentEditor) == null ? void 0 : _b2.formatInline(button.dataset.format);
      this.syncContentInspector();
    }));
    root.querySelectorAll("[data-list]").forEach((button) => button.addEventListener("click", () => {
      var _a2, _b2;
      (_a2 = this.compositionEditor) == null ? void 0 : _a2.toggleList(button.dataset.list);
      (_b2 = this.contentEditor) == null ? void 0 : _b2.toggleList(button.dataset.list);
      this.syncContentInspector();
    }));
    (_A = root.querySelector("[data-text-align]")) == null ? void 0 : _A.addEventListener("change", (event) => {
      var _a2, _b2;
      const value = event.currentTarget.value;
      (_a2 = this.compositionEditor) == null ? void 0 : _a2.setAlignment(value);
      (_b2 = this.contentEditor) == null ? void 0 : _b2.setAlignment(value);
      this.syncContentInspector();
    });
    (_B = root.querySelector("[data-apply-link]")) == null ? void 0 : _B.addEventListener("click", () => {
      var _a2, _b2;
      const input = root.querySelector("[data-link-url]");
      const applied = input ? ((_a2 = this.compositionEditor) == null ? void 0 : _a2.applyLink(input.value)) ?? ((_b2 = this.contentEditor) == null ? void 0 : _b2.applyLink(input.value)) : false;
      if (input && !applied) {
        input.setCustomValidity("Select text in a heading or body and use an HTTP(S), email, phone, relative, or hash URL.");
        input.reportValidity();
      } else input == null ? void 0 : input.setCustomValidity("");
      this.syncContentInspector();
    });
    (_C = root.querySelector("[data-apply-image]")) == null ? void 0 : _C.addEventListener("click", () => {
      var _a2;
      const source = root.querySelector("[data-image-src]");
      const alt = root.querySelector("[data-image-alt]");
      if (source && alt && !((_a2 = this.contentEditor) == null ? void 0 : _a2.updateImage(source.value, alt.value))) source.setCustomValidity("Use an HTTP(S), relative, or supported data image URL.");
      else source == null ? void 0 : source.setCustomValidity("");
      this.syncContentInspector();
    });
    (_D = root.querySelector("[data-undo]")) == null ? void 0 : _D.addEventListener("click", () => {
      var _a2;
      (_a2 = this.contentEditor) == null ? void 0 : _a2.undo();
      this.syncContentInspector();
    });
    (_E = root.querySelector("[data-redo]")) == null ? void 0 : _E.addEventListener("click", () => {
      var _a2;
      (_a2 = this.contentEditor) == null ? void 0 : _a2.redo();
      this.syncContentInspector();
    });
    root.addEventListener("pointerdown", (event) => {
      var _a2, _b2, _c2, _d2;
      (_a2 = this.contentEditor) == null ? void 0 : _a2.rememberSelection();
      (_b2 = this.compositionEditor) == null ? void 0 : _b2.rememberSelection();
      if (!(event.target instanceof Element)) return;
      const active = (_d2 = (_c2 = document.activeElement) == null ? void 0 : _c2.shadowRoot) == null ? void 0 : _d2.activeElement;
      if (event.target.closest("[data-v2-format],[data-v2-list]") || active instanceof HTMLElement && active.isContentEditable && event.target.closest('[data-open-popup="settings"]')) {
        event.preventDefault();
      }
    }, true);
    root.addEventListener("focusin", () => {
      var _a2, _b2;
      (_a2 = this.contentEditor) == null ? void 0 : _a2.rememberSelection();
      (_b2 = this.compositionEditor) == null ? void 0 : _b2.rememberSelection();
    }, true);
    root.addEventListener("keydown", (rawEvent) => {
      var _a2;
      const event = rawEvent;
      if (event.key === "Escape") {
        (_a2 = this.contentEditor) == null ? void 0 : _a2.editSelected();
        event.preventDefault();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void this.persist();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z" && !(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)) {
        event.preventDefault();
        if (event.shiftKey) this.globalRedo();
        else this.globalUndo();
      }
    });
    this.bindThemeControls();
    this.bindCompositionInspector();
    this.bindGuideBehavior();
    this.onSelect("[data-alignment]", (value) => {
      this.currentBehavior().alignment = value;
    });
    this.onSelect("[data-layer-mode]", (value) => {
      if (value === "relative") {
        this.startLayerPicker();
        return;
      }
      if (value === "auto") this.setLayer({ mode: "auto" });
      else if (value === "always_on_top") this.setLayer({ mode: "always_on_top" });
      else {
        const current = this.currentLayer();
        this.setLayer({ mode: "custom", zIndex: (current == null ? void 0 : current.mode) === "custom" ? current.zIndex : 1e3 });
      }
    });
    this.onSelect("[data-layer-relation]", (value) => {
      const layer = this.currentLayer();
      if ((layer == null ? void 0 : layer.mode) === "relative") this.setLayer({ ...layer, relation: value });
    });
    this.onInput("[data-layer-z-index]", (value) => {
      this.setLayer({ mode: "custom", zIndex: Math.max(1, Math.min(2147483647, Math.trunc(numberValue(value, 1e3)))) });
    });
    this.onInput("[data-offset]", (value) => {
      this.currentBehavior().offset = numberValue(value, 8);
    });
    root.querySelectorAll("[data-placement]").forEach((button) => button.addEventListener("click", () => {
      this.currentBehavior().placement = button.dataset.placement;
      this.changed();
    }));
    this.onSelect("[data-toast-position]", (value) => {
      this.currentBehavior().toastPosition = value;
    });
    this.onInput("[data-auto-dismiss]", (value) => {
      this.currentBehavior().autoDismissMs = value ? numberValue(value, 0) : null;
    });
    this.onSelect("[data-modal-layout]", (value) => {
      this.currentBehavior().modalLayout = value;
    });
    this.onCheck("[data-backdrop]", (value) => {
      this.currentBehavior().backdrop = value;
    });
    this.onInput("[data-backdrop-opacity]", (value) => {
      this.currentBehavior().backdropOpacity = numberValue(value, 0.45);
    });
    this.onCheck("[data-close-backdrop]", (value) => {
      this.currentBehavior().closeOnBackdrop = value;
    });
    this.onCheck("[data-show-close-button]", (value) => {
      this.currentBehavior().showCloseButton = value;
    });
    this.onSelect("[data-slideout-position]", (value) => {
      this.currentBehavior().slideoutPosition = value;
    });
    this.onSelect("[data-banner-display-mode]", (value) => {
      this.currentBehavior().bannerDisplayMode = value;
    });
    this.onSelect("[data-banner-position]", (value) => {
      this.currentBehavior().bannerPosition = value;
    });
    this.onInput("[data-cursor-x]", (value) => {
      var _a2;
      this.currentBehavior().cursorOffset = { x: numberValue(value, 16), y: ((_a2 = this.currentBehavior().cursorOffset) == null ? void 0 : _a2.y) ?? 16 };
    });
    this.onInput("[data-cursor-y]", (value) => {
      var _a2;
      this.currentBehavior().cursorOffset = { x: ((_a2 = this.currentBehavior().cursorOffset) == null ? void 0 : _a2.x) ?? 16, y: numberValue(value, 16) };
    });
    this.onSelect("[data-hotspot-style]", (value) => {
      this.currentBehavior().hotspotStyle = value;
    });
    this.onInput("[data-hotspot-color]", (value) => {
      this.currentBehavior().hotspotColor = value;
    });
  }
  bindCompositionInspector() {
    var _a, _b, _c, _d, _e;
    const root = this.root;
    const change = (selector2, run) => {
      var _a2;
      return (_a2 = root.querySelector(selector2)) == null ? void 0 : _a2.addEventListener("change", (event) => run(event.currentTarget.value));
    };
    const input = (selector2, run) => {
      var _a2;
      return (_a2 = root.querySelector(selector2)) == null ? void 0 : _a2.addEventListener("input", (event) => run(event.currentTarget.value));
    };
    const number = (value, fallback) => {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : fallback;
    };
    change("[data-cell-direction]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateCell({ direction: value });
    });
    change("[data-cell-size]", (value) => {
      var _a2, _b2;
      const cell = (_a2 = this.compositionEditor) == null ? void 0 : _a2.getSelectedCell();
      if (!cell) return;
      (_b2 = this.compositionEditor) == null ? void 0 : _b2.updateCell({ sizing: value === "fixed" ? { mode: "fixed", value: 160 } : value === "hug" ? { mode: "hug" } : { mode: "flexible", weight: 1 } });
    });
    change("[data-cell-fixed]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateCell({ sizing: { mode: "fixed", value: Math.max(24, Math.min(1200, number(value, 160))) } });
    });
    change("[data-cell-align]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateCell({ align: value });
    });
    change("[data-cell-gap]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateCell({ gap: Math.max(0, Math.min(96, number(value, 0))) });
    });
    change("[data-cell-padding]", (value) => {
      var _a2;
      const padding = Math.max(0, Math.min(128, number(value, 0)));
      (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateCell({ padding: { top: padding, right: padding, bottom: padding, left: padding } });
    });
    change("[data-cell-background]", (value) => {
      var _a2, _b2;
      const cell = (_a2 = this.compositionEditor) == null ? void 0 : _a2.getSelectedCell();
      (_b2 = this.compositionEditor) == null ? void 0 : _b2.updateCell({ style: { ...cell == null ? void 0 : cell.style, background: value } });
    });
    change("[data-cell-border]", (value) => {
      var _a2, _b2;
      const cell = (_a2 = this.compositionEditor) == null ? void 0 : _a2.getSelectedCell();
      (_b2 = this.compositionEditor) == null ? void 0 : _b2.updateCell({ style: { ...cell == null ? void 0 : cell.style, borderWidth: Math.max(0, Math.min(16, number(value, 0))) } });
    });
    change("[data-cell-radius]", (value) => {
      var _a2, _b2;
      const cell = (_a2 = this.compositionEditor) == null ? void 0 : _a2.getSelectedCell();
      (_b2 = this.compositionEditor) == null ? void 0 : _b2.updateCell({ style: { ...cell == null ? void 0 : cell.style, borderRadius: Math.max(0, Math.min(100, number(value, 0))) } });
    });
    (_a = root.querySelector("[data-cell-stack]")) == null ? void 0 : _a.addEventListener("change", (event) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateCell({ responsiveStack: event.currentTarget.checked });
    });
    change("[data-block-align]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateBlock({ align: value });
    });
    change("[data-block-font-size]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateBlock({ inheritTypography: false, fontSize: Math.max(10, Math.min(72, number(value, 15))) });
    });
    change("[data-block-line-height]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateBlock({ inheritTypography: false, lineHeight: Math.max(0.9, Math.min(3, number(value, 1.5))) });
    });
    change("[data-block-weight]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateBlock({ inheritTypography: false, weight: number(value, 400) });
    });
    change("[data-block-color]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateBlock({ color: value });
    });
    change("[data-button-label]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateBlock({ label: value.trim().slice(0, 80) || "Button" });
    });
    change("[data-button-variant]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateBlock({ variant: value });
    });
    change("[data-button-width]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateBlock({ width: value });
    });
    change("[data-button-background]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateBlock({ background: value });
    });
    change("[data-button-color]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateBlock({ color: value });
    });
    input("[data-button-padding-x]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateBlock({ paddingX: Math.max(4, Math.min(48, number(value, 16))) });
    });
    change("[data-button-padding-y]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateBlock({ paddingY: Math.max(4, Math.min(32, number(value, 9))) });
    });
    change("[data-button-radius]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateBlock({ inheritRadius: false, radius: Math.max(0, Math.min(48, number(value, 8))) });
    });
    change("[data-button-action]", (value) => {
      var _a2, _b2, _c2, _d2;
      if (value === "open_url" || value === "track_event") {
        (_a2 = this.root) == null ? void 0 : _a2.querySelectorAll("[data-action-url],[data-action-event]").forEach((group) => {
          group.hidden = true;
        });
        const field = (_b2 = this.root) == null ? void 0 : _b2.querySelector(value === "open_url" ? "[data-action-url]" : "[data-action-event]");
        if (field) field.hidden = false;
        const input2 = (_c2 = this.root) == null ? void 0 : _c2.querySelector(value === "open_url" ? "[data-button-url]" : "[data-button-event]");
        if (input2) {
          input2.value = "";
          input2.focus();
        }
        this.setText("[data-action-status]", value === "open_url" ? "Enter a complete HTTP(S) URL to apply this action." : "Enter an event name to apply this action.");
        return;
      }
      this.setText("[data-action-status]", "");
      (_d2 = this.compositionEditor) == null ? void 0 : _d2.updateButtonAction({ type: value });
    });
    change("[data-button-url]", (value) => {
      var _a2;
      const url = value.trim();
      if (!/^https?:\/\//i.test(url)) {
        this.setText("[data-action-status]", "Enter a complete HTTP(S) URL to apply this action.");
        return;
      }
      this.setText("[data-action-status]", "");
      (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateButtonAction({ type: "open_url", url });
    });
    change("[data-button-event]", (value) => {
      var _a2;
      const eventName = value.trim();
      if (!eventName) {
        this.setText("[data-action-status]", "Enter an event name to apply this action.");
        return;
      }
      this.setText("[data-action-status]", "");
      (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateButtonAction({ type: "track_event", eventName });
    });
    change("[data-v2-image-src]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.setImageSource(value.trim());
    });
    (_b = root.querySelector("[data-choose-image]")) == null ? void 0 : _b.addEventListener("click", () => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.chooseImageFile();
    });
    change("[data-v2-image-alt]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateBlock({ alt: value.slice(0, 500) });
    });
    change("[data-image-fit]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateBlock({ fit: value });
    });
    change("[data-image-width]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateBlock({ width: Math.max(1, Math.min(100, number(value, 100))) });
    });
    change("[data-image-radius]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateBlock({ radius: Math.max(0, Math.min(100, number(value, 0))) });
    });
    change("[data-divider-thickness]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateBlock({ thickness: Math.max(1, Math.min(16, number(value, 1))) });
    });
    change("[data-divider-color]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateBlock({ color: value });
    });
    change("[data-spacer-size]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateBlock({ size: Math.max(4, Math.min(240, number(value, 24))) });
    });
    change("[data-icon-name]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateBlock({ icon: value });
    });
    change("[data-icon-size]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateBlock({ size: Math.max(12, Math.min(96, number(value, 28))) });
    });
    change("[data-icon-color]", (value) => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.updateBlock({ color: value });
    });
    root.querySelectorAll("[data-v2-format]").forEach((button) => button.addEventListener("click", () => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.formatInline(button.dataset.v2Format);
    }));
    root.querySelectorAll("[data-v2-list]").forEach((button) => button.addEventListener("click", () => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.toggleList(button.dataset.v2List);
    }));
    (_c = root.querySelector("[data-v2-apply-link]")) == null ? void 0 : _c.addEventListener("click", () => {
      var _a2;
      const input2 = root.querySelector("[data-v2-link-url]");
      if (input2 && !((_a2 = this.compositionEditor) == null ? void 0 : _a2.applyLink(input2.value))) {
        input2.setCustomValidity("Use an HTTP(S), email, phone, relative, or hash URL.");
        input2.reportValidity();
      } else input2 == null ? void 0 : input2.setCustomValidity("");
    });
    (_d = root.querySelector("[data-v2-undo]")) == null ? void 0 : _d.addEventListener("click", () => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.undo();
    });
    (_e = root.querySelector("[data-v2-redo]")) == null ? void 0 : _e.addEventListener("click", () => {
      var _a2;
      return (_a2 = this.compositionEditor) == null ? void 0 : _a2.redo();
    });
  }
  themeState() {
    var _a;
    const owner = this.checklist ?? this.definition;
    if (owner.visualTheme) return owner.visualTheme;
    const design = ((_a = this.checklist) == null ? void 0 : _a.design) ?? this.definition.design;
    const base = cloneOnsite(design.theme.siteTheme ?? EXPERIENCE_PRESETS.modern);
    base.colors.background = design.theme.background;
    base.colors.text = design.theme.foreground;
    base.colors.primary = design.theme.primary;
    base.spacing = design.theme.spacing ?? base.spacing;
    return { source: "template", templateTokens: cloneOnsite(base), baseTokens: base, overrides: {} };
  }
  ensureThemeState() {
    const owner = this.checklist ?? this.definition;
    owner.visualTheme ?? (owner.visualTheme = this.themeState());
    if (this.checklist) this.definition.visualTheme = owner.visualTheme;
    return owner.visualTheme;
  }
  applyVisualTheme(render = true) {
    var _a;
    const state = this.ensureThemeState(), tokens = resolvedTheme(state), radius = tokens.radii.md <= 6 ? "sm" : tokens.radii.md >= 18 ? "lg" : "md";
    const design = ((_a = this.checklist) == null ? void 0 : _a.design) ?? this.definition.design;
    design.theme = { background: tokens.colors.background, foreground: tokens.colors.text, primary: tokens.colors.primary, borderRadius: radius, spacing: state.overrides.spacing ?? tokens.spacing, siteTheme: tokens };
    if (this.checklist) {
      this.checklist.design = design;
      this.checklist.visualTheme = state;
      this.definition.design = design;
      this.definition.visualTheme = state;
    }
    if (render) this.changed();
  }
  bindThemeControls() {
    var _a, _b, _c, _d, _e, _f;
    const root = this.root;
    const manage = root.querySelector("[data-manage-themes]");
    const studioUrl = (_b = (_a = this.draft) == null ? void 0 : _a.references) == null ? void 0 : _b.themeStudioUrl;
    if (manage && studioUrl && /^https?:\/\//i.test(studioUrl)) {
      manage.href = studioUrl;
      manage.hidden = false;
    }
    (_c = root.querySelector("[data-theme-source]")) == null ? void 0 : _c.addEventListener("change", (event) => {
      var _a2, _b2, _c2, _d2, _e2, _f2;
      const value = event.currentTarget.value;
      const state = this.ensureThemeState();
      const component = this.checklist ? "checklist" : this.guide ? "guide" : ((_a2 = this.draft) == null ? void 0 : _a2.experience.widgetType) ?? "modal";
      const style = (_d2 = (_c2 = (_b2 = this.draft) == null ? void 0 : _b2.references) == null ? void 0 : _c2.stylePresets) == null ? void 0 : _d2.find((item) => `saved:${item.id}` === value);
      const site = (_f2 = (_e2 = this.draft) == null ? void 0 : _e2.references) == null ? void 0 : _f2.siteTheme;
      delete state.preset;
      delete state.savedStyleId;
      if (style) {
        state.source = "preset";
        state.savedStyleId = style.id;
        state.baseTokens = authoringThemeSnapshot(style.tokens, component);
      } else if (value === "site" && site) {
        state.source = "site";
        state.baseTokens = authoringThemeSnapshot(site, component);
      } else if (Object.prototype.hasOwnProperty.call(EXPERIENCE_PRESETS, value)) {
        state.source = "preset";
        state.preset = value;
        state.baseTokens = authoringThemeSnapshot(EXPERIENCE_PRESETS[state.preset], component);
      } else {
        state.source = "template";
        state.baseTokens = cloneOnsite(state.templateTokens);
      }
      this.applyVisualTheme();
    });
    (_d = root.querySelector("[data-apply-layout]")) == null ? void 0 : _d.addEventListener("click", (event) => {
      var _a2;
      const id = (_a2 = root.querySelector("[data-layout-template]")) == null ? void 0 : _a2.value;
      if (id) void this.applyLayoutTemplate(id, event.currentTarget);
    });
    const override = (key, value) => {
      const next = this.ensureThemeState();
      if (value === "" || value === void 0) delete next.overrides[key];
      else next.overrides[key] = value;
      this.applyVisualTheme();
    };
    const color = (selector2, key) => {
      var _a2;
      return (_a2 = root.querySelector(selector2)) == null ? void 0 : _a2.addEventListener("change", (event) => override(key, event.currentTarget.value));
    };
    const textInput = (selector2, key) => {
      var _a2;
      return (_a2 = root.querySelector(selector2)) == null ? void 0 : _a2.addEventListener("change", (event) => override(key, event.currentTarget.value.trim()));
    };
    const number = (selector2, key, min, max) => {
      var _a2;
      return (_a2 = root.querySelector(selector2)) == null ? void 0 : _a2.addEventListener("change", (event) => {
        const value = Number(event.currentTarget.value);
        override(key, Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : void 0);
      });
    };
    color("[data-theme-primary]", "primary");
    color("[data-theme-secondary]", "secondary");
    color("[data-theme-background]", "background");
    color("[data-theme-text]", "text");
    textInput("[data-theme-body-font]", "bodyFontFamily");
    textInput("[data-theme-heading-font]", "headingFontFamily");
    number("[data-theme-body-size]", "bodyFontSize", 8, 72);
    number("[data-theme-heading-size]", "headingFontSize", 10, 72);
    number("[data-theme-radius]", "radius", 0, 48);
    number("[data-theme-button-radius]", "buttonRadius", 0, 48);
    number("[data-theme-spacing]", "spacing", 0, 64);
    (_e = root.querySelector("[data-theme-shadow]")) == null ? void 0 : _e.addEventListener("change", (event) => {
      const mode = event.currentTarget.value;
      if (mode === "theme") return override("shadow", void 0);
      if (mode === "none") return override("shadow", { x: 0, y: 0, blur: 0, spread: 0, color: "transparent" });
      const source = this.ensureThemeState().baseTokens.shadows.md;
      override("shadow", { ...source, y: mode === "soft" ? Math.min(source.y, 10) : Math.max(source.y, 20), blur: mode === "soft" ? Math.min(source.blur, 28) : Math.max(source.blur, 56) });
    });
    (_f = root.querySelector("[data-theme-reset]")) == null ? void 0 : _f.addEventListener("click", () => {
      this.ensureThemeState().overrides = {};
      this.applyVisualTheme();
      const status = root.querySelector("[data-style-status]");
      if (status) {
        status.hidden = false;
        status.textContent = "Theme defaults restored. Block and cell styles were kept.";
      }
    });
  }
  async applyLayoutTemplate(id, button) {
    var _a, _b;
    const definition = this.definition;
    const widgetType = (_a = this.draft) == null ? void 0 : _a.experience.widgetType;
    const bridge = this.bridge;
    if (!definition || !("content" in definition) || !widgetType || !bridge || this.mode !== "design" || !this.flushContent()) return;
    const builder = definition.builder;
    const current = onsiteDocumentFromBuilder(builder);
    if (!builder || !current || current.schemaVersion !== 2 || isSourceAuthored(builder)) return;
    const generation = this.editGeneration;
    button.disabled = true;
    try {
      let fill = function(cell) {
        var _a2, _b2;
        if (cell.block) {
          const original = (_a2 = slots.get(cell.block.type)) == null ? void 0 : _a2.shift();
          if (!original) throw new Error("This layout needs a different set of blocks. Choose it when creating a new experience.");
          cell.block = cloneOnsite(original);
        }
        (_b2 = cell.children) == null ? void 0 : _b2.forEach(fill);
      };
      const template = await bridge.loadLayoutTemplate(id);
      if (this.definition !== definition || this.editGeneration !== generation || this.mode !== "design") {
        throw new Error("The design changed. Choose the template again to apply it.");
      }
      if (template.version !== 1 || template.document.schemaVersion !== 2) throw new Error("This template version is unavailable.");
      const next = duplicateDocument(template.document);
      const slots = /* @__PURE__ */ new Map();
      for (const block of listBlocks(current.root)) {
        const sameType = slots.get(block.type) ?? [];
        sameType.push(block);
        slots.set(block.type, sameType);
      }
      fill(next.root);
      if ([...slots.values()].some((blocks) => blocks.length)) throw new Error("This layout would leave out existing content. Choose it when creating a new experience.");
      const candidate = cloneOnsite(builder);
      const { content } = applyOnsiteDocument(candidate, next, widgetType);
      definition.builder = candidate;
      definition.content = content;
      definition.template = { id: template.id, version: 1 };
      (_b = this.compositionEditor) == null ? void 0 : _b.destroy();
      this.compositionEditor = null;
      this.compositionSelection = { kind: "step", label: "Step" };
      this.changed();
      this.setText("[data-layout-status]", "Layout applied. Content and actions were kept.");
    } catch (error) {
      this.setText("[data-layout-status]", error instanceof Error ? error.message : "The layout could not be applied.");
    } finally {
      button.disabled = false;
    }
  }
  syncThemeInspector() {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
    if (!this.root || !this.definition) return;
    const layoutControls = this.root.querySelector("[data-layout-controls]");
    if (layoutControls) {
      const builder = this.currentBuilder();
      layoutControls.hidden = this.mode !== "design" || isSourceAuthored(builder) || ((_a = onsiteDocumentFromBuilder(builder)) == null ? void 0 : _a.schemaVersion) !== 2;
      const template = this.definition.template;
      this.setValue("[data-layout-template]", ((_d = (_c = (_b = this.draft) == null ? void 0 : _b.references) == null ? void 0 : _c.layoutTemplates) == null ? void 0 : _d.some((item) => item.id === (template == null ? void 0 : template.id))) ? template.id : "");
    }
    const state = this.themeState();
    const tokens = resolvedTheme(state);
    const saved = (_g = (_f = (_e = this.draft) == null ? void 0 : _e.references) == null ? void 0 : _f.stylePresets) == null ? void 0 : _g.some((style) => style.id === state.savedStyleId);
    const source = state.source === "preset" ? state.preset ?? (saved ? `saved:${state.savedStyleId}` : "snapshot") : state.source === "site" && !((_i = (_h = this.draft) == null ? void 0 : _h.references) == null ? void 0 : _i.siteTheme) ? "snapshot" : state.source;
    this.setValue("[data-theme-source]", source);
    for (const color of ["background", "primary", "text"]) {
      const swatch = this.root.querySelector(`[data-theme-swatch="${color}"]`);
      if (swatch) {
        swatch.style.background = tokens.colors[color];
        swatch.title = tokens.colors[color];
      }
    }
    this.setValue("[data-theme-primary]", tokens.colors.primary);
    this.setValue("[data-theme-secondary]", tokens.colors.surface);
    this.setValue("[data-theme-background]", tokens.colors.background);
    this.setValue("[data-theme-text]", tokens.colors.text);
    this.setValue("[data-theme-body-font]", tokens.typography.bodyFontFamily);
    this.setValue("[data-theme-heading-font]", tokens.typography.headingFontFamily);
    this.setValue("[data-theme-body-size]", String(tokens.typography.bodyFontSize));
    this.setValue("[data-theme-heading-size]", String(tokens.typography.headingFontSize));
    this.setValue("[data-theme-radius]", String(state.overrides.radius ?? tokens.radii.md));
    this.setValue("[data-theme-button-radius]", String(tokens.radii.md));
    this.setValue("[data-theme-shadow]", ((_j = state.overrides.shadow) == null ? void 0 : _j.color) === "transparent" ? "none" : state.overrides.shadow ? "strong" : "theme");
    this.setValue("[data-theme-spacing]", String(state.overrides.spacing ?? tokens.spacing ?? 0));
  }
  guideBehaviorMarkup() {
    return `<div class="guide-behavior"><div class="eyebrow">Step behavior</div>
      <label>Advance when<select data-guide-trigger aria-label="Advance when"><option value="button">Guide button</option><option value="element_click">Website element click</option><option value="element_hover">Website element hover</option><option value="custom_event">Custom event</option><option value="route">Route change</option></select></label>
      <p class="muted" data-guide-trigger-help></p>
      <div data-guide-config="element"><label class="check"><input type="checkbox" data-guide-use-position> Use the positioning element</label><strong class="truncate" data-guide-interaction-label></strong><p class="muted" data-guide-interaction-status role="status"></p><button type="button" class="secondary-button" data-guide-pick-interaction>Select website element</button></div>
      <label data-guide-config="hover">Hover duration<div class="number"><input type="number" min="100" max="60000" step="100" data-guide-hover aria-label="Hover duration"><span>ms</span></div></label>
      <label data-guide-config="event">Event name<input type="text" maxlength="200" placeholder="e.g. project_created" data-guide-event aria-label="Guide event name"></label>
      <div data-guide-config="route"><label>Page matches<select data-guide-route-operator aria-label="Guide route comparison"><option value="equals">Exactly</option><option value="starts_with">Starts with</option><option value="ends_with">Ends with</option><option value="contains">Contains</option><option value="matches_pattern">Wildcard pattern</option></select></label><label>Page path<input type="text" maxlength="500" data-guide-route placeholder="/projects" aria-label="Guide route path"></label><p class="muted" data-guide-route-extra>Existing additional page rules are preserved.</p></div>
      <label>Show after<div class="number"><input type="number" min="0" max="30000" step="100" data-guide-delay aria-label="Presentation delay"><span>ms</span></div></label>
      <div data-guide-missing><label>Missing target<select data-guide-missing-action aria-label="Missing-target behavior"><option value="wait">Wait for target</option><option value="skip">Skip to next step</option><option value="dismiss">Dismiss Guide</option></select></label><label>Wait up to<div class="number"><input type="number" min="100" max="60000" step="100" data-guide-timeout aria-label="Target wait timeout"><span>ms</span></div></label><p class="muted">Wait pauses this Guide at the timeout. Navigation or reopening retries discovery.</p></div>
      <label class="check"><input type="checkbox" data-guide-dismissible> Allow visitors to dismiss</label>
    </div>`;
  }
  bindGuideBehavior() {
    var _a, _b, _c, _d, _e, _f, _g;
    if (!this.guide || !this.root) return;
    const change = (selector2, run) => {
      var _a2;
      return (_a2 = this.root.querySelector(selector2)) == null ? void 0 : _a2.addEventListener("change", (event) => {
        run(event.currentTarget.value);
        this.changed();
      });
    };
    const bounded = (value, min, max, fallback) => Math.max(min, Math.min(max, Math.round(numberValue(value, fallback))));
    change("[data-guide-trigger]", (value) => {
      const step = this.guide.steps[this.stepIndex];
      if ((value === "element_click" || value === "element_hover") && !guideStepRequiresTarget(step)) return;
      const old = step.advance;
      const target = (old == null ? void 0 : old.type) === "element_click" || (old == null ? void 0 : old.type) === "element_hover" ? old.target : void 0;
      step.advance = value === "custom_event" ? { type: value, eventName: (old == null ? void 0 : old.type) === value ? old.eventName : "" } : value === "route" ? { type: value, pageRules: (old == null ? void 0 : old.type) === value ? old.pageRules : [{ id: editorId("rule"), kind: "include", operator: "equals", value: currentPagePath() }] } : value === "element_hover" ? { type: value, durationMs: (old == null ? void 0 : old.type) === value ? old.durationMs : 500, ...target ? { target } : {} } : value === "element_click" ? { type: value, ...target ? { target } : {} } : { type: "button" };
    });
    change("[data-guide-hover]", (value) => {
      const advance = this.guide.steps[this.stepIndex].advance;
      if ((advance == null ? void 0 : advance.type) === "element_hover") advance.durationMs = bounded(value, 100, 6e4, 500);
    });
    change("[data-guide-event]", (value) => {
      const advance = this.guide.steps[this.stepIndex].advance;
      if ((advance == null ? void 0 : advance.type) === "custom_event") advance.eventName = value.trim();
    });
    const route = () => {
      const advance = this.guide.steps[this.stepIndex].advance;
      return (advance == null ? void 0 : advance.type) === "route" ? advance.pageRules.find((rule) => rule.kind === "include") : void 0;
    };
    change("[data-guide-route]", (value) => {
      const rule = route();
      if (rule) rule.value = value.trim();
    });
    change("[data-guide-route-operator]", (value) => {
      const rule = route();
      if (rule) rule.operator = value;
    });
    change("[data-guide-delay]", (value) => {
      const step = this.guide.steps[this.stepIndex];
      step.presentation = { ...step.presentation, delayMs: bounded(value, 0, 3e4, 0) };
    });
    const missing = () => {
      var _a2;
      const step = this.guide.steps[this.stepIndex];
      return step.presentation = { ...step.presentation, missingTarget: ((_a2 = step.presentation) == null ? void 0 : _a2.missingTarget) ?? { action: "wait", timeoutMs: 5e3 } };
    };
    change("[data-guide-missing-action]", (value) => {
      missing().missingTarget.action = value;
    });
    change("[data-guide-timeout]", (value) => {
      missing().missingTarget.timeoutMs = bounded(value, 100, 6e4, 5e3);
    });
    (_a = this.root.querySelector("[data-guide-use-position]")) == null ? void 0 : _a.addEventListener("change", (event) => {
      const advance = this.guide.steps[this.stepIndex].advance;
      if (event.currentTarget.checked && ((advance == null ? void 0 : advance.type) === "element_click" || (advance == null ? void 0 : advance.type) === "element_hover")) {
        delete advance.target;
        this.changed();
      } else this.pickGuideInteraction();
    });
    (_b = this.root.querySelector("[data-guide-pick-interaction]")) == null ? void 0 : _b.addEventListener("click", () => this.pickGuideInteraction());
    (_c = this.root.querySelector("[data-guide-dismissible]")) == null ? void 0 : _c.addEventListener("change", (event) => {
      this.guide.steps[this.stepIndex].behavior.dismissible = event.currentTarget.checked;
      this.changed();
    });
    (_d = this.root.querySelector("[data-preview-reset]")) == null ? void 0 : _d.addEventListener("click", (event) => {
      this.requestGuidePreview(event.currentTarget);
    });
    (_e = this.root.querySelector("[data-preview-next]")) == null ? void 0 : _e.addEventListener("click", () => this.advanceGuidePreview(1));
    (_f = this.root.querySelector("[data-preview-back]")) == null ? void 0 : _f.addEventListener("click", () => this.advanceGuidePreview(-1));
    (_g = this.root.querySelector("[data-preview-test]")) == null ? void 0 : _g.addEventListener("click", () => {
      var _a2;
      const advance = (_a2 = this.guide) == null ? void 0 : _a2.steps[this.stepIndex].advance;
      if (this.mode === "preview" && !this.guidePreviewComplete && ((advance == null ? void 0 : advance.type) === "custom_event" || (advance == null ? void 0 : advance.type) === "route")) this.advanceGuidePreview(1);
    });
  }
  pickGuideInteraction() {
    var _a, _b, _c, _d, _e, _f;
    const step = (_a = this.guide) == null ? void 0 : _a.steps[this.stepIndex];
    if (!step || !this.flushContent() || !(((_b = step.advance) == null ? void 0 : _b.type) === "element_click" || ((_c = step.advance) == null ? void 0 : _c.type) === "element_hover")) return;
    const generation = ++this.selectionGeneration;
    this.picker.cancel();
    (_d = this.dock) == null ? void 0 : _d.show(null);
    (_e = this.contentEditor) == null ? void 0 : _e.destroy();
    this.contentEditor = null;
    (_f = this.compositionEditor) == null ? void 0 : _f.destroy();
    this.compositionEditor = null;
    this.previewGeneration++;
    this.preview.destroy();
    this.previewRendered = false;
    this.setText("[data-mode-hint]", "Select the website element that advances this step. Its positioning target stays unchanged. Escape cancels.");
    void this.picker.pick().then((target) => {
      var _a2, _b2, _c2, _d2;
      if (generation !== this.selectionGeneration || ((_b2 = (_a2 = this.guide) == null ? void 0 : _a2.steps[this.stepIndex]) == null ? void 0 : _b2.id) !== step.id) return;
      if (target && (((_c2 = step.advance) == null ? void 0 : _c2.type) === "element_click" || ((_d2 = step.advance) == null ? void 0 : _d2.type) === "element_hover")) {
        step.advance.target = { ...target, targetContext: { pagePath: currentPagePath() } };
        this.changed();
      } else {
        this.renderPreview();
        this.syncPanel();
      }
    });
  }
  syncGuideBehavior() {
    var _a, _b, _c, _d, _e, _f;
    if (!this.root) return;
    const controls = this.root.querySelector("[data-guide-preview]");
    if (controls) controls.hidden = !this.guide || this.mode !== "preview";
    if (!this.guide) return;
    const step = this.guide.steps[this.stepIndex];
    const advance = step.advance;
    const type = (advance == null ? void 0 : advance.type) ?? "button";
    const anchored = guideStepRequiresTarget(step);
    this.setValue("[data-guide-trigger]", type);
    this.root.querySelectorAll("[data-guide-trigger] option").forEach((option) => {
      option.disabled = !anchored && ["element_click", "element_hover"].includes(option.value);
    });
    this.setText("[data-guide-trigger-help]", type === "button" ? "Buttons configured as Next step advance this Guide. Website click and hover triggers are available on Anchored Cards." : type === "element_click" ? "A click on the selected website element advances once; the normal click still works." : type === "element_hover" ? "Keep the pointer over the selected element for the specified duration." : type === "custom_event" ? "Advance when the SDK receives this exact event name." : "Advance on a future navigation matching this path. Use * for wildcard patterns.");
    this.root.querySelectorAll("[data-guide-config]").forEach((group) => {
      const config = group.dataset.guideConfig;
      group.hidden = config === "element" ? !["element_click", "element_hover"].includes(type) : config === "hover" ? type !== "element_hover" : config === "event" ? type !== "custom_event" : type !== "route";
    });
    const target = guideInteractionTarget(step);
    const hasTarget = (advance == null ? void 0 : advance.type) === "element_click" || (advance == null ? void 0 : advance.type) === "element_hover" ? Boolean(advance.target) : false;
    this.setChecked("[data-guide-use-position]", !hasTarget);
    this.setText("[data-guide-interaction-label]", (target == null ? void 0 : target.label) ?? (target == null ? void 0 : target.primarySelector) ?? "No element selected");
    let count = 0;
    if (target) try {
      count = document.querySelectorAll(target.primarySelector).length;
    } catch {
    }
    this.setText("[data-guide-interaction-status]", target ? `${capitalize(target.reliability)} selector · ${count} primary matches · ${this.targetStatus(target) === "found" ? "Found" : "Missing or on another page"}` : "Select an element or configure a positioning target first.");
    this.setValue("[data-guide-hover]", String((advance == null ? void 0 : advance.type) === "element_hover" ? advance.durationMs ?? 500 : 500));
    this.setValue("[data-guide-event]", (advance == null ? void 0 : advance.type) === "custom_event" ? advance.eventName : "");
    const rule = (advance == null ? void 0 : advance.type) === "route" ? advance.pageRules.find((item) => item.kind === "include") : void 0;
    this.setValue("[data-guide-route]", (rule == null ? void 0 : rule.value) ?? "");
    this.setValue("[data-guide-route-operator]", (rule == null ? void 0 : rule.operator) ?? "equals");
    this.root.querySelector("[data-guide-route-extra]").hidden = (advance == null ? void 0 : advance.type) !== "route" || advance.pageRules.length <= 1;
    this.setValue("[data-guide-delay]", String(((_a = step.presentation) == null ? void 0 : _a.delayMs) ?? 0));
    this.setValue("[data-guide-missing-action]", ((_c = (_b = step.presentation) == null ? void 0 : _b.missingTarget) == null ? void 0 : _c.action) ?? "wait");
    this.setValue("[data-guide-timeout]", String(((_e = (_d = step.presentation) == null ? void 0 : _d.missingTarget) == null ? void 0 : _e.timeoutMs) ?? 5e3));
    this.root.querySelector("[data-guide-missing]").hidden = !anchored;
    this.setChecked("[data-guide-dismissible]", step.behavior.dismissible ?? true);
    this.setText("[data-preview-step]", `${this.guidePreviewComplete ? "Complete · " : ""}${this.stepIndex + 1}/${this.guide.steps.length}`);
    (_f = this.root.querySelector("[data-preview-step]")) == null ? void 0 : _f.setAttribute(
      "aria-label",
      this.guidePreviewComplete ? "Journey complete" : `Step ${this.stepIndex + 1} of ${this.guide.steps.length}`
    );
    this.root.querySelector("[data-preview-back]").disabled = this.stepIndex === 0;
    this.root.querySelector("[data-preview-next]").disabled = this.guidePreviewComplete;
    const test = this.root.querySelector("[data-preview-test]");
    test.hidden = !["custom_event", "route"].includes(type) || this.guidePreviewComplete;
    test.textContent = type === "route" ? "Simulate match" : "Test event";
  }
  previewTriggerHint() {
    var _a;
    const advance = (_a = this.guide) == null ? void 0 : _a.steps[this.stepIndex].advance;
    return this.guidePreviewComplete ? "Guide preview complete. Reset to start again." : (advance == null ? void 0 : advance.type) === "custom_event" ? `Waiting for “${advance.eventName}”. Test event is preview-only.` : (advance == null ? void 0 : advance.type) === "route" ? "Waiting for matching navigation. Simulate match does not navigate." : (advance == null ? void 0 : advance.type) === "element_click" ? "Click the configured website element." : (advance == null ? void 0 : advance.type) === "element_hover" ? "Hover over the configured website element." : "Click a Next step button.";
  }
  guidePreviewStartPage() {
    var _a, _b, _c;
    if (!this.guide) return null;
    const first = this.guide.steps[0];
    const context = first && guideStepRequiresTarget(first) ? (_a = first.target) == null ? void 0 : _a.targetContext : void 0;
    const launch = sameOriginGuidePage(this.guideLaunchPath);
    const targetPage = sameOriginGuidePage(context == null ? void 0 : context.pagePath);
    if (targetPage) {
      if (matchesGuideTargetPage(first.target, currentPagePath())) return null;
      if (launch && matchesGuideTargetPage(first.target, launch.pathname + launch.search + launch.hash)) return launch;
      return targetPage;
    }
    const exact = ((_b = this.definition) == null ? void 0 : _b.targeting.pageRules.filter((rule) => rule.kind === "include" && rule.operator === "equals")) ?? [];
    const buildRule = exact.find((rule) => rule.id === "build_page" || rule.id === "build_page_exact");
    const configured = sameOriginGuidePage((_c = buildRule ?? (exact.length === 1 ? exact[0] : void 0)) == null ? void 0 : _c.value);
    const start = configured && (!launch || launch.pathname !== configured.pathname || configured.search && launch.search !== configured.search || configured.hash && launch.hash !== configured.hash) ? configured : launch ?? configured;
    if (!start) return null;
    if (start.pathname === location.pathname && (!start.search || start.search === location.search) && (!start.hash || start.hash === location.hash)) return null;
    return start;
  }
  requestGuidePreview(opener) {
    var _a, _b, _c;
    if (this.guidePreviewDestination || this.mode !== "preview" && this.aiPreviewReturnMode) return;
    this.previewConsentVersion++;
    const destination = this.aiPreviewReturnMode ? null : this.guidePreviewStartPage();
    if (!destination) {
      this.startGuidePreview();
      return;
    }
    this.setText("[data-preview-destination]", destination.pathname + destination.hash);
    this.setGuidePreviewConsentStatus("");
    (_a = this.dock) == null ? void 0 : _a.show("preview-start", opener);
    (_c = (_b = this.root) == null ? void 0 : _b.querySelector("[data-preview-cancel]")) == null ? void 0 : _c.focus({ preventScroll: true });
  }
  setGuidePreviewConsentStatus(message) {
    var _a;
    const status = (_a = this.root) == null ? void 0 : _a.querySelector("[data-preview-consent-status]");
    if (status) {
      status.textContent = message;
      status.hidden = !message;
    }
  }
  async confirmGuidePreview(button) {
    var _a, _b, _c, _d, _e;
    if (((_a = this.dock) == null ? void 0 : _a.activePopup) !== "preview-start" || this.guidePreviewDestination) return;
    const destination = this.guidePreviewStartPage();
    if (!destination) {
      (_b = this.dock) == null ? void 0 : _b.show(null);
      this.startGuidePreview();
      return;
    }
    const lifecycle = this.lifecycle;
    const consent = this.previewConsentVersion;
    button.disabled = true;
    this.setGuidePreviewConsentStatus(this.dirty || this.saveInFlight ? "Saving your changes before opening the starting page…" : "");
    try {
      if (!await this.persist() || this.dirty) {
        this.setGuidePreviewConsentStatus("Resolve the draft’s save or validation issue before starting preview.");
        return;
      }
      if (lifecycle !== this.lifecycle || consent !== this.previewConsentVersion || ((_c = this.dock) == null ? void 0 : _c.activePopup) !== "preview-start" || !this.session) return;
      this.guidePreviewDestination = destination;
      this.updateContinuation();
      const next = readEditorContinuation();
      if ((next == null ? void 0 : next.session.sessionId) !== this.session.sessionId || !((_e = (_d = next.editorState) == null ? void 0 : _d.guidePreview) == null ? void 0 : _e.starting)) {
        this.guidePreviewDestination = null;
        this.setGuidePreviewConsentStatus("Preview couldn’t resume after navigation. Check this site’s storage settings and try again.");
        return;
      }
      if (destination.pathname === location.pathname && destination.search === location.search && destination.hash !== location.hash) {
        window.addEventListener("hashchange", this.completeGuidePreviewNavigation);
      }
      location.assign(destination.href);
    } catch {
      this.clearGuidePreviewNavigation();
      this.updateContinuation();
      this.setGuidePreviewConsentStatus("Couldn’t open the starting page. Try again.");
    } finally {
      if (!this.guidePreviewDestination && this.saveState !== "expired") button.disabled = false;
    }
  }
  clearGuidePreviewNavigation() {
    var _a;
    this.guidePreviewDestination = null;
    window.removeEventListener("hashchange", this.completeGuidePreviewNavigation);
    const button = (_a = this.root) == null ? void 0 : _a.querySelector("[data-preview-confirm]");
    if (button && this.saveState !== "expired") button.disabled = false;
  }
  startGuidePreview() {
    if (!this.guide || !this.flushContent()) return;
    this.guidePreviewComplete = false;
    this.stepIndex = 0;
    this.guidePreviewClickPending = false;
    this.guidePreviewEntryPath = currentPagePath();
    if (this.mode !== "preview") this.setMode("preview");
    else {
      this.updateContinuation();
      this.renderPreview();
      this.syncPanel();
    }
  }
  advanceGuidePreview(delta, source) {
    if (!this.guide || this.mode !== "preview" || this.guidePreviewComplete && delta > 0) return;
    if (this.stepIndex + delta >= this.guide.steps.length) {
      this.guidePreviewComplete = true;
      this.previewGeneration++;
      this.preview.destroy();
      this.previewRendered = false;
      this.updateContinuation();
      this.syncGuideBehavior();
      this.setText("[data-trigger-status]", this.previewTriggerHint());
      return;
    }
    this.guidePreviewComplete = false;
    this.switchStep(this.stepIndex + delta, source);
  }
  addGuideStep(pattern) {
    if (!this.guide || !this.flushContent()) return;
    if (this.guide.steps.length >= 20) {
      this.showValidation(["A Guide can contain up to 20 steps."]);
      return;
    }
    const document2 = createOnsiteDocument(true);
    const builder = { version: 1, projectData: {}, html: "", css: "" };
    const compiled = applyOnsiteDocument(builder, document2, pattern);
    const step = { id: editorId("step"), label: pattern === "modal" ? "Modal step" : "Anchored step", pattern, content: compiled.content, builder, advance: { type: "button" }, behavior: pattern === "modal" ? { dismissible: true, layer: { mode: "always_on_top" } } : { placement: "auto", alignment: "center", offset: 8, pointer: { enabled: true, size: 10 }, dismissible: true, layer: { mode: "auto" } } };
    this.guide.steps.splice(this.stepIndex + 1, 0, step);
    this.stepIndex++;
    this.changed();
    this.refreshStepBar();
  }
  duplicateGuideStep() {
    if (!this.guide || !this.flushContent()) return;
    const source = this.guide.steps[this.stepIndex];
    const copy = cloneOnsite(source);
    copy.id = editorId("step");
    copy.label = `${source.label || source.content.heading || "Step"} copy`;
    const document2 = onsiteDocumentFromBuilder(copy.builder);
    if (document2 && copy.builder && !isSourceAuthored(copy.builder)) {
      const next = duplicateDocument(document2);
      const compiled = applyOnsiteDocument(copy.builder, next, getGuideStepPattern(copy));
      copy.content = compiled.content;
    }
    this.guide.steps.splice(this.stepIndex + 1, 0, copy);
    this.stepIndex++;
    this.changed();
    this.refreshStepBar();
  }
  deleteGuideStep() {
    if (!this.guide || this.guide.steps.length <= 1 || !window.confirm("Delete this Guide step?")) return;
    if (!this.flushContent()) return;
    this.guide.steps.splice(this.stepIndex, 1);
    this.stepIndex = Math.min(this.stepIndex, this.guide.steps.length - 1);
    this.changed();
    this.refreshStepBar();
  }
  moveGuideStep(delta) {
    if (!this.guide || !this.flushContent()) return;
    const next = this.stepIndex + delta;
    if (next < 0 || next >= this.guide.steps.length) return;
    const [step] = this.guide.steps.splice(this.stepIndex, 1);
    this.guide.steps.splice(next, 0, step);
    this.stepIndex = next;
    this.changed();
    this.refreshStepBar();
  }
  refreshStepBar() {
    var _a, _b;
    const flow = (_a = this.root) == null ? void 0 : _a.querySelector("[data-step-flow]");
    if (!flow) return;
    flow.innerHTML = this.stepButtons();
    flow.querySelectorAll("[data-step]").forEach((button) => button.addEventListener("click", () => this.switchStep(Number(button.dataset.step))));
    const remove = (_b = this.root) == null ? void 0 : _b.querySelector("[data-step-bar-actions] [data-delete-step]");
    if (remove) remove.disabled = !this.guide || this.guide.steps.length <= 1;
    this.syncPanel();
  }
  onSelect(selector2, update) {
    var _a, _b;
    (_b = (_a = this.root) == null ? void 0 : _a.querySelector(selector2)) == null ? void 0 : _b.addEventListener("change", (event) => {
      update(event.currentTarget.value);
      this.changed();
    });
  }
  onInput(selector2, update) {
    var _a, _b;
    (_b = (_a = this.root) == null ? void 0 : _a.querySelector(selector2)) == null ? void 0 : _b.addEventListener("input", (event) => {
      update(event.currentTarget.value);
      this.changed();
    });
  }
  onCheck(selector2, update) {
    var _a, _b;
    (_b = (_a = this.root) == null ? void 0 : _a.querySelector(selector2)) == null ? void 0 : _b.addEventListener("change", (event) => {
      update(event.currentTarget.checked);
      this.changed();
    });
  }
  switchStep(index, source) {
    var _a, _b, _c, _d, _e, _f;
    const steps = ((_a = this.guide) == null ? void 0 : _a.steps) ?? ((_b = this.survey) == null ? void 0 : _b.steps);
    if (!steps || index < 0 || index >= steps.length || index === this.stepIndex) return;
    if (!this.flushContent()) return;
    this.selectionGeneration++;
    this.picker.cancel();
    (_c = this.contentEditor) == null ? void 0 : _c.destroy();
    this.contentEditor = null;
    this.componentSelection = null;
    (_d = this.compositionEditor) == null ? void 0 : _d.destroy();
    this.compositionEditor = null;
    this.compositionSelection = null;
    if (this.dirty) void this.persist();
    this.stepIndex = index;
    if (this.mode === "preview") {
      this.guidePreviewEntryPath = currentPagePath();
      this.guidePreviewClickPending = source === "element_click" && ((_f = (_e = this.guide) == null ? void 0 : _e.steps[index].advance) == null ? void 0 : _f.type) === "route";
      if (this.guidePreviewClickPending) {
        const lifecycle = this.lifecycle;
        const entered = steps[index].id;
        window.setTimeout(() => {
          var _a2, _b2;
          if (this.lifecycle !== lifecycle || this.mode !== "preview" || ((_b2 = (_a2 = this.guide) == null ? void 0 : _a2.steps[this.stepIndex]) == null ? void 0 : _b2.id) !== entered) return;
          this.guidePreviewClickPending = false;
          this.guidePreviewEntryPath = currentPagePath();
          this.updateContinuation();
        }, 0);
      }
    }
    this.updateContinuation();
    this.syncPanel();
    this.applyMode();
  }
  setMode(mode) {
    var _a, _b, _c, _d;
    if (this.structuredSurveyPreview && mode !== "preview" && mode !== "navigate") return;
    if (mode === "design" && ((_a = this.draft) == null ? void 0 : _a.experience.builderMode) !== "onsite") return;
    if (this.mode === mode && (mode !== "target" || this.pickerIsSelecting())) return;
    if (!this.flushContent()) return;
    this.selectionGeneration++;
    this.picker.cancel();
    (_b = this.contentEditor) == null ? void 0 : _b.destroy();
    this.contentEditor = null;
    this.componentSelection = null;
    (_c = this.compositionEditor) == null ? void 0 : _c.destroy();
    this.compositionEditor = null;
    this.compositionSelection = null;
    if (this.dirty) void this.persist();
    if (mode === "preview" && this.mode !== "preview") this.previewReturnMode = this.mode;
    (_d = this.dock) == null ? void 0 : _d.show(null);
    this.mode = mode;
    this.guidePreviewComplete = false;
    this.guidePreviewClickPending = false;
    if (mode === "preview") this.guidePreviewEntryPath = currentPagePath();
    this.configureDiagnostics();
    this.updateContinuation();
    this.applyMode();
  }
  applyMode() {
    var _a;
    if (this.mode === "navigate") {
      this.previewGeneration++;
      (_a = this.checklistEditor) == null ? void 0 : _a.destroyView();
      this.preview.destroy();
      this.previewRendered = false;
      this.syncPanel();
      return;
    }
    this.renderPreview();
    this.syncPanel();
    if (this.mode === "target") this.startPicker();
  }
  startPicker() {
    if (!this.isTargetedType() || this.mode !== "target") return;
    const generation = ++this.selectionGeneration;
    this.setText("[data-mode-hint]", "Select an element · Hold Shift to interact temporarily");
    void this.picker.pick().then((target) => {
      if (generation !== this.selectionGeneration || !this.definition || !target) return;
      this.setTarget(target);
      this.updateContinuation();
      this.changed();
    });
  }
  startLayerPicker() {
    var _a;
    if (this.mode === "navigate" || this.mode === "preview") this.mode = "target";
    const generation = ++this.selectionGeneration;
    (_a = this.dock) == null ? void 0 : _a.show(null);
    this.picker.cancel();
    this.setText("[data-mode-hint]", "Select the page element this experience should appear above or below");
    void this.picker.pick().then((target) => {
      if (generation !== this.selectionGeneration || !this.definition || !target) return;
      const current = this.currentLayer();
      this.setLayer({ mode: "relative", relation: (current == null ? void 0 : current.mode) === "relative" ? current.relation : "above", target: { ...target, targetContext: { pagePath: currentPagePath() } } });
      this.changed();
    });
  }
  pickerIsSelecting() {
    return !!document.querySelector("[data-movcues-picker-overlay]");
  }
  changed(render = true, preserveAiHistory = false) {
    var _a, _b;
    if (this.saveState === "expired") return;
    if (!render && !((_a = this.compositionEditor) == null ? void 0 : _a.isComposing())) (_b = this.compositionEditor) == null ? void 0 : _b.flush();
    this.recordHistory();
    this.dirty = true;
    this.editGeneration++;
    this.updateContinuation();
    if (render) this.syncPanel();
    else {
      this.syncContentInspector();
      this.syncCompositionInspector();
    }
    if (render && this.mode !== "navigate") this.renderPreview();
    if (this.saveState !== "conflict" && this.saveState !== "failed") this.saveState = this.saveInFlight ? "saving" : "dirty";
    this.showSaveState();
    clearTimeout(this.saveTimer);
    this.saveTimer = this.saveState === "failed" || this.saveState === "conflict" ? 0 : window.setTimeout(() => void this.persist(), 350);
  }
  flushContent() {
    var _a, _b, _c;
    if (this.contentEditor && !this.contentEditor.flush()) {
      this.setText("[data-save-state]", "Finish composing text before continuing");
      return false;
    }
    const errors = ((_a = this.contentEditor) == null ? void 0 : _a.getValidation()) ?? [];
    if (this.compositionEditor && !this.compositionEditor.flush()) {
      const compositionErrors = this.compositionEditor.getValidation();
      this.showValidation(compositionErrors);
      return false;
    }
    const allErrors = [...errors, ...((_b = this.compositionEditor) == null ? void 0 : _b.getValidation()) ?? [], ...((_c = this.guide) == null ? void 0 : _c.steps.flatMap(guideStepConfigurationErrors)) ?? [], ...this.survey ? surveyBranchErrors(this.survey) : []];
    this.showValidation(allErrors);
    if (!allErrors.length) this.recordHistory();
    return !allErrors.length;
  }
  showValidation(errors) {
    var _a;
    const element = (_a = this.root) == null ? void 0 : _a.querySelector("[data-content-error]");
    if (element) {
      element.hidden = !errors.length;
      element.textContent = errors.join(" ");
    }
    this.showSaveState();
  }
  showSaveState() {
    var _a, _b, _c, _d, _e, _f, _g, _h;
    const labels = { clean: "Draft saved", dirty: "Unsaved", saving: "Saving…", failed: "Save failed", conflict: "Draft conflict", expired: "Session expired" };
    const recovering = ["failed", "conflict", "expired"].includes(this.saveState);
    const invalid = (_a = this.root) == null ? void 0 : _a.querySelector("[data-content-error]:not([hidden])");
    const state = (_b = this.root) == null ? void 0 : _b.querySelector("[data-dock-save-state]");
    const label = recovering ? labels[this.saveState] : invalid ? "Review changes" : this.reconnecting && this.saveState === "clean" ? "Reconnecting…" : labels[this.saveState];
    if (state) {
      state.classList.add("dock-status");
      state.dataset.tone = recovering ? "error" : invalid || this.saveState === "dirty" ? "warn" : this.saveState === "saving" || this.reconnecting ? "busy" : "ok";
      state.title = label;
      state.setAttribute("aria-label", `Draft status · ${label}`);
    }
    const previous = (_c = this.root) == null ? void 0 : _c.querySelector("[data-save-state]");
    if (previous && previous.textContent !== label) {
      previous.textContent = label;
      (_d = previous.animate) == null ? void 0 : _d.call(previous, [{ opacity: 0.5 }, { opacity: 1 }], { duration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 200 });
    }
    const save = (_e = this.root) == null ? void 0 : _e.querySelector("[data-save]");
    if (save) save.disabled = !this.dirty || recovering && this.saveState !== "failed" || this.saveState === "saving" || Boolean(this.aiPreviewReturnMode);
    const recovery = (_f = this.root) == null ? void 0 : _f.querySelector("[data-save-recovery]");
    if (recovery) recovery.hidden = !recovering;
    const retry = (_g = this.root) == null ? void 0 : _g.querySelector("[data-retry-save]");
    if (retry) retry.hidden = this.saveState !== "failed";
    const reload = (_h = this.root) == null ? void 0 : _h.querySelector("[data-reload-draft]");
    if (reload) reload.hidden = !["conflict", "expired"].includes(this.saveState);
    this.setText("[data-recovery-message]", "Local edits remain in memory in this tab. Export before reloading or leaving.");
    this.setText("[data-connection-status]", this.saveState === "expired" ? "Reconnect from the dashboard to continue authoring." : this.saveState === "failed" ? "Retry to reconnect and save your edits." : this.reconnecting ? "Trying to reconnect to the editor service." : "Editor connected");
  }
  captureRecovery() {
    var _a, _b, _c, _d, _e, _f;
    if (!this.definition || !this.dirty && !((_a = this.contentEditor) == null ? void 0 : _a.isComposing()) && !((_b = this.compositionEditor) == null ? void 0 : _b.isComposing())) return;
    const definition = JSON.parse(JSON.stringify(this.checklist ?? this.definition));
    const snapshot = ((_c = this.compositionEditor) == null ? void 0 : _c.snapshot()) ?? ((_d = this.contentEditor) == null ? void 0 : _d.snapshot());
    if (snapshot) {
      const part = isGuideDefinition(definition) ? definition.steps[this.stepIndex] : "survey" in definition && definition.survey ? definition.survey.steps[this.stepIndex] : definition;
      part.builder = snapshot.builder;
      if (!isChecklistDefinition(part)) part.content = snapshot.content;
    }
    this.recoveryDraft = JSON.stringify({ experienceId: (_e = this.draft) == null ? void 0 : _e.experience.id, revision: (_f = this.draft) == null ? void 0 : _f.version.revision, definition }, null, 2);
  }
  exportRecovery() {
    var _a, _b, _c;
    (_a = this.contentEditor) == null ? void 0 : _a.flush();
    if (this.saveState !== "expired" || !this.recoveryDraft) this.captureRecovery();
    if (!this.recoveryDraft) return;
    let output = (_b = this.root) == null ? void 0 : _b.querySelector("[data-recovery-export]");
    if (!output && this.root) {
      output = document.createElement("textarea");
      output.dataset.recoveryExport = "";
      output.setAttribute("aria-label", "Unsaved draft JSON; copy and save before leaving");
      output.readOnly = true;
      (_c = this.root.querySelector("[data-status-content]")) == null ? void 0 : _c.append(output);
    }
    if (output) {
      output.value = this.recoveryDraft;
      output.focus();
      output.select();
    }
  }
  expireSession() {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
    if (this.saveState === "expired") return;
    (_a = this.capture) == null ? void 0 : _a.expire();
    (_b = this.contentEditor) == null ? void 0 : _b.flush();
    (_c = this.compositionEditor) == null ? void 0 : _c.flush();
    this.captureRecovery();
    this.dirty = this.dirty || !!((_d = this.contentEditor) == null ? void 0 : _d.isComposing()) || !!((_e = this.compositionEditor) == null ? void 0 : _e.isComposing());
    this.saveState = "expired";
    this.lifecycle++;
    clearTimeout(this.saveTimer);
    clearTimeout(this.expiryTimer);
    clearInterval(this.validationTimer);
    (_f = this.contentEditor) == null ? void 0 : _f.destroy();
    this.contentEditor = null;
    (_g = this.compositionEditor) == null ? void 0 : _g.destroy();
    this.compositionEditor = null;
    this.previewGeneration++;
    this.preview.destroy();
    this.previewRendered = false;
    this.picker.cancel();
    (_h = this.mutationObserver) == null ? void 0 : _h.disconnect();
    (_i = this.routeUnsubscribe) == null ? void 0 : _i.call(this);
    this.routeObserver.stop();
    this.bridge = null;
    this.session = null;
    clearEditorContinuation();
    (_j = this.root) == null ? void 0 : _j.querySelectorAll("button,input,select").forEach((control) => {
      if (!control.matches("[data-export-draft],[data-discard-draft],[data-reload-draft],[data-dock-save-state],[data-dismiss-popup],[data-close]")) control.disabled = true;
    });
    this.showSaveState();
  }
  async persist() {
    var _a;
    clearTimeout(this.saveTimer);
    this.saveTimer = 0;
    if (!this.flushContent()) return false;
    if (this.saveState === "conflict" || this.saveState === "expired" || this.aiPreviewReturnMode) return false;
    if (this.saveInFlight) {
      const saved2 = await this.saveInFlight;
      return saved2 && this.dirty ? this.persist() : saved2;
    }
    if (!this.dirty || !this.bridge || !this.definition) return true;
    const bridge = this.bridge;
    const generation = this.editGeneration;
    const lifecycle = this.lifecycle;
    const definition = JSON.parse(JSON.stringify(this.checklist ?? this.definition));
    const revision = ((_a = this.draft) == null ? void 0 : _a.version.revision) ?? 1;
    this.saveState = "saving";
    this.showSaveState();
    const request = bridge.save(definition, revision).then((version) => {
      var _a2, _b;
      if (lifecycle !== this.lifecycle) return false;
      if (this.draft) this.draft.version.revision = version.revision;
      this.dirty = this.editGeneration !== generation;
      this.saveState = this.dirty ? "dirty" : "clean";
      if (!this.dirty) {
        this.recoveryDraft = null;
        (_b = (_a2 = this.root) == null ? void 0 : _a2.querySelector("[data-recovery-export]")) == null ? void 0 : _b.remove();
      }
      this.showSaveState();
      return true;
    }).catch((error) => {
      if (lifecycle !== this.lifecycle) return false;
      this.dirty = true;
      this.captureRecovery();
      clearTimeout(this.saveTimer);
      this.saveTimer = 0;
      if (error instanceof EditorSessionExpiredError) {
        this.expireSession();
        return false;
      }
      this.saveState = error instanceof DraftConflictError ? "conflict" : "failed";
      this.showSaveState();
      this.setText("[data-recovery-message]", `${error instanceof Error ? error.message : "Request failed"}. Local edits remain in this tab; retry or export.`);
      return false;
    });
    this.saveInFlight = request;
    const saved = await request;
    if (this.saveInFlight === request) this.saveInFlight = null;
    if (saved && this.dirty) return this.persist();
    return saved;
  }
  async close() {
    if (this.aiPreviewReturnMode) this.discardAiPreview();
    if (!this.flushContent()) return;
    if ((this.dirty || this.saveInFlight) && !await this.persist()) return;
    this.teardown(true, false, true);
  }
  renderPreview() {
    var _a, _b, _c, _d, _e, _f;
    if (!this.definition || !this.draft || this.mode === "navigate" || this.saveState === "expired") return;
    if (!this.flushContent()) return;
    const generation = ++this.previewGeneration;
    this.previewRendered = false;
    if (this.mode === "preview" && this.guide && (this.guidePreviewComplete || !matchesGuideTargetPage(this.currentTarget(), currentPagePath()))) {
      this.preview.destroy();
      this.updateDiagnostics();
      return;
    }
    (_a = this.contentEditor) == null ? void 0 : _a.destroy();
    this.contentEditor = null;
    this.componentSelection = null;
    (_b = this.compositionEditor) == null ? void 0 : _b.destroy();
    this.compositionEditor = null;
    this.compositionSelection = null;
    if (this.checklist && this.checklistEditor) {
      this.preview.destroy();
      this.previewRendered = this.checklistEditor.render(this.draft.experience.id, this.draft.version.id, this.mode === "preview");
      this.applyPreviewDevice();
      if (this.mode === "design" && this.previewRendered) this.attachContentEditor();
      this.updateDiagnostics();
      return;
    }
    const definition = this.definition;
    const rendered = JSON.parse(JSON.stringify(definition));
    if (this.mode !== "preview") {
      if (isGuideDefinition(rendered)) rendered.steps.forEach((step) => {
        step.behavior.dismissible = false;
        step.advance = { type: "button" };
        delete step.presentation;
      });
      else {
        rendered.behavior = { ...rendered.behavior, autoDismissMs: null, dismissible: false, closeOnBackdrop: false };
      }
    }
    if (this.mode === "target") {
      if (isGuideDefinition(rendered)) rendered.steps.forEach((step) => {
        step.behavior.backdrop = false;
      });
      else if (this.draft.experience.widgetType === "anchored_card") rendered.behavior.backdrop = false;
    }
    const selectedStepId = ((_d = (_c = this.guide) == null ? void 0 : _c.steps[this.stepIndex]) == null ? void 0 : _d.id) ?? (this.mode === "preview" && !this.structuredSurveyPreview ? void 0 : (_f = (_e = this.survey) == null ? void 0 : _e.steps[this.stepIndex]) == null ? void 0 : _f.id);
    this.preview.render({
      id: this.draft.experience.id,
      versionId: this.draft.version.id,
      kind: this.draft.experience.kind,
      // Freeze cursor-follow cards using the stationary toast shell only while authoring.
      widgetType: this.mode !== "preview" && this.draft.experience.widgetType === "cursor_follow" ? "toast" : this.draft.experience.widgetType,
      priority: 0,
      definition: rendered
    }, {
      onVisible: () => {
        var _a2, _b2, _c2, _d2, _e2;
        if (generation !== this.previewGeneration || this.saveState === "expired" || !this.root) return;
        const host = Array.from(document.querySelectorAll("[data-movcues-experience]")).find((element) => {
          var _a3;
          return element.dataset.movcuesExperience === ((_a3 = this.draft) == null ? void 0 : _a3.experience.id);
        });
        (_a2 = host == null ? void 0 : host.shadowRoot) == null ? void 0 : _a2.addEventListener("click", (event) => {
          var _a3, _b3;
          if ((_b3 = (_a3 = event.target) == null ? void 0 : _a3.closest) == null ? void 0 : _b3.call(_a3, "a")) {
            event.preventDefault();
            event.stopImmediatePropagation();
          }
        }, true);
        if (this.mode === "design" && ((_b2 = this.draft) == null ? void 0 : _b2.experience.widgetType) === "hotspot" && !((_c2 = host == null ? void 0 : host.shadowRoot) == null ? void 0 : _c2.querySelector(".card"))) {
          (_e2 = (_d2 = host == null ? void 0 : host.shadowRoot) == null ? void 0 : _d2.querySelector(".hotspot")) == null ? void 0 : _e2.click();
        }
        this.previewRendered = true;
        this.applyPreviewDevice();
        if (this.mode === "design") this.attachContentEditor();
        this.updateDiagnostics();
      },
      onDismiss: () => {
        if (this.structuredSurveyPreview) this.preview.destroy();
        this.previewRendered = false;
        this.setText("[data-trigger-status]", "Preview closed. Start or Reset to try again.");
        this.updateDiagnostics();
      },
      onAction: () => void 0,
      onGuideAdvance: (source) => {
        if (this.mode === "preview" && this.guide) this.advanceGuidePreview(1, source);
      },
      onGuideBack: () => {
        if (this.mode === "preview" && this.guide) this.advanceGuidePreview(-1);
      },
      onGuideStatus: (status) => {
        if (generation === this.previewGeneration && this.mode === "preview") this.setText("[data-trigger-status]", status === "delay" ? "Waiting for presentation delay…" : status === "waiting" ? "Waiting for a website element…" : status === "unavailable" ? "Target missing; use Next, Reset or reselect the target." : this.previewTriggerHint());
      },
      onSurveySubmit: this.mode === "preview" && this.survey ? () => {
        this.setText("[data-preview-limit]", "Preview complete. No response or production analytics were sent. Website interactions can still run your site's JavaScript.");
      } : void 0,
      onComplete: () => {
        this.previewRendered = false;
        this.updateDiagnostics();
      },
      onUnavailable: () => {
        this.previewRendered = false;
        this.updateDiagnostics();
      }
    }, selectedStepId);
    this.updateDiagnostics();
  }
  applyPreviewDevice() {
    var _a;
    if (!this.draft) return;
    const host = Array.from(document.querySelectorAll("[data-movcues-experience],[data-movcues-checklist]")).find((element) => (element.dataset.movcuesExperience ?? element.dataset.movcuesChecklist) === this.draft.experience.id), surface = (_a = host == null ? void 0 : host.shadowRoot) == null ? void 0 : _a.querySelector(".card,.movcues-widget");
    if (!surface) return;
    if (surface.dataset.movcuesOriginalMaxWidth === void 0) surface.dataset.movcuesOriginalMaxWidth = surface.style.maxWidth;
    const width = this.previewDevice === "mobile" ? 360 : this.previewDevice === "tablet" ? 720 : null;
    if (width) {
      surface.style.maxWidth = `min(${width}px, calc(100vw - 16px))`;
      surface.dataset.movcuesViewportPreview = this.previewDevice;
    } else {
      surface.style.maxWidth = surface.dataset.movcuesOriginalMaxWidth;
      delete surface.dataset.movcuesViewportPreview;
    }
  }
  attachContentEditor() {
    var _a, _b, _c;
    if (((_a = this.draft) == null ? void 0 : _a.experience.builderMode) !== "onsite" || this.mode !== "design") return;
    const host = Array.from(document.querySelectorAll("[data-movcues-experience],[data-movcues-checklist]")).find(
      (element) => (element.dataset.movcuesExperience ?? element.dataset.movcuesChecklist) === this.draft.experience.id
    );
    const builder = this.currentBuilder();
    const content = this.currentContent();
    if (!(host == null ? void 0 : host.shadowRoot) || !builder || !content) return;
    if (document.body && !document.body.contains(host)) document.body.appendChild(host);
    (_b = this.contentEditor) == null ? void 0 : _b.destroy();
    (_c = this.compositionEditor) == null ? void 0 : _c.destroy();
    try {
      this.compositionEditor = new OnsiteCompositionEditor(host.shadowRoot, builder, content, this.checklist ? "checklist" : this.guide ? getGuideStepPattern(this.guide.steps[this.stepIndex]) : this.draft.experience.widgetType ?? "modal", Boolean(this.guide), {
        onPatch: () => {
          var _a2;
          (_a2 = this.checklistEditor) == null ? void 0 : _a2.applyDesign(this.draft.experience.id);
        },
        onChange: (typing) => {
          this.historyTyping = Boolean(typing);
          try {
            this.syncOnsiteAnchoredPointer(host.shadowRoot, builder);
            this.changed(false);
          } finally {
            this.historyTyping = false;
          }
        },
        onValidation: (errors) => this.showValidation(errors),
        onImageStatus: (message) => this.setText("[data-image-status]", message),
        onSelectionChange: (selection) => {
          this.history.endGroup();
          this.compositionSelection = selection;
          this.recordHistory();
          this.syncCompositionInspector();
          this.syncAiPanel();
        },
        onUndo: () => this.globalUndo(),
        onRedo: () => this.globalRedo(),
        canUndo: () => this.history.canUndo(),
        canRedo: () => this.history.canRedo(),
        onTransaction: () => this.recordHistory()
      }, this.survey ? { config: this.survey, step: this.survey.steps[this.stepIndex] } : void 0, this.checklist ?? void 0);
      this.compositionEditor.start();
      if (this.preferredSelection) {
        this.compositionEditor.restoreSelection(this.preferredSelection);
        this.preferredSelection = null;
      }
      this.syncOnsiteAnchoredPointer(host.shadowRoot, builder);
      return;
    } catch (error) {
      this.showValidation([error instanceof Error ? error.message : "This layout could not be converted safely."]);
      this.compositionEditor = null;
    }
    if (isSourceAuthored(builder)) {
      this.contentEditor = null;
      this.compositionSelection = { kind: "step", label: "Source design" };
      this.syncCompositionInspector();
      this.syncAiPanel();
      return;
    }
    this.contentEditor = new OnsiteContentEditor(host.shadowRoot, builder, content, {
      onChange: () => this.changed(false),
      onValidation: (errors) => this.showValidation(errors),
      onSelectionChange: (selection) => {
        this.componentSelection = selection;
        this.syncContentInspector();
      }
    });
    this.contentEditor.start();
  }
  syncOnsiteAnchoredPointer(root, builder) {
    var _a, _b;
    const pointer = root.querySelector(".movcues-anchor-pointer");
    if (!pointer) return;
    const color = (_b = (_a = onsiteDocumentFromBuilder(builder)) == null ? void 0 : _a.root.style) == null ? void 0 : _b.background;
    if (color) {
      if (pointer.dataset.movcuesAuthoringPointerColor === void 0) pointer.dataset.movcuesAuthoringPointerColor = pointer.style.color;
      pointer.style.setProperty("color", color, "important");
    } else if (pointer.dataset.movcuesAuthoringPointerColor !== void 0) {
      pointer.style.setProperty("color", pointer.dataset.movcuesAuthoringPointerColor);
      delete pointer.dataset.movcuesAuthoringPointerColor;
    }
  }
  currentBuilder() {
    var _a, _b;
    if (!this.definition) return void 0;
    if (this.guide) return (_a = this.guide.steps[this.stepIndex]) == null ? void 0 : _a.builder;
    if (this.survey) return (_b = this.survey.steps[this.stepIndex]) == null ? void 0 : _b.builder;
    return this.definition.builder;
  }
  currentContent() {
    var _a, _b;
    if (!this.definition) return void 0;
    if (this.guide) return (_a = this.guide.steps[this.stepIndex]) == null ? void 0 : _a.content;
    if (this.survey) return (_b = this.survey.steps[this.stepIndex]) == null ? void 0 : _b.content;
    return this.definition.content;
  }
  syncContentInspector() {
    var _a, _b;
    if (!this.root) return;
    const selection = this.componentSelection;
    const inspector = this.root.querySelector("[data-content-inspector]");
    if (!inspector) return;
    inspector.hidden = this.mode !== "design" || !selection;
    if (!selection) return;
    this.setText("[data-component-label]", `${capitalize(selection.label)}${selection.editing ? " · Editing" : ""}`);
    this.root.querySelectorAll("[data-text-controls]").forEach((element) => {
      element.hidden = selection.kind === "image";
    });
    const imageControls = this.root.querySelector("[data-image-controls]");
    if (imageControls) imageControls.hidden = selection.kind !== "image";
    const edit = this.root.querySelector("[data-edit-component]");
    if (edit) edit.hidden = selection.kind === "image";
    this.root.querySelectorAll("[data-list]").forEach((button) => {
      button.disabled = selection.kind !== "text" || selection.label !== "body";
    });
    const link = this.root.querySelector("[data-apply-link]");
    if (link) link.disabled = selection.kind !== "text";
    if (selection.kind === "image") {
      this.setValue("[data-image-src]", selection.src ?? "");
      this.setValue("[data-image-alt]", selection.alt ?? "");
    }
    const undo = this.root.querySelector("[data-undo]");
    if (undo) undo.disabled = !((_a = this.contentEditor) == null ? void 0 : _a.canUndo());
    const redo = this.root.querySelector("[data-redo]");
    if (redo) redo.disabled = !((_b = this.contentEditor) == null ? void 0 : _b.canRedo());
  }
  syncCompositionInspector() {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i;
    (_a = this.surveyEditor) == null ? void 0 : _a.sync();
    (_b = this.checklistEditor) == null ? void 0 : _b.sync();
    if (!this.root) return;
    const editor = this.compositionEditor;
    const selection = this.compositionSelection;
    const inspector = this.root.querySelector("[data-composition-inspector]");
    if (!inspector) return;
    const globalUndo = this.root.querySelector("[data-global-undo]");
    const globalRedo = this.root.querySelector("[data-global-redo]");
    if (globalUndo) globalUndo.disabled = !this.history.canUndo() && !((_c = this.contentEditor) == null ? void 0 : _c.canUndo());
    if (globalRedo) globalRedo.disabled = !this.history.canRedo() && !((_d = this.contentEditor) == null ? void 0 : _d.canRedo());
    inspector.hidden = this.mode !== "design" || !editor || !selection || selection.kind === "step" && !this.guide && !this.checklist && !this.survey;
    this.root.querySelector("[data-content-inspector]").hidden = Boolean(editor) || this.mode !== "design" || !this.componentSelection;
    if (!editor || !selection) return;
    if (selection.kind === "step") this.syncGuideBehavior();
    this.setText("[data-composition-label]", selection.label);
    this.root.querySelectorAll("[data-step-only]").forEach((group) => {
      if (selection.kind !== "step") group.hidden = true;
    });
    if (selection.kind === "step") this.root.querySelectorAll("[data-step-only]").forEach((group) => {
      group.hidden = group.hasAttribute("data-for") ? !this.isTargetedType() : group.hasAttribute("data-step-summary") ? !this.guide : group.hasAttribute("data-placement-section") ? Boolean(this.guide && getGuideStepPattern(this.guide.steps[this.stepIndex]) === "modal") : false;
    });
    const stepName = (_e = this.root.querySelector("[data-step-name]")) == null ? void 0 : _e.closest("label");
    if (stepName) stepName.hidden = !this.guide;
    this.root.querySelectorAll("[data-inspector]").forEach((group) => {
      group.hidden = group.dataset.inspector !== selection.kind;
    });
    const step = (_f = this.guide) == null ? void 0 : _f.steps[this.stepIndex];
    this.setValue("[data-step-name]", (step == null ? void 0 : step.label) ?? (step == null ? void 0 : step.content.heading) ?? "");
    const cell = editor.getSelectedCell();
    if (cell) {
      this.setValue("[data-cell-direction]", cell.direction);
      this.setValue("[data-cell-size]", cell.sizing.mode);
      this.setValue("[data-cell-fixed]", String(cell.sizing.mode === "fixed" ? cell.sizing.value : 160));
      this.root.querySelector("[data-fixed-size]").hidden = cell.sizing.mode !== "fixed";
      this.setValue("[data-cell-align]", cell.align);
      this.setValue("[data-cell-gap]", String(cell.gap));
      this.setValue("[data-cell-padding]", String(cell.padding.top));
      this.setValue("[data-cell-background]", ((_g = cell.style) == null ? void 0 : _g.background) && /^#[0-9a-f]{6}$/i.test(cell.style.background) ? cell.style.background : "#ffffff");
      this.setValue("[data-cell-border]", String(((_h = cell.style) == null ? void 0 : _h.borderWidth) ?? 0));
      this.setValue("[data-cell-radius]", String(((_i = cell.style) == null ? void 0 : _i.borderRadius) ?? 0));
      this.setChecked("[data-cell-stack]", Boolean(cell.responsiveStack));
    }
    const block = editor.getSelectedBlock();
    this.root.querySelectorAll("[data-block]").forEach((group) => {
      group.hidden = !block || !group.dataset.block.split(",").includes(block.type);
    });
    if (block) {
      this.setValue("[data-block-align]", block.align ?? "left");
      if (block.type === "heading" || block.type === "text") {
        this.setValue("[data-block-font-size]", String(block.fontSize));
        this.setValue("[data-block-line-height]", String(block.lineHeight ?? (block.type === "heading" ? 1.25 : 1.5)));
        this.setValue("[data-block-weight]", String(block.weight));
        this.setValue("[data-block-color]", block.color && /^#[0-9a-f]{6}$/i.test(block.color) ? block.color : "#111827");
      }
      if (block.type === "button") {
        this.setValue("[data-button-label]", block.label);
        this.setValue("[data-button-variant]", block.variant);
        this.setValue("[data-button-action]", block.action.type);
        this.setValue("[data-button-url]", "url" in block.action ? block.action.url : "");
        this.setValue("[data-button-event]", "eventName" in block.action ? block.action.eventName : "");
        this.setValue("[data-button-background]", block.background && /^#[0-9a-f]{6}$/i.test(block.background) ? block.background : "#2563eb");
        this.setValue("[data-button-color]", block.color && /^#[0-9a-f]{6}$/i.test(block.color) ? block.color : "#ffffff");
        this.setValue("[data-button-width]", block.width);
        this.setValue("[data-button-padding-x]", String(block.paddingX));
        this.setValue("[data-button-padding-y]", String(block.paddingY));
        this.setValue("[data-button-radius]", String(block.radius));
        this.root.querySelector("[data-action-url]").hidden = block.action.type !== "open_url";
        this.root.querySelector("[data-action-event]").hidden = block.action.type !== "track_event";
      }
      if (block.type === "image") {
        this.setValue("[data-v2-image-src]", block.src);
        this.setValue("[data-v2-image-alt]", block.alt);
        this.setValue("[data-image-fit]", block.fit);
        this.setValue("[data-image-width]", String(block.width));
        this.setValue("[data-image-radius]", String(block.radius));
      }
      if (block.type === "divider") {
        this.setValue("[data-divider-thickness]", String(block.thickness));
        this.setValue("[data-divider-color]", block.color);
      }
      if (block.type === "spacer") this.setValue("[data-spacer-size]", String(block.size));
      if (block.type === "icon") {
        this.setValue("[data-icon-name]", block.icon);
        this.setValue("[data-icon-size]", String(block.size));
        this.setValue("[data-icon-color]", block.color ?? "#2563eb");
      }
    }
    if ((block == null ? void 0 : block.type) === "image") {
      const local = block.src.startsWith("data:");
      if (local) this.setValue("[data-v2-image-src]", "");
      this.root.querySelector("[data-v2-image-src]").placeholder = local ? "Added from file; paste a URL to replace" : "https://… (optional)";
      this.setText("[data-choose-image]", block.src ? "Replace image" : "Choose image");
    }
    this.hideChecklistWidgetControls();
    const undo = this.root.querySelector("[data-v2-undo]");
    if (undo) undo.disabled = !editor.canUndo();
    const redo = this.root.querySelector("[data-v2-redo]");
    if (redo) redo.disabled = !editor.canRedo();
    if (globalUndo) globalUndo.disabled = !editor.canUndo();
    if (globalRedo) globalRedo.disabled = !editor.canRedo();
  }
  syncAiPanel() {
    var _a, _b;
    if (!this.root) return;
    this.syncDock();
    const selection = this.compositionSelection;
    this.setText("[data-ai-context]", this.guide ? `Guide · step ${this.stepIndex + 1} of ${this.guide.steps.length}${selection ? ` · ${selection.label}` : ""}` : this.survey ? `Survey · step ${this.stepIndex + 1} of ${this.survey.steps.length}${selection ? ` · ${selection.label}` : ""}` : this.checklist ? `Checklist · ${((_a = this.checklistEditor) == null ? void 0 : _a.getView()) ?? "expanded"}${selection ? ` · ${selection.label}` : ""}` : selection ? `Editing ${selection.label} · ${selection.kind}` : "Choose an element or ask about the whole widget.");
    const history2 = this.root.querySelector("[data-ai-history]");
    if (history2) {
      const following = history2.scrollHeight - history2.scrollTop - history2.clientHeight < 28;
      const ids = new Set(this.aiMessages.map((message) => message.id));
      history2.querySelectorAll("[data-ai-message-id]").forEach((item) => {
        if (!ids.has(item.dataset.aiMessageId ?? "")) item.remove();
      });
      for (const message of this.aiMessages) {
        let item = history2.querySelector(`[data-ai-message-id="${message.id}"]`);
        if (!item) {
          item = document.createElement("article");
          item.dataset.aiMessageId = message.id;
          item.className = `ai-chat-message ai-chat-message--${message.role}`;
          const label = document.createElement("span");
          label.className = "ai-chat-message__role";
          label.textContent = message.role === "user" ? "You" : "Geo";
          const text2 = document.createElement("p");
          text2.dataset.aiMessageText = "";
          item.append(label, text2);
          history2.append(item);
        }
        const text = item.querySelector("[data-ai-message-text]");
        if (text) {
          if (text.textContent !== message.text) text.textContent = message.text;
          text.hidden = Boolean(message.progress && !message.progress.finished);
        }
        this.syncAiProgressItem(item, message);
      }
      if (following) history2.scrollTop = history2.scrollHeight;
    }
    const proposal = this.root.querySelector("[data-ai-proposal]");
    if (proposal) {
      proposal.hidden = !this.aiProposal;
      if (this.aiProposal && history2 && history2.lastElementChild !== proposal) {
        history2.append(proposal);
        history2.scrollTop = history2.scrollHeight;
      }
    }
    const proposalActions = this.root.querySelector("[data-ai-proposal-actions]");
    if (proposalActions) proposalActions.hidden = !this.aiProposal;
    if (!this.aiProposal) return;
    this.setText("[data-ai-summary]", this.aiProposal.value.summary);
    const list = this.root.querySelector("[data-ai-operations]");
    if (list) {
      const items = this.aiProposal.value.operations.map((operation, index) => {
        var _a2, _b2;
        const item = document.createElement("li");
        const stepId = "stepId" in operation ? operation.stepId : void 0;
        const steps = ((_a2 = this.guide) == null ? void 0 : _a2.steps.map((value) => ({ id: value.id, label: value.label || value.content.heading }))) ?? ((_b2 = this.survey) == null ? void 0 : _b2.steps.map((value) => ({ id: value.id, label: value.content.heading }))) ?? [];
        const stepIndex = stepId ? steps.findIndex((value) => value.id === stepId) : -1;
        item.textContent = `${operation.type.replace(/_/g, " ")}${stepIndex >= 0 ? ` · ${steps[stepIndex].label || `step ${stepIndex + 1}`}` : ""}${operation.type === "request_guide_target" && this.aiResolvedTargets.has(index) ? " · target selected" : ""}`;
        return item;
      });
      try {
        const warnings = this.survey && this.definition ? this.legacySurveyEditor.applySurveyAiProposal(this.definition, this.aiProposal.value).warnings : this.checklist ? applyChecklistAiProposal(this.checklist, this.aiProposal.value, ((_b = this.draft) == null ? void 0 : _b.references) ?? { guides: [], segments: [] }).warnings : [];
        for (const warning of warnings) {
          const item = document.createElement("li");
          item.textContent = `Warning · ${warning}`;
          items.push(item);
        }
      } catch {
      }
      list.replaceChildren(...items);
    }
    const stale = this.aiProposalIsStale();
    const unresolved = this.aiProposal.value.operations.some((operation, index) => operation.type === "request_guide_target" && !this.aiResolvedTargets.has(index));
    const target = this.root.querySelector("[data-ai-target]");
    if (target) target.hidden = !this.guide || !unresolved;
    const sourceProposal = this.aiProposal.value.operations.some((operation) => operation.type === "replace_markup");
    const preview = this.root.querySelector("[data-ai-preview]");
    if (preview) {
      preview.hidden = !this.guide && !this.survey && !this.checklist && !sourceProposal;
      preview.textContent = sourceProposal ? "Preview design" : this.guide ? "Preview Guide" : "Preview";
      preview.disabled = stale || unresolved;
    }
    const apply = this.root.querySelector("[data-ai-apply]");
    if (apply) {
      apply.disabled = stale || unresolved;
      apply.title = stale ? "Draft changed; generate a fresh proposal." : unresolved ? "Select each requested website target first." : "Apply as one undoable change";
    }
    if (stale) this.setText("[data-ai-status]", "The draft changed. Discard this proposal and generate a fresh one.");
  }
  syncAiProgressItem(item, message) {
    var _a;
    let progress = item.querySelector("[data-ai-progress]");
    if (!message.progress) {
      progress == null ? void 0 : progress.remove();
      return;
    }
    const wasOpen = ((_a = progress == null ? void 0 : progress.querySelector("details")) == null ? void 0 : _a.hasAttribute("open")) ?? false;
    if (!progress) {
      progress = document.createElement("div");
      progress.dataset.aiProgress = "";
      progress.className = "ai-progress";
      item.append(progress);
    }
    let current = progress.querySelector("[data-ai-progress-current]");
    if (!current) {
      current = document.createElement("div");
      current.className = "ai-progress-current";
      current.dataset.aiProgressCurrent = "";
      current.setAttribute("role", "status");
      current.setAttribute("aria-live", "polite");
      progress.append(current);
    }
    const active = message.progress.items.find((stage) => stage.status === "active") ?? message.progress.items[message.progress.items.length - 1];
    const currentLabel = (active == null ? void 0 : active.label) ?? message.progress.current;
    if (current.textContent !== currentLabel) current.textContent = currentLabel;
    let elapsed = progress.querySelector("[data-ai-progress-elapsed]");
    if (!elapsed) {
      elapsed = document.createElement("span");
      elapsed.className = "ai-progress-elapsed";
      elapsed.dataset.aiProgressElapsed = "";
      elapsed.setAttribute("aria-hidden", "true");
      progress.append(elapsed);
    }
    elapsed.textContent = formatAiElapsed(Date.now() - message.progress.startedAt);
    progress.dataset.status = (active == null ? void 0 : active.status) ?? "active";
    let details = progress.querySelector("details");
    if (!details) {
      details = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = "Step details";
      const detail2 = document.createElement("p");
      detail2.dataset.aiProgressDetail = "";
      details.append(summary, detail2);
      progress.append(details);
    }
    const detail = details.querySelector("[data-ai-progress-detail]");
    if (detail.textContent !== ((active == null ? void 0 : active.detail) ?? "")) detail.textContent = (active == null ? void 0 : active.detail) ?? "";
    details.open = !message.progress.finished && wasOpen;
  }
  updateAiProgress(messageId, event) {
    const message = this.aiMessages.find((value) => value.id === messageId);
    if (!(message == null ? void 0 : message.progress)) return;
    if (event.type === "heartbeat") {
      this.syncAiElapsed(messageId);
      return;
    }
    if (event.type !== "progress") return;
    message.progress.items.forEach((item) => {
      if (item.status === "active") item.status = "complete";
    });
    const labels = { creating: "Creating your change.", checking: "Checking layout and button actions.", repairing: "Adjusting the change after checks.", rechecking: "Checking the updated change.", ready: "Finalizing your response." };
    const existing = message.progress.items.find((item) => item.key === event.stage);
    if (existing) {
      existing.status = "active";
      existing.detail = event.detail;
    } else message.progress.items.push({ key: event.stage, label: labels[event.stage], detail: event.detail, status: "active" });
    message.progress.current = labels[event.stage];
    this.syncAiPanel();
  }
  syncAiElapsed(messageId) {
    var _a;
    const message = this.aiMessages.find((value) => value.id === messageId);
    const elapsed = (_a = this.root) == null ? void 0 : _a.querySelector(`[data-ai-message-id="${messageId}"] [data-ai-progress-elapsed]`);
    if ((message == null ? void 0 : message.progress) && elapsed) elapsed.textContent = formatAiElapsed(Date.now() - message.progress.startedAt);
  }
  finishAiProgress(messageId, outcome, detail) {
    const message = this.aiMessages.find((value) => value.id === messageId);
    if (!(message == null ? void 0 : message.progress)) return;
    message.progress.items.forEach((item) => {
      if (item.status === "active") item.status = outcome === "error" ? "error" : outcome === "cancelled" ? "cancelled" : "complete";
    });
    const label = outcome === "proposal" ? "Proposal ready." : outcome === "response" ? "Response ready." : outcome === "cancelled" ? "Request canceled." : "Request stopped.";
    message.progress.items.push({ key: "complete", label, detail, status: outcome === "error" ? "error" : outcome === "cancelled" ? "cancelled" : "complete" });
    message.progress.current = label;
    message.progress.finished = true;
    clearInterval(this.aiProgressTimer);
    this.aiProgressTimer = 0;
    this.syncAiPanel();
  }
  async sendAiPrompt() {
    var _a, _b, _c, _d, _e, _f, _g, _h;
    const input = (_a = this.root) == null ? void 0 : _a.querySelector("[data-ai-prompt]");
    const prompt = input == null ? void 0 : input.value.trim();
    const builder = this.currentBuilder(), sourceMode = isSourceAuthored(builder);
    if (!prompt || this.aiAbort || !this.bridge || !this.draft || !builder || !this.compositionSelection || !this.compositionEditor && !sourceMode || !this.flushContent()) return;
    this.aiRetryPrompt = prompt;
    (_c = (_b = this.root) == null ? void 0 : _b.querySelector("[data-ai-retry]")) == null ? void 0 : _c.setAttribute("hidden", "");
    const generation = ++this.aiRequestGeneration;
    const abort = new AbortController();
    this.aiAbort = abort;
    this.syncDock();
    const messageId = `ai_${++this.aiMessageSequence}`;
    const send = (_d = this.root) == null ? void 0 : _d.querySelector("[data-ai-send]");
    if (send) send.disabled = true;
    const cancel = (_e = this.root) == null ? void 0 : _e.querySelector("[data-ai-cancel]");
    if (cancel) cancel.hidden = false;
    this.aiMessages.push({ id: `user_${++this.aiMessageSequence}`, role: "user", text: prompt }, { id: messageId, role: "assistant", text: "Preparing your request...", progress: { startedAt: Date.now(), current: "Preparing your request.", finished: false, items: [{ key: "preparing", label: "Preparing your request.", detail: this.dirty || this.saveInFlight ? "Saving the current draft before generation starts." : "Building verified editor context locally.", status: "active" }] } });
    if (input) input.value = "";
    this.setText("[data-ai-status]", "");
    this.discardAiPreview();
    this.aiProposal = null;
    this.aiResolvedTargets.clear();
    this.syncAiPanel();
    clearInterval(this.aiProgressTimer);
    this.aiProgressTimer = window.setInterval(() => this.syncAiElapsed(messageId), 1e3);
    try {
      if (this.dirty && !await this.persist()) throw new Error("The current draft could not be saved, so generation did not start.");
      if (generation !== this.aiRequestGeneration || abort.signal.aborted) return;
      this.setText("[data-ai-status]", "");
      const document2 = onsiteDocumentFromBuilder(builder);
      if (!document2) throw new Error("This draft has no recoverable on-site document.");
      const context = this.guide ? guideAiContext({ experience: { id: this.draft.experience.id, name: this.draft.experience.name, builderMode: "onsite" }, revision: this.draft.version.revision, guide: this.guide, currentStepId: this.guide.steps[this.stepIndex].id, selection: this.compositionSelection, theme: resolvedTheme(this.themeState()), scope: this.compositionSelection.kind === "step" ? "guide" : "step" }) : this.survey ? this.legacySurveyEditor.surveyAiContext({ experience: { id: this.draft.experience.id, name: this.draft.experience.name, builderMode: "onsite" }, revision: this.draft.version.revision, definition: this.definition, currentStepId: this.survey.steps[this.stepIndex].id, selection: this.compositionSelection, scope: this.compositionSelection.kind === "step" ? "survey" : "step" }) : this.checklist ? checklistAiContext({ experience: { id: this.draft.experience.id, name: this.draft.experience.name, builderMode: "onsite" }, revision: this.draft.version.revision, checklist: this.checklist, references: this.draft.references ?? { guides: [], segments: [] }, selection: this.compositionSelection, currentView: ((_f = this.checklistEditor) == null ? void 0 : _f.getView()) ?? "expanded", theme: resolvedTheme(this.themeState()) }) : editorAiContext({ experience: { id: this.draft.experience.id, name: this.draft.experience.name, widgetType: this.draft.experience.widgetType ?? null, builderMode: "onsite" }, selection: this.compositionSelection, document: document2, builder });
      const requestEditGeneration = this.editGeneration, requestSelectionKey = this.aiSelectionKey();
      const response = await this.bridge.chat({ conversationId: this.aiConversationId, prompt, revision: this.draft.version.revision, context }, abort.signal, (event) => {
        if (generation === this.aiRequestGeneration && !abort.signal.aborted) this.updateAiProgress(messageId, event);
      });
      if (generation !== this.aiRequestGeneration) return;
      this.aiConversationId = response.conversationId;
      this.aiProposal = response.proposal ? { value: response.proposal, revision: response.revision, generation: requestEditGeneration, selectionKey: requestSelectionKey } : null;
      const message = this.aiMessages.find((value) => value.id === messageId);
      if (message) message.text = response.markdown.trim() || (response.proposal ? "Proposal generated." : "Response complete.");
      this.finishAiProgress(messageId, response.proposal ? "proposal" : "response", response.proposal ? "The validated proposal is ready for Preview or Apply." : "No proposal was needed for this response.");
      this.setText("[data-ai-status]", "");
      this.syncAiPanel();
    } catch (error) {
      if (generation === this.aiRequestGeneration && !abort.signal.aborted) {
        const message = this.aiMessages.find((value) => value.id === messageId);
        const detail = error instanceof Error ? error.message : "Geo could not complete this request.";
        if (message) message.text = detail;
        this.finishAiProgress(messageId, "error", detail);
        (_h = (_g = this.root) == null ? void 0 : _g.querySelector("[data-ai-retry]")) == null ? void 0 : _h.removeAttribute("hidden");
        if (error instanceof DraftConflictError) this.saveState = "conflict";
        if (error instanceof EditorAiRequestError && error.conversationId) this.aiConversationId = error.conversationId;
        this.setText("[data-ai-status]", detail);
        this.showSaveState();
      }
    } finally {
      if (generation === this.aiRequestGeneration) {
        clearInterval(this.aiProgressTimer);
        this.aiProgressTimer = 0;
        this.aiAbort = null;
        this.syncDock();
        if (send) send.disabled = false;
        if (cancel) cancel.hidden = true;
      }
    }
  }
  cancelAiRequest() {
    var _a, _b;
    if (!this.aiAbort) return;
    this.aiAbort.abort();
    this.aiAbort = null;
    this.syncDock();
    this.aiRequestGeneration++;
    clearInterval(this.aiProgressTimer);
    this.aiProgressTimer = 0;
    const pending = [...this.aiMessages].reverse().find((message) => message.progress && !message.progress.finished);
    if (pending) {
      pending.text = "Request canceled.";
      this.finishAiProgress(pending.id, "cancelled", "No proposal from this request can be applied.");
    }
    this.setText("[data-ai-status]", "Request canceled.");
    const send = (_a = this.root) == null ? void 0 : _a.querySelector("[data-ai-send]");
    if (send) send.disabled = false;
    const cancel = (_b = this.root) == null ? void 0 : _b.querySelector("[data-ai-cancel]");
    if (cancel) cancel.hidden = true;
  }
  applyAiProposal() {
    if (!this.aiProposal || !this.draft || this.aiProposalIsStale()) {
      this.syncAiPanel();
      return;
    }
    if (this.checklist) {
      try {
        const before = cloneOnsite(this.checklistAiPreviewOriginal ?? this.checklist), candidate = this.checklistAiPreviewCandidate ?? applyChecklistAiProposal(before, this.aiProposal.value, this.draft.references ?? { guides: [], segments: [] }).definition;
        this.setChecklistDefinition(cloneOnsite(candidate));
        this.checklistAiPreviewOriginal = null;
        this.checklistAiPreviewCandidate = null;
        this.aiPreviewReturnMode = null;
        this.aiProposal = null;
        this.finishAiApply();
        this.setText("[data-ai-status]", "Applied. Undo restores the complete Checklist in one step.");
        this.syncAiPanel();
      } catch (error) {
        this.setText("[data-ai-status]", error instanceof Error ? error.message : "The Checklist proposal is invalid.");
      }
      return;
    }
    if (this.survey) {
      try {
        const before = cloneOnsite(this.surveyAiPreviewOriginal ?? this.definition);
        const candidate = this.surveyAiPreviewCandidate ?? this.legacySurveyEditor.applySurveyAiProposal(before, this.aiProposal.value).definition;
        this.setSurveyDefinition(cloneOnsite(candidate));
        this.surveyAiPreviewOriginal = null;
        this.surveyAiPreviewCandidate = null;
        this.aiPreviewReturnMode = null;
        this.aiProposal = null;
        this.finishAiApply();
        this.refreshStepBar();
        this.setText("[data-ai-status]", "Applied. Undo restores the complete Survey in one step.");
        this.syncAiPanel();
      } catch (error) {
        this.setText("[data-ai-status]", error instanceof Error ? error.message : "The Survey proposal is invalid.");
      }
      return;
    }
    if (!this.guide) {
      if (this.aiProposal.value.operations.some((operation) => operation.type === "replace_markup")) {
        try {
          const before = cloneOnsite(this.widgetAiPreviewOriginal ?? this.definition), candidate = this.widgetAiPreviewCandidate ?? this.applyWidgetSourceProposal(before);
          this.definition = cloneOnsite(candidate);
          this.widgetAiPreviewOriginal = null;
          this.widgetAiPreviewCandidate = null;
          this.aiPreviewReturnMode = null;
          this.aiProposal = null;
          this.finishAiApply();
          this.setText("[data-ai-status]", "Applied. You can continue editing this design directly. Undo restores the entire proposal.");
          this.syncAiPanel();
        } catch (error) {
          this.setText("[data-ai-status]", error instanceof Error ? error.message : "The source proposal is invalid.");
        }
        return;
      }
      if (this.compositionEditor) {
        if (this.compositionEditor.applyAiProposal(this.aiProposal.value)) {
          this.aiProposal = null;
          this.setText("[data-ai-status]", "Applied. Use Undo to revert the entire proposal.");
          this.syncAiPanel();
        }
        return;
      }
      try {
        const candidate = cloneOnsite(this.definition);
        const document2 = onsiteDocumentFromBuilder(candidate.builder);
        if (!candidate.builder || !document2) throw new Error("The current design is unavailable. Reopen Design mode and try again.");
        const next = applyEditorAiProposal(document2, this.aiProposal.value);
        const compiled = applyOnsiteDocument(candidate.builder, next, this.draft.experience.widgetType ?? "modal");
        candidate.content = compiled.content;
        this.definition = candidate;
        this.aiProposal = null;
        this.finishAiApply();
        this.setText("[data-ai-status]", "Applied. Use Undo to revert the entire proposal.");
        this.syncAiPanel();
      } catch (error) {
        this.setText("[data-ai-status]", error instanceof Error ? error.message : "The proposal could not be applied.");
      }
      return;
    }
    try {
      const before = cloneOnsite(this.aiPreviewOriginal ?? this.guide);
      const candidate = this.aiPreviewCandidate ?? applyGuideAiProposal(before, this.aiProposal.value, this.aiResolvedTargets).guide;
      this.setGuideDefinition(cloneOnsite(candidate));
      this.aiPreviewOriginal = null;
      this.aiPreviewCandidate = null;
      this.aiPreviewReturnMode = null;
      this.aiProposal = null;
      this.aiResolvedTargets.clear();
      this.finishAiApply();
      this.refreshStepBar();
      this.setText("[data-ai-status]", "Applied. Undo restores the complete Guide in one step.");
      this.syncAiPanel();
    } catch (error) {
      this.setText("[data-ai-status]", error instanceof Error ? error.message : "The Guide proposal is invalid.");
    }
  }
  resolveAiGuideTarget() {
    var _a, _b;
    if (!this.aiProposal || !this.guide) return;
    this.discardAiPreview();
    const operationIndex = this.aiProposal.value.operations.findIndex((operation2, index2) => operation2.type === "request_guide_target" && !this.aiResolvedTargets.has(index2));
    const operation = this.aiProposal.value.operations[operationIndex];
    if (!operation || operation.type !== "request_guide_target") return;
    const index = this.guide.steps.findIndex((step) => step.id === operation.stepId);
    if (index < 0 || !this.flushContent()) return;
    (_a = this.dock) == null ? void 0 : _a.show(null);
    this.stepIndex = index;
    const generation = ++this.selectionGeneration;
    this.picker.cancel();
    (_b = this.compositionEditor) == null ? void 0 : _b.destroy();
    this.compositionEditor = null;
    this.compositionSelection = null;
    this.preview.destroy();
    this.previewRendered = false;
    this.setText("[data-ai-status]", `Select the website element for this step's ${operation.targetKind === "position" ? "position" : "advance trigger"}. Escape cancels.`);
    void this.picker.pick().then((target) => {
      var _a2;
      if (generation !== this.selectionGeneration) return;
      if (!target) {
        this.renderPreview();
        this.syncPanel();
        return;
      }
      this.aiResolvedTargets.set(operationIndex, { ...target, targetContext: { pagePath: currentPagePath() } });
      this.renderPreview();
      this.syncPanel();
      this.syncAiPanel();
      (_a2 = this.dock) == null ? void 0 : _a2.show("geo");
    });
  }
  previewAiGuideProposal() {
    if (!this.aiProposal || !this.guide || !this.draft || this.aiProposal.revision !== this.draft.version.revision || this.aiProposal.generation !== this.editGeneration) return;
    try {
      this.discardAiPreview();
      this.aiPreviewLocation = { index: this.stepIndex, selection: this.compositionSelection };
      const original = cloneOnsite(this.guide);
      this.aiPreviewReturnMode = this.mode;
      const result = applyGuideAiProposal(original, this.aiProposal.value, this.aiResolvedTargets);
      this.aiPreviewOriginal = original;
      this.aiPreviewCandidate = cloneOnsite(result.guide);
      this.setGuideDefinition(cloneOnsite(result.guide));
      this.stepIndex = 0;
      this.refreshStepBar();
      this.startGuidePreview();
      this.setText("[data-ai-status]", "Previewing the complete proposed Guide. Apply or Discard to finish.");
    } catch (error) {
      this.setText("[data-ai-status]", error instanceof Error ? error.message : "The Guide proposal is invalid.");
    }
  }
  discardAiPreview() {
    if (this.widgetAiPreviewOriginal) {
      const returnMode2 = this.aiPreviewReturnMode;
      this.definition = this.widgetAiPreviewOriginal;
      this.widgetAiPreviewOriginal = null;
      this.widgetAiPreviewCandidate = null;
      this.aiPreviewReturnMode = null;
      if (returnMode2 && returnMode2 !== this.mode) this.setMode(returnMode2);
      else if (this.mode !== "navigate") this.renderPreview();
      return;
    }
    if (this.checklistAiPreviewOriginal) {
      const returnMode2 = this.aiPreviewReturnMode;
      this.setChecklistDefinition(this.checklistAiPreviewOriginal);
      this.checklistAiPreviewOriginal = null;
      this.checklistAiPreviewCandidate = null;
      this.aiPreviewReturnMode = null;
      if (returnMode2 && returnMode2 !== this.mode) this.setMode(returnMode2);
      else if (this.mode !== "navigate") this.renderPreview();
      return;
    }
    if (this.surveyAiPreviewOriginal) {
      const returnMode2 = this.aiPreviewReturnMode;
      this.setSurveyDefinition(this.surveyAiPreviewOriginal);
      this.surveyAiPreviewOriginal = null;
      this.surveyAiPreviewCandidate = null;
      this.aiPreviewReturnMode = null;
      this.stepIndex = clampStep(this.stepIndex, this.survey.steps.length);
      this.refreshStepBar();
      if (returnMode2 && returnMode2 !== this.mode) this.setMode(returnMode2);
      else if (this.mode !== "navigate") this.renderPreview();
      return;
    }
    if (!this.aiPreviewOriginal) return;
    const returnMode = this.aiPreviewReturnMode;
    this.setGuideDefinition(this.aiPreviewOriginal);
    this.aiPreviewOriginal = null;
    this.aiPreviewCandidate = null;
    this.aiPreviewReturnMode = null;
    this.stepIndex = clampStep(this.stepIndex, this.guide.steps.length);
    this.refreshStepBar();
    if (returnMode && returnMode !== this.mode) this.setMode(returnMode);
    else if (this.mode !== "navigate") this.renderPreview();
  }
  discardAiProposal() {
    this.discardAiPreview();
    this.aiProposal = null;
    this.aiResolvedTargets.clear();
    this.setText("[data-ai-status]", "Proposal discarded. No draft changes were made.");
    this.syncAiPanel();
  }
  setGuideDefinition(value) {
    this.guide = value;
    this.definition = value;
  }
  setSurveyDefinition(value) {
    var _a;
    this.definition = value;
    this.survey = value.survey ?? null;
    if (this.survey) (_a = this.surveyEditor) == null ? void 0 : _a.setDefinition(this.survey);
  }
  setChecklistDefinition(value) {
    var _a;
    this.checklist = value;
    this.definition = checklistEditorAdapter(value);
    (_a = this.checklistEditor) == null ? void 0 : _a.setDefinition(value);
  }
  applyWidgetSourceProposal(source) {
    var _a;
    if (!this.aiProposal || !this.draft || this.guide || this.survey || this.checklist) throw new Error("Source proposal target is unavailable.");
    const operations = this.aiProposal.value.operations, operation = operations[0];
    if (operations.length !== 1 || (operation == null ? void 0 : operation.type) !== "replace_markup" || operation.stepId) throw new Error("A widget source replacement must be one atomic widget-scoped operation.");
    const candidate = cloneOnsite(source);
    if (!candidate.builder) throw new Error("Widget has no builder source.");
    if (operation.widthPx !== void 0) {
      if (this.draft.experience.widgetType !== "modal") throw new Error("Only modal source replacements can change the outer width.");
      candidate.design.size = { width: { mode: "fixed", value: operation.widthPx }, height: ((_a = candidate.design.size) == null ? void 0 : _a.height) ?? { mode: "auto" } };
    }
    applySourceMarkup(candidate.builder, candidate.content, operation, { widgetType: this.draft.experience.widgetType ?? "modal", guide: false });
    return candidate;
  }
  previewAiWidgetSourceProposal() {
    if (!this.aiProposal || !this.draft || !this.definition || this.aiProposalIsStale()) return;
    try {
      this.discardAiPreview();
      this.aiPreviewLocation = { index: this.stepIndex, selection: this.compositionSelection };
      const original = cloneOnsite(this.definition), candidate = this.applyWidgetSourceProposal(original);
      this.aiPreviewReturnMode = this.mode;
      this.widgetAiPreviewOriginal = original;
      this.widgetAiPreviewCandidate = cloneOnsite(candidate);
      this.definition = cloneOnsite(candidate);
      this.setMode("preview");
      this.setText("[data-ai-status]", "Previewing the complete source-authored design. Apply or Discard to finish.");
    } catch (error) {
      this.setText("[data-ai-status]", error instanceof Error ? error.message : "The source proposal is invalid.");
    }
  }
  previewAiChecklistProposal() {
    if (!this.aiProposal || !this.checklist || !this.draft || this.aiProposalIsStale()) return;
    try {
      this.discardAiPreview();
      this.aiPreviewLocation = { index: this.stepIndex, selection: this.compositionSelection };
      const original = cloneOnsite(this.checklist), result = applyChecklistAiProposal(original, this.aiProposal.value, this.draft.references ?? { guides: [], segments: [] });
      this.aiPreviewReturnMode = this.mode;
      this.checklistAiPreviewOriginal = original;
      this.checklistAiPreviewCandidate = cloneOnsite(result.definition);
      this.setChecklistDefinition(cloneOnsite(result.definition));
      this.setMode("preview");
      this.setText("[data-ai-status]", `Previewing the complete proposed Checklist.${result.warnings.length ? ` ${result.warnings.join(" ")}` : ""} Apply or Discard to finish.`);
    } catch (error) {
      this.setText("[data-ai-status]", error instanceof Error ? error.message : "The Checklist proposal is invalid.");
    }
  }
  aiSelectionKey() {
    var _a;
    return JSON.stringify({ selection: this.compositionSelection, checklistView: (_a = this.checklistEditor) == null ? void 0 : _a.getView() });
  }
  aiProposalIsStale() {
    var _a;
    return !this.aiProposal || this.aiProposal.revision !== ((_a = this.draft) == null ? void 0 : _a.version.revision) || this.aiProposal.generation !== this.editGeneration || !this.aiPreviewOriginal && !this.surveyAiPreviewOriginal && !this.checklistAiPreviewOriginal && !this.widgetAiPreviewOriginal && this.aiProposal.selectionKey !== this.aiSelectionKey();
  }
  previewAiSurveyProposal() {
    if (!this.aiProposal || !this.survey || !this.draft || this.aiProposal.revision !== this.draft.version.revision || this.aiProposal.generation !== this.editGeneration) return;
    try {
      this.discardAiPreview();
      this.aiPreviewLocation = { index: this.stepIndex, selection: this.compositionSelection };
      const original = cloneOnsite(this.definition), result = this.legacySurveyEditor.applySurveyAiProposal(original, this.aiProposal.value);
      this.aiPreviewReturnMode = this.mode;
      this.surveyAiPreviewOriginal = original;
      this.surveyAiPreviewCandidate = cloneOnsite(result.definition);
      this.setSurveyDefinition(cloneOnsite(result.definition));
      this.stepIndex = 0;
      this.refreshStepBar();
      this.setMode("preview");
      this.setText("[data-ai-status]", `Previewing the complete proposed Survey.${result.warnings.length ? ` ${result.warnings.join(" ")}` : ""} Apply or Discard to finish.`);
    } catch (error) {
      this.setText("[data-ai-status]", error instanceof Error ? error.message : "The Survey proposal is invalid.");
    }
  }
  recordHistory() {
    var _a;
    if (this.restoringHistory || !this.definition || ((_a = this.compositionEditor) == null ? void 0 : _a.isComposing()) || this.widgetAiPreviewOriginal || this.aiPreviewOriginal || this.surveyAiPreviewOriginal || this.checklistAiPreviewOriginal) return;
    this.history.record({ definition: cloneOnsite(this.checklist ?? this.definition), selection: this.compositionSelection, stepIndex: this.stepIndex }, this.historyTyping);
  }
  finishAiApply() {
    var _a, _b;
    const location2 = this.aiPreviewLocation;
    this.preferredSelection = (location2 == null ? void 0 : location2.selection) ?? this.compositionSelection;
    if (location2) this.stepIndex = location2.index;
    this.aiPreviewLocation = null;
    (_a = this.contentEditor) == null ? void 0 : _a.destroy();
    this.contentEditor = null;
    (_b = this.compositionEditor) == null ? void 0 : _b.destroy();
    this.compositionEditor = null;
    this.mode = "design";
    this.guidePreviewComplete = false;
    this.changed(true, true);
  }
  globalUndo() {
    var _a;
    if (!this.flushContent()) return;
    this.recordHistory();
    const value = this.history.undo();
    if (value) this.restoreHistory(value);
    else (_a = this.contentEditor) == null ? void 0 : _a.undo();
  }
  globalRedo() {
    var _a;
    if (!this.flushContent()) return;
    const value = this.history.redo();
    if (value) this.restoreHistory(value);
    else (_a = this.contentEditor) == null ? void 0 : _a.redo();
  }
  restoreHistory(entry) {
    var _a, _b, _c, _d;
    const value = entry.definition;
    this.restoringHistory = true;
    try {
      if (this.compositionEditor && !this.checklist && entry.stepIndex === this.stepIndex) {
        const current = cloneOnsite(this.definition), target = cloneOnsite(value);
        const owner = (definition) => "steps" in definition ? definition.steps[this.stepIndex] : definition.survey ? definition.survey.steps[this.stepIndex] : definition;
        const a = owner(current), b = owner(target);
        if ((a == null ? void 0 : a.builder) && (b == null ? void 0 : b.builder)) {
          const builder = b.builder, content = b.content;
          a.builder = b.builder;
          a.content = b.content;
          if (JSON.stringify(current) === JSON.stringify(target)) {
            this.compositionEditor.restoreBuilder(builder, content);
            this.compositionEditor.restoreSelection(entry.selection ?? { kind: "step", label: "Step" });
            this.changed(false, true);
            return;
          }
        }
      }
      this.preferredSelection = entry.selection;
      this.stepIndex = entry.stepIndex;
      (_a = this.compositionEditor) == null ? void 0 : _a.destroy();
      this.compositionEditor = null;
      (_b = this.contentEditor) == null ? void 0 : _b.destroy();
      this.contentEditor = null;
      if (this.checklist) this.setChecklistDefinition(value);
      else if (this.guide) this.setGuideDefinition(value);
      else if (this.survey) this.setSurveyDefinition(value);
      else this.definition = value;
      this.stepIndex = clampStep(this.stepIndex, ((_c = this.guide) == null ? void 0 : _c.steps.length) ?? ((_d = this.survey) == null ? void 0 : _d.steps.length) ?? 1);
      this.changed(true, true);
      this.refreshStepBar();
    } finally {
      this.restoringHistory = false;
    }
  }
  syncDock() {
    var _a, _b, _c, _d, _e, _f;
    const root = this.root;
    if (!root) return;
    const preview = this.mode === "preview";
    const frame = root.querySelector("[data-editor-dock]");
    (_a = this.dock) == null ? void 0 : _a.setMode(this.mode);
    root.querySelectorAll("[data-design-controls],[data-session-actions]").forEach((group) => group.hidden = preview);
    (_b = root.querySelector("[data-preview-dock]")) == null ? void 0 : _b.toggleAttribute("hidden", !preview);
    (_c = root.querySelector("[data-preview-geo]")) == null ? void 0 : _c.toggleAttribute("hidden", !this.aiPreviewReturnMode);
    frame == null ? void 0 : frame.toggleAttribute("data-geo-thinking", Boolean(this.aiAbort));
    (_d = root.querySelector("[data-geo]")) == null ? void 0 : _d.toggleAttribute("data-proposal-ready", Boolean(this.aiProposal));
    if (this.checklist) {
      const tools = root.querySelector("[data-checklist-tools]");
      const target = root.querySelector(preview ? "[data-preview-checklist]" : "[data-checklist-settings]");
      if (tools && target && tools.parentElement !== target) target.append(tools);
    }
    root.querySelectorAll("[data-mode]").forEach((button) => {
      const active = button.dataset.mode === this.mode;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    const steps = ((_e = this.guide) == null ? void 0 : _e.steps) ?? ((_f = this.survey) == null ? void 0 : _f.steps);
    root.querySelectorAll("[data-dock-step]").forEach((button) => {
      const index = this.stepIndex + Number(button.dataset.dockStep);
      button.disabled = !steps || index < 0 || index >= steps.length;
    });
    const targetButton = root.querySelector("[data-mode=target]");
    if (targetButton) targetButton.hidden = !this.isTargetedType() && this.mode !== "target";
    this.showSaveState();
  }
  syncPanel() {
    var _a, _b;
    if (!this.root || !this.definition || !this.draft) return;
    this.syncGuideBehavior();
    this.syncDock();
    const behavior = this.currentBehavior();
    const widgetType = this.draft.experience.widgetType;
    const guidePattern = this.guide ? getGuideStepPattern(this.guide.steps[this.stepIndex]) : null;
    const activeGroups = new Set(guidePattern === "anchored_card" ? ["target", "anchored", "backdrop"] : !this.guide && widgetType === "anchored_card" ? ["target", "anchored", "backdrop"] : guidePattern === "modal" ? [] : widgetType === "hotspot" ? ["target", "anchored", "hotspot"] : widgetType === "toast" ? ["toast"] : widgetType === "modal" || widgetType === "survey" ? ["modal", "backdrop"] : widgetType === "slideout" ? ["slideout", "backdrop"] : widgetType === "banner" ? ["banner"] : ["cursor"]);
    this.root.querySelectorAll("[data-for]").forEach((group) => {
      group.hidden = !activeGroups.has(group.dataset.for);
    });
    this.root.querySelectorAll("[data-step-only]").forEach((group) => {
      group.hidden = this.mode !== "design" && (this.mode !== "target" || group.dataset.for !== "target" || !activeGroups.has("target"));
    });
    const placementSection = this.root.querySelector("[data-placement-section]");
    if (placementSection) placementSection.hidden = this.mode !== "design" || Boolean(this.guide && guidePattern === "modal");
    const closeButtonSection = this.root.querySelector("[data-close-button-section]");
    if (closeButtonSection) closeButtonSection.hidden = Boolean(this.guide || !widgetType || !behavior.dismissible || this.mode !== "design" && this.mode !== "preview");
    this.root.querySelector("[data-step-summary]").hidden = !this.guide;
    this.root.querySelectorAll("[data-placement]").forEach((button) => button.classList.toggle("active", button.dataset.placement === (behavior.placement ?? "auto")));
    const layer = this.currentLayer();
    const layerMode = (layer == null ? void 0 : layer.mode) ?? "always_on_top";
    this.setValue("[data-layer-mode]", layerMode);
    const relative = this.root.querySelector("[data-layer-relative]");
    if (relative) relative.hidden = (layer == null ? void 0 : layer.mode) !== "relative";
    const custom = this.root.querySelector("[data-layer-custom]");
    if (custom) custom.hidden = (layer == null ? void 0 : layer.mode) !== "custom";
    this.setText("[data-layer-description]", layerMode === "auto" ? "Respect the application's UI layers." : layerMode === "relative" ? "Place this experience around a selected page element." : layerMode === "custom" ? "Use an advanced numeric layer." : layer ? "Keep this experience above normal application UI." : "Legacy compatibility: keep this experience above normal application UI.");
    if ((layer == null ? void 0 : layer.mode) === "relative") {
      this.setText("[data-layer-target]", layer.target.label ?? layer.target.primarySelector);
      this.setValue("[data-layer-relation]", layer.relation);
    }
    if ((layer == null ? void 0 : layer.mode) === "custom") this.setValue("[data-layer-z-index]", String(layer.zIndex));
    this.setValue("[data-alignment]", behavior.alignment ?? "center");
    this.setValue("[data-offset]", String(behavior.offset ?? 8));
    this.setValue("[data-toast-position]", behavior.toastPosition ?? "bottom-right");
    this.setValue("[data-auto-dismiss]", behavior.autoDismissMs ? String(behavior.autoDismissMs) : "");
    this.setValue("[data-modal-layout]", behavior.modalLayout ?? "center");
    this.setChecked("[data-backdrop]", behavior.backdrop ?? widgetType === "modal");
    this.setValue("[data-backdrop-opacity]", String(behavior.backdropOpacity ?? 0.45));
    this.setChecked("[data-close-backdrop]", behavior.closeOnBackdrop ?? false);
    this.setChecked("[data-show-close-button]", behavior.showCloseButton !== false);
    this.setValue("[data-slideout-position]", behavior.slideoutPosition ?? "bottom-right");
    this.setValue("[data-banner-display-mode]", behavior.bannerDisplayMode ?? "overlay");
    this.setValue("[data-banner-position]", behavior.bannerPosition ?? "top");
    this.setValue("[data-cursor-x]", String(((_a = behavior.cursorOffset) == null ? void 0 : _a.x) ?? 16));
    this.setValue("[data-cursor-y]", String(((_b = behavior.cursorOffset) == null ? void 0 : _b.y) ?? 16));
    this.setValue("[data-hotspot-style]", behavior.hotspotStyle ?? "pulse");
    this.setValue("[data-hotspot-color]", behavior.hotspotColor ?? this.definition.design.theme.primary);
    if (this.guide) {
      const step = this.guide.steps[this.stepIndex];
      this.setText("[data-step-label]", `Step ${this.stepIndex + 1} of ${this.guide.steps.length}`);
      this.setText("[data-advance]", formatAdvance(step.advance));
      this.setText("[data-dismissible]", step.behavior.dismissible ?? true ? "Yes" : "No");
    }
    if (this.survey) this.setText("[data-step-label]", `Step ${this.stepIndex + 1} of ${this.survey.steps.length}`);
    this.renderConfigured(this.definition.targeting);
    this.updateDiagnostics();
    this.syncContentInspector();
    this.syncCompositionInspector();
    this.syncThemeInspector();
    this.hideChecklistWidgetControls();
    this.setText("[data-mode-hint]", this.mode === "design" && this.draft.experience.widgetType === "cursor_follow" ? "Stationary authoring view · Preview tests cursor-follow movement" : this.mode === "design" && this.isTargetedType() && !this.currentTarget() ? "Select a page target in Target mode before editing this anchored card" : this.mode === "design" ? "Click a component to select · Double-click text to edit" : this.mode === "target" ? this.isTargetedType() ? "Select an element · Hold Shift to interact temporarily" : "This experience does not need a page target" : this.mode === "navigate" ? "Customer app interaction is enabled" : "End-user preview · analytics and actions are disabled");
  }
  hideChecklistWidgetControls() {
    if (!this.checklist || !this.root) return;
    this.root.querySelectorAll("[data-step-only],[data-edge]").forEach((node) => node.hidden = true);
    const target = this.root.querySelector("[data-mode=target]");
    if (target) {
      target.hidden = true;
      target.disabled = true;
    }
    this.setText("[data-preview-limit]", "Simulated Checklist progress only. No visitor records, Guide launches, navigation or production analytics are sent. Website JavaScript may still have side effects.");
  }
  renderConfigured(targeting) {
    var _a;
    const items = [];
    items.push(["Trigger", targeting.trigger.type === "custom_event" ? `Custom event · ${targeting.trigger.eventName}` : "Page load"]);
    items.push(["Page", formatPageRules(targeting.pageRules)]);
    items.push(["Frequency", formatFrequency(targeting.frequency)]);
    items.push(["Priority", String(targeting.priority)]);
    items.push(["Interrupt", targeting.interruptPolicy === "interrupt" ? "Interrupt" : "Wait"]);
    if (this.guide) items.push(["Advance", formatAdvance(this.guide.steps[this.stepIndex].advance)]);
    const configured = (_a = this.root) == null ? void 0 : _a.querySelector("[data-configured]");
    if (configured) configured.innerHTML = items.map(([label, value]) => `<dt>${escapeText(label)}</dt><dd>${escapeText(value)}</dd>`).join("");
  }
  updateDiagnostics() {
    if (!this.root) return;
    const target = this.currentTarget();
    const targeted = this.isTargetedType();
    const targetStatus = targeted ? this.targetStatus(target) : "unconfigured";
    const found = targetStatus === "found";
    this.setText("[data-current-path]", this.currentPath || currentPagePath());
    this.setText("[data-preview-status]", `${this.previewRendered ? "✓" : "○"} Preview ${this.previewRendered ? "rendered" : this.mode === "navigate" ? "paused for navigation" : "waiting"}`);
    const previewStatus = this.root.querySelector("[data-preview-status]");
    previewStatus == null ? void 0 : previewStatus.classList.toggle("status-ok", this.previewRendered);
    const liveTarget = this.root.querySelector("[data-live-target]");
    if (liveTarget) {
      liveTarget.hidden = !targeted;
      liveTarget.textContent = targetStatus === "found" ? "✓ Found on current page" : targetStatus === "off-page" ? "○ Configured on another page" : targetStatus === "missing" ? "⚠ Expected on current page but not found" : "○ Not configured";
      liveTarget.className = found ? "status-ok" : targetStatus === "missing" ? "status-error" : "muted";
    }
    this.setText("[data-target-label]", (target == null ? void 0 : target.label) || (target == null ? void 0 : target.primarySelector) || "Not selected");
    this.setText("[data-reliability]", target ? `${reliabilityIcon(target.reliability)} ${capitalize(target.reliability)} selector` : "○ No selector configured");
    const reliability = this.root.querySelector("[data-reliability]");
    if (reliability) reliability.dataset.level = (target == null ? void 0 : target.reliability) ?? "none";
    const missing = this.root.querySelector("[data-missing-selector]");
    if (missing) {
      missing.hidden = targetStatus !== "missing";
      const code = missing.querySelector("code");
      if (code) code.textContent = (target == null ? void 0 : target.primarySelector) ?? "";
    }
    if (this.guide) this.root.querySelectorAll("[data-step]").forEach((button, index) => {
      const guideStep = this.guide.steps[index];
      if (!guideStep) {
        button.remove();
        return;
      }
      const stepTarget = guideStep.target;
      const state = index === this.stepIndex ? "current" : guideStepRequiresTarget(guideStep) ? this.targetStatus(stepTarget) : "found";
      button.dataset.stepStatus = state;
      const icon = button.querySelector("[data-step-icon]");
      if (icon) icon.textContent = state === "current" ? "●" : state === "found" ? "✓" : state === "missing" ? "⚠" : "○";
      button.classList.toggle("active", index === this.stepIndex);
    });
    else if (this.survey) this.root.querySelectorAll("[data-step]").forEach((button, index) => {
      button.dataset.stepStatus = index === this.stepIndex ? "current" : "found";
      button.classList.toggle("active", index === this.stepIndex);
      const icon = button.querySelector("[data-step-icon]");
      if (icon) icon.textContent = index === this.stepIndex ? "●" : "✓";
    });
  }
  configureDiagnostics() {
    var _a;
    (_a = this.mutationObserver) == null ? void 0 : _a.disconnect();
    this.mutationObserver = null;
    if (this.mode !== "target" || typeof MutationObserver === "undefined") return;
    this.mutationObserver = new MutationObserver(() => this.scheduleTargetRefresh());
    this.mutationObserver.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["id", "class", "data-testid", "hidden"] });
  }
  scheduleTargetRefresh() {
    clearTimeout(this.targetRefreshTimer);
    this.targetRefreshTimer = window.setTimeout(() => this.updateDiagnostics(), 80);
  }
  onRouteChange() {
    var _a;
    const previous = this.currentPath;
    const next = currentPagePath();
    if (next === previous) return;
    this.currentPath = next;
    const notice = (_a = this.root) == null ? void 0 : _a.querySelector("[data-route-notice]");
    if (notice) notice.hidden = false;
    this.setText("[data-route-change]", `${previous} → ${next}`);
    this.updateDiagnostics();
    if (this.mode === "preview") {
      if (this.matchesPreviewRoute(next)) {
        this.advanceGuidePreview(1);
        return;
      }
      this.guidePreviewEntryPath = next;
    }
    this.updateContinuation();
    if (this.mode !== "navigate" && !this.guidePreviewComplete) {
      this.renderPreview();
      if (this.mode === "target") this.startPicker();
    }
  }
  matchesPreviewRoute(path) {
    var _a, _b;
    const advance = (_b = (_a = this.guide) == null ? void 0 : _a.steps[this.stepIndex]) == null ? void 0 : _b.advance;
    return !this.guidePreviewComplete && !this.guidePreviewClickPending && path !== this.guidePreviewEntryPath && (advance == null ? void 0 : advance.type) === "route" && matchesGuideRoute(path, advance.pageRules);
  }
  currentTarget() {
    if (!this.definition) return void 0;
    if (this.guide) {
      const step = this.guide.steps[this.stepIndex];
      return step && guideStepRequiresTarget(step) ? step.target : void 0;
    }
    return this.definition.target;
  }
  targetStatus(target) {
    if (!target) return "unconfigured";
    if (!matchesGuideTargetPage(target, this.currentPath || currentPagePath())) return "off-page";
    return findTarget(target) ? "found" : "missing";
  }
  currentBehavior() {
    if (!this.definition) return { dismissible: true };
    return this.guide ? this.guide.steps[this.stepIndex].behavior : this.definition.behavior;
  }
  currentLayer() {
    var _a, _b;
    if (!this.definition) return void 0;
    if (this.guide) return this.guide.steps[this.stepIndex].behavior.layer ?? ((_a = this.guide.behavior) == null ? void 0 : _a.layer);
    const widget = this.definition;
    return this.survey ? ((_b = this.survey.steps[this.stepIndex].behavior) == null ? void 0 : _b.layer) ?? widget.behavior.layer : widget.behavior.layer;
  }
  setLayer(layer) {
    if (!this.definition) return;
    if (this.guide) this.guide.steps[this.stepIndex].behavior.layer = layer;
    else if (this.survey) {
      const step = this.survey.steps[this.stepIndex];
      step.behavior = { ...step.behavior, layer };
    } else this.definition.behavior.layer = layer;
  }
  setTarget(target) {
    if (!this.definition) return;
    const contextualTarget = { ...target, targetContext: { pagePath: currentPagePath() } };
    if (this.guide) {
      const step = this.guide.steps[this.stepIndex];
      if (!guideStepRequiresTarget(step)) return;
      step.target = contextualTarget;
    } else this.definition.target = contextualTarget;
  }
  updateContinuation() {
    var _a, _b, _c, _d;
    if (!this.session || !this.draft || this.saveState === "expired") return;
    const destination = this.guidePreviewDestination;
    const returnMode = this.mode === "preview" ? this.previewReturnMode : this.mode;
    const starting = destination && this.guide && {
      versionId: this.draft.version.id,
      entryPath: destination.pathname + destination.search + destination.hash,
      completed: false,
      starting: true,
      returnMode
    };
    storeEditorContinuation({
      session: this.session,
      editorState: {
        experienceId: this.draft.experience.id,
        selectedStepId: ((_b = (_a = this.guide) == null ? void 0 : _a.steps[starting ? 0 : this.stepIndex]) == null ? void 0 : _b.id) ?? ((_d = (_c = this.survey) == null ? void 0 : _c.steps[this.stepIndex]) == null ? void 0 : _d.id),
        mode: starting ? "preview" : this.mode,
        ...this.guideLaunchPath ? { guideLaunchPath: this.guideLaunchPath } : {},
        ...starting ? { guidePreview: starting } : this.mode === "preview" && this.guide && !this.aiPreviewOriginal ? {
          guidePreview: { versionId: this.draft.version.id, entryPath: this.guidePreviewEntryPath, completed: this.guidePreviewComplete, returnMode, ...this.guidePreviewClickPending ? { clickPending: true } : {} }
        } : {}
      }
    });
  }
  isTargetedType() {
    var _a;
    const type = (_a = this.draft) == null ? void 0 : _a.experience.widgetType;
    return this.guide ? guideStepRequiresTarget(this.guide.steps[this.stepIndex]) : type === "anchored_card" || type === "hotspot";
  }
  setText(selector2, value) {
    var _a;
    const element = (_a = this.root) == null ? void 0 : _a.querySelector(selector2);
    if (element) element.textContent = value;
  }
  setValue(selector2, value) {
    var _a, _b;
    const element = (_a = this.root) == null ? void 0 : _a.querySelector(selector2);
    if (element && element !== ((_b = this.root) == null ? void 0 : _b.activeElement)) element.value = value;
  }
  setChecked(selector2, value) {
    var _a;
    const element = (_a = this.root) == null ? void 0 : _a.querySelector(selector2);
    if (element) element.checked = value;
  }
  destroy() {
    this.teardown(true);
  }
  teardown(clearContinuation, keepDock = false, animate = false) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
    (_a = this.capture) == null ? void 0 : _a.destroy(true);
    this.capture = null;
    this.lifecycle++;
    this.cancelAiRequest();
    this.aiProposal = null;
    this.aiConversationId = void 0;
    this.aiMessages = [];
    this.aiResolvedTargets.clear();
    this.aiPreviewOriginal = null;
    this.aiPreviewCandidate = null;
    this.surveyAiPreviewOriginal = null;
    this.surveyAiPreviewCandidate = null;
    this.checklistAiPreviewOriginal = null;
    this.checklistAiPreviewCandidate = null;
    this.widgetAiPreviewOriginal = null;
    this.widgetAiPreviewCandidate = null;
    this.aiPreviewReturnMode = null;
    clearInterval(this.aiProgressTimer);
    this.aiProgressTimer = 0;
    clearTimeout(this.expiryTimer);
    clearInterval(this.validationTimer);
    clearTimeout(this.saveTimer);
    clearTimeout(this.targetRefreshTimer);
    this.selectionGeneration++;
    (_b = this.routeUnsubscribe) == null ? void 0 : _b.call(this);
    this.routeUnsubscribe = null;
    this.routeObserver.stop();
    window.removeEventListener("pagehide", this.persistBeforePageLeave);
    window.removeEventListener("pageshow", this.restoreAfterBackNavigation);
    document.removeEventListener("click", this.protectPreviewNavigation, true);
    document.removeEventListener("submit", this.protectPreviewSubmission, true);
    window.removeEventListener("beforeunload", this.protectUnsavedChanges);
    (_c = this.mutationObserver) == null ? void 0 : _c.disconnect();
    this.mutationObserver = null;
    (_d = this.contentEditor) == null ? void 0 : _d.flush();
    (_e = this.compositionEditor) == null ? void 0 : _e.flush();
    this.previewGeneration++;
    this.preview.destroy();
    (_f = this.contentEditor) == null ? void 0 : _f.destroy();
    this.contentEditor = null;
    this.componentSelection = null;
    (_g = this.compositionEditor) == null ? void 0 : _g.destroy();
    this.compositionEditor = null;
    this.compositionSelection = null;
    this.picker.cancel();
    if (!keepDock) {
      (_h = this.dock) == null ? void 0 : _h.destroy(animate);
      this.dock = null;
    }
    (_i = this.surveyEditor) == null ? void 0 : _i.destroy();
    this.surveyEditor = null;
    (_j = this.checklistEditor) == null ? void 0 : _j.destroy();
    this.checklistEditor = null;
    this.checklist = null;
    this.root = null;
    this.bridge = null;
    this.session = null;
    this.draft = null;
    this.definition = null;
    this.guide = null;
    this.survey = null;
    this.legacySurveyEditor = null;
    this.structuredSurveyPreview = false;
    this.previewReturnMode = "design";
    this.aiRetryPrompt = "";
    this.reconnecting = false;
    this.guideLaunchPath = void 0;
    this.clearGuidePreviewNavigation();
    this.saveState = "clean";
    this.editGeneration = 0;
    this.recoveryDraft = null;
    this.dirty = false;
    this.previewRendered = false;
    this.saveInFlight = null;
    if (clearContinuation) clearEditorContinuation();
  }
}
function placementButton(value, label) {
  return `<button type="button" data-placement="${value}">${label}</button>`;
}
function editorId(prefix) {
  const bytes = crypto.getRandomValues(new Uint32Array(2));
  return `${prefix}_${Array.from(bytes).map((value) => value.toString(36)).join("")}`.slice(0, 64);
}
function clampStep(value, length) {
  return Number.isFinite(value) && length ? Math.max(0, Math.min(Math.trunc(value), length - 1)) : 0;
}
function validSession(value) {
  return !!value && typeof value.sessionId === "string" && !!value.sessionId && typeof value.accessToken === "string" && !!value.accessToken && typeof value.expiresAt === "string" && Number.isFinite(Date.parse(value.expiresAt)) && Date.parse(value.expiresAt) > Date.now();
}
function numberValue(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}
function currentPagePath() {
  return `${location.pathname}${location.search}${location.hash}`;
}
function sameOriginGuidePage(path) {
  if (!(path == null ? void 0 : path.startsWith("/")) || path.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(path)) return null;
  try {
    const url = new URL(path, location.origin);
    if (url.origin !== location.origin) return null;
    for (const name of ["movcues_editor_token", "movcues_editor_step"]) {
      if (url.searchParams.has(name)) url.searchParams.delete(name);
    }
    return url;
  } catch {
    return null;
  }
}
function formatAiElapsed(milliseconds) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1e3));
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}
function capitalize(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
function reliabilityIcon(value) {
  return value === "reliable" ? "✓" : value === "moderate" ? "●" : "⚠";
}
function formatFrequency(value) {
  const mode = value.mode === "once" ? "Once ever" : value.mode === "once_per_session" ? "Once per session" : "Every qualifying time";
  const limits = [value.maxImpressions ? `max ${value.maxImpressions}` : "", value.cooldownHours ? `${value.cooldownHours}h cooldown` : ""].filter(Boolean);
  return limits.length ? `${mode} · ${limits.join(" · ")}` : mode;
}
function formatPageRules(rules) {
  if (!rules.length) return "All pages";
  return rules.map((rule) => `${rule.kind === "exclude" ? "Exclude" : "Include"} ${rule.value}`).join(" · ");
}
function formatAdvance(advance) {
  if (!advance || advance.type === "button") return "Button click";
  if (advance.type === "element_click") return "Target element click";
  if (advance.type === "element_hover") return `Target element hover${advance.durationMs ? ` · ${advance.durationMs}ms` : ""}`;
  if (advance.type === "custom_event") return `Custom event · ${advance.eventName}`;
  return `Route · ${formatPageRules(advance.pageRules)}`;
}
function escapeText(value) {
  const span = document.createElement("span");
  span.textContent = value;
  return span.innerHTML;
}
const BASE_STYLE = `
:host{all:initial}*{box-sizing:border-box}.secondary-button,.placement-grid button,.formatbar button{border:1px solid #d7dce3;border-radius:7px;background:#fff;color:#334155;font:600 12px inherit;cursor:pointer}.placement-grid button.active{border-color:#2563eb;background:#eff6ff;color:#1d4ed8}.notice{display:grid;gap:2px;margin:8px 10px 0;padding:8px;border:1px solid #bfdbfe;border-radius:7px;background:#eff6ff;color:#1e40af;font-size:11px}.section{display:grid;gap:8px;padding:10px 12px;border-bottom:1px solid #eef0f3}.eyebrow{color:#64748b;font-size:10px;font-weight:700;letter-spacing:.09em;text-transform:uppercase}.muted,.hint{color:#64748b;font-size:11px}.hint{margin:0;padding:9px 12px}.truncate{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.step-flow{display:grid;gap:4px}.step{display:grid;grid-template-columns:auto minmax(54px,1fr) auto;align-items:center;gap:4px;flex:none;max-width:130px;padding:5px 7px;border:0;border-radius:6px;background:transparent;color:#64748b;font:600 11px inherit;cursor:pointer}.step small{overflow:hidden;font:10px/1.2 inherit;text-overflow:ellipsis;white-space:nowrap}.step i{font-style:normal}.step.active{background:#eff6ff;color:#1d4ed8}.step[data-step-status=found]{color:#15803d}.step[data-step-status=missing]{color:#b45309}.step.active{color:#1d4ed8}.reliability{color:#64748b;font-size:11px}.reliability[data-level=reliable]{color:#15803d}.reliability[data-level=fragile]{color:#b45309}.secondary-button{padding:7px 9px}.secondary-button.compact{padding:5px 7px}.content-heading,.history-row,.link-row,.save-recovery{display:flex;align-items:center;justify-content:space-between;gap:6px}.content-heading>div{min-width:0}.formatbar{display:flex;flex-wrap:wrap;gap:4px}.formatbar button{padding:5px 7px}.link-row input{min-width:0}.history-row{justify-content:flex-start;flex-wrap:wrap}.save-recovery{flex-wrap:wrap;padding:8px 12px;border-bottom:1px solid #fee2e2;background:#fff7ed;color:#9a3412;font-size:11px}.placement-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}.placement-grid button{padding:6px}.placement-grid button[data-placement=top]{grid-column:2}.placement-grid button[data-placement=left]{grid-column:1}.placement-grid button[data-placement=auto]{grid-column:2}.placement-grid button[data-placement=right]{grid-column:3}.placement-grid button[data-placement=bottom]{grid-column:2}label{display:grid;grid-template-columns:92px minmax(0,1fr);align-items:center;gap:8px;color:#475569;font-size:11px}label.check{display:flex}label.check input{width:auto}input,select{min-width:0;width:100%;padding:6px 7px;border:1px solid #d7dce3;border-radius:6px;background:#fff;color:#111827;font:12px inherit}.number{display:grid;grid-template-columns:1fr auto;align-items:center;gap:5px}.number span{color:#64748b;font-size:11px}dl{display:grid;grid-template-columns:82px minmax(0,1fr);gap:5px 8px;margin:0;font-size:11px}dt{color:#64748b}dd{min-width:0;margin:0;overflow-wrap:anywhere;color:#1f2937}.live{font-size:11px}.status-ok{color:#15803d}.status-error{color:#b91c1c}.live code{display:block;overflow:hidden;padding:4px 6px;border-radius:5px;background:#f8fafc;color:#475569;font:11px/1.35 ui-monospace,SFMono-Regular,monospace;text-overflow:ellipsis;white-space:nowrap}[data-missing-selector]{display:grid;gap:5px;padding-top:4px;color:#b91c1c}button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid #2563eb;outline-offset:2px}textarea[data-recovery-export]{box-sizing:border-box;width:100%;height:180px;font:11px monospace}[hidden]{display:none!important}
`;
const STYLE = `${BASE_STYLE}

main{overscroll-behavior:contain}
.settings-disclosure>summary,.live>summary{cursor:pointer;font-size:12px;font-weight:650;color:#334764}
.settings-disclosure[open]>div,.settings-disclosure[open]>dl,.live[open]>div{margin-top:7px}
.step-navigator,.dock-session{display:grid;gap:8px}
.step-flow .step{max-width:none;min-height:32px;text-align:start;background:#f6f8fc;padding:6px 8px}
.step-flow .step.active{background:#eaf1ff}
.step-flow .step small{font-size:12px}
.step-bar-actions{display:flex;flex-wrap:wrap;gap:4px;border-top:1px solid #e3eaf5;padding-top:8px}
.step-bar-action{width:32px;height:29px;padding:0!important}
.step-bar-action svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round;stroke-width:1.7}
.step-bar-delete{color:#b42342}
.secondary-button:hover:not(:disabled),.step-bar-action:hover:not(:disabled){background:#eff5ff;color:#2455ba}
.dock-bar [data-geo]{color:#224fac;font-weight:750}
.dock-bar [data-proposal-ready]::after{content:"";width:6px;height:6px;border-radius:50%;background:#2c68da}
[data-guide-preview]{min-width:0;flex-wrap:wrap}
[data-status-content] .save-recovery{border-radius:8px}
[data-status-content] .hint{padding:0 0 8px}
[data-dock-popup=settings]{max-height:min(340px,41dvh,calc(var(--dock-height,100dvh) - 100% - 46px))}
.preview-consent{display:grid;gap:9px;color:#334764}
.preview-consent p{margin:0}
.preview-consent code{background:#f1f5fb;border-radius:7px;padding:6px 8px;overflow-wrap:anywhere}
.preview-consent .hint{padding:0}
.preview-consent-actions{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:6px}
.preview-consent-actions [data-preview-confirm]{background:#2458d3;color:#fff;border-color:#2458d3}
.preview-consent-actions [data-preview-confirm]:hover:not(:disabled){background:#1948ba;color:#fff}
.preview-consent-actions [data-preview-confirm]:disabled{opacity:.55;cursor:wait}
@media(max-width:550px){[data-dock-popup=settings]{max-height:min(250px,36dvh,calc(var(--dock-height,100dvh) - 100% - 30px))}}
.ai-panel{min-height:0;display:flex;flex-direction:column;gap:10px;background:#fcfcfd}.ai-panel .content-heading{flex:none}.ai-panel .muted{margin:0}.ai-chat-history{display:grid;align-content:start;gap:8px;flex:1;min-height:260px;overflow:auto;padding:2px}.ai-chat-message{display:grid;gap:3px;max-width:92%;padding:8px 10px;border:1px solid #e5e7eb;border-radius:10px;background:#fff;color:#334155}.ai-chat-message--user{justify-self:end;border-color:#dbeafe;background:#eff6ff;color:#1e3a8a}.ai-chat-message__role{font-size:10px;font-weight:700;color:#64748b}.ai-chat-message--user .ai-chat-message__role{color:#2563eb}.ai-chat-message p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;line-height:1.45}.ai-composer{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:7px;padding-top:8px;border-top:1px solid #eef0f3}.ai-panel textarea{min-height:72px;width:100%;resize:vertical;padding:8px;border:1px solid #d7dce3;border-radius:8px;font:12px/1.4 inherit}.ai-composer button{padding:8px 10px}.ai-status{min-height:16px;margin:0;white-space:pre-wrap;color:#64748b;font-size:11px}.ai-proposal{display:grid;gap:6px;padding:8px;border:1px solid #bfdbfe;border-radius:8px;background:#f8fbff}.ai-proposal ul{margin:0;padding-left:18px;color:#475569;font-size:11px}
.ai-composer{grid-template-columns:minmax(0,1fr) auto;gap:8px;padding:7px;border:1px solid #d9e1ec;border-radius:12px;background:#fff;box-shadow:0 1px 2px rgb(15 23 42 / .04);transition:border-color .16s ease,box-shadow .16s ease}.ai-composer:focus-within{border-color:#93c5fd;box-shadow:0 0 0 3px rgb(59 130 246 / .12)}.ai-composer textarea{min-height:54px;padding:5px 3px;border:0;border-radius:0;background:transparent;outline:0;box-shadow:none;line-height:1.45}.ai-composer textarea:focus{outline:0}.ai-composer textarea::placeholder{color:#94a3b8}.ai-composer button{min-width:58px;min-height:34px;margin-bottom:2px;border:0;border-radius:8px;background:#2563eb;color:#fff;font-weight:700;box-shadow:0 1px 2px rgb(37 99 235 / .25);transition:background .16s ease,transform .16s ease,box-shadow .16s ease}.ai-composer button:hover:not(:disabled){background:#1d4ed8;box-shadow:0 4px 10px rgb(37 99 235 / .24);transform:translateY(-1px)}.ai-composer button:active:not(:disabled){transform:translateY(0);box-shadow:none}.ai-composer button:disabled{opacity:.5;cursor:not-allowed}
.ai-chat-message [data-ai-progress]{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:3px 8px;padding-top:5px;border-top:1px solid #eef2f7;color:#64748b;font-size:10px}.ai-progress-current{font-weight:700;color:#475569}.ai-progress-elapsed{font-variant-numeric:tabular-nums}.ai-chat-message [data-ai-progress] details{grid-column:1/-1}.ai-chat-message [data-ai-progress] summary{cursor:pointer;color:#2563eb;font-weight:600}.ai-chat-message [data-ai-progress] ol{display:grid;gap:5px;margin:6px 0 0;padding-left:18px}.ai-chat-message [data-ai-progress] li{color:#94a3b8}.ai-chat-message [data-ai-progress] li[data-status=active]{color:#1d4ed8}.ai-chat-message [data-ai-progress] li[data-status=error],.ai-chat-message [data-ai-progress] li[data-status=cancelled]{color:#b91c1c}.ai-chat-message [data-ai-progress] li strong,.ai-chat-message [data-ai-progress] li span{display:block}.ai-chat-message [data-ai-progress] li span{margin-top:1px;font-weight:400;color:#64748b}@media(prefers-reduced-motion:reduce){.ai-composer,.ai-composer button{transition:none!important}}
.step-navigator .step-bar-action{transition:border-color .16s ease,background .16s ease,color .16s ease,transform .16s ease}.step-navigator .step-bar-action:hover:not(:disabled){border-color:#bfdbfe;background:#eff6ff;color:#1d4ed8;transform:translateY(-1px)}.step-navigator .step-bar-delete:hover:not(:disabled){color:#b91c1c}
[data-composition-inspector]>.history-row{display:none}
`;
const GUIDE_STYLE = `.guide-behavior{display:grid;gap:8px;border-top:1px solid #eef0f3;padding-top:10px;margin-top:8px}.guide-behavior [data-guide-config],.guide-behavior [data-guide-missing]{display:grid;gap:7px}.guide-behavior .muted{margin:0;overflow-wrap:anywhere}`;
function checklistEditorAdapter(value) {
  return { content: { heading: value.title, body: value.description ?? "" }, builder: value.builder, design: value.design ?? { width: "sm", theme: { background: "#fff", foreground: "#111827", primary: "#2563eb", borderRadius: "md" } }, behavior: { dismissible: false }, targeting: { ...value.targeting, trigger: { type: "page_load" }, frequency: { mode: "once" } }, visualTheme: value.visualTheme, template: value.template };
}
export {
  EditorModeController
};
//# sourceMappingURL=EditorModeController-BWmPxNt9.js.map
