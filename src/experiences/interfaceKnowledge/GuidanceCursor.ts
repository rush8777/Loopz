const special = 'input,textarea,select,[contenteditable]:not([contenteditable="false"]),[draggable="true"],:disabled,[aria-disabled="true"],[aria-busy="true"],[data-movcues-private],[data-private],[data-movcues-no-capture]';

export const guidanceColor = (color: string) => /^#[0-9a-f]{6}$/i.test(color) ? color : "#2563eb";

export function guidanceCursor(color: string) {
  return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='22' height='22' viewBox='0 0 22 22'%3E%3Cpath d='M2 2l17 7-7 3-3 7Z' fill='%23${guidanceColor(color).slice(1)}' stroke='white' stroke-width='2' stroke-linejoin='round'/%3E%3C/svg%3E") 2 2`;
}

export function manageGuidanceCursor(color: string, signal: AbortSignal) {
  let restore: (() => void) | undefined;
  const reset = () => { restore?.(); restore = undefined; };
  const cursor = guidanceCursor(color);

  const apply = (element: Element | undefined) => {
    reset();
    if (!(element instanceof HTMLElement || element instanceof SVGElement) || element.closest(special)) return;
    const current = getComputedStyle(element).cursor;
    if (!["auto", "default", "pointer"].includes(current)) return;
    const before = element.style.cursor;
    const priority = element.style.getPropertyPriority("cursor");
    element.style.cursor = `${cursor}, ${current}`;
    const applied = element.style.cursor;
    restore = () => {
      if (element.style.cursor !== applied || element.style.getPropertyPriority("cursor")) return;
      if (before) element.style.setProperty("cursor", before, priority);
      else element.style.removeProperty("cursor");
    };
  };
  window.addEventListener("pointerover", event => {
    if (!event.buttons && event.pointerType !== "touch") {
      const path = event.composedPath();
      if (path.some(node => node instanceof Element && node.matches(special))) reset();
      else apply(path.find((node): node is Element => node instanceof Element));
    }
  }, { passive: true, signal });
  window.addEventListener("pointerout", event => { if (!event.relatedTarget) reset(); }, { passive: true, signal });
  window.addEventListener("pointerdown", reset, { passive: true, signal });
  window.addEventListener("pointerup", event => {
    if (event.pointerType !== "touch") apply(document.elementFromPoint(event.clientX, event.clientY) ?? undefined);
  }, { passive: true, signal });
  signal.addEventListener("abort", reset, { once: true });
  return apply;
}
