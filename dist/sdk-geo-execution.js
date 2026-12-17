(function() {
  "use strict";
  function waitForTransition(signal, check, timeoutMs = 4e3) {
    return new Promise((resolve) => {
      if (signal.aborted) {
        resolve(false);
        return;
      }
      let frame = 0;
      let quiet = 0;
      let changed = !(check == null ? void 0 : check());
      const overlay = "[data-movcues-geo-agent],[data-movcues-target-highlight],[data-movcues-guidance-instruction],[data-movcues-experience-root]";
      const relevant = (node) => !(node instanceof Element && node.closest(overlay));
      const finish = (success) => {
        observer.disconnect();
        cancelAnimationFrame(frame);
        clearTimeout(quiet);
        clearTimeout(timeout);
        signal.removeEventListener("abort", abort);
        resolve(success && !signal.aborted);
      };
      const abort = () => finish(false);
      const evaluate = () => {
        frame = 0;
        if (signal.aborted) {
          finish(false);
          return;
        }
        if (!check) {
          clearTimeout(quiet);
          quiet = window.setTimeout(() => finish(true), 180);
          return;
        }
        const satisfied = check();
        if (!satisfied) changed = true;
        else if (changed) finish(true);
      };
      const observer = new MutationObserver((records) => {
        if (!records.some((record) => relevant(record.target) && (record.type !== "childList" || [...record.addedNodes, ...record.removedNodes].some(relevant)))) return;
        if (frame) return;
        frame = requestAnimationFrame(evaluate);
      });
      const timeout = window.setTimeout(() => finish(!check), timeoutMs);
      signal.addEventListener("abort", abort, { once: true });
      observer.observe(document.documentElement, {
        subtree: true,
        childList: true,
        attributes: true,
        characterData: true,
        attributeFilter: ["aria-expanded", "aria-selected", "aria-disabled", "aria-hidden", "hidden", "disabled", "class", "style", "open", "inert"]
      });
      if (check) frame = requestAnimationFrame(evaluate);
    });
  }
  function unobstructed(element) {
    const rect = element.getBoundingClientRect();
    const left = Math.max(0, rect.left), right = Math.min(innerWidth, rect.right);
    const top = Math.max(0, rect.top), bottom = Math.min(innerHeight, rect.bottom);
    if (left >= right || top >= bottom) return false;
    const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
    return !!hit && (hit === element || element.contains(hit));
  }
  function setValue(element, value) {
    var _a;
    const prototype = element instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLSelectElement.prototype;
    const setter = (_a = Object.getOwnPropertyDescriptor(prototype, "value")) == null ? void 0 : _a.set;
    if (!setter) return false;
    setter.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }
  function nonSubmitting(element) {
    var _a;
    return !element.closest("a[href],label,[contenteditable]") && (!element.matches("button,input") || ((_a = element.getAttribute("type")) == null ? void 0 : _a.toLowerCase()) === "button" || element instanceof HTMLButtonElement && !element.form);
  }
  async function executeOperation(operation, reader, signal, canDispatch) {
    const resolve = reader.resolveExecutionTarget;
    const initial = resolve == null ? void 0 : resolve(operation.target, signal);
    if (!(initial instanceof HTMLElement) || !canDispatch()) return "unknown";
    initial.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    const target = resolve == null ? void 0 : resolve(operation.target, signal);
    if (!(target instanceof HTMLElement) || target !== initial || !unobstructed(initial) || signal.aborted || !canDispatch() || Date.now() >= operation.expiresAt || target.closest('[aria-busy="true"],[data-movcues-editor]')) return "unknown";
    if (operation.action === "navigate" && target instanceof HTMLAnchorElement && operation.target.destination && !target.hasAttribute("download") && (!target.target || target.target === "_self") && (!document.querySelector("base[target]") || target.target === "_self")) {
      const destination = new URL(target.href);
      if (destination.origin !== location.origin || destination.search || destination.hash || destination.pathname !== operation.target.destination || destination.pathname === location.pathname) return "unknown";
      target.click();
      return "navigating";
    }
    if (operation.action === "click" && nonSubmitting(target) && reader.matchesTransition && (operation.completion === "expanded" || operation.completion === "visible")) {
      const check2 = () => reader.matchesTransition({ target: operation.expected, expanded: operation.completion === "expanded" }, signal);
      if (check2() || operation.completion === "expanded" && target.getAttribute("aria-expanded") !== "false") return "unknown";
      const result = waitForTransition(signal, check2, 3500);
      target.click();
      return await result ? "observed" : "unknown";
    }
    const value = operation.value;
    if (typeof value !== "string" || operation.completion !== "local_value") return "unknown";
    let check;
    if (operation.action === "type" && target instanceof HTMLInputElement && target.type === "number" && !target.readOnly && !target.matches(":disabled")) {
      const candidate = target.cloneNode();
      candidate.value = value;
      if (!value || candidate.value !== value || !Number.isFinite(candidate.valueAsNumber) || !candidate.validity.valid) return "unknown";
      if (target.value !== value && !setValue(target, value)) return "unknown";
      check = () => target.value === value && target.validity.valid;
    } else if (operation.action === "type" && target instanceof HTMLInputElement && ["search", "text"].includes(target.type) && !target.readOnly && !target.disabled && !target.form && (target.maxLength < 0 || value.length <= target.maxLength)) {
      if (target.value !== value && !setValue(target, value)) return "unknown";
      check = () => target.value === value;
    } else if (operation.action === "select" && target instanceof HTMLSelectElement && !target.multiple && !target.disabled && Array.from(target.options).filter((option) => option.value === value && !option.disabled && !option.closest("optgroup[disabled]")).length === 1) {
      if (target.value !== value && !setValue(target, value)) return "unknown";
      check = () => target.value === value;
    } else if (operation.action === "select" && target instanceof HTMLInputElement && ["radio", "checkbox"].includes(target.type) && target.value === value && !target.disabled) {
      if (!target.checked) target.click();
      check = () => target.checked;
    } else if (operation.action === "select" && operation.target.role === "option" && value === operation.target.label && nonSubmitting(target)) {
      if (target.getAttribute("aria-selected") !== "true") target.click();
      check = () => target.getAttribute("aria-selected") === "true";
    }
    if (!check) return "unknown";
    await new Promise((resolveFrame) => requestAnimationFrame(() => resolveFrame()));
    return !signal.aborted && canDispatch() && (resolve == null ? void 0 : resolve(operation.target, signal)) === target && check() ? "local" : "unknown";
  }
  window.__movcuesExecuteOperation__ = executeOperation;
})();
//# sourceMappingURL=sdk-geo-execution.js.map
