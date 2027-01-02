import type { HighlightGrant, InterfaceReader } from "../interfaceKnowledge/types";
import type { ClaimedOperation, ExecutionAdapter } from "./executionAdapter";
import { GeoRequestError, usable, type StoredSession } from "./session";
import type { ScreenAccess, ScreenAvailability, SiteScreenConsent } from "./screenAccess";
import { waitForTransition } from "./transition";
import type { AdaptiveTaskAction, AdaptiveTaskView, HighlightRecommendationAction } from "./types";

type Runtime = {
  host: HTMLElement;
  screen: ScreenAccess;
  authenticate(): Promise<StoredSession>;
  identityToken?(): string | null | Promise<string | null>;
  loadExecutionAdapter?(): Promise<ExecutionAdapter | null>;
  request(path: string, method: string, body?: object, signal?: AbortSignal, isSession?: boolean, keepalive?: boolean, screenRoute?: string): Promise<Response>;
  syncScreen(availability: ScreenAvailability | undefined, url: string, consent?: SiteScreenConsent | null): void;
  changed(): void;
  report(text: string): void;
  walkthroughActive(): boolean;
  highlightBusy(): boolean;
  highlight(action: HighlightRecommendationAction, instruction?: string): void;
  endHighlight(reopen?: boolean): void;
  dismissScreenPrompt(): void;
  promptScreenAccess(after: () => void): void;
};

export class GeoTaskController {
  task?: Pick<AdaptiveTaskView, "id" | "revision" | "expiresAt"> & Partial<AdaptiveTaskView>;
  taskRoute?: string;
  taskArrival?: string;
  taskRequest?: AbortController;
  transition?: AbortController;
  dockIssue = "";
  dockTerminal = "";
  terminalState: "completed" | "blocked" = "completed";
  private dockTimer?: number;
  private queuedTaskEvent?: "pause" | "cancel" | "take_control";
  private executionRun?: AbortController;
  private taskExpiry?: number;
  private destroyed = false;
  private pendingOffer?: { action: AdaptiveTaskAction; requiresScreen: boolean };
  awaitingExecutionConsent = false;

  constructor(private readonly taskKey: string | null, private readonly runtime: Runtime) {}

  private get screen() { return this.runtime.screen; }

  get active() { return !!this.task || !!this.pendingOffer || !!this.taskRequest || !!this.dockTerminal; }
  get working() {
    return !![this.executionRun, this.taskRequest, this.transition].some(request => request && !request.signal.aborted);
  }
  get preparing() { return !!this.pendingOffer; }

