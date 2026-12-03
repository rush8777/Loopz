import { composedParent } from "../../dom/StrictSemantics";
import { clampPosition, FloatingPosition, positionFrame } from "../runtime/FloatingPosition";
import { PANEL_NAMES, positionSpotlight, setRect } from "../runtime/SpotlightGeometry";
import { guidanceColor, manageGuidanceCursor } from "./GuidanceCursor";
import type { GuidancePresentationOptions } from "./types";

type End = "dismissed" | "missing";

function contains(target: Element, element: Element | null): boolean {
  for (let node = element; node; node = composedParent(node)) if (node === target) return true;
  return false;
}

function reachable(element: Element, rect: DOMRectReadOnly): boolean {
  const left = Math.max(0, rect.left);
  const right = Math.min(innerWidth, rect.right);
  const top = Math.max(0, rect.top);
  const bottom = Math.min(innerHeight, rect.bottom);
  if (right - left < Math.min(rect.width, 24) || bottom - top < Math.min(rect.height, 24)) return false;
  const x = (left + right) / 2;
  const y = (top + bottom) / 2;
  let hit = document.elementFromPoint(x, y);
  while (hit?.shadowRoot) {
    const child = hit.shadowRoot.elementFromPoint?.(x, y);
    if (!child || child === hit) break;
    hit = child;
  }
  return contains(element, hit);
}

