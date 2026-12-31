import { positionFrame } from "../runtime/FloatingPosition";
import { setRect } from "../runtime/SpotlightGeometry";

export function scanHighlight(outline: HTMLElement, marks: SVGPathElement,
  targets: () => Iterable<Element>, signal: AbortSignal, risk: (target: Element) => string | undefined) {
  const paths = new Map<string, SVGPathElement>([["", marks]]);
  marks.parentElement!.querySelectorAll<SVGPathElement>("[data-risk]").forEach(path => paths.set(path.dataset.risk!, path));
  let current: (() => Element | undefined) | undefined;
  const caption = outline.firstElementChild!;
  const frame = positionFrame(() => {
    const visible = targets();
    const selected = current?.();
    const outlines = new Map<string, string>();
    outline.hidden = true;
    for (const target of visible) {
      const { left, top, width, height, right, bottom } = target.getBoundingClientRect();
      if (width < 1 || height < 1 || right <= 0 || bottom <= 0 || left >= innerWidth || top >= innerHeight) continue;
      if (target === selected) {
        setRect(outline, left, top, width, height);
        outline.hidden = false;
      } else {
        const key = risk(target) ?? "";
        outlines.set(key, (outlines.get(key) ?? "") + `M${left} ${top}h${width}v${height}h${-width}Z`);
      }
    }
    for (const [key, path] of paths) path.setAttribute("d", outlines.get(key) ?? "");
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
