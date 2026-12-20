// The execution adapter is already lazy-loaded after consent. This presentation
// never supplies targets, values, or evidence to the execution engine.
let previous: { x: number; y: number } | undefined;
let active: ExecutionCursor | undefined;

function point(element: HTMLElement) {
  if (!element.isConnected) return;
  const rect = element.getBoundingClientRect();
  const left = Math.max(0, rect.left), right = Math.min(innerWidth, rect.right);
  const top = Math.max(0, rect.top), bottom = Math.min(innerHeight, rect.bottom);
  if (left >= right || top >= bottom) return;
  return { x: (left + right) / 2, y: (top + bottom) / 2 };
}

export class ExecutionCursor {
  private readonly host = document.createElement("div");
  private readonly reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
  private timer = 0;
  private frame = 0;
  private settle?: () => void;
  private disposed = false;

  constructor(private readonly signal: AbortSignal) {
    active?.dispose();
    active = this;
    this.host.setAttribute("data-movcues-geo-cursor", "");
    this.host.setAttribute("data-movcues-experience-root", "");
    this.host.setAttribute("aria-hidden", "true");
    this.host.setAttribute("data-movcues-no-capture", "");
    this.host.style.cssText = "all:initial;position:fixed!important;left:0!important;top:0!important;width:0!important;height:0!important;z-index:2147483647!important;pointer-events:none!important;visibility:hidden";
    // Shadow styles isolate the presentation from the host application.
    this.host.attachShadow({ mode: "open" }).innerHTML = `<style>
      :host, * { pointer-events:none!important; box-sizing:border-box }
      svg { position:absolute; left:-2px; top:-2px; width:24px; height:29px; filter:drop-shadow(0 2px 3px #122c5a40) }
      b { position:absolute; left:15px; top:20px; padding:3px 8px; border-radius:12px; background:#2563eb; color:white; font:600 11px/16px system-ui,sans-serif; box-shadow:0 2px 6px #16367930; white-space:nowrap }
      :host([data-flip]) b { left:auto; right:6px }
      :host([data-above]) b { top:auto; bottom:5px }
      i { position:absolute; left:-11px; top:-11px; width:22px; height:22px; border:2px solid #3985ff; border-radius:50%; opacity:0 }
      :host([data-state="dispatch"]) i { animation:ripple 150ms ease-out }
      :host([data-state="verified"]) i { opacity:1; border-color:#10b981 }
      @keyframes ripple { from {opacity:.9;transform:scale(.55)} to {opacity:0;transform:scale(1.55)} }
      @media(prefers-reduced-motion:reduce){i{animation:none!important}}
    </style><i></i><svg viewBox="0 0 24 29" fill="none"><path d="M3 2 21 17l-9 1.5-4 8L3 2Z" fill="#2563eb" stroke="white" stroke-width="1.6" stroke-linejoin="round"/></svg><b>Geo</b>`;
    document.documentElement.append(this.host);
    signal.addEventListener("abort", this.dispose, { once: true });
    if (signal.aborted) this.dispose();
  }

  private position(p: { x: number; y: number }) {
    previous = p;
    this.host.style.setProperty("transform", `translate3d(${p.x}px,${p.y}px,0)`, "important");
    this.host.toggleAttribute("data-flip", p.x > innerWidth - 68);
    this.host.toggleAttribute("data-above", p.y > innerHeight - 44);
    this.host.style.setProperty("visibility", "visible", "important");
  }

  move(target: HTMLElement, current: () => boolean): Promise<boolean> {
    const dest = point(target);
    if (!dest || this.disposed || !current()) return Promise.resolve(false);
    const from = previous ? { x: Math.max(0, Math.min(innerWidth, previous.x)), y: Math.max(0, Math.min(innerHeight, previous.y)) }
      : { x: Math.max(0, dest.x - 64), y: Math.max(0, dest.y - 40) };
    this.host.dataset.state = "moving";
    this.position(this.reduced ? dest : from);
    if (this.reduced) return Promise.resolve(true);
    return new Promise(resolve => {
      const start = performance.now();
      this.settle = () => resolve(false);
      const step = () => {
        const next = point(target);
        if (this.disposed || !current() || !next) { this.settle = undefined; resolve(false); return; }
        const t = Math.min(1, (performance.now() - start) / 180);
        const eased = 1 - (1 - t) ** 3;
        this.position({ x: from.x + (next.x - from.x) * eased, y: from.y + (next.y - from.y) * eased });
        if (t < 1) this.frame = requestAnimationFrame(step);
        else { this.settle = undefined; resolve(true); }
      };
      this.frame = requestAnimationFrame(step);
    });
  }

  dispatch(target: HTMLElement, navigating = false) {
    const p = point(target);
    if (this.disposed || !p) return;
    this.position(p);
    this.host.dataset.state = "dispatch";
    // Do not leave a cursor visible while an outcome remains unresolved.
    this.timer = window.setTimeout(() => {
      if (navigating) this.dispose();
      else this.host.style.setProperty("visibility", "hidden", "important");
    }, 150);
  }

  async verified(target: HTMLElement) {
    const p = point(target);
    if (this.disposed || !p || this.reduced) return;
    clearTimeout(this.timer);
    this.position(p);
    this.host.dataset.state = "verified";
    await new Promise<void>(resolve => {
      this.settle = resolve;
      this.timer = window.setTimeout(() => { this.settle = undefined; resolve(); }, 100);
    });
  }

  dispose = () => {
    if (this.disposed) return;
    this.disposed = true;
    clearTimeout(this.timer);
    cancelAnimationFrame(this.frame);
    this.settle?.();
    this.settle = undefined;
    this.signal.removeEventListener("abort", this.dispose);
    this.host.remove();
    if (active === this) active = undefined;
  };
}
