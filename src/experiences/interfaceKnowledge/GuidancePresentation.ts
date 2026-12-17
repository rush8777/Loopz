import { composedParent } from "../../dom/StrictSemantics";
import { clampPosition, positionFrame } from "../runtime/FloatingPosition";
import { PANEL_NAMES, positionSpotlight, setRect } from "../runtime/SpotlightGeometry";
import type { GuidancePresentationOptions } from "./types";

type End = "dismissed" | "missing";

function mountArrowCursor(color: string): HTMLStyleElement {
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
  const brand = theme?.colors.primary ?? appearance.brandColor;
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

  const panels = settings?.backdrop.enabled ? PANEL_NAMES.map(name => {
    const panel = document.createElement("div");
    panel.dataset.movcuesTargetBackdrop = name;
    const opacity = settings.backdrop.opacity;
    panel.style.cssText = `position:fixed;background:rgba(0,0,0,${Number.isFinite(opacity) ? clampPosition(opacity, 0, .75) : .4});pointer-events:none`;
    root.append(panel);
    return panel;
  }) : [];
  const outline = document.createElement("div");
  if ((settings?.outline ?? true) || (!options.mountFollower || settings?.mode === "highlight") && !panels.length) {
    outline.style.cssText = `position:fixed;pointer-events:none;border-radius:4px;outline:2px solid ${color};outline-offset:4px`;
    root.append(outline);
  }

  const mountFollower = settings && settings.mode !== "highlight" ? options.mountFollower : undefined;
  const media = typeof matchMedia === "function" ? matchMedia("(any-hover: hover) and (any-pointer: fine)") : undefined;
  let follower: ReturnType<NonNullable<typeof mountFollower>> | undefined;
  let cursorStyle: HTMLStyleElement | undefined;
  let target = initial;
  let visible = true;
  let drawn: { rect: DOMRectReadOnly; visible: boolean; width: number; height: number } | undefined;
  let waiting = false;
  let scrollTimeout = 0;
  const frame = positionFrame(update);

  function stop() {
    if (listeners.signal.aborted) return;
    listeners.abort();
    observer?.disconnect();
    follower?.destroy();
    cursorStyle?.remove();
    frame.cancel();
    clearTimeout(scrollTimeout);
    clearInterval(timer);
    signal.removeEventListener("abort", stop);
    host.remove();
  }
  function finish(reason: End) { stop(); onEnd(reason); }

  function update() {
    if (!element.isConnected) { finish("missing"); return; }
    target = element.getBoundingClientRect();
    if (!target.width || !target.height) { finish("missing"); return; }
    visible = legacy || reachable(element, target);
    if (waiting) { if (visible) settleScroll(); return; }
    drawTarget();
    follower?.setTarget(target);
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

  function settleScroll() {
    if (!validate()) { finish("missing"); return; }
    clearTimeout(scrollTimeout);
    waiting = false;
    show();
  }

  function show() {
    host.style.visibility = "";
    if (mountFollower && !follower) {
      follower = mountFollower(root, options.cursorDesign, {
        label: appearance.name, instruction: options.instruction || `Select “${options.label}”.`,
        target, trackPointer: false,
      });
      if (settings?.mode === "cursor_follow" && media?.matches) setPointerTracking(true);
    }
    drawTarget();
  }

  function setPointerTracking(enabled: boolean) {
    if (!follower || enabled === Boolean(cursorStyle)) return;
    follower.setTracking(enabled);
    if (enabled) cursorStyle = mountArrowCursor(color);
    else {
      cursorStyle?.remove();
      cursorStyle = undefined;
    }
  }

  const markGeometry = () => frame.request();
  const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(markGeometry) : undefined;
  observer?.observe(element);
  window.addEventListener("scroll", markGeometry, { ...events, capture: true });
  window.addEventListener("resize", markGeometry, events);
  window.visualViewport?.addEventListener("resize", markGeometry, events);
  window.visualViewport?.addEventListener("scroll", markGeometry, events);
  window.addEventListener("keydown", event => {
    if (event.key === "Escape") finish("dismissed");
    else if (event.key === "Tab") setPointerTracking(false);
  }, events);
  if (settings?.mode === "cursor_follow") {
    media?.addEventListener("change", () => setPointerTracking(media.matches), events);
    window.addEventListener("pointerdown", event => {
      if (event.pointerType === "touch") setPointerTracking(false);
    }, events);
    window.addEventListener("pointerover", event => {
      if (event.pointerType !== "touch" && media?.matches) setPointerTracking(true);
    }, events);
  }
  if (options.dismissOnTargetClick || options.onTargetClick) window.addEventListener("click", event => {
    if (!event.isTrusted || !event.composedPath().includes(element)) return;
    if (options.onTargetClick && validate()) options.onTargetClick(element, event);
    if (options.dismissOnTargetClick) finish("dismissed");
  }, { ...events, capture: true });
  if (options.onTargetChange) for (const eventName of ["input", "change"]) window.addEventListener(eventName, event => {
    if (event.isTrusted && event.composedPath().includes(element) && validate()) options.onTargetChange?.(element);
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
  if (!waiting) show();
  return true;
}