export function presentGuidance(element: Element, options: GuidancePresentationOptions, signal: AbortSignal,
  validate: () => boolean, onEnd: (reason: End) => void): boolean {
  const settings = options.preferences;
  const legacy = !settings;
  const initial = element.getBoundingClientRect();
  if (signal.aborted || !initial.width || !initial.height || !document.body) return false;

  const { appearance, theme } = options;
  const color = guidanceColor(theme?.colors.primary ?? appearance.brandColor);
  const listeners = new AbortController();
  const events = { passive: true, signal: listeners.signal };
  const host = document.createElement("div");
  host.dataset.movcuesGuidance = "";
  host.dataset.movcuesTargetHighlight = "";
  host.dataset.private = "";
  host.dataset.movcuesNoCapture = "";
  host.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147480999;pointer-events:none";
  const root = host.attachShadow({ mode: "open" });

  const panels = settings?.backdrop.enabled ? PANEL_NAMES.map(name => {
    const panel = document.createElement("div");
    panel.dataset.movcuesTargetBackdrop = name;
    const opacity = settings.backdrop.opacity;
    panel.style.cssText = `position:fixed;background:rgba(0,0,0,${Number.isFinite(opacity) ? clampPosition(opacity, 0, .75) : .4});pointer-events:none`;
    root.append(panel);
    return panel;
  }) : [];
  const outline = document.createElement("div");
  if ((settings?.outline ?? true) || settings?.mode === "highlight" && !panels.length) {
    outline.style.cssText = `position:fixed;pointer-events:none;border-radius:4px;outline:2px solid ${color};outline-offset:4px`;
    root.append(outline);
  }

  const card = document.createElement("div");
  const hasCard = settings && settings.mode !== "highlight";
  const media = typeof matchMedia === "function" ? matchMedia("(any-hover: hover) and (any-pointer: fine)") : undefined;
  const dark = appearance.theme === "dark" || appearance.theme === "system" && typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;
  if (hasCard) {
    const component = theme?.components?.geo_agent;
    card.dataset.movcuesGuidanceInstruction = "";
    card.setAttribute("role", "status");
    card.style.cssText = "position:fixed;left:0;top:0;box-sizing:border-box;width:max-content;max-width:min(256px,calc(100vw - 16px));padding:8px 11px;overflow-wrap:anywhere;border:1px solid;font:14px/1.4 system-ui,sans-serif;pointer-events:none";
    card.style.background = component?.background ?? theme?.colors.background ?? (dark ? "#18181b" : "#fff");
    card.style.color = component?.text ?? theme?.colors.text ?? (dark ? "#fafafa" : "#18181b");
    card.style.borderColor = theme?.colors.border ?? (dark ? "#52525b" : "#d4d4d8");
    card.style.borderRadius = `${clampPosition(component?.radius ?? theme?.radii.md ?? 10, 0, 24)}px`;
    if (theme?.typography.bodyFontFamily) card.style.fontFamily = theme.typography.bodyFontFamily;
    const identity = document.createElement("strong");
    identity.style.display = "block";
    identity.textContent = appearance.name;
    card.append(identity);
    root.append(card);
  }

  let size: FloatingPosition | undefined;
  let target = initial;
  let visible = true;
  let drawn: { rect: DOMRectReadOnly; visible: boolean; width: number; height: number } | undefined;
  let geometryDirty = false;
  let measure = false;
  let waiting = false;
  let scrollTimeout = 0;
  let viewportWidth = innerWidth;
  let viewportHeight = innerHeight;
  let viewportX = 0;
  let viewportY = 0;
  let cursorEvents: AbortController | undefined;
  let pointer: { x: number; y: number } | undefined;
  const frame = positionFrame(update);

  function stop() {
    if (listeners.signal.aborted) return;
    listeners.abort();
    cursorEvents?.abort();
    observer?.disconnect();
    size?.destroy();
    frame.cancel();
    clearTimeout(scrollTimeout);
    clearInterval(timer);
    signal.removeEventListener("abort", stop);
    host.remove();
  }
  function finish(reason: End) { stop(); onEnd(reason); }

  function positionCard() {
    if (!size) return;
    const gap = 12;
    const { width, height } = size;
    const x = pointer?.x ?? target.left;
    const y = pointer?.y ?? target.top;
    const right = viewportX + viewportWidth - gap;
    const bottom = viewportY + viewportHeight - gap;
    const left = viewportX + gap;
    const top = viewportY + gap;
    const fits = (a: number, b: number) => a >= left && b >= top && a + width <= right && b + height <= bottom &&
      (!pointer || !(a <= x && x <= a + width && b <= y && y <= b + height)) &&
      (!visible || a + width <= target.left || a >= target.right || b + height <= target.top || b >= target.bottom);
    const anchored = [
      [clampPosition(target.left, left, right - width), target.bottom + gap],
      [clampPosition(target.left, left, right - width), target.top - height - gap],
      [target.right + gap, clampPosition(target.top, top, bottom - height)],
      [target.left - width - gap, clampPosition(target.top, top, bottom - height)],
    ];
    const candidates = pointer ? [[x + gap, y + gap], [x - width - gap, y + gap], [x + gap, y - height - gap], [x - width - gap, y - height - gap]] : anchored;
    const point = candidates.find(([a, b]) => fits(a, b)) ?? (pointer && anchored.find(([a, b]) => fits(a, b))) ??
      [[left, top], [right - width, top], [left, bottom - height], [right - width, bottom - height]].find(([a, b]) => fits(a, b));
    size.move(point?.[0] ?? left, point?.[1] ?? (target.top < viewportY + viewportHeight / 2 ? Math.max(top, bottom - height) : top));
  }

  function update() {
    if (geometryDirty) {
      geometryDirty = false;
      if (!element.isConnected) { finish("missing"); return; }
      target = element.getBoundingClientRect();
      if (!target.width || !target.height) { finish("missing"); return; }
      visible = legacy || reachable(element, target);
      if (waiting && !visible) return;
      if (waiting) { settleScroll(); return; }
      drawTarget();
    }
    if (measure && size) { measure = false; size.measure(); }
    positionCard();
  }

  function drawTarget() {
    if (drawn?.visible === visible && drawn.width === innerWidth && drawn.height === innerHeight &&
      drawn.rect.x === target.x && drawn.rect.y === target.y &&
      drawn.rect.width === target.width && drawn.rect.height === target.height) return;
    drawn = { rect: target, visible, width: innerWidth, height: innerHeight };
    if (outline.isConnected) {
      outline.style.visibility = visible ? "" : "hidden";
      setRect(outline, target.left, target.top, target.width, target.height);
    }
    for (const panel of panels) panel.style.visibility = visible ? "" : "hidden";
    if (visible && panels.length) positionSpotlight(panels, target);
  }

  function enablePointer() {
    if (!hasCard || settings.mode !== "cursor_follow" || !media?.matches || cursorEvents) return;
    cursorEvents = new AbortController();
    const cursorSignal = cursorEvents.signal;
    const apply = manageGuidanceCursor(color, cursorSignal);
    if (visible) apply(element);
    window.addEventListener("pointermove", event => {
      if (event.pointerType === "touch") return;
      pointer = { x: event.clientX, y: event.clientY };
      frame.request();
    }, { passive: true, signal: cursorSignal });
  }

  function useAnchor() {
    cursorEvents?.abort();
    cursorEvents = undefined;
    pointer = undefined;
    frame.request();
  }
  function settleScroll() {
    if (!validate()) { finish("missing"); return; }
    clearTimeout(scrollTimeout);
    waiting = false;
    show();
  }

  function show() {
    host.style.visibility = "";
    if (hasCard && !size) {
      card.append(document.createTextNode(options.instruction || `Select “${options.label}”.`));
      size = new FloatingPosition(card, () => { measure = true; frame.request(); });
      measure = false;
    }
    drawTarget();
    positionCard();
    enablePointer();
  }

  const markGeometry = () => { geometryDirty = true; frame.request(); };
  const viewportChanged = () => {
    const viewport = window.visualViewport;
    viewportWidth = viewport?.width ?? innerWidth;
    viewportHeight = viewport?.height ?? innerHeight;
    viewportX = viewport?.offsetLeft ?? 0;
    viewportY = viewport?.offsetTop ?? 0;
    if (hasCard) card.style.maxWidth = `${Math.max(1, Math.min(256, viewportWidth - 24))}px`;
    measure = true;
    markGeometry();
  };
  const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(markGeometry) : undefined;
  observer?.observe(element);
  window.addEventListener("scroll", markGeometry, { ...events, capture: true });
  window.addEventListener("resize", viewportChanged, events);
  window.visualViewport?.addEventListener("resize", viewportChanged, events);
  window.visualViewport?.addEventListener("scroll", viewportChanged, events);
  window.addEventListener("keydown", event => {
    if (event.key === "Escape") finish("dismissed");
    else if (event.key === "Tab") useAnchor();
  }, events);
  if (settings?.mode === "cursor_follow") {
    media?.addEventListener("change", () => { if (media.matches && !waiting) enablePointer(); else useAnchor(); }, events);
    window.addEventListener("pointerdown", event => {
      if (event.pointerType === "touch") useAnchor();
    }, events);
    window.addEventListener("pointerover", event => {
      if (event.pointerType !== "touch" && !waiting) enablePointer();
    }, events);
  }
  if (options.dismissOnTargetClick) window.addEventListener("click", event => {
    if (event.isTrusted && event.composedPath().includes(element)) finish("dismissed");
  }, { ...events, capture: true });
  const timer = window.setInterval(() => { if (!validate()) finish("missing"); else markGeometry(); }, 500);
  signal.addEventListener("abort", stop, { once: true });

  visible = legacy ? initial.bottom > 0 && initial.top < innerHeight && initial.right > 0 && initial.left < innerWidth : reachable(element, initial);
  const shouldScroll = !visible && (settings?.autoScroll ?? true) && typeof element.scrollIntoView === "function";
  if (shouldScroll) {
    const reduced = legacy || theme?.motion === "off" || typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    waiting = !reduced;
    element.scrollIntoView({ block: "center", inline: "nearest", behavior: reduced ? "instant" : "smooth" });
    target = element.getBoundingClientRect();
    visible = legacy || reachable(element, target);
    if (waiting) {
      const interrupt = () => { if (waiting) settleScroll(); };
      window.addEventListener("wheel", interrupt, { ...events, once: true });
      window.addEventListener("touchstart", interrupt, { ...events, once: true });
      scrollTimeout = window.setTimeout(() => { if (waiting) settleScroll(); }, 650);
    } else if (!validate()) { stop(); return false; }
  }
  if (waiting) host.style.visibility = "hidden";
  document.body.append(host);
  if (hasCard) viewportChanged();
  if (!waiting) show();
  return true;
}
