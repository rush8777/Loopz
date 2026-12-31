import { i as isStrictlyExcluded, m as matchesScreenPage, r as resolveHighlightTarget, s as suggestInterfaceLabel, a as readStrictSemantics, b as interfaceNodes, n as navigationTarget, c as safeTargets, d as semanticParent, e as normalizeStaticSemanticLabel, f as describeControl, M as MAX_CANDIDATES, g as isInterfaceCandidate, h as coarsePosition } from "./reader-B88MbmFI.js";
import { g as geoDockMark, d as dockIcon, E as EditorDock, a as dockPanelStyles } from "./EditorDockPanelStyles-uO30sV6T.js";
import { c as clampPosition, p as positionFrame, s as setRect } from "./module-DUAG6hFz.js";
const skip = [
  "[data-movcues-editor]",
  "[data-movcues-geo-agent]",
  "[data-movcues-experience-root]",
  "[data-movcues-private]",
  "[data-movcues-no-capture]",
  "[contenteditable]",
  "input",
  "textarea",
  "select",
  "option",
  "iframe",
  "canvas",
  "video",
  "img",
  "svg",
  "tbody",
  "td",
  "[role=row]",
  "[role=gridcell]",
  "script",
  "style",
  "template"
].join(",");
function renderPreview(labels) {
  const width = window.innerWidth;
  const height = window.innerHeight;
  if (!width || !height) return;
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 800 / width, 600 / height);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const drawing = canvas.getContext("2d");
  if (!drawing) return;
  const context = drawing;
  context.scale(scale, scale);
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  let remaining = 1200;
  function paint(element, depth) {
    if (depth > 40 || remaining-- <= 0 || element.matches(skip) || isStrictlyExcluded(element, true)) return;
    const style = getComputedStyle(element);
    if (style.display === "none" || style.visibility !== "visible" || style.opacity === "0") return;
    const box = element.getBoundingClientRect();
    if (box.width > 0 && box.height > 0 && box.right > 0 && box.bottom > 0 && box.left < width && box.top < height) {
      const { left, top, width: w, height: h } = box;
      const radius = Math.min(parseFloat(style.borderTopLeftRadius) || 0, w / 2, h / 2);
      context.beginPath();
      context.roundRect(left, top, w, h, radius);
      context.fillStyle = style.backgroundColor;
      context.fill();
      if (parseFloat(style.borderTopWidth)) {
        context.strokeStyle = style.borderTopColor;
        context.lineWidth = parseFloat(style.borderTopWidth);
        context.stroke();
      }
      const label = labels.get(element);
      if (label && !element.querySelector("[data-movcues-private],[data-movcues-no-capture],input,textarea,select,[contenteditable]")) {
        context.save();
        context.clip();
        context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        context.fillStyle = style.color;
        context.textBaseline = "middle";
        const offset = parseFloat(style.paddingLeft) || 0;
        context.fillText(label, left + offset, top + h / 2, Math.max(1, w - offset));
        context.restore();
        return;
      }
    }
    for (const child of element.children) {
      if (remaining <= 0) break;
      paint(child, depth + 1);
    }
  }
  paint(document.body, 0);
  const image = canvas.toDataURL("image/jpeg", 0.75);
  if (image.startsWith("data:image/jpeg;base64,") && image.length <= 131094) return image;
}
const scanControls = `
  <div class="dock-group">
    <span class="dock-indicator dock-brand">${geoDockMark}<span class="dock-wide-label">Interface Scan</span></span>
  </div>
  <div class="dock-group dock-modes" role="group" aria-label="Interface scan controls">
    <span data-learning hidden role="status"></span>
    <button type="button" data-scan aria-label="Scan" title="Scan this page">${dockIcon("layers")} Scan</button>
    <button type="button" data-interact aria-pressed="false" aria-label="Interact" title="Interact with the page">${dockIcon("navigate")}<span class="dock-wide-label">Interact</span></button>
  </div>
  <div class="dock-group">
    <button type="button" data-finish data-primary title="Finish and save draft">${dockIcon("check")} Finish</button>
  </div>
  <div class="dock-group">
    <button type="button" data-cancel aria-label="Close Interface Scan" title="Close Interface Scan">${dockIcon("close")}</button>
  </div>`;
const scanReview = `
  <section class="dock-popup scan-review" aria-label="Review interface elements">
    <div class="dock-popup-heading">
      <strong>${geoDockMark} Scanned elements <span class="scan-count" data-count>0</span></strong>
      <button type="button" data-move-panel aria-label="Move review panel" title="Drag or use arrow keys to move">⠿</button>
    </div>
    <div class="dock-pop-body">
      <div class="scan-toolbar">
        <label class="scan-search">
          <svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8.5" cy="8.5" r="5"/><path d="m12 12 4 4"/></svg>
          <input type="search" aria-label="Search elements" placeholder="Search elements" data-search>
        </label>
        <div class="scan-generate"><button type="button" data-generate>${dockIcon("spark")} Generate AI descriptions</button><button type="button" data-cancel-generation hidden>Cancel generation</button></div>
        <p class="muted scan-progress" data-generation-progress role="status" hidden></p>
        <div class="scan-risk" data-risk-legend hidden>Suggested risk
          <span data-risk="low">Low</span><span data-risk="moderate">Moderate</span>
          <span data-risk="high">High</span><span data-risk="critical">Critical</span><span data-risk="unknown">Unknown</span>
        </div>
      </div>
      <div class="scan-selection">
        <button type="button" data-review-all aria-label="Include all named controls">Select all</button>
        <button type="button" data-clear-review>Clear selection</button>
      </div>
      <div class="scan-empty" data-empty>${dockIcon("layers")}<span>No elements scanned</span></div>
      <ol data-list aria-label="Scanned interface elements"></ol>
      <div class="scan-footer">
        <p class="muted" role="status"><strong data-status>Ready</strong> <span data-scan-message>Scan to find controls.</span></p>
        <button type="button" data-save>Save draft</button>
      </div>
    </div>
  </section>`;
const scanDescriptionPanel = `
  <svg class="scan-marks" aria-hidden="true" fill="none"><path data-scan-marks stroke="#7898f2" stroke-opacity=".65"/>
    <path data-risk="low"/><path data-risk="moderate"/><path data-risk="high"/><path data-risk="critical"/><path data-risk="unknown"/>
  </svg>
  <div class="scan-outline" data-scan-outline hidden><span aria-hidden="true"></span></div>
  <dialog class="dock-popup scan-description" aria-labelledby="scan-description-title" aria-describedby="scan-description-state">
    <div class="dock-popup-heading">
      <strong id="scan-description-title" data-description-title></strong>
    </div>
    <div class="dock-pop-body">
      <p class="muted" id="scan-description-state" data-description-state></p>
      <label>Description<textarea data-description-text rows="4" maxlength="360" autofocus></textarea></label>
      <section data-description-goals hidden>
        <small>Suggested search phrases</small>
        <ul></ul>
      </section>
      <p class="muted" data-description-message role="status" hidden></p>
      <div class="row scan-description-actions">
        <button type="button" data-regenerate>Regenerate</button>
        <button type="button" data-close-description>Cancel</button>
        <button type="button" data-save-description data-primary>Save changes</button>
      </div>
    </div>
  </dialog>`;
