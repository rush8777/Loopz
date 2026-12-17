(function() {
  "use strict";
  const currentScriptElement = typeof document !== "undefined" && document.currentScript instanceof HTMLScriptElement ? document.currentScript : null;
  const currentScriptUrl = (currentScriptElement == null ? void 0 : currentScriptElement.src) ?? null;
  const pendingLoads = /* @__PURE__ */ new Map();
  function deriveSiblingBundleUrl(scriptUrl, bundle) {
    if (!scriptUrl) return null;
    try {
      const url = new URL(scriptUrl, typeof location === "undefined" ? void 0 : location.href);
      const parts = url.pathname.split("/");
      const file = parts[parts.length - 1] ?? "";
      const experienceSibling = bundle === "geo-agent" && /^sdk-experiences(?:\.min)?\.js$/.test(file);
      const geoSibling = bundle === "interface" && /^sdk-geo-agent(?:\.min)?\.js$/.test(file);
      const readable = file === "sdk.js" || file === "sdk-experiences.js" || file === "sdk-geo-agent.js";
      if (!experienceSibling && !geoSibling && file !== "sdk.js" && file !== "sdk.min.js" && file !== "v1.js" && file !== "v1.min.js") {
        return null;
      }
      parts[parts.length - 1] = `sdk-${bundle}${readable ? "" : ".min"}.js`;
      url.pathname = parts.join("/");
      return url.href;
    } catch {
      return null;
    }
  }
  function sdkBundleUrl(bundle, overrideUrl) {
    return overrideUrl || deriveSiblingBundleUrl(currentScriptUrl, bundle);
  }
  function loadSdkBundle(url, globalCheck, label, options) {
    const available = globalCheck();
    if (available) return Promise.resolve(available);
    if (!url || typeof document === "undefined") return Promise.resolve(null);
    const existingPromise = pendingLoads.get(url);
    if (existingPromise) return existingPromise;
    const promise = new Promise((resolve) => {
      const selector = `script[data-movcues-bundle-url="${escapeAttribute(url)}"]`;
      const existing = document.querySelector(selector);
      const script = existing ?? document.createElement("script");
      let settled = false;
      const timer = options ? setTimeout(() => finish(null), options.timeoutMs) : void 0;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        script.removeEventListener("load", onLoad);
        script.removeEventListener("error", onError);
        if (!value) {
          script.remove();
          pendingLoads.delete(url);
        }
        resolve(value);
      };
      const onLoad = () => finish(globalCheck() ?? null);
      const onError = () => {
        console.warn(`[Analytics] failed to load ${label} bundle from ${url}`);
        finish(null);
      };
      script.addEventListener("load", onLoad, { once: true });
      script.addEventListener("error", onError, { once: true });
      if (!existing) {
        script.src = url;
        script.async = true;
        script.dataset.movcuesBundleUrl = url;
        (document.head ?? document.documentElement).appendChild(script);
      }
    });
    pendingLoads.set(url, promise);
    return promise;
  }
  function escapeAttribute(value) {
    if (typeof CSS !== "undefined" && typeof CSS.escape === "function") return CSS.escape(value);
    return value.replace(/["\\]/g, "\\$&");
  }
  const taskDockCss = `
.geo-dock{position:fixed;bottom:max(16px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:6px;max-width:calc(100vw - 24px);width:max-content;padding:4px 6px;border-radius:22px;background:var(--bg);color:var(--ink);border:1px solid var(--border);box-shadow:0 6px 24px #11182722;pointer-events:auto;font:13px/1.35 system-ui,sans-serif;z-index:2}
.geo-dock[hidden]{display:none}.geo-dock-mark{display:grid;place-items:center;flex:none;background:var(--brand);color:var(--on-brand);width:24px;height:24px;border-radius:50%;font-weight:700}.geo-dock-status{min-width:0;max-width:170px;overflow-wrap:anywhere;font-size:12px}.geo-dock-actions{display:flex;flex:none;gap:1px;align-items:center}.geo-dock button{display:grid;place-items:center;flex:none;width:28px;height:28px;min-height:28px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--muted)}.geo-dock button svg{width:16px;height:16px}.geo-dock button:hover{background:var(--surface);color:var(--ink)}.geo-dock[data-state="working"] .geo-dock-mark{animation:geo-dock-pulse 1.3s ease-in-out infinite}@keyframes geo-dock-pulse{50%{opacity:.55}}@media(prefers-reduced-motion:reduce){.geo-dock-mark{animation:none!important}}@media(max-width:480px){.geo-dock{bottom:max(76px,calc(env(safe-area-inset-bottom) + 60px));gap:4px}.geo-dock-status{max-width:min(170px,42vw)}.geo-dock button{width:32px;height:32px}}
.geo-dock{display:block}.geo-dock-row{display:flex;align-items:center;gap:6px}.geo-dock-expanded{max-width:min(330px,calc(100vw - 48px))}
.geo-dock-expanded:not([hidden]){margin:4px 6px 7px;padding:5px 0;border-bottom:1px solid var(--border)}
.geo-dock-expanded p{margin:0 0 6px;font-size:12px;overflow-wrap:anywhere}
.geo-dock-expanded button{display:inline-flex;width:auto;padding:4px 9px;border:1px solid var(--border);border-radius:8px;margin:2px 4px 2px 0}
.geo-dock-expanded .guidance{padding:0;border:0;margin:0}
.geo-dock[data-state="intervention"] .geo-dock-mark{background:var(--surface);color:var(--ink);outline:1px solid var(--border)}
.geo-dock[data-state="executing"] .geo-dock-mark,.geo-dock[data-state="observing"] .geo-dock-mark{animation:geo-dock-pulse 1.3s ease-in-out infinite}
`;
  class GeoTaskDock {
    constructor(icon, button2) {
      this.icon = icon;
      this.button = button2;
      this.element = document.createElement("div");
      this.expanded = document.createElement("div");
      this.status = document.createElement("span");
      this.actions = document.createElement("div");
      this.prompt = document.createElement("div");
      this.element.hidden = true;
      this.element.className = "geo-dock";
      this.element.dataset.movcuesGuidanceDock = "";
      this.element.setAttribute("role", "region");
      this.element.setAttribute("aria-label", "Geo guidance dock");
      this.expanded.className = "geo-dock-expanded";
      this.status.className = "geo-dock-status";
      this.status.setAttribute("role", "status");
      this.status.setAttribute("aria-atomic", "true");
      this.actions.className = "geo-dock-actions";
      const row = document.createElement("div");
      row.className = "geo-dock-row";
      const mark = document.createElement("span");
      mark.className = "geo-dock-mark";
      mark.textContent = "G";
      mark.setAttribute("aria-hidden", "true");
      row.append(mark, this.status, this.actions);
      this.expanded.append(this.prompt);
      this.element.append(this.expanded, row);
    }
    render({ controller, screen, prompting, walkthrough, cancelWalkthrough, requestScreen, revokeScreen, highlighting }) {
      const task = controller.task;
      this.element.hidden = !controller.active && !walkthrough;
      if (this.element.hidden) return;
      const working = controller.working || !!task && highlighting;
      const paused = (task == null ? void 0 : task.status) === "paused";
      const blocked = (task == null ? void 0 : task.status) === "blocked";
      const access = !!((task == null ? void 0 : task.highlight) || (task == null ? void 0 : task.needsObservation)) && screen.state !== "enabled";
      const confirm = (task == null ? void 0 : task.status) === "guiding" && task.canConfirm && !working && !access;
      const intervention = !!(confirm && (task == null ? void 0 : task.execution));
      const approval = controller.awaitingExecutionConsent;
      const unknown = !!(task == null ? void 0 : task.uncertain);
      const clarification = task == null ? void 0 : task.clarification;
      let message = (task == null ? void 0 : task.instruction) || "Geo is guiding you";
      let state = "guiding";
      const controls = [];
      if (walkthrough) {
        message = walkthrough.step && walkthrough.total ? `Walkthrough · Step ${walkthrough.step} of ${walkthrough.total}` : "Walkthrough in progress";
        if (walkthrough.state !== "navigate") controls.push(["Cancel walkthrough", "cancel", cancelWalkthrough]);
      } else if (approval || prompting || controller.preparing && !task) {
        state = "preparing";
        message = approval ? "Review execution" : prompting ? "Geo needs screen access" : controller.dockIssue || "Preparing your task…";
        if (!approval && !prompting) {
          if (controller.dockIssue && !working) controls.push(["Retry preparation", "retry", () => controller.retryOffer()]);
          controls.push(["Cancel task", "cancel", () => controller.cancelOffer()]);
        }
      } else if (!task) {
        state = controller.terminalState;
        message = controller.dockTerminal;
        controls.push(["Dismiss", "cancel", () => controller.dismissTerminal()]);
      } else {
        if (clarification) {
          state = "clarification";
          message = "Your input is required.";
        } else if (paused) {
          state = "paused";
          message = unknown ? "Interaction unverified. Take control to check the result." : task.execution ? "Execution paused" : "Guidance paused";
        } else if (working) {
          state = task.automatic ? "executing" : "observing";
          message = task.execution && task.instruction ? task.instruction : "Checking the interface…";
        } else if (access || blocked || controller.dockIssue) {
          state = "blocked";
          message = access ? "Geo needs screen access" : controller.dockIssue || task.reason || "Couldn’t verify the next step";
        } else if (intervention) {
          state = "intervention";
          message = "Your action is required.";
        } else if (confirm) {
          state = "confirmation";
          message = task.highlight ? "Confirm when you’ve finished this step" : message;
        }
        if (!clarification) {
          if (paused && !working && !unknown) controls.push([task.execution ? "Resume execution" : "Resume guidance", "play", () => void controller.updateTask("resume")]);
          else if (access && !working && screen.state !== "unavailable") controls.push(["Enable screen access", "pointer", requestScreen]);
          else if (blocked && !working) controls.push(["Retry guidance", "retry", () => void controller.updateTask("resume")]);
          else if (confirm) controls.push(["Continue", "confirm", () => void controller.updateTask("continue")]);
          else if (!working && controller.dockIssue && task.highlight) controls.push(["Retry highlight", "retry", () => controller.retryHighlight()]);
        }
        if (!paused && !blocked) controls.push(["Pause guidance", "pause", () => void controller.updateTask("pause")]);
        if (screen.state === "enabled" || screen.siteConsent) controls.push(["Turn off screen access", "pointerOff", revokeScreen]);
        if (task.execution) controls.push(["Take control", "pointer", () => void controller.updateTask("take_control")]);
        controls.push(["Cancel task", "cancel", () => void controller.updateTask("cancel")]);
      }
      if (prompting && task && !controls.some(([label]) => label === "Cancel task")) {
        controls.push(["Cancel task", "cancel", () => void controller.updateTask("cancel")]);
      }
      const key = controls.map(([label]) => label).join("|");
      if (this.actions.dataset.key !== key) {
        this.actions.dataset.key = key;
        this.actions.replaceChildren(...controls.map(([label, glyph, run]) => {
          const button2 = this.button("");
          this.icon(button2, label, glyph);
          button2.addEventListener("click", run);
          return button2;
        }));
      }
      const promptKey = approval ? "approval" : clarification ? JSON.stringify(clarification) : intervention ? (task == null ? void 0 : task.instruction) ?? "" : unknown ? "unknown" : "";
      if (this.prompt.dataset.key !== promptKey) {
        this.prompt.dataset.key = promptKey;
        this.prompt.replaceChildren();
        if (promptKey) {
          const text = document.createElement("p");
          text.textContent = approval ? "Allow Geo to perform the approved steps for this task?" : clarification ? clarification.prompt : unknown ? "The previous interaction may already have happened." : (task == null ? void 0 : task.instruction) ?? "";
          this.prompt.append(text);
          if (approval) {
            const allow = this.button("Allow Geo to act");
            const deny = this.button("Cancel");
            allow.addEventListener("click", () => controller.authorizeOffer());
            deny.addEventListener("click", () => controller.cancelOffer());
            this.prompt.append(allow, deny);
            queueMicrotask(() => {
              if (allow.isConnected) allow.focus();
            });
          }
          if (clarification) for (const choice of clarification.choices) {
            const button2 = this.button(choice.label);
            button2.addEventListener("click", () => void controller.answerClarification(clarification.id, choice.id));
            this.prompt.append(button2);
          }
          if (clarification) queueMicrotask(() => {
            var _a;
            return (_a = this.prompt.querySelector("button")) == null ? void 0 : _a.focus();
          });
        }
      }
      this.expanded.hidden = !(promptKey || prompting || (walkthrough == null ? void 0 : walkthrough.state) === "navigate");
      this.element.dataset.state = state;
      if (this.status.textContent !== message) this.status.textContent = message;
    }
  }
  function tokenPayload(token) {
    try {
      return JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    } catch {
      return {};
    }
  }
  function usable(session) {
    return Number(tokenPayload(session.token).exp) * 1e3 > Date.now() + 2e4;
  }
  class GeoRequestError extends Error {
    constructor(code, status) {
      super(code);
      this.code = code;
      this.status = status;
    }
  }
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
  class GeoTaskController {
    constructor(taskKey, runtime2) {
      this.taskKey = taskKey;
      this.runtime = runtime2;
      this.dockIssue = "";
      this.dockTerminal = "";
      this.terminalState = "completed";
      this.destroyed = false;
      this.awaitingExecutionConsent = false;
    }
    get screen() {
      return this.runtime.screen;
    }
    get active() {
      return !!this.task || !!this.pendingOffer || !!this.taskRequest || !!this.dockTerminal;
    }
    get working() {
      return !![this.executionRun, this.taskRequest, this.transition].some((request) => request && !request.signal.aborted);
    }
    get preparing() {
      return !!this.pendingOffer;
    }
    restore() {
      var _a;
      if (!this.taskKey) return;
      try {
        const saved = JSON.parse(sessionStorage.getItem(this.taskKey) ?? "null");
        if ((saved == null ? void 0 : saved.task.expiresAt) > Date.now() && ((_a = saved.session) == null ? void 0 : _a.conversationId) && usable(saved.session)) {
          this.task = saved.task;
          this.armTaskExpiry();
          return saved.session;
        }
        if (saved) sessionStorage.removeItem(this.taskKey);
      } catch {
      }
    }
    suspend() {
      var _a, _b;
      (_a = this.executionRun) == null ? void 0 : _a.abort();
      (_b = this.transition) == null ? void 0 : _b.abort();
    }
    arrive() {
      var _a;
      this.suspend();
      (_a = this.taskRequest) == null ? void 0 : _a.abort();
      if (!this.task) {
        if (this.pendingOffer) this.cancelOffer();
        return;
      }
      const { id, revision, expiresAt } = this.task;
      this.task = { id, revision, expiresAt };
      void this.updateTask("arrive");
    }
    showTerminal(message, state = "completed") {
      this.terminalState = state;
      this.dockTerminal = message;
      window.clearTimeout(this.dockTimer);
      this.dockTimer = window.setTimeout(() => this.dismissTerminal(), 3e3);
      this.runtime.changed();
    }
    dismissTerminal() {
      window.clearTimeout(this.dockTimer);
      this.dockTerminal = "";
      this.runtime.changed();
    }
    cancelOffer() {
      if (this.taskRequest && !this.taskRequest.signal.aborted) {
        this.queuedTaskEvent = "cancel";
        return;
      }
      this.pendingOffer = void 0;
      this.awaitingExecutionConsent = false;
      this.runtime.dismissScreenPrompt();
      this.runtime.changed();
    }
    authorizeOffer() {
      if (!this.pendingOffer || !this.awaitingExecutionConsent) return;
      this.awaitingExecutionConsent = false;
      this.acceptOffer();
    }
    retryOffer() {
      if (!this.awaitingExecutionConsent && !this.taskRequest) this.acceptOffer();
    }
    acceptOffer() {
      const pending = this.pendingOffer;
      if (!pending) return;
      if (pending.action.expiresAt <= Date.now()) {
        this.cancelOffer();
        this.runtime.report("This recommendation expired. Ask for fresh guidance.");
        return;
      }
      if (pending.requiresScreen && this.screen.state !== "enabled") {
        if (this.screen.state === "unavailable") {
          this.dockIssue = "Screen access is unavailable on this page.";
          this.runtime.changed();
          return;
        }
        this.dockIssue = "";
        this.runtime.promptScreenAccess(() => this.acceptOffer());
        return;
      }
      void this.updateTask("accept", pending.action);
    }
    destroy(clearPersistence) {
      var _a;
      this.destroyed = true;
      this.suspend();
      (_a = this.taskRequest) == null ? void 0 : _a.abort();
      window.clearTimeout(this.taskExpiry);
      window.clearTimeout(this.dockTimer);
      if (clearPersistence) this.clearTask();
    }
    rememberTargetClick(actionId, element, event) {
      if (!this.taskKey || !this.task || this.taskRoute !== location.href || this.screen.state !== "enabled" || !(element instanceof HTMLAnchorElement) || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || element.hasAttribute("download") || element.target && element.target !== "_self") return;
      const destination = new URL(element.href);
      if (destination.origin !== location.origin || destination.pathname === location.pathname) return;
      const receipt = {
        actionId,
        source: location.origin + location.pathname,
        destination: destination.pathname,
        taskId: this.task.id,
        revision: this.task.revision,
        expiresAt: Date.now() + 15e3
      };
      try {
        sessionStorage.setItem(this.taskKey + ":activation", JSON.stringify(receipt));
      } catch {
      }
    }
    targetActivation() {
      var _a, _b;
      if (!this.taskKey) return;
      try {
        const key = this.taskKey + ":activation";
        const receipt = JSON.parse(sessionStorage.getItem(key) ?? "null");
        if (!receipt || receipt.expiresAt <= Date.now() || receipt.taskId !== ((_a = this.task) == null ? void 0 : _a.id) || receipt.destination !== location.pathname || receipt.revision !== ((_b = this.task) == null ? void 0 : _b.revision)) return;
        return { actionId: receipt.actionId, source: receipt.source };
      } catch {
      }
    }
    clearTask() {
      var _a, _b, _c;
      (_a = this.executionRun) == null ? void 0 : _a.abort();
      (_b = this.transition) == null ? void 0 : _b.abort();
      this.queuedTaskEvent = void 0;
      this.pendingOffer = void 0;
      this.awaitingExecutionConsent = false;
      if (this.task) this.runtime.endHighlight();
      (_c = this.taskRequest) == null ? void 0 : _c.abort();
      window.clearTimeout(this.taskExpiry);
      this.task = void 0;
      this.dockIssue = "";
      this.runtime.changed();
      this.taskRoute = this.taskArrival = void 0;
      try {
        if (this.taskKey) {
          sessionStorage.removeItem(this.taskKey);
          sessionStorage.removeItem(this.taskKey + ":activation");
        }
      } catch {
      }
    }
    armTaskExpiry() {
      window.clearTimeout(this.taskExpiry);
      if (this.task) this.taskExpiry = window.setTimeout(() => {
        this.clearTask();
        this.runtime.endHighlight();
        this.runtime.changed();
      }, Math.max(0, this.task.expiresAt - Date.now()));
    }
    startTask(action, requiresScreen) {
      if (this.active || this.destroyed) return;
      this.pendingOffer = { action, requiresScreen };
      this.awaitingExecutionConsent = action.label === "Allow Geo to act";
      this.runtime.changed();
      if (!this.awaitingExecutionConsent) this.acceptOffer();
    }
    answerClarification(clarificationId, choice) {
      var _a, _b;
      if (((_b = (_a = this.task) == null ? void 0 : _a.clarification) == null ? void 0 : _b.id) === clarificationId && this.task.clarification.choices.some((item) => item.id === choice)) {
        return this.updateTask("clarify", void 0, void 0, void 0, { clarificationId, choice });
      }
    }
    retryHighlight() {
      this.dockIssue = "";
      this.runtime.endHighlight(false);
      this.resumeTaskPresentation();
    }
    async updateTask(event, offer, observedAction, operation, clarification) {
      var _a, _b, _c, _d, _e, _f, _h, _i;
      const taskId = (offer == null ? void 0 : offer.actionId) ?? ((_a = this.task) == null ? void 0 : _a.id);
      if (!taskId || this.destroyed || this.runtime.walkthroughActive()) return;
      const stopping = event === "cancel" || event === "pause" || event === "take_control";
      if (stopping) (_b = this.executionRun) == null ? void 0 : _b.abort();
      if (this.taskRequest && !this.taskRequest.signal.aborted) {
        if (stopping) {
          this.queuedTaskEvent = event;
          (_c = this.transition) == null ? void 0 : _c.abort();
          this.runtime.endHighlight(false);
        }
        return;
      }
      (_d = this.transition) == null ? void 0 : _d.abort();
      const controller = new AbortController();
      const url = location.href;
      this.taskRequest = controller;
      this.dockIssue = this.dockTerminal = "";
      window.clearTimeout(this.dockTimer);
      this.runtime.changed();
      this.taskArrival = event === "arrive" ? url : void 0;
      this.runtime.dismissScreenPrompt();
      this.runtime.endHighlight(!["arrive", "continue", "observe", "extend"].includes(event));
      let extend = false;
      let automatic = false;
      try {
        const session = await this.runtime.authenticate();
        if (!session.conversationId) return;
        const identityToken = session.verified ? await ((_f = (_e = this.runtime).identityToken) == null ? void 0 : _f.call(_e)) : void 0;
        const activation = event === "arrive" ? this.targetActivation() : void 0;
        const send = async (revision = ((_g) => (_g = this.task) == null ? void 0 : _g.revision)(), reconcile = false) => {
          const requestId = !reconcile && (observedAction || event === "extend") ? crypto.randomUUID() : void 0;
          const capture = requestId ? await this.screen.capture(requestId, { conversationId: session.conversationId, token: session.token }, controller.signal) : void 0;
          if (requestId && !capture) throw new Error("Screen observation unavailable");
          const response = await this.runtime.request(`/conversations/${encodeURIComponent(session.conversationId)}/task`, "POST", {
            event: reconcile ? "sync" : event,
            taskId,
            ...!reconcile && clarification,
            ...event !== "accept" && { revision },
            ...!reconcile && (offer == null ? void 0 : offer.label) === "Allow Geo to act" && { executionConsent: true },
            ...!reconcile && operation && { operationId: operation.id, ...operation.outcome && { outcome: operation.outcome } },
            ...!reconcile && activation && { activation },
            ...capture && { screen: capture.snapshot, requestId, ...observedAction && { actionId: observedAction } },
            ...identityToken && { identityToken }
          }, controller.signal, false, false, capture == null ? void 0 : capture.anchor);
          return await response.json();
        };
        let state;
        try {
          state = await send();
        } catch (error) {
          if (event === "accept" || !(error instanceof GeoRequestError) || error.code !== "task_revision_changed" || controller.signal.aborted) throw error;
          state = await send((_h = this.task) == null ? void 0 : _h.revision, true);
        }
        if (controller.signal.aborted || url !== location.href || this.destroyed) return;
        if (event === "arrive" && state.refreshRequired) {
          if (((_i = this.task) == null ? void 0 : _i.id) === state.id) this.task = { ...this.task, revision: state.revision };
          state = await send(state.revision);
          if (controller.signal.aborted || url !== location.href || this.destroyed) return;
          if (state.refreshRequired) throw new Error("Task changed during navigation");
        }
        if (state.screen || event === "arrive") this.runtime.syncScreen(state.screen, url, state.screenConsent);
        this.taskRoute = url;
        this.pendingOffer = void 0;
        if (state.status === "completed" || state.status === "cancelled" || state.status === "expired") {
          this.clearTask();
          this.runtime.endHighlight();
          this.showTerminal(state.status === "expired" ? "Guidance expired." : state.status === "completed" ? ["Guidance completed.", state.instruction].filter(Boolean).join(" ") : "Guidance cancelled.", state.status === "expired" ? "blocked" : "completed");
          this.runtime.report(state.instruction || this.dockTerminal);
        } else {
          this.task = state;
          this.armTaskExpiry();
          try {
            if (this.taskKey) sessionStorage.setItem(this.taskKey, JSON.stringify({
              session,
              task: { id: state.id, revision: state.revision, expiresAt: state.expiresAt }
            }));
          } catch {
          }
          extend = state.needsObservation === true && event !== "extend" && this.screen.state === "enabled";
          automatic = state.automatic === true;
          if (!this.queuedTaskEvent && !automatic) this.resumeTaskPresentation();
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          if (offer && error instanceof GeoRequestError && error.code === "screen_unavailable" && this.screen.state === "off") {
            if (this.pendingOffer) this.pendingOffer.requiresScreen = true;
            this.runtime.promptScreenAccess(() => this.acceptOffer());
          } else {
            if (error instanceof GeoRequestError && (error.status === 404 || error.status === 401)) this.clearTask();
            this.dockIssue = "Couldn’t verify the next step.";
            this.runtime.report("Couldn’t continue guidance on this page.");
            if (event === "observe") this.resumeTaskPresentation();
          }
        }
      } finally {
        if (this.taskRequest === controller) {
          this.taskRequest = void 0;
          this.taskArrival = void 0;
          if (!this.destroyed) {
            this.runtime.changed();
            const queued = this.queuedTaskEvent;
            this.queuedTaskEvent = void 0;
            if (queued && this.task) void this.updateTask(queued);
            else if (extend && this.task) void this.updateTask("extend");
            else if (automatic && this.task) void this.executeCurrentStep();
          }
        }
      }
    }
    async executeCurrentStep() {
      var _a, _b, _c, _d;
      const task = this.task;
      if (!(task == null ? void 0 : task.automatic) || this.executionRun || this.screen.state !== "enabled" || this.taskRoute !== location.href) return;
      const controller = this.executionRun = new AbortController();
      const url = location.href;
      const current = () => {
        var _a2;
        return !this.destroyed && !controller.signal.aborted && this.screen.state === "enabled" && ((_a2 = this.task) == null ? void 0 : _a2.id) === task.id && this.task.revision === task.revision && location.href === url;
      };
      const takeover = (event) => {
        if (!event.isTrusted || event.composedPath().includes(this.runtime.host)) return;
        controller.abort();
        void this.updateTask("pause");
      };
      for (const event of ["pointerdown", "keydown", "input"]) {
        document.addEventListener(event, takeover, { capture: true, signal: controller.signal });
      }
      this.runtime.changed();
      let operation;
      let outcome = "unknown";
      try {
        const [adapter, reader, session] = await Promise.all([(_b = (_a = this.runtime).loadExecutionAdapter) == null ? void 0 : _b.call(_a), this.screen.reader(), this.runtime.authenticate()]);
        if (!adapter || !reader || !session.conversationId) throw new Error("Execution unavailable");
        const identityToken = session.verified ? await ((_d = (_c = this.runtime).identityToken) == null ? void 0 : _d.call(_c)) : void 0;
        if (!current()) return;
        const response = await this.runtime.request(`/conversations/${encodeURIComponent(session.conversationId)}/task`, "POST", {
          event: "claim_operation",
          taskId: task.id,
          revision: task.revision,
          ...identityToken && { identityToken }
        }, controller.signal);
        operation = await response.json();
        if (!current()) return;
        outcome = await adapter(operation, reader, controller.signal, current);
        if (outcome === "navigating" && current()) {
          const destination = operation.target.destination;
          await waitForTransition(controller.signal, () => location.pathname === destination, 3500);
          if (current()) outcome = "unknown";
        }
      } catch {
      } finally {
        const valid = current();
        controller.abort();
        if (this.executionRun === controller) this.executionRun = void 0;
        if (valid) {
          if (operation && outcome === "observed") void this.updateTask("observe", void 0, operation.highlightActionId, { id: operation.id });
          else if (operation) void this.updateTask(
            "operation_result",
            void 0,
            void 0,
            { id: operation.id, outcome: outcome === "local" ? "verified" : "unknown" }
          );
          else {
            this.dockIssue = "Geo could not authorize the interaction.";
            void this.updateTask("pause");
          }
        }
        this.runtime.changed();
      }
    }
    resumeTaskPresentation() {
      var _a, _b, _c;
      if (!((_a = this.task) == null ? void 0 : _a.automatic) && !((_b = this.task) == null ? void 0 : _b.clarification) && !this.runtime.highlightBusy() && this.taskRoute === location.href && this.screen.state === "enabled" && ((_c = this.task) == null ? void 0 : _c.status) === "guiding" && this.task.highlight) {
        void this.runtime.highlight(this.task.highlight, this.task.instruction);
      }
    }
    targetClicked(actionId, element, event, policy, reader) {
      var _a, _b;
      if (((_a = policy.transition) == null ? void 0 : _a.expectedValue) !== void 0) return;
      if (policy.canFollowClick) this.rememberTargetClick(actionId, element, event);
      else if (!this.transition && this.task && this.screen.state === "enabled") {
        const revision = this.task.revision, url = location.href;
        const watch = this.transition = new AbortController();
        this.runtime.changed();
        const check = reader == null ? void 0 : reader.matchesTransition;
        const candidates = check && ((_b = policy.transitionCandidates) == null ? void 0 : _b.filter((target) => !check({ target }, watch.signal)));
        const condition = check && (policy.transition ? () => check(policy.transition, watch.signal) : (candidates == null ? void 0 : candidates.length) ? () => candidates.some((target) => check({ target }, watch.signal)) : void 0);
        void waitForTransition(watch.signal, condition).then((ready) => {
          var _a2;
          if (this.transition === watch) this.transition = void 0;
          if (watch.signal.aborted || ((_a2 = this.task) == null ? void 0 : _a2.revision) !== revision || this.screen.state !== "enabled" || url !== location.href) return;
          if (ready) void this.updateTask("observe", void 0, actionId);
          else {
            this.dockIssue = "Couldn’t verify the change. Try the highlighted control again.";
            this.runtime.changed();
            this.runtime.report(this.dockIssue);
          }
        });
      }
    }
    targetValueChanged(actionId, policy, reader) {
      var _a;
      if (this.taskRequest || !this.task || this.screen.state !== "enabled" || ((_a = policy.transition) == null ? void 0 : _a.expectedValue) === void 0 || !(reader == null ? void 0 : reader.matchesTransition)) return;
      const signal = new AbortController().signal;
      if (reader.matchesTransition(policy.transition, signal)) void this.updateTask("observe", void 0, actionId);
    }
  }
  const revoked = () => new DOMException("Screen access ended", "AbortError");
  class ScreenAccess {
    constructor(base, onChange, loadReader) {
      this.base = base;
      this.onChange = onChange;
      this.loadReader = loadReader;
      this.pending = new AbortController();
    }
    get state() {
      var _a;
      if (((_a = this.grant) == null ? void 0 : _a.url) === location.href && this.grant.expiresAt > Date.now()) return "enabled";
      return this.available ? "off" : "unavailable";
    }
    get siteConsent() {
      const grant = this.siteGrant;
      return grant && grant.expiresAt > Date.now() ? { consent: grant.consent, expiresAt: grant.expiresAt } : void 0;
    }
    get withdrawnConsent() {
      return this.withdrawn;
    }
    rememberWithdrawal(consent) {
      this.withdrawn = consent;
    }
    invalidatePage() {
      this.grant = void 0;
      this.pending.abort(revoked());
      this.pending = new AbortController();
    }
    armExpiry() {
      clearTimeout(this.expiration);
      const grant = this.siteGrant ?? this.grant;
      if (grant) this.expiration = setTimeout(() => this.clear(), Math.max(0, grant.expiresAt - Date.now()));
    }
    update(availability, url, consent, credential) {
      var _a, _b, _c, _d;
      if (url !== location.href) return;
      if (((_a = this.available) == null ? void 0 : _a.revision) !== (availability == null ? void 0 : availability.revision) || this.grant && this.grant.url !== url) this.invalidatePage();
      this.available = availability;
      if (consent !== void 0) {
        if ((consent == null ? void 0 : consent.consent) !== ((_b = this.siteGrant) == null ? void 0 : _b.consent)) this.invalidatePage();
        const anchor = availability ? location.origin + availability.page.replace(/:[a-zA-Z]+/g, "item") : ((_c = this.siteGrant) == null ? void 0 : _c.anchor) ?? location.origin + location.pathname;
        if (consent && credential && consent.consent === this.withdrawn) {
          void this.request(credential, anchor, "DELETE", { consent: consent.consent }).catch(() => {
          });
        }
        this.siteGrant = consent && credential && consent.consent !== this.withdrawn && consent.expiresAt > Date.now() ? { ...credential, ...consent, anchor } : void 0;
      } else if (credential && ((_d = this.siteGrant) == null ? void 0 : _d.conversationId) === credential.conversationId) {
        this.siteGrant = { ...this.siteGrant, ...credential };
      }
      if (this.siteGrant && this.siteConsent && availability) {
        const anchor = location.origin + availability.page.replace(/:[a-zA-Z]+/g, "item");
        this.siteGrant.anchor = anchor;
        if (!this.grant || this.grant.consent !== this.siteGrant.consent || this.grant.token !== this.siteGrant.token) {
          this.invalidatePage();
          this.grant = { ...this.siteGrant, url };
        }
      }
      this.armExpiry();
      this.onChange();
    }
    async request(credential, anchor, method, body, ticket = false, signal, actionPath) {
      const suffix = ticket ? "/ticket" : "";
      return fetch(`${this.base}/conversations/${encodeURIComponent(credential.conversationId)}${actionPath ?? "/screen-access" + suffix}?${new URLSearchParams({ url: anchor })}`, {
        method,
        credentials: "omit",
        headers: { Authorization: `Bearer ${credential.token}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal,
        keepalive: method === "DELETE",
        referrerPolicy: "no-referrer"
      });
    }
    async enable(credential, url) {
      var _a;
      if (!this.available || url !== location.href || this.state === "enabled") return;
      const { page, revision } = this.available;
      const anchor = location.origin + page.replace(/:[a-zA-Z]+/g, "item");
      const pending = this.pending;
      const response = await this.request(credential, anchor, "POST", { revision, scope: "site" }, false, AbortSignal.timeout(5e3));
      if (!response.ok) throw new Error("Screen access is unavailable");
      const grant = await response.json();
      if (pending.signal.aborted || url !== location.href || revision !== ((_a = this.available) == null ? void 0 : _a.revision)) {
        void this.request(credential, anchor, "DELETE", { consent: grant.consent }).catch(() => {
        });
        return;
      }
      this.siteGrant = { ...credential, ...grant, anchor };
      this.withdrawn = void 0;
      this.grant = { ...this.siteGrant, url };
      this.armExpiry();
      this.onChange();
    }
    clear(forget = false, preserveSiteConsent = false) {
      const grant = this.siteGrant ?? this.grant;
      const revoke = !preserveSiteConsent || !this.siteGrant;
      this.invalidatePage();
      if (forget) this.available = void 0;
      if (revoke) {
        this.siteGrant = void 0;
        if (grant) {
          this.withdrawn = grant.consent;
          void this.request(grant, grant.anchor, "DELETE", { consent: grant.consent }).catch(() => {
          });
        }
      }
      this.armExpiry();
      this.onChange();
    }
    async authorizeHighlight(actionId, identityToken, signal) {
      var _a;
      const grant = this.grant;
      if (!grant || this.state !== "enabled") return;
      const deadline = AbortSignal.any([signal, this.pending.signal, AbortSignal.timeout(5e3)]);
      const authorize = () => this.request(grant, grant.anchor, "POST", {
        actionId,
        consent: grant.consent,
        identityToken: identityToken ?? void 0
      }, false, deadline, "/highlight");
      let response = await authorize();
      if (response.status >= 500 && !deadline.aborted && this.grant === grant) response = await authorize();
      if (!response.ok || signal.aborted || this.grant !== grant || this.state !== "enabled") return;
      const policy = await response.json();
      if (policy.revision === ((_a = this.available) == null ? void 0 : _a.revision) && policy.page === this.available.page && policy.expiresAt > Date.now()) return policy;
    }
    async confirmLocation(task, actionId, identityToken, signal) {
      const grant = this.grant;
      if (!grant || this.state !== "enabled" || signal.aborted) return;
      try {
        await this.request(grant, grant.anchor, "POST", {
          event: "located",
          taskId: task.id,
          revision: task.revision,
          actionId,
          identityToken: identityToken ?? void 0
        }, false, AbortSignal.any([signal, this.pending.signal, AbortSignal.timeout(5e3)]), "/task");
      } catch {
      }
    }
    reader() {
      return this.loadReader ? this.loadReader() : loadSdkBundle(sdkBundleUrl("interface"), () => window.__movcuesInterfaceReader__, "interface reader", { timeoutMs: 4e3 });
    }
    dispose(revoke) {
      this.clear(true, !revoke);
      clearTimeout(this.expiration);
      this.siteGrant = void 0;
    }
    async capture(requestId, credential, sendSignal, question) {
      const grant = this.grant;
      if (!grant) return;
      if (this.state !== "enabled" || grant.token !== credential.token || grant.conversationId !== credential.conversationId) {
        this.clear(false, true);
        return;
      }
      const signal = AbortSignal.any([this.pending.signal, sendSignal, AbortSignal.timeout(6e3)]);
      try {
        const response = await this.request(grant, grant.anchor, "POST", { consent: grant.consent, requestId, ...question && { question } }, true, signal);
        if (!response.ok) {
          if (this.grant === grant) this.clear(response.status !== 429, true);
          return;
        }
        const data = await response.json();
        const reader = await this.reader();
        if (signal.aborted || this.grant !== grant || grant.url !== location.href || !reader) return;
        const start = performance.now();
        const snapshot = reader.capture(data.policy, signal);
        try {
          performance.measure("movcues:interface:capture", { start, end: performance.now() });
        } catch {
        }
        return snapshot ? { snapshot: { ...snapshot, ticket: data.ticket }, anchor: grant.anchor } : void 0;
      } catch {
      }
    }
  }
  function completedActions(value) {
    if (!Array.isArray(value)) return [];
    return value.slice(0, 4).flatMap((action) => {
      if (!action || typeof action !== "object" || Object.keys(action).length !== 4 || typeof action.actionId !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(action.actionId) || !Number.isSafeInteger(action.expiresAt) || action.expiresAt <= 0) return [];
      const base = { actionId: action.actionId, expiresAt: action.expiresAt };
      if (action.type === "start_guide" && action.label === "Guide me") return [{ ...base, type: "start_guide", label: "Guide me" }];
      if (action.type === "highlight_element" && action.label === "Show me where") return [{ ...base, type: "highlight_element", label: "Show me where" }];
      if (action.type === "start_task" && (action.label === "Guide me through this" || action.label === "Allow Geo to act")) return [{ ...base, type: "start_task", label: action.label }];
      return [];
    }).slice(0, 1);
  }
  const themePaint = /^(?:background(?:-color|-image|-position|-size|-repeat)?|color|border(?:-(?:top|bottom|left|right|color|width|style|radius))?|border-(?:top|bottom)-(?:left|right)-radius|box-shadow|text-shadow|outline(?:-color|-width|-style|-offset)?|accent-color|backdrop-filter)$/;
  const themeType = /^(?:font(?:-family|-size|-weight|-style)?|line-height|letter-spacing|text-(?:align|transform|decoration|wrap|underline-offset)|white-space|overflow-wrap)$/;
  const themeLayout = /^(?:display|box-sizing|gap|row-gap|column-gap|padding(?:-(?:inline|block|left|right|top|bottom))?|margin(?:-(?:inline|block|left|right|top|bottom))?|grid-template-(?:columns|rows|areas)|grid-(?:column|row|area|auto-columns|auto-rows)|(?:align|justify|place)-(?:items|content|self)|flex(?:-direction|-wrap|-grow|-shrink|-basis)?|min-(?:width|height)|max-width|width|aspect-ratio)$/;
  function themeCssIsSafe(input) {
    const stripped = input.replace(/\/\*[\s\S]*?\*\//g, " ");
    if (input.length > 5e3 || /[\\<@]|\/\*|!\s*important|(?:url|image(?:-set)?|src|attr|element|paint|expression)\s*\(/i.test(stripped.replace(/@media\s*(?=\()/g, ""))) return false;
    const media = /@media\s*\(\s*(?:(?:min|max)-width:\s*\d{2,4}px|prefers-reduced-motion:\s*reduce)\s*\)\s*\{/g;
    const css = stripped.replace(media, "\n");
    if (css.includes("@")) return false;
    const rule = /([^{}]+)\{([^{}]*)\}/g;
    if (css.replace(rule, "").replace(/}/g, "").trim()) return false;
    let count = 0;
    let match;
    while ((match = rule.exec(css)) !== null) {
      const [, selectors, body] = match;
      const selectorList = selectors.trim().split(",");
      if (selectorList.some((selector) => !/^\.movcues-widget(?=$|[\s.:[>])(?:[\w\s.:[\]="'>-]|::(?:before|after))*$/.test(selector.trim()) || /:(?:host|has|not|is|where|slotted|part|visited)\b/i.test(selector))) return false;
      for (const declaration of body.split(";")) {
        if (!declaration.trim()) continue;
        const match2 = /^\s*([a-z-]+)\s*:\s*([^;]+?)\s*$/.exec(declaration);
        if (!match2 || ++count > 100) return false;
        const [, property, value] = match2;
        if (/[!{}@]|\b(?:inherit|initial|unset|revert(?:-layer)?)\b/i.test(value)) return false;
        if (property === "content" && selectorList.every((selector) => /::(?:before|after)\s*$/.test(selector)) && /^(?:""|'')$/.test(value)) continue;
        if (property === "position" && value === "relative") continue;
        if (property === "height" && /^\d{1,3}px$/.test(value) && parseFloat(value) > 0 && parseFloat(value) <= 240 && selectorList.every((value2) => /::(?:before|after)\s*$/.test(value2))) continue;
        if (!themePaint.test(property) && !themeType.test(property) && !themeLayout.test(property)) return false;
        if (property === "display" && !/^(?:block|inline-block|inline|flex|inline-flex|grid|inline-grid)$/.test(value)) return false;
        if (property === "font-size" && (value.match(/\d+(?:\.\d+)?px/g) ?? []).some((size) => parseFloat(size) < 10)) return false;
        if (/^(?:font|line-height|flex)/.test(property) && /\b(?:0(?:[a-z%]+)?|reverse)\b/i.test(value)) return false;
        if (themeLayout.test(property) && (/(?:^|[^\w-])-\d|\b(?:calc|clamp|var)\s*\(|\d(?:vw|vh|dvh|svh|lvh)\b/i.test(value) || (value.match(/\d+(?:\.\d+)?/g) ?? []).some((number) => Number(number) > 960))) return false;
      }
    }
    return count > 0;
  }
  const controlNames = {
    primaryButton: "primary",
    secondaryButton: "secondary",
    input: "input",
    selection: "selection",
    progress: "progress",
    closeButton: "close",
    checklistItem: "checklist-item",
    navigation: "navigation",
    validation: "validation"
  };
  const glassFinish = "linear-gradient(153deg, color-mix(in srgb, white 24%, var(--movcues-bg)), transparent 58%), linear-gradient(0deg, color-mix(in srgb, #94bcff 35%, var(--movcues-bg)), transparent 80%)";
  function setVariable(element, name, value, unit = "") {
    if (value !== void 0) element.style.setProperty(`--movcues-${name}`, `${value}${unit}`);
  }
  function applyThemeStyles(element, design, checklist = false) {
    var _a;
    const { background, foreground, primary, spacing, siteTheme } = design.theme;
    setVariable(element, "bg", background);
    setVariable(element, "fg", foreground);
    setVariable(element, "primary", primary);
    setVariable(element, "theme-spacing", spacing, "px");
    if ((siteTheme == null ? void 0 : siteTheme.version) === 2 && siteTheme.surfaceFinish === "glass") {
      element.dataset.movcuesSurfaceFinish = "glass";
      setVariable(element, "surface-finish", glassFinish);
    } else if (element.dataset.movcuesSurfaceFinish) {
      delete element.dataset.movcuesSurfaceFinish;
      element.style.removeProperty("--movcues-surface-finish");
    }
    if (!siteTheme) return;
    const { colors, typography, radii, shadows } = siteTheme;
    setVariable(element, "surface", colors.surface);
    setVariable(element, "muted", colors.mutedText);
    setVariable(element, "border", colors.border);
    setVariable(element, "primary-fg", colors.primaryForeground);
    setVariable(element, "font-body", typography.bodyFontFamily);
    setVariable(element, "font-heading", typography.headingFontFamily);
    setVariable(element, "theme-radius", radii.lg, "px");
    setVariable(element, "button-radius", radii.md, "px");
    const { x, y, blur, spread, color } = shadows.md;
    setVariable(element, "theme-shadow", `${x}px ${y}px ${blur}px ${spread}px ${color}`);
    if (!checklist || siteTheme.version === 2) {
      setVariable(element, "font-body-size", typography.bodyFontSize, "px");
      setVariable(element, "font-heading-size", typography.headingFontSize, "px");
      setVariable(element, "font-body-weight", typography.bodyFontWeight);
      setVariable(element, "font-heading-weight", typography.headingFontWeight);
      setVariable(element, "font-body-line-height", typography.bodyLineHeight);
      setVariable(element, "font-heading-line-height", typography.headingLineHeight);
    }
    if (siteTheme.version !== 2) return;
    element.dataset.movcuesTheme = "2";
    setVariable(element, "survey-body-size", typography.bodyFontSize, "px");
    if (siteTheme.motion === "off") element.dataset.movcuesMotion = "off";
    setVariable(element, "focus", siteTheme.focusColor ?? colors.primary);
    if (siteTheme.width !== void 0) {
      element.dataset.movcuesThemedWidth = "";
      setVariable(element, "theme-width", siteTheme.width, "px");
    }
    for (const control of Object.keys(controlNames)) {
      const settings = (_a = siteTheme.shared) == null ? void 0 : _a[control];
      if (!settings) continue;
      const name = controlNames[control];
      setVariable(element, `${name}-radius`, settings.radius, "px");
      setVariable(element, `${name}-height`, settings.minHeight, "px");
      setVariable(element, `${name}-bg`, settings.background);
      setVariable(element, name === "primary" ? "primary-fg" : `${name}-fg`, settings.foreground);
    }
  }
  function mountThemePresentation(surface, root, presentation, authoredSource = false) {
    if ((presentation == null ? void 0 : presentation.version) !== 1 || presentation.html !== void 0 || typeof presentation.css !== "string" || !themeCssIsSafe(presentation.css)) return;
    surface.classList.add("movcues-widget");
    const style = document.createElement("style");
    style.textContent = `${authoredSource ? `@layer movcues-presentation{${presentation.css}}` : presentation.css}
.movcues-widget[hidden],.movcues-widget [hidden]{display:none!important}`;
    root.append(style);
  }
  function isGuideDefinition(value) {
    return "steps" in value;
  }
  function localEntry(path, origin) {
    if (typeof path !== "string" || !/^\/(?!\/)/.test(path) || /[\\\u0000-\u0020\u007f]/.test(path) || path.length > 1e3) return null;
    try {
      const url = new URL(path, origin);
      return url.origin === origin && !url.username && !url.password && !url.search && (!url.hash || url.hash.startsWith("#/") && !url.hash.includes("?")) ? url : null;
    } catch {
      return null;
    }
  }
  function canRestoreGuidance(value) {
    if (!value.entry) return true;
    const destination = value.navigationApproved && localEntry(value.entry, location.origin);
    return Boolean(destination && destination.pathname + destination.hash === location.pathname + location.hash.split("?")[0]);
  }
  const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
  class GuidanceError extends Error {
    constructor(code, status) {
      super(code);
      this.code = code;
      this.status = status;
    }
  }
  class GeoGuidance {
    constructor(apiBase, siteId, runtime2) {
      this.apiBase = apiBase;
      this.siteId = siteId;
      this.runtime = runtime2;
      this.current = null;
      this.snapshot = { state: "idle" };
      this.mounting = null;
      this.pending = false;
      this.sequenceQueue = Promise.resolve();
      this.restoreFingerprint = "";
      this.owner = "";
      this.replacePending = false;
      this.acceptedAction = null;
      this.owner = runtime2.owner();
    }
    storageKey() {
      return `movcues:geo-guidance:${this.owner}`;
    }
    store() {
      try {
        if (this.current) sessionStorage.setItem(this.storageKey(), JSON.stringify(this.current));
        else sessionStorage.removeItem(this.storageKey());
      } catch {
      }
    }
    status() {
      return this.snapshot;
    }
    hasSession() {
      return !!this.current;
    }
    visitor(widgetId) {
      const session = this.current;
      return (session == null ? void 0 : session.widgetId) === widgetId && session.expiresAt > Date.now() ? { token: session.token, verified: session.verified } : void 0;
    }
    setStatus(snapshot) {
      this.snapshot = snapshot;
      this.runtime.notify(snapshot);
    }
    retain(value, persist) {
      this.current = value;
      if (persist) this.store();
      clearTimeout(this.expiry);
      this.expiry = setTimeout(() => {
        if (this.current === value) this.end("expired");
      }, Math.max(0, value.expiresAt - Date.now()));
    }
    async request(widget, path, token, body, keepalive = false) {
      const base = `${this.apiBase.replace(/\/$/, "")}/public/sites/${encodeURIComponent(this.siteId)}/geo-agent/${encodeURIComponent(widget)}`;
      const response = await fetch(`${base}${path}?${new URLSearchParams({ url: location.href })}`, {
        method: "POST",
        credentials: "omit",
        keepalive,
        signal: AbortSignal.timeout(8e3),
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify(body)
      });
      if (response.status === 204) return {};
      const content = await response.json();
      if (!response.ok) throw new GuidanceError(typeof content.error === "string" ? content.error : "request_failed", response.status);
      return content;
    }
    path(session, suffix) {
      return `/conversations/${encodeURIComponent(session.conversationId)}/guidance/${encodeURIComponent(session.id)}/${suffix}`;
    }
    async start(delivery, input) {
      var _a, _b, _c, _d;
      if (!((_a = delivery.configuration.guidance) == null ? void 0 : _a.enabled) || !uuid.test(input.actionId)) return "unavailable";
      if (this.pending || this.current) return "busy";
      const blocker = this.runtime.blocker();
      if (blocker === "experience") return "busy";
      if (blocker === "guide" && !input.replace) return "conflict";
      const owner = this.runtime.owner();
      if (((_b = this.acceptedAction) == null ? void 0 : _b.actionId) !== input.actionId) this.acceptedAction = { actionId: input.actionId, instanceId: crypto.randomUUID() };
      const { instanceId } = this.acceptedAction;
      this.pending = true;
      try {
        const identityToken = input.verified ? await ((_d = (_c = this.runtime).identity) == null ? void 0 : _d.call(_c)) : void 0;
        if (input.verified && !identityToken) return "unavailable";
        const data = await this.request(delivery.id, `/conversations/${encodeURIComponent(input.conversationId)}/guidance`, input.token, {
          actionId: input.actionId,
          instanceId,
          ...identityToken ? { identityToken } : {}
        });
        if (owner !== this.runtime.owner()) return "unavailable";
        const entry = data.entry;
        if (typeof data.guidanceId !== "string" || !uuid.test(data.guidanceId) || typeof data.expiresAt !== "number" || !Number.isFinite(data.expiresAt) || data.expiresAt <= Date.now() || data.expiresAt > Date.now() + 31 * 6e4) return "unavailable";
        const session = {
          widgetId: delivery.id,
          conversationId: input.conversationId,
          id: data.guidanceId,
          instanceId,
          token: input.token,
          verified: input.verified,
          expiresAt: data.expiresAt,
          sequence: 0
        };
        if ((entry == null ? void 0 : entry.mode) === "navigate") {
          const destination = localEntry(entry.path, location.origin);
          if (!destination) return "no_entry";
          this.replacePending = input.replace;
          this.retain({ ...session, entry: destination.pathname + destination.hash }, false);
          this.setStatus({ state: "navigate", path: destination.pathname + destination.hash });
          return "navigate";
        }
        if ((entry == null ? void 0 : entry.mode) !== "here") return "no_entry";
        this.retain(session, true);
        return await this.mountSession(session, false, input.replace) ? "starting" : "retry";
      } catch (error) {
        if (owner !== this.runtime.owner()) return "unavailable";
        if (error instanceof GuidanceError) {
          if (error.status === 410) return "expired";
          if (error.code === "guidance_already_active") return "busy";
          if (error.code === "guidance_entry_unavailable") return "no_entry";
          if (error.status < 500 && error.status !== 429) return "unavailable";
        }
        return "retry";
      } finally {
        this.pending = false;
      }
    }
    async navigate() {
      const value = this.current;
      const destination = localEntry(value == null ? void 0 : value.entry, location.origin);
      const blocker = this.runtime.blocker();
      if (!value || !destination || blocker === "experience" || blocker === "guide" && !this.replacePending) return;
      value.navigationApproved = true;
      this.store();
      if (this.runtime.navigate) {
        const navigated = await Promise.resolve().then(() => this.runtime.navigate(destination.href)).catch(() => false);
        if (!navigated && this.current === value && value.entry) {
          value.navigationApproved = false;
          this.store();
          this.setStatus({ state: "navigate", path: value.entry });
        }
        return;
      }
      location.assign(destination.href);
    }
    async acquire(id) {
      if (!navigator.locks) return true;
      return new Promise((resolve) => {
        void navigator.locks.request(`movcues:guide:${this.siteId}:${id}`, { ifAvailable: true }, (lock) => {
          if (!lock) {
            resolve(false);
            return;
          }
          return new Promise((release) => {
            this.releaseLock = release;
            resolve(true);
          });
        }).catch(() => resolve(false));
      });
    }
    async mountSession(value, restore, replace = false) {
      var _a, _b, _c;
      const route = location.href;
      if (this.current !== value) return false;
      if (!await this.acquire(value.id)) {
        this.end("failed", "unavailable");
        return false;
      }
      if (this.current !== value) {
        (_a = this.releaseLock) == null ? void 0 : _a.call(this);
        return false;
      }
      this.setStatus({ state: "starting" });
      try {
        const identityToken = restore && value.verified ? await ((_c = (_b = this.runtime).identity) == null ? void 0 : _c.call(_b)) : void 0;
        if (restore && value.verified && !identityToken) {
          this.end("failed", "unavailable");
          return false;
        }
        if (this.current !== value || route !== location.href) return false;
        const data = await this.request(value.widgetId, this.path(value, "claim"), value.token, {
          instanceId: value.instanceId,
          operation: restore ? "restore" : "launch",
          ...identityToken ? { identityToken } : {}
        });
        if (this.current !== value || route !== location.href) {
          if (this.current === value) this.restoreFingerprint = "";
          return false;
        }
        if (data.state === "unavailable" || !data.experience || !isGuideDefinition(data.experience.definition)) {
          this.end("failed", "unavailable");
          return false;
        }
        delete value.entry;
        delete value.navigationApproved;
        if (typeof data.sequence === "number") value.sequence = Math.max(value.sequence, data.sequence);
        this.store();
        if (!await this.runtime.mount(data.experience, value.id, data.stepId, replace)) {
          if (this.current === value) {
            this.report("failed", data.stepId, void 0, void 0, "runtime");
            this.end("failed", "runtime");
          }
          return false;
        }
        return true;
      } catch (error) {
        if (this.current === value && route === location.href) {
          if (error instanceof GuidanceError && error.status === 410) this.end("expired");
          else this.end("failed", error instanceof GuidanceError && error.status < 500 ? "unavailable" : "runtime");
        }
        return false;
      }
    }
    restore() {
      const fingerprint = location.href;
      if (this.mounting) return this.restoreFingerprint === fingerprint ? this.mounting : this.mounting.then(() => location.href === fingerprint ? this.restore() : void 0);
      if (this.restoreFingerprint === fingerprint) return Promise.resolve();
      this.restoreFingerprint = fingerprint;
      let value = this.current;
      if (!value) {
        try {
          value = JSON.parse(sessionStorage.getItem(this.storageKey()) ?? "null");
        } catch {
          return Promise.resolve();
        }
        if (!value) return Promise.resolve();
        if (!uuid.test(value.id) || !uuid.test(value.instanceId) || !uuid.test(value.conversationId) || typeof value.widgetId !== "string" || typeof value.token !== "string" || value.token.length > 5e3 || !Number.isFinite(value.sequence) || !Number.isFinite(value.expiresAt) || value.expiresAt <= Date.now()) {
          this.store();
          return Promise.resolve();
        }
      } else if (!value.entry) return Promise.resolve();
      if (!canRestoreGuidance(value)) return Promise.resolve();
      this.retain(value, true);
      this.mounting = this.mountSession(value, true, this.replacePending).then(() => {
      }).finally(() => {
        this.mounting = null;
      });
      return this.mounting;
    }
    async check() {
      if (!this.current || this.current.entry || this.pending || this.mounting) return false;
      const value = this.current;
      const route = location.href;
      try {
        const data = await this.request(value.widgetId, this.path(value, "claim"), value.token, { instanceId: value.instanceId, operation: "check" });
        if (value !== this.current || location.href !== route) return false;
        if (data.state !== "unavailable") return true;
        this.end("failed", "unavailable");
      } catch (error) {
        if (value !== this.current || location.href !== route) return false;
        if (error instanceof GuidanceError && error.status === 410) this.end("expired");
        else this.end("failed", error instanceof GuidanceError && error.status < 500 ? "unavailable" : "runtime");
      }
      return false;
    }
    report(type, stepId, step, total, failure) {
      const value = this.current;
      if (!value) return;
      const state = type === "visible" ? "started" : type === "advanced" ? "waiting" : type;
      if ((type === "visible" || type === "waiting") && state === this.snapshot.state && step === this.snapshot.step) return;
      const body = { instanceId: value.instanceId, sequence: ++value.sequence, type, stepId, failure };
      if (!value.entry) this.store();
      if (type !== "completed") this.setStatus({ state, step, total, failure });
      this.sequenceQueue = this.sequenceQueue.then(async () => {
        const send = () => this.request(value.widgetId, this.path(value, "events"), value.token, body, true);
        const result = await send().catch((error) => {
          if (error instanceof GuidanceError && error.status < 500) throw error;
          return send();
        });
        if (this.current !== value) return;
        if (result.state === "failed" || result.state === "expired") this.end(result.state, "unavailable");
        else if (type === "completed") this.end(result.state === "completed" ? "completed" : "failed");
      }).catch((error) => {
        if (this.current !== value) return;
        if (error instanceof GuidanceError && [401, 403, 404, 410].includes(error.status)) {
          this.end(error.status === 410 ? "expired" : "failed", "unavailable");
        } else if (type === "completed") this.end("failed", "runtime");
      });
      if (type === "cancelled" || type === "failed") this.end(state, failure);
    }
    cancel() {
      this.report("cancelled");
    }
    end(state, failure) {
      var _a;
      const value = this.current;
      this.current = null;
      this.replacePending = false;
      this.store();
      clearTimeout(this.expiry);
      (_a = this.releaseLock) == null ? void 0 : _a.call(this);
      this.releaseLock = void 0;
      if (value) this.runtime.stop(value.id);
      if (this.snapshot.state !== state || this.snapshot.failure !== failure) this.setStatus({ state, failure });
    }
    reset() {
      const value = this.current;
      if (value) void this.request(
        value.widgetId,
        `/conversations/${encodeURIComponent(value.conversationId)}/guidance/revoke`,
        value.token,
        {},
        true
      ).catch(() => {
      });
      this.cancel();
      this.store();
      this.owner = this.runtime.owner();
      this.restoreFingerprint = "";
      this.acceptedAction = null;
      this.setStatus({ state: "idle" });
    }
    destroy() {
      var _a;
      clearTimeout(this.expiry);
      this.current = null;
      (_a = this.releaseLock) == null ? void 0 : _a.call(this);
      this.releaseLock = void 0;
    }
  }
  function createGeoGuidance(apiBase, siteId, runtime2) {
    return new GeoGuidance(apiBase, siteId, runtime2);
  }
  const styles = `
${taskDockCss}

:host{all:initial;position:fixed;bottom:max(16px,env(safe-area-inset-bottom));right:16px;display:grid;justify-items:end;pointer-events:none;z-index:2147481000;color-scheme:light;font:14px/1.45 system-ui,sans-serif;--bg:#fff;--ink:#18181b;--muted:#55555f;--border:#e4e4e7;--surface:#f4f4f5;color:var(--ink)}
:host([data-movcues-themed]){--bg:var(--movcues-bg);--ink:var(--movcues-fg);--muted:var(--movcues-muted);--border:var(--movcues-border);--surface:var(--movcues-surface);font:var(--movcues-font-body-weight) var(--movcues-font-body-size)/var(--movcues-font-body-line-height) var(--movcues-font-body)}
:host([data-side="bottom-left"]){right:auto;left:16px;justify-items:start}
:host([data-theme="dark"]){color-scheme:dark;--bg:#171c28;--ink:#f2f5ff;--muted:#b2bdd1;--border:#404a5b;--surface:#272f40}
@media(prefers-color-scheme:dark){:host([data-theme="system"]){color-scheme:dark;--bg:#171c28;--ink:#f2f5ff;--muted:#b2bdd1;--border:#404a5b;--surface:#272f40}}
:host([data-movcues-themed]) :where(section){width:min(var(--movcues-theme-width,344px),calc(100vw - 32px))}
:host([data-movcues-surface-finish="glass"]) section{background-image:var(--movcues-surface-finish)}
:host([data-movcues-themed]) h2{font-family:var(--movcues-font-heading);font-size:var(--movcues-font-heading-size);font-weight:var(--movcues-font-heading-weight);line-height:var(--movcues-font-heading-line-height)}
*{box-sizing:border-box}
[hidden]:not(section){display:none!important}
button,input{font:inherit}
button{cursor:pointer;border:1px solid var(--border);border-radius:var(--movcues-secondary-radius,var(--movcues-button-radius,8px));background:var(--movcues-secondary-bg,var(--bg));color:var(--movcues-secondary-fg,var(--ink));min-height:var(--movcues-secondary-height,32px);padding:5px 10px;overflow-wrap:anywhere}
button:focus-visible,input:focus-visible,a:focus-visible{outline:2px solid var(--movcues-focus,var(--brand));outline-offset:3px}
button:disabled{cursor:default;opacity:.55}
a{color:inherit}
img{object-fit:cover;border-radius:50%}
svg{display:block;flex:none}
.launcher,section{grid-area:1/1;align-self:end;pointer-events:auto}
.launcher{display:flex;align-items:center;justify-content:center;gap:8px;min-width:52px;min-height:52px;max-width:min(344px,calc(100vw - 32px));padding:10px 14px;border-radius:12px;background:var(--brand);color:var(--on-brand);border:none;box-shadow:0 4px 14px #11182730;font-weight:600;text-align:start}
.launcher[aria-expanded="true"]{opacity:0;visibility:hidden;transform:translateY(6px) scale(.96);pointer-events:none}
section{position:relative;width:min(344px,calc(100vw - 32px));height:min(432px,calc(100vh - 32px));height:min(432px,calc(100dvh - 16px - max(16px,env(safe-area-inset-bottom))));display:grid;grid-template-rows:auto minmax(0,1fr) auto auto;overflow:visible;background:var(--bg);border:1px solid var(--border);border-radius:var(--movcues-theme-radius,12px);box-shadow:var(--movcues-theme-shadow,0 12px 34px #11182724);transform-origin:bottom right}
:host([data-side="bottom-left"]) section{transform-origin:bottom left}
section[hidden]{display:none;opacity:0;transform:translateY(8px) scale(.98);pointer-events:none}
section[hidden]:not(.preview){transition:none}
header{display:flex;align-items:center;gap:6px;padding:12px 12px 12px 16px}
h2{margin:0;min-width:0;flex:1;font-size:18px;font-weight:600;overflow-wrap:anywhere}
.header-controls{position:absolute;top:-12px;right:-8px;display:flex;align-items:center;padding:2px;border:1px solid var(--border);border-radius:999px;background:var(--bg);box-shadow:0 2px 8px #1118270d}
.header-controls .icon-button{width:28px;min-height:28px;border-radius:50%}
.header-controls .screen-access[aria-pressed="true"]{color:var(--movcues-primary-bg,var(--brand));box-shadow:none}
@media(hover:hover){.header-controls{opacity:0;pointer-events:none}section:hover .header-controls,.header-controls:focus-within{opacity:1;pointer-events:auto}}
.icon-button{display:grid;place-items:center;flex:none;width:36px;min-height:36px;padding:0;border:0;border-radius:10px;background:transparent;color:var(--muted)}
.icon-button:enabled:hover,.suggestions button:enabled:hover{background:var(--surface)}
.messages{overflow:auto;overscroll-behavior:contain;scrollbar-width:none;padding:var(--movcues-theme-spacing,16px);display:flex;flex-direction:column;gap:14px}
.messages::-webkit-scrollbar{display:none}
.messages p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}
.suggestions{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 0}
.suggestions button{font-size:12px;text-align:start;max-width:100%}
.question{align-self:flex-end;max-width:88%;padding:8px 10px;border-radius:10px;background:var(--surface)}
.response{align-self:flex-start;max-width:100%;font-size:1em;line-height:1.55}
[data-current-response]:empty::before{content:"";display:block;width:24px;height:14px;background:radial-gradient(circle closest-side,currentColor 94%,transparent) left center/6px 6px repeat-x;opacity:.45}
.sources{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px;font-size:12px;color:var(--muted)}
.sources a,.sources span{border-radius:4px;border:1px solid var(--border);padding:2px 5px;max-width:100%;overflow-wrap:anywhere}
.actions{margin-top:6px;display:flex;flex-wrap:wrap;align-items:center;gap:4px}.actions button{font-size:12px}
.actions .rating{width:32px;min-height:32px;color:var(--muted)}
.actions .rating:enabled:hover{background:var(--surface);color:var(--ink)}
.actions .rating[aria-pressed="true"]{color:var(--brand);background:var(--surface);box-shadow:none}
[aria-pressed="true"]{box-shadow:inset 0 0 0 1px var(--brand)}
footer{padding:4px 16px 10px}
form{display:flex;align-items:center;gap:4px;border-bottom:1px solid var(--border);padding-bottom:4px}
form:focus-within{border-color:var(--movcues-focus,var(--brand))}
input{width:100%;min-width:0;border:0;background:var(--movcues-input-bg,var(--bg));color:var(--movcues-input-fg,var(--ink));border-radius:var(--movcues-input-radius,6px);min-height:var(--movcues-input-height,38px);padding:6px 4px}
input::placeholder{color:var(--muted);opacity:1}
input:focus-visible{outline-offset:-2px}
.status{margin:0;font-size:12px;color:var(--muted)}
.status:not(:empty){margin-top:6px}
.attribution{margin:10px 0 0;text-align:center;font-size:11px;line-height:1.5;color:var(--muted)}
.attribution a{display:inline-block;padding:3px 1px;color:var(--ink);font-weight:600;text-underline-offset:2px}
.guidance{padding:8px 12px;border-top:1px solid var(--border);font-size:.82em}
.guidance p{margin:0 0 5px}.guidance button{margin:2px 4px 2px 0}
.guide-action{background:var(--movcues-primary-bg,var(--brand));color:var(--movcues-primary-fg,var(--on-brand));border-radius:var(--movcues-primary-radius,var(--movcues-button-radius,7px));min-height:var(--movcues-primary-height,auto)}

@media(prefers-reduced-motion:no-preference){
  section:not(.preview){transition:opacity 180ms ease,transform 180ms ease;transition:opacity 180ms ease,transform 180ms ease,display 180ms allow-discrete}
  @starting-style{section:not([hidden],.preview){opacity:0;transform:translateY(8px) scale(.98)}}
  button{transition:background-color 140ms ease,opacity 140ms ease,transform 140ms ease}
  form{transition:border-color 140ms ease}
  .launcher{transition:opacity 180ms ease,transform 180ms ease}
  .launcher[aria-expanded="true"]{transition:opacity 180ms ease,transform 180ms ease,visibility 180ms}
  .launcher[aria-expanded="false"]:hover{transform:translateY(-2px)}
  button:enabled:active{transform:scale(.97)}
  [data-current-response]:empty::before{animation:thinking 900ms ease-in-out infinite alternate}
  @keyframes thinking{to{opacity:.8}}
}
`;
  function create(tag, text, className) {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  }
  function button(text, className) {
    const element = create("button", text, className);
    element.type = "button";
    return element;
  }
  const iconPaths = {
    chat: "M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2zM12 11h.01M16 11h.01M8 11h.01",
    newChat: "M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z",
    pointer: "m4 4 7.07 17a.5.5 0 0 0 .92 0l2.05-5.02a2 2 0 0 1 1.09-1.09l5.02-2.05a.5.5 0 0 0 0-.92L4 4z",
    pointerOff: "M3 3l18 18M4 4l7.07 17a.5.5 0 0 0 .92 0l2.05-5.02a2 2 0 0 1 1.09-1.09M17.5 14l2.65-1.08a.5.5 0 0 0 0-.92L4 4",
    collapse: "M5 12h14",
    pause: "M9 5v14M15 5v14",
    play: "M8 5l12 7-12 7Z",
    confirm: "m5 12 4 4L19 6",
    retry: "M20 7v5h-5M20 12a8 8 0 1 0-2.3 5.7",
    cancel: "m6 6 12 12M18 6 6 18",
    send: "M3.714 3.048a.498.498 0 0 0-.683.627l2.843 7.627a2 2 0 0 1 0 1.396l-2.842 7.627a.498.498 0 0 0 .682.627l18-8.5a.5.5 0 0 0 0-.904zM6 12h16",
    helpful: "M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88ZM7 10v12",
    unhelpful: "M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88ZM17 14V2"
  };
  function setButtonIcon(control, label, icon) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const path = document.createElementNS(svg.namespaceURI, "path");
    svg.setAttribute("viewBox", "0 0 24 24");
    const size = icon === "chat" ? "24" : icon === "newChat" || icon === "collapse" || icon === "pointer" || icon === "pointerOff" ? "16" : "20";
    svg.setAttribute("width", size);
    svg.setAttribute("height", size);
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.7");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    path.setAttribute("d", iconPaths[icon]);
    svg.append(path);
    control.replaceChildren(svg);
    control.setAttribute("aria-label", label);
    control.title = label;
  }
  function safeUrl(value, protocols) {
    if (!value) return null;
    try {
      const url = new URL(value);
      return protocols.includes(url.protocol) && !url.username && !url.password ? url.href : null;
    } catch {
      return null;
    }
  }
  const guidanceLive = (state) => ["starting", "navigate", "started", "waiting"].includes(state);
  const guidanceMessage = {
    starting: "Preparing walkthrough…",
    waiting: "The walkthrough is waiting for the next step.",
    completed: "Your walkthrough is complete.",
    cancelled: "The walkthrough was cancelled.",
    expired: "This walkthrough expired. Ask for fresh guidance."
  };
  async function readFrames(response, onDelta) {
    if (!response.body) throw new Error("empty_response");
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let pending = "";
    let answer;
    const consume = (line) => {
      var _a;
      if (!line.trim()) return;
      const frame = JSON.parse(line);
      if (frame.type === "delta" && typeof frame.text === "string") onDelta(frame.text);
      if (frame.type === "complete" && ((_a = frame.result) == null ? void 0 : _a.schemaVersion) === 1) answer = frame.result;
      if (frame.type === "error") throw new GeoRequestError(frame.code, 502);
    };
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        pending += value;
        if (pending.length > 1e5) throw new Error("response_limit");
        const lines = pending.split("\n");
        pending = lines.pop() ?? "";
        lines.forEach(consume);
      }
      if (pending) consume(pending);
      if (!answer) throw new Error("incomplete_response");
      return answer;
    } finally {
      await reader.cancel().catch(() => {
      });
      reader.releaseLock();
    }
  }
  function onBrand(color) {
    const channel = (offset) => {
      const value = parseInt(color.slice(offset, offset + 2), 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    };
    return channel(1) * 0.2126 + channel(3) * 0.7152 + channel(5) * 0.0722 > 0.179 ? "#000" : "#fff";
  }
  class GeoAgentWidget {
    constructor(delivery, options) {
      var _a, _b;
      this.delivery = delivery;
      this.options = options;
      this.host = create("div");
      this.launcher = button("", "launcher");
      this.panel = create("section");
      this.messages = create("div", void 0, "messages");
      this.status = create("p", "", "status");
      this.dock = new GeoTaskDock(setButtonIcon, button);
      this.guidancePanel = create("div", void 0, "guidance");
      this.guidance = { state: "idle" };
      this.acceptedActions = /* @__PURE__ */ new Set();
      this.actionPending = false;
      this.highlightVisible = false;
      this.collapsedForHighlight = false;
      this.hasStartedGuidance = false;
      this.announcement = create("span");
      this.input = create("input");
      this.submitButton = button("", "icon-button");
      this.cancelButton = button("Stop");
      this.screenButton = button("", "icon-button screen-access");
      this.screenNotice = create("div", void 0, "guidance");
      this.screenBusy = false;
      this.conversationOpening = null;
      this.newButton = button("", "icon-button");
      this.lifecycle = new AbortController();
      this.pending = null;
      this.session = null;
      this.authentication = null;
      this.turns = [];
      this.restored = false;
      this.verifiedRoute = location.href;
      this.checkedIdentity = false;
      this.opening = false;
      this.destroyed = false;
      const { appearance, persistence } = delivery.configuration;
      const scope = JSON.stringify([options.siteId, delivery.id, delivery.versionId, options.ownerKey]);
      this.storageKey = !options.preview && persistence === "tab" ? "movcues:geo-agent:" + scope : null;
      this.base = `${options.apiBase.replace(/\/$/, "")}/public/sites/${encodeURIComponent(options.siteId)}/geo-agent/${encodeURIComponent(delivery.id)}`;
      this.screenKey = !options.preview ? "movcues:geo-screen:" + scope : null;
      this.screen = new ScreenAccess(this.base, () => this.renderScreen(), options.loadInterfaceReader);
      try {
        if (this.storageKey) {
          const data = JSON.parse(sessionStorage.getItem(this.storageKey) ?? "null");
          if (data && typeof data.token === "string") this.session = data;
        }
        if (this.screenKey) {
          const saved = JSON.parse(sessionStorage.getItem(this.screenKey) ?? "null");
          if (typeof (saved == null ? void 0 : saved.withdrawn) === "string") this.screen.rememberWithdrawal(saved.withdrawn);
          else if ((saved == null ? void 0 : saved.expiresAt) > Date.now() && ((_a = saved.session) == null ? void 0 : _a.conversationId) && usable(saved.session)) this.session ?? (this.session = saved.session);
          else if (saved) sessionStorage.removeItem(this.screenKey);
        }
      } catch {
      }
      this.tasks = new GeoTaskController(!options.preview ? "movcues:geo-task:" + scope : null, {
        host: this.host,
        screen: this.screen,
        authenticate: () => this.authenticate(),
        identityToken: options.identityToken,
        loadExecutionAdapter: options.loadExecutionAdapter,
        request: (...args) => this.request(...args),
        syncScreen: (...args) => this.syncScreen(...args),
        changed: () => {
          if (!this.destroyed) {
            this.renderDock();
            this.updateControls();
          }
        },
        report: (text) => this.setStatus(text),
        walkthroughActive: () => guidanceLive(this.guidance.state),
        highlightBusy: () => !!this.highlight || this.actionPending,
        highlight: (action, instruction) => void this.startHighlight(action, instruction),
        endHighlight: (reopen) => this.endHighlight(reopen),
        dismissScreenPrompt: () => this.dismissScreenPrompt(),
        promptScreenAccess: (after) => this.promptScreenAccess(after)
      });
      this.session = this.tasks.restore() ?? this.session;
      this.session ?? (this.session = options.guidanceVisitor ?? null);
      const root = this.host.attachShadow({ mode: "open" });
      this.host.dataset.movcuesGeoAgent = delivery.id;
      this.host.dataset.private = "";
      this.host.dataset.theme = appearance.theme;
      this.host.dataset.side = appearance.position;
      const color = /^#[0-9a-f]{6}$/i.test(appearance.brandColor) ? appearance.brandColor : "#2563eb";
      this.host.style.setProperty("--brand", color);
      this.host.style.setProperty("--on-brand", onBrand(color));
      const theme = delivery.configuration.theme;
      if (theme) {
        this.host.dataset.movcuesThemed = "";
        applyThemeStyles(this.host, { theme: {
          siteTheme: theme,
          spacing: theme.spacing,
          primary: color,
          background: theme.colors.background,
          foreground: theme.colors.text,
          borderRadius: "md"
        } });
      }
      const style = create("style", styles);
      const launcherText = appearance.launcher === "label" ? appearance.launcherLabel.trim() : "";
      const launcherLabel = `Chat with ${appearance.name}`;
      setButtonIcon(this.launcher, launcherText ? `${launcherText} · ${launcherLabel}` : launcherLabel, "chat");
      if (launcherText) this.launcher.append(create("span", launcherText));
      this.setLauncherExpanded(Boolean(options.preview));
      this.launcher.setAttribute("aria-controls", "geo-agent-panel");
      this.launcher.addEventListener("click", () => this.toggle(this.panel.hidden));
      this.panel.id = "geo-agent-panel";
      this.panel.hidden = !options.preview;
      this.panel.inert = this.panel.hidden;
      this.panel.classList.toggle("preview", Boolean(options.preview));
      this.panel.setAttribute("role", "dialog");
      this.panel.setAttribute("aria-labelledby", "geo-agent-title");
      const header = create("header");
      const avatarUrl = safeUrl(appearance.avatarUrl, ["https:"]);
      if (avatarUrl) {
        const avatar = create("img");
        avatar.src = avatarUrl;
        avatar.referrerPolicy = "no-referrer";
        avatar.alt = "";
        avatar.width = avatar.height = 26;
        header.append(avatar);
      }
      const title = create("h2", appearance.name);
      title.id = "geo-agent-title";
      setButtonIcon(this.newButton, "New chat", "newChat");
      this.newButton.addEventListener("click", () => void this.newConversation());
      const close = button("", "icon-button");
      setButtonIcon(close, "Close", "collapse");
      close.addEventListener("click", () => this.toggle(false));
      this.screenButton.hidden = Boolean(options.preview);
      this.screenNotice.id = "geo-screen-consent";
      this.screenNotice.hidden = true;
      this.screenButton.setAttribute("aria-controls", this.screenNotice.id);
      this.screenNotice.append(
        create("p", "Allow Geo to read approved controls and their permitted state on eligible pages of this website during this session? You can turn access off at any time. Geo reads neither screenshots nor form contents."),
        button("Allow for this website"),
        button("Keep off")
      );
      const [allow, deny] = this.screenNotice.querySelectorAll("button");
      allow.addEventListener("click", () => void this.enableScreen());
      deny.addEventListener("click", () => {
        if (this.tasks.preparing) this.tasks.cancelOffer();
        else this.dismissScreenPrompt();
        if (this.screenBusy) this.screen.clear();
        this.setStatus("Screen access stayed off. You can still ask Geo for directions.");
        this.renderDock();
        if (!this.panel.hidden) this.screenButton.focus();
      });
      this.screenButton.addEventListener("click", () => {
        var _a2;
        if (this.screen.state === "enabled" || this.screen.siteConsent) {
          (_a2 = this.screenRequest) == null ? void 0 : _a2.abort();
          this.screen.clear();
          this.persistScreenConsent();
        } else if (this.screenNotice.hidden) this.promptScreenAccess();
        else {
          this.dismissScreenPrompt();
          this.renderDock();
        }
      });
      this.renderScreen();
      const controls = create("div", void 0, "header-controls");
      controls.append(this.screenButton, this.newButton, close);
      header.append(title, controls);
      this.messages.setAttribute("role", "log");
      this.messages.setAttribute("aria-label", "Chat messages");
      this.messages.setAttribute("aria-live", "off");
      this.guidancePanel.hidden = true;
      this.status.setAttribute("role", "status");
      this.input.placeholder = appearance.placeholder;
      this.input.maxLength = 1e3;
      this.input.required = true;
      this.input.setAttribute("aria-label", "Your message");
      this.input.autocomplete = "off";
      setButtonIcon(this.submitButton, "Send", "send");
      this.submitButton.type = "submit";
      this.cancelButton.hidden = true;
      this.cancelButton.addEventListener("click", () => this.cancel());
      const form = create("form");
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const value = this.input.value.trim();
        if (value && !this.pending && !this.opening) {
          this.input.value = "";
          void this.send(value);
        }
      });
      form.append(this.input, this.submitButton, this.cancelButton);
      const footer = create("footer");
      const attribution = create("p", "AI assistance powered by ", "attribution");
      const movcues = create("a", "Movcues");
      movcues.href = "https://movcues.com/";
      movcues.target = "_blank";
      movcues.rel = "noopener noreferrer";
      attribution.append(movcues);
      attribution.append(". Screen access may read approved page controls when you ask. Responses may be inaccurate.");
      this.announcement.setAttribute("role", "status");
      this.announcement.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
      footer.append(form, this.status, attribution, this.announcement);
      const heading = create("div");
      heading.append(header, this.screenNotice);
      this.panel.append(heading, this.messages, this.guidancePanel, footer);
      this.panel.addEventListener("keydown", (event) => {
        var _a2;
        if (!options.preview && event.key === "Escape" && !event.defaultPrevented) {
          event.preventDefault();
          event.stopPropagation();
          if (this.highlight) {
            if (this.tasks.task) this.tasks.dockIssue = "Highlight dismissed.";
            (_a2 = this.tasks.transition) == null ? void 0 : _a2.abort();
            this.endHighlight();
          }
          this.toggle(false);
        }
      });
      if (options.preview) {
        this.input.disabled = true;
        this.submitButton.disabled = true;
        this.launcher.disabled = true;
        this.newButton.disabled = true;
        close.disabled = true;
        this.turns = [{
          requestId: "preview",
          question: "How do I create an invoice?",
          answer: { schemaVersion: 1, messageId: "preview", message: "Open Billing and create a new invoice.", citations: [] }
        }];
      }
      this.render();
      if (options.guidance) this.guidanceChanged(options.guidance.status(), false);
      root.append(style, this.panel, this.launcher, this.dock.element);
      this.renderDock();
      this.panel.classList.add("panel");
      mountThemePresentation(this.panel, root, (_b = theme == null ? void 0 : theme.presentations) == null ? void 0 : _b.geo_agent);
      if (this.panel.classList.contains("movcues-widget")) this.launcher.classList.add("movcues-widget");
      (document.body ?? document.documentElement).append(this.host);
      if (this.tasks.task && !options.preview) void this.tasks.updateTask("arrive");
    }
    renderScreen() {
      if (this.destroyed) return;
      const state = this.screen.state;
      if (state !== "enabled") {
        this.tasks.suspend();
        if (this.highlight) this.endHighlight();
      }
      const consent = state === "enabled" || !!this.screen.siteConsent;
      const label = consent ? "Turn off screen access" : state === "unavailable" ? "Screen access unavailable" : "Turn on screen access";
      this.screenButton.disabled = this.screenBusy || state === "unavailable" && !consent;
      setButtonIcon(this.screenButton, label, consent ? "pointer" : "pointerOff");
      this.screenButton.setAttribute("aria-pressed", String(consent));
      if (state === "unavailable") this.dismissScreenPrompt();
      else if (state === "enabled") this.screenNotice.hidden = true;
      this.renderDock();
    }
    dismissScreenPrompt() {
      var _a;
      this.afterScreenConsent = void 0;
      this.screenNotice.hidden = true;
      if (this.screenNotice.parentNode === this.dock.expanded) (_a = this.panel.firstElementChild) == null ? void 0 : _a.append(this.screenNotice);
    }
    promptScreenAccess(after) {
      var _a;
      if (this.screenBusy) return;
      if (this.screen.state === "unavailable") {
        this.setStatus("Screen access is unavailable on this page. You can still ask Geo for directions.");
        return;
      }
      this.afterScreenConsent = after;
      this.screenNotice.hidden = false;
      if (this.tasks.active) this.dock.expanded.append(this.screenNotice);
      else if (this.panel.hidden) this.toggle(true, true);
      this.renderDock();
      (_a = this.screenNotice.querySelector("button")) == null ? void 0 : _a.focus();
    }
    async enableScreen() {
      var _a;
      if (this.screenBusy || this.screenNotice.hidden) return;
      const url = location.href;
      (_a = this.screenRequest) == null ? void 0 : _a.abort();
      this.screenBusy = true;
      this.renderScreen();
      try {
        const conversationId = await this.conversation();
        if (this.screenNotice.hidden || this.destroyed || url !== location.href) return;
        await this.screen.enable({ conversationId, token: this.session.token }, url);
        if (!this.destroyed && url === location.href && this.screen.state === "enabled") {
          this.persistScreenConsent();
          this.setStatus("Screen access enabled for eligible pages on this website.");
          const resume = this.afterScreenConsent;
          this.afterScreenConsent = void 0;
          if (resume) resume();
          else this.tasks.resumeTaskPresentation();
        }
      } catch {
        if (!this.destroyed && url === location.href && !this.screenNotice.hidden) {
          if (this.tasks.active) this.tasks.dockIssue = "Screen access is unavailable.";
          this.setStatus("Screen access is unavailable. You can still ask Geo for directions.");
        }
      } finally {
        this.screenBusy = false;
        this.dismissScreenPrompt();
        this.renderScreen();
        if (!this.panel.hidden && !this.destroyed) this.screenButton.focus();
      }
    }
    persistScreenConsent() {
      var _a;
      if (!this.screenKey) return;
      try {
        const consent = this.screen.siteConsent;
        if (consent && ((_a = this.session) == null ? void 0 : _a.conversationId)) sessionStorage.setItem(this.screenKey, JSON.stringify({ session: this.session, expiresAt: consent.expiresAt }));
        else if (this.screen.withdrawnConsent) sessionStorage.setItem(this.screenKey, JSON.stringify({ withdrawn: this.screen.withdrawnConsent }));
        else sessionStorage.removeItem(this.screenKey);
      } catch {
      }
    }
    syncScreen(availability, url, consent) {
      const session = this.session;
      this.screen.update(availability, url, consent, (session == null ? void 0 : session.conversationId) ? { token: session.token, conversationId: session.conversationId } : void 0);
      if (url === location.href && consent !== void 0) this.persistScreenConsent();
    }
    hasAdaptiveTask() {
      return Boolean(this.tasks.task);
    }
    screenRouteChanged() {
      var _a;
      if (this.tasks.task && (this.tasks.taskRoute === location.href || this.tasks.taskArrival === location.href)) return;
      this.tasks.suspend();
      this.endHighlight(false);
      this.screen.clear(true, true);
      this.screenContextRoute = void 0;
      (_a = this.screenRequest) == null ? void 0 : _a.abort();
      this.tasks.arrive();
    }
    screenRouteVerified() {
      this.verifiedRoute = location.href;
      if (this.panel.hidden && !this.tasks.task) return;
      if (this.tasks.task && (this.tasks.taskRequest || this.tasks.taskRoute === location.href)) return;
      if (this.restored) void this.refreshScreenContext();
      else if (!this.pending) void this.restore();
    }
    async refreshScreenContext() {
      const url = location.href;
      if (url !== this.verifiedRoute || url === this.screenContextRoute || this.screenRequest || this.opening || this.screenBusy) return;
      const controller = this.screenRequest = new AbortController();
      try {
        const session = await this.authenticate();
        if (controller.signal.aborted || url !== location.href || !session.conversationId) return;
        const response = await this.request(
          `/conversations/${encodeURIComponent(session.conversationId)}`,
          "GET",
          void 0,
          controller.signal,
          false,
          false,
          url,
          true
        );
        const { screen, screenConsent } = await response.json();
        if (controller.signal.aborted || this.destroyed || session !== this.session || url !== location.href) return;
        this.syncScreen(screen, url, screenConsent);
        this.screenContextRoute = url;
        this.tasks.resumeTaskPresentation();
      } catch {
      } finally {
        if (this.screenRequest === controller) this.screenRequest = void 0;
        if (controller.signal.aborted && !this.destroyed && !this.panel.hidden) void this.refreshScreenContext();
      }
    }
    revokeGuidance() {
      this.tasks.clearTask();
      this.screen.clear(true);
      this.persistScreenConsent();
      const session = this.session;
      if (!(session == null ? void 0 : session.conversationId) || !session.token) return;
      void fetch(`${this.base}/conversations/${encodeURIComponent(session.conversationId)}/guidance/revoke?${new URLSearchParams({ url: location.href })}`, {
        method: "POST",
        credentials: "omit",
        keepalive: true,
        headers: { authorization: `Bearer ${session.token}` }
      }).catch(() => {
      });
    }
    destroy(clearPersistence = false) {
      var _a, _b;
      this.destroyed = true;
      this.tasks.destroy(clearPersistence);
      this.endHighlight();
      this.screen.dispose(clearPersistence);
      if (clearPersistence) this.persistScreenConsent();
      this.lifecycle.abort();
      (_a = this.screenRequest) == null ? void 0 : _a.abort();
      (_b = this.pending) == null ? void 0 : _b.controller.abort();
      this.pending = null;
      this.host.remove();
      if (clearPersistence && this.storageKey) {
        try {
          sessionStorage.removeItem(this.storageKey);
        } catch {
        }
      }
    }
    toggle(open, automatic = false) {
      var _a, _b;
      if (!automatic) this.collapsedForHighlight = false;
      this.launcher.getAnimations().forEach((animation) => animation.cancel());
      (_a = this.launcher.querySelector("span")) == null ? void 0 : _a.getAnimations().forEach((animation) => animation.cancel());
      if (!open) {
        this.dismissScreenPrompt();
        this.setLauncherExpanded(false);
        if (!this.launcher.hidden && (!automatic || this.panel.contains(((_b = this.host.shadowRoot) == null ? void 0 : _b.activeElement) ?? null))) this.launcher.focus({ preventScroll: automatic });
      }
      this.panel.inert = !open;
      this.panel.hidden = !open;
      if (open) {
        if (!automatic) this.input.focus();
        this.setLauncherExpanded(true);
        if (!this.restored) void this.restore();
        else {
          void this.refreshScreenContext();
          if (!automatic) void this.event("opened");
        }
      } else {
        if (!this.launcher.hidden && window.matchMedia("(prefers-reduced-motion: no-preference)").matches) {
          const label = this.launcher.querySelector("span");
          const width = this.launcher.getBoundingClientRect().width;
          this.launcher.animate([
            { opacity: 0, width: "52px", borderRadius: "26px", offset: 0, easing: "ease-out" },
            { opacity: 1, width: "52px", borderRadius: "26px", offset: 0.3, easing: "ease-in-out" },
            { opacity: 1, width: `${width}px`, borderRadius: "12px", offset: 0.8 },
            { opacity: 1, width: `${width}px`, borderRadius: "12px", offset: 1 }
          ].map((frame) => ({ ...frame, overflow: "hidden", justifyContent: "flex-start" })), { duration: 500 });
          label == null ? void 0 : label.animate([
            { opacity: 0, whiteSpace: "nowrap", flexShrink: "0", offset: 0 },
            { opacity: 0, whiteSpace: "nowrap", flexShrink: "0", offset: 0.7 },
            { opacity: 1, whiteSpace: "nowrap", flexShrink: "0", offset: 1 }
          ], { duration: 500, easing: "linear" });
        }
        if (!automatic) {
          void this.event("closed");
          this.renderDock();
        }
      }
    }
    setLauncherExpanded(expanded) {
      this.launcher.inert = expanded;
      this.launcher.setAttribute("aria-expanded", String(expanded));
    }
    async restore() {
      if (this.opening) return;
      this.opening = true;
      const url = location.href;
      this.setStatus("Connecting…");
      this.updateControls();
      try {
        const session = await this.authenticate();
        if (session.conversationId) {
          try {
            const response = await this.request(`/conversations/${encodeURIComponent(session.conversationId)}`);
            const history = await response.json();
            if (this.destroyed || session !== this.session) return;
            this.syncScreen(history.screen, url, history.screenConsent);
            if (url === location.href) this.screenContextRoute = url;
            this.turns = (history.messages ?? []).map((item) => ({ requestId: item.messageId, question: item.question, answer: item.answer, feedback: item.feedback }));
            const last = history.guidance;
            if (last && ["completed", "cancelled", "failed", "expired"].includes(last.state) && !guidanceLive(this.guidance.state)) {
              this.guidanceChanged(last, false);
            }
          } catch (error) {
            if (!(error instanceof GeoRequestError) || error.code !== "conversation_not_found") throw error;
            delete session.conversationId;
            this.persist();
          }
        }
        this.restored = true;
        if (this.tasks.task && !this.tasks.taskRequest && !this.tasks.task.status) void this.tasks.updateTask("arrive");
        this.setStatus("");
        this.render();
        if (!this.destroyed && !this.panel.hidden) {
          void this.event("launcher_impression");
          void this.event("opened");
        }
      } catch {
        this.setStatus("Couldn’t connect. Close and reopen to retry.");
      } finally {
        this.opening = false;
        this.updateControls();
        if (!this.destroyed && (!this.panel.hidden || this.tasks.task) && this.restored && url !== location.href) void this.refreshScreenContext();
      }
    }
    authenticate() {
      if (this.session && this.rejectedSession !== this.session && usable(this.session) && (!this.session.verified || this.checkedIdentity)) return Promise.resolve(this.session);
      if (!this.authentication) {
        const prior = this.session;
        this.authentication = (async () => {
          var _a, _b;
          const url = location.href;
          const identityToken = await ((_b = (_a = this.options).identityToken) == null ? void 0 : _b.call(_a));
          const response = await this.request("/session", "POST", { url: location.href, ...identityToken ? { identityToken } : {} }, void 0, true);
          const { screen, ...result } = await response.json();
          this.lifecycle.signal.throwIfAborted();
          if (result.verified && (prior == null ? void 0 : prior.verified) && prior.conversationId && tokenPayload(prior.token).sub && tokenPayload(prior.token).sub === tokenPayload(result.token).sub) {
            result.conversationId = prior.conversationId;
          }
          if (prior && prior.conversationId !== result.conversationId) {
            this.screen.clear();
            this.persistScreenConsent();
            this.turns = this.pending ? this.turns.filter((turn) => {
              var _a2;
              return turn.requestId === ((_a2 = this.pending) == null ? void 0 : _a2.requestId);
            }) : [];
            this.render();
          }
          if (this.tasks.task && (prior == null ? void 0 : prior.conversationId) !== result.conversationId) this.tasks.clearTask();
          this.checkedIdentity = result.verified;
          this.session = result;
          this.syncScreen(screen, url);
          if (location.href === url) this.screenContextRoute = url;
          this.persist();
          return result;
        })().finally(() => {
          this.authentication = null;
        });
      }
      return this.authentication;
    }
    persist() {
      if (this.destroyed || !this.storageKey || !this.session) return;
      try {
        sessionStorage.setItem(this.storageKey, JSON.stringify(this.session));
      } catch {
      }
    }
    async request(path, method = "GET", body, signal, isSession = false, keepalive = false, screenRoute, screenOnly = false) {
      const session = isSession ? void 0 : await this.authenticate();
      const token = session == null ? void 0 : session.token;
      const url = screenRoute ?? location.href;
      const query = new URLSearchParams({ url });
      if (screenOnly) query.set("screenOnly", "1");
      const response = await fetch(`${this.base}${path}?${query}`, {
        method,
        credentials: "omit",
        keepalive,
        ...screenRoute && { referrerPolicy: "no-referrer" },
        headers: { ...body && { "Content-Type": "application/json" }, ...token && { Authorization: `Bearer ${token}` } },
        body: body && JSON.stringify(body),
        signal: signal ? AbortSignal.any([signal, this.lifecycle.signal]) : this.lifecycle.signal
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        if (!this.destroyed && url === location.href && (data.error === "geo_agent_unavailable" || data.error === "geo_agent_ineligible")) this.options.onUnavailable();
        if (response.status === 401 && session && session === this.session) this.rejectedSession = session;
        throw new GeoRequestError(data.error ?? "request_failed", response.status);
      }
      return response;
    }
    conversation() {
      if (!this.conversationOpening) {
        this.conversationOpening = this.openConversation().finally(() => {
          this.conversationOpening = null;
        });
      }
      return this.conversationOpening;
    }
    async openConversation() {
      const session = await this.authenticate();
      if (session.conversationId) return session.conversationId;
      const url = location.href;
      const response = await this.request("/conversations", "POST");
      const data = await response.json();
      session.conversationId = data.conversationId;
      this.syncScreen(data.screen, url);
      this.persist();
      return data.conversationId;
    }
    async send(question, existing) {
      if (this.pending || this.opening || this.destroyed) return;
      const turn = existing ?? { question, requestId: crypto.randomUUID() };
      if (!existing) this.turns.push(turn);
      turn.error = void 0;
      turn.partial = "";
      const pending = { requestId: turn.requestId, controller: new AbortController() };
      this.pending = pending;
      this.announcement.textContent = "";
      this.setStatus("Preparing a response…");
      this.updateControls();
      this.render();
      try {
        const id = await this.conversation();
        const captured = await this.screen.capture(turn.requestId, { conversationId: id, token: this.session.token }, pending.controller.signal, question);
        const screen = this.screen.state === "enabled" ? captured : void 0;
        pending.controller.signal.throwIfAborted();
        const response = await this.request(
          `/conversations/${encodeURIComponent(id)}/messages`,
          "POST",
          { question, requestId: turn.requestId, ...screen && { screen: screen.snapshot } },
          pending.controller.signal,
          false,
          false,
          screen == null ? void 0 : screen.anchor
        );
        const answer = await readFrames(response, (text) => {
          pending.controller.signal.throwIfAborted();
          turn.partial = (turn.partial ?? "") + text;
          const element = this.messages.querySelector("[data-current-response]");
          if (element) element.textContent = turn.partial ?? "";
          this.messages.scrollTop = this.messages.scrollHeight;
        });
        pending.controller.signal.throwIfAborted();
        turn.answer = answer;
        this.setStatus("");
        this.announcement.textContent = answer.message;
      } catch (error) {
        turn.error = pending.controller.signal.aborted ? "Response stopped." : error instanceof GeoRequestError && error.status === 429 ? "Message limit reached. Try again later." : "Couldn’t answer. Try again.";
        if (error instanceof GeoRequestError && error.code === "conversation_not_found" && this.session) {
          delete this.session.conversationId;
          this.persist();
        }
        this.setStatus(turn.error);
      } finally {
        if (this.pending === pending) this.pending = null;
        turn.partial = void 0;
        if (!this.destroyed) {
          this.updateControls();
          this.render();
        }
      }
    }
    cancel() {
      var _a;
      const pending = this.pending;
      if (!pending) return;
      const id = (_a = this.session) == null ? void 0 : _a.conversationId;
      pending.controller.abort();
      if (id) void this.request(`/conversations/${encodeURIComponent(id)}/messages/${pending.requestId}/cancel`, "POST", void 0, void 0, false, true).catch(() => {
      });
    }
    async newConversation() {
      var _a, _b;
      if (this.pending || this.opening || this.screenBusy || guidanceLive(this.guidance.state) || this.tasks.task) return;
      this.dismissScreenPrompt();
      this.endHighlight(false);
      const consent = this.screen.siteConsent;
      const from = (_a = this.session) == null ? void 0 : _a.conversationId;
      if (consent && from) {
        const url = location.href;
        const body = { transfer: { from, to: crypto.randomUUID(), consent: consent.consent } };
        (_b = this.screenRequest) == null ? void 0 : _b.abort();
        this.opening = true;
        this.screenBusy = true;
        this.renderScreen();
        this.updateControls();
        try {
          const start = () => this.request("/conversations", "POST", body, AbortSignal.timeout(5e3));
          const response = await start().catch((error) => {
            if (this.destroyed || error instanceof GeoRequestError && error.status < 500) throw error;
            return start();
          });
          const data = await response.json();
          if (this.destroyed || !this.session) return;
          this.session.conversationId = data.conversationId;
          if (url !== location.href) this.screen.clear(false, true);
          this.syncScreen(data.screen, url, data.screenConsent ?? null);
          this.screenContextRoute = void 0;
          this.persist();
        } catch {
          this.setStatus("Couldn’t start a new chat. Try again.");
          return;
        } finally {
          this.opening = false;
          this.screenBusy = false;
          if (!this.destroyed) {
            this.renderScreen();
            this.updateControls();
            if (url !== location.href) void this.refreshScreenContext();
          }
        }
      } else {
        this.screen.clear();
        this.persistScreenConsent();
        if (this.session) delete this.session.conversationId;
      }
      this.persist();
      this.turns = [];
      this.render();
      this.setStatus("New conversation.");
      this.input.focus();
      void this.event("conversation_reset");
    }
    async event(type) {
      if (!this.session || this.destroyed) return;
      await this.request("/events", "POST", { type, eventId: crypto.randomUUID() }, void 0, false, true).catch(() => {
      });
    }
    async feedback(turn, value) {
      var _a;
      const id = (_a = this.session) == null ? void 0 : _a.conversationId;
      if (!id || !turn.answer) return;
      try {
        await this.request(`/conversations/${encodeURIComponent(id)}/messages/${encodeURIComponent(turn.answer.messageId)}/feedback`, "PUT", { value });
        turn.feedback = value;
        this.render();
        this.setStatus("Feedback saved.");
      } catch {
        this.setStatus("Couldn’t save feedback. Try again.");
      }
    }
    guidanceChanged(status, managePanel = true) {
      var _a;
      if (this.destroyed) return;
      const wasLive = guidanceLive(this.guidance.state);
      this.guidance = status;
      if (guidanceLive(status.state)) {
        this.endHighlight();
        this.tasks.clearTask();
      }
      this.renderGuidance();
      this.render();
      this.updateControls();
      if (!managePanel) return;
      if (status.state === "started" && !this.hasStartedGuidance) {
        this.hasStartedGuidance = true;
        if (((_a = this.delivery.configuration.guidance) == null ? void 0 : _a.collapseOnStart) && !this.panel.hidden) this.toggle(false);
      }
      if (wasLive && !guidanceLive(status.state)) this.hasStartedGuidance = false;
      if (!guidanceLive(status.state) && this.walkthroughTerminal !== status) {
        const message = status.state === "failed" && status.failure === "missing_target" ? "I couldn’t find the next element." : guidanceMessage[status.state];
        if (message) {
          this.walkthroughTerminal = status;
          this.tasks.showTerminal(message, status.state === "failed" || status.state === "expired" ? "blocked" : "completed");
        }
      }
    }
    renderGuidance() {
      this.guidancePanel.replaceChildren();
      const status = this.guidance;
      let message = guidanceMessage[status.state];
      if (status.state === "navigate") message = `This walkthrough starts at ${status.path ?? "another page"}.`;
      if (status.state === "started") message = status.step && status.total ? `Walkthrough in progress · Step ${status.step} of ${status.total}` : "Walkthrough in progress";
      if (status.state === "failed") message = status.failure === "missing_target" ? "I couldn’t find the next element." : status.failure === "unavailable" ? "The guide is no longer available." : "The walkthrough couldn’t continue. Ask for fresh guidance.";
      if (this.conflict) {
        const action = this.conflict;
        const keep = button("Continue current guide");
        const change = button("Switch guide");
        const notice = create("p", "A different guide is already active.");
        keep.addEventListener("click", () => {
          this.conflict = void 0;
          this.renderGuidance();
          this.input.focus();
        });
        change.addEventListener("click", () => {
          this.conflict = void 0;
          void this.startGuidance(action, true);
        });
        this.guidancePanel.append(notice, keep, change);
      } else if (message) {
        const notice = create("p", message);
        notice.setAttribute("role", "status");
        this.guidancePanel.append(notice);
      }
      if (status.state === "navigate") {
        const navigate = button("Go to start page", "guide-action");
        navigate.addEventListener("click", () => {
          var _a;
          return (_a = this.options.guidance) == null ? void 0 : _a.navigate();
        });
        this.guidancePanel.append(navigate);
      }
      if (guidanceLive(status.state)) {
        const cancel = button("Cancel walkthrough");
        cancel.addEventListener("click", () => {
          var _a;
          return (_a = this.options.guidance) == null ? void 0 : _a.cancel();
        });
        this.guidancePanel.append(cancel);
      }
      this.renderDock();
      if (this.highlightVisible && !this.tasks.task) {
        const dismiss = button(this.delivery.configuration.guidancePresentation ? "Dismiss guidance" : "Dismiss highlight");
        dismiss.addEventListener("click", () => {
          var _a;
          (_a = this.tasks.transition) == null ? void 0 : _a.abort();
          this.endHighlight();
        });
        this.guidancePanel.append(dismiss);
      }
      this.guidancePanel.hidden = !this.guidancePanel.childElementCount;
    }
    renderDock() {
      if (this.destroyed || this.options.preview) return;
      const walkthrough = guidanceLive(this.guidance.state);
      const active = this.tasks.active || walkthrough;
      this.launcher.hidden = active;
      if (active && !this.panel.hidden) this.toggle(false, true);
      if (walkthrough && (this.guidance.state === "navigate" || this.conflict)) {
        this.dock.expanded.append(this.guidancePanel);
      } else if (this.guidancePanel.parentNode === this.dock.expanded) {
        this.panel.insertBefore(this.guidancePanel, this.panel.lastChild);
      }
      this.dock.render({
        controller: this.tasks,
        screen: this.screen,
        prompting: this.screenNotice.parentNode === this.dock.expanded && (!this.screenNotice.hidden || this.screenBusy),
        walkthrough: walkthrough ? this.guidance : void 0,
        cancelWalkthrough: () => {
          var _a;
          return (_a = this.options.guidance) == null ? void 0 : _a.cancel();
        },
        requestScreen: () => this.promptScreenAccess(() => {
          var _a;
          if (((_a = this.tasks.task) == null ? void 0 : _a.status) === "blocked") void this.tasks.updateTask("resume");
          else this.tasks.resumeTaskPresentation();
        }),
        revokeScreen: () => {
          var _a;
          (_a = this.screenRequest) == null ? void 0 : _a.abort();
          this.screen.clear();
          this.persistScreenConsent();
        },
        highlighting: this.actionPending
      });
    }
    endHighlight(reopenPanel = true) {
      var _a, _b;
      const hadHighlight = !!this.highlight;
      (_a = this.highlight) == null ? void 0 : _a.abort();
      this.highlight = void 0;
      this.highlightVisible = false;
      const reopen = !this.tasks.task && reopenPanel && this.collapsedForHighlight && ((_b = this.delivery.configuration.guidance) == null ? void 0 : _b.reopenOnEnd);
      if (reopenPanel) this.collapsedForHighlight = false;
      if (!this.destroyed && (hadHighlight || reopen)) {
        this.renderGuidance();
        if (reopen && this.panel.hidden) this.toggle(true, true);
      }
    }
    waitForHighlight(show, signal, expiresAt) {
      return new Promise((resolve) => {
        let frame = 0;
        const observer = new MutationObserver(() => {
          if (!frame) frame = requestAnimationFrame(() => {
            frame = 0;
            if (!signal.aborted && Date.now() < expiresAt && show()) finish(true);
          });
        });
        const timeout = window.setTimeout(() => finish(false), Math.min(3e3, Math.max(0, expiresAt - Date.now())));
        const abort = () => finish(false);
        function finish(shown) {
          observer.disconnect();
          cancelAnimationFrame(frame);
          window.clearTimeout(timeout);
          signal.removeEventListener("abort", abort);
          resolve(shown);
        }
        if (signal.aborted) finish(false);
        else {
          signal.addEventListener("abort", abort, { once: true });
          observer.observe(document.documentElement, { childList: true, attributes: true, subtree: true });
        }
      });
    }
    async startHighlight(action, instruction) {
      var _a, _b, _c, _d;
      if (this.actionPending || guidanceLive(this.guidance.state) || this.destroyed) return;
      if (action.expiresAt <= Date.now()) {
        this.setStatus("This recommendation expired. Ask again.");
        return;
      }
      if (this.screen.state !== "enabled") {
        this.promptScreenAccess(() => void this.startHighlight(action, instruction));
        return;
      }
      this.endHighlight(!instruction);
      const controller = new AbortController();
      this.highlight = controller;
      this.actionPending = true;
      this.tasks.dockIssue = "";
      this.renderDock();
      this.setStatus("Finding the control…");
      this.render();
      const unavailable = () => {
        if (this.tasks.transition && !this.tasks.transition.signal.aborted) {
          this.endHighlight(false);
          return;
        }
        if (instruction && location.href !== this.tasks.taskRoute) {
          this.endHighlight(false);
          return;
        }
        this.endHighlight();
        this.tasks.dockIssue = "Couldn’t locate the next control.";
        this.renderDock();
        this.setStatus("I couldn’t locate that control on this page. It may have moved or become unavailable.");
      };
      try {
        const accept = async () => {
          var _a2, _b2;
          return this.screen.authorizeHighlight(
            action.actionId,
            await ((_b2 = (_a2 = this.options).identityToken) == null ? void 0 : _b2.call(_a2)),
            controller.signal
          );
        };
        const policy = await accept();
        if (controller.signal.aborted) return;
        if (!policy) {
          unavailable();
          return;
        }
        const reader = await this.screen.reader();
        if (controller.signal.aborted || this.screen.state !== "enabled" || Date.now() >= policy.expiresAt) return;
        const { appearance, theme, guidancePresentation, guidance, guidanceCursor } = this.delivery.configuration;
        const themeColor = (theme == null ? void 0 : theme.colors.primary) ?? appearance.brandColor;
        if (guidancePresentation && (guidance == null ? void 0 : guidance.collapseOnStart) && !this.panel.hidden) {
          this.toggle(false, true);
          this.collapsedForHighlight = true;
        }
        const show = () => {
          var _a2, _b2;
          return Boolean((_b2 = reader == null ? void 0 : reader.highlight) == null ? void 0 : _b2.call(reader, policy.target, themeColor, controller.signal, (reason) => {
            var _a3;
            if (reason === "missing") unavailable();
            else {
              if (this.tasks.task && !this.tasks.transition) this.tasks.dockIssue = "Highlight dismissed.";
              (_a3 = this.tasks.transition) == null ? void 0 : _a3.abort();
              this.endHighlight(!instruction || location.href === this.tasks.taskRoute);
              this.renderDock();
            }
          }, guidancePresentation || policy.canFollowClick || policy.observeAfterClick ? {
            appearance,
            theme,
            preferences: guidancePresentation,
            label: policy.target.label,
            cursorDesign: guidanceCursor,
            mountFollower: this.options.mountGuidanceFollower,
            instruction: instruction ?? policy.instruction,
            dismissOnTargetClick: !this.tasks.task && !instruction,
            ...(policy.canFollowClick || policy.observeAfterClick) && { onTargetClick: (element, event) => {
              this.tasks.targetClicked(action.actionId, element, event, policy, reader);
            } },
            ...((_a2 = policy.transition) == null ? void 0 : _a2.expectedValue) !== void 0 && { onTargetChange: () => this.tasks.targetValueChanged(action.actionId, policy, reader) }
          } : void 0));
        };
        const shown = show() || Boolean(instruction && await this.waitForHighlight(show, controller.signal, policy.expiresAt));
        if (controller.signal.aborted) return;
        if (!shown) {
          unavailable();
          return;
        }
        this.highlightVisible = true;
        if (policy.locationTask) void Promise.resolve((_b = (_a = this.options).identityToken) == null ? void 0 : _b.call(_a)).then((token) => this.screen.confirmLocation(policy.locationTask, action.actionId, token, controller.signal)).catch(() => {
        });
        this.renderGuidance();
        this.setStatus(guidancePresentation ? "Guidance active. Press Escape to dismiss." : "Control highlighted.");
        const expireAfter = (expiresAt) => window.setTimeout(() => this.endHighlight(), Math.max(0, expiresAt - Date.now()));
        let expires = expireAfter(policy.expiresAt);
        let validating = false;
        const revalidate = window.setInterval(async () => {
          var _a2, _b2;
          if (validating) return;
          validating = true;
          try {
            const renewed = await accept();
            if (controller.signal.aborted) return;
            if (!renewed || renewed.page !== policy.page || renewed.revision !== policy.revision || renewed.instruction !== policy.instruction || renewed.canFollowClick !== policy.canFollowClick || renewed.observeAfterClick !== policy.observeAfterClick || JSON.stringify(renewed.transition) !== JSON.stringify(policy.transition) || JSON.stringify(renewed.transitionCandidates) !== JSON.stringify(policy.transitionCandidates) || JSON.stringify(renewed.target) !== JSON.stringify(policy.target)) unavailable();
            else if (((_a2 = this.tasks.task) == null ? void 0 : _a2.status) === "guiding" && ((_b2 = this.tasks.task.highlight) == null ? void 0 : _b2.actionId) === action.actionId) {
              clearTimeout(expires);
              expires = expireAfter(renewed.expiresAt);
            }
          } catch {
            if (!controller.signal.aborted) unavailable();
          } finally {
            validating = false;
          }
        }, 5e3);
        controller.signal.addEventListener("abort", () => {
          window.clearTimeout(expires);
          window.clearInterval(revalidate);
        }, { once: true });
      } catch {
        if (!controller.signal.aborted) unavailable();
      } finally {
        if (!this.highlightVisible && this.highlight === controller) this.endHighlight();
        this.actionPending = false;
        this.renderDock();
        if (!this.destroyed) {
          this.render();
          if (controller.signal.aborted && ((_d = (_c = this.tasks.task) == null ? void 0 : _c.highlight) == null ? void 0 : _d.actionId) !== action.actionId) this.tasks.resumeTaskPresentation();
        }
      }
    }
    async startGuidance(action, replace = false) {
      if (this.actionPending || guidanceLive(this.guidance.state) || !this.options.guidance) return;
      if (action.expiresAt <= Date.now()) {
        this.setStatus("This recommendation expired. Ask for fresh guidance.");
        return;
      }
      this.actionPending = true;
      this.render();
      this.setStatus("Checking guide availability…");
      try {
        const session = await this.authenticate();
        if (!session.conversationId || this.destroyed) return;
        const result = await this.options.guidance.start({
          actionId: action.actionId,
          conversationId: session.conversationId,
          token: session.token,
          verified: session.verified,
          replace
        });
        if (this.destroyed) return;
        if (result === "starting" || result === "navigate") this.acceptedActions.add(action.actionId);
        this.setStatus(result === "expired" ? "This recommendation expired. Ask for fresh guidance." : result === "no_entry" ? "The guide has no available start page." : result === "busy" ? "Close the current experience or finish the active walkthrough, then try again." : result === "unavailable" ? "The guide is no longer available." : result === "retry" ? "Couldn’t start the walkthrough. Try again or ask for fresh guidance." : "");
        if (result === "conflict") {
          this.conflict = action;
          this.renderGuidance();
        }
      } catch {
        this.setStatus("Couldn’t check this walkthrough. Try again.");
      } finally {
        this.actionPending = false;
        if (!this.destroyed) this.render();
      }
    }
    render() {
      var _a, _b;
      const appearance = this.delivery.configuration.appearance;
      this.messages.replaceChildren();
      if (!this.turns.length) {
        this.messages.append(create("p", appearance.welcome));
        if (appearance.suggestions.length) {
          const suggestions = create("div", void 0, "suggestions");
          for (const question of appearance.suggestions) {
            const suggested = button(question);
            suggested.addEventListener("click", () => void this.send(question));
            suggestions.append(suggested);
          }
          this.messages.append(suggestions);
        }
      }
      for (const turn of this.turns) {
        const question = create("p", turn.question, "question");
        const response = create("article", void 0, "response");
        const body = create("p", ((_a = turn.answer) == null ? void 0 : _a.message) ?? turn.error ?? turn.partial);
        if (turn.partial !== void 0 && !turn.answer && !turn.error) body.dataset.currentResponse = "";
        response.append(body);
        if ((_b = turn.answer) == null ? void 0 : _b.citations.length) {
          const links = create("div", void 0, "sources");
          for (const citation of turn.answer.citations) {
            const url = safeUrl(citation.url, ["https:", "http:"]);
            if (url) {
              const link = create("a", citation.title);
              link.href = url;
              link.target = "_blank";
              link.rel = "noopener noreferrer";
              link.addEventListener("click", () => void this.event("citation_clicked"));
              links.append(link);
            } else links.append(create("span", citation.title));
          }
          response.append(links);
        }
        if (!this.options.preview && (turn.answer || turn.error)) {
          const actions = create("div", void 0, "actions");
          if (turn.answer) {
            for (const action of completedActions(turn.answer.actions)) {
              if (action.type === "start_task") {
                const guide2 = button(action.label === "Allow Geo to act" ? "Review execution" : action.label, "guide-action");
                guide2.disabled = this.tasks.active || guidanceLive(this.guidance.state) || action.expiresAt <= Date.now();
                guide2.addEventListener("click", () => {
                  var _a2;
                  return this.tasks.startTask(action, ((_a2 = turn.answer) == null ? void 0 : _a2.requiresScreen) === true);
                });
                actions.append(guide2);
                continue;
              }
              if (action.type === "highlight_element") {
                const show = button(action.expiresAt <= Date.now() ? "Highlight expired" : action.label, "guide-action");
                show.disabled = action.expiresAt <= Date.now() || this.actionPending || guidanceLive(this.guidance.state);
                show.addEventListener("click", () => void this.startHighlight(action));
                actions.append(show);
                continue;
              }
              if (!this.options.guidance) continue;
              if (this.acceptedActions.has(action.actionId) || this.guidance.messageId === turn.answer.messageId) continue;
              const expired = action.expiresAt <= Date.now();
              const guide = button(expired ? "Guide recommendation expired" : action.label, "guide-action");
              guide.disabled = expired || this.actionPending || guidanceLive(this.guidance.state);
              guide.addEventListener("click", () => void this.startGuidance(action));
              actions.append(guide);
            }
            for (const [value, label] of [["helpful", "Helpful"], ["unhelpful", "Unhelpful"]]) {
              const rating = button("", "icon-button rating");
              setButtonIcon(rating, label, value);
              rating.setAttribute("aria-pressed", String(turn.feedback === value));
              rating.addEventListener("click", () => void this.feedback(turn, value));
              actions.append(rating);
            }
          } else if (this.turns[this.turns.length - 1] === turn) {
            const retry = button("Retry");
            retry.addEventListener("click", () => void this.send(turn.question, turn));
            actions.append(retry);
          }
          response.append(actions);
        }
        this.messages.append(question, response);
      }
      this.messages.scrollTop = this.messages.scrollHeight;
    }
    setStatus(text) {
      if (!this.destroyed) this.status.textContent = text;
    }
    updateControls() {
      this.submitButton.disabled = Boolean(this.pending) || this.opening;
      this.newButton.disabled = this.submitButton.disabled || guidanceLive(this.guidance.state) || !!this.tasks.task;
      this.cancelButton.hidden = !this.pending;
    }
  }
  function mountGeoAgent(delivery, options) {
    return new GeoAgentWidget(delivery, options);
  }
  const loadExecutionAdapter = () => {
    const url = currentScriptUrl && new URL(currentScriptUrl);
    if (!url || !/\/sdk-geo-agent(?:\.min)?\.js$/.test(url.pathname)) return Promise.resolve(null);
    url.pathname = url.pathname.replace(/sdk-geo-agent/, "sdk-geo-execution");
    return loadSdkBundle(url.href, () => window.__movcuesExecuteOperation__, "Geo execution", { timeoutMs: 5e3 });
  };
  const runtime = { mount: (delivery, options) => mountGeoAgent(delivery, { ...options, loadExecutionAdapter }), createGuidance: createGeoGuidance };
  window.__movcuesGeoAgentRuntime__ = runtime;
})();
//# sourceMappingURL=sdk-geo-agent.js.map
