import { clampPosition, positionFrame } from "../runtime/FloatingPosition";
import { setRect } from "../runtime/SpotlightGeometry";

export function scanHighlight(outline: HTMLElement, caption: HTMLElement) {
  let clear = () => {};
  return {
    hide() { clear(); },
    show(initial: Element, label: string, resolve: (target: Element) => Element | null, scroll: boolean) {
      clear();
      let target: Element | null = initial;
      caption.textContent = label;
      const events = new AbortController();
      const frame = positionFrame(render);
      const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(frame.request) : undefined;
      observer?.observe(initial);
      function render() {
        const next = resolve(target ?? initial);
        if (next !== target) {
          observer?.disconnect();
          if (next) observer?.observe(next);
          target = next;
        }
        const rect = target?.getBoundingClientRect();
        outline.hidden = !rect || rect.width < 1 || rect.height < 1 ||
          rect.bottom <= 0 || rect.right <= 0 || rect.top >= innerHeight || rect.left >= innerWidth;
        if (!rect || outline.hidden) return;
        setRect(outline, rect.left, rect.top, rect.width, rect.height);
        const left = clampPosition(rect.left, 4, Math.max(4, innerWidth - caption.offsetWidth - 4));
        caption.style.left = `${left - rect.left}px`;
        caption.style.top = rect.top >= 26 ? "-26px" : "2px";
      }
      for (const name of ["resize", "scroll"]) window.addEventListener(name, frame.request,
        { capture: true, passive: true, signal: events.signal });
      const check = window.setInterval(frame.request, 500);
      clear = () => {
        events.abort();
        window.clearInterval(check);
        observer?.disconnect();
        frame.cancel();
        outline.hidden = true;
      };
      if (scroll) initial.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
      render();
    },
  };
}
