import type { ScreenAccess } from "./screenAccess";
import type { GeoTaskController } from "./taskController";
import type { GuidanceStatus } from "./types";

type DockIcon = "play" | "pointer" | "retry" | "confirm" | "pause" | "pointerOff" | "cancel";
type Controls = [label: string, icon: DockIcon, run: () => void][];
type DockOptions = {
  controller: GeoTaskController;
  screen: ScreenAccess;
  prompting: boolean;
  walkthrough?: GuidanceStatus;
  cancelWalkthrough(): void;
  requestScreen(): void;
  revokeScreen(): void;
  highlighting: boolean;
};

export const taskDockCss = `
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

export class GeoTaskDock {
  readonly element = document.createElement("div");
  readonly expanded = document.createElement("div");
  private status = document.createElement("span");
  private actions = document.createElement("div");
  private prompt = document.createElement("div");

  constructor(
    private icon: (control: HTMLButtonElement, label: string, icon: DockIcon) => void,
    private button: (label: string) => HTMLButtonElement,
  ) {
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

  render({ controller, screen, prompting, walkthrough, cancelWalkthrough, requestScreen, revokeScreen, highlighting }: DockOptions) {
    const task = controller.task;
    this.element.hidden = !controller.active && !walkthrough;
    if (this.element.hidden) return;
    const working = controller.working || !!task && highlighting;
    const paused = task?.status === "paused";
    const blocked = task?.status === "blocked";
    const access = !!(task?.highlight || task?.needsObservation) && screen.state !== "enabled";
    const confirm = task?.status === "guiding" && task.canConfirm && !working && !access;
    const intervention = !!(confirm && task?.execution);
    const approval = controller.awaitingExecutionConsent;
    const unknown = !!task?.uncertain;
    const clarification = task?.clarification;
    let message = task?.instruction || "Geo is guiding you";
    let state = "guiding";
    const controls: Controls = [];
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
      if (clarification) { state = "clarification"; message = "Your input is required."; }
      else if (paused) { state = "paused"; message = unknown ? "Interaction unverified. Take control to check the result." : task.execution ? "Execution paused" : "Guidance paused"; }
      else if (working) {
        state = task.automatic ? "executing" : "observing";
        message = task.execution && task.instruction ? task.instruction : "Checking the interface…";
      } else if (access || blocked || controller.dockIssue) {
        state = "blocked";
        message = access ? "Geo needs screen access" : controller.dockIssue || task.reason || "Couldn’t verify the next step";
      } else if (intervention) { state = "intervention"; message = "Your action is required."; }
      else if (confirm) { state = "confirmation"; message = task.highlight ? "Confirm when you’ve finished this step" : message; }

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
        const button = this.button("");
        this.icon(button, label, glyph);
        button.addEventListener("click", run);
        return button;
      }));
    }
    const promptKey = approval ? "approval" : clarification ? JSON.stringify(clarification) : intervention ? task?.instruction ?? "" : unknown ? "unknown" : "";
    if (this.prompt.dataset.key !== promptKey) {
      this.prompt.dataset.key = promptKey;
      this.prompt.replaceChildren();
      if (promptKey) {
        const text = document.createElement("p");
        text.textContent = approval ? "Allow Geo to perform the approved steps for this task?"
          : clarification ? clarification.prompt : unknown ? "The previous interaction may already have happened." : task?.instruction ?? "";
        this.prompt.append(text);
        if (approval) {
          const allow = this.button("Allow Geo to act");
          const deny = this.button("Cancel");
          allow.addEventListener("click", () => controller.authorizeOffer());
          deny.addEventListener("click", () => controller.cancelOffer());
          this.prompt.append(allow, deny);
          queueMicrotask(() => { if (allow.isConnected) allow.focus(); });
        }
        if (clarification) for (const choice of clarification.choices) {
          const button = this.button(choice.label);
          button.addEventListener("click", () => void controller.answerClarification(clarification.id, choice.id));
          this.prompt.append(button);
        }
        if (clarification) queueMicrotask(() => this.prompt.querySelector("button")?.focus());
      }
    }
    this.expanded.hidden = !(promptKey || prompting || walkthrough?.state === "navigate");
    this.element.dataset.state = state;
    if (this.status.textContent !== message) this.status.textContent = message;
  }
}
