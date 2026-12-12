/** Observe only during a visitor-initiated interaction. No server requests are
 * made until the authorized condition is visible or an unknown state settles. */
export function waitForTransition(signal: AbortSignal, check?: () => boolean, timeoutMs = 4000) {
  return new Promise<boolean>(resolve => {
    if (signal.aborted) { resolve(false); return; }
    let frame = 0;
    let quiet = 0;
    let changed = !check?.();
    const overlay = '[data-movcues-geo-agent],[data-movcues-target-highlight],[data-movcues-guidance-instruction],[data-movcues-experience-root]';
    const relevant = (node: Node) => !(node instanceof Element && node.closest(overlay));
    const finish = (success: boolean) => {
      observer.disconnect(); cancelAnimationFrame(frame); clearTimeout(quiet); clearTimeout(timeout);
      signal.removeEventListener("abort", abort);
      resolve(success && !signal.aborted);
    };
    const abort = () => finish(false);
    const evaluate = () => {
      frame = 0;
      if (signal.aborted) { finish(false); return; }
      if (!check) { clearTimeout(quiet); quiet = window.setTimeout(() => finish(true), 180); return; }
      const satisfied = check();
      if (!satisfied) changed = true;
      else if (changed) finish(true);
    };
    const observer = new MutationObserver(records => {
      if (!records.some(record => relevant(record.target) && (record.type !== "childList" ||
        [...record.addedNodes, ...record.removedNodes].some(relevant)))) return;
      if (frame) return;
      frame = requestAnimationFrame(evaluate);
    });
    const timeout = window.setTimeout(() => finish(!check), timeoutMs);
    signal.addEventListener("abort", abort, { once: true });
    observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true,
      attributeFilter: ["aria-expanded", "aria-selected", "aria-disabled", "aria-hidden", "hidden", "disabled", "class", "style", "open", "inert"] });
    // The click handler runs in capture phase. Check after the app processes it.
    if (check) frame = requestAnimationFrame(evaluate);
  });
}
