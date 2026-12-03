export function positionFrame(render: () => void) {
  let frame = 0;
  return {
    request() {
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; render(); });
    },
    cancel() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    },
  };
}

export class FloatingPosition {
  width = 0;
  height = 0;
  private observer?: ResizeObserver;
  private transform = "";

  constructor(private card: HTMLElement, onResize: () => void) {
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

  move(x: number, y: number) {
    const transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0)`;
    if (this.transform === transform) return;
    this.transform = transform;
    this.card.style.transform = transform;
  }

  destroy() { this.observer?.disconnect(); }
}

export const clampPosition = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));
