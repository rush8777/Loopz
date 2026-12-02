import { composedParent, readStrictSemantics } from "../../dom/StrictSemantics";
import type { HighlightTarget } from "./types";
import { setRect } from "../runtime/AnchoredTargetBackdrop";

type Walk = (visit: (node: Element) => void, signal: AbortSignal) => boolean;
const trustedSelector = /^\[data-(?:qa|testid|movcues-target)="[a-z][a-z-]{0,29}"\]$/i;

export function resolveHighlightTarget(target: HighlightTarget, signal: AbortSignal, walkInterface: Walk): Element | null {
  if (signal.aborted || target.selectors.some(selector => !trustedSelector.test(selector))) return null;
  const names = new Set([target.label]);
  const parents = new Set(target.parentLabel ? [target.parentLabel] : []);
  function matches(element: Element) {
    const facts = readStrictSemantics(element, names, true);
    if (!facts || facts.disabled || facts.role !== target.role || facts.label !== target.label ||
      target.container && target.container !== facts.container) return false;
    if (target.destination) {
      if (!(element instanceof HTMLAnchorElement)) return false;
      const url = new URL(element.href);
      if (url.origin !== location.origin || url.search || url.hash || (url.pathname.replace(/\/$/, "") || "/") !== target.destination) return false;
    }
    if (!parents.size) return true;
    for (let parent = composedParent(element); parent; parent = composedParent(parent)) {
      if (readStrictSemantics(parent, parents, true)?.label === target.parentLabel) return true;
    }
    return false;
  }
  const exact = new Set<Element>();
  for (const selector of target.selectors) {
    const elements = document.querySelectorAll(selector);
    if (elements.length > 1 || elements.length === 1 && !matches(elements[0])) return null;
    if (elements.length === 1) exact.add(elements[0]);
  }
  if (exact.size) return exact.size === 1 ? [...exact][0] : null;
  const matchesByMeaning: Element[] = [];
  const complete = walkInterface(element => {
    if (matchesByMeaning.length < 2 && matches(element)) matchesByMeaning.push(element);
  }, signal);
  return complete && matchesByMeaning.length === 1 ? matchesByMeaning[0] : null;
}

export function showInterfaceHighlight(
  target: HighlightTarget, color: string, signal: AbortSignal, onEnd: (reason: "dismissed" | "missing") => void, walkInterface: Walk,
) {
  const element = resolveHighlightTarget(target, signal, walkInterface);
  if (!element) return false;
  const host = document.createElement("div");
  host.dataset.movcuesTargetHighlight = "";
  host.dataset.private = "";
  host.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483646;pointer-events:none";
  const root = host.attachShadow({ mode: "open" });
  const outline = document.createElement("div");
  outline.style.cssText = "position:fixed;pointer-events:none;border-radius:4px;outline:2px solid #2563eb;outline-offset:4px";
  if (/^#[\da-f]{6}$/i.test(color)) outline.style.outlineColor = color;
  root.append(outline);
  document.body.append(host);
  const listeners = new AbortController();
  let frame = 0;
  const stop = () => {
    listeners.abort();
    window.clearInterval(timer);
    window.cancelAnimationFrame(frame);
    signal.removeEventListener("abort", stop);
    host.remove();
  };
  const finish = (reason: "dismissed" | "missing") => { stop(); onEnd(reason); };
  const reposition = () => {
    frame = 0;
    if (!element.isConnected) { finish("missing"); return; }
    const rect = element.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) { finish("missing"); return; }
    setRect(outline, rect.left, rect.top, rect.width, rect.height);
  };
  const update = () => { if (!frame) frame = window.requestAnimationFrame(reposition); };
  window.addEventListener("scroll", update, { capture: true, passive: true, signal: listeners.signal });
  window.addEventListener("resize", update, { signal: listeners.signal });
  window.addEventListener("keydown", event => { if (event.key === "Escape") finish("dismissed"); }, { signal: listeners.signal });
  const timer = window.setInterval(() => {
    if (resolveHighlightTarget(target, signal, walkInterface) !== element) { finish("missing"); return; }
    update();
  }, 500);
  signal.addEventListener("abort", stop, { once: true });
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) { stop(); return false; }
  if (rect.bottom <= 0 || rect.top >= innerHeight || rect.right <= 0 || rect.left >= innerWidth) {
    element.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
  }
  reposition();
  return true;
}
