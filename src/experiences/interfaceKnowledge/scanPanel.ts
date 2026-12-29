import { clampPosition } from "../runtime/FloatingPosition";

const gap = 8;
const dockSpace = 64;
const directions: Record<string, [number, number]> = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
};

export function moveReviewPanel(panel: HTMLElement, handle: HTMLElement, signal: AbortSignal) {
  let drag: { id: number; x: number; y: number } | undefined;
  let position: [number, number] | undefined;
  function limits() {
    return [Math.max(gap, innerWidth - panel.offsetWidth - gap),
      Math.max(gap, innerHeight - panel.offsetHeight - dockSpace)];
  }
  function fit(left: number, top: number) {
    const [right, bottom] = limits();
    panel.style.inset = `${clampPosition(top, gap, bottom)}px auto auto ${clampPosition(left, gap, right)}px`;
  }
  function move(left: number, top: number) {
    const [right, bottom] = limits();
    position = [clampPosition(left, gap, right), clampPosition(top, gap, bottom)];
    fit(...position);
  }
  handle.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    const box = panel.getBoundingClientRect();
    drag = { id: event.pointerId, x: event.clientX - box.left, y: event.clientY - box.top };
    handle.setPointerCapture(event.pointerId);
  }, { signal });
  handle.addEventListener("pointermove", event => {
    if (drag?.id === event.pointerId) move(event.clientX - drag.x, event.clientY - drag.y);
  }, { signal });
  handle.addEventListener("lostpointercapture", () => { drag = undefined; }, { signal });
  handle.addEventListener("keydown", event => {
    const delta = directions[event.key];
    if (!delta) return;
    event.preventDefault();
    const box = panel.getBoundingClientRect();
    move(box.left + delta[0] * 24, box.top + delta[1] * 24);
  }, { signal });
  const refit = () => { if (position) fit(...position); };
  window.addEventListener("resize", refit, { signal });
  if (typeof ResizeObserver !== "undefined") {
    const observer = new ResizeObserver(refit);
    observer.observe(panel);
    signal.addEventListener("abort", () => observer.disconnect(), { once: true });
  }

  return (target: DOMRect) => {
    const box = panel.getBoundingClientRect();
    const covers = (x: number, y: number) => x < target.right && x + box.width > target.left &&
      y < target.bottom && y + box.height > target.top;
    if (!covers(box.left, box.top)) return;
    const [right, bottom] = limits();
    for (const [x, y] of [[gap, box.top], [right, box.top], [box.left, gap], [box.left, bottom]]) {
      if (!covers(x, y)) { move(x, y); return; }
    }
  };
}
