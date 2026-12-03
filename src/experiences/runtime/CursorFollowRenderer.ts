import type { ExperienceBehavior, ExperienceContent, ExperienceDesign, WidgetBuilderState } from "../types";
import { buildCard, type RenderCallbacks } from "./AnchoredCardRenderer";
import { clampPosition, FloatingPosition, positionFrame } from "./FloatingPosition";

export class CursorFollowRenderer {
  private cleanup: (() => void) | null = null;

  render(root: ShadowRoot, content: ExperienceContent, design: ExperienceDesign, behavior: ExperienceBehavior, callbacks: RenderCallbacks, builder?: WidgetBuilderState): HTMLElement {
    this.destroy();
    const card = buildCard(root, content, design, behavior, callbacks, builder, "cursor_follow");
    card.classList.add("cursor");
    const listeners = new AbortController();
    const { signal } = listeners;
    const offset = behavior.cursorOffset ?? { x: 16, y: 16 };
    let x = innerWidth / 2;
    let y = innerHeight / 2;
    let measure = false;

    const position = () => {
      if (measure) { measure = false; box.measure(); }
      box.move(clampPosition(x + offset.x, 8, innerWidth - box.width - 8),
        clampPosition(y + offset.y, 8, innerHeight - box.height - 8));
    };
    const frame = positionFrame(position);
    const resize = () => { measure = true; frame.request(); };
    const box = new FloatingPosition(card, resize);
    window.addEventListener("resize", resize, { signal });
    window.addEventListener("pointermove", event => {
      x = event.clientX;
      y = event.clientY;
      frame.request();
    }, { passive: true, signal });

    this.cleanup = () => { listeners.abort(); frame.cancel(); box.destroy(); };
    position();
    return card;
  }

  destroy(): void { this.cleanup?.(); this.cleanup = null; }
}
