import type { ExperienceBehavior, ExperienceContent, ExperienceDesign, WidgetBuilderState } from "../types";
import { buildCard, type RenderCallbacks } from "./AnchoredCardRenderer";
import { clampPosition, FloatingPosition, positionFrame } from "./FloatingPosition";

type Point = { x: number; y: number };
export type CursorFollowerDesign = { design: ExperienceDesign; builder?: WidgetBuilderState; cursorOffset?: ExperienceBehavior["cursorOffset"] };
export type MountGuidanceFollower = (root: ShadowRoot, design: CursorFollowerDesign | undefined,
  input: { label: string; instruction: string; target: DOMRectReadOnly; trackPointer: boolean }) => {
  setTarget: (target: DOMRectReadOnly) => void;
  setTracking: (tracking: boolean) => void;
  destroy: () => void;
};

const followers = new Set<(point: Point) => void>();
function onPointerMove(event: PointerEvent) {
  if (event.pointerType === "touch") return;
  const point = { x: event.clientX, y: event.clientY };
  for (const follower of followers) follower(point);
}

function subscribe(follower: (point: Point) => void) {
  if (!followers.size) window.addEventListener("pointermove", onPointerMove, { passive: true });
  followers.add(follower);
  return () => {
    followers.delete(follower);
    if (!followers.size) window.removeEventListener("pointermove", onPointerMove);
  };
}

export class CursorFollowRenderer {
  private cleanup?: () => void;
  private updateTarget?: (target: DOMRectReadOnly) => void;
  private updateTracking?: (tracking: boolean) => void;

  render(root: ShadowRoot, content: ExperienceContent, design: ExperienceDesign, behavior: ExperienceBehavior, callbacks: RenderCallbacks,
    builder?: WidgetBuilderState, guidance?: { target: DOMRectReadOnly; trackPointer: boolean }): HTMLElement {
    this.destroy();
    const card = buildCard(root, content, design, { ...behavior, showCloseButton: false }, callbacks, builder, "cursor_follow");
    card.classList.add("cursor");
    if (guidance) {
      card.inert = true;
      card.style.pointerEvents = "none";
      card.dataset.movcuesGuidanceInstruction = "";
      const surface = card.querySelector(".movcues-widget, .legacy-content") ?? card;
      // Keep the author's styling on existing copy and provide a slot for layouts without text.
      const body = instructionSlot(surface, '[data-movcues-content="body"], .movcues-widget__body')
        ?? instructionSlot(surface, "p");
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
      card.querySelectorAll<HTMLElement>("[data-movcues-theme-slot=primary], [data-movcues-theme-slot=secondary], button, .legacy-content > footer")
        .forEach(control => control.style.setProperty("display", "none", "important"));
      // The visible card retains the author's design. Announce just the current instruction.
      const status = document.createElement("span");
      status.setAttribute("role", "status");
      status.style.cssText = "position:fixed;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
      status.textContent = content.body;
      root.append(status);
    }

    const listeners = new AbortController();
    const { signal } = listeners;
    const offset = behavior.cursorOffset ?? { x: 16, y: 16 };
    let point: Point | undefined;
    let anchor = guidance?.target;
    let unsubscribe: (() => void) | undefined;
    let measure = false;
    let viewport = viewportBounds();
    const position = () => {
      if (measure) { measure = false; box.measure(); }
      const { left, top, right, bottom } = viewport;
      const { width, height } = box;
      if (point) {
        box.move(pointerAxis(point.x, offset.x, width, left, right),
          pointerAxis(point.y, offset.y, height, top, bottom));
      } else if (anchor) {
        const below = anchor.bottom + 12;
        const y = below + height <= bottom ? below : anchor.top - height - 12;
        box.move(clampPosition(anchor.left, left, right - width), clampPosition(y, top, bottom - height));
      } else {
        box.move(clampPosition(innerWidth / 2 + offset.x, left, right - width),
          clampPosition(innerHeight / 2 + offset.y, top, bottom - height));
      }
    };
    const frame = positionFrame(position);
    const resize = () => { measure = true; frame.request(); };
    const box = new FloatingPosition(card, resize);
    const viewportChanged = () => { viewport = viewportBounds(); resize(); };
    window.addEventListener("resize", viewportChanged, { signal });
    window.visualViewport?.addEventListener("resize", viewportChanged, { signal });
    window.visualViewport?.addEventListener("scroll", viewportChanged, { signal });
    const track = (enabled: boolean) => {
      if (enabled && !unsubscribe) unsubscribe = subscribe(next => { point = next; frame.request(); });
      if (!enabled && unsubscribe) { unsubscribe(); unsubscribe = undefined; point = undefined; frame.request(); }
    };
    this.updateTarget = target => { anchor = target; if (!point) frame.request(); };
    this.updateTracking = track;
    this.cleanup = () => { unsubscribe?.(); listeners.abort(); frame.cancel(); box.destroy(); };
    track(guidance?.trackPointer ?? true);
    position();
    return card;
  }

  setTarget(target: DOMRectReadOnly) { this.updateTarget?.(target); }
  setTracking(tracking: boolean) { this.updateTracking?.(tracking); }

  destroy() {
    this.cleanup?.();
    this.cleanup = this.updateTarget = this.updateTracking = undefined;
  }
}

function instructionSlot(surface: Element, selector: string) {
  return Array.from(surface.querySelectorAll(selector)).find(slot =>
    !slot.closest('a,button,[aria-hidden="true"],[hidden]'));
}

function setCopy(slot: Element, text: string) {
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
  const left = viewport?.offsetLeft ?? 0, top = viewport?.offsetTop ?? 0;
  return { left: left + 8, top: top + 8, right: left + (viewport?.width ?? innerWidth) - 8, bottom: top + (viewport?.height ?? innerHeight) - 8 };
}

// Keep the configured direction and offset where possible. Flip at an edge
// before clamping so the card stays clear of the native cursor.
function pointerAxis(point: number, offset: number, size: number, min: number, max: number) {
  const gap = Math.max(Math.abs(offset), 8);
  const after = point + gap, before = point - size - gap;
  const preferred = offset < 0 ? before : after;
  const alternate = offset < 0 ? after : before;
  if (preferred >= min && preferred + size <= max) return preferred;
  if (alternate >= min && alternate + size <= max) return alternate;
  return clampPosition(preferred, min, max - size);
}