  restore(): StoredSession | undefined {
    if (!this.taskKey) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(this.taskKey) ?? "null");
      if (saved?.task.expiresAt > Date.now() && saved.session?.conversationId && usable(saved.session)) {
        this.task = saved.task;
        this.armTaskExpiry();
        return saved.session;
      }
      if (saved) sessionStorage.removeItem(this.taskKey);
    } catch { /* Storage may be unavailable. */ }
  }

  suspend() {
    this.executionRun?.abort();
    this.transition?.abort();
  }

  arrive() {
    this.suspend();
    this.taskRequest?.abort();
    if (!this.task) {
      if (this.pendingOffer) this.cancelOffer();
      return;
    }
    const { id, revision, expiresAt } = this.task;
    this.task = { id, revision, expiresAt };
    void this.updateTask("arrive");
  }

  showTerminal(message: string, state: "completed" | "blocked" = "completed") {
    this.terminalState = state;
    this.dockTerminal = message;
    window.clearTimeout(this.dockTimer);
    this.dockTimer = window.setTimeout(() => this.dismissTerminal(), 3000);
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
    this.pendingOffer = undefined;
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

  private acceptOffer() {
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

  destroy(clearPersistence: boolean) {
    this.destroyed = true;
    this.suspend();
    this.taskRequest?.abort();
    window.clearTimeout(this.taskExpiry);
    window.clearTimeout(this.dockTimer);
    if (clearPersistence) this.clearTask();
  }

  private rememberTargetClick(actionId: string, element: Element, event: MouseEvent) {
    if (!this.taskKey || !this.task || this.taskRoute !== location.href || this.screen.state !== "enabled" ||
      !(element instanceof HTMLAnchorElement) || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey ||
      event.altKey || element.hasAttribute("download") || element.target && element.target !== "_self") return;
    const destination = new URL(element.href);
    if (destination.origin !== location.origin || destination.pathname === location.pathname) return;
    const receipt = { actionId, source: location.origin + location.pathname, destination: destination.pathname,
      taskId: this.task.id, revision: this.task.revision, expiresAt: Date.now() + 15_000 };
    try { sessionStorage.setItem(this.taskKey + ":activation", JSON.stringify(receipt)); } catch { /* Optional persistence. */ }
  }

  private targetActivation() {
    if (!this.taskKey) return;
    try {
      const key = this.taskKey + ":activation";
      const receipt = JSON.parse(sessionStorage.getItem(key) ?? "null");
      if (!receipt || receipt.expiresAt <= Date.now() || receipt.taskId !== this.task?.id ||
        receipt.destination !== location.pathname || receipt.revision !== this.task?.revision) return;
      return { actionId: receipt.actionId as string, source: receipt.source as string };
    } catch { /* Optional persistence. */ }
  }

  clearTask() {
    this.executionRun?.abort();
    this.transition?.abort();
    this.queuedTaskEvent = undefined;
    this.pendingOffer = undefined;
    this.awaitingExecutionConsent = false;
    if (this.task) this.runtime.endHighlight();
    this.taskRequest?.abort();
    window.clearTimeout(this.taskExpiry);
    this.task = undefined;
    this.dockIssue = "";
    this.runtime.changed();
    this.taskRoute = this.taskArrival = undefined;
    try { if (this.taskKey) { sessionStorage.removeItem(this.taskKey); sessionStorage.removeItem(this.taskKey + ":activation"); } } catch { /* Storage may be unavailable. */ }
  }

  private armTaskExpiry() {
    window.clearTimeout(this.taskExpiry);
    if (this.task) this.taskExpiry = window.setTimeout(() => {
      this.clearTask();
      this.runtime.endHighlight();
      this.runtime.changed();
    }, Math.max(0, this.task.expiresAt - Date.now()));
  }

  startTask(action: AdaptiveTaskAction, requiresScreen: boolean) {
    if (this.active || this.destroyed) return;
    this.pendingOffer = { action, requiresScreen };
    this.awaitingExecutionConsent = action.label === "Allow Geo to act";
    this.runtime.changed();
    if (!this.awaitingExecutionConsent) this.acceptOffer();
  }

  answerClarification(clarificationId: string, choice: string, value?: string) {
    if (this.task?.clarification?.id === clarificationId && (this.task.clarification.choices.some(item => item.id === choice && item.value === value) || choice === "visitor" && !!this.task.clarification.input && typeof value === "string")) {
      return this.updateTask("clarify", undefined, undefined, undefined, { clarificationId, choice, value });
    }
  }

  retryHighlight() {
    this.dockIssue = "";
    this.runtime.endHighlight(false);
    this.resumeTaskPresentation();
  }

  async updateTask(event: "accept" | "arrive" | "pause" | "resume" | "continue" | "cancel" | "observe" | "extend" | "operation_result" | "take_control" | "clarify",
    offer?: AdaptiveTaskAction, observedAction?: string,
    operation?: { id: string; outcome?: "verified" | "unknown" }, clarification?: { clarificationId: string; choice: string; value?: string }) {
    const taskId = offer?.actionId ?? this.task?.id;
    if (!taskId || this.destroyed || this.runtime.walkthroughActive()) return;
    const stopping = event === "cancel" || event === "pause" || event === "take_control";
    if (stopping) this.executionRun?.abort();
    if (this.taskRequest && !this.taskRequest.signal.aborted) {
      if (stopping) { this.queuedTaskEvent = event; this.transition?.abort(); this.runtime.endHighlight(false); }
      return;
    }
    this.transition?.abort();
    const controller = new AbortController();
    const url = location.href;
    this.taskRequest = controller;
    this.dockIssue = this.dockTerminal = "";
    window.clearTimeout(this.dockTimer);
    this.runtime.changed();
    this.taskArrival = event === "arrive" ? url : undefined;
    this.runtime.dismissScreenPrompt();
    this.runtime.endHighlight(!["arrive", "continue", "observe", "extend"].includes(event));
    let extend = false;
    let automatic = false;
    try {
      const session = await this.runtime.authenticate();
      if (!session.conversationId) return;
      const identityToken = session.verified ? await this.runtime.identityToken?.() : undefined;
      const activation = event === "arrive" ? this.targetActivation() : undefined;
      const send = async (revision = this.task?.revision, reconcile = false) => {
        const requestId = !reconcile && (observedAction || event === "extend") ? crypto.randomUUID() : undefined;
        const capture = requestId ? await this.screen.capture(requestId, { conversationId: session.conversationId!, token: session.token }, controller.signal) : undefined;
        if (requestId && !capture) throw new Error("Screen observation unavailable");
        const response = await this.runtime.request(`/conversations/${encodeURIComponent(session.conversationId!)}/task`, "POST", {
          event: reconcile ? "sync" : event, taskId, ...(!reconcile && clarification), ...(event !== "accept" && { revision }), ...(!reconcile && offer?.label === "Allow Geo to act" && { executionConsent: true }),
          ...(!reconcile && operation && { operationId: operation.id, ...(operation.outcome && { outcome: operation.outcome }) }), ...(!reconcile && activation && { activation }),
          ...(capture && { screen: capture.snapshot, requestId, ...(observedAction && { actionId: observedAction }) }), ...(identityToken && { identityToken }),
        }, controller.signal, false, false, capture?.anchor);
        return await response.json() as AdaptiveTaskView;
      };
      let state: AdaptiveTaskView;
      try { state = await send(); }
      catch (error) {
        if (event === "accept" || !(error instanceof GeoRequestError) || error.code !== "task_revision_changed" || controller.signal.aborted) throw error;
        state = await send(this.task?.revision, true);
      }
      if (controller.signal.aborted || url !== location.href || this.destroyed) return;
      if (event === "arrive" && state.refreshRequired) {
        if (this.task?.id === state.id) this.task = { ...this.task, revision: state.revision };
        state = await send(state.revision);
        if (controller.signal.aborted || url !== location.href || this.destroyed) return;
        if (state.refreshRequired) throw new Error("Task changed during navigation");
      }
      if (state.screen || event === "arrive") this.runtime.syncScreen(state.screen, url, state.screenConsent);
      this.taskRoute = url;
      this.pendingOffer = undefined;
      if (state.status === "completed" || state.status === "cancelled" || state.status === "expired") {
        this.clearTask();
        this.runtime.endHighlight();
        this.showTerminal(state.status === "expired" ? "Guidance expired."
          : state.status === "completed" ? [state.execution ? "Execution completed." : "Guidance completed.", state.instruction].filter(Boolean).join(" ")
          : "Guidance cancelled.", state.status === "expired" ? "blocked" : "completed");
        this.runtime.report(state.instruction || this.dockTerminal);
      } else {
        this.task = state;
        this.armTaskExpiry();
        try {
          if (this.taskKey) sessionStorage.setItem(this.taskKey, JSON.stringify({
            session, task: { id: state.id, revision: state.revision, expiresAt: state.expiresAt },
          }));
        } catch { /* Storage may be unavailable. */ }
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
        this.taskRequest = undefined;
        this.taskArrival = undefined;
        if (!this.destroyed) {
          this.runtime.changed();
          const queued = this.queuedTaskEvent;
          this.queuedTaskEvent = undefined;
          if (queued && this.task) void this.updateTask(queued);
          else if (extend && this.task) void this.updateTask("extend");
          else if (automatic && this.task) void this.executeCurrentStep();
        }
      }
    }
  }

  private async executeCurrentStep() {
    const task = this.task;
    if (!task?.automatic || this.executionRun || this.screen.state !== "enabled" || this.taskRoute !== location.href) return;
    const controller = this.executionRun = new AbortController();
    const url = location.href;
    const current = () => !this.destroyed && !controller.signal.aborted && this.screen.state === "enabled" &&
      this.task?.id === task.id && this.task.revision === task.revision && location.href === url;
    const takeover = (event: Event) => {
      if (!event.isTrusted || event.composedPath().includes(this.runtime.host)) return;
      controller.abort();
      void this.updateTask("pause");
    };
    for (const event of ["pointerdown", "keydown", "input"]) {
      document.addEventListener(event, takeover, { capture: true, signal: controller.signal });
    }
    this.runtime.changed();
    let operation: ClaimedOperation | undefined;
    let outcome: Awaited<ReturnType<import("./executionAdapter").ExecutionAdapter>> = "unknown";
    try {
      const [adapter, reader, session] = await Promise.all([this.runtime.loadExecutionAdapter?.(), this.screen.reader(), this.runtime.authenticate()]);
      if (!adapter || !reader || !session.conversationId) throw new Error("Execution unavailable");
      const identityToken = session.verified ? await this.runtime.identityToken?.() : undefined;
      if (!current()) return;
      let explorePath: string | undefined;
      if (task.explore) {
        const link = reader.resolveExecutionTarget?.(task.explore.target, controller.signal);
        if (!(link instanceof HTMLAnchorElement) || link.hasAttribute("download") ||
          link.target && link.target !== "_self" || link.closest("form")) return;
        const destination = new URL(link.href);
        if (destination.origin !== location.origin || destination.search || destination.hash ||
          destination.username || destination.password || !destination.pathname.startsWith(task.explore.scope) ||
          !/^[a-z][a-z-]{0,29}$/i.test(destination.pathname.slice(task.explore.scope.length)) ||
          destination.pathname === location.pathname) return;
        explorePath = destination.pathname;
      }
      const response = await this.runtime.request(`/conversations/${encodeURIComponent(session.conversationId)}/task`, "POST", {
        event: "claim_operation", taskId: task.id, revision: task.revision, ...(identityToken && { identityToken }), ...(explorePath && { explorePath }),
      }, controller.signal);
      operation = await response.json() as ClaimedOperation;
      if (!current()) return;
      outcome = await adapter(operation, reader, controller.signal, current);
      if (outcome === "navigating" && current()) {
        const destination = operation.target.destination;
        await waitForTransition(controller.signal, () => location.pathname === destination, 3500);
        if (current()) outcome = "unknown";
      }
    } catch { /* A failed or lost claim cannot be retried automatically. */ }
    finally {
      const valid = current();
      controller.abort();
      if (this.executionRun === controller) this.executionRun = undefined;
      if (valid) {
        if (operation && outcome === "observed") void this.updateTask("observe", undefined, operation.highlightActionId, { id: operation.id });
        else if (operation) void this.updateTask("operation_result", undefined, undefined,
          { id: operation.id, outcome: outcome === "local" ? "verified" : "unknown" });
        else {
          this.dockIssue = "Geo could not authorize the interaction.";
          void this.updateTask("pause");
        }
      }
      this.runtime.changed();
    }
  }

  resumeTaskPresentation() {
    if (!this.task?.automatic && !this.task?.clarification && !this.runtime.highlightBusy() && this.taskRoute === location.href && this.screen.state === "enabled" &&
      this.task?.status === "guiding" && this.task.highlight) {
      void this.runtime.highlight(this.task.highlight, this.task.instruction);
    }
  }

  targetClicked(actionId: string, element: Element, event: MouseEvent, policy: HighlightGrant, reader?: InterfaceReader | null) {
    if (policy.transition?.expectedValue !== undefined) return;
    if (policy.canFollowClick) this.rememberTargetClick(actionId, element, event);
    else if (!this.transition && this.task && this.screen.state === "enabled") {
      const revision = this.task.revision, url = location.href;
      const watch = this.transition = new AbortController();
      this.runtime.changed();
      const check = reader?.matchesTransition;
      const candidates = check && policy.transitionCandidates?.filter(target => !check({ target }, watch.signal));
      const condition = check && (policy.transition ? () => check(policy.transition!, watch.signal)
        : candidates?.length ? () => candidates.some(target => check({ target }, watch.signal)) : undefined);
      void waitForTransition(watch.signal, condition).then(ready => {
        if (this.transition === watch) this.transition = undefined;
        if (watch.signal.aborted || this.task?.revision !== revision || this.screen.state !== "enabled" || url !== location.href) return;
        if (ready) void this.updateTask("observe", undefined, actionId);
        else { this.dockIssue = "Couldn’t verify the change. Try the highlighted control again."; this.runtime.changed(); this.runtime.report(this.dockIssue); }
      });
    }
  }

  targetValueChanged(actionId: string, policy: HighlightGrant, reader?: InterfaceReader | null) {
    if (this.taskRequest || !this.task || this.screen.state !== "enabled" || policy.transition?.expectedValue === undefined || !reader?.matchesTransition) return;
    const signal = new AbortController().signal;
    if (reader.matchesTransition(policy.transition, signal)) void this.updateTask("observe", undefined, actionId);
  }

}