const scanDescriptionStyles = `
  .dock-popup.scan-review{position:fixed;inset:8px 8px auto auto;width:min(320px,calc(100vw - 16px));height:auto;max-height:min(530px,calc(100dvh - 72px));transform:none;opacity:1;visibility:visible;pointer-events:auto;transition:none;--dock-line:#e3eaf5;gap:0}
  .scan-review .dock-popup-heading{min-height:46px;padding:8px 10px 8px 13px}
  .scan-review .dock-popup-heading strong{font-size:13px;gap:8px;min-width:0}
  .scan-count{padding:2px 7px;border-radius:9px;background:#eef2f7;color:#526480;font-size:11px;font-weight:650;font-variant-numeric:tabular-nums}
  .scan-review .dock-pop-body{display:flex;flex-direction:column;min-height:0;gap:0;padding:0;overflow:auto;flex:1}
  .scan-toolbar{display:grid;gap:8px;padding:12px 12px 9px;flex:none}
  .scan-search{position:relative;display:flex;align-items:center}
  .scan-search svg{position:absolute;left:10px;width:16px;height:16px;color:#687892;pointer-events:none}
  .scan-search input{height:35px;padding:7px 10px 7px 34px;border-radius:8px;background:#f8fafc;font-size:12px;font-weight:400}
  .scan-search input::placeholder{color:#718098}
  .scan-generate{display:flex;align-items:center;gap:6px}
  .scan-generate [data-generate]{display:flex;flex:1;min-width:0;align-items:center;justify-content:center;gap:6px;padding:8px 6px;font-weight:600;border-radius:8px;background:#f1f5ff;border-color:#dce6fb;color:#315b9d}
  .scan-generate [data-generate]:hover:not(:disabled){background:#e7efff}
  .scan-generate svg{width:15px;height:15px;flex:none}
  .scan-progress{padding:7px 9px;border-radius:7px;background:#f7f9fc;font-size:11px;line-height:1.5}
  .scan-selection{display:flex;align-items:center;justify-content:space-between;padding:0 12px 8px;gap:6px;border-bottom:1px solid #edf0f5;flex:none}
  .scan-selection button{padding:4px 6px;border:0;background:transparent;color:#526480;font-weight:600;font-size:11px}
  .scan-selection button:hover:not(:disabled){background:#edf3fe;color:#1d51bc}
  .scan-review [data-move-panel]{cursor:grab;touch-action:none;font-size:18px;color:#526480}
  .scan-review [data-move-panel]:active{cursor:grabbing}
  .scan-review .scan-empty{display:flex;flex-direction:column;justify-content:center;align-items:center;gap:7px;padding:22px 12px;color:#64748b;font-size:12px}
  .scan-empty svg{width:27px;height:27px;color:#9aaac1}
  .scan-review ol{overflow:auto;min-height:0;flex:0 1 auto;align-content:start;gap:5px;padding:8px 10px;scrollbar-width:thin}
  .scan-review ol:not(:has(li:not([hidden]))){display:none}
  .scan-review li{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:8px;padding:9px 10px;border:1px solid #e7ecf3;border-radius:8px;background:#fff}
  .scan-review li:hover{background:#f8faff}
  .scan-review li:has([aria-current=true]){border-color:#7898f2;background:#f5f8ff}
  .scan-item-info{display:grid;gap:3px;min-width:0}
  .scan-item-info [data-edit-description]{padding:0;border:0;background:transparent;color:#17233b;text-align:left;font-size:12px;font-weight:650;line-height:1.4;overflow-wrap:anywhere}
  .scan-item-info [data-edit-description]:hover:not(:disabled){color:#315b9d;text-decoration:underline}
  .scan-item-info small{color:#63748a;font-size:10px;line-height:1.4}
  .scan-item-info .scan-provenance{color:#526480}
  .scan-review .scan-include{display:flex;align-items:center;justify-content:center;width:25px;height:25px;cursor:pointer}
  .scan-include input{margin:0;width:15px!important;height:15px;accent-color:#356cd4;cursor:pointer}
  .scan-footer{display:grid;gap:9px;padding:11px 12px;border-top:1px solid #e7ecf3;flex:none;background:#fff}
  .scan-footer p{font-size:11px;line-height:1.5;color:#617189}
  .scan-footer strong{color:#33445e;font-weight:650}
  .scan-footer [data-save]{width:100%;min-height:34px;border-radius:8px;background:#262b3c;color:#fff;border-color:#262b3c;font-size:12px;font-weight:600}
  .scan-footer [data-save]:hover:not(:disabled){background:#373e52}
  .scan-marks{position:fixed;inset:0;width:100%;height:100%;pointer-events:none}
  [data-risk="low"]{--risk:#07845d}
  [data-risk="moderate"]{--risk:#ba7000}
  [data-risk="high"]{--risk:#dc4828}
  [data-risk="critical"]{--risk:#b32379}
  [data-risk="unknown"]{--risk:#68758a}
  .scan-marks [data-risk]{stroke:var(--risk);stroke-width:2}
  .scan-risk:not([hidden]){display:flex;flex-wrap:wrap;gap:4px 8px;font-size:11px}
  .scan-risk span::before{content:"";display:inline-block;width:8px;height:8px;margin-right:3px;border-radius:50%;background:var(--risk)}
  .scan-outline{position:fixed;pointer-events:none;z-index:1;outline:2px solid #7898f2;outline-offset:2px;border-radius:5px}
  .scan-outline span{position:absolute;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:min(280px,90vw);padding:3px 7px;border-radius:4px;background:#262b3c;color:#fff;font:500 11px/16px system-ui}
  .dock-popup.scan-description{position:fixed;inset:0;margin:auto;width:min(420px,calc(100% - 28px));max-height:calc(100% - 28px);transform:none;opacity:1;visibility:visible;overflow:auto;pointer-events:auto}
  .scan-description::backdrop{background:#10182830}
  .scan-description:not([open]){display:none}
  .dock-popup.scan-description .dock-pop-body{display:grid;gap:10px}
  .scan-description textarea{resize:vertical}
  .scan-description ul{margin:4px 0 0;padding-inline-start:20px}
  .scan-description li{margin:0}
  .scan-description-actions{flex-wrap:wrap;justify-content:flex-end}
  .scan-description-actions [data-regenerate]{margin-inline-end:auto}
  .scan-description-actions [data-primary]{background:#262b3c;color:white;border-color:transparent}
  .scan-description [hidden],.scan-outline[hidden],[data-cancel-generation][hidden]{display:none}
  [data-edit-description]{text-align:start}
`;
const gap = 8;
const dockSpace = 64;
const directions = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0]
};
function moveReviewPanel(panel, handle, signal) {
  let drag;
  let position;
  function limits() {
    return [
      Math.max(gap, innerWidth - panel.offsetWidth - gap),
      Math.max(gap, innerHeight - panel.offsetHeight - dockSpace)
    ];
  }
  function fit(left, top) {
    const [right, bottom] = limits();
    panel.style.inset = `${clampPosition(top, gap, bottom)}px auto auto ${clampPosition(left, gap, right)}px`;
  }
  function move(left, top) {
    const [right, bottom] = limits();
    position = [clampPosition(left, gap, right), clampPosition(top, gap, bottom)];
    fit(...position);
  }
  handle.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    const box = panel.getBoundingClientRect();
    drag = { id: event.pointerId, x: event.clientX - box.left, y: event.clientY - box.top };
    handle.setPointerCapture(event.pointerId);
  }, { signal });
  handle.addEventListener("pointermove", (event) => {
    if ((drag == null ? void 0 : drag.id) === event.pointerId) move(event.clientX - drag.x, event.clientY - drag.y);
  }, { signal });
  handle.addEventListener("lostpointercapture", () => {
    drag = void 0;
  }, { signal });
  handle.addEventListener("keydown", (event) => {
    const delta = directions[event.key];
    if (!delta) return;
    event.preventDefault();
    const box = panel.getBoundingClientRect();
    move(box.left + delta[0] * 24, box.top + delta[1] * 24);
  }, { signal });
  const refit = () => {
    if (position) fit(...position);
  };
  window.addEventListener("resize", refit, { signal });
  if (typeof ResizeObserver !== "undefined") {
    const observer = new ResizeObserver(refit);
    observer.observe(panel);
    signal.addEventListener("abort", () => observer.disconnect(), { once: true });
  }
  return (target) => {
    const box = panel.getBoundingClientRect();
    const covers = (x, y) => x < target.right && x + box.width > target.left && y < target.bottom && y + box.height > target.top;
    if (!covers(box.left, box.top)) return;
    const [right, bottom] = limits();
    for (const [x, y] of [[gap, box.top], [right, box.top], [box.left, gap], [box.left, bottom]]) {
      if (!covers(x, y)) {
        move(x, y);
        return;
      }
    }
  };
}
function scanHighlight(outline, marks, targets, signal, risk) {
  const paths = /* @__PURE__ */ new Map([["", marks]]);
  marks.parentElement.querySelectorAll("[data-risk]").forEach((path) => paths.set(path.dataset.risk, path));
  let current;
  const caption = outline.firstElementChild;
  const frame = positionFrame(() => {
    const visible = targets();
    const selected = current == null ? void 0 : current();
    const outlines = /* @__PURE__ */ new Map();
    outline.hidden = true;
    for (const target of visible) {
      const { left, top, width, height, right, bottom } = target.getBoundingClientRect();
      if (width < 1 || height < 1 || right <= 0 || bottom <= 0 || left >= innerWidth || top >= innerHeight) continue;
      if (target === selected) {
        setRect(outline, left, top, width, height);
        outline.hidden = false;
      } else {
        const key = risk(target) ?? "";
        outlines.set(key, (outlines.get(key) ?? "") + `M${left} ${top}h${width}v${height}h${-width}Z`);
      }
    }
    for (const [key, path] of paths) path.setAttribute("d", outlines.get(key) ?? "");
  });
  for (const event of ["scroll", "resize"]) window.addEventListener(
    event,
    frame.request,
    { capture: true, passive: true, signal }
  );
  signal.addEventListener("abort", frame.cancel);
  return {
    update: frame.request,
    show(target, label = "", scroll = false, resolve) {
      current = resolve ?? (target && (() => target));
      caption.textContent = label;
      if (scroll) target == null ? void 0 : target.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
      frame.request();
    }
  };
}
const suggestionStatus = (kind) => kind === "inferred" ? "AI-inferred · review" : kind === "observed" ? "Interface-based · review" : kind ? "Knowledge-informed · review" : "AI-generated";
const descriptionFailure = (_reason) => "No new suggestion was received. Your current description is still editable.";
class ScanRequestError extends Error {
  constructor(status, message, retryAfter) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}
