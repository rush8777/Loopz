import { positionFrame } from "../runtime/FloatingPosition";
import { setRect } from "../runtime/SpotlightGeometry";

export function scanHighlight(outline: HTMLElement, marks: SVGPathElement, panel: HTMLElement,
  targets: () => Iterable<Element>, signal: AbortSignal) {
  let current: (() => Element | undefined) | undefined;
  const caption = outline.firstElementChild!;
  const frame = positionFrame(() => {
    const edge = panel.getBoundingClientRect().left;
    const visible = targets();
    const selected = current?.();
    let path = "";
    outline.hidden = true;
    for (const target of visible) {
      const { left, top, width, height, right, bottom } = target.getBoundingClientRect();
      if (width < 1 || height < 1 || right <= 0 || bottom <= 0 || left >= edge || top >= innerHeight) continue;
      if (target === selected) {
        setRect(outline, left, top, Math.min(right, edge) - left, height);
        outline.hidden = false;
      } else {
        path += `M${left} ${top}h${width}v${height}h${-width}Z`;
      }
    }
    marks.setAttribute("d", path);
  });
  for (const event of ["scroll", "resize"]) window.addEventListener(event, frame.request,
    { capture: true, passive: true, signal });
  signal.addEventListener("abort", frame.cancel);
  return {
    update: frame.request,
    show(target?: Element, label = "", scroll = false, resolve?: () => Element | undefined) {
      current = resolve ?? (target && (() => target));
      caption.textContent = label;
      if (scroll) target?.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
      frame.request();
    },
  };
}
