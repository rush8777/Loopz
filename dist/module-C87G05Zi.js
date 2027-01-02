const currentScriptElement = typeof document !== "undefined" && document.currentScript instanceof HTMLScriptElement ? document.currentScript : null;
const currentScriptUrl = (currentScriptElement == null ? void 0 : currentScriptElement.src) ?? null;
const pendingLoads = /* @__PURE__ */ new Map();
function deriveSiblingBundleUrl(scriptUrl, bundle) {
  if (!scriptUrl) return null;
  try {
    const url = new URL(scriptUrl, typeof location === "undefined" ? void 0 : location.href);
    const parts = url.pathname.split("/");
    const file = parts[parts.length - 1] ?? "";
    const experienceSibling = bundle === "geo-agent" && /^sdk-experiences(?:\.min)?\.js$/.test(file);
    const geoSibling = bundle === "interface" && /^sdk-geo-agent(?:\.min)?\.js$/.test(file);
    const readable = file === "sdk.js" || file === "sdk-experiences.js" || file === "sdk-geo-agent.js";
    if (!experienceSibling && !geoSibling && file !== "sdk.js" && file !== "sdk.min.js" && file !== "v1.js" && file !== "v1.min.js") {
      return null;
    }
    parts[parts.length - 1] = `sdk-${bundle}${readable ? "" : ".min"}.js`;
    url.pathname = parts.join("/");
    return url.href;
  } catch {
    return null;
  }
}
function sdkBundleUrl(bundle, overrideUrl) {
  return overrideUrl || deriveSiblingBundleUrl(currentScriptUrl, bundle);
}
function loadSdkBundle(url, globalCheck, label, options) {
  const available = globalCheck();
  if (available) return Promise.resolve(available);
  if (!url || typeof document === "undefined") return Promise.resolve(null);
  const existingPromise = pendingLoads.get(url);
  if (existingPromise) return existingPromise;
  const promise = new Promise((resolve) => {
    const selector = `script[data-movcues-bundle-url="${escapeAttribute(url)}"]`;
    const existing = document.querySelector(selector);
    const script = existing ?? document.createElement("script");
    let settled = false;
    const timer = options ? setTimeout(() => finish(null), options.timeoutMs) : void 0;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      script.removeEventListener("load", onLoad);
      script.removeEventListener("error", onError);
      if (!value) {
        script.remove();
        pendingLoads.delete(url);
      }
      resolve(value);
    };
    const onLoad = () => finish(globalCheck() ?? null);
    const onError = () => {
      console.warn(`[Analytics] failed to load ${label} bundle from ${url}`);
      finish(null);
    };
    script.addEventListener("load", onLoad, { once: true });
    script.addEventListener("error", onError, { once: true });
    if (!existing) {
      script.src = url;
      script.async = true;
      script.dataset.movcuesBundleUrl = url;
      (document.head ?? document.documentElement).appendChild(script);
    }
  });
  pendingLoads.set(url, promise);
  return promise;
}
function escapeAttribute(value) {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") return CSS.escape(value);
  return value.replace(/["\\]/g, "\\$&");
}
class EventBus {
  constructor() {
    this.listeners = /* @__PURE__ */ new Map();
  }
  on(topic, fn) {
    if (!this.listeners.has(topic)) this.listeners.set(topic, /* @__PURE__ */ new Set());
    this.listeners.get(topic).add(fn);
    return () => this.off(topic, fn);
  }
  off(topic, fn) {
    var _a;
    (_a = this.listeners.get(topic)) == null ? void 0 : _a.delete(fn);
  }
  emit(topic, payload) {
    const set = this.listeners.get(topic);
    if (!set) return;
    for (const fn of set) {
      try {
        fn(payload);
      } catch (err) {
        console.error("[Analytics] listener error", err);
      }
    }
  }
  clear() {
    this.listeners.clear();
  }
}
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
class PrivacyFilter {
  constructor() {
    this.detector = new SensitiveElementDetector();
  }
  shouldCapture(el) {
    if (!el) return true;
    if (this.detector.isWithinPrivateSubtree(el)) return false;
    if (this.detector.isSensitiveFormElement(el)) return false;
    return true;
  }
  /** Convenience for coordinate-only events (move/scroll) that touch an element under the pointer. */
  shouldCaptureAtPoint(x, y) {
    const el = document.elementFromPoint(x, y);
    return this.shouldCapture(el);
  }
}
const MAX_LABEL_LENGTH = 60;
const OVERRIDE_ATTR = "data-movcues-name";
const detector = new SensitiveElementDetector();
function clean(text) {
  if (!text) return void 0;
  const trimmed = text.replace(/\s+/g, " ").trim();
  if (!trimmed) return void 0;
  return trimmed.length > MAX_LABEL_LENGTH ? `${trimmed.slice(0, MAX_LABEL_LENGTH - 1)}…` : trimmed;
}
function computeElementLabel(el) {
  const override = clean(el.getAttribute(OVERRIDE_ATTR));
  if (override) return override;
  const ariaLabel = clean(el.getAttribute("aria-label"));
  if (ariaLabel) return ariaLabel;
  const labelledBy = el.getAttribute("aria-labelledby");
  if (labelledBy) {
    const labelText = labelledBy.split(/\s+/).map((id) => {
      var _a;
      return (_a = document.getElementById(id)) == null ? void 0 : _a.textContent;
    }).filter(Boolean).join(" ");
    const cleaned = clean(labelText);
    if (cleaned) return cleaned;
  }
  if (!detector.isWithinPrivateSubtree(el)) {
    const text = clean(el.textContent);
    if (text) return text;
  }
  const alt = clean(el.getAttribute("alt"));
  if (alt) return alt;
  const title = clean(el.getAttribute("title"));
  if (title) return title;
  const placeholder = clean(el.getAttribute("placeholder"));
  if (placeholder) return placeholder;
  return semanticFallback(el);
}
function semanticFallback(el) {
  const tag = el.tagName.toLowerCase();
  const role = el.getAttribute("role");
  if (tag === "button" || role === "button") {
    return el.getAttribute("type") === "submit" ? "Submit button" : "Button";
  }
  if (tag === "a" || role === "link") return "Link";
  if (tag === "input") {
    const type = (el.getAttribute("type") || "text").toLowerCase();
    return `${type.charAt(0).toUpperCase()}${type.slice(1)} field`;
  }
  if (tag === "select") return "Dropdown";
  if (tag === "textarea") return "Text field";
  return tag.charAt(0).toUpperCase() + tag.slice(1);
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
const STABLE_DATA_ATTRS = ["data-testid", "data-test", "data-qa", "data-cy", "data-analytics-id"];
const SEMANTIC_ATTRS = ["role", "aria-label", "name", "type", "href"];
const DYNAMIC_CLASS_PATTERN = /^(css-|sc-|jsx-|_|[a-z0-9]{6,}$)/i;
const TAILWIND_UTILITY_PATTERN = /^(-?(m|p)[trblxy]?-|w-|h-|min-|max-|inset-|top-|right-|bottom-|left-|z-|order-|col-|row-|gap-|space-|grid-|flex-\d|flex$|inline-flex$|inline-block$|inline$|block$|hidden$|table|items-|justify-|content-|self-|place-|text-|font-|leading-|tracking-|whitespace-|break-|truncate$|bg-|from-|via-|to-|border|divide-|rounded|shadow|opacity-|blur-|brightness-|contrast-|grayscale|invert|saturate|sepia|backdrop-|transition|duration-|ease-|delay-|animate-|cursor-|select-|resize-|scroll-|snap-|touch-|pointer-events-|will-change-|appearance-|outline-|ring-|overflow-|overscroll-|absolute$|relative$|fixed$|sticky$|static$|visible$|invisible$|float-|clear-|isolate$|object-|aspect-|columns-|underline$|line-through$|no-underline$|uppercase$|lowercase$|capitalize$|normal-case$|italic$|not-italic$|antialiased$)/;
const TAILWIND_VARIANT_PREFIX_PATTERN = /^(sm|md|lg|xl|2xl|hover|focus|active|disabled|dark|group-hover|focus-visible|first|last|odd|even):/;
function isTailwindUtilityClass(cls) {
  const unescaped = cls.replace(/\\/g, "");
  return TAILWIND_UTILITY_PATTERN.test(unescaped) || TAILWIND_VARIANT_PREFIX_PATTERN.test(unescaped);
}
function isStableClass(cls) {
  if (!cls) return false;
  if (DYNAMIC_CLASS_PATTERN.test(cls)) return false;
  if (/^\d/.test(cls)) return false;
  if (isTailwindUtilityClass(cls)) return false;
  return true;
}
const UUID_SEGMENT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NUMERIC_SEGMENT = /^\d+$/;
const PREFIXED_HEX_ID_SEGMENT = /^[a-z]{1,12}_[0-9a-f]{6,}$/i;
const BARE_HEX_ID_SEGMENT = /^[0-9a-f]{12,}$/i;
function canonicalizePathSegment(segment) {
  if (UUID_SEGMENT.test(segment) || NUMERIC_SEGMENT.test(segment) || PREFIXED_HEX_ID_SEGMENT.test(segment) || BARE_HEX_ID_SEGMENT.test(segment)) {
    return ":id";
  }
  return segment;
}
const SAFE_FRAGMENT_ID = /^[a-z][a-z0-9_.:-]{0,99}$/i;
const SAFE_HASH_ROUTE = /^\/[a-z0-9_./:-]{0,199}$/i;
function canonicalizePath(path) {
  return path.split("/").map((segment) => segment ? canonicalizePathSegment(segment) : segment).join("/");
}
function canonicalizeHref(href) {
  if (href.startsWith("#/")) {
    const hashPath = href.slice(1).split("?")[0].split("#")[0];
    return SAFE_HASH_ROUTE.test(hashPath) ? `#${canonicalizePath(hashPath)}` : null;
  }
  if (href.startsWith("#")) {
    const fragment = href.slice(1);
    return SAFE_FRAGMENT_ID.test(fragment) ? `#${fragment}` : null;
  }
  const path = href.split("?")[0].split("#")[0];
  return path ? canonicalizePath(path) : null;
}
class SelectorGenerator {
  generate(el) {
    const id = el.getAttribute("id");
    if (id && this.isUniqueId(id)) {
      return `${el.tagName.toLowerCase()}#${cssEscape(id)}`;
    }
    for (const attr of STABLE_DATA_ATTRS) {
      const value = el.getAttribute(attr);
      if (value) {
        return `${el.tagName.toLowerCase()}[${attr}="${cssEscape(value)}"]`;
      }
    }
    for (const attr of SEMANTIC_ATTRS) {
      const rawValue = el.getAttribute(attr);
      if (!rawValue) continue;
      const value = attr === "href" ? canonicalizeHref(rawValue) : rawValue;
      if (!value) continue;
      if (value.length < 100) {
        return `${el.tagName.toLowerCase()}[${attr}="${cssEscape(value)}"]`;
      }
    }
    const classes = this.getClassList(el).filter(isStableClass);
    if (classes.length > 0) {
      return `${el.tagName.toLowerCase()}.${classes.map(cssEscape).join(".")}`;
    }
    return this.limitedStructuralPath(el);
  }
  describe(el) {
    const classes = this.getClassList(el);
    return {
      tagName: el.tagName.toLowerCase(),
      id: el.getAttribute("id") || void 0,
      classes: classes.length ? classes : void 0,
      selector: this.generate(el),
      label: computeElementLabel(el),
      role: computeElementRole(el)
    };
  }
  getClassList(el) {
    const raw = el.getAttribute("class");
    if (!raw) return [];
    return raw.split(/\s+/).filter(Boolean).slice(0, 5);
  }
  isUniqueId(id) {
    try {
      return document.querySelectorAll(`#${cssEscape(id)}`).length === 1;
    } catch {
      return false;
    }
  }
  limitedStructuralPath(el, maxDepth = 3) {
    const parts = [];
    let node = el;
    let depth = 0;
    while (node && node !== document.body && depth < maxDepth) {
      const tag = node.tagName.toLowerCase();
      const parent = node.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter((c) => c.tagName === node.tagName);
        const idx = siblings.indexOf(node) + 1;
        parts.unshift(siblings.length > 1 ? `${tag}:nth-of-type(${idx})` : tag);
      } else {
        parts.unshift(tag);
      }
      node = parent;
      depth++;
    }
    return parts.join(" > ") || el.tagName.toLowerCase();
  }
}
function cssEscape(value) {
  if (typeof CSS !== "undefined" && CSS.escape) return CSS.escape(value);
  return value.replace(/[^a-zA-Z0-9_-]/g, "\\$&");
}
const INTERACTIVE_TAGS = /* @__PURE__ */ new Set(["BUTTON", "A", "INPUT", "SELECT", "TEXTAREA", "SUMMARY", "LABEL"]);
function closestInteractive(el, maxDepth = 8) {
  let node = el;
  let depth = 0;
  while (node && node !== document.body && depth < maxDepth) {
    if (INTERACTIVE_TAGS.has(node.tagName) || node.getAttribute("role") === "button" || node.getAttribute("role") === "link" || node.hasAttribute("onclick") || node.hasAttribute("tabindex") || node.hasAttribute("data-action")) {
      return node;
    }
    node = node.parentElement;
    depth++;
  }
  return null;
}
function distance(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}
function clamp$2(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
class ClickCollector {
  constructor(bus, privacy) {
    this.bus = bus;
    this.privacy = privacy;
    this.selectorGenerator = new SelectorGenerator();
    this.handler = (e) => this.onClick(e);
    this.running = false;
  }
  start() {
    if (this.running) return;
    this.running = true;
    document.addEventListener("click", this.handler, { capture: true, passive: true });
  }
  stop() {
    if (!this.running) return;
    this.running = false;
    document.removeEventListener("click", this.handler, { capture: true });
  }
  onClick(e) {
    const rawTarget = e.target;
    if (!rawTarget || rawTarget.nodeType !== 1) return;
    if (!this.privacy.shouldCapture(rawTarget)) return;
    const interactiveEl = closestInteractive(rawTarget);
    const target = interactiveEl || rawTarget;
    const payload = {
      coordinates: {
        clientX: e.clientX,
        clientY: e.clientY,
        pageX: e.pageX,
        pageY: e.pageY,
        documentX: e.clientX + window.scrollX,
        documentY: e.clientY + window.scrollY
      },
      viewport: { width: window.innerWidth, height: window.innerHeight },
      scroll: { x: window.scrollX, y: window.scrollY },
      element: this.selectorGenerator.describe(target),
      interactive: interactiveEl !== null,
      pointerType: e.pointerType || void 0
    };
    this.bus.emit("click", payload);
    this.bus.emit("click:raw", { x: e.clientX, y: e.clientY, documentX: payload.coordinates.documentX, documentY: payload.coordinates.documentY, target, timestamp: Date.now() });
  }
}
class ScrollCollector {
  constructor(bus, config) {
    this.bus = bus;
    this.config = config;
    this.ticking = false;
    this.lastScrollTop = 0;
    this.maxScrollPercent = 0;
    this.firedMilestones = /* @__PURE__ */ new Set();
    this.handler = () => this.requestSample();
    this.running = false;
  }
  start() {
    if (this.running) return;
    this.running = true;
    this.reset();
    window.addEventListener("scroll", this.handler, { passive: true });
  }
  stop() {
    if (!this.running) return;
    this.running = false;
    window.removeEventListener("scroll", this.handler);
  }
  /** Called by the engine on SPA route changes: scroll milestones reset per page view. */
  reset() {
    this.lastScrollTop = window.scrollY;
    this.maxScrollPercent = 0;
    this.firedMilestones.clear();
  }
  requestSample() {
    if (this.ticking) return;
    this.ticking = true;
    requestAnimationFrame(() => {
      this.sample();
      this.ticking = false;
    });
  }
  sample() {
    const doc = document.documentElement;
    const documentHeight = Math.max(doc.scrollHeight, doc.clientHeight);
    const viewportHeight = window.innerHeight;
    const scrollTop = window.scrollY;
    const scrollable = Math.max(documentHeight - viewportHeight, 1);
    const scrollPercent = clamp$2(Math.round(scrollTop / scrollable * 100), 0, 100);
    const direction = scrollTop >= this.lastScrollTop ? "down" : "up";
    this.lastScrollTop = scrollTop;
    if (scrollPercent > this.maxScrollPercent) {
      this.maxScrollPercent = scrollPercent;
    }
    const payload = {
      scrollPercent,
      maxScrollPercent: this.maxScrollPercent,
      scrollTop,
      documentHeight,
      viewportHeight,
      direction
    };
    this.bus.emit("scroll", payload);
    this.checkMilestones(payload);
  }
  checkMilestones(payload) {
    for (const milestone of this.config.milestones) {
      if (this.maxScrollPercent >= milestone && !this.firedMilestones.has(milestone)) {
        this.firedMilestones.add(milestone);
        this.bus.emit("scroll:milestone", {
          ...payload,
          milestone
        });
      }
    }
  }
}
class RageClickDetector {
  constructor(bus, config) {
    this.bus = bus;
    this.config = config;
    this.cluster = [];
    this.selectorGenerator = new SelectorGenerator();
    this.lastEmittedClusterEnd = 0;
    this.unsubscribe = null;
  }
  start() {
    if (this.unsubscribe) return;
    this.unsubscribe = this.bus.on("click:raw", (c) => this.onClick(c));
  }
  stop() {
    var _a;
    (_a = this.unsubscribe) == null ? void 0 : _a.call(this);
    this.unsubscribe = null;
    this.cluster = [];
  }
  onClick(click) {
    if (this.cluster.length > 0) {
      const first = this.cluster[0];
      const withinTime = click.timestamp - first.timestamp <= this.config.timeWindowMs;
      const withinSpace = distance(first.x, first.y, click.x, click.y) <= this.config.radiusPx;
      if (!withinTime || !withinSpace) {
        this.evaluateAndReset();
      }
    }
    this.cluster.push(click);
    if (this.cluster.length >= this.config.minClicks) {
      this.emitRageCluster();
    }
  }
  emitRageCluster() {
    if (this.cluster.length === 0) return;
    const first = this.cluster[0];
    const last = this.cluster[this.cluster.length - 1];
    if (first.timestamp <= this.lastEmittedClusterEnd) return;
    const durationMs = last.timestamp - first.timestamp;
    const payload = {
      coordinates: { x: first.x, y: first.y, documentX: first.documentX, documentY: first.documentY },
      clickCount: this.cluster.length,
      durationMs,
      targetSelector: this.selectorGenerator.generate(last.target)
    };
    this.bus.emit("rage_click", payload);
    this.lastEmittedClusterEnd = last.timestamp;
  }
  evaluateAndReset() {
    this.cluster = [];
  }
}
function normalizeStep(step) {
  if (typeof step === "string") return { kind: "page", matcher: step };
  if ("path" in step) return { kind: "page", matcher: step.path };
  return { kind: "event", matcher: step.event };
}
function matchesPath(pattern, path) {
  if (pattern.endsWith("/*")) {
    return path.startsWith(pattern.slice(0, -1));
  }
  return pattern === path;
}
class FunnelTracker {
  constructor(bus) {
    this.bus = bus;
    this.funnels = /* @__PURE__ */ new Map();
    this.progress = /* @__PURE__ */ new Map();
  }
  define(name, steps) {
    const kind = normalizeStep(steps[0]).kind;
    this.funnels.set(name, { name, steps, kind });
    this.progress.set(name, { name, currentStepIndex: -1 });
  }
  /** Called on every page view (initial load + SPA route change). */
  onPageView(path) {
    for (const funnel of this.funnels.values()) {
      if (funnel.kind !== "page") continue;
      this.tryAdvance(funnel, path);
    }
  }
  /** Called on every analytics.event() call. */
  onCustomEvent(eventName) {
    for (const funnel of this.funnels.values()) {
      if (funnel.kind !== "event") continue;
      this.tryAdvance(funnel, eventName);
    }
  }
  tryAdvance(funnel, value) {
    const progress = this.progress.get(funnel.name);
    if (progress.completedAt) return;
    const nextIndex = progress.currentStepIndex + 1;
    if (nextIndex >= funnel.steps.length) return;
    const nextStep = normalizeStep(funnel.steps[nextIndex]);
    const isMatch = nextStep.kind === "page" ? matchesPath(nextStep.matcher, value) : nextStep.matcher === value;
    if (!isMatch) return;
    progress.currentStepIndex = nextIndex;
    if (nextIndex === 0) progress.startedAt = Date.now();
    const completed = nextIndex === funnel.steps.length - 1;
    if (completed) progress.completedAt = Date.now();
    const payload = {
      funnelName: funnel.name,
      stepIndex: nextIndex,
      stepLabel: nextStep.matcher,
      status: completed ? "funnel_completed" : "step_completed"
    };
    this.bus.emit("funnel", payload);
  }
  /** Returns a snapshot of all funnel progress, useful for debugging. */
  getProgress() {
    return [...this.progress.values()];
  }
}
class AutoCaptureEngine {
  constructor(config) {
    this.config = config;
    this.bus = new EventBus();
    this.privacy = new PrivacyFilter();
    this.started = false;
    this.click = new ClickCollector(this.bus, this.privacy);
    this.scroll = new ScrollCollector(this.bus, config.scroll);
    this.rageClick = new RageClickDetector(this.bus, config.rageClick);
    this.funnel = new FunnelTracker(this.bus);
  }
  start() {
    if (this.started) return;
    this.started = true;
    const ac = this.config.autocapture;
    if (ac.click) this.click.start();
    if (ac.scroll) this.scroll.start();
    if (ac.rageClick && ac.click) this.rageClick.start();
  }
  stop() {
    if (!this.started) return;
    this.started = false;
    this.click.stop();
    this.scroll.stop();
    this.rageClick.stop();
  }
  onRouteChange(path) {
    this.scroll.reset();
    this.funnel.onPageView(path);
  }
  isRunning() {
    return this.started;
  }
}
function generateId(prefix) {
  const rand = randomHex(16);
  const time = Date.now().toString(36);
  const id = `${time}-${rand}`;
  return prefix ? `${prefix}_${id}` : id;
}
function randomHex(length) {
  let out = "";
  const cryptoObj = typeof crypto !== "undefined" ? crypto : void 0;
  if (cryptoObj && "getRandomValues" in cryptoObj) {
    const arr = new Uint8Array(length / 2);
    cryptoObj.getRandomValues(arr);
    for (const byte of arr) out += byte.toString(16).padStart(2, "0");
  } else {
    for (let i = 0; i < length; i++) out += Math.floor(Math.random() * 16).toString(16);
  }
  return out;
}
function now() {
  return Date.now();
}
class SafeStorage {
  constructor(area) {
    this.area = area;
  }
  get store() {
    try {
      const s = window[this.area];
      const testKey = "__analytics_test__";
      s.setItem(testKey, "1");
      s.removeItem(testKey);
      return s;
    } catch {
      return null;
    }
  }
  get(key) {
    var _a;
    try {
      return ((_a = this.store) == null ? void 0 : _a.getItem(key)) ?? null;
    } catch {
      return null;
    }
  }
  set(key, value) {
    var _a;
    try {
      (_a = this.store) == null ? void 0 : _a.setItem(key, value);
    } catch {
    }
  }
  remove(key) {
    var _a;
    try {
      (_a = this.store) == null ? void 0 : _a.removeItem(key);
    } catch {
    }
  }
}
const localStore = new SafeStorage("localStorage");
const sessionStore = new SafeStorage("sessionStorage");
const ANON_ID_KEY = "__aa_anon_id__";
const SESSION_ID_KEY = "__aa_session_id__";
const SESSION_LAST_ACTIVE_KEY = "__aa_session_last_active__";
class SessionManager {
  constructor(inactivityMs = 30 * 60 * 1e3) {
    this.inactivityMs = inactivityMs;
    this.anonymousId = this.loadOrCreateAnonymousId();
    const restored = this.loadOrCreateSessionId();
    this.sessionId = restored.id;
    this.lastActivity = restored.lastActive;
    this.sessionJustStarted = restored.isNew;
    this.pageViewId = generateId("pv");
  }
  loadOrCreateAnonymousId() {
    let id = localStore.get(ANON_ID_KEY);
    if (!id) {
      id = generateId("anon");
      localStore.set(ANON_ID_KEY, id);
    }
    return id;
  }
  loadOrCreateSessionId() {
    const existingId = sessionStore.get(SESSION_ID_KEY);
    const existingLastActive = Number(sessionStore.get(SESSION_LAST_ACTIVE_KEY) || 0);
    const fresh = now();
    if (existingId && fresh - existingLastActive < this.inactivityMs) {
      sessionStore.set(SESSION_LAST_ACTIVE_KEY, String(fresh));
      return { id: existingId, lastActive: fresh, isNew: false };
    }
    const id = generateId("sess");
    sessionStore.set(SESSION_ID_KEY, id);
    sessionStore.set(SESSION_LAST_ACTIVE_KEY, String(fresh));
    return { id, lastActive: fresh, isNew: true };
  }
  /** Call on any behavioral event to keep the session alive and rotate if expired. */
  touch() {
    const t = now();
    if (t - this.lastActivity >= this.inactivityMs) {
      this.sessionId = generateId("sess");
      sessionStore.set(SESSION_ID_KEY, this.sessionId);
      this.sessionJustStarted = true;
    }
    this.lastActivity = t;
    sessionStore.set(SESSION_LAST_ACTIVE_KEY, String(t));
  }
  /**
   * Reads and clears the "a new session just began" flag - call once
   * per touch() to decide whether to emit a session_start event before
   * the event that triggered the touch (see Analytics.enqueueEvent).
   * Idempotent: calling it again before the next rotation returns false.
   */
  consumeSessionStarted() {
    const started = this.sessionJustStarted;
    this.sessionJustStarted = false;
    return started;
  }
  /** Call on SPA route changes to start a new page view context. */
  newPageView() {
    this.pageViewId = generateId("pv");
  }
  getAnonymousId() {
    return this.anonymousId;
  }
  getSessionId() {
    return this.sessionId;
  }
  getPageViewId() {
    return this.pageViewId;
  }
  /** Allow identify() to bind a known user id to the anonymous id (kept locally only). */
  identify(userId) {
    const previous = this.getIdentifiedUserId();
    if (previous && previous !== userId) this.reset();
    localStore.set(ANON_ID_KEY, this.anonymousId);
    sessionStore.set("__aa_identified_user__", userId);
  }
  /** Start a fresh visitor/session after logout or an account switch. */
  reset() {
    this.anonymousId = generateId("anon");
    this.sessionId = generateId("sess");
    this.pageViewId = generateId("pv");
    this.lastActivity = now();
    this.sessionJustStarted = true;
    localStore.set(ANON_ID_KEY, this.anonymousId);
    sessionStore.set(SESSION_ID_KEY, this.sessionId);
    sessionStore.set(SESSION_LAST_ACTIVE_KEY, String(this.lastActivity));
    sessionStore.remove("__aa_identified_user__");
  }
  getIdentifiedUserId() {
    return sessionStore.get("__aa_identified_user__");
  }
}
class EventQueue {
  constructor(options) {
    this.events = [];
    this.maxQueueSize = options.maxQueueSize;
  }
  push(event) {
    if (this.events.length >= this.maxQueueSize) {
      this.dropToMakeRoom();
    }
    this.events.push(event);
  }
  dropToMakeRoom() {
    const lowPriorityIndex = this.events.findIndex((event) => event.type === "scroll");
    if (lowPriorityIndex !== -1) {
      this.events.splice(lowPriorityIndex, 1);
    } else {
      this.events.shift();
    }
  }
  size() {
    return this.events.length;
  }
  isEmpty() {
    return this.events.length === 0;
  }
  /** Remove and return up to `count` events (oldest first) without deleting the rest. */
  takeBatch(count) {
    return this.events.splice(0, count);
  }
  /** Return all events currently queued without removing them. */
  peekAll() {
    return [...this.events];
  }
  drainAll() {
    const all = this.events;
    this.events = [];
    return all;
  }
  /** Put events back at the front of the queue (used when a send fails and should be retried). */
  requeueFront(events) {
    this.events = [...events, ...this.events].slice(-this.maxQueueSize);
  }
  clear() {
    this.events = [];
  }
}
function toBackendElement(descriptor) {
  return {
    selector: descriptor.selector,
    ...descriptor.label && { label: descriptor.label },
    ...descriptor.role && { role: descriptor.role }
  };
}
function mapToBackendEvent(event) {
  const viewportWidth = event.page.viewportWidth > 0 ? event.page.viewportWidth : void 0;
  const viewportHeight = event.page.viewportHeight > 0 ? event.page.viewportHeight : void 0;
  const pageContext = {
    path: event.page.path,
    ...event.page.documentWidth > 0 && { documentWidth: event.page.documentWidth },
    ...event.page.documentHeight > 0 && { documentHeight: event.page.documentHeight }
  };
  switch (event.type) {
    case "page_view":
      return {
        type: "page_view",
        timestamp: event.timestamp,
        anonymousId: event.anonymousId,
        eventId: event.eventId,
        pageViewId: event.pageViewId,
        ...pageContext
      };
    case "click": {
      const p = event.payload;
      const x = Math.max(0, Math.min(2e4, Math.floor(p.coordinates.clientX)));
      const y = Math.max(0, Math.min(2e5, Math.floor(p.coordinates.clientY)));
      return {
        type: "click",
        timestamp: event.timestamp,
        anonymousId: event.anonymousId,
        eventId: event.eventId,
        pageViewId: event.pageViewId,
        ...pageContext,
        element: toBackendElement(p.element),
        x,
        y,
        documentX: Math.max(0, Math.min(2e4, Math.floor(p.coordinates.documentX ?? p.coordinates.pageX))),
        documentY: Math.max(0, Math.min(2e5, Math.floor(p.coordinates.documentY ?? p.coordinates.pageY))),
        ...viewportWidth !== void 0 && { viewportWidth },
        ...viewportHeight !== void 0 && { viewportHeight }
      };
    }
    case "scroll": {
      const p = event.payload;
      const scrollPercent = Math.max(0, Math.min(100, Math.round(p.scrollPercent)));
      return {
        type: "scroll",
        timestamp: event.timestamp,
        anonymousId: event.anonymousId,
        eventId: event.eventId,
        pageViewId: event.pageViewId,
        ...pageContext,
        scrollPercent,
        ...viewportWidth !== void 0 && { viewportWidth },
        ...viewportHeight !== void 0 && { viewportHeight }
      };
    }
    case "rage_click": {
      const p = event.payload;
      const x = Math.max(0, Math.min(2e4, Math.floor(p.coordinates.x)));
      const y = Math.max(0, Math.min(2e5, Math.floor(p.coordinates.y)));
      return {
        type: "rage_click",
        timestamp: event.timestamp,
        anonymousId: event.anonymousId,
        eventId: event.eventId,
        pageViewId: event.pageViewId,
        ...pageContext,
        ...p.targetSelector && { element: { selector: p.targetSelector } },
        x,
        y,
        documentX: Math.max(0, Math.min(2e4, Math.floor(p.coordinates.documentX ?? x))),
        documentY: Math.max(0, Math.min(2e5, Math.floor(p.coordinates.documentY ?? y))),
        rageClickCount: p.clickCount,
        durationMs: p.durationMs,
        ...viewportWidth !== void 0 && { viewportWidth },
        ...viewportHeight !== void 0 && { viewportHeight }
      };
    }
    case "identify": {
      const p = event.payload;
      return {
        type: "identify",
        timestamp: event.timestamp,
        anonymousId: event.anonymousId,
        eventId: event.eventId,
        pageViewId: event.pageViewId,
        externalUserId: p.userId,
        ...p.traits !== void 0 && { traits: p.traits }
      };
    }
    case "session_start": {
      const p = event.payload;
      return {
        type: "session_start",
        timestamp: event.timestamp,
        anonymousId: event.anonymousId,
        eventId: event.eventId,
        pageViewId: event.pageViewId,
        ...p.browserName !== void 0 && { browserName: p.browserName },
        ...p.browserVersion !== void 0 && { browserVersion: p.browserVersion },
        ...p.osName !== void 0 && { osName: p.osName },
        ...p.osVersion !== void 0 && { osVersion: p.osVersion },
        ...p.deviceType !== void 0 && { deviceType: p.deviceType },
        ...p.language !== void 0 && { language: p.language },
        ...p.timezone !== void 0 && { timezone: p.timezone },
        ...p.screenWidth !== void 0 && { screenWidth: p.screenWidth },
        ...p.screenHeight !== void 0 && { screenHeight: p.screenHeight },
        ...p.referrer !== void 0 && { referrer: p.referrer }
      };
    }
    case "custom": {
      const p = event.payload;
      return {
        type: "custom",
        timestamp: event.timestamp,
        anonymousId: event.anonymousId,
        eventId: event.eventId,
        pageViewId: event.pageViewId,
        name: p.name,
        ...p.properties !== void 0 && { properties: p.properties }
      };
    }
    default:
      return null;
  }
}
function groupBySessionId(events) {
  const groups = /* @__PURE__ */ new Map();
  for (const event of events) {
    const list = groups.get(event.sessionId);
    if (list) list.push(event);
    else groups.set(event.sessionId, [event]);
  }
  return groups;
}
class Transport {
  constructor(apiBase, siteId) {
    this.apiBase = apiBase;
    this.siteId = siteId;
  }
  setEndpoint(apiBase) {
    this.apiBase = apiBase;
  }
  eventsUrl() {
    return `${this.apiBase}/public/sites/${this.siteId}/events`;
  }
  /** Best-effort async send used during normal operation. */
  async send(events) {
    if (!this.apiBase || events.length === 0) return { ok: true, retryable: false };
    const acknowledgedEventIds = [];
    let ok = true;
    let retryable = false;
    for (const [sessionId, group] of mapEventsBySession(events)) {
      const result = await this.postJson(this.eventsUrl(), { sessionId, events: group });
      ok = result.ok && ok;
      retryable = result.retryable || retryable;
      if (result.ok) acknowledgedEventIds.push(...group.map((event) => event.eventId));
    }
    return { ok, retryable, ...!ok && acknowledgedEventIds.length ? { acknowledgedEventIds } : {} };
  }
  async postJson(url, body) {
    const payload = JSON.stringify(body);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: payload.length < 6e4,
        // keepalive has payload size limits in most browsers
        credentials: "omit"
      });
      if (res.ok) return { ok: true, retryable: false };
      const text = await res.text().catch(() => "<unreadable body>");
      console.error(`[Transport] ${res.status} ${res.statusText} from ${url}`, {
        responseBody: text,
        requestBody: body
      });
      const retryable = res.status === 429 || res.status >= 500;
      return { ok: false, retryable };
    } catch (err) {
      console.error(`[Transport] network error posting to ${url}`, err);
      return { ok: false, retryable: true };
    }
  }
  /** Unload-safe fire-and-forget send. No retry possible after this. */
  sendBeacon(events) {
    if (!this.apiBase || events.length === 0) return true;
    let allOk = true;
    for (const [sessionId, group] of mapEventsBySession(events)) {
      allOk = this.beaconOrFallback(this.eventsUrl(), { sessionId, events: group }) && allOk;
    }
    return allOk;
  }
  beaconOrFallback(url, body) {
    const payload = JSON.stringify(body);
    try {
      if (typeof navigator !== "undefined" && "sendBeacon" in navigator) {
        const blob = new Blob([payload], { type: "application/json" });
        if (navigator.sendBeacon(url, blob)) return true;
      }
    } catch {
    }
    try {
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
        credentials: "omit"
      }).catch(() => void 0);
      return true;
    } catch {
      return false;
    }
  }
}
function mapEventsBySession(events) {
  const groups = /* @__PURE__ */ new Map();
  for (const [sessionId, eventsInSession] of groupBySessionId(events)) {
    const mapped = eventsInSession.map(mapToBackendEvent).filter((event) => event !== null);
    if (mapped.length) groups.set(sessionId, mapped);
  }
  return groups;
}
class Batcher {
  constructor(queue, transport, config, log = () => void 0, onDelivered = () => void 0) {
    this.queue = queue;
    this.transport = transport;
    this.config = config;
    this.log = log;
    this.onDelivered = onDelivered;
    this.timer = null;
    this.retryCount = 0;
    this.flushing = false;
    this.flushPromise = null;
    this.stopped = false;
    this.retryAfter = 0;
    this.retryTimer = null;
  }
  start() {
    this.stopped = false;
    this.scheduleTimer();
  }
  stop() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }
  enqueue(event) {
    this.queue.push(event);
    if (this.queue.size() >= this.config.maxBatchSize) {
      void this.flush();
    }
  }
  scheduleTimer() {
    if (this.stopped) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      void this.flush();
    }, this.config.maxWaitMs);
  }
  async flush() {
    if (this.flushPromise) return this.flushPromise;
    if (this.stopped) return;
    if (Date.now() < this.retryAfter) {
      if (!this.retryTimer) this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        void this.flush();
      }, this.retryAfter - Date.now());
      return;
    }
    if (this.queue.isEmpty()) {
      this.scheduleTimer();
      return;
    }
    this.flushPromise = this.performFlush().finally(() => {
      this.flushPromise = null;
    });
    return this.flushPromise;
  }
  /** Flush every event queued before/during this call and wait for transport completion. */
  async flushAndWait() {
    while (!this.stopped) {
      if (Date.now() < this.retryAfter) await new Promise((resolve) => setTimeout(resolve, this.retryAfter - Date.now()));
      if (this.flushPromise) await this.flushPromise;
      else if (!this.queue.isEmpty()) await this.flush();
      else return;
    }
  }
  async performFlush() {
    this.flushing = true;
    const batch = this.queue.takeBatch(this.config.maxBatchSize);
    try {
      const result = await this.transport.send(batch);
      const acknowledged = new Set(result.acknowledgedEventIds ?? []);
      const delivered = result.ok ? batch : batch.filter((event) => acknowledged.has(event.eventId));
      const pending = batch.filter((event) => !acknowledged.has(event.eventId));
      if (delivered.length) {
        try {
          this.onDelivered(delivered);
        } catch {
        }
      }
      if (result.ok) {
        this.retryCount = 0;
        this.retryAfter = 0;
        this.log(`[Analytics] batch flushed (${batch.length} events)`);
      } else if (pending.length && result.retryable && this.retryCount < this.config.maxRetries) {
        this.retryCount += 1;
        const delay = this.config.retryBaseDelayMs * Math.pow(2, this.retryCount - 1);
        this.queue.requeueFront(pending);
        this.log(`[Analytics] flush failed, retrying in ${delay}ms (attempt ${this.retryCount})`);
        this.retryAfter = Date.now() + delay;
        this.retryTimer = setTimeout(() => {
          this.retryTimer = null;
          void this.flush();
        }, delay);
      } else {
        this.retryCount = 0;
        this.retryAfter = 0;
        this.log(`[Analytics] batch dropped after failed send (${batch.length} events)`);
      }
    } catch (err) {
      this.log("[Analytics] unexpected transport error, dropping batch", err);
    } finally {
      this.flushing = false;
      this.scheduleTimer();
    }
  }
  /** Synchronous, unload-safe flush of everything currently queued. */
  flushSync() {
    if (this.queue.isEmpty()) return;
    const all = this.queue.drainAll();
    this.transport.sendBeacon(all);
  }
}
function getPageContext() {
  const doc = document.documentElement;
  return {
    url: location.href,
    path: location.pathname,
    hostname: location.hostname,
    referrer: document.referrer || void 0,
    title: document.title || void 0,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    documentWidth: Math.max(doc.scrollWidth, doc.clientWidth),
    documentHeight: Math.max(doc.scrollHeight, doc.clientHeight),
    devicePixelRatio: window.devicePixelRatio || 1
  };
}
function captureEnvironmentSnapshot() {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
  const browser = parseBrowser(ua);
  const os = parseOS(ua);
  return {
    browserName: browser == null ? void 0 : browser.name,
    browserVersion: browser == null ? void 0 : browser.version,
    osName: os == null ? void 0 : os.name,
    osVersion: (os == null ? void 0 : os.version) || void 0,
    deviceType: parseDeviceType(ua),
    language: safeLanguage(),
    timezone: safeTimezone(),
    screenWidth: safeScreenDimension("width"),
    screenHeight: safeScreenDimension("height"),
    referrer: typeof document !== "undefined" ? document.referrer || void 0 : void 0
  };
}
function parseBrowser(ua) {
  const patterns = [
    [/Edg\/([\d.]+)/, "Edge"],
    [/OPR\/([\d.]+)/, "Opera"],
    [/CriOS\/([\d.]+)/, "Chrome"],
    // Chrome on iOS
    [/FxiOS\/([\d.]+)/, "Firefox"],
    // Firefox on iOS
    [/Firefox\/([\d.]+)/, "Firefox"],
    [/Chrome\/([\d.]+)/, "Chrome"],
    [/Version\/([\d.]+).*Safari\//, "Safari"]
  ];
  for (const [re, name] of patterns) {
    const match = ua.match(re);
    if (match) return { name, version: match[1] };
  }
  return null;
}
function parseOS(ua) {
  const patterns = [
    [/Windows NT ([\d.]+)/, "Windows"],
    [/CrOS \S+ ([\d.]+)/, "ChromeOS"],
    [/Mac OS X ([\d_.]+)/, "macOS", dotted],
    [/iPad; CPU OS ([\d_]+)/, "iPadOS", dotted],
    [/iPhone OS ([\d_]+)/, "iOS", dotted],
    [/Android ([\d.]+)/, "Android"],
    [/Linux/, "Linux"]
  ];
  for (const [re, name, transform] of patterns) {
    const match = ua.match(re);
    if (match) return { name, version: transform ? transform(match[1] ?? "") : match[1] ?? "" };
  }
  return null;
}
function dotted(raw) {
  return raw.replace(/_/g, ".");
}
function parseDeviceType(ua) {
  if (/iPad|Android(?!.*Mobile)|Tablet/i.test(ua)) return "tablet";
  if (/Mobi|iPhone|iPod|Android.*Mobile/i.test(ua)) return "mobile";
  return "desktop";
}
function safeLanguage() {
  try {
    return navigator.language || void 0;
  } catch {
    return void 0;
  }
}
function safeTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return void 0;
  }
}
function safeScreenDimension(dim) {
  var _a;
  try {
    return ((_a = window.screen) == null ? void 0 : _a[dim]) || void 0;
  } catch {
    return void 0;
  }
}
function resolveConfig(input) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o;
  if (!input || !input.siteId) {
    throw new Error("[Analytics] init() requires a `siteId`");
  }
  return {
    siteId: input.siteId,
    endpoint: input.endpoint || "https://api.movcues.com",
    experienceRuntimeBundleUrl: input.experienceRuntimeBundleUrl ?? "",
    geoAgent: input.geoAgent,
    editorRuntimeBundleUrl: input.editorRuntimeBundleUrl ?? "",
    debug: input.debug ?? true,
    sessionInactivityMs: input.sessionInactivityMs ?? 30 * 60 * 1e3,
    respectDoNotTrack: input.respectDoNotTrack ?? false,
    autocapture: {
      click: ((_a = input.autocapture) == null ? void 0 : _a.click) ?? true,
      scroll: ((_b = input.autocapture) == null ? void 0 : _b.scroll) ?? true,
      rageClick: ((_c = input.autocapture) == null ? void 0 : _c.rageClick) ?? true
    },
    rageClick: {
      minClicks: ((_d = input.rageClick) == null ? void 0 : _d.minClicks) ?? 4,
      timeWindowMs: ((_e = input.rageClick) == null ? void 0 : _e.timeWindowMs) ?? 1e3,
      radiusPx: ((_f = input.rageClick) == null ? void 0 : _f.radiusPx) ?? 40,
      ignoreDoubleClickMs: ((_g = input.rageClick) == null ? void 0 : _g.ignoreDoubleClickMs) ?? 250
    },
    scroll: {
      throttleMs: ((_h = input.scroll) == null ? void 0 : _h.throttleMs) ?? 100,
      milestones: ((_i = input.scroll) == null ? void 0 : _i.milestones) ?? [25, 50, 75, 90, 100]
    },
    queue: {
      maxBatchSize: ((_j = input.queue) == null ? void 0 : _j.maxBatchSize) ?? 50,
      maxWaitMs: ((_k = input.queue) == null ? void 0 : _k.maxWaitMs) ?? 5e3,
      maxQueueSize: ((_l = input.queue) == null ? void 0 : _l.maxQueueSize) ?? 2e3,
      maxRetries: ((_m = input.queue) == null ? void 0 : _m.maxRetries) ?? 3,
      retryBaseDelayMs: ((_n = input.queue) == null ? void 0 : _n.retryBaseDelayMs) ?? 1e3
    },
    experiences: { enabled: ((_o = input.experiences) == null ? void 0 : _o.enabled) ?? true }
  };
}
class RouteObserver {
  constructor() {
    this.listeners = /* @__PURE__ */ new Set();
    this.lastUrl = location.href;
    this.installed = false;
    this.originalPushState = history.pushState;
    this.originalReplaceState = history.replaceState;
    this.onPopState = () => this.checkForChange();
    this.onHashChange = () => this.checkForChange();
  }
  start() {
    if (this.installed) return;
    this.installed = true;
    const self = this;
    history.pushState = function(...args) {
      const result = self.originalPushState.apply(this, args);
      self.checkForChange();
      return result;
    };
    history.replaceState = function(...args) {
      const result = self.originalReplaceState.apply(this, args);
      self.checkForChange();
      return result;
    };
    window.addEventListener("popstate", this.onPopState);
    window.addEventListener("hashchange", this.onHashChange);
  }
  stop() {
    if (!this.installed) return;
    this.installed = false;
    history.pushState = this.originalPushState;
    history.replaceState = this.originalReplaceState;
    window.removeEventListener("popstate", this.onPopState);
    window.removeEventListener("hashchange", this.onHashChange);
  }
  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  checkForChange() {
    setTimeout(() => {
      const url = location.href;
      if (url !== this.lastUrl) {
        this.lastUrl = url;
        for (const fn of this.listeners) {
          try {
            fn(url);
          } catch {
          }
        }
      }
    }, 0);
  }
}
class SessionActivityMonitor {
  constructor(session, throttleMs = 6e4) {
    this.session = session;
    this.throttleMs = throttleMs;
    this.running = false;
    this.lastTouchAt = 0;
    this.onActivity = () => {
      const now2 = Date.now();
      if (now2 - this.lastTouchAt < this.throttleMs) return;
      this.lastTouchAt = now2;
      this.session.touch();
    };
  }
  start() {
    if (this.running || typeof window === "undefined") return;
    this.running = true;
    window.addEventListener("pointermove", this.onActivity, { passive: true });
    window.addEventListener("pointerdown", this.onActivity, { passive: true });
    window.addEventListener("scroll", this.onActivity, { passive: true });
    window.addEventListener("keydown", this.onActivity);
  }
  stop() {
    if (!this.running || typeof window === "undefined") return;
    this.running = false;
    window.removeEventListener("pointermove", this.onActivity);
    window.removeEventListener("pointerdown", this.onActivity);
    window.removeEventListener("scroll", this.onActivity);
    window.removeEventListener("keydown", this.onActivity);
  }
}
const ONCE_KEY = "__movcues_experiences_seen__";
const SESSION_KEY = "__movcues_experiences_session_seen__";
const GUIDE_KEY = "__movcues_active_guide__";
function read(storage, key) {
  try {
    return new Set(JSON.parse(storage.getItem(key) ?? "[]"));
  } catch {
    return /* @__PURE__ */ new Set();
  }
}
function readGuideProgress(scope) {
  try {
    const key = scope ? `${GUIDE_KEY}:${scope}` : GUIDE_KEY;
    const value = JSON.parse(sessionStorage.getItem(key) ?? "null");
    return value && (value.ownerScope ?? "") === scope && typeof value.experienceId === "string" && typeof value.versionId === "string" && typeof value.currentStepId === "string" && (value.status === "active" || value.status === "paused") && (value.impressionId === void 0 || typeof value.impressionId === "string") ? value : null;
  } catch {
    return null;
  }
}
class ExperienceStateStore {
  constructor(scope = "") {
    this.scope = scope;
  }
  key(base) {
    return this.scope ? `${base}:${this.scope}` : base;
  }
  hasEver(id) {
    return read(localStorage, this.key(ONCE_KEY)).has(id);
  }
  hasInSession(id) {
    return read(sessionStorage, this.key(SESSION_KEY)).has(id);
  }
  markSeen(id) {
    for (const [storage, key] of [[localStorage, ONCE_KEY], [sessionStorage, SESSION_KEY]]) {
      const values = read(storage, this.key(key));
      values.add(id);
      try {
        storage.setItem(this.key(key), JSON.stringify([...values]));
      } catch {
      }
    }
  }
  getGuideProgress() {
    return readGuideProgress(this.scope);
  }
  setGuideProgress(progress) {
    try {
      sessionStorage.setItem(this.key(GUIDE_KEY), JSON.stringify({ ...progress, ownerScope: this.scope }));
    } catch {
    }
  }
  clearGuideProgress(experienceId) {
    var _a;
    try {
      if (!experienceId || ((_a = this.getGuideProgress()) == null ? void 0 : _a.experienceId) === experienceId) sessionStorage.removeItem(this.key(GUIDE_KEY));
    } catch {
    }
  }
}
function manifestRequestUrl(apiBase, siteId, session, trigger) {
  var _a;
  const anonymousId = session.getAnonymousId();
  const userId = session.getIdentifiedUserId();
  const query = new URLSearchParams({ url: location.href, anonymousId, sessionId: session.getSessionId() });
  if (userId) query.set("trackedUserId", userId);
  if (trigger) query.set("trigger", trigger);
  const progress = readGuideProgress(JSON.stringify([siteId, userId ?? anonymousId]));
  if (progress && ((_a = progress.launchContext) == null ? void 0 : _a.source) !== "geo_agent") {
    query.set("activeGuideId", progress.experienceId);
    query.set("activeGuideVersionId", progress.versionId);
  }
  return `${apiBase}/public/sites/${encodeURIComponent(siteId)}/experiences?${query}`;
}
function requestManifest(url, signal) {
  return fetch(url, { credentials: "omit", signal });
}
function loadExperienceRuntime(overrideUrl) {
  return loadSdkBundle(
    sdkBundleUrl("experiences", overrideUrl),
    () => window.__movcuesExperienceRuntime__,
    "experience runtime",
    { timeoutMs: 8e3 }
  );
}
function loadEditorRuntime(overrideUrl) {
  return loadSdkBundle(
    sdkBundleUrl("editor", overrideUrl),
    () => window.__movcuesEditorRuntime__,
    "experience editor"
  );
}
const EDITOR_CONTINUATION_KEY = "__movcues_experience_editor_session__";
function readEditorContinuation() {
  try {
    const value = JSON.parse(sessionStorage.getItem(EDITOR_CONTINUATION_KEY) ?? "null");
    const session = value && isSession(value.session) ? value.session : isSession(value) ? value : null;
    if (!session || Date.parse(session.expiresAt) <= Date.now()) {
      clearEditorContinuation();
      return null;
    }
    return { session, editorState: isEditorState(value == null ? void 0 : value.editorState) ? value.editorState : void 0 };
  } catch {
    clearEditorContinuation();
    return null;
  }
}
function storeEditorContinuation(continuation) {
  try {
    sessionStorage.setItem(EDITOR_CONTINUATION_KEY, JSON.stringify(continuation));
  } catch {
  }
}
function clearEditorContinuation() {
  try {
    sessionStorage.removeItem(EDITOR_CONTINUATION_KEY);
  } catch {
  }
}
function isSession(value) {
  if (!value || typeof value !== "object") return false;
  const session = value;
  return typeof session.sessionId === "string" && !!session.sessionId && typeof session.accessToken === "string" && !!session.accessToken && typeof session.expiresAt === "string" && Number.isFinite(Date.parse(session.expiresAt));
}
function isEditorState(value) {
  if (!value || typeof value !== "object") return false;
  const state = value;
  if (state.guidePreview !== void 0 && (!state.guidePreview || typeof state.guidePreview.versionId !== "string" || typeof state.guidePreview.entryPath !== "string" || typeof state.guidePreview.completed !== "boolean")) return false;
  return typeof state.experienceId === "string" && !!state.experienceId && (state.selectedStepId === void 0 || typeof state.selectedStepId === "string") && (state.mode === "select" || state.mode === "design" || state.mode === "target" || state.mode === "navigate" || state.mode === "preview");
}
function isEditorSession(value) {
  if (!value || typeof value !== "object") return false;
  const session = value;
  return typeof session.sessionId === "string" && !!session.sessionId && typeof session.accessToken === "string" && !!session.accessToken && typeof session.expiresAt === "string" && Number.isFinite(Date.parse(session.expiresAt)) && Date.parse(session.expiresAt) > Date.now();
}
function isEditorDraft(value) {
  var _a, _b;
  if (!value || typeof value !== "object") return false;
  const draft = value;
  return typeof ((_a = draft.experience) == null ? void 0 : _a.id) === "string" && typeof ((_b = draft.version) == null ? void 0 : _b.revision) === "number" && !!draft.version.definition;
}
async function exchangeEditorSession(apiBase, token) {
  try {
    const response = await fetch(`${apiBase}/public/experience-editor/exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "omit",
      cache: "no-store",
      body: JSON.stringify({ token, includeDraft: true })
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (!isEditorSession(data)) return null;
    const initialDraft = data.draft;
    return { session: data, ...isEditorDraft(initialDraft) ? { draft: initialDraft } : {} };
  } catch {
    return null;
  }
}
async function prefetchEditorDraft(apiBase, session) {
  try {
    if (!isEditorSession(session)) return null;
    const response = await fetch(`${apiBase}/public/experience-editor/${encodeURIComponent(session.sessionId)}/draft`, {
      headers: { Authorization: `Bearer ${session.accessToken}` },
      credentials: "omit",
      cache: "no-store"
    });
    if (!response.ok) return null;
    const draft = await response.json();
    return isEditorDraft(draft) ? draft : null;
  } catch {
    return null;
  }
}
const rules = [
  ["navigation", "nav,[role=navigation]"],
  ["heading", "h1,h2,h3,h4,[role=heading]"],
  ["dialog", "dialog,[role=dialog],[aria-modal=true]"],
  ["card", "article,[class~='card'],[data-slot=card],[class~='panel']"],
  ["button", "button,[role=button],input[type=button],input[type=submit],a[class*='btn'],a[class*='button']"],
  ["input", "input:not([type=hidden]),textarea,select,[role=combobox]"],
  ["label", "label,legend"],
  ["badge", "[class~='badge'],[data-slot=badge]"],
  ["notification", "[role=alert],[role=status],[class~='toast']"],
  ["popover", "[popover],[role=menu],[role=listbox],[data-slot=popover-content]"],
  ["tooltip", "[role=tooltip]"],
  ["body", "p,small"]
];
const excluded = "[hidden],[inert],[aria-hidden=true],iframe,svg,script,style,[data-movcues-experience],[data-movcues-experience-root],[data-movcues-checklist],[id^=movcues],[data-movcues-editor],[class*='intercom-'],[id*=onetrust],[id*=hubspot],[id*=cookie-banner],[id*=crisp-chatbox]";
const variableNames = {
  "--primary": "primary",
  "--brand": "primary",
  "--brand-color": "primary",
  "--color-primary": "primary",
  "--primary-foreground": "primaryForeground",
  "--background": "background",
  "--foreground": "text",
  "--ink": "text",
  "--card": "surface",
  "--surface": "surface",
  "--soft": "surface",
  "--muted-foreground": "mutedText",
  "--muted": "mutedText",
  "--border": "border",
  "--line": "border"
};
const colorPattern = /^(?:#[0-9a-f]{3,8}|rgba?\([\d.,%\s]+\)|hsla?\([\d.,%\s-]+\))$/i;
const fontPattern = /^[\p{L}\p{N} _,'"-]{1,140}$/u;
function number(value, fallback, max = 160) {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? Math.round(Math.min(max, Math.max(0, parsed)) * 100) / 100 : fallback;
}
function color(value) {
  return colorPattern.test(value) && !/^rgba\([^)]*,\s*0(?:\.0+)?\)$/.test(value) ? value : void 0;
}
function shadow$1(value) {
  var _a, _b, _c;
  if (!value || value === "none" || value.includes("inset")) return;
  const first = ((_a = value.match(/^(?:[^,(]|\([^)]*\))+/)) == null ? void 0 : _a[0]) ?? "";
  const paint = (_b = first.match(/rgba?\([^)]*\)|#[0-9a-f]+/i)) == null ? void 0 : _b[0];
  const lengths = (_c = first.match(/-?\d+(?:\.\d+)?px/g)) == null ? void 0 : _c.map(parseFloat);
  if (lengths && lengths.length >= 2 && paint && color(paint)) {
    const [x, y, blur = 0, spread = 0] = lengths;
    if ([x, y, blur, spread].every((value2) => Math.abs(value2) <= 100)) return { x, y, blur, spread, color: paint };
  }
}
function chromatic(value) {
  var _a;
  const channels = (_a = value == null ? void 0 : value.match(/^rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/)) == null ? void 0 : _a.slice(1).map(Number);
  return Boolean(channels && Math.max(...channels) - Math.min(...channels) >= 28);
}
async function readyForCapture() {
  var _a;
  if (document.readyState === "loading") await new Promise((resolve) => document.addEventListener("DOMContentLoaded", () => resolve(), { once: true }));
  if ((_a = document.fonts) == null ? void 0 : _a.ready) {
    let timer;
    try {
      await Promise.race([document.fonts.ready.catch(() => void 0), new Promise((resolve) => {
        timer = setTimeout(resolve, 1e3);
      })]);
    } finally {
      clearTimeout(timer);
    }
  }
}
async function collectDesignEvidence() {
  await readyForCapture();
  const body = document.body ?? document.documentElement;
  const rootStyle = getComputedStyle(document.documentElement);
  const styleCache = new WeakMap([[document.documentElement, rootStyle]]);
  const styleOf = (element) => {
    const cached = styleCache.get(element);
    if (cached) return cached;
    const style = getComputedStyle(element);
    styleCache.set(element, style);
    return style;
  };
  const variables = {};
  const colorProbe = document.createElement("span").style;
  for (const [name, role] of Object.entries(variableNames)) {
    const raw = rootStyle.getPropertyValue(name).trim();
    const hslChannels = /^-?\d+(?:\.\d+)?\s+\d+(?:\.\d+)?%\s+\d+(?:\.\d+)?%$/.test(raw);
    colorProbe.color = "";
    colorProbe.color = hslChannels ? `hsl(${raw})` : raw;
    const value = color(raw) ?? color(colorProbe.color);
    if (value && !variables[role]) variables[role] = value;
  }
  const groups = /* @__PURE__ */ new Map();
  function sample(element, role, box) {
    var _a;
    const style = styleOf(element);
    if (style.visibility === "hidden" || style.visibility === "collapse" || style.display === "none" || style.opacity === "0") return;
    const size = number(style.fontSize, 16, 200);
    const paint = color(style.backgroundColor);
    if (role === "heading" && size >= 38 && !element.closest("dialog,[role=dialog],article,[class~='card']")) role = "display";
    if (role === "button") {
      const secondary = element.matches("[class*=secondary],[class*=outline],[class*=ghost],[data-variant=secondary]");
      const primary = element.matches("[class*=primary],[data-variant=primary],input[type=submit]");
      role = !secondary && (primary || chromatic(paint)) ? "primaryButton" : "secondaryButton";
    }
    let backdrop;
    for (let parent = element.parentElement, depth = 0; parent && depth < 8; parent = parent.parentElement, depth++) {
      const parentStyle = styleOf(parent);
      if (parentStyle.display === "none" || parentStyle.opacity === "0") return;
      backdrop ?? (backdrop = color(parentStyle.backgroundColor));
    }
    const item = {
      role,
      count: 1,
      fontFamily: fontPattern.test(style.fontFamily) ? style.fontFamily : void 0,
      fontSize: size,
      fontWeight: style.fontWeight === "bold" ? 700 : number(style.fontWeight, 400, 900),
      lineHeight: ((_a = style.lineHeight) == null ? void 0 : _a.endsWith("px")) && size ? Math.min(4, number(style.lineHeight, size, 500) / size) : number(style.lineHeight || "", 1.5, 4),
      letterSpacing: Math.max(-10, Math.min(20, parseFloat(style.letterSpacing) || 0)),
      color: color(style.color),
      background: paint,
      backdrop,
      borderColor: number(style.borderTopWidth, 0) ? color(style.borderTopColor) : void 0,
      borderWidth: number(style.borderTopWidth, 0, 24),
      radius: number(style.borderTopLeftRadius || style.borderRadius, 0, 100),
      padding: number(style.paddingTop, 0, 80),
      gap: number(style.gap, 0, 80),
      width: box ? Math.min(1600, Math.round(box.width)) : void 0,
      height: box ? Math.min(1200, Math.round(box.height)) : void 0,
      shadow: shadow$1(style.boxShadow)
    };
    const { width: _width, height: _height, ...signature } = item;
    const key = JSON.stringify(signature);
    const group = groups.get(role) ?? /* @__PURE__ */ new Map();
    groups.set(role, group);
    const existing = group.get(key);
    if (existing) existing.count = Math.min(100, existing.count + 1);
    else if (group.size < 12) group.set(key, item);
  }
  sample(body, "page");
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_ELEMENT, {
    acceptNode: (node) => node.matches(excluded) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
  });
  let visited = 0;
  let measured = 0;
  for (let node = walker.nextNode(); node && visited < 1400 && measured < 180; node = walker.nextNode(), visited++) {
    if (!(node instanceof HTMLElement)) continue;
    const match = rules.find(([, selector]) => node.matches(selector));
    if (!match) continue;
    const box = node.getBoundingClientRect();
    if (box.width < 2 || box.height < 2 || box.right <= 0 || box.bottom <= 0 || box.left >= innerWidth || box.top >= innerHeight) continue;
    measured++;
    sample(node, match[0], box);
  }
  const samples = [...groups.values()].flatMap((group) => [...group.values()].sort((a, b) => b.count - a.count).slice(0, 3));
  const hasHeading = samples.some((item) => item.role === "heading");
  const hasBrandButton = samples.some((item) => item.role === "primaryButton" && chromatic(item.background));
  const hasSurface = samples.some((item) => ["card", "dialog", "popover"].includes(item.role) && item.background);
  const confidence = { typography: hasHeading ? 0.85 : 0.5, primary: variables.primary ? 0.95 : hasBrandButton ? 0.8 : 0.3, surfaces: hasSurface ? 0.85 : 0.5 };
  const provenance = {
    typography: hasHeading ? "heading" : "page",
    primary: variables.primary ? "variable" : hasBrandButton ? "button" : "default",
    surfaces: hasSurface ? "component" : "page"
  };
  return { evidence: { version: 2, samples, variables, confidence, provenance } };
}
async function processPendingSdkTasks(apiBase, siteId) {
  var _a, _b;
  if (!apiBase || !siteId || typeof fetch === "undefined") return;
  try {
    const page = new URL(window.location.href);
    const captureToken = page.searchParams.get("movcues_theme_capture");
    const explicit = captureToken && /^themec_[A-Za-z0-9_-]{32}$/.test(captureToken) ? captureToken : null;
    if (explicit) {
      page.searchParams.delete("movcues_theme_capture");
      try {
        history.replaceState(history.state, "", page);
      } catch {
      }
    }
    const query = `sdkVerification=${Date.now()}${explicit ? `&themeCapture=${encodeURIComponent(explicit)}` : ""}`;
    const configResponse = await fetch(
      `${apiBase}/public/config/${encodeURIComponent(siteId)}?${query}`,
      { credentials: "omit", cache: "no-store" }
    );
    if (!configResponse.ok) return;
    const config = await configResponse.json();
    const verificationId = (_a = config.sdkVerification) == null ? void 0 : _a.id;
    if (typeof verificationId === "string" && verificationId) await fetch(`${apiBase}/public/sites/${encodeURIComponent(siteId)}/sdk-verifications/${encodeURIComponent(verificationId)}/ack`, { method: "POST", credentials: "omit", keepalive: true });
    const captureId = (_b = config.themeCapture) == null ? void 0 : _b.id;
    if (typeof captureId === "string" && captureId && (!explicit || captureId === explicit)) {
      const payload = await collectDesignEvidence();
      await fetch(`${apiBase}/public/sites/${encodeURIComponent(siteId)}/theme-captures/${encodeURIComponent(captureId)}`, { method: "POST", credentials: "omit", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    }
  } catch {
  }
}
let Analytics$1 = class Analytics {
  constructor(runtimeProviders = {}) {
    this.runtimeProviders = runtimeProviders;
    this.routeObserver = new RouteObserver();
    this.activityMonitor = null;
    this.experiences = null;
    this.pendingExperienceLaunches = [];
    this.deliveryRefreshPending = false;
    this.deliveryRefreshRunning = false;
    this.deliveredTriggers = /* @__PURE__ */ new Set();
    this.deliveryIdentityGeneration = 0;
    this.editor = null;
    this.editorMode = false;
    this.editorAttempted = false;
    this.debugEnabled = false;
    this.initialized = false;
    this.running = false;
    this.generation = 0;
    this.unsubscribers = [];
  }
  init(userConfig) {
    if (this.initialized) {
      this.log("already initialized, ignoring duplicate init()");
      return;
    }
    this.config = resolveConfig(userConfig);
    this.debugEnabled = !!this.config.debug;
    const generation = ++this.generation;
    let editorToken = new URL(location.href).searchParams.get("movcues_editor_token");
    if (!editorToken) {
      try {
        editorToken = sessionStorage.getItem("movcues:scan:" + this.config.siteId);
      } catch {
      }
    }
    const editorContinuation = editorToken ? null : readEditorContinuation();
    if ((editorToken || editorContinuation) && !this.editorAttempted) {
      this.initialized = true;
      this.editorAttempted = true;
      void this.initializeEditor(editorToken, editorContinuation, userConfig, generation);
      return;
    }
    if (this.config.respectDoNotTrack && isDoNotTrackEnabled()) {
      this.log("Do Not Track enabled - autocapture disabled");
      this.initialized = true;
      return;
    }
    void processPendingSdkTasks(this.config.endpoint, this.config.siteId);
    this.session = new SessionManager(this.config.sessionInactivityMs);
    this.transport = new Transport(this.config.endpoint, this.config.siteId);
    this.queue = new EventQueue({ maxQueueSize: this.config.queue.maxQueueSize });
    this.batcher = new Batcher(
      this.queue,
      this.transport,
      this.config.queue,
      (msg, ...args) => this.log(msg, ...args),
      (events) => this.onEventsDelivered(events)
    );
    this.engine = new AutoCaptureEngine(this.config);
    this.activityMonitor = new SessionActivityMonitor(this.session);
    this.wireCollectorsToPipeline();
    this.initialized = true;
    this.log("initialized", { siteId: this.config.siteId });
    this.unsubscribers.push(this.routeObserver.onChange(() => this.onRouteChange()));
    this.routeObserver.start();
    this.start();
    this.trackPageView();
    if (this.config.experiences.enabled) {
      void this.initializeExperiences(generation);
    }
  }
  start() {
    var _a;
    if (!this.initialized || this.editorMode || this.running || !this.engine) return;
    this.running = true;
    this.engine.start();
    (_a = this.activityMonitor) == null ? void 0 : _a.start();
    this.batcher.start();
    this.log("autocapture started");
  }
  stop() {
    var _a;
    if (!this.running) return;
    this.running = false;
    this.engine.stop();
    (_a = this.activityMonitor) == null ? void 0 : _a.stop();
    this.batcher.stop();
    this.log("autocapture stopped");
  }
  destroy() {
    var _a, _b, _c, _d, _e;
    this.generation++;
    this.stop();
    this.routeObserver.stop();
    for (const unsub of this.unsubscribers) unsub();
    this.unsubscribers = [];
    (_a = this.queue) == null ? void 0 : _a.clear();
    (_b = this.startupManifest) == null ? void 0 : _b.abort();
    (_c = this.experiences) == null ? void 0 : _c.destroy();
    this.experiences = null;
    this.pendingExperienceLaunches = [];
    this.deliveryRefreshPending = false;
    this.deliveredTriggers.clear();
    this.activityMonitor = null;
    (_d = this.editor) == null ? void 0 : _d.destroy();
    (_e = this.interfaceScanner) == null ? void 0 : _e.destroy();
    this.interfaceScanner = void 0;
    this.editor = null;
    this.editorMode = false;
    this.editorAttempted = false;
    this.initialized = false;
    this.log("destroyed");
  }
  event(name, properties) {
    var _a;
    if (!this.requireInit()) return;
    const payload = { name, properties };
    this.enqueueEvent("custom", payload);
    this.engine.funnel.onCustomEvent(name);
    (_a = this.experiences) == null ? void 0 : _a.onCustomEvent(name);
    this.log(`event: ${name}`, properties);
  }
  identify(userId, attributes) {
    var _a, _b, _c;
    if (!this.requireInit()) return;
    const previous = this.session.getIdentifiedUserId();
    this.session.identify(userId);
    if (previous !== userId) {
      (_a = this.startupManifest) == null ? void 0 : _a.abort();
      this.deliveryIdentityGeneration++;
      this.deliveredTriggers.clear();
      (_c = (_b = this.experiences) == null ? void 0 : _b.resetContext) == null ? void 0 : _c.call(_b, previous === null);
    }
    const payload = { userId, traits: attributes };
    this.enqueueEvent("identify", payload);
    void this.refreshExperiencesAfterFlush();
    this.log(`identify: ${userId}`, attributes);
  }
  /** Clear the active identity and begin future activity as a new visitor. */
  reset() {
    var _a, _b, _c;
    if (!this.requireInit()) return;
    (_a = this.startupManifest) == null ? void 0 : _a.abort();
    this.session.reset();
    this.deliveryIdentityGeneration++;
    this.deliveredTriggers.clear();
    this.pendingExperienceLaunches = [];
    (_c = (_b = this.experiences) == null ? void 0 : _b.resetContext) == null ? void 0 : _c.call(_b);
    this.trackPageView();
    void this.refreshExperiencesAfterFlush();
    this.log("identity reset");
  }
  page() {
    if (!this.requireInit()) return;
    this.trackPageView();
  }
  /** Explicitly launch a published Guide, bypassing automatic targeting. */
  launchExperience(experienceId) {
    var _a;
    if (!this.requireInit() || !experienceId) return;
    if ((_a = this.experiences) == null ? void 0 : _a.launchExperience) void this.experiences.launchExperience(experienceId);
    else this.pendingExperienceLaunches.push(experienceId);
  }
  defineFunnel(name, steps) {
    if (!this.requireInit()) return;
    this.engine.funnel.define(name, steps);
    this.log(`funnel defined: ${name}`, steps);
    this.engine.funnel.onPageView(location.pathname);
  }
  enableDebug() {
    this.debugEnabled = true;
    this.log("debug mode enabled");
  }
  disableDebug() {
    this.log("debug mode disabled");
    this.debugEnabled = false;
  }
  // -------------------------------------------------------------------
  // Internal wiring
  // -------------------------------------------------------------------
  requireInit() {
    if (!this.initialized || this.editorMode || !this.session) {
      console.warn("[Analytics] call analytics.init(config) before using this method");
      return false;
    }
    return true;
  }
  async initializeEditor(editorToken, continuation, userConfig, generation) {
    var _a, _b, _c;
    if (editorToken == null ? void 0 : editorToken.startsWith("isc_")) {
      try {
        const url = new URL(location.href);
        url.searchParams.delete("movcues_editor_token");
        history.replaceState(history.state, "", url.href);
        const runtime = this.runtimeProviders.loadInterfaceScan ? await this.runtimeProviders.loadInterfaceScan() : await loadSdkBundle(sdkBundleUrl("interface-scan"), () => window.__movcuesInterfaceScanner__, "interface scanner", { timeoutMs: 8e3 });
        if (!this.initialized || this.generation !== generation) return;
        const scanner = await (runtime == null ? void 0 : runtime.start(this.config.endpoint, editorToken, this.config.siteId));
        if (!this.initialized || this.generation !== generation) {
          scanner == null ? void 0 : scanner.destroy();
          return;
        }
        if (scanner) {
          this.interfaceScanner = scanner;
          this.editorMode = true;
          return;
        }
      } catch {
      }
      this.fallbackFromEditor(userConfig, generation);
      return;
    }
    try {
      (_a = performance.mark) == null ? void 0 : _a.call(performance, "movcues:editor:start");
    } catch {
    }
    try {
      const useFastStart = !this.runtimeProviders.editor && !this.runtimeProviders.loadEditor;
      const exchangePromise = editorToken && useFastStart ? exchangeEditorSession(this.config.endpoint, editorToken) : null;
      const draftPromise = !editorToken && continuation && useFastStart ? prefetchEditorDraft(this.config.endpoint, continuation.session) : null;
      const runtimePromise = this.runtimeProviders.editor ? Promise.resolve(this.runtimeProviders.editor) : this.runtimeProviders.loadEditor ? this.runtimeProviders.loadEditor() : loadEditorRuntime(this.config.editorRuntimeBundleUrl);
      const [runtime, exchange, prefetchedDraft] = await Promise.all([
        runtimePromise,
        exchangePromise ?? Promise.resolve(null),
        draftPromise ?? Promise.resolve(null)
      ]);
      if (!this.initialized || generation !== this.generation) return;
      if (!runtime) {
        this.fallbackFromEditor(userConfig, generation);
        return;
      }
      const editor = runtime.createController(this.config.endpoint);
      let started = false;
      if (editorToken) {
        started = exchangePromise ? Boolean(exchange && editor.startAuthenticatedSession && await editor.startAuthenticatedSession(exchange.session, exchange.draft)) : await editor.start(editorToken);
      } else if (continuation) {
        started = prefetchedDraft && editor.resumeWithDraft ? await editor.resumeWithDraft(continuation, prefetchedDraft) : await editor.resume(continuation);
      }
      if (!this.initialized || generation !== this.generation) {
        editor.destroy();
        return;
      }
      if (started) {
        this.editor = editor;
        this.editorMode = true;
        try {
          (_b = performance.mark) == null ? void 0 : _b.call(performance, "movcues:editor:ready");
          (_c = performance.measure) == null ? void 0 : _c.call(performance, "movcues:editor:startup", "movcues:editor:start", "movcues:editor:ready");
        } catch {
        }
        this.log("experience editor mode initialized");
        return;
      }
      editor.destroy();
      this.fallbackFromEditor(userConfig, generation);
    } catch {
      this.fallbackFromEditor(userConfig, generation);
    }
  }
  fallbackFromEditor(userConfig, generation) {
    if (!this.initialized || generation !== this.generation) return;
    clearEditorContinuation();
    this.initialized = false;
    this.init(userConfig);
  }
  async initializeExperiences(generation) {
    var _a, _b, _c;
    try {
      const provided = this.runtimeProviders.experiences;
      const url = this.config.experienceRuntimeBundleUrl;
      const pendingRuntime = provided ? void 0 : loadExperienceRuntime(url);
      const startup = pendingRuntime && sdkBundleUrl("experiences", url) ? new AbortController() : void 0;
      let initial;
      if (startup) {
        this.startupManifest = startup;
        const requestUrl = manifestRequestUrl(this.config.endpoint, this.config.siteId, this.session);
        const response = requestManifest(requestUrl, startup.signal);
        void response.catch(() => {
        });
        initial = { url: requestUrl, response };
      }
      const runtime = provided ?? await pendingRuntime;
      if (!runtime || !this.initialized || this.editorMode || generation !== this.generation) return;
      this.experiences = runtime.createLoader(
        this.config.endpoint,
        this.config.siteId,
        this.session,
        (name) => this.event(name),
        this.config.geoAgent
      );
      await this.experiences.evaluate(void 0, false, (startup == null ? void 0 : startup.signal.aborted) ? void 0 : initial);
      for (const id of this.pendingExperienceLaunches.splice(0)) void ((_b = (_a = this.experiences).launchExperience) == null ? void 0 : _b.call(_a, id));
      void this.drainDeliveryRefresh();
    } catch {
    } finally {
      if (generation === this.generation) {
        (_c = this.startupManifest) == null ? void 0 : _c.abort();
        this.startupManifest = void 0;
      }
    }
  }
  wireCollectorsToPipeline() {
    const bus = this.engine.bus;
    this.unsubscribers.push(
      bus.on("click", (p) => {
        if (!p.interactive) return;
        this.enqueueEvent("click", p);
        this.log("click captured", p.element.selector);
      })
    );
    this.unsubscribers.push(
      bus.on("scroll:milestone", (p) => {
        this.enqueueEvent("scroll", p);
        this.log(`scroll milestone: ${p.milestone}%`);
      })
    );
    this.unsubscribers.push(
      bus.on("rage_click", (p) => {
        this.enqueueEvent("rage_click", p);
        this.log("rage click detected", p);
      })
    );
    this.unsubscribers.push(
      bus.on("funnel", (p) => {
        this.enqueueEvent("funnel", p);
        this.log(`funnel step completed: ${p.funnelName} [${p.stepIndex}] (${p.status})`);
      })
    );
  }
  trackPageView() {
    this.enqueueEvent("page_view", { title: document.title });
    this.engine.funnel.onPageView(location.pathname);
  }
  onRouteChange() {
    var _a, _b;
    if (this.running) {
      (_a = this.startupManifest) == null ? void 0 : _a.abort();
      this.session.newPageView();
      this.engine.onRouteChange(location.pathname);
      this.trackPageView();
      (_b = this.experiences) == null ? void 0 : _b.onRouteChange();
      void this.refreshExperiencesAfterFlush();
    }
    this.log("route changed", location.pathname);
  }
  enqueueEvent(type, payload) {
    this.session.touch();
    if (this.session.consumeSessionStarted()) {
      this.buildAndEnqueue("session_start", captureEnvironmentSnapshot());
    }
    this.buildAndEnqueue(type, payload);
  }
  async refreshExperiencesAfterFlush() {
    if (this.batcher && this.config.experiences.enabled) await this.batcher.flush();
  }
  onEventsDelivered(events) {
    if (!this.initialized || !this.config.experiences.enabled) return;
    for (const event of events) {
      if (event.anonymousId !== this.session.getAnonymousId() || event.sessionId !== this.session.getSessionId()) continue;
      if (event.type === "custom" && event.page.url === location.href && event.pageViewId === this.session.getPageViewId() && Date.now() - event.timestamp <= 3e4) {
        this.deliveredTriggers.add(event.payload.name);
        while (this.deliveredTriggers.size > 20) this.deliveredTriggers.delete(this.deliveredTriggers.values().next().value);
      }
      if (["identify", "custom", "page_view", "session_start"].includes(event.type)) this.deliveryRefreshPending = true;
    }
    void this.drainDeliveryRefresh();
  }
  async drainDeliveryRefresh() {
    var _a;
    if (this.deliveryRefreshRunning || !this.experiences) return;
    const generation = this.generation;
    this.deliveryRefreshRunning = true;
    try {
      while (this.initialized && generation === this.generation && this.experiences && this.deliveryRefreshPending) {
        this.deliveryRefreshPending = false;
        const identityGeneration = this.deliveryIdentityGeneration;
        const triggers = [...this.deliveredTriggers];
        this.deliveredTriggers.clear();
        await this.experiences.evaluate(void 0, true);
        for (const trigger of triggers) {
          if (generation !== this.generation || identityGeneration !== this.deliveryIdentityGeneration || !this.initialized) break;
          await ((_a = this.experiences) == null ? void 0 : _a.evaluate(trigger));
        }
      }
    } catch {
    } finally {
      this.deliveryRefreshRunning = false;
      if (generation !== this.generation && this.deliveryRefreshPending) void this.drainDeliveryRefresh();
    }
  }
  buildAndEnqueue(type, payload) {
    const event = {
      eventId: generateId("evt"),
      type,
      timestamp: Date.now(),
      anonymousId: this.session.getAnonymousId(),
      sessionId: this.session.getSessionId(),
      pageViewId: this.session.getPageViewId(),
      page: getPageContext(),
      payload
    };
    this.batcher.enqueue(event);
  }
  /** Called by bootstrap on visibilitychange/pagehide for unload-safe delivery. */
  flushOnUnload() {
    if (!this.initialized || this.editorMode || !this.batcher) return;
    this.batcher.flushSync();
  }
  log(message, ...args) {
    if (!this.debugEnabled) return;
    console.log(`[Analytics] ${message}`, ...args);
  }
};
function isDoNotTrackEnabled() {
  const dnt = navigator.doNotTrack || window.doNotTrack || navigator.msDoNotTrack;
  return dnt === "1" || dnt === "yes";
}
function installUnloadHandlers(analytics) {
  const flush = () => analytics.flushOnUnload();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
  window.addEventListener("pagehide", flush);
}
function getGuideStepPattern(step) {
  return step.pattern ?? "anchored_card";
}
function guideStepRequiresTarget(step) {
  return getGuideStepPattern(step) === "anchored_card";
}
function isGuideDefinition(value) {
  return "steps" in value;
}
function isChecklistDefinition(value) {
  return "items" in value;
}
class EligibilityEngine {
  choose(experiences) {
    return [...experiences].sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id))[0] ?? null;
  }
}
const shadow = (y, blur, color2) => ({ x: 0, y, blur, spread: 0, color: color2 });
const sans = "Inter, ui-sans-serif, system-ui, sans-serif";
const serif = "Georgia, Times New Roman, serif";
const compactComponents = {
  anchored_card: { headingFontSize: 20, bodyFontSize: 14, spacing: 12 },
  checklist: { headingFontSize: 21, bodyFontSize: 13, spacing: 20 },
  guide: { headingFontSize: 22, bodyFontSize: 14, spacing: 16 },
  slideout: { headingFontSize: 26, spacing: 22 },
  banner: { headingFontSize: 15, bodyFontSize: 12, spacing: 8 },
  toast: { headingFontSize: 18, bodyFontSize: 13, spacing: 16 },
  hotspot: { headingFontSize: 21, bodyFontSize: 14, spacing: 16 },
  cursor_follow: { headingFontSize: 18, bodyFontSize: 13, spacing: 14 }
};
const MINIMAL_EXPERIENCE_THEME = {
  version: 2,
  colors: { background: "#fcf8f3", surface: "#f2e7dd", text: "#30212a", mutedText: "#6c515f", primary: "#7a3549", primaryForeground: "#ffffff", border: "#e5d5cc" },
  typography: { bodyFontFamily: sans, headingFontFamily: serif, bodyFontSize: 15, headingFontSize: 32, bodyFontWeight: 400, headingFontWeight: 600, bodyLineHeight: 1.55, headingLineHeight: 1.12 },
  radii: { sm: 3, md: 6, lg: 9 },
  shadows: { sm: shadow(4, 14, "rgba(67,36,44,.10)"), md: shadow(20, 50, "rgba(67,36,44,.21)") },
  spacing: 24,
  focusColor: "#7a3549",
  shared: {
    primaryButton: { minHeight: 42 },
    secondaryButton: { background: "#f2e7dd", foreground: "#633443" },
    selection: { background: "#fffaf6", foreground: "#573b49", minHeight: 40 }
  },
  components: { ...compactComponents, modal: { width: 600, spacing: 28 }, survey: { width: 560, spacing: 28 } }
};
const EXPERIENCE_PRESETS = {
  minimal: MINIMAL_EXPERIENCE_THEME,
  modern: {
    version: 2,
    surfaceFinish: "glass",
    colors: { background: "#f6faff", surface: "#e8f2ff", text: "#132246", mutedText: "#455978", primary: "#154ccf", primaryForeground: "#ffffff", border: "#c9dafa" },
    typography: { bodyFontFamily: sans, headingFontFamily: sans, bodyFontSize: 15, headingFontSize: 30, bodyFontWeight: 400, headingFontWeight: 750, bodyLineHeight: 1.55, headingLineHeight: 1.14 },
    radii: { sm: 8, md: 12, lg: 22 },
    shadows: { sm: shadow(6, 18, "rgba(30,76,153,.14)"), md: shadow(24, 62, "rgba(31,73,142,.25)") },
    spacing: 24,
    focusColor: "#154ccf",
    shared: {
      primaryButton: { minHeight: 42 },
      secondaryButton: { background: "#e8f2ff", foreground: "#19439d" },
      input: { background: "#f7fbff", minHeight: 42 },
      selection: { background: "#e8f2ff", foreground: "#173987", minHeight: 40 }
    },
    components: { ...compactComponents, modal: { width: 600, spacing: 28 }, survey: { width: 570, spacing: 28 } }
  },
  soft: {
    version: 2,
    colors: { background: "#f0f6e9", surface: "#e1ecd9", text: "#1e382b", mutedText: "#466254", primary: "#2b634b", primaryForeground: "#ffffff", border: "#c9ddca" },
    typography: { bodyFontFamily: sans, headingFontFamily: serif, bodyFontSize: 15, headingFontSize: 31, bodyFontWeight: 400, headingFontWeight: 700, bodyLineHeight: 1.6, headingLineHeight: 1.14 },
    radii: { sm: 9, md: 16, lg: 26 },
    shadows: { sm: shadow(5, 14, "rgba(35,72,54,.10)"), md: shadow(18, 48, "rgba(35,72,54,.22)") },
    spacing: 24,
    focusColor: "#2b634b",
    shared: {
      primaryButton: { minHeight: 42 },
      secondaryButton: { background: "#dcead7", foreground: "#24543e" },
      input: { background: "#f8fbf5" },
      selection: { background: "#e1ecd9", foreground: "#23513a", minHeight: 40 }
    },
    components: { ...compactComponents, modal: { width: 600, spacing: 28 }, survey: { width: 560, spacing: 28 } }
  },
  dark: {
    version: 2,
    colors: { background: "#171b23", surface: "#252b38", text: "#f8f1e6", mutedText: "#b9bece", primary: "#f5bd68", primaryForeground: "#2d1b10", border: "#3b4456" },
    typography: { bodyFontFamily: sans, headingFontFamily: sans, bodyFontSize: 15, headingFontSize: 30, bodyFontWeight: 400, headingFontWeight: 730, bodyLineHeight: 1.55, headingLineHeight: 1.15 },
    radii: { sm: 5, md: 9, lg: 15 },
    shadows: { sm: shadow(6, 16, "rgba(9,11,18,.40)"), md: shadow(24, 60, "rgba(9,11,18,.56)") },
    spacing: 24,
    focusColor: "#f5bd68",
    shared: {
      primaryButton: { minHeight: 42 },
      secondaryButton: { background: "#252b38", foreground: "#f9d6a5" },
      input: { background: "#212633" },
      selection: { background: "#252b38", foreground: "#f8f1e6", minHeight: 40 },
      validation: { foreground: "#fda4af" }
    },
    components: { ...compactComponents, modal: { width: 600, spacing: 28 }, survey: { width: 560, spacing: 28 } }
  }
};
function resolvedTheme(state) {
  var _a, _b, _c;
  const value = structuredClone(state.baseTokens), o = state.overrides;
  if (o.primary) {
    value.colors.primary = o.primary;
    if ((_a = value.shared) == null ? void 0 : _a.primaryButton) value.shared.primaryButton.background = o.primary;
  }
  if (o.secondary) value.colors.surface = o.secondary;
  if (o.background) value.colors.background = o.background;
  if (o.text) value.colors.text = o.text;
  if (o.bodyFontFamily) value.typography.bodyFontFamily = o.bodyFontFamily;
  if (o.headingFontFamily) value.typography.headingFontFamily = o.headingFontFamily;
  if (o.bodyFontSize) value.typography.bodyFontSize = o.bodyFontSize;
  if (o.headingFontSize) value.typography.headingFontSize = o.headingFontSize;
  if (o.radius !== void 0) value.radii = { sm: Math.max(0, o.radius / 2), md: o.radius, lg: Math.min(100, o.radius * 1.5) };
  if (o.buttonRadius !== void 0) {
    value.radii.md = o.buttonRadius;
    if ((_b = value.shared) == null ? void 0 : _b.primaryButton) value.shared.primaryButton.radius = o.buttonRadius;
    if ((_c = value.shared) == null ? void 0 : _c.secondaryButton) value.shared.secondaryButton.radius = o.buttonRadius;
  }
  if (o.shadow) value.shadows = { sm: o.shadow, md: o.shadow };
  return value;
}
function snapshotTheme(tokens, component) {
  var _a, _b;
  const { components, presentations, ...foundation } = structuredClone(tokens);
  const base = foundation;
  const presentation = presentations == null ? void 0 : presentations[component];
  if (presentation) base.presentations = { [component]: presentation };
  const defaults = components == null ? void 0 : components[component];
  if (!defaults) return base;
  base.spacing = defaults.spacing ?? base.spacing;
  base.width = defaults.width ?? base.width;
  base.radii.lg = defaults.radius ?? base.radii.lg;
  if (defaults.buttonRadius !== void 0) {
    base.radii.md = defaults.buttonRadius;
    if ((_a = base.shared) == null ? void 0 : _a.primaryButton) base.shared.primaryButton.radius = defaults.buttonRadius;
    if ((_b = base.shared) == null ? void 0 : _b.secondaryButton) base.shared.secondaryButton.radius = defaults.buttonRadius;
  }
  if (defaults.bodyFontSize !== void 0) base.typography.bodyFontSize = defaults.bodyFontSize;
  if (defaults.headingFontSize !== void 0) base.typography.headingFontSize = defaults.headingFontSize;
  if (defaults.bodyLineHeight !== void 0) base.typography.bodyLineHeight = defaults.bodyLineHeight;
  if (defaults.headingLineHeight !== void 0) base.typography.headingLineHeight = defaults.headingLineHeight;
  if (defaults.background !== void 0) base.colors.background = defaults.background;
  if (defaults.surface !== void 0) base.colors.surface = defaults.surface;
  if (defaults.text !== void 0) base.colors.text = defaults.text;
  if (defaults.shadow !== void 0) base.shadows.md = defaults.shadow;
  return base;
}
function authoringThemeSnapshot(tokens, component) {
  var _a, _b;
  if (tokens.version !== 2 || component !== "guide") return snapshotTheme(tokens, component);
  return structuredClone({
    ...tokens,
    components: { guide: (_a = tokens.components) == null ? void 0 : _a.guide, modal: (_b = tokens.components) == null ? void 0 : _b.modal },
    ...tokens.presentations ? { presentations: { guide: tokens.presentations.guide } } : {}
  });
}
const BUILDER_ALLOWED_TAGS = /* @__PURE__ */ new Set(["DIV", "SECTION", "HEADER", "H1", "H2", "H3", "H4", "P", "SPAN", "BR", "BUTTON", "IMG", "HR", "LABEL", "STRONG", "EM", "U", "A", "UL", "OL", "LI"]);
const BUILDER_SURVEY_INPUT_TAGS = /* @__PURE__ */ new Set(["INPUT", "TEXTAREA"]);
const BUILDER_ALLOWED_ATTRIBUTES = /* @__PURE__ */ new Set(["class", "id", "title", "role", "aria-label", "aria-live", "aria-hidden", "aria-pressed", "aria-required", "alt", "src", "href", "target", "rel", "width", "height", "type", "placeholder", "maxlength", "data-movcues-action-id", "data-movcues-content", "data-movcues-theme-slot", "data-movcues-themed-presentation", "data-movcues-widget-type", "data-movcues-document-version", "data-movcues-node-id", "data-movcues-block-id", "data-movcues-sizing", "data-movcues-responsive-stack", "data-movcues-question-id", "data-movcues-question-type", "data-movcues-question-input", "data-movcues-option-id", "data-movcues-survey-action", "data-movcues-survey-controls", "data-movcues-survey-progress", "data-movcues-survey-progress-bar", "data-movcues-survey-step-id", "data-movcues-checklist-role", "data-movcues-checklist-item-id", "data-movcues-checklist-item-role", "data-movcues-checklist-view"]);
const BUILDER_BLOCKED_TAGS = /^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|FORM|INPUT|TEXTAREA|SELECT|VIDEO|AUDIO|SOURCE)$/i;
const BUILDER_UNSAFE_CSS = /@(?:import|charset|namespace|layer|supports|keyframes)\b|expression\s*\(|javascript\s*:|behavior\s*:|-moz-binding|(?:^|[;{}])\s*(?:animation|transition)\s*:|url\s*\(/i;
function builderImageUrlIsSafe(value) {
  return !value || !/[\u0000-\u0020\u007f]/.test(value) && /^(https?:\/\/|data:image\/(?:png|gif|jpeg|webp);base64,|\/)/i.test(value);
}
function builderLinkUrlIsSafe(value) {
  return !/[\u0000-\u001f\u007f]/.test(value) && /^(https?:\/\/|mailto:|tel:|\/|#|\?|\.\.?\/)/i.test(value.trim());
}
function builderInputTypeIsSafe(value) {
  return ["text", "radio", "checkbox", "number"].includes(value.toLowerCase());
}
function safeScopedBuilderCss(input) {
  const css = input.replace(/\/\*[\s\S]*?\*\//g, "").trim();
  if (BUILDER_UNSAFE_CSS.test(css)) return null;
  const rule = /([^{}]+)\{/g;
  let match;
  while ((match = rule.exec(css)) !== null) {
    const prelude = match[1].trim();
    if (!prelude || prelude.startsWith("@")) continue;
    if (prelude.split(",").some((selector) => !selector.trim().includes(".movcues-widget"))) return null;
  }
  return css;
}
const themePaint = /^(?:background(?:-color|-image|-position|-size|-repeat)?|color|border(?:-(?:top|bottom|left|right|color|width|style|radius))?|border-(?:top|bottom)-(?:left|right)-radius|box-shadow|text-shadow|outline(?:-color|-width|-style|-offset)?|accent-color|backdrop-filter)$/;
const themeType = /^(?:font(?:-family|-size|-weight|-style)?|line-height|letter-spacing|text-(?:align|transform|decoration|wrap|underline-offset)|white-space|overflow-wrap)$/;
const themeLayout = /^(?:display|box-sizing|gap|row-gap|column-gap|padding(?:-(?:inline|block|left|right|top|bottom))?|margin(?:-(?:inline|block|left|right|top|bottom))?|grid-template-(?:columns|rows|areas)|grid-(?:column|row|area|auto-columns|auto-rows)|(?:align|justify|place)-(?:items|content|self)|flex(?:-direction|-wrap|-grow|-shrink|-basis)?|min-(?:width|height)|max-width|width|aspect-ratio)$/;
function themeCssIsSafe(input) {
  const stripped = input.replace(/\/\*[\s\S]*?\*\//g, " ");
  if (input.length > 5e3 || /[\\<@]|\/\*|!\s*important|(?:url|image(?:-set)?|src|attr|element|paint|expression)\s*\(/i.test(stripped.replace(/@media\s*(?=\()/g, ""))) return false;
  const media = /@media\s*\(\s*(?:(?:min|max)-width:\s*\d{2,4}px|prefers-reduced-motion:\s*reduce)\s*\)\s*\{/g;
  const css = stripped.replace(media, "\n");
  if (css.includes("@")) return false;
  const rule = /([^{}]+)\{([^{}]*)\}/g;
  if (css.replace(rule, "").replace(/}/g, "").trim()) return false;
  let count = 0;
  let match;
  while ((match = rule.exec(css)) !== null) {
    const [, selectors, body] = match;
    const selectorList = selectors.trim().split(",");
    if (selectorList.some((selector) => !/^\.movcues-widget(?=$|[\s.:[>])(?:[\w\s.:[\]="'>-]|::(?:before|after))*$/.test(selector.trim()) || /:(?:host|has|not|is|where|slotted|part|visited)\b/i.test(selector))) return false;
    for (const declaration of body.split(";")) {
      if (!declaration.trim()) continue;
      const match2 = /^\s*([a-z-]+)\s*:\s*([^;]+?)\s*$/.exec(declaration);
      if (!match2 || ++count > 100) return false;
      const [, property2, value] = match2;
      if (/[!{}@]|\b(?:inherit|initial|unset|revert(?:-layer)?)\b/i.test(value)) return false;
      if (property2 === "content" && selectorList.every((selector) => /::(?:before|after)\s*$/.test(selector)) && /^(?:""|'')$/.test(value)) continue;
      if (property2 === "position" && value === "relative") continue;
      if (property2 === "height" && /^\d{1,3}px$/.test(value) && parseFloat(value) > 0 && parseFloat(value) <= 240 && selectorList.every((value2) => /::(?:before|after)\s*$/.test(value2))) continue;
      if (!themePaint.test(property2) && !themeType.test(property2) && !themeLayout.test(property2)) return false;
      if (property2 === "display" && !/^(?:block|inline-block|inline|flex|inline-flex|grid|inline-grid)$/.test(value)) return false;
      if (property2 === "font-size" && (value.match(/\d+(?:\.\d+)?px/g) ?? []).some((size) => parseFloat(size) < 10)) return false;
      if (/^(?:font|line-height|flex)/.test(property2) && /\b(?:0(?:[a-z%]+)?|reverse)\b/i.test(value)) return false;
      if (themeLayout.test(property2) && (/(?:^|[^\w-])-\d|\b(?:calc|clamp|var)\s*\(|\d(?:vw|vh|dvh|svh|lvh)\b/i.test(value) || (value.match(/\d+(?:\.\d+)?/g) ?? []).some((number2) => Number(number2) > 960))) return false;
    }
  }
  return count > 0;
}
function defaultThemeLayoutKey(html, css) {
  let key = 2166136261;
  const structure = html.replace(/>[^<]+</g, "><");
  for (const value of [structure, css]) for (let index = 0; index < value.length; index++) {
    key = Math.imul(key ^ value.charCodeAt(index), 16777619);
  }
  return key >>> 0;
}
const controlNames = {
  primaryButton: "primary",
  secondaryButton: "secondary",
  input: "input",
  selection: "selection",
  progress: "progress",
  closeButton: "close",
  checklistItem: "checklist-item",
  navigation: "navigation",
  validation: "validation"
};
const glassFinish = "linear-gradient(153deg, color-mix(in srgb, white 24%, var(--movcues-bg)), transparent 58%), linear-gradient(0deg, color-mix(in srgb, #94bcff 35%, var(--movcues-bg)), transparent 80%)";
function setVariable(element, name, value, unit = "") {
  if (value !== void 0) element.style.setProperty(`--movcues-${name}`, `${value}${unit}`);
}
function applyThemeStyles(element, design, checklist = false) {
  var _a;
  const { background, foreground, primary, spacing, siteTheme } = design.theme;
  setVariable(element, "bg", background);
  setVariable(element, "fg", foreground);
  setVariable(element, "primary", primary);
  setVariable(element, "theme-spacing", spacing, "px");
  if ((siteTheme == null ? void 0 : siteTheme.version) === 2 && siteTheme.surfaceFinish === "glass") {
    element.dataset.movcuesSurfaceFinish = "glass";
    setVariable(element, "surface-finish", glassFinish);
  } else if (element.dataset.movcuesSurfaceFinish) {
    delete element.dataset.movcuesSurfaceFinish;
    element.style.removeProperty("--movcues-surface-finish");
  }
  if (!siteTheme) return;
  const { colors, typography, radii, shadows } = siteTheme;
  setVariable(element, "surface", colors.surface);
  setVariable(element, "muted", colors.mutedText);
  setVariable(element, "border", colors.border);
  setVariable(element, "primary-fg", colors.primaryForeground);
  setVariable(element, "font-body", typography.bodyFontFamily);
  setVariable(element, "font-heading", typography.headingFontFamily);
  setVariable(element, "theme-radius", radii.lg, "px");
  setVariable(element, "button-radius", radii.md, "px");
  const { x, y, blur, spread, color: color2 } = shadows.md;
  setVariable(element, "theme-shadow", `${x}px ${y}px ${blur}px ${spread}px ${color2}`);
  if (!checklist || siteTheme.version === 2) {
    setVariable(element, "font-body-size", typography.bodyFontSize, "px");
    setVariable(element, "font-heading-size", typography.headingFontSize, "px");
    setVariable(element, "font-body-weight", typography.bodyFontWeight);
    setVariable(element, "font-heading-weight", typography.headingFontWeight);
    setVariable(element, "font-body-line-height", typography.bodyLineHeight);
    setVariable(element, "font-heading-line-height", typography.headingLineHeight);
  }
  if (siteTheme.version !== 2) return;
  element.dataset.movcuesTheme = "2";
  setVariable(element, "survey-body-size", typography.bodyFontSize, "px");
  if (siteTheme.motion === "off") element.dataset.movcuesMotion = "off";
  setVariable(element, "focus", siteTheme.focusColor ?? colors.primary);
  if (siteTheme.width !== void 0) {
    element.dataset.movcuesThemedWidth = "";
    setVariable(element, "theme-width", siteTheme.width, "px");
  }
  for (const control of Object.keys(controlNames)) {
    const settings = (_a = siteTheme.shared) == null ? void 0 : _a[control];
    if (!settings) continue;
    const name = controlNames[control];
    setVariable(element, `${name}-radius`, settings.radius, "px");
    setVariable(element, `${name}-height`, settings.minHeight, "px");
    setVariable(element, `${name}-bg`, settings.background);
    setVariable(element, name === "primary" ? "primary-fg" : `${name}-fg`, settings.foreground);
  }
}
function mountThemePresentation(surface, root, presentation, authoredSource = false) {
  if ((presentation == null ? void 0 : presentation.version) !== 1 || presentation.html !== void 0 || typeof presentation.css !== "string" || !themeCssIsSafe(presentation.css)) return;
  surface.classList.add("movcues-widget");
  const style = document.createElement("style");
  style.textContent = `${authoredSource ? `@layer movcues-presentation{${presentation.css}}` : presentation.css}
.movcues-widget[hidden],.movcues-widget [hidden]{display:none!important}`;
  root.append(style);
}
function styleRuntimeClose(button, theme) {
  var _a;
  const control = (theme == null ? void 0 : theme.version) === 2 ? (_a = theme.shared) == null ? void 0 : _a.closeButton : void 0;
  if ((theme == null ? void 0 : theme.version) !== 2) return;
  button.style.minHeight = `${(control == null ? void 0 : control.minHeight) ?? 24}px`;
  button.style.minWidth = button.style.minHeight;
  button.style.borderRadius = `${(control == null ? void 0 : control.radius) ?? 7}px`;
  button.style.background = (control == null ? void 0 : control.background) ?? "transparent";
  button.style.color = (control == null ? void 0 : control.foreground) ?? theme.colors.text;
}
const THEME_RUNTIME_CSS = `
  .card[data-movcues-theme="2"]:not(.builder-card) {
    padding:var(--movcues-theme-spacing,18px);border-radius:var(--movcues-theme-radius);border-color:var(--movcues-border);
    box-shadow:var(--movcues-theme-shadow);font:var(--movcues-font-body-weight) var(--movcues-font-body-size)/var(--movcues-font-body-line-height) var(--movcues-font-body);
  }
  .card[data-movcues-surface-finish="glass"]:not(.builder-card),
  .movcues-widget[data-movcues-surface-finish="glass"] {
    background-image:var(--movcues-surface-finish);
  }
  [data-movcues-theme="2"] .legacy-content h2,
  .movcues-widget:where([data-movcues-theme="2"]) :is([data-movcues-checklist-role="title"],[data-movcues-checklist-role="completion-title"]){
    font:var(--movcues-font-heading-weight) var(--movcues-font-heading-size)/var(--movcues-font-heading-line-height) var(--movcues-font-heading);
  }
  .movcues-widget:where([data-movcues-theme="2"]) :is([data-movcues-checklist-role="description"],[data-movcues-checklist-role="completion-description"]){
    font:var(--movcues-font-body-weight) var(--movcues-font-body-size)/var(--movcues-font-body-line-height) var(--movcues-font-body);
  }
  .card[data-movcues-theme="2"] :is(.legacy-content,.builder-content) {overflow-wrap:anywhere}
  .card[data-movcues-theme="2"]:not(.banner) .builder-content > .movcues-widget {max-height:calc(100dvh - 32px);overflow:auto;scrollbar-width:thin}
  :where([data-movcues-theme="2"]) :is(button,input,textarea,select,[tabindex]):focus-visible {
    outline:2px solid var(--movcues-focus);outline-offset:2px;
  }
  :where([data-movcues-theme="2"]) .legacy-content .primary {min-height:var(--movcues-primary-height,32px);border-radius:var(--movcues-primary-radius,var(--movcues-button-radius));background:var(--movcues-primary-bg,var(--movcues-primary));color:var(--movcues-primary-fg)}
  :where([data-movcues-theme="2"]) .legacy-content .secondary {min-height:var(--movcues-secondary-height,32px);border-radius:var(--movcues-secondary-radius,var(--movcues-button-radius));background:var(--movcues-secondary-bg,transparent);color:var(--movcues-secondary-fg,inherit)}
  .card[data-movcues-theme="2"] > footer .secondary {
    min-height:var(--movcues-navigation-height,36px);border-radius:var(--movcues-navigation-radius,var(--movcues-button-radius));border-color:var(--movcues-border);
    background:var(--movcues-navigation-bg,var(--movcues-surface));color:var(--movcues-navigation-fg,var(--movcues-fg));
  }
  .movcues-widget:where([data-movcues-theme="2"]) .movcues-checklist-progress-track {
    height:var(--movcues-progress-height,4px);border-radius:var(--movcues-progress-radius,4px);background:var(--movcues-progress-bg,var(--movcues-border));
  }
  .movcues-widget:where([data-movcues-theme="2"]) .movcues-checklist-progress-fill {
    background:var(--movcues-progress-fg,var(--movcues-primary));
  }
  .movcues-widget:where([data-movcues-theme="2"]) .movcues-checklist__item {
    min-height:var(--movcues-checklist-item-height,36px);border-radius:var(--movcues-checklist-item-radius,var(--movcues-button-radius));
    background:var(--movcues-checklist-item-bg,var(--movcues-surface));color:var(--movcues-checklist-item-fg,var(--movcues-fg));
  }
  .movcues-widget[data-movcues-themed-width]:where(:not(:has([data-movcues-checklist-view="launcher"].is-active))) {
    min-width:0;width:var(--movcues-theme-width,360px);
  }
  .movcues-widget:where([data-movcues-theme="2"]) [data-movcues-checklist-role="dismiss"] {
    min-height:var(--movcues-close-height,24px);border-radius:var(--movcues-close-radius,var(--movcues-button-radius));
    background:var(--movcues-close-bg,transparent);color:var(--movcues-close-fg,var(--movcues-fg));
  }
  [data-movcues-motion="off"] *,[data-movcues-motion="off"]::after {animation:none!important;transition:none!important}
  @media(prefers-reduced-motion:reduce){[data-movcues-theme="2"] *,[data-movcues-theme="2"]::after{animation:none!important;transition:none!important}}
`;
const ORDINARY_BUTTON_ACTIONS = [
  { type: "dismiss", label: "Dismiss", contexts: ["widget", "guide"], requiredConfiguration: [], runtimeRequirement: "dismiss" },
  { type: "next_step", label: "Next step", contexts: ["guide"], requiredConfiguration: [], runtimeRequirement: "guide_advance" },
  { type: "previous_step", label: "Previous step", contexts: ["guide"], requiredConfiguration: [], runtimeRequirement: "guide_back" },
  { type: "open_url", label: "Open URL", contexts: ["widget", "guide"], requiredConfiguration: ["url"], runtimeRequirement: "navigation" },
  { type: "track_event", label: "Track event", contexts: ["widget", "guide"], requiredConfiguration: ["eventName"], runtimeRequirement: "analytics" }
];
const ORDINARY_ACTION_ID_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{2,63}$/;
function ordinaryButtonActionsFor(context) {
  return ORDINARY_BUTTON_ACTIONS.filter((action) => action.contexts.includes(context));
}
function ordinaryButtonActionErrors(value, context) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return ["Action configuration is missing."];
  const action = value;
  const definition = ORDINARY_BUTTON_ACTIONS.find((candidate) => candidate.type === action.type);
  if (!definition) return ["Action type is unsupported."];
  if (!definition.contexts.includes(context)) return [`${definition.label} is only supported by Guides.`];
  if (definition.type === "open_url" && (typeof action.url !== "string" || action.url.length > 2e3 || !/^https?:\/\//i.test(action.url))) return ["Open URL actions must use a complete HTTP(S) URL."];
  if (definition.type === "track_event" && (typeof action.eventName !== "string" || !action.eventName.trim() || action.eventName.length > 200 || /[\u0000-\u001f\u007f]/.test(action.eventName))) return ["Track event actions require an event name of 1-200 characters."];
  return [];
}
function resolveOrdinaryButtonAction(id, value, context) {
  if (!ORDINARY_ACTION_ID_PATTERN.test(id) || ordinaryButtonActionErrors(value, context).length) return null;
  const candidate = value;
  if (candidate.id !== void 0 && candidate.id !== id) return null;
  if (candidate.type === "open_url") return { id, type: "open_url", url: candidate.url };
  if (candidate.type === "track_event") return { id, type: "track_event", eventName: candidate.eventName };
  return { id, type: candidate.type };
}
function mountBuilderContent(root, card, builder, callbacks, allowSurveyInputs = false, actionContext = "widget", presentation) {
  const html = sanitizeBuilderHtml(builder.html, allowSurveyInputs);
  const css = safeBuilderCss(builder.css);
  if (!html || css === null) return false;
  let style = root.querySelector("style[data-movcues-builder-style]");
  if (!style) {
    style = document.createElement("style");
    style.dataset.movcuesBuilderStyle = "";
    root.appendChild(style);
  }
  const surface = html.find((node) => node instanceof HTMLElement && node.matches(".movcues-widget"));
  const resolved = resolveBuilderPresentation(builder, surface, presentation, actionContext);
  style.textContent = builderPreviewCss(css, resolved.css, resolved.mode === "css" && isSourceBuilder(builder));
  const content = document.createElement("div");
  content.className = "builder-content";
  content.dataset.movcuesBuilderSurface = "";
  content.append(...html);
  card.appendChild(content);
  card.classList.add("builder-card");
  card.addEventListener("click", (event) => {
    var _a, _b;
    const target = event.target instanceof Element ? event.target.closest("[data-movcues-action-id]") : null;
    if (!target || !card.contains(target)) return;
    const actionId = target.dataset.movcuesActionId;
    if (actionId === "primary") callbacks.onPrimary();
    else if (actionId === "secondary") callbacks.onSecondary();
    else {
      const action = findOnsiteAction(builder, actionId ?? "", actionContext);
      if (action) (_b = callbacks.onActionId) == null ? void 0 : _b.call(callbacks, action, ((_a = target.textContent) == null ? void 0 : _a.trim()) ?? "");
    }
  });
  return true;
}
function getBuilderWidgetPresentation(builder) {
  const local = builder == null ? void 0 : builder.projectData.widgetPresentation;
  if ((local == null ? void 0 : local.version) !== 1 || local.html !== void 0 || typeof local.css !== "string" || !themeCssIsSafe(local.css)) return;
  return { version: 1, css: local.css };
}
function resolveBuilderPresentation(builder, surface, presentation, actionContext = "widget") {
  presentation = getBuilderWidgetPresentation(builder) ?? presentation;
  if (!presentation) return { mode: "none", css: "" };
  if (presentation.version !== 1 || typeof presentation.css !== "string" || !themeCssIsSafe(presentation.css)) {
    return { mode: "incompatible", css: "", reason: "stylesheet" };
  }
  if (presentation.html === void 0) return { mode: "css", css: presentation.css };
  if (isSourceBuilder(builder) || actionContext !== "widget") {
    return { mode: "incompatible", css: "", reason: "authored" };
  }
  const hasTemplateStyle = builder.projectData.defaultThemeStyle !== void 0 && builder.projectData.defaultThemeStyle === defaultThemeLayoutKey("", builder.css);
  if (!hasTemplateStyle && builder.projectData.defaultThemeLayout !== defaultThemeLayoutKey(builder.html, builder.css)) {
    return { mode: "incompatible", css: "", reason: "layout" };
  }
  if (!surface || !applyThemeLayout(surface, presentation.html)) {
    return { mode: "incompatible", css: "", reason: "content" };
  }
  return { mode: "layout", css: presentation.css };
}
function isSourceBuilder(builder) {
  var _a;
  return ((_a = builder.projectData.movcues) == null ? void 0 : _a.authoringSurface) === "source";
}
function builderPreviewCss(css, themeCss = "", authoredSource = false) {
  return authoredSource && themeCss ? `@layer movcues-presentation{${themeCss}}
${css}
${ISOLATION_CSS}` : `${css}
${themeCss}
${ISOLATION_CSS}`;
}
function applyThemeLayout(source, html) {
  var _a;
  if (typeof html !== "string" || html.length > 2400) return false;
  const template = document.createElement("template");
  template.innerHTML = html;
  const layout = template.content.firstElementChild;
  if (!(layout instanceof HTMLElement) || template.content.childElementCount !== 1 || !layout.matches(".movcues-widget") || layout.dataset.movcuesWidgetType !== source.dataset.movcuesWidgetType || layout.dataset.movcuesDocumentVersion !== "1" || ((_a = template.content.textContent) == null ? void 0 : _a.trim())) return false;
  const elements = Array.from(template.content.querySelectorAll("*"));
  if (elements.length > 32 || elements.some((element) => !/^(?:DIV|SECTION|HEADER|H[1-4]|P|SPAN|BR|HR)$/.test(element.tagName) || element.hasAttribute("data-movcues-content") && element === layout || element.getAttributeNames().some((name) => !/^(?:class|aria-hidden|data-movcues-(?:content|widget-type|document-version))$/.test(name)) || element.hasAttribute("aria-hidden") && (element === layout || element.childNodes.length || element.hasAttribute("data-movcues-content")))) return false;
  const slots = ["heading", "body", "image", "primary", "secondary"];
  const containers = slots.map((slot) => layout.querySelectorAll(`[data-movcues-content="${slot}"]`));
  if (containers.some((nodes) => nodes.length !== 1 || nodes[0].childNodes.length || !nodes[0].matches("div,span")) || layout.querySelectorAll("[data-movcues-content]").length !== slots.length) return false;
  const roles = [
    '[data-movcues-content="heading"]',
    '[data-movcues-content="body"]',
    "img",
    'button:is(.movcues-button--primary,[data-movcues-action-id="primary"])',
    'button:is(.movcues-button--secondary,.movcues-button--outline,[data-movcues-action-id="secondary"])'
  ];
  const matches = roles.map((selector) => Array.from(source.querySelectorAll(selector)));
  matches[2] = matches[2].filter((image) => !matches[0].concat(matches[1]).some((copy) => copy.contains(image)));
  if (matches.some((nodes) => nodes.length > 1)) return false;
  const sources = matches.map((nodes) => nodes[0]);
  const present = sources.filter(Boolean);
  if (new Set(present).size !== present.length) return false;
  const compatible = (element) => present.includes(element) || element.matches(".movcues-cell") && Array.from(element.childNodes).every((node) => {
    var _a2;
    return node instanceof Element ? compatible(node) : !((_a2 = node.textContent) == null ? void 0 : _a2.trim());
  });
  if (!Array.from(source.childNodes).every((node) => {
    var _a2;
    return node instanceof Element ? compatible(node) : !((_a2 = node.textContent) == null ? void 0 : _a2.trim());
  })) return false;
  containers.forEach((nodes, index) => {
    const slot = nodes[0];
    const node = sources[index];
    if (!node) {
      slot.remove();
      return;
    }
    slot.dataset.movcuesThemeSlot = slot.dataset.movcuesContent;
    delete slot.dataset.movcuesContent;
    slot.append(node);
  });
  source.classList.add(...layout.classList);
  source.setAttribute("data-movcues-themed-presentation", "");
  source.replaceChildren(...layout.childNodes);
  return true;
}
const ISOLATION_CSS = `[data-movcues-themed-presentation] [hidden]{display:none!important}[data-movcues-builder-surface]{position:relative;overflow:visible;contain:layout style}[data-movcues-builder-surface]>.movcues-widget{position:relative!important;inset:auto!important}`;
function sanitizeBuilderHtml(input, allowSurveyInputs = false) {
  const template = document.createElement("template");
  template.innerHTML = input;
  for (const element of Array.from(template.content.querySelectorAll("*"))) {
    const allowedTag = BUILDER_ALLOWED_TAGS.has(element.tagName) || allowSurveyInputs && BUILDER_SURVEY_INPUT_TAGS.has(element.tagName);
    if (!allowedTag) {
      if (BUILDER_BLOCKED_TAGS.test(element.tagName)) element.remove();
      else element.replaceWith(...Array.from(element.childNodes));
      continue;
    }
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase();
      if (!BUILDER_ALLOWED_ATTRIBUTES.has(name) || name.startsWith("on") || /javascript\s*:/i.test(attribute.value)) element.removeAttribute(attribute.name);
    }
    const action = element.getAttribute("data-movcues-action-id");
    if (action && action !== "primary" && action !== "secondary" && !/^[A-Za-z][A-Za-z0-9_-]{2,63}$/.test(action)) element.removeAttribute("data-movcues-action-id");
    const surveyAction = element.getAttribute("data-movcues-survey-action");
    if (surveyAction && surveyAction !== "back" && surveyAction !== "next" && surveyAction !== "submit") element.removeAttribute("data-movcues-survey-action");
    if (element.tagName === "IMG") {
      const source = element.getAttribute("src") ?? "";
      if (!builderImageUrlIsSafe(source)) element.removeAttribute("src");
    }
    if (element.hasAttribute("src") && element.tagName !== "IMG") element.removeAttribute("src");
    if (element.tagName === "A") {
      const href = element.getAttribute("href") ?? "";
      if (!builderLinkUrlIsSafe(href)) element.removeAttribute("href");
      const target = element.getAttribute("target");
      if (target && target !== "_blank" && target !== "_self") element.removeAttribute("target");
      if (target === "_blank") element.setAttribute("rel", "noopener noreferrer");
    } else {
      element.removeAttribute("href");
      element.removeAttribute("target");
      element.removeAttribute("rel");
    }
    if (element.tagName === "INPUT") {
      const type = (element.getAttribute("type") ?? "text").toLowerCase();
      if (!builderInputTypeIsSafe(type)) element.setAttribute("type", "text");
    }
  }
  const root = template.content.querySelector(".movcues-widget");
  if (!root) return null;
  for (const slot of ["primary", "secondary"]) {
    const actions = Array.from(template.content.querySelectorAll(`[data-movcues-action-id="${slot}"]`));
    actions.slice(1).forEach((action) => action.remove());
  }
  return Array.from(template.content.childNodes);
}
function findOnsiteAction(builder, id, context) {
  const movcues = builder.projectData.movcues;
  const bindings = movcues && typeof movcues === "object" ? movcues.actionBindings : null;
  const candidate = bindings && typeof bindings === "object" ? bindings[id] : null;
  const action = resolveOrdinaryButtonAction(id, candidate, context);
  if ((action == null ? void 0 : action.type) === "open_url" && !builderLinkUrlIsSafe(action.url)) return null;
  return action;
}
function safeBuilderCss(input) {
  return safeScopedBuilderCss(input);
}
const WIDGET_SIZE_CONSTRAINTS = {
  anchored_card: { width: { default: 320, min: 240, max: 480 }, height: { allowFixed: true, min: 120, max: 700 }, viewportGutter: 24 },
  toast: { width: { default: 380, min: 280, max: 520 }, height: {}, viewportGutter: 24 },
  cursor_follow: { width: { default: 280, min: 200, max: 360 }, height: {}, viewportGutter: 24 },
  modal: { width: { default: 600, min: 320, max: 960, allowFull: true }, height: { allowFixed: true, allowViewport: true, min: 200, max: 900 }, viewportGutter: 24 },
  slideout: { width: { default: 400, min: 320, max: 640 }, height: { allowFixed: true, allowViewport: true, min: 240, max: 900 }, viewportGutter: 24 },
  hotspot: { width: { default: 300, min: 220, max: 420 }, height: {}, viewportGutter: 24 },
  banner: { width: { default: "full" }, height: {}, viewportGutter: 0 },
  survey: { width: { default: 700, min: 320, max: 960, allowFull: true }, height: { allowFixed: true, allowViewport: true, min: 200, max: 900 }, viewportGutter: 24 }
};
function normalizeWidgetSize(widgetType, design) {
  var _a, _b, _c;
  const constraint = WIDGET_SIZE_CONSTRAINTS[widgetType];
  if (widgetType === "banner") return { width: { mode: "full" }, height: { mode: "auto" } };
  const legacyValue = design.width === "sm" ? constraint.width.min : design.width === "lg" ? constraint.width.max : constraint.width.default;
  const requestedWidth = (_a = design.size) == null ? void 0 : _a.width;
  const themeWidth = ((_b = design.theme.siteTheme) == null ? void 0 : _b.version) === 2 ? design.theme.siteTheme.width : void 0;
  const inheritedWidth = (requestedWidth == null ? void 0 : requestedWidth.value) === void 0 || requestedWidth.value === constraint.width.default;
  const width = (requestedWidth == null ? void 0 : requestedWidth.mode) === "full" && constraint.width.allowFull ? { mode: "full" } : { mode: "fixed", value: clamp$1((inheritedWidth ? themeWidth : requestedWidth == null ? void 0 : requestedWidth.value) ?? (requestedWidth == null ? void 0 : requestedWidth.value) ?? legacyValue, constraint.width.min, constraint.width.max) };
  const requestedHeight = (_c = design.size) == null ? void 0 : _c.height;
  const height = (requestedHeight == null ? void 0 : requestedHeight.mode) === "fixed" && constraint.height.allowFixed ? { mode: "fixed", value: clamp$1(requestedHeight.value ?? constraint.height.min, constraint.height.min, constraint.height.max) } : (requestedHeight == null ? void 0 : requestedHeight.mode) === "viewport" && constraint.height.allowViewport ? { mode: "viewport" } : { mode: "auto" };
  return { width, height };
}
function applyWidgetSizeEnvelope(card, widgetType, design) {
  const constraint = WIDGET_SIZE_CONSTRAINTS[widgetType];
  const size = normalizeWidgetSize(widgetType, design);
  const gutter = Math.max(24, constraint.viewportGutter);
  card.dataset.sizeWidth = size.width.mode;
  card.dataset.sizeHeight = size.height.mode;
  if (size.width.mode === "full") {
    card.style.width = widgetType === "banner" ? "100%" : `calc(100vw - ${gutter}px)`;
    card.style.minWidth = "0";
    card.style.maxWidth = "none";
  } else {
    card.style.width = `${size.width.value}px`;
    card.style.minWidth = `min(${constraint.width.min}px, calc(100vw - ${gutter}px))`;
    card.style.maxWidth = `min(${constraint.width.max}px, calc(100vw - ${gutter}px))`;
  }
  card.style.height = size.height.mode === "fixed" ? `${size.height.value}px` : size.height.mode === "viewport" ? `calc(100vh - ${gutter}px)` : "auto";
  card.style.maxHeight = `calc(100vh - ${gutter}px)`;
  card.style.overflow = "visible";
}
function applyBuilderSizeContent(card, widgetType, design) {
  var _a;
  const content = card.querySelector(".builder-content");
  const widget = content == null ? void 0 : content.querySelector(":scope > .movcues-widget");
  if (!content || !widget) return;
  const size = normalizeWidgetSize(widgetType, design);
  const fillsHeight = size.height.mode !== "auto";
  content.style.width = "100%";
  content.style.height = fillsHeight ? "100%" : "auto";
  widget.style.setProperty("box-sizing", "border-box");
  if (widgetType === "banner") widget.style.setProperty("width", "100%", "important");
  widget.style.setProperty("min-width", "0", "important");
  widget.style.setProperty("max-width", "100%", "important");
  if (((_a = design.theme.siteTheme) == null ? void 0 : _a.version) === 2 && !fillsHeight && widgetType !== "banner") {
    widget.style.setProperty("max-height", "calc(100dvh - 32px)", "important");
    widget.style.setProperty("overflow", "auto");
    return;
  }
  widget.style.setProperty("height", fillsHeight ? "100%" : "auto", "important");
  widget.style.setProperty("max-height", fillsHeight ? "100%" : "none", "important");
}
function clamp$1(value, min, max) {
  return Math.min(max, Math.max(min, Number.isFinite(value) ? Math.round(value) : min));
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
const SCROLL_KEYS = /* @__PURE__ */ new Set(["ArrowDown", "ArrowLeft", "ArrowRight", "ArrowUp", "End", "Home", "PageDown", "PageUp", " "]);
let scrollLockCount = 0;
let scrollLockCleanup = null;
class AnchoredTargetBackdrop {
  constructor(root, card, behavior, design, onDismiss) {
    this.panels = [];
    this.releaseScrollLock = lockDocumentScroll();
    const opacity = finiteClamp(behavior.backdropOpacity ?? 0.45, 0, 1);
    this.panels = PANEL_NAMES.map((name) => {
      const panel = document.createElement("div");
      panel.dataset.movcuesTargetBackdrop = name;
      panel.style.cssText = `position:fixed;box-sizing:border-box;background:rgba(0,0,0,${opacity});pointer-events:auto`;
      if (behavior.closeOnBackdrop && behavior.dismissible) panel.addEventListener("click", onDismiss);
      root.insertBefore(panel, card);
      return panel;
    });
    this.highlight = document.createElement("div");
    this.highlight.dataset.movcuesTargetHighlight = "";
    this.highlight.style.cssText = "position:fixed;box-sizing:border-box;border-radius:4px;pointer-events:none";
    this.highlight.style.outline = `2px solid ${design.theme.primary}`;
    root.insertBefore(this.highlight, card);
  }
  update(rect) {
    positionSpotlight(this.panels, rect);
    setRect(this.highlight, rect.left, rect.top, Math.max(0, rect.width), Math.max(0, rect.height));
  }
  setHidden(hidden) {
    var _a;
    if (hidden) {
      (_a = this.releaseScrollLock) == null ? void 0 : _a.call(this);
      this.releaseScrollLock = null;
    } else if (!this.releaseScrollLock) this.releaseScrollLock = lockDocumentScroll();
    const visibility = hidden ? "hidden" : "";
    this.panels.forEach((panel) => {
      panel.style.visibility = visibility;
    });
    this.highlight.style.visibility = visibility;
  }
  destroy() {
    var _a;
    (_a = this.releaseScrollLock) == null ? void 0 : _a.call(this);
    this.releaseScrollLock = null;
    this.panels.forEach((panel) => panel.remove());
    this.panels = [];
    this.highlight.remove();
  }
}
function lockDocumentScroll() {
  var _a;
  scrollLockCount += 1;
  if (scrollLockCount === 1) {
    const rootStyle = captureProperty(document.documentElement.style, "overflow");
    const bodyStyle = document.body ? captureProperty(document.body.style, "overflow") : null;
    document.documentElement.style.setProperty("overflow", "hidden", "important");
    (_a = document.body) == null ? void 0 : _a.style.setProperty("overflow", "hidden", "important");
    const preventScroll = (event) => {
      const delta = event instanceof WheelEvent ? event.deltaY : 0;
      if (event.composedPath().some((node) => node instanceof HTMLElement && node !== document.body && node !== document.documentElement && /auto|scroll/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight && (!delta || (delta > 0 ? node.scrollTop + node.clientHeight < node.scrollHeight : node.scrollTop > 0)))) return;
      if (event.cancelable) event.preventDefault();
    };
    const preventScrollKey = (event) => {
      if (!SCROLL_KEYS.has(event.key) || event.composedPath().some(isEditableControl)) return;
      if (event.cancelable) event.preventDefault();
    };
    document.addEventListener("wheel", preventScroll, { capture: true, passive: false });
    document.addEventListener("touchmove", preventScroll, { capture: true, passive: false });
    document.addEventListener("keydown", preventScrollKey, true);
    scrollLockCleanup = () => {
      document.removeEventListener("wheel", preventScroll, true);
      document.removeEventListener("touchmove", preventScroll, true);
      document.removeEventListener("keydown", preventScrollKey, true);
      restoreProperty(document.documentElement.style, "overflow", rootStyle);
      if (bodyStyle && document.body) restoreProperty(document.body.style, "overflow", bodyStyle);
    };
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    scrollLockCount = Math.max(0, scrollLockCount - 1);
    if (scrollLockCount === 0) {
      scrollLockCleanup == null ? void 0 : scrollLockCleanup();
      scrollLockCleanup = null;
    }
  };
}
function isEditableControl(target) {
  return target instanceof Element && Boolean(target.closest("input,textarea,select,button,[contenteditable]:not([contenteditable='false'])"));
}
function captureProperty(style, property2) {
  return { value: style.getPropertyValue(property2), priority: style.getPropertyPriority(property2) };
}
function restoreProperty(style, property2, captured) {
  if (captured.value) style.setProperty(property2, captured.value, captured.priority);
  else style.removeProperty(property2);
}
function finiteClamp(value, minimum, maximum) {
  return Number.isFinite(value) ? Math.max(minimum, Math.min(value, maximum)) : minimum;
}
function findTarget(target) {
  if (!target) return null;
  for (const selector of [target.primarySelector, ...target.fallbackSelectors]) {
    try {
      const matches = document.querySelectorAll(selector);
      if (matches.length === 1) return matches[0];
    } catch {
    }
  }
  return null;
}
function waitForTarget(target, onFound, onUnavailable, timeoutMs = 5e3) {
  const immediate = findTarget(target);
  if (immediate) {
    onFound(immediate);
    return () => void 0;
  }
  let stopped = false;
  let observer = null;
  let timer = 0;
  let frameId = null;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    observer == null ? void 0 : observer.disconnect();
    clearTimeout(timer);
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
  };
  const check = () => {
    if (stopped) return;
    const element = findTarget(target);
    if (element) {
      stop();
      onFound(element);
    }
  };
  const scheduleCheck = () => {
    if (stopped || frameId !== null) return;
    frameId = requestAnimationFrame(() => {
      frameId = null;
      check();
    });
  };
  if (typeof MutationObserver === "undefined" || !document.documentElement) {
    timer = window.setTimeout(() => {
      stop();
      onUnavailable();
    }, timeoutMs);
    return stop;
  }
  observer = new MutationObserver(scheduleCheck);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  timer = window.setTimeout(() => {
    if (!stopped) {
      stop();
      onUnavailable();
    }
  }, timeoutMs);
  return stop;
}
function buildCard(root, content, design, behavior, callbacks, builder, widgetType) {
  var _a, _b, _c, _d;
  const card = document.createElement("section");
  card.className = "card";
  applyThemeStyles(card, design);
  card.dataset.width = design.width;
  card.dataset.radius = design.theme.borderRadius;
  if (widgetType) applyWidgetSizeEnvelope(card, widgetType, design);
  const theme = design.theme.siteTheme;
  const presentation = callbacks.ordinaryActionContext === "guide" ? (_a = theme == null ? void 0 : theme.presentations) == null ? void 0 : _a.guide : widgetType ? (_b = theme == null ? void 0 : theme.presentations) == null ? void 0 : _b[widgetType] : void 0;
  const mountedBuilder = Boolean(builder && mountBuilderContent(root, card, builder, callbacks, widgetType === "survey", callbacks.ordinaryActionContext ?? "widget", presentation));
  if (mountedBuilder && widgetType) applyBuilderSizeContent(card, widgetType, design);
  if (!mountedBuilder) {
    const primary = content.primaryAction ? `<button class="primary" data-primary>${escapeText(content.primaryAction.label)}</button>` : "";
    const secondary = content.secondaryAction ? `<button class="secondary" data-secondary>${escapeText(content.secondaryAction.label)}</button>` : "";
    card.insertAdjacentHTML("beforeend", `<div class="legacy-content"><h2>${escapeText(content.heading)}</h2><p>${escapeText(content.body)}</p><footer>${secondary}${primary}</footer></div>`);
    (_c = card.querySelector("[data-primary]")) == null ? void 0 : _c.addEventListener("click", callbacks.onPrimary);
    (_d = card.querySelector("[data-secondary]")) == null ? void 0 : _d.addEventListener("click", callbacks.onSecondary);
    const surface = card.querySelector(".legacy-content");
    if (surface && widgetType !== "survey" && !(presentation == null ? void 0 : presentation.html)) mountThemePresentation(surface, root, presentation);
  }
  if (behavior.dismissible && behavior.showCloseButton !== false) mountRuntimeDismissControl(card, callbacks.onDismiss, design.theme.siteTheme);
  root.appendChild(card);
  if (mountedBuilder && widgetType && widgetType !== "banner") fitBuilderWidthEnvelope(card);
  if (mountedBuilder && widgetType === "anchored_card") fitAnchoredBuilderEnvelope(card);
  return card;
}
function mountRuntimeDismissControl(card, onDismiss, theme) {
  const chrome = document.createElement("div");
  chrome.className = "movcues-runtime-chrome";
  chrome.dataset.movcuesRuntimeChrome = "dismiss";
  chrome.style.setProperty("position", "absolute", "important");
  chrome.style.setProperty("inset", "0", "important");
  chrome.style.setProperty("z-index", "2", "important");
  chrome.style.setProperty("pointer-events", "none", "important");
  const chromeRoot = chrome.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `:host{all:initial;color:inherit}button{position:absolute;top:7px;right:8px;display:block;box-sizing:border-box;flex:none;margin:0;border:0;border-radius:7px;padding:3px 7px;background:transparent;color:inherit;font:20px/1 ui-sans-serif,system-ui,sans-serif;cursor:pointer;pointer-events:auto}`;
  const close = document.createElement("button");
  close.type = "button";
  close.className = "movcues-runtime-close";
  close.dataset.dismiss = "";
  close.setAttribute("aria-label", "Dismiss");
  close.textContent = "×";
  styleRuntimeClose(close, theme);
  if ((theme == null ? void 0 : theme.version) === 2) {
    chrome.style.setProperty("--movcues-focus", theme.focusColor ?? theme.colors.text);
    style.textContent += "button:focus-visible{outline:2px solid var(--movcues-focus);outline-offset:2px}";
  }
  close.addEventListener("click", onDismiss);
  chromeRoot.append(style, close);
  card.appendChild(chrome);
}
function fitAnchoredBuilderEnvelope(card) {
  const widget = card.querySelector(".builder-content > .movcues-widget");
  if (!widget) return;
  const cardRect = card.getBoundingClientRect();
  const widgetRect = widget.getBoundingClientRect();
  if (widgetRect.width > 0 && cardRect.width - widgetRect.width > 0.5) card.style.width = `${Math.ceil(widgetRect.width)}px`;
  if (widgetRect.height > 0 && cardRect.height - widgetRect.height > 0.5) card.style.height = `${Math.ceil(widgetRect.height)}px`;
}
function fitBuilderWidthEnvelope(card) {
  const widget = card.querySelector(".builder-content > .movcues-widget");
  if (!widget) return;
  const widgetRect = widget.getBoundingClientRect();
  if (widgetRect.width <= 0) return;
  card.style.width = `${Math.ceil(widgetRect.width)}px`;
  card.style.minWidth = "0";
}
class AnchoredCardRenderer {
  constructor() {
    this.cleanup = [];
  }
  render(root, target, content, design, behavior, callbacks, builder, widgetType) {
    var _a;
    this.destroy();
    const card = buildCard(root, content, design, behavior, callbacks, builder, widgetType);
    const pointer = ((_a = behavior.pointer) == null ? void 0 : _a.enabled) === false ? null : buildPointer(card, design, behavior);
    const backdrop = behavior.backdrop ? new AnchoredTargetBackdrop(root, card, behavior, design, callbacks.onDismiss) : null;
    let frameId = null;
    let destroyed = false;
    let hidden = false;
    let resolvedPlacement = null;
    let cardSize = null;
    let measureCard = true;
    let lastLeft = null;
    let lastTop = null;
    const setHidden = (next) => {
      if (hidden === next) return;
      hidden = next;
      card.style.visibility = next ? "hidden" : "";
      card.style.pointerEvents = next ? "none" : "";
      backdrop == null ? void 0 : backdrop.setHidden(next);
    };
    const update = () => {
      var _a2;
      if (destroyed) return;
      if (!target.isConnected) {
        setHidden(true);
        (_a2 = callbacks.onTargetDetached) == null ? void 0 : _a2.call(callbacks);
        return;
      }
      const rect = target.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        setHidden(true);
        return;
      }
      backdrop == null ? void 0 : backdrop.update(rect);
      if (measureCard || !cardSize) {
        const bounds2 = card.getBoundingClientRect();
        cardSize = { width: bounds2.width, height: bounds2.height };
        measureCard = false;
      }
      const bounds = cardSize;
      if (!resolvedPlacement) resolvedPlacement = resolvePlacement(rect, bounds, behavior);
      const coordinates = coordinatesFor(rect, bounds, behavior, resolvedPlacement);
      const naturalCardRect = rectAt(coordinates.left, coordinates.top, bounds.width, bounds.height);
      if (!intersectsViewport(rect) && !intersectsViewport(naturalCardRect)) {
        setHidden(true);
        return;
      }
      setHidden(false);
      const left = clampHorizontally(coordinates.left, bounds.width);
      if (pointer) positionPointer(pointer, rect, bounds, left, coordinates.top, resolvedPlacement, behavior);
      if (left !== lastLeft) {
        lastLeft = left;
        card.style.left = `${left}px`;
      }
      if (coordinates.top !== lastTop) {
        lastTop = coordinates.top;
        card.style.top = `${coordinates.top}px`;
      }
    };
    const schedule = (reconsiderPlacement = false, remeasureCard = false) => {
      if (destroyed) return;
      if (reconsiderPlacement && isAutomaticPlacement(behavior)) resolvedPlacement = null;
      if (remeasureCard) measureCard = true;
      if (frameId !== null) return;
      frameId = requestAnimationFrame(() => {
        frameId = null;
        update();
      });
    };
    const onScroll = (event) => {
      const scrollContainer = event.target;
      if (target.isConnected && scrollContainer instanceof Element && !scrollContainer.contains(target)) return;
      schedule();
    };
    const onResize = () => schedule(true, true);
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", onResize);
    this.cleanup.push(
      () => window.removeEventListener("scroll", onScroll, true),
      () => window.removeEventListener("resize", onResize),
      () => {
        destroyed = true;
        if (frameId !== null) cancelAnimationFrame(frameId);
        frameId = null;
      },
      () => backdrop == null ? void 0 : backdrop.destroy()
    );
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver((entries) => schedule(true, entries.some((entry) => entry.target === card)));
      observer.observe(target);
      observer.observe(card);
      this.cleanup.push(() => observer.disconnect());
    }
    update();
    return card;
  }
  destroy() {
    this.cleanup.splice(0).forEach((fn) => fn());
  }
}
function buildPointer(card, design, behavior) {
  const pointer = document.createElement("span");
  const size = pointerSize(behavior);
  pointer.className = "movcues-anchor-pointer";
  pointer.setAttribute("aria-hidden", "true");
  pointer.style.setProperty("--movcues-pointer-size", `${size}px`);
  pointer.style.color = pointerColor(card, design);
  pointer.innerHTML = '<svg viewBox="0 0 10 10" focusable="false" aria-hidden="true"><path d="M5 0 10 10H0Z" fill="currentColor"/></svg>';
  card.prepend(pointer);
  return pointer;
}
function pointerColor(card, design) {
  const widget = card.querySelector(".movcues-widget");
  if (!widget) return design.theme.background;
  const background = getComputedStyle(widget).backgroundColor.trim();
  return isTransparent(background) ? design.theme.background : background;
}
function isTransparent(color2) {
  return !color2 || color2.toLowerCase() === "transparent" || /^rgba\([^)]*,\s*0(?:\.0+)?\s*\)$/i.test(color2);
}
function positionPointer(pointer, targetRect, cardSize, finalLeft, finalTop, placement, behavior) {
  const size = pointerSize(behavior);
  const edgePadding = Math.max(size + 6, 14);
  pointer.dataset.placement = placement;
  if (placement === "top" || placement === "bottom") {
    const center = clamp(targetRect.left + targetRect.width / 2 - finalLeft, edgePadding, cardSize.width - edgePadding);
    pointer.style.left = `${center}px`;
    pointer.style.top = "";
  } else {
    const center = clamp(targetRect.top + targetRect.height / 2 - finalTop, edgePadding, cardSize.height - edgePadding);
    pointer.style.top = `${center}px`;
    pointer.style.left = "";
  }
}
function pointerSize(behavior) {
  var _a;
  const requested = ((_a = behavior.pointer) == null ? void 0 : _a.size) ?? 10;
  return Number.isFinite(requested) ? clamp(Math.round(requested), 4, 30) : 10;
}
function clamp(value, minimum, maximum) {
  if (maximum < minimum) return maximum / 2;
  return Math.max(minimum, Math.min(value, maximum));
}
function isAutomaticPlacement(behavior) {
  return !behavior.placement || behavior.placement === "auto";
}
function resolvePlacement(rect, bounds, behavior) {
  if (!isAutomaticPlacement(behavior)) return behavior.placement;
  const gap = behavior.offset ?? 8;
  const spaceBelow = innerHeight - rect.bottom - gap;
  const spaceAbove = rect.top - gap;
  if (spaceBelow >= bounds.height) return "bottom";
  if (spaceAbove >= bounds.height) return "top";
  return spaceBelow >= spaceAbove ? "bottom" : "top";
}
function coordinatesFor(rect, bounds, behavior, placement) {
  const gap = behavior.offset ?? 8;
  let left = rect.left + (rect.width - bounds.width) / 2;
  let top = rect.bottom + gap;
  if (placement === "top") top = rect.top - bounds.height - gap;
  if (placement === "left") {
    left = rect.left - bounds.width - gap;
    top = rect.top + (rect.height - bounds.height) / 2;
  }
  if (placement === "right") {
    left = rect.right + gap;
    top = rect.top + (rect.height - bounds.height) / 2;
  }
  if (behavior.alignment === "start" && (placement === "top" || placement === "bottom")) left = rect.left;
  if (behavior.alignment === "end" && (placement === "top" || placement === "bottom")) left = rect.right - bounds.width;
  return { left, top };
}
function clampHorizontally(left, width) {
  const margin = 8;
  return Math.max(margin, Math.min(left, innerWidth - width - margin));
}
function rectAt(left, top, width, height) {
  return { x: left, y: top, left, top, width, height, right: left + width, bottom: top + height, toJSON: () => ({}) };
}
function intersectsViewport(rect) {
  return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 && rect.top < innerHeight && rect.left < innerWidth;
}
function escapeText(value) {
  const span = document.createElement("span");
  span.textContent = value;
  return span.innerHTML;
}
class ToastRenderer {
  constructor() {
    this.timer = null;
  }
  render(root, content, design, behavior, callbacks, builder) {
    const card = buildCard(root, content, design, behavior, callbacks, builder, "toast");
    card.classList.add("toast");
    card.dataset.position = behavior.toastPosition ?? "bottom-right";
    if (behavior.autoDismissMs) this.timer = window.setTimeout(callbacks.onDismiss, behavior.autoDismissMs);
    return card;
  }
  destroy() {
    if (this.timer !== null) clearTimeout(this.timer);
  }
}
const followers = /* @__PURE__ */ new Set();
function onPointerMove(event) {
  if (event.pointerType === "touch") return;
  const point = { x: event.clientX, y: event.clientY };
  for (const follower of followers) follower(point);
}
function subscribe(follower) {
  if (!followers.size) window.addEventListener("pointermove", onPointerMove, { passive: true });
  followers.add(follower);
  return () => {
    followers.delete(follower);
    if (!followers.size) window.removeEventListener("pointermove", onPointerMove);
  };
}
class CursorFollowRenderer {
  render(root, content, design, behavior, callbacks, builder, guidance) {
    var _a, _b;
    this.destroy();
    const card = buildCard(root, content, design, { ...behavior, showCloseButton: false }, callbacks, builder, "cursor_follow");
    card.classList.add("cursor");
    if (guidance) {
      card.inert = true;
      card.style.pointerEvents = "none";
      card.dataset.movcuesGuidanceInstruction = "";
      const surface = card.querySelector(".movcues-widget, .legacy-content") ?? card;
      const body = instructionSlot(surface, '[data-movcues-content="body"], .movcues-widget__body') ?? instructionSlot(surface, "p");
      const heading = instructionSlot(surface, '[data-movcues-content="heading"], .movcues-widget__heading, h1, h2, h3, h4');
      if (body) {
        setCopy(body, content.body);
        if (heading && !heading.contains(body) && !body.contains(heading)) setCopy(heading, content.heading);
      } else if (heading) setCopy(heading, content.body);
      else {
        const instruction = document.createElement("p");
        instruction.textContent = content.body;
        surface.append(instruction);
      }
      card.querySelectorAll("[data-movcues-theme-slot=primary], [data-movcues-theme-slot=secondary], button, .legacy-content > footer").forEach((control) => control.style.setProperty("display", "none", "important"));
      const status = document.createElement("span");
      status.setAttribute("role", "status");
      status.style.cssText = "position:fixed;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
      status.textContent = content.body;
      root.append(status);
    }
    const listeners = new AbortController();
    const { signal } = listeners;
    const offset = behavior.cursorOffset ?? { x: 16, y: 16 };
    let point;
    let anchor = guidance == null ? void 0 : guidance.target;
    let unsubscribe;
    let measure = false;
    let viewport = viewportBounds();
    const position = () => {
      if (measure) {
        measure = false;
        box.measure();
      }
      const { left, top, right, bottom } = viewport;
      const { width, height } = box;
      if (point) {
        box.move(
          pointerAxis(point.x, offset.x, width, left, right),
          pointerAxis(point.y, offset.y, height, top, bottom)
        );
      } else if (anchor) {
        const below = anchor.bottom + 12;
        const y = below + height <= bottom ? below : anchor.top - height - 12;
        box.move(clampPosition(anchor.left, left, right - width), clampPosition(y, top, bottom - height));
      } else {
        box.move(
          clampPosition(innerWidth / 2 + offset.x, left, right - width),
          clampPosition(innerHeight / 2 + offset.y, top, bottom - height)
        );
      }
    };
    const frame = positionFrame(position);
    const resize = () => {
      measure = true;
      frame.request();
    };
    const box = new FloatingPosition(card, resize);
    const viewportChanged = () => {
      viewport = viewportBounds();
      resize();
    };
    window.addEventListener("resize", viewportChanged, { signal });
    (_a = window.visualViewport) == null ? void 0 : _a.addEventListener("resize", viewportChanged, { signal });
    (_b = window.visualViewport) == null ? void 0 : _b.addEventListener("scroll", viewportChanged, { signal });
    const track = (enabled) => {
      if (enabled && !unsubscribe) unsubscribe = subscribe((next) => {
        point = next;
        frame.request();
      });
      if (!enabled && unsubscribe) {
        unsubscribe();
        unsubscribe = void 0;
        point = void 0;
        frame.request();
      }
    };
    this.updateTarget = (target) => {
      anchor = target;
      if (!point) frame.request();
    };
    this.updateTracking = track;
    this.cleanup = () => {
      unsubscribe == null ? void 0 : unsubscribe();
      listeners.abort();
      frame.cancel();
      box.destroy();
    };
    track((guidance == null ? void 0 : guidance.trackPointer) ?? true);
    position();
    return card;
  }
  setTarget(target) {
    var _a;
    (_a = this.updateTarget) == null ? void 0 : _a.call(this, target);
  }
  setTracking(tracking) {
    var _a;
    (_a = this.updateTracking) == null ? void 0 : _a.call(this, tracking);
  }
  destroy() {
    var _a;
    (_a = this.cleanup) == null ? void 0 : _a.call(this);
    this.cleanup = this.updateTarget = this.updateTracking = void 0;
  }
}
function instructionSlot(surface, selector) {
  return Array.from(surface.querySelectorAll(selector)).find((slot) => !slot.closest('a,button,[aria-hidden="true"],[hidden]'));
}
function setCopy(slot, text) {
  const walker = document.createTreeWalker(slot, NodeFilter.SHOW_TEXT);
  const first = walker.nextNode();
  if (first) {
    first.textContent = text;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) node.textContent = "";
  } else {
    let leaf = slot;
    while (leaf.firstElementChild && !leaf.firstElementChild.matches("br,img,hr")) leaf = leaf.firstElementChild;
    leaf.prepend(document.createTextNode(text));
  }
}
function viewportBounds() {
  const viewport = window.visualViewport;
  const left = (viewport == null ? void 0 : viewport.offsetLeft) ?? 0, top = (viewport == null ? void 0 : viewport.offsetTop) ?? 0;
  return { left: left + 8, top: top + 8, right: left + ((viewport == null ? void 0 : viewport.width) ?? innerWidth) - 8, bottom: top + ((viewport == null ? void 0 : viewport.height) ?? innerHeight) - 8 };
}
function pointerAxis(point, offset, size, min, max) {
  const gap = Math.max(Math.abs(offset), 8);
  const after = point + gap, before = point - size - gap;
  const preferred = offset < 0 ? before : after;
  const alternate = offset < 0 ? after : before;
  if (preferred >= min && preferred + size <= max) return preferred;
  if (alternate >= min && alternate + size <= max) return alternate;
  return clampPosition(preferred, min, max - size);
}
class ModalRenderer {
  render(root, content, design, behavior, callbacks, builder, widgetType = "modal") {
    if (behavior.backdrop !== false) {
      const backdrop = document.createElement("div");
      backdrop.className = "backdrop";
      backdrop.style.setProperty("--movcues-backdrop-opacity", String(behavior.backdropOpacity ?? 0.45));
      if (behavior.closeOnBackdrop && behavior.dismissible) backdrop.addEventListener("click", callbacks.onDismiss);
      root.appendChild(backdrop);
    }
    const card = buildCard(root, content, design, behavior, callbacks, builder, widgetType);
    card.classList.add("modal");
    card.dataset.layout = behavior.modalLayout ?? "center";
    return card;
  }
  destroy() {
  }
}
class SlideoutRenderer {
  render(root, content, design, behavior, callbacks, builder) {
    if (behavior.backdrop) {
      const backdrop = document.createElement("div");
      backdrop.className = "backdrop";
      backdrop.style.setProperty("--movcues-backdrop-opacity", String(behavior.backdropOpacity ?? 0.35));
      if (behavior.closeOnBackdrop && behavior.dismissible) backdrop.addEventListener("click", callbacks.onDismiss);
      root.appendChild(backdrop);
    }
    const card = buildCard(root, content, design, behavior, callbacks, builder, "slideout");
    card.classList.add("slideout");
    card.dataset.position = behavior.slideoutPosition ?? "bottom-right";
    return card;
  }
  destroy() {
  }
}
class HotspotRenderer {
  constructor() {
    this.cleanup = [];
    this.cardRenderer = null;
    this.card = null;
  }
  render(root, target, content, design, behavior, callbacks, builder) {
    var _a;
    this.destroy();
    const beacon = document.createElement("button");
    beacon.className = "hotspot";
    beacon.dataset.style = behavior.hotspotStyle ?? "pulse";
    beacon.style.setProperty("--movcues-hotspot", behavior.hotspotColor ?? design.theme.primary);
    if (((_a = design.theme.siteTheme) == null ? void 0 : _a.motion) === "off") beacon.dataset.movcuesMotion = "off";
    beacon.type = "button";
    beacon.setAttribute("aria-label", `Open ${content.heading}`);
    if (beacon.dataset.style === "question") beacon.textContent = "?";
    root.appendChild(beacon);
    let frameId = null;
    let destroyed = false;
    let lastLeft = null;
    let lastTop = null;
    let beaconHidden = false;
    const setBeaconHidden = (hidden) => {
      if (beaconHidden === hidden) return;
      beaconHidden = hidden;
      beacon.style.visibility = hidden ? "hidden" : "";
      beacon.style.pointerEvents = hidden ? "none" : "";
    };
    const closeCard = () => {
      var _a2, _b;
      (_a2 = this.cardRenderer) == null ? void 0 : _a2.destroy();
      this.cardRenderer = null;
      (_b = this.card) == null ? void 0 : _b.remove();
      this.card = null;
    };
    const update = () => {
      if (destroyed) return;
      if (!target.isConnected) {
        setBeaconHidden(true);
        closeCard();
        return;
      }
      const rect = target.getBoundingClientRect();
      const outsideViewport = rect.width <= 0 || rect.height <= 0 || rect.bottom <= 0 || rect.right <= 0 || rect.top >= innerHeight || rect.left >= innerWidth;
      if (outsideViewport) {
        setBeaconHidden(true);
        return;
      }
      setBeaconHidden(false);
      const left = Math.max(4, Math.min(rect.right - 7, innerWidth - 18));
      const top = Math.max(4, Math.min(rect.top - 7, innerHeight - 18));
      if (left !== lastLeft) {
        lastLeft = left;
        beacon.style.left = `${left}px`;
      }
      if (top !== lastTop) {
        lastTop = top;
        beacon.style.top = `${top}px`;
      }
    };
    const schedule = () => {
      if (destroyed || frameId !== null) return;
      frameId = requestAnimationFrame(() => {
        frameId = null;
        update();
      });
    };
    const toggle = () => {
      if (this.card) {
        closeCard();
        return;
      }
      this.cardRenderer = new AnchoredCardRenderer();
      this.card = this.cardRenderer.render(root, target, content, design, behavior, callbacks, builder, "hotspot");
    };
    const onScroll = (event) => {
      const scrollContainer = event.target;
      if (scrollContainer instanceof Element && !scrollContainer.contains(target)) return;
      schedule();
    };
    beacon.addEventListener("click", toggle);
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", schedule);
    this.cleanup.push(
      () => beacon.removeEventListener("click", toggle),
      () => window.removeEventListener("scroll", onScroll, true),
      () => window.removeEventListener("resize", schedule),
      () => {
        destroyed = true;
        if (frameId !== null) cancelAnimationFrame(frameId);
        frameId = null;
      }
    );
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(schedule);
      observer.observe(target);
      this.cleanup.push(() => observer.disconnect());
    }
    if (typeof MutationObserver !== "undefined") {
      for (let ancestor = target.parentElement; ancestor; ancestor = ancestor.parentElement) {
        const observer = new MutationObserver(schedule);
        observer.observe(ancestor, { childList: true });
        this.cleanup.push(() => observer.disconnect());
      }
    }
    update();
    return beacon;
  }
  destroy() {
    var _a;
    (_a = this.cardRenderer) == null ? void 0 : _a.destroy();
    this.cardRenderer = null;
    this.card = null;
    this.cleanup.splice(0).forEach((fn) => fn());
  }
}
class BannerRenderer {
  render(root, content, design, behavior, callbacks, builder) {
    const card = buildCard(root, content, design, behavior, callbacks, builder, "banner");
    card.classList.add("banner");
    card.dataset.position = behavior.bannerPosition ?? "top";
    card.dataset.displayMode = behavior.bannerDisplayMode ?? "overlay";
    return card;
  }
  destroy() {
  }
}
function surveyBundleUrl(bundle) {
  if (!currentScriptUrl) return null;
  const url = new URL(currentScriptUrl);
  const pattern = bundle === "survey-editor" ? /sdk-editor(\.min)?\.js$/ : /sdk-(?:experiences|editor|theme-preview)(\.min)?\.js$/;
  const file = url.pathname.slice(url.pathname.lastIndexOf("/") + 1);
  const match = pattern.exec(file);
  if (!match || match.index !== 0) return null;
  url.pathname = url.pathname.slice(0, -file.length) + `sdk-${bundle}${match[1] ?? ""}.js`;
  return url.href;
}
const loadSurveyRenderer$1 = () => window.__movcuesSurveyRuntime__ ?? loadSdkBundle(
  surveyBundleUrl("surveys"),
  () => window.__movcuesSurveyRuntime__,
  "survey runtime",
  { timeoutMs: 8e3 }
);
class StackingContextResolver {
  resolve(element) {
    if (!element) return { element: null, zIndex: 0, chain: [] };
    const chain = [];
    let current = element;
    while (current && current !== document.documentElement) {
      const style = getComputedStyle(current);
      chain.push({ element: current, zIndex: numericZIndex(style.zIndex), createsStackingContext: createsStackingContext(style) });
      current = current.parentElement;
    }
    const outermost = [...chain].reverse().find((entry) => entry.createsStackingContext);
    return { element: (outermost == null ? void 0 : outermost.element) ?? null, zIndex: (outermost == null ? void 0 : outermost.zIndex) ?? 0, chain };
  }
}
function numericZIndex(value) {
  if (!value || value === "auto") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
}
function createsStackingContext(style) {
  const position = style.position;
  if ((position === "absolute" || position === "relative") && numericZIndex(style.zIndex) !== null || position === "fixed" || position === "sticky") return true;
  if (Number.parseFloat(style.opacity || "1") < 1) return true;
  if (property(style, "transform") !== "none" || property(style, "filter") !== "none" || property(style, "perspective") !== "none") return true;
  if (style.isolation === "isolate" || !!style.mixBlendMode && style.mixBlendMode !== "normal") return true;
  const contain = property(style, "contain");
  if (/(^|\s)(layout|paint|strict|content)(\s|$)/.test(contain)) return true;
  const willChange = property(style, "willChange").split(",").map((value) => value.trim());
  return willChange.some((value) => ["transform", "opacity", "filter", "perspective", "contain"].includes(value));
}
function property(style, name) {
  return (style[name] || "none").trim();
}
const ALWAYS_ON_TOP_Z_INDEX = 2147483e3;
const SAFE_DEFAULT_Z_INDEX = 1;
class LayerManager {
  constructor(resolver = new StackingContextResolver(), findTarget2 = findUniqueTarget) {
    this.resolver = resolver;
    this.findTarget = findTarget2;
  }
  resolve(options) {
    if (!options.layer) {
      if (options.legacyZIndex !== void 0) return { zIndex: options.legacyZIndex, mode: "legacy", context: null };
      return { zIndex: ALWAYS_ON_TOP_Z_INDEX, mode: "legacy", context: null };
    }
    const layer = options.layer;
    if (layer.mode === "always_on_top") return { zIndex: ALWAYS_ON_TOP_Z_INDEX, mode: layer.mode, context: null };
    if (layer.mode === "custom") return { zIndex: layer.zIndex, mode: layer.mode, context: null };
    if (layer.mode === "relative") {
      const reference = this.findTarget(layer.target);
      if (!reference) {
        const automatic = this.auto(options.targetElement);
        return { ...automatic, mode: layer.mode, fallback: "relative_target_missing" };
      }
      const context = this.resolver.resolve(reference);
      return { zIndex: bounded(context.zIndex + (layer.relation === "above" ? 1 : -1)), mode: layer.mode, context };
    }
    return this.auto(options.targetElement);
  }
  auto(targetElement) {
    const context = this.resolver.resolve(targetElement ?? null);
    return { zIndex: targetElement ? bounded(context.zIndex + 1) : SAFE_DEFAULT_Z_INDEX, mode: "auto", context };
  }
  apply(host, options) {
    let observers = [];
    let active = true;
    let frameId = null;
    let last;
    const disconnect = () => {
      observers.forEach((observer) => observer.disconnect());
      observers = [];
    };
    const refresh = () => {
      var _a, _b, _c;
      if (!active) return last;
      if (frameId !== null) {
        cancelAnimationFrame(frameId);
        frameId = null;
      }
      disconnect();
      const resolution = this.resolve(options);
      last = resolution;
      const zIndex = String(resolution.zIndex);
      if (host.style.zIndex !== zIndex) host.style.zIndex = zIndex;
      if (resolution.fallback) {
        if (host.dataset.movcuesLayerFallback !== resolution.fallback) host.dataset.movcuesLayerFallback = resolution.fallback;
      } else if (host.dataset.movcuesLayerFallback) delete host.dataset.movcuesLayerFallback;
      const dynamicLayer = ((_a = options.layer) == null ? void 0 : _a.mode) === "auto" || ((_b = options.layer) == null ? void 0 : _b.mode) === "relative";
      const watched = dynamicLayer ? ((_c = options.layer) == null ? void 0 : _c.mode) === "relative" ? this.findTarget(options.layer.target) : options.targetElement : null;
      if (watched && typeof MutationObserver !== "undefined") {
        const observer = new MutationObserver(() => scheduleRefresh());
        for (let element = watched; element; element = element.parentElement) {
          observer.observe(element, { attributes: true, attributeFilter: ["class", "style", "hidden"] });
          if (element.parentElement) observer.observe(element.parentElement, { childList: true });
        }
        observers.push(observer);
      }
      return resolution;
    };
    const scheduleRefresh = () => {
      if (!active || frameId !== null) return;
      frameId = requestAnimationFrame(() => {
        frameId = null;
        refresh();
      });
    };
    refresh();
    return {
      refresh,
      destroy: () => {
        active = false;
        disconnect();
        if (frameId !== null) cancelAnimationFrame(frameId);
        frameId = null;
      }
    };
  }
}
function findUniqueTarget(target) {
  for (const selector of [target.primarySelector, ...target.fallbackSelectors]) {
    try {
      const matches = document.querySelectorAll(selector);
      if (matches.length === 1) return matches[0];
    } catch {
    }
  }
  return null;
}
function bounded(value) {
  return Math.max(-2147483648, Math.min(2147483647, value));
}
function guideInteractionTarget(step) {
  var _a, _b;
  return ((_a = step.advance) == null ? void 0 : _a.type) === "element_click" || ((_b = step.advance) == null ? void 0 : _b.type) === "element_hover" ? step.advance.target ?? step.target : void 0;
}
function matchesGuideTargetPage(target, path) {
  const context = target == null ? void 0 : target.targetContext;
  if (!context) return true;
  if (context.match !== "path") return context.pagePath === path;
  const [page, hash] = path.split("#", 2);
  const route = (hash == null ? void 0 : hash.startsWith("/")) ? `#${hash.split("?", 1)[0]}` : "";
  return context.pagePath === page.split("?", 1)[0] + route;
}
function matchesGuideRoute(path, rules2) {
  const match = (rule) => {
    if (rule.operator === "equals") return path === rule.value;
    if (rule.operator === "starts_with") return path.startsWith(rule.value);
    if (rule.operator === "ends_with") return path.endsWith(rule.value);
    if (rule.operator === "contains") return path.includes(rule.value);
    const escaped = rule.value.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
    try {
      return new RegExp(`^${escaped}$`).test(path);
    } catch {
      return false;
    }
  };
  return rules2.some((rule) => rule.kind === "include" && match(rule)) && !rules2.some((rule) => rule.kind === "exclude" && match(rule));
}
function guideStepConfigurationErrors(step, index) {
  var _a, _b, _c;
  const errors = [];
  const add = (message) => errors.push(`Step ${index + 1}: ${message}`);
  const bounded2 = (value, min, max) => value === void 0 || Number.isInteger(value) && value >= min && value <= max;
  if (!bounded2((_a = step.presentation) == null ? void 0 : _a.delayMs, 0, 3e4)) add("Presentation delay must be 0–30,000 ms.");
  if (((_b = step.presentation) == null ? void 0 : _b.missingTarget) && (!bounded2(step.presentation.missingTarget.timeoutMs, 100, 6e4) || !["wait", "skip", "dismiss"].includes(step.presentation.missingTarget.action))) add("Choose a missing-target action and a timeout of 100–60,000 ms.");
  if (((_c = step.presentation) == null ? void 0 : _c.missingTarget) && !guideStepRequiresTarget(step)) add("Missing-target behavior requires an Anchored Card step.");
  const advance = step.advance;
  if (!advance) return errors;
  if ((advance.type === "element_click" || advance.type === "element_hover") && !guideStepRequiresTarget(step)) add("Website click and hover triggers require an Anchored Card step.");
  if (advance.type === "element_hover" && !bounded2(advance.durationMs, 100, 6e4)) add("Hover duration must be 100–60,000 ms.");
  if (advance.type === "custom_event" && (!advance.eventName.trim() || advance.eventName.length > 200 || /[\u0000-\u001f\u007f]/.test(advance.eventName))) add("Enter an event name of 1–200 characters without control characters.");
  if (advance.type === "route" && (!advance.pageRules.length || !advance.pageRules.some((rule) => rule.kind === "include") || advance.pageRules.some((rule) => !rule.value.trim() || rule.value.length > 500))) add("Enter at least one valid matching page rule.");
  return errors;
}
function mountInlineBannerHost(host, position) {
  host.style.cssText = "display:block;position:relative;box-sizing:border-box;width:100%;max-width:100%;min-width:0;pointer-events:none";
  const body = document.body;
  const documentElement = document.documentElement;
  const mountInDocument = !body || bodyLayoutNeedsDocumentLane(body);
  host.dataset.movcuesBannerMount = mountInDocument ? "document" : "body";
  if (!body) {
    documentElement.appendChild(host);
    return "document";
  }
  if (!mountInDocument) {
    if (position === "top") body.prepend(host);
    else body.append(host);
    return "body";
  }
  if (position === "top") documentElement.insertBefore(host, body);
  else documentElement.insertBefore(host, body.nextSibling);
  return "document";
}
function bodyLayoutNeedsDocumentLane(body) {
  const style = getComputedStyle(body);
  if (style.display === "grid" || style.display === "inline-grid" || style.display === "contents") return true;
  if (style.display === "inline-flex") return true;
  if (style.display !== "flex") return false;
  return style.flexDirection !== "column";
}
class ExperienceRenderer {
  constructor(loadSurvey = loadSurveyRenderer$1) {
    this.loadSurvey = loadSurvey;
    this.host = null;
    this.renderer = null;
    this.cancelPendingTarget = null;
    this.cleanupAdvance = null;
    this.appliedLayer = null;
    this.layerManager = new LayerManager();
    this.guideTimer = 0;
    this.visibleFrame = 0;
    this.renderGeneration = 0;
  }
  render(experience, callbacks, guideStepId) {
    this.destroy();
    if (experience.kind === "checklist") return false;
    if (isGuideDefinition(experience.definition)) return this.renderGuide(experience, experience.definition, callbacks, guideStepId);
    return this.renderWidget(experience, experience.definition, callbacks, guideStepId);
  }
  root(experienceId, behavior, targetElement) {
    const root = this.createRoot(experienceId);
    this.host.style.cssText = "position:fixed;inset:0;pointer-events:none";
    document.documentElement.appendChild(this.host);
    this.applyLayer(behavior, targetElement);
    return root;
  }
  bannerRoot(experienceId, behavior) {
    if (behavior.bannerDisplayMode !== "inline") return this.root(experienceId, behavior);
    const root = this.createRoot(experienceId);
    mountInlineBannerHost(this.host, behavior.bannerPosition ?? "top");
    this.applyLayer(behavior);
    return root;
  }
  createRoot(experienceId) {
    this.host = document.createElement("div");
    this.host.dataset.movcuesExperience = experienceId;
    this.host.dataset.movcuesExperienceRoot = experienceId;
    const root = this.host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = STYLES + THEME_RUNTIME_CSS;
    root.appendChild(style);
    return root;
  }
  applyLayer(behavior, targetElement) {
    var _a;
    if (!this.host) return;
    (_a = this.appliedLayer) == null ? void 0 : _a.destroy();
    this.appliedLayer = this.layerManager.apply(this.host, { layer: behavior.layer, legacyZIndex: behavior.zIndex, targetElement });
  }
  renderWidget(experience, definition, callbacks, requestedStepId) {
    if (experience.widgetType === "anchored_card" || experience.widgetType === "hotspot") {
      const mount = (target2) => {
        const root = this.root(experience.id, definition.behavior, target2);
        const renderer = experience.widgetType === "hotspot" ? new HotspotRenderer() : new AnchoredCardRenderer();
        this.renderer = renderer;
        renderer.render(root, target2, definition.content, definition.design, definition.behavior, this.callbacks(definition.content, callbacks), definition.builder, experience.widgetType ?? "anchored_card");
        requestAnimationFrame(callbacks.onVisible);
      };
      const target = findTarget(definition.target);
      if (target) mount(target);
      else this.cancelPendingTarget = waitForTarget(definition.target, (element) => {
        this.cancelPendingTarget = null;
        mount(element);
      }, () => {
        var _a;
        this.cancelPendingTarget = null;
        (_a = callbacks.onUnavailable) == null ? void 0 : _a.call(callbacks);
      });
    } else if (experience.widgetType === "toast") {
      const root = this.root(experience.id, definition.behavior);
      const renderer = new ToastRenderer();
      this.renderer = renderer;
      renderer.render(root, definition.content, definition.design, definition.behavior, this.callbacks(definition.content, callbacks), definition.builder);
    } else if (experience.widgetType === "cursor_follow") {
      const root = this.root(experience.id, definition.behavior);
      const renderer = new CursorFollowRenderer();
      this.renderer = renderer;
      renderer.render(root, definition.content, definition.design, definition.behavior, this.callbacks(definition.content, callbacks), definition.builder);
    } else if (experience.widgetType === "modal") {
      const root = this.root(experience.id, definition.behavior);
      const renderer = new ModalRenderer();
      this.renderer = renderer;
      renderer.render(root, definition.content, definition.design, definition.behavior, this.callbacks(definition.content, callbacks), definition.builder);
    } else if (experience.widgetType === "survey" && definition.survey) {
      return this.renderSurvey(experience.id, definition, definition.survey, callbacks, requestedStepId);
    } else if (experience.widgetType === "slideout") {
      const root = this.root(experience.id, definition.behavior);
      const renderer = new SlideoutRenderer();
      this.renderer = renderer;
      renderer.render(root, definition.content, definition.design, definition.behavior, this.callbacks(definition.content, callbacks), definition.builder);
    } else if (experience.widgetType === "banner") {
      const root = this.bannerRoot(experience.id, definition.behavior);
      const renderer = new BannerRenderer();
      this.renderer = renderer;
      renderer.render(root, definition.content, definition.design, definition.behavior, this.callbacks(definition.content, callbacks), definition.builder);
    } else return false;
    if (experience.widgetType !== "anchored_card" && experience.widgetType !== "hotspot") requestAnimationFrame(callbacks.onVisible);
    return true;
  }
  renderSurvey(id, definition, survey, callbacks, requestedStepId) {
    const generation = this.renderGeneration;
    const route = location.href;
    const current = () => this.renderGeneration === generation;
    const unavailable = () => {
      var _a;
      if (!current()) return;
      this.clearSurface();
      (_a = callbacks.onUnavailable) == null ? void 0 : _a.call(callbacks);
    };
    const mount = (runtime) => {
      var _a, _b, _c, _d;
      if (!current()) return;
      if (!runtime || location.href !== route || ((_a = callbacks.canMountSurvey) == null ? void 0 : _a.call(callbacks)) === false) {
        unavailable();
        return;
      }
      const layerFor = (stepId) => {
        var _a2, _b2;
        return ((_b2 = (_a2 = survey.steps.find((step) => step.id === stepId)) == null ? void 0 : _a2.behavior) == null ? void 0 : _b2.layer) ?? definition.behavior.layer;
      };
      const theme = survey.presentation === "structured" && definition.visualTheme ? resolvedTheme(definition.visualTheme) : null;
      const design = theme ? { ...definition.design, theme: {
        ...definition.design.theme,
        siteTheme: theme,
        background: theme.colors.background,
        foreground: theme.colors.text,
        primary: theme.colors.primary,
        spacing: theme.spacing
      } } : definition.design;
      const root = this.root(id, { ...definition.behavior, layer: layerFor(requestedStepId ?? ((_b = survey.steps[0]) == null ? void 0 : _b.id)) });
      (_c = callbacks.prepareSurvey) == null ? void 0 : _c.call(callbacks, runtime.createResponse);
      const renderer = runtime.createRenderer(new ModalRenderer());
      this.renderer = renderer;
      const card = renderer.render(root, definition.content, design, definition.behavior, survey, {
        onDismiss: callbacks.onDismiss,
        onLoad: callbacks.onSurveyLoad,
        onAnswersChange: callbacks.onSurveyAnswersChange,
        onProgress: (...args) => {
          var _a2;
          return (_a2 = callbacks.onSurveyProgress) == null ? void 0 : _a2.call(callbacks, ...args);
        },
        onSubmit: (...args) => {
          var _a2;
          return (_a2 = callbacks.onSurveySubmit) == null ? void 0 : _a2.call(callbacks, ...args);
        },
        onStepChange: (stepId) => this.applyLayer({ ...definition.behavior, layer: layerFor(stepId) })
      }, requestedStepId);
      if (!card) {
        unavailable();
        return;
      }
      (_d = callbacks.onSurveyMounted) == null ? void 0 : _d.call(callbacks);
      this.visibleFrame = requestAnimationFrame(() => {
        if (current()) callbacks.onVisible();
      });
    };
    try {
      const loaded = this.loadSurvey();
      if ("createRenderer" in loaded) mount(loaded);
      else void loaded.then(mount).catch(unavailable);
    } catch {
      unavailable();
    }
    return true;
  }
  renderGuide(experience, definition, callbacks, guideStepId) {
    var _a, _b, _c;
    const stepIndex = guideStepId ? definition.steps.findIndex((item) => item.id === guideStepId) : 0;
    const step = definition.steps[stepIndex];
    if (!step) return false;
    const generation = this.renderGeneration;
    let finished = false;
    const alive = () => generation === this.renderGeneration && !finished;
    const once = (run2) => {
      if (!alive()) return;
      finished = true;
      run2();
    };
    const advance = (source) => once(() => {
      var _a2;
      return (_a2 = callbacks.onGuideAdvance) == null ? void 0 : _a2.call(callbacks, source);
    });
    const back = () => once(() => {
      var _a2;
      return (_a2 = callbacks.onGuideBack) == null ? void 0 : _a2.call(callbacks);
    });
    const dismiss = () => {
      if (generation !== this.renderGeneration) return;
      finished = true;
      callbacks.onDismiss();
      this.destroy();
    };
    const guarded = { ...callbacks, onGuideAdvance: advance, onGuideBack: back, onDismiss: dismiss };
    let stepDesign = step.size ? { ...definition.design, size: step.size } : definition.design;
    const theme = stepDesign.theme.siteTheme;
    if ((theme == null ? void 0 : theme.version) === 2 && (theme.components || theme.presentations)) {
      const state = definition.visualTheme;
      const base = snapshotTheme((state == null ? void 0 : state.baseTokens) ?? theme, getGuideStepPattern(step) === "modal" ? "modal" : "guide");
      const guidePresentation = (_a = ((state == null ? void 0 : state.baseTokens) ?? theme).presentations) == null ? void 0 : _a.guide;
      base.presentations = guidePresentation ? { guide: guidePresentation } : void 0;
      const resolved = state ? resolvedTheme({ ...state, baseTokens: base }) : base;
      stepDesign = { ...stepDesign, theme: {
        ...stepDesign.theme,
        background: resolved.colors.background,
        foreground: resolved.colors.text,
        primary: resolved.colors.primary,
        spacing: (state == null ? void 0 : state.overrides.spacing) ?? resolved.spacing,
        siteTheme: resolved
      } };
    }
    const stepCallbacks = {
      ordinaryActionContext: "guide",
      onDismiss: dismiss,
      onSecondary: dismiss,
      onPrimary: () => {
        var _a2;
        if (!alive()) return;
        const action = step.content.primaryAction;
        if (action) callbacks.onAction(action);
        if ((((_a2 = step.advance) == null ? void 0 : _a2.type) ?? "button") === "button") advance();
      },
      onActionId: (action, label) => {
        if (generation === this.renderGeneration && (!finished || !["next_step", "previous_step"].includes(action.type))) this.dispatchBuilderAction(action, label, guarded);
      }
    };
    const visible = () => {
      var _a2;
      if (!alive()) return;
      (_a2 = callbacks.onGuideStatus) == null ? void 0 : _a2.call(callbacks, "ready");
      this.visibleFrame = requestAnimationFrame(() => {
        this.visibleFrame = 0;
        if (alive()) callbacks.onVisible();
      });
    };
    const addBack = (card) => {
      var _a2;
      if (stepIndex === 0) return;
      const button = document.createElement("button");
      button.className = "secondary";
      button.textContent = "Back";
      button.addEventListener("click", back);
      (_a2 = card.querySelector("footer")) == null ? void 0 : _a2.prepend(button);
    };
    const run = () => {
      var _a2, _b2;
      if (!alive()) return;
      this.guideTimer = 0;
      if (getGuideStepPattern(step) === "modal") {
        const root = this.root(experience.id, { layer: step.behavior.layer ?? ((_a2 = definition.behavior) == null ? void 0 : _a2.layer) });
        const renderer = new ModalRenderer();
        this.renderer = renderer;
        const card = renderer.render(root, step.content, stepDesign, { dismissible: step.behavior.dismissible ?? true }, stepCallbacks, step.builder);
        addBack(card);
        visible();
        return;
      }
      const missing = (_b2 = step.presentation) == null ? void 0 : _b2.missingTarget;
      const timeout = Math.max(100, Math.min(6e4, (missing == null ? void 0 : missing.timeoutMs) ?? 5e3));
      const deadline = Date.now() + timeout;
      const unavailable = () => {
        var _a3, _b3;
        if (!alive()) return;
        (_a3 = callbacks.onGuideStatus) == null ? void 0 : _a3.call(callbacks, "unavailable");
        if ((missing == null ? void 0 : missing.action) === "skip") advance();
        else if ((missing == null ? void 0 : missing.action) === "dismiss") dismiss();
        else (_b3 = callbacks.onUnavailable) == null ? void 0 : _b3.call(callbacks);
      };
      const resolve = (spec, found) => {
        var _a3;
        if (!alive()) return;
        const target = findTarget(spec);
        if (target) {
          found(target);
          return;
        }
        (_a3 = callbacks.onGuideStatus) == null ? void 0 : _a3.call(callbacks, "waiting");
        this.cancelPendingTarget = waitForTarget(spec, (element) => {
          this.cancelPendingTarget = null;
          if (alive()) found(element);
        }, () => {
          this.cancelPendingTarget = null;
          unavailable();
        }, Math.max(0, deadline - Date.now()));
      };
      resolve(step.target, (target) => {
        const mount = (interaction2) => {
          var _a3, _b3, _c2, _d, _e;
          if (!alive()) return;
          ensureGuideTargetInView(target);
          const root = this.root(experience.id, { layer: step.behavior.layer ?? ((_a3 = definition.behavior) == null ? void 0 : _a3.layer) }, target);
          const renderer = new AnchoredCardRenderer();
          this.renderer = renderer;
          const behavior = { ...step.behavior, dismissible: step.behavior.dismissible ?? true };
          const reconnect = ((_c2 = (_b3 = step.target) == null ? void 0 : _b3.targetContext) == null ? void 0 : _c2.match) === "path" ? () => {
            if (alive()) this.render(experience, callbacks, step.id);
          } : void 0;
          const card = renderer.render(root, target, step.content, stepDesign, behavior, { ...stepCallbacks, onTargetDetached: reconnect }, step.builder, "anchored_card");
          addBack(card);
          if (interaction2) this.listenForAdvance(interaction2, ((_d = step.advance) == null ? void 0 : _d.type) ?? "button", ((_e = step.advance) == null ? void 0 : _e.type) === "element_hover" ? step.advance.durationMs : void 0, advance);
          visible();
        };
        const interaction = guideInteractionTarget(step);
        if (interaction && interaction !== step.target) resolve(interaction, mount);
        else mount(interaction ? target : void 0);
      });
    };
    const delay = Math.max(0, Math.min(3e4, ((_b = step.presentation) == null ? void 0 : _b.delayMs) ?? 0));
    if (delay) {
      (_c = callbacks.onGuideStatus) == null ? void 0 : _c.call(callbacks, "delay");
      this.guideTimer = window.setTimeout(run, delay);
    } else run();
    return true;
  }
  listenForAdvance(target, type, durationMs, advance) {
    if (!advance) return;
    if (type === "element_click") {
      let active = true;
      const click = (event) => {
        if (!event.composedPath().includes(target)) return;
        queueMicrotask(() => {
          if (active) advance("element_click");
        });
      };
      document.addEventListener("click", click, true);
      this.cleanupAdvance = () => {
        active = false;
        document.removeEventListener("click", click, true);
      };
    } else if (type === "element_hover") {
      let timer = null;
      const leave = () => {
        if (timer !== null) window.clearTimeout(timer);
        timer = null;
      };
      const enter = () => {
        leave();
        timer = window.setTimeout(advance, durationMs ?? 500);
      };
      target.addEventListener("mouseenter", enter);
      target.addEventListener("mouseleave", leave);
      this.cleanupAdvance = () => {
        leave();
        target.removeEventListener("mouseenter", enter);
        target.removeEventListener("mouseleave", leave);
      };
    }
  }
  callbacks(content, callbacks) {
    return {
      onDismiss: () => {
        callbacks.onDismiss();
        this.destroy();
      },
      onSecondary: () => {
        callbacks.onDismiss();
        this.destroy();
      },
      onPrimary: () => {
        var _a;
        if (content.primaryAction) callbacks.onAction(content.primaryAction);
        if (((_a = content.primaryAction) == null ? void 0 : _a.type) === "dismiss") {
          callbacks.onDismiss();
          this.destroy();
        }
      },
      onActionId: (action, label) => this.dispatchBuilderAction(action, label, callbacks)
    };
  }
  dispatchBuilderAction(action, label, callbacks) {
    var _a, _b;
    const runtimeAction = { ...action, label };
    if (action.type === "next_step") {
      callbacks.onAction(runtimeAction);
      (_a = callbacks.onGuideAdvance) == null ? void 0 : _a.call(callbacks);
    } else if (action.type === "previous_step") {
      callbacks.onAction(runtimeAction);
      (_b = callbacks.onGuideBack) == null ? void 0 : _b.call(callbacks);
    } else {
      callbacks.onAction(runtimeAction);
      if (action.type === "dismiss") {
        callbacks.onDismiss();
        this.destroy();
      }
    }
  }
  clearSurface() {
    var _a, _b, _c, _d, _e;
    this.renderGeneration++;
    clearTimeout(this.guideTimer);
    this.guideTimer = 0;
    cancelAnimationFrame(this.visibleFrame);
    this.visibleFrame = 0;
    (_a = this.cleanupAdvance) == null ? void 0 : _a.call(this);
    this.cleanupAdvance = null;
    (_b = this.cancelPendingTarget) == null ? void 0 : _b.call(this);
    this.cancelPendingTarget = null;
    (_c = this.renderer) == null ? void 0 : _c.destroy();
    this.renderer = null;
    (_d = this.appliedLayer) == null ? void 0 : _d.destroy();
    this.appliedLayer = null;
    (_e = this.host) == null ? void 0 : _e.remove();
    this.host = null;
  }
  destroy() {
    this.clearSurface();
  }
}
const GUIDE_TARGET_VIEWPORT_MARGIN = 48;
function ensureGuideTargetInView(target) {
  const rect = target.getBoundingClientRect();
  const comfortablyVisible = rect.width > 0 && rect.height > 0 && rect.top >= GUIDE_TARGET_VIEWPORT_MARGIN && rect.left >= GUIDE_TARGET_VIEWPORT_MARGIN && rect.bottom <= window.innerHeight - GUIDE_TARGET_VIEWPORT_MARGIN && rect.right <= window.innerWidth - GUIDE_TARGET_VIEWPORT_MARGIN;
  if (comfortablyVisible || typeof target.scrollIntoView !== "function") return;
  const prefersReducedMotion = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "center", inline: "nearest" });
}
let defaultGuidanceDesign;
function defaultGuidanceCursorDesign() {
  if (defaultGuidanceDesign) return defaultGuidanceDesign;
  const theme = snapshotTheme(MINIMAL_EXPERIENCE_THEME, "cursor_follow");
  return defaultGuidanceDesign = { width: "md", theme: {
    background: theme.colors.background,
    foreground: theme.colors.text,
    primary: theme.colors.primary,
    spacing: theme.spacing,
    borderRadius: "sm",
    siteTheme: theme
  } };
}
const mountGuidanceFollower = (root, saved, input) => {
  const design = (saved == null ? void 0 : saved.design) ?? defaultGuidanceCursorDesign();
  const style = document.createElement("style");
  style.textContent = STYLES + THEME_RUNTIME_CSS;
  root.append(style);
  const renderer = new CursorFollowRenderer();
  const ignore = () => {
  };
  renderer.render(
    root,
    { heading: input.label, body: input.instruction },
    design,
    { dismissible: false, cursorOffset: saved == null ? void 0 : saved.cursorOffset },
    { onPrimary: ignore, onSecondary: ignore, onDismiss: ignore },
    saved == null ? void 0 : saved.builder,
    input
  );
  return {
    setTarget: (target) => renderer.setTarget(target),
    setTracking: (tracking) => renderer.setTracking(tracking),
    destroy: () => renderer.destroy()
  };
};
const STYLES = `
  :host{all:initial}.card{pointer-events:auto;position:fixed;box-sizing:border-box;width:320px;max-width:calc(100vw - 16px);padding:18px;background:var(--movcues-bg);color:var(--movcues-fg);font:14px/1.45 ui-sans-serif,system-ui,sans-serif;box-shadow:0 12px 38px rgba(0,0,0,.22);border:1px solid rgba(0,0,0,.12)}
  .card[data-width=sm]{width:260px}.card[data-width=lg]{width:400px}.card[data-radius=sm]{border-radius:6px}.card[data-radius=md]{border-radius:12px}.card[data-radius=lg]{border-radius:20px}
  .builder-card{padding:0;background:transparent;border:0;box-shadow:none}.builder-content{box-sizing:border-box;width:100%;max-width:100%;overflow:visible}
  .movcues-anchor-pointer{position:absolute;width:var(--movcues-pointer-size);height:var(--movcues-pointer-size);pointer-events:none;z-index:0}.movcues-anchor-pointer svg{display:block;width:100%;height:100%;overflow:visible}.movcues-anchor-pointer[data-placement=bottom]{top:calc(-1 * var(--movcues-pointer-size));transform:translateX(-50%)}.movcues-anchor-pointer[data-placement=top]{bottom:calc(-1 * var(--movcues-pointer-size));transform:translateX(-50%) rotate(180deg)}.movcues-anchor-pointer[data-placement=right]{left:calc(-1 * var(--movcues-pointer-size));transform:translateY(-50%) rotate(-90deg)}.movcues-anchor-pointer[data-placement=left]{right:calc(-1 * var(--movcues-pointer-size));transform:translateY(-50%) rotate(90deg)}.builder-content,.legacy-content{position:relative;z-index:1}
  h2{font:600 17px/1.3 ui-sans-serif,system-ui,sans-serif;margin:0 24px 7px 0}p{margin:0;white-space:pre-wrap}footer{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}button{border:0;border-radius:7px;padding:8px 12px;font:600 13px ui-sans-serif,system-ui,sans-serif;cursor:pointer}.primary{background:var(--movcues-primary);color:#fff}.secondary{background:transparent;color:inherit}
  .toast{position:fixed!important}.toast[data-position=top-left]{top:16px;left:16px}.toast[data-position=top-right]{top:16px;right:16px}.toast[data-position=bottom-left]{bottom:16px;left:16px}.toast[data-position=bottom-right]{bottom:16px;right:16px}.cursor{left:0;top:0}@media(prefers-reduced-motion:reduce){.card{transition:none!important}}
  .backdrop{pointer-events:auto;position:fixed;inset:0;background:rgba(0,0,0,var(--movcues-backdrop-opacity,.45))}
  .modal{left:50%;top:50%;transform:translate(-50%,-50%)}.modal[data-layout=fullscreen],.modal[data-size-width=full]{inset:12px;width:auto!important;max-width:none!important;transform:none;display:flex;flex-direction:column;justify-content:center}.modal[data-layout=fullscreen] footer,.modal[data-size-width=full] footer{justify-content:center}
  .slideout[data-position=top-left]{top:16px;left:16px}.slideout[data-position=top-right]{top:16px;right:16px}.slideout[data-position=bottom-left]{bottom:16px;left:16px}.slideout[data-position=bottom-right]{bottom:16px;right:16px}.slideout[data-position=center-left]{left:16px;top:50%;transform:translateY(-50%)}.slideout[data-position=center-right]{right:16px;top:50%;transform:translateY(-50%)}
  .banner{max-width:none;border-radius:0!important}.banner[data-display-mode=overlay]{left:0;right:0;width:auto!important}.banner[data-display-mode=overlay][data-position=top]{top:0}.banner[data-display-mode=overlay][data-position=bottom]{bottom:0}.banner[data-display-mode=inline]{position:relative;inset:auto;width:100%!important;max-width:none}.banner.builder-card{display:block}.banner .builder-content{width:100%;max-width:100%}.banner:not(.builder-card) .legacy-content{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:16px;align-items:center}.banner:not(.builder-card) h2,.banner:not(.builder-card) p{grid-column:1}.banner:not(.builder-card) footer{grid-column:2;grid-row:1/span 2;margin:0;padding-right:24px}
  .hotspot{pointer-events:auto;position:fixed;width:18px;height:18px;padding:0;border:3px solid #fff;border-radius:50%;background:var(--movcues-hotspot);box-shadow:0 1px 5px rgba(0,0,0,.35);color:#fff;font:700 12px/12px ui-sans-serif,system-ui,sans-serif}.hotspot[data-style=pulse]::after{content:"";position:absolute;inset:-7px;border:2px solid var(--movcues-hotspot);border-radius:50%;animation:movcues-pulse 1.8s ease-out infinite}.hotspot[data-style=dot]{width:14px;height:14px}.hotspot[data-style=question]{width:22px;height:22px}@keyframes movcues-pulse{0%{transform:scale(.65);opacity:.85}100%{transform:scale(1.45);opacity:0}}@media(prefers-reduced-motion:reduce){.hotspot::after{animation:none}}
`;
const MINIMAL_CHECKLIST_CSS = `
  .movcues-checklist--minimal-layout {
    padding:var(--movcues-theme-spacing,20px);
    font:var(--movcues-font-body-weight,400) var(--movcues-font-body-size,13px)/1.45 var(--movcues-font-body,system-ui);
  }
  .movcues-checklist--minimal-layout :where([data-movcues-checklist-role="title"],[data-movcues-checklist-role="completion-title"]) {
    font-weight:650;
  }
  .movcues-checklist--minimal-layout :where([data-movcues-checklist-role="description"],[data-movcues-checklist-role="completion-description"],[data-movcues-checklist-role="progress"]) {
    color:var(--movcues-muted,#526174);
  }
  .movcues-checklist--minimal-layout :where([data-movcues-checklist-role="progress"]) {
    font-weight:600;
    margin-bottom:5px;
    font-variant-numeric:tabular-nums;
  }
  .movcues-checklist--minimal-layout [data-movcues-checklist-role="items"] {
    border-top:1px solid var(--movcues-border,#e2e8f0);
  }
  .movcues-checklist--minimal-layout [data-movcues-checklist-role="items"] > .movcues-cell + .movcues-cell {
    border-top:1px solid var(--movcues-border,#e2e8f0);
  }
  .movcues-widget:where(.movcues-checklist--minimal-layout) .movcues-checklist__item {
    align-items:flex-start;
    gap:10px;
    padding:10px 4px;
    border:0;
    border-radius:var(--movcues-checklist-item-radius,6px);
    background:var(--movcues-checklist-item-bg,transparent);
  }
  .movcues-checklist--minimal-layout .movcues-checklist__item:hover:not([aria-disabled="true"]) {
    background:color-mix(in srgb,var(--movcues-primary,#2563eb) 7%,var(--movcues-checklist-item-bg,transparent));
  }
  .movcues-checklist--minimal-layout [data-movcues-checklist-item-role="state"] {
    width:18px;
    height:18px;
    margin-top:1px;
    border-color:var(--movcues-muted,#64748b);
    font-size:11px;
  }
  .movcues-checklist--minimal-layout [data-state="completed"] [data-movcues-checklist-item-role="state"] {
    background:var(--movcues-primary,#2563eb);
    border-color:var(--movcues-primary,#2563eb);
    color:var(--movcues-primary-fg,#fff);
  }
  .movcues-checklist--minimal-layout .movcues-checklist__item[data-state="locked"] {
    opacity:1;
    color:var(--movcues-muted,#526174);
  }
  .movcues-checklist--minimal-layout [data-state="locked"] [data-movcues-checklist-item-role="state"] {
    border-style:dashed;
  }
  .movcues-checklist--minimal-layout [data-movcues-checklist-role="collapse"],
  .movcues-checklist--minimal-layout [data-movcues-checklist-role="dismiss"] {
    width:var(--movcues-close-height,28px);
    min-height:var(--movcues-close-height,28px);
    padding:0;
    border:0;
    border-radius:var(--movcues-close-radius,6px);
    background:var(--movcues-close-bg,transparent);
    color:var(--movcues-close-fg,var(--movcues-muted,#526174));
    text-align:center;
  }
  .movcues-checklist--minimal-layout :is([data-movcues-checklist-role="collapse"],[data-movcues-checklist-role="dismiss"]):hover {
    background:var(--movcues-close-bg,var(--movcues-surface,#f1f5f9));
  }
  .movcues-checklist--minimal-layout .movcues-cell:has(> [hidden],> [data-movcues-checklist-role="description"]:empty,> [data-movcues-checklist-role="remaining-count"]:empty) {
    display:none;
  }
  .movcues-checklist--minimal-layout:has([data-movcues-checklist-view="launcher"].is-active) {
    padding:10px 12px;
  }
  .movcues-checklist--minimal-layout [data-movcues-checklist-role="launcher-label"] {
    font-weight:650;
  }
  .movcues-checklist--minimal-layout [data-movcues-checklist-role="remaining-count"] {
    min-width:22px;
    padding:2px 5px;
    border-radius:20px;
    background:var(--movcues-surface,#eff4fc);
    text-align:center;
    font-weight:650;
    font-variant-numeric:tabular-nums;
  }
  .movcues-checklist--minimal-layout .movcues-icon {
    display:grid;
    place-items:center;
    width:26px;
    height:26px;
    border-radius:50%;
    background:var(--movcues-primary,#2563eb);
    color:var(--movcues-primary-fg,#fff);
  }
  .movcues-checklist--minimal-layout :is(button,[role="button"]):focus-visible {
    outline:2px solid var(--movcues-focus,var(--movcues-primary,#2563eb));
    outline-offset:1px;
  }
`;
function setChecklistProgress(checklist, completed, total) {
  checklist.style.setProperty("--movcues-checklist-progress", `${total ? completed / total * 100 : 0}%`);
  const text = checklist.querySelector('[data-movcues-checklist-role="progress"]');
  if (text) text.textContent = `${completed} of ${total} complete`;
  const track = checklist.querySelector(".movcues-checklist-progress-track");
  if (track) {
    track.setAttribute("role", "progressbar");
    track.setAttribute("aria-label", "Checklist progress");
    track.setAttribute("aria-valuemax", String(total));
    track.setAttribute("aria-valuenow", String(completed));
  }
}
class ChecklistRenderer {
  constructor() {
    this.host = null;
  }
  render(checklist, callbacks, forceLauncher = false) {
    var _a, _b, _c, _d;
    this.destroy();
    const nodes = sanitizeBuilderHtml(checklist.definition.builder.html);
    const css = safeBuilderCss(checklist.definition.builder.css);
    if (!nodes || css === null) return false;
    this.host = document.createElement("div");
    this.host.dataset.movcuesChecklist = checklist.id;
    const side = checklist.definition.behavior.position === "bottom-left" ? "left:16px" : "right:16px";
    const zIndex = forceLauncher ? ALWAYS_ON_TOP_Z_INDEX - 1 : ALWAYS_ON_TOP_Z_INDEX + 1;
    this.host.style.cssText = `position:fixed;bottom:16px;${side};z-index:${zIndex};pointer-events:auto`;
    const root = this.host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `:host{all:initial}.surface{position:relative;pointer-events:auto}.surface>.movcues-widget{position:relative!important;inset:auto!important}${css}`;
    root.appendChild(style);
    const surface = document.createElement("div");
    surface.className = "surface";
    surface.append(...nodes);
    root.appendChild(surface);
    const authoredRoot = surface.querySelector('[data-movcues-checklist-role="root"]');
    if (!authoredRoot || surface.querySelectorAll('[data-movcues-checklist-role="root"]').length !== 1) {
      this.destroy();
      return false;
    }
    const minimal = authoredRoot.classList.contains("movcues-checklist--minimal-layout");
    const themeStyle = document.createElement("style");
    themeStyle.textContent = THEME_RUNTIME_CSS + (minimal ? MINIMAL_CHECKLIST_CSS : "");
    root.insertBefore(themeStyle, surface);
    const design = checklist.definition.design;
    if (design) applyThemeStyles(authoredRoot, design, true);
    const localPresentation = getBuilderWidgetPresentation(checklist.definition.builder);
    if (design || localPresentation) {
      const localSource = ((_a = checklist.definition.builder.projectData.movcues) == null ? void 0 : _a.authoringSurface) === "source";
      mountThemePresentation(authoredRoot, root, localPresentation ?? ((_c = (_b = design == null ? void 0 : design.theme.siteTheme) == null ? void 0 : _b.presentations) == null ? void 0 : _c.checklist), localSource);
    }
    const requiredRoles = ["title", "description", "progress", "items", "launcher-label", "remaining-count", "completion-title", "completion-description", "completion-acknowledge"];
    const requiredViews = ["expanded", "launcher", "completion"];
    if (requiredRoles.some((role) => authoredRoot.querySelectorAll(`[data-movcues-checklist-role="${role}"]`).length !== 1) || requiredViews.some((view2) => authoredRoot.querySelectorAll(`[data-movcues-checklist-view="${view2}"]`).length !== 1)) {
      this.destroy();
      return false;
    }
    const itemElements = /* @__PURE__ */ new Map();
    for (const element of Array.from(authoredRoot.querySelectorAll("[data-movcues-checklist-item-id]"))) {
      const id = element.dataset.movcuesChecklistItemId;
      if (!id || itemElements.has(id) || element.querySelectorAll('[data-movcues-checklist-item-role="state"]').length !== 1 || element.querySelectorAll('[data-movcues-checklist-item-role="title"]').length !== 1 || element.querySelectorAll('[data-movcues-checklist-item-role="description"]').length !== 1) {
        this.destroy();
        return false;
      }
      itemElements.set(id, element);
    }
    if (checklist.definition.items.some((item) => !itemElements.has(item.id)) || itemElements.size !== checklist.definition.items.length) {
      this.destroy();
      return false;
    }
    const cellDocument = authoredRoot.dataset.movcuesDocumentVersion === "4";
    setText(authoredRoot, "title", checklist.definition.title);
    setText(authoredRoot, "description", checklist.definition.description ?? "");
    if (!cellDocument) setText(authoredRoot, "launcher-label", checklist.definition.title);
    setText(authoredRoot, "completion-title", checklist.definition.completionMessage.title);
    setText(authoredRoot, "completion-description", checklist.definition.completionMessage.description ?? "");
    setText(authoredRoot, "completion-acknowledge", checklist.definition.completionMessage.acknowledgeLabel);
    authoredRoot.querySelectorAll('[data-movcues-checklist-role="dismiss"]').forEach((element) => {
      element.hidden = !checklist.definition.behavior.dismissible;
    });
    const completed = new Set(checklist.progress.completedItemIds);
    const remaining = checklist.definition.items.length - completed.size;
    setChecklistProgress(authoredRoot, completed.size, checklist.definition.items.length);
    setText(authoredRoot, "remaining-count", checklist.definition.behavior.showRemainingCount ? String(remaining) : "");
    const container = authoredRoot.querySelector('[data-movcues-checklist-role="items"]');
    if (!container) {
      this.destroy();
      return false;
    }
    checklist.definition.items.forEach((item, index) => {
      var _a2;
      const element = itemElements.get(item.id);
      if (!cellDocument) container.appendChild(element);
      const state = ((_a2 = checklist.progress.items[index]) == null ? void 0 : _a2.state) ?? "locked";
      element.dataset.state = state;
      element.setAttribute("aria-disabled", state === "locked" ? "true" : "false");
      setText(element, "title", item.title, true);
      setText(element, "description", item.description ?? "", true);
    });
    const view = checklist.progress.complete ? "completion" : forceLauncher || checklist.progress.collapsed ? "launcher" : "expanded";
    authoredRoot.querySelectorAll("[data-movcues-checklist-view]").forEach((element) => element.classList.toggle("is-active", element.dataset.movcuesChecklistView === view));
    const launcher = authoredRoot.querySelector('[data-movcues-checklist-view="launcher"]');
    if (minimal && launcher && launcher.tagName !== "BUTTON") {
      launcher.setAttribute("role", "button");
      launcher.tabIndex = 0;
      (_d = launcher.querySelector(".movcues-icon")) == null ? void 0 : _d.setAttribute("aria-hidden", "true");
      launcher.addEventListener("keydown", (event) => {
        if (event.target !== launcher || event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        callbacks.onOpen();
      });
    }
    authoredRoot.addEventListener("click", (event) => {
      var _a2;
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      const item = target.closest("[data-movcues-checklist-item-id]");
      if (item && item.dataset.state !== "locked") {
        callbacks.onItemClick(item.dataset.movcuesChecklistItemId);
        return;
      }
      const role = (_a2 = target.closest("[data-movcues-checklist-role]")) == null ? void 0 : _a2.dataset.movcuesChecklistRole;
      if (role === "launcher-label" || target.closest('[data-movcues-checklist-view="launcher"]')) callbacks.onOpen();
      else if (role === "collapse") callbacks.onCollapse();
      else if (role === "completion-acknowledge") callbacks.onAcknowledge();
      else if (role === "dismiss") callbacks.onDismiss();
    });
    document.documentElement.appendChild(this.host);
    return true;
  }
  destroy() {
    var _a;
    (_a = this.host) == null ? void 0 : _a.remove();
    this.host = null;
  }
}
function setText(root, role, value, itemRole = false) {
  const attribute = itemRole ? "data-movcues-checklist-item-role" : "data-movcues-checklist-role";
  const element = root.querySelector(`[${attribute}="${role}"]`);
  if (element) element.textContent = value;
}
class ChecklistManager {
  constructor(apiBase, siteId, session, launchGuide) {
    this.apiBase = apiBase;
    this.siteId = siteId;
    this.session = session;
    this.launchGuide = launchGuide;
    this.renderer = new ChecklistRenderer();
    this.current = null;
    this.impressionId = null;
    this.shown = /* @__PURE__ */ new Set();
    this.forceLauncher = false;
    this.destroyed = false;
    this.refreshPromise = null;
    this.trailingRefresh = false;
  }
  setChecklist(checklist) {
    var _a;
    if (this.destroyed) return;
    if (!checklist) {
      this.current = null;
      this.impressionId = null;
      this.renderer.destroy();
      return;
    }
    if (((_a = this.current) == null ? void 0 : _a.id) !== checklist.id || this.current.versionId !== checklist.versionId) this.impressionId = null;
    this.current = checklist;
    this.render();
    const key = `${checklist.id}:${checklist.versionId}`;
    if (!this.shown.has(key)) {
      this.shown.add(key);
      void this.action("shown").then((response) => {
        if (response == null ? void 0 : response.impressionId) this.impressionId = response.impressionId;
      });
    }
  }
  setTransientActive(active) {
    this.forceLauncher = active;
    if (this.current) this.render();
  }
  hasChecklist() {
    return Boolean(this.current);
  }
  refresh() {
    if (!this.current || this.destroyed) return Promise.resolve();
    if (this.refreshPromise) {
      this.trailingRefresh = true;
      return this.refreshPromise;
    }
    const current = this.current;
    this.refreshPromise = this.request(`${this.path(current)}/refresh`, { versionId: current.versionId }).then((response) => {
      if (this.current === current && (response == null ? void 0 : response.items)) {
        current.progress = response;
        this.render();
      }
    }).finally(() => {
      this.refreshPromise = null;
      if (this.trailingRefresh) {
        this.trailingRefresh = false;
        void this.refresh();
      }
    });
    return this.refreshPromise;
  }
  destroy() {
    this.destroyed = true;
    this.current = null;
    this.renderer.destroy();
  }
  render() {
    const current = this.current;
    if (!current) return;
    const mounted = this.renderer.render(current, { onOpen: () => void this.transition("open"), onCollapse: () => void this.transition("collapse"), onDismiss: () => void this.transition("dismiss"), onAcknowledge: () => void this.transition("completion_acknowledged"), onItemClick: (id) => void this.clickItem(id) }, this.forceLauncher);
    if (!mounted) {
      this.current = null;
      this.renderer.destroy();
    }
  }
  async transition(action) {
    const current = this.current;
    if (!current) return;
    const response = await this.action(action);
    if (this.current !== current) return;
    if (response == null ? void 0 : response.progress) current.progress = response.progress;
    if (action === "dismiss" || action === "completion_acknowledged") {
      this.current = null;
      this.renderer.destroy();
      return;
    }
    current.progress.collapsed = action === "collapse";
    this.render();
  }
  async clickItem(itemId) {
    const current = this.current;
    if (!current) return;
    const pageViewId = this.session.getPageViewId();
    const response = await this.action("item_click", itemId);
    const latest = this.current;
    if (!response || (latest == null ? void 0 : latest.id) !== current.id || latest.versionId !== current.versionId || this.session.getPageViewId() !== pageViewId) return;
    if (response.progress) latest.progress = response.progress;
    this.render();
    const item = response.item;
    if (!item) return;
    if (item.action.type === "launch_guide") await this.launchGuide(item.action.experienceId, { source: "checklist", checklistExperienceId: current.id, itemId });
    else if (item.action.type === "navigate") {
      try {
        const url = new URL(item.action.url, location.href);
        if (url.origin === location.origin) location.assign(url.href);
      } catch {
      }
    } else if (item.action.type === "open_url") {
      try {
        const url = new URL(item.action.url);
        if (/^https?:$/.test(url.protocol)) window.open(url.href, "_blank", "noopener,noreferrer");
      } catch {
      }
    }
  }
  action(action, itemId) {
    const current = this.current;
    if (!current) return Promise.resolve(null);
    return this.request(`${this.path(current)}/actions`, { versionId: current.versionId, impressionId: this.impressionId ?? void 0, action, itemId });
  }
  path(current) {
    return `/public/sites/${encodeURIComponent(this.siteId)}/checklists/${encodeURIComponent(current.id)}`;
  }
  async request(path, body) {
    try {
      const userId = this.session.getIdentifiedUserId();
      const response = await fetch(`${this.apiBase}${path}`, { method: "POST", credentials: "omit", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, url: location.href, anonymousId: this.session.getAnonymousId(), ...userId ? { trackedUserId: userId } : {}, sessionId: this.session.getSessionId(), pageViewId: this.session.getPageViewId(), timestamp: Date.now() }) });
      return response.ok ? await response.json() : null;
    } catch {
      return null;
    }
  }
}
function localEntry(path, origin) {
  if (typeof path !== "string" || !/^\/(?!\/)/.test(path) || /[\\\u0000-\u0020\u007f]/.test(path) || path.length > 1e3) return null;
  try {
    const url = new URL(path, origin);
    return url.origin === origin && !url.username && !url.password && !url.search && (!url.hash || url.hash.startsWith("#/") && !url.hash.includes("?")) ? url : null;
  } catch {
    return null;
  }
}
function canRestoreGuidance(value) {
  if (!value.entry) return true;
  const destination = value.navigationApproved && localEntry(value.entry, location.origin);
  return Boolean(destination && destination.pathname + destination.hash === location.pathname + location.hash.split("?")[0]);
}
class ExperienceLoader {
  constructor(apiBase, siteId, session, trackEvent, geoOptions, loadGeoAgent, loadSurvey) {
    this.apiBase = apiBase;
    this.siteId = siteId;
    this.session = session;
    this.trackEvent = trackEvent;
    this.geoOptions = geoOptions;
    this.loadGeoAgent = loadGeoAgent;
    this.eligibility = new EligibilityEngine();
    this.state = new ExperienceStateStore();
    this.active = null;
    this.pausedGuide = null;
    this.queued = null;
    this.justFinishedId = null;
    this.destroyed = false;
    this.hasChecklistCandidates = false;
    this.geoAgent = null;
    this.guidance = null;
    this.geoGeneration = 0;
    this.lastRoute = location.href;
    this.deliveryEpoch = 0;
    this.surveyCheckpoints = /* @__PURE__ */ new Map();
    this.finishing = /* @__PURE__ */ new Set();
    this.manifestAbort = new AbortController();
    this.evaluations = /* @__PURE__ */ new Map();
    this.owner = "";
    this.context = "";
    this.triggerLeases = /* @__PURE__ */ new Map();
    this.checkpointSurvey = () => {
      var _a, _b, _c;
      void ((_c = (_b = (_a = this.active) == null ? void 0 : _a.survey) == null ? void 0 : _b.checkpoint()) == null ? void 0 : _c.catch(() => {
      }));
    };
    this.renderer = new ExperienceRenderer(loadSurvey);
    this.checklist = new ChecklistManager(apiBase, siteId, session, (id, context) => this.launch(id, context));
    this.owner = this.ownerKey();
    this.context = this.contextKey();
    this.state = new ExperienceStateStore(this.stateScope());
  }
  evaluate(trigger, revalidate = false, initial) {
    if (this.destroyed) return Promise.resolve();
    this.syncContext();
    const url = manifestRequestUrl(this.apiBase, this.siteId, this.session, trigger);
    const current = this.evaluations.get(url);
    if (current) {
      if (!revalidate) return current.followUp ?? current.promise;
      const signal = this.manifestAbort.signal;
      return current.followUp ?? (current.followUp = current.promise.then(() => signal.aborted ? void 0 : this.evaluate(trigger)));
    }
    const promise = this.deliver(url, trigger, initial).finally(() => {
      var _a;
      if (((_a = this.evaluations.get(url)) == null ? void 0 : _a.promise) === promise) this.evaluations.delete(url);
    });
    this.evaluations.set(url, { promise });
    return promise;
  }
  invalidateDelivery() {
    this.manifestAbort.abort();
    this.manifestAbort = new AbortController();
    this.evaluations.clear();
    this.deliveryEpoch++;
  }
  async deliver(url, trigger, initial) {
    var _a, _b, _c;
    const context = this.contextKey();
    const signal = this.manifestAbort.signal;
    const isCurrent = () => !this.destroyed && !signal.aborted && context === this.contextKey();
    try {
      for (const [name, lease] of this.triggerLeases) if (lease.expiresAt <= Date.now()) this.triggerLeases.delete(name);
      const manifest = await this.fetchExperiences(url, signal, initial);
      if (!isCurrent() || url !== manifestRequestUrl(this.apiBase, this.siteId, this.session, trigger)) return;
      if (!trigger) this.reconcileGeoAgent(manifest.geoAgent);
      if (!trigger) {
        const leases = [...this.triggerLeases];
        for (let offset = 0; offset < leases.length && isCurrent(); offset += 4) {
          const candidates2 = await Promise.all(leases.slice(offset, offset + 4).map(async ([name, lease]) => {
            const url2 = manifestRequestUrl(this.apiBase, this.siteId, this.session, name);
            const result = await this.fetchExperiences(url2, signal).catch(() => void 0);
            return result && this.triggerLeases.get(name) === lease && lease.expiresAt > Date.now() ? result.experiences.filter((item) => lease.ids.has(item.id)) : [];
          }));
          manifest.experiences.push(...candidates2.flat());
        }
      }
      if (!isCurrent()) return;
      if (trigger) {
        const ids = new Set(manifest.experiences.filter((item) => {
          var _a2;
          return item.id !== ((_a2 = this.active) == null ? void 0 : _a2.experience.id);
        }).map((item) => item.id));
        if (ids.size) {
          this.triggerLeases.delete(trigger);
          this.triggerLeases.set(trigger, { ids, expiresAt: Date.now() + 3e4 });
        } else this.triggerLeases.delete(trigger);
        while (this.triggerLeases.size > 20) this.triggerLeases.delete(this.triggerLeases.keys().next().value);
      }
      this.hasChecklistCandidates = manifest.hasChecklists;
      this.checklist.setChecklist(manifest.checklists[0] ?? null);
      const restoration = !trigger && (((_a = this.guidance) == null ? void 0 : _a.hasSession()) || this.hasStoredGuidance()) ? this.restoreGuidance(context) : void 0;
      const experiences = manifest.experiences;
      const candidates = experiences.filter((item, index, all) => {
        var _a2;
        return item.id !== ((_a2 = this.active) == null ? void 0 : _a2.experience.id) && item.id !== this.justFinishedId && !this.finishing.has(item.id) && all.findIndex((candidate) => candidate.id === item.id) === index;
      });
      const chosen = this.eligibility.choose(candidates);
      if (restoration && chosen && !this.active && !this.pausedGuide) {
        await restoration;
        if (!isCurrent()) return;
      }
      this.justFinishedId = null;
      if (this.active) {
        const activeGuide = this.activeGuide();
        if (activeGuide && ((_b = activeGuide.launchContext) == null ? void 0 : _b.source) !== "geo_agent" && chosen && chosen.priority > activeGuide.experience.priority && chosen.interruptPolicy === "interrupt") {
          this.pauseGuide();
          this.show(chosen);
        } else if (chosen) this.queued = chosen;
        return;
      }
      if (this.pausedGuide) {
        if (chosen && chosen.id !== this.pausedGuide.experience.id && chosen.priority > this.pausedGuide.experience.priority && chosen.interruptPolicy === "interrupt") this.show(chosen);
        else this.resumeGuide();
        return;
      }
      if (!chosen) return;
      const stored = this.state.getGuideProgress();
      const stepId = ((_c = stored == null ? void 0 : stored.launchContext) == null ? void 0 : _c.source) !== "geo_agent" && isGuideDefinition(chosen.definition) && (stored == null ? void 0 : stored.experienceId) === chosen.id && stored.versionId === chosen.versionId ? stored.currentStepId : void 0;
      if (stepId && (stored == null ? void 0 : stored.launchContext) && stored.navigationAttempted && isGuideDefinition(chosen.definition)) {
        const step = chosen.definition.steps.find((item) => item.id === stepId);
        const target = step && guideStepRequiresTarget(step) ? step.target : void 0;
        if (!matchesGuideTargetPage(target, currentPagePath())) {
          this.state.clearGuideProgress(chosen.id);
          this.checklist.setTransientActive(false);
          return;
        }
      }
      this.show(chosen, stepId, stepId ? stored ?? void 0 : void 0);
    } catch {
    }
  }
  onRouteChange() {
    var _a, _b, _c, _d, _e, _f;
    if (this.destroyed) return;
    if (this.lastRoute === location.href) return;
    this.lastRoute = location.href;
    const route = this.lastRoute;
    const activeGuide = this.activeGuide();
    if (!this.geoAgent || ((_a = this.geoAgentDelivery) == null ? void 0 : _a.configuration.persistence) === "page" && !((_c = (_b = this.geoAgent).hasAdaptiveTask) == null ? void 0 : _c.call(_b))) this.clearGeoAgent();
    else (_e = (_d = this.geoAgent).screenRouteChanged) == null ? void 0 : _e.call(_d);
    if (((_f = activeGuide == null ? void 0 : activeGuide.launchContext) == null ? void 0 : _f.source) === "geo_agent") {
      this.renderer.destroy();
      activeGuide.readyStepId = null;
      const guidance = this.guidance;
      void this.evaluate();
      void (guidance == null ? void 0 : guidance.check().then((authorized) => {
        if (authorized !== false && guidance.hasSession() && !this.destroyed && location.href === route && this.active === activeGuide) this.applyRouteChange(false);
      }));
    } else this.applyRouteChange();
  }
  applyRouteChange(refresh = true) {
    const activeGuide = this.activeGuide();
    if (activeGuide) {
      const advanced = activeGuide.stepEntryRoute !== location.href && this.advanceForRoute(activeGuide);
      if (!advanced) {
        activeGuide.stepEntryRoute = location.href;
        this.persistGuide(activeGuide, "active");
        this.renderActiveGuide();
      } else if (!this.active) return;
    } else if (this.active) {
      this.leaveSurvey(this.active);
      this.renderer.destroy();
      this.active = null;
      this.checklist.setTransientActive(false);
    } else if (this.pausedGuide) this.advanceForRoute(this.pausedGuide);
    if (refresh) void this.evaluate();
  }
  onCustomEvent(name) {
    var _a;
    const activeGuide = this.activeGuide();
    if (activeGuide) {
      const step = this.currentGuideStep(activeGuide);
      if (activeGuide.readyStepId === activeGuide.currentStepId && ((_a = step == null ? void 0 : step.advance) == null ? void 0 : _a.type) === "custom_event" && step.advance.eventName === name) {
        this.advanceGuide();
        return;
      }
    }
    void this.evaluate(name);
  }
  refreshChecklist() {
    return this.evaluate();
  }
  hasActiveChecklist() {
    return this.hasChecklistCandidates || this.checklist.hasChecklist();
  }
  ownerKey() {
    return JSON.stringify([this.siteId, this.session.getAnonymousId(), this.session.getIdentifiedUserId()]);
  }
  contextKey() {
    return JSON.stringify([this.ownerKey(), this.session.getSessionId(), location.href]);
  }
  stateScope() {
    return JSON.stringify([this.siteId, this.session.getIdentifiedUserId() ?? this.session.getAnonymousId()]);
  }
  /** First identification promotes anonymous guide continuation. Different
   * accounts/logout never inherit active UI; persisted server progress is kept. */
  resetContext(preserveAnonymousProgress = false) {
    var _a, _b, _c, _d, _e, _f, _g;
    const progress = preserveAnonymousProgress ? this.state.getGuideProgress() : null;
    if (((_b = (_a = this.state.getGuideProgress()) == null ? void 0 : _a.launchContext) == null ? void 0 : _b.source) === "geo_agent") this.state.clearGuideProgress();
    (_d = (_c = this.geoAgent) == null ? void 0 : _c.revokeGuidance) == null ? void 0 : _d.call(_c);
    (_e = this.guidance) == null ? void 0 : _e.reset();
    (_f = this.guidanceControl) == null ? void 0 : _f.remove();
    this.invalidateDelivery();
    for (const runtime of [this.active, this.pausedGuide]) if (runtime) runtime.invalidated = true;
    window.removeEventListener("pagehide", this.checkpointSurvey);
    this.surveyCheckpoints.clear();
    this.renderer.destroy();
    this.active = null;
    this.pausedGuide = null;
    this.queued = null;
    this.triggerLeases.clear();
    this.finishing.clear();
    this.justFinishedId = null;
    this.checklist.destroy();
    this.clearGeoAgent(true);
    this.checklist = new ChecklistManager(this.apiBase, this.siteId, this.session, (id, context) => this.launch(id, context));
    this.hasChecklistCandidates = false;
    this.owner = this.ownerKey();
    this.context = this.contextKey();
    this.state = new ExperienceStateStore(this.stateScope());
    if (progress && ((_g = progress.launchContext) == null ? void 0 : _g.source) !== "geo_agent") this.state.setGuideProgress(progress);
  }
  syncContext() {
    if (this.owner !== this.ownerKey()) this.resetContext();
    else if (this.context !== this.contextKey()) {
      this.invalidateDelivery();
      this.triggerLeases.clear();
      this.queued = null;
      this.context = this.contextKey();
    }
  }
  owns(runtime) {
    return !this.destroyed && !runtime.invalidated && runtime.owner === this.ownerKey();
  }
  launchExperience(experienceId) {
    return this.launch(experienceId, { source: "api" });
  }
  clearGeoAgent(clearPersistence = false) {
    var _a;
    this.geoGeneration++;
    clearTimeout(this.geoRefreshTimer);
    this.geoRefreshTimer = void 0;
    (_a = this.geoAgent) == null ? void 0 : _a.destroy(clearPersistence);
    this.geoAgent = null;
    this.geoAgentDelivery = void 0;
    if (this.guidance) this.notifyGuidance(this.guidance.status());
  }
  hasStoredGuidance() {
    try {
      const stored = JSON.parse(sessionStorage.getItem(`movcues:geo-guidance:${this.ownerKey()}`) ?? "null");
      return Boolean(stored && Number.isFinite(stored.expiresAt) && stored.expiresAt > Date.now() && canRestoreGuidance(stored));
    } catch {
      return false;
    }
  }
  async restoreGuidance(context) {
    var _a, _b, _c;
    try {
      if (!this.guidance) {
        const bundle = await ((_b = this.loadGeoAgent) == null ? void 0 : _b.call(this, (_a = this.geoOptions) == null ? void 0 : _a.bundleUrl));
        if (!bundle || this.destroyed || context !== this.contextKey()) return;
        this.ensureGuidance(bundle);
      }
      await ((_c = this.guidance) == null ? void 0 : _c.restore());
    } catch {
    }
  }
  notifyGuidance(status) {
    var _a, _b, _c;
    (_b = (_a = this.geoAgent) == null ? void 0 : _a.guidanceChanged) == null ? void 0 : _b.call(_a, status);
    (_c = this.guidanceControl) == null ? void 0 : _c.remove();
    this.guidanceControl = void 0;
    if (this.destroyed || this.geoAgent || !["starting", "started", "waiting"].includes(status.state)) return;
    this.scheduleGeoAgentCheck(this.geoGeneration);
    const control = document.createElement("button");
    control.type = "button";
    control.textContent = "Cancel walkthrough";
    control.dataset.movcuesGuidanceCancel = "";
    control.dataset.private = "";
    control.style.cssText = "position:fixed;bottom:16px;right:16px;z-index:2147483647;padding:8px 12px;border:1px solid #64748b;border-radius:8px;background:#fff;color:#0f172a;font:14px system-ui;cursor:pointer";
    control.onclick = () => {
      var _a2;
      return (_a2 = this.guidance) == null ? void 0 : _a2.cancel();
    };
    (document.body ?? document.documentElement).append(control);
    this.guidanceControl = control;
  }
  ensureGuidance(bundle) {
    var _a, _b;
    if (this.guidance || !bundle.createGuidance) return;
    this.guidance = bundle.createGuidance(this.apiBase, this.siteId, {
      owner: () => this.ownerKey(),
      identity: (_a = this.geoOptions) == null ? void 0 : _a.identityToken,
      navigate: (_b = this.geoOptions) == null ? void 0 : _b.navigateToGuidanceEntry,
      blocker: () => this.activeGuide() || this.pausedGuide ? "guide" : this.active ? "experience" : null,
      mount: (experience, id, stepId, replace) => this.mountGuidance(experience, id, stepId, replace),
      stop: (id) => {
        var _a2, _b2;
        const context = (_a2 = this.active) == null ? void 0 : _a2.launchContext;
        if ((context == null ? void 0 : context.source) === "geo_agent" && context.guidanceId === id) {
          void this.finish(this.active, "dismissed", false, true);
        }
        const progress = this.state.getGuideProgress();
        if (((_b2 = progress == null ? void 0 : progress.launchContext) == null ? void 0 : _b2.source) === "geo_agent" && progress.launchContext.guidanceId === id) this.state.clearGuideProgress();
      },
      notify: (status) => this.notifyGuidance(status)
    });
  }
  async mountGuidance(experience, id, stepId, replace) {
    var _a, _b, _c, _d;
    const context = this.contextKey();
    const active = this.activeGuide() ?? this.pausedGuide;
    if (this.active && !this.activeGuide()) return false;
    if (active) {
      if (!replace || ((_a = active.launchContext) == null ? void 0 : _a.source) === "geo_agent") return false;
      await this.finish(active, "dismissed", false, true);
      if (this.destroyed || this.active || this.contextKey() !== context || !((_b = this.guidance) == null ? void 0 : _b.hasSession())) return false;
    }
    this.deliveryEpoch++;
    const progress = this.state.getGuideProgress();
    const saved = ((_c = progress == null ? void 0 : progress.launchContext) == null ? void 0 : _c.source) === "geo_agent" && progress.launchContext.guidanceId === id && progress.experienceId === experience.id && progress.versionId === experience.versionId ? progress : void 0;
    this.show({ ...experience, launchContext: { source: "geo_agent", guidanceId: id } }, (saved == null ? void 0 : saved.currentStepId) ?? stepId, saved);
    return ((_d = this.activeGuide()) == null ? void 0 : _d.experience.id) === experience.id;
  }
  reconcileGeoAgent(candidate) {
    var _a, _b, _c, _d;
    const current = this.geoAgentDelivery;
    if ((candidate == null ? void 0 : candidate.versionId) === (current == null ? void 0 : current.versionId) && (candidate == null ? void 0 : candidate.id) === (current == null ? void 0 : current.id)) {
      (_b = (_a = this.geoAgent) == null ? void 0 : _a.screenRouteVerified) == null ? void 0 : _b.call(_a);
      return;
    }
    this.clearGeoAgent();
    if (!candidate || ((_c = candidate.configuration) == null ? void 0 : _c.schemaVersion) !== 1 || !this.loadGeoAgent) return;
    this.geoAgentDelivery = candidate;
    const generation = this.geoGeneration;
    const ownerKey = this.ownerKey();
    const route = location.href;
    void this.loadGeoAgent((_d = this.geoOptions) == null ? void 0 : _d.bundleUrl).then((bundle) => {
      var _a2, _b2, _c2;
      if (generation !== this.geoGeneration || this.destroyed || ownerKey !== this.ownerKey() || route !== location.href) return;
      if (!bundle) {
        this.clearGeoAgent();
        return;
      }
      if ((_a2 = candidate.configuration.guidance) == null ? void 0 : _a2.enabled) this.ensureGuidance(bundle);
      this.geoAgent = bundle.mount(candidate, {
        ...this.geoOptions,
        mountGuidanceFollower,
        guidanceVisitor: (_b2 = this.guidance) == null ? void 0 : _b2.visitor(candidate.id),
        siteId: this.siteId,
        apiBase: this.apiBase,
        ownerKey,
        onUnavailable: () => {
          if (generation === this.geoGeneration) this.clearGeoAgent();
        },
        ...this.guidance && ((_c2 = candidate.configuration.guidance) == null ? void 0 : _c2.enabled) ? { guidance: {
          start: (input) => this.guidance.start(candidate, input),
          navigate: () => {
            void this.guidance.navigate();
          },
          cancel: () => this.guidance.cancel(),
          status: () => this.guidance.status()
        } } : {}
      });
      if (this.guidance) this.notifyGuidance(this.guidance.status());
      this.scheduleGeoAgentCheck(generation);
    }).catch(() => {
      if (generation === this.geoGeneration) this.clearGeoAgent();
    });
  }
  scheduleGeoAgentCheck(generation) {
    if (this.geoRefreshTimer !== void 0 || this.destroyed) return;
    this.geoRefreshTimer = setTimeout(async () => {
      var _a, _b;
      this.geoRefreshTimer = void 0;
      if (generation !== this.geoGeneration || this.destroyed) return;
      if (document.visibilityState !== "hidden") {
        const context = this.contextKey();
        const signal = AbortSignal.timeout(8e3);
        try {
          const url = manifestRequestUrl(this.apiBase, this.siteId, this.session);
          const evaluation = this.evaluations.get(url);
          const manifest = evaluation ? await evaluation.promise.then(() => void 0) : await this.fetchExperiences(url, signal);
          if (generation === this.geoGeneration && context === this.contextKey()) {
            if (manifest) this.reconcileGeoAgent(manifest.geoAgent);
            await ((_a = this.guidance) == null ? void 0 : _a.check());
          }
        } catch {
        }
      }
      if (generation === this.geoGeneration && (this.geoAgentDelivery || ((_b = this.guidance) == null ? void 0 : _b.hasSession()))) this.scheduleGeoAgentCheck(generation);
    }, 6e4);
  }
  destroy() {
    var _a;
    window.removeEventListener("pagehide", this.checkpointSurvey);
    this.surveyCheckpoints.clear();
    this.destroyed = true;
    (_a = this.guidance) == null ? void 0 : _a.destroy();
    this.clearGeoAgent();
    this.invalidateDelivery();
    this.renderer.destroy();
    this.checklist.destroy();
    this.active = null;
    this.pausedGuide = null;
    this.queued = null;
  }
  async fetchExperiences(url, signal, initial) {
    const response = await ((initial == null ? void 0 : initial.url) === url ? initial.response : requestManifest(url, signal));
    if (!response.ok) {
      if (response.status >= 500 || response.status === 429) throw new Error("Experience delivery is temporarily unavailable");
      return { experiences: [], checklists: [], hasChecklists: this.hasChecklistCandidates };
    }
    const manifest = await response.json();
    return { experiences: Array.isArray(manifest.experiences) ? manifest.experiences : [], checklists: Array.isArray(manifest.checklists) ? manifest.checklists : [], hasChecklists: manifest.hasChecklists === true, geoAgent: manifest.geoAgent };
  }
  show(experience, requestedStepId, progress) {
    var _a, _b, _c;
    if (((_a = this.queued) == null ? void 0 : _a.id) === experience.id) this.queued = null;
    for (const [name, lease] of this.triggerLeases) {
      lease.ids.delete(experience.id);
      if (!lease.ids.size) this.triggerLeases.delete(name);
    }
    const definition = isGuideDefinition(experience.definition) ? experience.definition : null;
    const currentStepId = (definition == null ? void 0 : definition.steps.some((step) => step.id === requestedStepId)) ? requestedStepId : (_b = definition == null ? void 0 : definition.steps[0]) == null ? void 0 : _b.id;
    const impressionId = (progress == null ? void 0 : progress.impressionId) ?? experience.impressionId ?? null;
    const ids = (value) => new Set(Array.isArray(value) ? value.filter((id) => typeof id === "string").slice(0, 20) : []);
    const runtime = { identity: { anonymousId: this.session.getAnonymousId(), trackedUserId: this.session.getIdentifiedUserId() ?? void 0, sessionId: this.session.getSessionId(), pageViewId: this.session.getPageViewId() }, owner: this.ownerKey(), invalidated: false, experience, currentStepId, impressionId, shownRequested: Boolean(impressionId || (progress == null ? void 0 : progress.shownRequested)), shownPromise: null, stepStartedAt: null, visibleStepId: null, readyStepId: null, seenStepIds: ids(progress == null ? void 0 : progress.seenStepIds), completedStepIds: ids(progress == null ? void 0 : progress.completedStepIds), finished: false, stepEntryRoute: location.href, launchContext: (progress == null ? void 0 : progress.launchContext) ?? experience.launchContext };
    this.active = runtime;
    this.checklist.setTransientActive(((_c = runtime.launchContext) == null ? void 0 : _c.source) === "checklist");
    if (currentStepId) this.persistGuide(runtime, "active");
    const mounted = currentStepId ? progress && progress.clickPending !== true && (!progress.routePath || progress.routePath !== currentPagePath()) && this.advanceForRoute(runtime, progress.routePath) ? true : (this.renderActiveGuide(), true) : this.renderer.render(experience, this.callbacks(runtime), currentStepId);
    if (!mounted && this.active === runtime) {
      this.active = null;
      this.checklist.setTransientActive(false);
      if (currentStepId) this.state.clearGuideProgress(experience.id);
    }
  }
  callbacks(runtime) {
    const stepId = runtime.currentStepId;
    const valid = () => {
      if (runtime.owner !== this.ownerKey()) this.syncContext();
      return this.owns(runtime) && this.active === runtime && !runtime.finished && runtime.currentStepId === stepId;
    };
    return {
      canMountSurvey: valid,
      prepareSurvey: (factory) => {
        runtime.survey = this.createSurveySession(runtime, factory);
      },
      onVisible: () => {
        if (!valid()) return;
        runtime.readyStepId = stepId ?? null;
        this.shown(runtime);
        this.stepVisible(runtime);
        this.reportGuidance(runtime, "visible");
      },
      onGuideStatus: (status) => {
        if (!valid()) return;
        if (status === "delay" || status === "waiting") this.reportGuidance(runtime, "waiting");
      },
      onDismiss: () => {
        if (valid()) return this.finish(runtime, "dismissed");
      },
      onAction: (action) => {
        if (valid()) this.handleAction(runtime, action);
      },
      onComplete: () => {
        if (valid()) void this.finish(runtime, "completed");
      },
      onGuideAdvance: (source) => {
        if (valid()) this.advanceGuide(source);
      },
      onGuideBack: () => {
        if (valid()) this.backGuide();
      },
      onUnavailable: () => {
        var _a;
        if (!valid()) return;
        if (((_a = runtime.launchContext) == null ? void 0 : _a.source) === "geo_agent") {
          this.reportGuidance(runtime, "failed", "missing_target");
          return;
        }
        this.active = null;
        this.checklist.setTransientActive(false);
        if (runtime.currentStepId && runtime.launchContext) {
          this.state.clearGuideProgress(runtime.experience.id);
          this.checklist.setTransientActive(false);
          void this.checklist.refresh();
        } else if (runtime.currentStepId) {
          this.pausedGuide = runtime;
          this.persistGuide(runtime, "paused");
          this.checklist.setTransientActive(false);
        }
      },
      onSurveyLoad: runtime.experience.widgetType === "survey" ? async () => {
        window.addEventListener("pagehide", this.checkpointSurvey);
        const saved = await runtime.survey.load();
        if (saved.closed && valid()) await this.finish(runtime, "completed", true);
        return saved;
      } : void 0,
      onSurveyAnswersChange: (answers) => {
        var _a;
        if (valid()) (_a = runtime.survey) == null ? void 0 : _a.answer(answers);
      },
      onSurveyProgress: async (answers, stepId2, _direction, destinationStepId) => {
        var _a;
        if (valid()) await ((_a = runtime.survey) == null ? void 0 : _a.progress(answers, destinationStepId ?? stepId2));
      },
      onSurveySubmit: async (answers, stepId2) => {
        var _a;
        if (!valid()) return;
        await ((_a = runtime.survey) == null ? void 0 : _a.finish("submitted", answers, stepId2));
        if (valid()) await this.finish(runtime, "completed", true);
      }
    };
  }
  shown(runtime) {
    if (!this.owns(runtime) || runtime.shownRequested) return;
    runtime.shownRequested = true;
    this.persistGuide(runtime, "active");
    this.state.markSeen(runtime.experience.id);
    runtime.shownPromise = this.post(runtime, "shown", void 0, "experience_shown").then((result) => {
      runtime.impressionId = (result == null ? void 0 : result.impressionId) ?? null;
      if (!runtime.impressionId && runtime.experience.widgetType === "survey") runtime.shownRequested = false;
      if (this.active === runtime) this.persistGuide(runtime, "active");
      else if (this.pausedGuide === runtime) this.persistGuide(runtime, "paused");
    });
  }
  handleAction(runtime, action) {
    var _a;
    if (!isGuideDefinition(runtime.experience.definition) || action.id) void this.recordAction(runtime, action.type);
    if (action.type === "open_url" && action.url) window.location.assign(action.url);
    if (action.type === "track_event" && action.eventName) (_a = this.trackEvent) == null ? void 0 : _a.call(this, action.eventName);
  }
  async recordAction(runtime, action) {
    await runtime.shownPromise;
    await this.post(runtime, "action", action, "widget_interacted");
  }
  async finish(runtime, event, surveyAlreadyPersisted = false, suppressDelivery = false) {
    if (!this.owns(runtime) || runtime.finished) return;
    if (runtime.survey && event === "dismissed" && !surveyAlreadyPersisted) await runtime.survey.finish("abandoned");
    if (!this.owns(runtime) || runtime.finished) return;
    runtime.finished = true;
    this.deliveryEpoch++;
    this.finishing.add(runtime.experience.id);
    this.justFinishedId = runtime.experience.id;
    if (this.active === runtime) {
      if (runtime.survey) window.removeEventListener("pagehide", this.checkpointSurvey);
      this.renderer.destroy();
      this.active = null;
    }
    if (this.pausedGuide === runtime) this.pausedGuide = null;
    if (runtime.currentStepId) this.state.clearGuideProgress(runtime.experience.id);
    this.reportGuidance(runtime, event === "completed" ? "completed" : "cancelled");
    await runtime.shownPromise;
    if (!this.owns(runtime)) return;
    const guide = isGuideDefinition(runtime.experience.definition);
    const eventType = guide ? event === "completed" ? "guide_completed" : "guide_dismissed" : event === "dismissed" ? "widget_dismissed" : "widget_interacted";
    if (!runtime.survey) await this.post(runtime, event, void 0, eventType, guide ? this.currentStepPayload(runtime, event === "dismissed") : void 0);
    if (!this.owns(runtime)) return;
    this.justFinishedId = runtime.experience.id;
    this.finishing.delete(runtime.experience.id);
    this.checklist.setTransientActive(false);
    void this.checklist.refresh();
    if (!this.destroyed && !suppressDelivery) void this.evaluate();
  }
  reportGuidance(runtime, type, failure) {
    var _a, _b;
    if (((_a = runtime.launchContext) == null ? void 0 : _a.source) !== "geo_agent" || !isGuideDefinition(runtime.experience.definition)) return;
    const steps = runtime.experience.definition.steps;
    (_b = this.guidance) == null ? void 0 : _b.report(type, runtime.currentStepId, steps.findIndex((step) => step.id === runtime.currentStepId) + 1, steps.length, failure);
  }
  advanceGuide(source) {
    var _a;
    const runtime = this.activeGuide();
    if (!runtime) return;
    const definition = runtime.experience.definition;
    const index = definition.steps.findIndex((step) => step.id === runtime.currentStepId);
    if (index < 0) return;
    if (!runtime.completedStepIds.has(runtime.currentStepId) && runtime.visibleStepId === runtime.currentStepId) {
      runtime.completedStepIds.add(runtime.currentStepId);
      void this.post(runtime, "interaction", void 0, "guide_step_completed", this.currentStepPayload(runtime, true));
    }
    if (index === definition.steps.length - 1) {
      void this.finish(runtime, "completed");
      return;
    }
    const next = definition.steps[index + 1];
    runtime.currentStepId = next.id;
    this.reportGuidance(runtime, "advanced");
    runtime.stepEntryRoute = location.href;
    runtime.clickPending = source === "element_click" && ((_a = next.advance) == null ? void 0 : _a.type) === "route";
    if (runtime.clickPending) window.setTimeout(() => {
      if (!this.owns(runtime) || runtime.finished || runtime.currentStepId !== next.id) return;
      runtime.clickPending = false;
      runtime.stepEntryRoute = location.href;
      if (this.active === runtime) this.persistGuide(runtime, "active");
      else if (this.pausedGuide === runtime) this.persistGuide(runtime, "paused");
    }, 0);
    this.persistGuide(runtime, "active");
    this.renderActiveGuide();
  }
  backGuide() {
    const runtime = this.activeGuide();
    if (!runtime) return;
    const definition = runtime.experience.definition;
    const index = definition.steps.findIndex((step) => step.id === runtime.currentStepId);
    if (index <= 0) return;
    runtime.clickPending = false;
    runtime.currentStepId = definition.steps[index - 1].id;
    runtime.stepEntryRoute = location.href;
    runtime.stepStartedAt = null;
    runtime.visibleStepId = null;
    this.persistGuide(runtime, "active");
    this.renderActiveGuide();
  }
  renderActiveGuide() {
    const runtime = this.activeGuide();
    if (!runtime) return;
    this.renderer.destroy();
    runtime.readyStepId = null;
    if (!this.currentGuideStepMatchesPage(runtime)) {
      this.reportGuidance(runtime, "waiting");
      return;
    }
    this.renderer.render(runtime.experience, this.callbacks(runtime), runtime.currentStepId);
  }
  stepVisible(runtime) {
    if (!runtime.currentStepId || runtime.visibleStepId === runtime.currentStepId) return;
    runtime.visibleStepId = runtime.currentStepId;
    runtime.stepStartedAt = performance.now();
    if (runtime.seenStepIds.has(runtime.currentStepId)) return;
    runtime.seenStepIds.add(runtime.currentStepId);
    this.persistGuide(runtime, "active");
    const definition = runtime.experience.definition;
    const stepIndex = definition.steps.findIndex((step) => step.id === runtime.currentStepId);
    const stepId = runtime.currentStepId;
    void (runtime.shownPromise ?? Promise.resolve()).then(() => this.post(runtime, "interaction", void 0, "guide_step_shown", { stepId, stepIndex }));
  }
  currentStepPayload(runtime, includeDuration) {
    if (!runtime.currentStepId || !isGuideDefinition(runtime.experience.definition)) return void 0;
    const stepIndex = runtime.experience.definition.steps.findIndex((step) => step.id === runtime.currentStepId);
    const durationMs = includeDuration && runtime.stepStartedAt !== null ? Math.max(0, Math.round(performance.now() - runtime.stepStartedAt)) : void 0;
    return { stepId: runtime.currentStepId, stepIndex, ...durationMs !== void 0 ? { durationMs } : {} };
  }
  currentGuideStepMatchesPage(runtime) {
    const step = this.currentGuideStep(runtime);
    return matchesGuideTargetPage(step && guideStepRequiresTarget(step) ? step.target : void 0, currentPagePath());
  }
  pauseGuide() {
    const runtime = this.activeGuide();
    if (!runtime) return;
    this.renderer.destroy();
    this.active = null;
    this.pausedGuide = runtime;
    this.persistGuide(runtime, "paused");
  }
  async launch(experienceId, context) {
    var _a, _b, _c;
    if (this.destroyed || ((_a = this.guidance) == null ? void 0 : _a.hasSession())) return;
    this.syncContext();
    const contextKey = this.contextKey();
    const epoch = this.deliveryEpoch;
    try {
      const userId = this.session.getIdentifiedUserId();
      const response = await fetch(`${this.apiBase}/public/sites/${encodeURIComponent(this.siteId)}/experiences/${encodeURIComponent(experienceId)}/launch`, { method: "POST", credentials: "omit", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: location.href, anonymousId: this.session.getAnonymousId(), ...userId ? { trackedUserId: userId } : {}, sessionId: this.session.getSessionId(), pageViewId: this.session.getPageViewId(), timestamp: Date.now(), source: context.source, ...context.source === "checklist" ? { checklistExperienceId: context.checklistExperienceId, itemId: context.itemId } : {} }) });
      if (!response.ok || this.destroyed) {
        this.checklist.setTransientActive(false);
        return;
      }
      const experience = await response.json();
      if (this.destroyed || epoch !== this.deliveryEpoch || contextKey !== this.contextKey() || !isGuideDefinition(experience.definition)) return;
      const first = experience.definition.steps[0];
      const targetPath = first && guideStepRequiresTarget(first) ? (_c = (_b = first.target) == null ? void 0 : _b.targetContext) == null ? void 0 : _c.pagePath : void 0;
      if (targetPath && !matchesGuideTargetPage(first.target, currentPagePath())) {
        const destination = new URL(targetPath, location.origin);
        if (destination.origin !== location.origin) return;
        this.state.setGuideProgress({ experienceId: experience.id, versionId: experience.versionId, currentStepId: first.id, status: "paused", launchContext: experience.launchContext, navigationAttempted: true });
        this.checklist.setTransientActive(true);
        location.assign(destination.href);
        return;
      }
      if (this.active) {
        if (this.activeGuide()) this.pauseGuide();
        else {
          this.leaveSurvey(this.active);
          this.renderer.destroy();
          this.active = null;
        }
      }
      this.show(experience);
    } catch {
      this.checklist.setTransientActive(false);
    }
  }
  resumeGuide() {
    var _a;
    const runtime = this.pausedGuide;
    if (!runtime) return;
    this.pausedGuide = null;
    this.active = runtime;
    this.checklist.setTransientActive(((_a = runtime.launchContext) == null ? void 0 : _a.source) === "checklist");
    this.persistGuide(runtime, "active");
    this.renderActiveGuide();
  }
  advanceForRoute(runtime, previousPath) {
    var _a, _b, _c, _d, _e;
    const step = this.currentGuideStep(runtime);
    if (runtime.clickPending || !step) return false;
    if (((_a = step.advance) == null ? void 0 : _a.type) === "route") {
      if (!matchesGuideRoute(currentPagePath(), step.advance.pageRules)) return false;
    } else {
      if (((_b = runtime.launchContext) == null ? void 0 : _b.source) !== "geo_agent" || (((_c = step.advance) == null ? void 0 : _c.type) ?? "button") !== "button" || !runtime.seenStepIds.has(step.id) || !isGuideDefinition(runtime.experience.definition)) return false;
      const steps = runtime.experience.definition.steps;
      const next = steps[steps.findIndex((item) => item.id === step.id) + 1];
      const origin = new URL(runtime.stepEntryRoute);
      const from = previousPath ?? origin.pathname + origin.search + origin.hash;
      const to = currentPagePath();
      if (!((_d = step.target) == null ? void 0 : _d.targetContext) || !((_e = next == null ? void 0 : next.target) == null ? void 0 : _e.targetContext) || !matchesGuideTargetPage(step.target, from) || matchesGuideTargetPage(step.target, to) || !matchesGuideTargetPage(next.target, to)) return false;
    }
    if (runtime === this.active) this.advanceGuide();
    else {
      const definition = runtime.experience.definition;
      const index = definition.steps.findIndex((item) => item.id === runtime.currentStepId);
      if (index >= 0 && index < definition.steps.length - 1) {
        runtime.currentStepId = definition.steps[index + 1].id;
        this.persistGuide(runtime, "paused");
      }
    }
    return true;
  }
  currentGuideStep(runtime) {
    if (!runtime || !isGuideDefinition(runtime.experience.definition)) return void 0;
    return runtime.experience.definition.steps.find((step) => step.id === runtime.currentStepId);
  }
  activeGuide() {
    const runtime = this.active;
    return (runtime == null ? void 0 : runtime.currentStepId) && isGuideDefinition(runtime.experience.definition) ? runtime : null;
  }
  persistGuide(runtime, status) {
    if (runtime.currentStepId) {
      const previous = this.state.getGuideProgress();
      this.state.setGuideProgress({ experienceId: runtime.experience.id, versionId: runtime.experience.versionId, currentStepId: runtime.currentStepId, status, shownRequested: runtime.shownRequested, seenStepIds: [...runtime.seenStepIds], completedStepIds: [...runtime.completedStepIds], routePath: currentPagePath(), ...runtime.clickPending ? { clickPending: true } : {}, ...runtime.impressionId ? { impressionId: runtime.impressionId } : {}, ...runtime.launchContext ? { launchContext: runtime.launchContext } : {}, ...(previous == null ? void 0 : previous.experienceId) === runtime.experience.id && previous.navigationAttempted ? { navigationAttempted: true } : {} });
    }
  }
  async post(runtime, event, action, eventType = "widget_interacted", detail) {
    const experience = runtime.experience;
    if (!this.owns(runtime)) return null;
    try {
      if (event !== "shown" && runtime.shownPromise) await runtime.shownPromise;
      if (!this.owns(runtime)) return null;
      const launchContext = runtime.launchContext ? runtime.launchContext.source === "checklist" ? { launchSource: "checklist", sourceExperienceId: runtime.launchContext.sourceExperienceId, sourceItemId: runtime.launchContext.sourceItemId } : { launchSource: "api" } : void 0;
      const response = await fetch(`${this.apiBase}/public/sites/${encodeURIComponent(this.siteId)}/experience-events`, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "omit", keepalive: true, body: JSON.stringify({ experienceId: experience.id, versionId: experience.versionId, ...runtime.identity, impressionId: runtime.impressionId ?? void 0, event, eventType, timestamp: Date.now(), action, ...event === "shown" && launchContext ? { launchContext } : {}, ...detail }) });
      return response.ok && response.status !== 204 ? await response.json() : null;
    } catch {
      return null;
    }
  }
  createSurveySession(runtime, factory) {
    const previousCheckpoint = this.surveyCheckpoints.get(this.surveyKey(runtime));
    const endpoint = `${this.apiBase}/public/sites/${encodeURIComponent(this.siteId)}/survey-responses`;
    const identity = async () => {
      await previousCheckpoint;
      if (!this.owns(runtime)) throw new Error("Survey context changed.");
      if (!runtime.shownRequested) this.shown(runtime);
      await runtime.shownPromise;
      if (!runtime.impressionId) throw new Error("Survey could not be started.");
      const { pageViewId: _pageViewId, ...visitor } = runtime.identity;
      return { ...visitor, impressionId: runtime.impressionId, experienceId: runtime.experience.id, versionId: runtime.experience.versionId };
    };
    return factory(endpoint, identity, () => this.owns(runtime));
  }
  surveyKey(runtime) {
    return JSON.stringify([runtime.owner, runtime.identity.sessionId, runtime.experience.id, runtime.experience.versionId]);
  }
  leaveSurvey(runtime) {
    if (!runtime.survey) return;
    window.removeEventListener("pagehide", this.checkpointSurvey);
    const pending = runtime.survey.checkpoint();
    if (!pending) return;
    const key = this.surveyKey(runtime);
    const checkpoint = pending.catch(() => {
    }).finally(() => {
      if (this.surveyCheckpoints.get(key) === checkpoint) this.surveyCheckpoints.delete(key);
    });
    this.surveyCheckpoints.set(key, checkpoint);
  }
}
function currentPagePath() {
  return `${location.pathname}${location.search}${location.hash}`;
}
const loadSurveyRenderer = async () => (await import("./SurveyRuntimeProvider-DGAh1mqa.js")).surveyRuntime;
const bundledRuntimeProviders = {
  loadInterfaceScan: async () => (await import("./scan-CW4YM0qS.js")).scanner,
  experiences: {
    createLoader: (apiBase, siteId, session, trackEvent, geoAgent) => new ExperienceLoader(apiBase, siteId, session, trackEvent, geoAgent, async () => {
      const { createGeoGuidance, mountGeoAgent } = await import("./widget-DRMdGADZ.js");
      return { mount: (delivery, options) => mountGeoAgent(delivery, {
        ...options,
        loadExecutionAdapter: async () => (await import("./executionAdapter-JpfVp7oB.js")).executeOperation,
        loadInterfaceReader: async () => (await import("./reader-rhTEoJRg.js").then((n) => n.j)).reader
      }), createGuidance: createGeoGuidance };
    }, loadSurveyRenderer)
  },
  loadEditor: async () => {
    const { EditorModeController } = await import("./EditorModeController-L3GIkM15.js");
    return { createController: (apiBase) => new EditorModeController(apiBase, loadSurveyRenderer, async () => {
      const [{ SurveyEditor }, { applySurveyAiProposal, surveyAiContext }] = await Promise.all([
        import("./SurveyEditor-DqBPhFjW.js"),
        import("./SurveyAiEditing-En8tFQu1.js")
      ]);
      return { SurveyEditor, applySurveyAiProposal, surveyAiContext };
    }) };
  }
};
class Analytics2 extends Analytics$1 {
  constructor() {
    super(bundledRuntimeProviders);
  }
}
let activeInstance = null;
function createAnalytics(config) {
  if (activeInstance) return activeInstance;
  const analytics = new Analytics2();
  analytics.init(config);
  installUnloadHandlers(analytics);
  activeInstance = analytics;
  const baseDestroy = analytics.destroy.bind(analytics);
  analytics.destroy = () => {
    if (activeInstance === analytics) activeInstance = null;
    baseDestroy();
  };
  return analytics;
}
export {
  resolvedTheme as A,
  authoringThemeSnapshot as B,
  ChecklistRenderer as C,
  guideStepRequiresTarget as D,
  ExperienceRenderer as E,
  guideInteractionTarget as F,
  matchesGuideTargetPage as G,
  readEditorContinuation as H,
  getBuilderWidgetPresentation as I,
  getGuideStepPattern as J,
  guideStepConfigurationErrors as K,
  resolveBuilderPresentation as L,
  matchesGuideRoute as M,
  storeEditorContinuation as N,
  safeScopedBuilderCss as O,
  PANEL_NAMES as P,
  BUILDER_ALLOWED_TAGS as Q,
  RouteObserver as R,
  SensitiveElementDetector as S,
  BUILDER_SURVEY_INPUT_TAGS as T,
  BUILDER_ALLOWED_ATTRIBUTES as U,
  builderInputTypeIsSafe as V,
  ORDINARY_ACTION_ID_PATTERN as W,
  ordinaryButtonActionErrors as X,
  Analytics2 as Y,
  createAnalytics as Z,
  sdkBundleUrl as a,
  localEntry as b,
  clampPosition as c,
  canRestoreGuidance as d,
  applyThemeStyles as e,
  computeElementRole as f,
  positionSpotlight as g,
  setChecklistProgress as h,
  isGuideDefinition as i,
  surveyBundleUrl as j,
  defaultThemeLayoutKey as k,
  loadSdkBundle as l,
  mountThemePresentation as m,
  computeElementLabel as n,
  findTarget as o,
  positionFrame as p,
  builderLinkUrlIsSafe as q,
  builderImageUrlIsSafe as r,
  setRect as s,
  sanitizeBuilderHtml as t,
  builderPreviewCss as u,
  exchangeEditorSession as v,
  clearEditorContinuation as w,
  isChecklistDefinition as x,
  ordinaryButtonActionsFor as y,
  EXPERIENCE_PRESETS as z
};
//# sourceMappingURL=module-C87G05Zi.js.map