function scanDescriptionClient(endpoint, access, session) {
  const key = access.pageId && "movcues:pending:" + access.pageId;
  let pending;
  if (key) {
    try {
      const value = JSON.parse(sessionStorage.getItem(key) ?? "null");
      if ((value == null ? void 0 : value.version) === access.version && value.expiresAt === access.expiresAt) pending = value.proof;
    } catch {
    }
  }
  async function request(path, data, signal) {
    const body = JSON.stringify({ version: access.version, ...data });
    if (path === "/draft" && new TextEncoder().encode(body).byteLength > 65536) {
      throw new Error("Save a smaller selection of reviewed controls.");
    }
    const deadline = AbortSignal.timeout(path === "/enrich" ? 2e4 : 8e3);
    const result = await fetch(endpoint + path, {
      method: "POST",
      credentials: "omit",
      headers: { Authorization: `Bearer ${access.token}`, "Content-Type": "application/json" },
      body,
      signal: AbortSignal.any(signal ? [session, signal, deadline] : [session, deadline])
    });
    if (!result.ok) {
      const payload = await result.json().catch(() => ({}));
      const message = result.status === 409 ? "This draft changed. Open a new scan from Knowledge before editing again." : result.status === 404 ? "This scan session is unavailable. Open a new scan from Knowledge." : payload.error === "invalid_interface_pending" ? "This scan?s draft approval expired. Reopen the scanner from Knowledge." : payload.error === "invalid_interface_suggestion" ? "The suggestion could not be verified. Generate it again." : payload.error === "interface_destination" ? "A linked page changed. Rescan to refresh its destination." : result.status === 400 && path === "/descriptions" ? "Check that the description contains only safe product information." : result.status === 400 ? "The scanner could not verify the selected controls. Rescan and try again." : payload.error === "geo_agent_daily_limit" ? "This site has reached its daily AI limit." : result.status === 429 ? "The AI request limit was reached." : "The request did not finish. Try again.";
      const retry = result.status === 429 && payload.error !== "geo_agent_daily_limit" ? Number(result.headers.get("Retry-After")) || 60 : 0;
      throw new ScanRequestError(result.status, message, retry);
    }
    return result.json();
  }
  function rememberPending(proof) {
    pending = proof;
    if (key) {
      try {
        sessionStorage.setItem(key, JSON.stringify({ version: access.version, expiresAt: access.expiresAt, proof }));
      } catch {
      }
    }
  }
  return {
    async savePreview(image) {
      await request("/preview", { image: image.split(",")[1] });
    },
    async stage(elements, publish = false, complete = false) {
      const result = await request("/draft", { elements, pending, ...publish && { publish, complete } });
      access.version = result.version;
      rememberPending(result.pending);
      return result;
    },
    async enrich(ids, signal, waiting, regenerate = false) {
      for (; ; ) {
        try {
          return await request(
            "/enrich",
            { ids, ...regenerate && { regenerate: true } },
            signal
          );
        } catch (error) {
          if (!(error instanceof ScanRequestError) || !error.retryAfter || Date.now() + error.retryAfter * 1e3 >= Date.parse(access.expiresAt)) throw error;
          waiting(error.retryAfter);
          await new Promise((resolve, reject) => {
            const abort = () => {
              clearTimeout(timer);
              reject(signal.reason);
            };
            const timer = window.setTimeout(() => {
              signal.removeEventListener("abort", abort);
              resolve();
            }, error.retryAfter * 1e3);
            signal.addEventListener("abort", abort, { once: true });
            if (signal.aborted) abort();
          });
        }
      }
    },
    async save(changes) {
      const result = await request("/descriptions", { changes, pending });
      access.version = result.version;
      rememberPending(result.pending);
      return result.elements;
    }
  };
}
const noLabels = /* @__PURE__ */ new Set();
const category = (role) => ["navigation", "link", "tab", "menu", "menuitem"].includes(role) ? "Navigation" : ["form", "textbox", "combobox", "radio", "checkbox"].includes(role) ? "Forms" : role === "table" ? "Data displays" : ["heading", "note"].includes(role) ? "Content" : "Controls";
const scanner = {
  async start(apiBase, token, siteId) {
    if (window !== window.top) return null;
    const endpoint = `${apiBase}/public/interface-editor`;
    const key = "movcues:scan:" + siteId;
    const resumed = token.startsWith("isc_resume_");
    const session = resumed ? token.slice("isc_resume_".length) : void 0;
    const exchanged = session ? null : await fetch(endpoint + "/exchange", {
      method: "POST",
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
      signal: AbortSignal.timeout(8e3)
    });
    if (exchanged && !exchanged.ok) return null;
    const access = exchanged ? await exchanged.json() : void 0;
    if (session || (access == null ? void 0 : access.continuous)) {
      if (!siteId) return null;
      return learn(endpoint, key, siteId, session ?? access.token, access == null ? void 0 : access.patterns);
    }
    return access ? mount(endpoint, access) : null;
  }
};
async function learn(endpoint, key, siteId, token, patterns) {
  const session = new AbortController();
  const headers = { Authorization: "Bearer " + token, "Content-Type": "application/json" };
  const request = (action, body) => fetch(endpoint + action, {
    method: "POST",
    credentials: "omit",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8e3)
  });
  let current = null;
  let path = "";
  let retry = 0;
  const pages = /* @__PURE__ */ new Map();
  const cacheKey = key + ":pages";
  const patternKey = key + ":routes";
  try {
    if (patterns) {
      sessionStorage.setItem(patternKey, JSON.stringify(patterns));
      sessionStorage.removeItem(cacheKey);
    } else patterns = JSON.parse(sessionStorage.getItem(patternKey) ?? "[]");
    const stored = JSON.parse(sessionStorage.getItem(cacheKey) ?? "[]");
    for (const [id, count] of stored) pages.set(id, count);
    sessionStorage.setItem(key, "isc_resume_" + token);
  } catch {
  }
  const stop = (closeTab = false) => {
    if (session.signal.aborted) return;
    session.abort();
    current == null ? void 0 : current.destroy();
    try {
      sessionStorage.removeItem(key);
      sessionStorage.removeItem(cacheKey);
      sessionStorage.removeItem(patternKey);
      for (const id of pages.keys()) sessionStorage.removeItem("movcues:pending:" + id);
    } catch {
    }
    void request("/stop", {}).catch(() => {
    }).finally(() => {
      if (closeTab) window.close();
    });
  };
  const learning = { stop, finish: () => stop(true) };
  async function navigate(save = false) {
    if (session.signal.aborted || !save && (path === location.pathname || retry > Date.now())) return;
    current == null ? void 0 : current.destroy();
    current = null;
    path = location.pathname;
    const route = path;
    const matching = (patterns ?? []).filter((pattern) => matchesScreenPage(pattern, route));
    if (matching.length > 1 || !matching.length && !/^\/(?:[a-z][a-z-]{0,29}(?:\/[a-z][a-z-]{0,29})*)?\/?$/i.test(route)) return;
    const heading = document.querySelector("h1");
    const name = heading && !isStrictlyExcluded(heading, true) ? suggestInterfaceLabel(heading) : void 0;
    try {
      const response = await request("/resume", {
        siteId,
        path: matching[0] ?? route,
        name: matching.length ? void 0 : name,
        ...save && { save: true }
      });
      if (response.status === 404) {
        stop();
        return;
      }
      if (!response.ok) {
        if (response.status >= 500 || response.status === 429) {
          path = "";
          retry = Date.now() + 5e3;
        }
        return;
      }
      const access = await response.json();
      if (session.signal.aborted || route !== location.pathname) return;
      if (access.newPage) {
        const dock = new EditorDock();
        dock.mount(dockPanelStyles, scanControls, "");
        const notice = dock.root.querySelector("[data-learning]");
        notice.hidden = false;
        notice.textContent = "Save " + (name || route) + " as a new page?";
        const saveButton = dock.root.querySelector("[data-scan]");
        saveButton.textContent = "Save page";
        saveButton.setAttribute("aria-label", "Save page");
        saveButton.title = "Save and scan this page";
        const skip2 = dock.root.querySelector("[data-interact]");
        skip2.textContent = "Skip";
        skip2.setAttribute("aria-label", "Skip");
        skip2.title = "Continue browsing without saving";
        dock.root.querySelector("[data-finish]").hidden = true;
        dock.root.querySelector("[data-cancel]").hidden = true;
        saveButton.onclick = () => {
          if (route === location.pathname) void navigate(true);
        };
        skip2.onclick = () => {
          notice.textContent = "Page skipped";
          saveButton.hidden = skip2.hidden = true;
          const finish = dock.root.querySelector("[data-finish]");
          finish.hidden = false;
          finish.onclick = learning.finish;
        };
        dock.root.querySelector("[data-cancel]").onclick = () => stop();
        current = dock;
      } else {
        pages.set(access.pageId, 0);
        try {
          sessionStorage.setItem(cacheKey, JSON.stringify([...pages]));
        } catch {
        }
        current = mount(endpoint, access, learning);
      }
    } catch {
      path = "";
      retry = Date.now() + 5e3;
    }
  }
  await navigate();
  if (session.signal.aborted) return null;
  const timer = window.setInterval(() => void navigate(), 350);
  session.signal.addEventListener("abort", () => clearInterval(timer));
  return { destroy: () => stop() };
}
function mount(endpoint, access, learning) {
  if (!matchesScreenPage(access.route, location.pathname)) return null;
  const controller = new AbortController();
  const client = scanDescriptionClient(endpoint, access, controller.signal);
  const destinationRoutes = new Set(access.destinationRoutes);
  const savedControls = new Map((access.elements ?? []).map((element) => [element.id, element]));
  const path = location.pathname;
  const dock = new EditorDock();
  const candidates = /* @__PURE__ */ new Map();
  let scheduled;
  let traversal;
  const valid = () => !controller.signal.aborted && path === location.pathname && Date.parse(access.expiresAt) > Date.now();
  function stopDiscovery() {
    window.clearTimeout(scheduled);
    window.clearTimeout(traversal);
    scheduled = traversal = void 0;
  }
  function destroy(animate = false) {
    stopDiscovery();
    window.clearInterval(expiry);
    controller.abort();
    generation == null ? void 0 : generation.abort();
    candidates.clear();
    dock.destroy(animate);
  }
  dock.mount(dockPanelStyles + scanDescriptionStyles, scanControls, scanReview + scanDescriptionPanel);
  dock.setMode("scan");
  const root = dock.root;
  const find = (selector) => root.querySelector(selector);
  const list = find("[data-list]");
  const dialog = find("dialog");
  const editText = find("[data-description-text]");
  const regenerateButton = find("[data-regenerate]");
  const confirmEdit = find("[data-save-description]");
  const generateButton = find("[data-generate]");
  const cancelGeneration = find("[data-cancel-generation]");
  const progress = find("[data-generation-progress]");
  const panel = find(".scan-review");
  root.append(find(".scan-marks"), find("[data-scan-outline]"), panel, dialog);
  const reveal = moveReviewPanel(panel, find("[data-move-panel]"), controller.signal);
  let editing;
  let hovered;
  let interacting = false;
  const live = /* @__PURE__ */ new Map();
  const highlight = scanHighlight(
    find("[data-scan-outline]"),
    root.querySelector("[data-scan-marks]"),
    visibleTargets,
    controller.signal,
    (target) => {
      var _a, _b;
      return (_b = (_a = live.get(target)) == null ? void 0 : _a.saved) == null ? void 0 : _b.suggestedRisk;
    }
  );
  const geometry = new MutationObserver(highlight.update);
  geometry.observe(document.body, { subtree: true, childList: true, attributes: true });
  controller.signal.addEventListener("abort", () => geometry.disconnect());
  let generation;
  const expiry = window.setInterval(() => {
    if (Date.parse(access.expiresAt) <= Date.now() && learning) learning.stop();
    else if (!valid()) destroy();
  }, 500);
  const interactButton = find("[data-interact]");
  const saveButton = find("[data-save]");
  if (access.autoApprove) saveButton.textContent = "Save scan";
  const finishButton = find("[data-finish]");
  let picking = false;
  let saving = false;
  const search = find("[data-search]");
  function filter() {
    const query = search.value.trim().toLowerCase();
    let visible = 0;
    for (const record of candidates.values()) {
      record.item.hidden = ![record.name, record.description, record.facts.role].join(" ").toLowerCase().includes(query);
      if (!record.item.hidden) visible++;
    }
    const empty = find("[data-empty]");
    empty.hidden = visible > 0;
    empty.querySelector("span").textContent = candidates.size ? "No matching elements" : "No elements scanned";
  }
  search.addEventListener("input", filter, { signal: controller.signal });
  function setMode(mode) {
    stopDiscovery();
    picking = mode === "review";
    interacting = mode === "interact";
    interactButton.setAttribute("aria-pressed", String(mode === "interact"));
    dock.setMode(mode);
    highlight.show();
  }
  function status(label, message) {
    find("[data-status]").textContent = label;
    find("[data-scan-message]").textContent = message;
  }
  function inspect(element) {
    const facts = readStrictSemantics(element, noLabels, true);
    if (!facts) return null;
    const name = suggestInterfaceLabel(element);
    if (name && /\b(?:ignore (?:all |any )?(?:previous |prior )?instructions|system prompt|reveal private)\b/i.test(name)) return null;
    return { facts, name };
  }
  function add(element) {
    const observed = inspect(element);
    if (!observed) return;
    const previous = candidates.get(element);
    if (previous && previous.name === observed.name && previous.facts.role === observed.facts.role) return;
    if (previous) {
      previous.item.remove();
      candidates.delete(element);
    }
    const { facts, name } = observed;
    const destination = navigationTarget(element, destinationRoutes);
    const selectors = safeTargets(element, destination);
    const replaced = selectors.length ? [...candidates].find(([node, record2]) => !node.isConnected && record2.name === name && record2.facts.role === facts.role && record2.selectors.some((selector) => selectors.includes(selector))) : void 0;
    if (replaced) {
      replaced[1].item.remove();
      candidates.delete(replaced[0]);
    }
    if (candidates.size >= MAX_CANDIDATES) return;
    const item = document.createElement("li");
    const include = document.createElement("label");
    include.className = "scan-include";
    const reviewed = document.createElement("input");
    reviewed.type = "checkbox";
    reviewed.checked = (replaced == null ? void 0 : replaced[1].reviewed.checked) ?? false;
    reviewed.setAttribute("aria-label", "Include reviewed " + (name ?? facts.role));
    include.title = "Include " + (name ?? facts.role);
    include.append(reviewed);
    const edit = document.createElement("button");
    edit.type = "button";
    edit.dataset.editDescription = "";
    edit.textContent = name ?? facts.role;
    edit.setAttribute("aria-label", "Edit description for " + (name ?? facts.role));
    const detailStatus = document.createElement("small");
    const detail = document.createElement("small");
    detailStatus.className = "scan-provenance";
    const region = coarsePosition(element);
    const sameRole = [...savedControls.values()].filter((saved2) => saved2.role === facts.role);
    const sameLocator = sameRole.filter((saved2) => saved2.selectors.some((selector) => selectors.includes(selector)));
    const sameLabel = sameRole.filter((saved2) => (!selectors.length || !saved2.selectors.length) && saved2.label.toLowerCase() === (name == null ? void 0 : name.toLowerCase()) && saved2.container === facts.container);
    const matches = sameLocator.length ? sameLocator : sameLabel;
    const saved = matches.length === 1 && matches[0].label === name ? matches[0] : void 0;
    if (access.autoApprove && !replaced) reviewed.checked = (saved == null ? void 0 : saved.readable) ?? !saved;
    const record = {
      facts,
      name,
      item,
      reviewed,
      edit,
      saved,
      description: (saved == null ? void 0 : saved.description) ?? "",
      selectors,
      region,
      destination,
      detail,
      detailStatus
    };
    candidates.set(element, record);
    const info = document.createElement("div");
    info.className = "scan-item-info";
    info.append(edit, detail, detailStatus);
    item.append(info, include);
    updateDescriptionRow(record);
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
    for (const [element, record] of candidates) {
      const { facts, name, detail, reviewed } = record;
      if (element.isConnected && !isStrictlyExcluded(element, true)) {
        record.destination = navigationTarget(element, destinationRoutes);
        record.selectors = safeTargets(element, record.destination);
        record.parent = semanticParent(element, observed);
      }
      const ambiguous = (byName.get(nameKey(record)) ?? 0) > 1 && !record.selectors.length;
      record.identifiable = !!name && !ambiguous && !isStrictlyExcluded(element, true, false);
      reviewed.disabled = !record.identifiable;
      if (reviewed.disabled) reviewed.checked = false;
      record.edit.disabled = !record.identifiable;
      detail.textContent = ambiguous ? "Duplicate label · add a unique target and rescan" : !name ? "Add an accessible label and rescan" : facts.role;
    }
    find("[data-count]").textContent = String(candidates.size);
    filter();
    highlight.update();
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
        refresh();
        done();
      } else traversal = window.setTimeout(step, 0);
    };
    step();
  }
  const describeStatus = (record) => {
    var _a, _b;
    return ((_a = record.saved) == null ? void 0 : _a.goals) ? suggestionStatus(record.saved.provenance) : ((_b = record.saved) == null ? void 0 : _b.manuallyEdited) ? "Manually edited" : "Needs review";
  };
  function updateDescriptionRow(record) {
    var _a;
    const risk = (_a = record.saved) == null ? void 0 : _a.suggestedRisk;
    record.detailStatus.textContent = describeStatus(record) + (risk ? " · Risk: " + risk : "");
    if (risk) find("[data-risk-legend]").hidden = false;
    record.detailStatus.title = record.failure ?? "";
  }
  function remember(record, saved) {
    savedControls.set(saved.id, saved);
    record.saved = saved;
    record.failure = void 0;
    record.description = saved.description;
    updateDescriptionRow(record);
    highlight.update();
  }
  function visibleTargets() {
    var _a;
    live.clear();
    if (!picking && find("[data-risk-legend]").hidden) return live.keys();
    for (const [element, record] of candidates) {
      if (!record.identifiable || !record.name || !picking && !((_a = record.saved) == null ? void 0 : _a.suggestedRisk)) continue;
      const current = inspect(element);
      const target = (current == null ? void 0 : current.name) === record.name && (current == null ? void 0 : current.facts.role) === record.facts.role ? element : !element.isConnected && record.selectors.length ? resolveHighlightTarget({
        label: record.name,
        role: record.facts.role,
        selectors: record.selectors,
        container: record.facts.container,
        destination: record.destination
      }, controller.signal, () => false) : null;
      if (target) live.set(target, record);
    }
    return live.keys();
  }
  function emphasize(target, record, scroll = false) {
    hovered = record;
    highlight.show(target, record == null ? void 0 : record.name, scroll, record && (() => {
      for (const [node, candidate] of live) if (candidate === record) return node;
    }));
    if (scroll && target) reveal(target.getBoundingClientRect());
  }
  function progressMessage(message) {
    progress.hidden = false;
    progress.textContent = message;
  }
  function editorMessage(message) {
    const info = find("[data-description-message]");
    info.hidden = !message;
    info.textContent = message;
  }
  function renderEditor(record, suggestion) {
    var _a, _b;
    editText.value = (suggestion == null ? void 0 : suggestion.description) ?? record.description;
    find("[data-description-state]").textContent = record.facts.role + " · " + (suggestion ? suggestionStatus((_a = suggestion.semantic.evidence) == null ? void 0 : _a.kind) : describeStatus(record));
    const phrases = find("[data-description-goals]");
    const goals = (suggestion == null ? void 0 : suggestion.semantic.goals) ?? ((_b = record.saved) == null ? void 0 : _b.goals) ?? [];
    phrases.hidden = !goals.length;
    phrases.querySelector("ul").replaceChildren(...goals.map((text) => {
      const item = document.createElement("li");
      item.textContent = text;
      return item;
    }));
  }
  function openDescription(element, record) {
    if (saving || generation || !record.identifiable || dialog.open) return;
    setMode("review");
    editing = { element, record };
    find("[data-description-title]").textContent = record.name ?? record.facts.role;
    renderEditor(record);
    editorMessage(record.failure ?? "");
    record.edit.setAttribute("aria-current", "true");
    emphasize(element, record, true);
    dialog.showModal();
  }
  dialog.addEventListener("cancel", (event) => {
    if (saving && !(editing == null ? void 0 : editing.task)) event.preventDefault();
  });
  dialog.addEventListener("close", () => {
    var _a;
    const closed = editing;
    (_a = closed == null ? void 0 : closed.task) == null ? void 0 : _a.abort();
    editing = void 0;
    closed == null ? void 0 : closed.record.edit.removeAttribute("aria-current");
    if (valid()) closed == null ? void 0 : closed.record.edit.focus({ preventScroll: true });
    emphasize();
  });
  function busy(active) {
    saving = active;
    saveButton.disabled = finishButton.disabled = generateButton.disabled = active;
    regenerateButton.disabled = confirmEdit.disabled = editText.disabled = active;
  }
  async function stage(selection, signal, publish = false) {
    var _a, _b;
    const entries = [...selection];
    const elements = entries.map(([element, record]) => {
      var _a2, _b2, _c;
      const { facts, name, selectors, region, destination, parent } = record;
      const label = normalizeStaticSemanticLabel(name);
      const current = inspect(element);
      if (!label || label !== name || current && current.name !== name || isStrictlyExcluded(element, true, false) || element.isConnected && !current && !isStrictlyExcluded(element, true)) {
        throw new Error("Scan again to review controls with changed or unsafe names.");
      }
      let ancestor = parent;
      const visited = /* @__PURE__ */ new Set([element]);
      while (ancestor && !selection.has(ancestor) && !((_a2 = candidates.get(ancestor)) == null ? void 0 : _a2.saved) && !visited.has(ancestor)) {
        visited.add(ancestor);
        ancestor = (_b2 = candidates.get(ancestor)) == null ? void 0 : _b2.parent;
      }
      const parentLabel = ancestor && !visited.has(ancestor) ? (_c = candidates.get(ancestor)) == null ? void 0 : _c.name : void 0;
      return {
        label,
        role: facts.role,
        category: category(facts.role),
        container: facts.container,
        description: describeControl(facts.role, label),
        selectors,
        region,
        destination,
        ...parentLabel && { parentLabel }
      };
    });
    const matches = [];
    const differences = { overflow: 0, ambiguous: 0 };
    let automatic = publish;
    const encoder = new TextEncoder();
    const sizes = elements.map((element) => encoder.encode(JSON.stringify(element)).length + 1);
    for (let start = 0; start < elements.length; ) {
      signal == null ? void 0 : signal.throwIfAborted();
      let end = start;
      let bytes = 0;
      while (end < elements.length && bytes + sizes[end] <= 55e3) bytes += sizes[end++];
      const response = await client.stage(elements.slice(start, end), publish, publish && start === 0 && end === elements.length && candidates.size < MAX_CANDIDATES && selection.size === [...candidates.values()].filter((record) => !record.reviewed.disabled).length);
      automatic = automatic && !!response.automatic;
      differences.overflow += ((_a = response.differences) == null ? void 0 : _a.overflow) ?? 0;
      differences.ambiguous += ((_b = response.differences) == null ? void 0 : _b.ambiguous) ?? 0;
      for (const match of response.matches ?? []) {
        const index = match.index + start;
        remember(entries[index][1], match.element);
        matches.push({ index, element: match.element });
      }
      start = end;
    }
    return { differences, matches, automatic };
  }
  async function enrichStaged(selection, staged, task, progress2 = { saved: 0 }, regenerate = false) {
    var _a, _b;
    const ids = /* @__PURE__ */ new Map();
    const records = [...selection.values()];
    for (const { index, element } of staged.matches) {
      if (element.manuallyEdited) continue;
      if (element.needsDescription || regenerate && element.provenance) {
        ids.set(element.id, records[index]);
      }
    }
    let saved = 0, processed = selection.size - staged.matches.length, uncertain = processed, interfaceBased = 0;
    const keys = [...ids.keys()];
    for (let offset = 0; offset < keys.length; offset += 8) {
      task.throwIfAborted();
      progressMessage(`Generating descriptions · ${processed} of ${keys.length + selection.size - staged.matches.length}`);
      const result = await client.enrich(keys.slice(offset, offset + 8), task, (seconds) => progressMessage(`Rate limited. Resuming in up to ${seconds} seconds…`), regenerate);
      task.throwIfAborted();
      for (const id of result.uncertain) {
        const record = ids.get(id);
        if (record) {
          record.failure = descriptionFailure((_b = (_a = result.diagnostics) == null ? void 0 : _a.find((item) => item.id === id)) == null ? void 0 : _b.reason);
          updateDescriptionRow(record);
        }
      }
      if (result.suggestions.length) {
        const updates = await client.save(result.suggestions.map(({ id, description, semantic, proof }) => ({ id, description, ai: { semantic, proof } })));
        for (const element of updates) {
          const record = ids.get(element.id);
          if (record) remember(record, element);
        }
        saved += updates.length;
        progress2.saved = saved;
        interfaceBased += updates.filter((element) => element.provenance === "observed").length;
      }
      uncertain += result.uncertain.length;
      processed += result.suggestions.length + result.uncertain.length;
    }
    return { saved, uncertain, interfaceBased };
  }
  function changed(record) {
    const saved = record.saved;
    if (!saved) return true;
    const parent = record.parent && candidates.get(record.parent);
    const parentLabel = parent && (parent.reviewed.checked || parent.saved) ? parent.name : void 0;
    return saved.label !== record.name || saved.role !== record.facts.role || saved.container !== record.facts.container || saved.destination !== record.destination || saved.parentLabel !== parentLabel || JSON.stringify(saved.selectors) !== JSON.stringify(record.selectors);
  }
  let lastFingerprint = "";
  async function saveDraft() {
    if (saving) return false;
    refresh();
    const fingerprint = learning ? JSON.stringify([...candidates.values()].filter((record) => record.reviewed.checked).map((record) => {
      var _a;
      return [
        record.facts.role,
        record.name,
        record.facts.container,
        record.selectors,
        record.destination,
        record.parent && ((_a = candidates.get(record.parent)) == null ? void 0 : _a.name)
      ];
    })) : "";
    if (learning && !picking && fingerprint === lastFingerprint) return true;
    const selection = new Map([...candidates].filter(([, record]) => record.reviewed.checked && (!learning || picking || changed(record))));
    if (learning && !selection.size) {
      lastFingerprint = fingerprint;
      status("Up to date", "No interface changes.");
      return true;
    }
    if (!selection.size) {
      setMode("review");
      status("Review labels", "Select reviewed controls with stable names before saving.");
      return false;
    }
    busy(true);
    emphasize();
    status("Saving…", "Saving the reviewed elements to the draft.");
    const task = generation = new AbortController();
    try {
      const staged = await stage(selection, task.signal, access.autoApprove);
      if (valid() && !task.signal.aborted) {
        try {
          const labels = /* @__PURE__ */ new Map();
          for (const [element, record] of candidates) {
            if (record.saved && (record.reviewed.checked || record.saved.readable)) {
              labels.set(element, record.saved.label);
            }
          }
          const image = renderPreview(labels);
          if (image) await client.savePreview(image);
        } catch {
          if (valid()) status("Draft saved", "The page preview could not be updated.");
          return false;
        }
      }
      if (learning) {
        lastFingerprint = fingerprint;
      }
      const { differences, automatic } = staged;
      const exceptions = staged.matches.filter(({ element }) => !element.readable).length;
      status(automatic ? "Scan saved" : "Draft saved", differences.overflow || differences.ambiguous ? `Draft saved. ${differences.overflow} exceeded the catalog limit and ${differences.ambiguous} had ambiguous identities. Review in Knowledge.` : automatic ? `Eligible controls saved.${exceptions ? ` ${exceptions} require review.` : ""} Review exceptions in Knowledge.` : "Draft saved. Approve it in Knowledge.");
      return true;
    } catch (error) {
      status(task.signal.aborted ? "Draft saved" : "Save failed", task.signal.aborted ? "Generation cancelled. Staged descriptions remain in the draft." : error instanceof Error ? error.message : "Reopen the scanner to try again.");
    } finally {
      generation = void 0;
      cancelGeneration.hidden = true;
      busy(false);
    }
  }
  async function generate() {
    if (saving) return;
    refresh();
    const checked = [...candidates].some(([, record]) => record.reviewed.checked);
    const selection = new Map([...candidates].filter(([, record]) => {
      var _a;
      return !record.reviewed.disabled && (!checked || record.reviewed.checked) && !((_a = record.saved) == null ? void 0 : _a.manuallyEdited) && (!record.saved || record.saved.needsDescription || checked && !!record.saved.provenance);
    }));
    if (!selection.size) {
      progressMessage(checked ? "Manual descriptions are preserved. Select an AI description to regenerate it." : "Select previously generated controls to refresh their descriptions.");
      return;
    }
    emphasize();
    busy(true);
    const task = generation = new AbortController();
    cancelGeneration.hidden = false;
    cancelGeneration.disabled = false;
    progressMessage("Preparing controls in the draft…");
    const progress2 = { saved: 0 };
    try {
      const staged = await stage(selection, task.signal);
      const { saved, uncertain, interfaceBased } = await enrichStaged(selection, staged, task.signal, progress2, checked);
      progressMessage(`${saved} descriptions saved to draft${interfaceBased ? ` · ${interfaceBased} interface-based` : ""}${uncertain ? ` · ${uncertain} unavailable` : ""}. ${access.autoApprove ? "Save the scan to approve eligible controls." : "Review and approve in Knowledge."}`);
    } catch (error) {
      progressMessage(task.signal.aborted ? `Generation cancelled. ${progress2.saved} descriptions saved to draft.` : `${progress2.saved} descriptions saved. ${error instanceof Error ? error.message : "Generation could not finish."}`);
    } finally {
      generation = void 0;
      cancelGeneration.hidden = true;
      busy(false);
    }
  }
  async function changeDescription(regenerate) {
    var _a, _b, _c, _d;
    const selected = editing;
    if (saving || !selected) return;
    const { element, record } = selected;
    if (!record.identifiable || isStrictlyExcluded(element, true, false)) return;
    const description = editText.value.normalize("NFKC").replace(/\s+/g, " ").trim();
    const activePreview = ((_a = selected.preview) == null ? void 0 : _a.description) === description ? selected.preview : void 0;
    if (!regenerate && record.saved && description === record.description && !activePreview) {
      dialog.close();
      return;
    }
    busy(true);
    editorMessage(regenerate ? "Generating a description suggestion…" : "Saving to draft…");
    const close = find("[data-close-description]");
    close.disabled = !regenerate;
    const task = selected.task = regenerate ? new AbortController() : void 0;
    try {
      const result = !record.saved ? await stage(/* @__PURE__ */ new Map([[element, record]])) : void 0;
      if (result && !((_b = result.matches) == null ? void 0 : _b.length) || !record.saved) throw new Error("This control has no unique draft identity.");
      if (task) {
        task.signal.throwIfAborted();
        const enriched = await client.enrich([record.saved.id], task.signal, (seconds) => editorMessage(`Rate limited. Resuming in up to ${seconds} seconds…`), true);
        task.signal.throwIfAborted();
        const suggestion = enriched.suggestions[0];
        selected.preview = suggestion ?? activePreview;
        if (suggestion) renderEditor(record, suggestion);
        record.failure = suggestion ? void 0 : descriptionFailure((_d = (_c = enriched.diagnostics) == null ? void 0 : _c.find((item) => item.id === record.saved.id)) == null ? void 0 : _d.reason);
        updateDescriptionRow(record);
        editorMessage(suggestion ? "Preview ready. Save changes to keep it in the draft." : record.failure);
      } else {
        const [saved] = await client.save([{
          id: record.saved.id,
          description,
          ai: activePreview && { semantic: activePreview.semantic, proof: activePreview.proof }
        }]);
        remember(record, saved);
        filter();
        progressMessage("Description saved to draft. Approve changes in Knowledge.");
        dialog.close();
      }
    } catch (error) {
      if (!(task == null ? void 0 : task.signal.aborted)) editorMessage(error instanceof Error ? error.message : "The change could not finish.");
    } finally {
      selected.task = void 0;
      close.disabled = false;
      busy(false);
    }
  }
  root.addEventListener("click", (event) => {
    var _a, _b;
    if (!(event.target instanceof Element)) return;
    const action = event.target.closest("button");
    if (!action) return;
    if (action.matches("[data-cancel]")) {
      if (learning) learning.stop();
      else destroy(true);
      return;
    }
    if (action.matches("[data-finish]")) {
      if (saving || !valid()) return;
      const needsSave = !learning || picking && [...candidates.values()].some((record) => record.reviewed.checked);
      const finish = () => {
        if (!valid()) return;
        if (learning) learning.finish();
        else {
          destroy();
          window.close();
        }
      };
      if (needsSave) void saveDraft().then((saved) => {
        if (saved) finish();
      });
      else if (find("[data-status]").textContent !== "Save failed") finish();
      return;
    }
    if (action.matches("[data-cancel-generation]")) {
      cancelGeneration.disabled = true;
      generation == null ? void 0 : generation.abort();
      return;
    }
    if (action.matches("[data-close-description]")) {
      (_a = editing == null ? void 0 : editing.task) == null ? void 0 : _a.abort();
      dialog.close();
      return;
    }
    if (saving) return;
    if (!valid()) {
      status("Scan expired", "This scan expired or the route changed.");
      return;
    }
    if (action.matches("[data-edit-description]")) {
      visibleTargets();
      for (const [original, record] of candidates) if (record.edit === action) {
        const target = ((_b = [...live].find(([, candidate]) => candidate === record)) == null ? void 0 : _b[0]) ?? original;
        openDescription(target, record);
        break;
      }
    } else if (action.matches("[data-generate]")) {
      void generate();
    } else if (action.matches("[data-regenerate],[data-save-description]")) {
      void changeDescription(action.matches("[data-regenerate]"));
    } else if (action.matches("[data-scan]")) {
      setMode("scan");
      status("Scanning…", "Finding controls on this page.");
      discover(() => {
        setMode("review");
        status(`${candidates.size} found`, `${candidates.size} elements found.`);
      });
    } else if (action.matches("[data-interact]")) {
      if (interactButton.getAttribute("aria-pressed") === "true") {
        setMode("review");
        return;
      }
      setMode("interact");
      status("Interacting", "Open a menu or dialog to discover more controls.");
      if (learning) schedule();
      else discover(() => {
      });
    } else if (action.matches("[data-review-all],[data-clear-review]")) {
      const include = action.matches("[data-review-all]");
      for (const record of candidates.values()) record.reviewed.checked = include && !record.reviewed.disabled;
    } else if (action.matches("[data-save]")) {
      void saveDraft();
    }
  }, { signal: controller.signal });
  function panelHover(event) {
    if (editing || !picking) return;
    const row = event.target.closest("li");
    for (const [target, record] of live) if (record.item === row) {
      if (hovered !== record) emphasize(target, record);
      return;
    }
    emphasize();
  }
  list.addEventListener("pointerover", panelHover);
  list.addEventListener("pointerleave", () => {
    if (!editing) emphasize();
  });
  function websiteTarget(event) {
    return event.composedPath().find((node) => node instanceof Element && live.has(node));
  }
  const select = (event) => {
    var _a;
    if (editing || !valid() || event.composedPath().includes(dock.host)) return;
    if (!learning && interacting && (event.type === "click" || event.type === "keydown")) {
      window.clearTimeout(scheduled);
      scheduled = window.setTimeout(() => discover(() => {
      }), 120);
    }
    if (!picking) return;
    if (event instanceof KeyboardEvent && !["Enter", " "].includes(event.key)) return;
    const target = websiteTarget(event);
    if (!target) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type === "click" || event.type === "keydown") {
      const record = live.get(target);
      if (((_a = inspect(target)) == null ? void 0 : _a.name) === record.name) openDescription(target, record);
    }
  };
  window.addEventListener("pointerover", (event) => {
    if (!picking || editing || event.composedPath().includes(dock.host)) return;
    const target = websiteTarget(event);
    const record = target && live.get(target);
    if (hovered !== record) emphasize(target, record);
  }, { capture: true, passive: true, signal: controller.signal });
  for (const type of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "keydown", "auxclick", "contextmenu"]) {
    window.addEventListener(type, select, { capture: true, signal: controller.signal });
  }
  function schedule() {
    if (!learning || !interacting || !valid()) return;
    window.clearTimeout(scheduled);
    scheduled = window.setTimeout(() => {
      if (saving || editing) {
        schedule();
        return;
      }
      for (const [node, record] of candidates) {
        if (!node.isConnected || !inspect(node)) {
          record.item.remove();
          candidates.delete(node);
        }
      }
      discover(() => {
        var _a;
        if (!valid() || !interacting) return;
        for (const [element, record] of candidates) {
          record.reviewed.checked = element.isConnected && !!record.identifiable && !!((_a = inspect(element)) == null ? void 0 : _a.name);
        }
        void saveDraft();
      });
    }, 350);
  }
  if (learning) {
    find("[data-cancel]").hidden = true;
    setMode("interact");
    const observer = new MutationObserver((records) => {
      if (records.some((record) => !dock.host.contains(record.target) && !(record.target instanceof Element && record.target.closest("[data-movcues-editor]")))) schedule();
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "aria-expanded", "aria-hidden", "open", "class", "id", "name", "href", "role", "aria-label"] });
    controller.signal.addEventListener("abort", () => observer.disconnect());
    schedule();
  }
  return { destroy };
}
export {
  scanner
};
//# sourceMappingURL=scan-D7bCzpfT.js.map
