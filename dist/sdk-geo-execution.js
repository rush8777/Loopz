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
  let previous;
  let active;
  function point(element) {
    if (!element.isConnected) return;
    const rect = element.getBoundingClientRect();
    const left = Math.max(0, rect.left), right = Math.min(innerWidth, rect.right);
    const top = Math.max(0, rect.top), bottom = Math.min(innerHeight, rect.bottom);
    if (left >= right || top >= bottom) return;
    return { x: (left + right) / 2, y: (top + bottom) / 2 };
  }
  class ExecutionCursor {
    constructor(signal) {
      var _a, _b;
      this.signal = signal;
      this.host = document.createElement("div");
      this.reduced = ((_b = (_a = window.matchMedia) == null ? void 0 : _a.call(window, "(prefers-reduced-motion: reduce)")) == null ? void 0 : _b.matches) ?? false;
      this.timer = 0;
      this.frame = 0;
      this.disposed = false;
      this.dispose = () => {
        var _a2;
        if (this.disposed) return;
        this.disposed = true;
        clearTimeout(this.timer);
        cancelAnimationFrame(this.frame);
        (_a2 = this.settle) == null ? void 0 : _a2.call(this);
        this.settle = void 0;
        this.signal.removeEventListener("abort", this.dispose);
        this.host.remove();
        if (active === this) active = void 0;
      };
      active == null ? void 0 : active.dispose();
      active = this;
      this.host.setAttribute("data-movcues-geo-cursor", "");
      this.host.setAttribute("data-movcues-experience-root", "");
      this.host.setAttribute("aria-hidden", "true");
      this.host.setAttribute("data-movcues-no-capture", "");
      this.host.style.cssText = "all:initial;position:fixed!important;left:0!important;top:0!important;width:0!important;height:0!important;z-index:2147483647!important;pointer-events:none!important;visibility:hidden";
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
    position(p) {
      previous = p;
      this.host.style.setProperty("transform", `translate3d(${p.x}px,${p.y}px,0)`, "important");
      this.host.toggleAttribute("data-flip", p.x > innerWidth - 68);
      this.host.toggleAttribute("data-above", p.y > innerHeight - 44);
      this.host.style.setProperty("visibility", "visible", "important");
    }
    move(target, current) {
      const dest = point(target);
      if (!dest || this.disposed || !current()) return Promise.resolve(false);
      const from = previous ? { x: Math.max(0, Math.min(innerWidth, previous.x)), y: Math.max(0, Math.min(innerHeight, previous.y)) } : { x: Math.max(0, dest.x - 64), y: Math.max(0, dest.y - 40) };
      this.host.dataset.state = "moving";
      this.position(this.reduced ? dest : from);
      if (this.reduced) return Promise.resolve(true);
      return new Promise((resolve) => {
        const start = performance.now();
        this.settle = () => resolve(false);
        const step = () => {
          const next = point(target);
          if (this.disposed || !current() || !next) {
            this.settle = void 0;
            resolve(false);
            return;
          }
          const t = Math.min(1, (performance.now() - start) / 180);
          const eased = 1 - (1 - t) ** 3;
          this.position({ x: from.x + (next.x - from.x) * eased, y: from.y + (next.y - from.y) * eased });
          if (t < 1) this.frame = requestAnimationFrame(step);
          else {
            this.settle = void 0;
            resolve(true);
          }
        };
        this.frame = requestAnimationFrame(step);
      });
    }
    dispatch(target, navigating = false) {
      const p = point(target);
      if (this.disposed || !p) return;
      this.position(p);
      this.host.dataset.state = "dispatch";
      this.timer = window.setTimeout(() => {
        if (navigating) this.dispose();
        else this.host.style.setProperty("visibility", "hidden", "important");
      }, 150);
    }
    async verified(target) {
      const p = point(target);
      if (this.disposed || !p || this.reduced) return;
      clearTimeout(this.timer);
      this.position(p);
      this.host.dataset.state = "verified";
      await new Promise((resolve) => {
        this.settle = resolve;
        this.timer = window.setTimeout(() => {
          this.settle = void 0;
          resolve();
        }, 100);
      });
    }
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
    const prototype = element instanceof HTMLInputElement ? HTMLInputElement.prototype : element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLSelectElement.prototype;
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
    const resolve = operation.live ? (target2, signal2) => {
      var _a;
      return (_a = reader.resolveLiveTarget) == null ? void 0 : _a.call(reader, target2, signal2);
    } : reader.resolveExecutionTarget;
    const initial = resolve == null ? void 0 : resolve(operation.target, signal);
    if (!(initial instanceof HTMLElement) || !canDispatch()) return "unknown";
    initial.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    const target = initial;
    const valid = () => !signal.aborted && canDispatch() && Date.now() < operation.expiresAt && (resolve == null ? void 0 : resolve(operation.target, signal)) === initial && unobstructed(initial) && !initial.closest('[aria-busy="true"],[data-movcues-editor]');
    if (!valid()) return "unknown";
    const cursor = new ExecutionCursor(signal);
    let navigating = false;
    try {
      if (!await cursor.move(initial, () => !signal.aborted && canDispatch() && Date.now() < operation.expiresAt) || !valid()) return "unknown";
      const focus = () => {
        initial.focus({ preventScroll: true });
        return valid();
      };
      const dispatch = () => cursor.dispatch(initial);
      const verified = async (outcome) => {
        if (!signal.aborted && canDispatch()) await cursor.verified(initial);
        return !signal.aborted && canDispatch() ? outcome : "unknown";
      };
      if (operation.live) {
        const facts = operation.target;
        const stillSame = () => {
          var _a;
          return !signal.aborted && canDispatch() && ((_a = reader.resolveLiveTarget) == null ? void 0 : _a.call(reader, facts, signal, false)) === target;
        };
        if (operation.action === "navigate" && target instanceof HTMLAnchorElement && facts.destination) {
          const url = new URL(target.href);
          if (url.origin !== location.origin || url.search || url.hash || (url.pathname.replace(/\/$/, "") || "/") !== facts.destination || target.hasAttribute("download")) return "unknown";
          cursor.dispatch(target, true);
          navigating = true;
          location.assign(url.href);
          return "navigating";
        }
        if (operation.action === "navigate" && target instanceof HTMLAnchorElement && !facts.destination) {
          const url = new URL(target.href || location.href, location.href);
          if (url.origin !== location.origin || url.username || url.password || url.search || url.hash || url.pathname !== location.pathname || target.hasAttribute("download") || target.target && target.target !== "_self" || document.querySelector("base[target]") && !target.target || !valid()) return "unknown";
          dispatch();
          target.click();
          return "unknown";
        }
        let check2;
        if (operation.action === "click" && nonSubmitting(target)) {
          if (facts.role === "tab" && facts.selected !== true) check2 = () => target.getAttribute("aria-selected") === "true";
          else if (facts.expanded === false) check2 = () => target.getAttribute("aria-expanded") === "true";
          else if (facts.role === "option" && facts.selected !== true) check2 = () => target.getAttribute("aria-selected") === "true";
          if (!check2 || check2() || !valid()) return "unknown";
          const changed = waitForTransition(signal, check2, 3500);
          dispatch();
          target.click();
          if (!await changed) return "unknown";
        } else if ((operation.action === "type" || operation.action === "clear") && (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement && ["number", "search", "text"].includes(target.type))) {
          const value2 = operation.action === "clear" ? "" : operation.value;
          if (typeof value2 !== "string" || target.readOnly || target.maxLength >= 0 && value2.length > target.maxLength) return "unknown";
          const candidate = target.cloneNode();
          candidate.value = value2;
          if (candidate.value !== value2 || operation.action !== "clear" && !candidate.validity.valid || !valid()) return "unknown";
          if (target.value !== value2) {
            dispatch();
            if (!setValue(target, value2)) return "unknown";
          }
          check2 = () => target.value === value2;
        } else if (operation.action === "select" && target instanceof HTMLSelectElement && !target.multiple) {
          const options = Array.from(target.options).filter((o) => {
            var _a;
            return !o.disabled && !o.closest("optgroup[disabled]") && ((_a = o.label || o.textContent) == null ? void 0 : _a.normalize("NFKC").replace(/\s+/g, " ").trim()) === operation.value;
          });
          if (options.length !== 1 || !valid()) return "unknown";
          if (target.value !== options[0].value) {
            dispatch();
            if (!setValue(target, options[0].value)) return "unknown";
          }
          check2 = () => target.selectedOptions.length === 1 && target.selectedOptions[0] === options[0];
        } else if (operation.action === "select" && target instanceof HTMLInputElement && ["checkbox", "radio"].includes(target.type) && ["true", "false"].includes(operation.value ?? "")) {
          const desired = operation.value === "true";
          if (target.indeterminate || target.type === "radio" && !desired || !valid()) return "unknown";
          if (target.checked !== desired) {
            dispatch();
            target.click();
          }
          check2 = () => target.checked === desired && !target.indeterminate;
        }
        if (!check2) return "unknown";
        await new Promise((done) => requestAnimationFrame(() => done()));
        if (!stillSame() || !check2()) return "unknown";
        const outcome = await verified("local");
        return outcome === "local" && stillSame() && check2() ? "local" : "unknown";
      }
      if (operation.action === "navigate" && target instanceof HTMLAnchorElement && operation.target.destination && !target.hasAttribute("download") && (!target.target || target.target === "_self") && (!document.querySelector("base[target]") || target.target === "_self")) {
        const destination = new URL(target.href);
        if (destination.origin !== location.origin || destination.search || destination.hash || destination.pathname !== operation.target.destination || destination.pathname === location.pathname) return "unknown";
        cursor.dispatch(target, true);
        target.click();
        navigating = true;
        return "navigating";
      }
      if (operation.action === "click" && nonSubmitting(target) && reader.matchesTransition && (operation.completion === "expanded" || operation.completion === "visible")) {
        const check2 = () => reader.matchesTransition({ target: operation.expected, expanded: operation.completion === "expanded" }, signal);
        if (check2() || operation.completion === "expanded" && target.getAttribute("aria-expanded") !== "false") return "unknown";
        const result = waitForTransition(signal, check2, 3500);
        dispatch();
        target.click();
        if (!await result) return "unknown";
        const outcome = await verified("observed");
        return outcome === "observed" && check2() ? "observed" : "unknown";
      }
      const value = operation.value;
      if (typeof value !== "string" || operation.completion !== "local_value") return "unknown";
      let check;
      if (operation.action === "type" && (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement && ["number", "search", "text"].includes(target.type))) {
        const acceptable = () => {
          if (!value || target.readOnly || target.matches(":disabled") || target instanceof HTMLInputElement && !["number", "search", "text"].includes(target.type)) return false;
          if (target.maxLength >= 0 && value.length > target.maxLength) return false;
          if (target.minLength >= 0 && value.length < target.minLength) return false;
          const candidate = target.cloneNode();
          candidate.value = value;
          return candidate.value === value && candidate.validity.valid && (!(candidate instanceof HTMLInputElement) || candidate.type !== "number" || Number.isFinite(candidate.valueAsNumber));
        };
        if (!acceptable() || !focus() || !acceptable()) return "unknown";
        if (target.value !== value) {
          dispatch();
          if (!setValue(target, value)) return "unknown";
        }
        check = () => target.value === value && target.validity.valid;
      } else if (operation.action === "select" && operation.valueKind === "checkbox_state") {
        if (!["true", "false"].includes(value)) return "unknown";
        const desired = value === "true";
        if (target instanceof HTMLInputElement && target.type === "checkbox" && !target.matches(":disabled")) {
          if (target.indeterminate) return "unknown";
          if (target.checked !== desired) {
            dispatch();
            target.click();
          }
          check = () => target.checked === desired && !target.indeterminate;
        } else if (operation.target.role === "checkbox" && target.getAttribute("role") === "checkbox" && nonSubmitting(target) && ["true", "false"].includes(target.getAttribute("aria-checked") ?? "")) {
          if (target.getAttribute("aria-checked") !== value) {
            dispatch();
            target.click();
          }
          check = () => target.getAttribute("aria-checked") === value;
        }
      } else if (operation.action === "select" && target instanceof HTMLSelectElement && !target.multiple && !target.matches(":disabled") && Array.from(target.options).filter((option) => option.value === value && !option.disabled && !option.closest("optgroup[disabled]")).length === 1) {
        if (target.value !== value) {
          dispatch();
          if (!setValue(target, value)) return "unknown";
        }
        check = () => target.value === value;
      } else if (operation.action === "select" && target instanceof HTMLInputElement && ["radio", "checkbox"].includes(target.type) && target.value === value && !target.matches(":disabled")) {
        if (!target.checked) {
          dispatch();
          target.click();
        }
        check = () => target.checked;
      } else if (operation.action === "select" && operation.target.role === "option" && value === operation.target.label && nonSubmitting(target)) {
        if (target.getAttribute("aria-selected") !== "true") {
          dispatch();
          target.click();
        }
        check = () => target.getAttribute("aria-selected") === "true";
      }
      if (!check) return "unknown";
      await new Promise((resolveFrame) => requestAnimationFrame(() => resolveFrame()));
      if (!signal.aborted && canDispatch() && (resolve == null ? void 0 : resolve(operation.target, signal)) === target && check()) {
        const result = await verified("local");
        return result === "local" && (resolve == null ? void 0 : resolve(operation.target, signal)) === target && check() ? "local" : "unknown";
      }
      return "unknown";
    } finally {
      if (!navigating) cursor.dispose();
    }
  }
  window.__movcuesExecuteOperation__ = executeOperation;
})();
//# sourceMappingURL=sdk-geo-execution.js.map
