import { createGeoMark, setGeoMarkWorking } from "./companion";
import type { ScreenAccess } from "./screenAccess";
import type { GeoTaskController } from "./taskController";
import type { GuidanceStatus } from "./types";

type DockIcon = "play" | "pointer" | "retry" | "confirm" | "pause" | "pointerOff" | "cancel" | "more" | "expand";
type Controls = [label: string, icon: DockIcon, run: () => void][];
type DockOptions = {
  controller: GeoTaskController;
  screen: ScreenAccess;
  prompting: boolean;
  walkthrough?: GuidanceStatus;
  walkthroughPrompt?: boolean;
  cancelWalkthrough(): void;
  requestScreen(): void;
  revokeScreen(): void;
  highlighting: boolean;
};

export const taskDockCss = `
.geo-dock{position:fixed;bottom:max(16px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);width:max-content;max-width:calc(100vw - 24px);pointer-events:none;z-index:2;font:13px/1.35 system-ui,sans-serif;--dock-bg:#253044;--dock-ink:#f5f7fc;--dock-muted:#c7d0df}
.geo-dock[hidden]{display:none}
.geo-dock-row{display:flex;align-items:center;gap:7px;padding:4px 6px;min-height:42px;border:1px solid #ffffff24;border-radius:24px;background:var(--dock-bg);color:var(--dock-ink);box-shadow:0 6px 22px #172e5940;pointer-events:auto}
.geo-dock-mark{width:32px;height:32px}.geo-dock-status{min-width:0;max-width:185px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12px;font-weight:550}
.geo-dock-actions{display:flex;flex:none;gap:2px;align-items:center}.geo-dock-row button{display:grid;place-items:center;flex:none;width:32px;height:32px;min-height:32px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--dock-muted)}
.geo-dock-row button svg{width:16px;height:16px}.geo-dock-row button:hover,.geo-dock-row button[aria-expanded=true]{background:#ffffff20;color:#fff}
.geo-dock-expanded,.geo-dock-menu{position:absolute;bottom:calc(100% + 9px);left:50%;transform:translateX(-50%);width:min(310px,calc(100vw - 24px));max-height:min(340px,calc(100dvh - 100px));overflow:auto;overscroll-behavior:contain;padding:12px;border:1px solid var(--border);border-radius:18px;background:var(--bg);color:var(--ink);box-shadow:0 12px 36px #11182725;pointer-events:auto}
.geo-dock-expanded p{margin:0 0 10px;font-size:13px;line-height:1.5;overflow-wrap:anywhere;white-space:pre-wrap}
.geo-dock-expanded .geo-prompt-label{font-size:11px;font-weight:650;color:var(--muted);margin-bottom:6px}
.geo-dock-expanded button,.geo-dock-menu button{display:flex;align-items:center;justify-content:space-between;width:100%;height:auto;min-height:38px;text-align:start;font-size:12px;line-height:1.35;padding:9px 11px;border:1px solid var(--border);border-radius:10px;background:var(--surface);color:var(--ink);margin:0;white-space:normal;overflow-wrap:anywhere}
.geo-dock-expanded button+button,.geo-dock-menu button+button{margin-top:6px}.geo-dock-expanded button:hover,.geo-dock-menu button:hover{border-color:var(--brand)}
.geo-dock-expanded button.geo-primary{background:var(--brand);color:var(--on-brand);border-color:transparent;font-weight:600}
.geo-dock-expanded .guidance{padding:0;border:0;margin:0}.geo-dock-expanded .guidance button{margin:6px 0 0}.geo-dock-expanded .guidance p{margin-bottom:8px}
.geo-dock-menu{width:min(220px,calc(100vw - 24px));padding:6px}
.geo-dock-menu button{border:none;background:transparent}.geo-dock-menu button:hover{background:var(--surface)}
.geo-dock[data-state="completed"] .geo-dock-status{color:#a3edc2}
@media(max-width:480px){.geo-dock{bottom:max(16px,env(safe-area-inset-bottom))}.geo-dock-row{gap:4px}.geo-dock-status{max-width:min(145px,35vw)}.geo-dock-row button{width:34px;height:34px;min-height:34px}.geo-dock-expanded,.geo-dock-menu{max-height:calc(100dvh - 90px)}}
`;

export class GeoTaskDock {
  readonly element = document.createElement("div");
  readonly expanded = document.createElement("div");
  private status = document.createElement("span");
  private actions = document.createElement("div");
  private prompt = document.createElement("div");
  private mark = createGeoMark("geo-dock-mark");
  private menu = document.createElement("div");
  private menuToggle: HTMLButtonElement;
  private promptToggle: HTMLButtonElement;
  private promptDismissed = false;
  private panelKey = "";
  private currentWorking = false;
  private controlsKey = "";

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
    this.expanded.id = "geo-task-prompt";
    this.expanded.setAttribute("role", "group");
    this.expanded.setAttribute("aria-label", "Geo task input");
    this.expanded.hidden = true;
    this.menu.className = "geo-dock-menu";
    this.menu.id = "geo-task-options";
    this.menu.hidden = true;
    this.menuToggle = this.button("");
    this.icon(this.menuToggle, "More task controls", "more");
    this.menuToggle.setAttribute("aria-controls", this.menu.id);
    this.menuToggle.setAttribute("aria-expanded", "false");
    this.menuToggle.addEventListener("click", () => {
      const open = this.menu.hidden;
      this.setMenuOpen(open);
      this.syncPrompt();
    });
    this.promptToggle = this.button("");
    this.icon(this.promptToggle, "Task details", "expand");
    this.promptToggle.setAttribute("aria-controls", this.expanded.id);
    this.promptToggle.hidden = true;
    this.promptToggle.addEventListener("click", () => {
      this.promptDismissed = !this.expanded.hidden;
      this.setMenuOpen(false);
      this.syncPrompt();
    });
    this.element.addEventListener("keydown", event => {
      if (event.key === "Escape" && !this.menu.hidden) {
        event.stopPropagation(); this.setMenuOpen(false); this.syncPrompt(); this.menuToggle.focus();
      }
    });
    row.append(this.mark, this.status, this.promptToggle, this.actions);
    this.expanded.append(this.prompt);
    this.element.append(this.expanded, this.menu, row);
  }

  refreshMark() { setGeoMarkWorking(this.mark, this.currentWorking && !this.element.hidden); }

  private setMenuOpen(open: boolean) {
    this.menu.hidden = !open;
    this.menuToggle.setAttribute("aria-expanded", String(open));
  }

  private syncPrompt() {
    this.expanded.hidden = !this.panelKey || this.promptDismissed || !this.menu.hidden;
    this.promptToggle.hidden = !this.panelKey;
    this.promptToggle.setAttribute("aria-expanded", String(!this.expanded.hidden));
  }

  render({ controller, screen, prompting, walkthrough, walkthroughPrompt, cancelWalkthrough, requestScreen, revokeScreen, highlighting }: DockOptions) {
    const task = controller.task;
    this.element.hidden = !controller.active && !walkthrough;
    if (this.element.hidden) { this.currentWorking = false; this.refreshMark(); this.setMenuOpen(false); this.panelKey = ""; this.promptDismissed = false; this.syncPrompt(); return; }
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
      if (!walkthroughPrompt) controls.push(["Cancel walkthrough", "cancel", cancelWalkthrough]);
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
    // Keep task interruption controls visible; secondary controls stay accessible.
    const cancel = controls.find(([label]) => /^(Cancel|Dismiss)/.test(label));
    const primary = controls.find(([label]) => !/^(Cancel|Dismiss|Turn off|Pause|Take control)/.test(label))
      ?? controls.find(([label]) => label === "Take control")
      ?? controls.find(([label]) => label === "Pause guidance");
    const pause = !clarification && controls.find(([label]) => label === "Pause guidance");
    const direct = [...new Set([clarification ? undefined : primary, pause || undefined, cancel].filter((item): item is Controls[number] => !!item))];
    const secondary = controls.filter(item => !direct.includes(item));
    const key = JSON.stringify([direct.map(item => item[0]), secondary.map(item => item[0])]);
    if (this.controlsKey !== key) {
      this.controlsKey = key;
      this.setMenuOpen(false);
      this.actions.replaceChildren(...direct.map(([label, glyph, run]) => {
        const control = this.button("");
        this.icon(control, label, glyph);
        control.addEventListener("click", run);
        return control;
      }));
      this.menu.replaceChildren(...secondary.map(([label, , run]) => {
        const control = this.button(label);
        control.addEventListener("click", () => { this.setMenuOpen(false); this.syncPrompt(); run(); });
        return control;
      }));
      if (secondary.length) this.actions.insertBefore(this.menuToggle, this.actions.lastChild);
    }
    const detailsOnly = !approval && !clarification && !intervention && !unknown && !prompting && !walkthroughPrompt && message.length > 24;
    const promptKey = approval ? "approval" : clarification ? JSON.stringify(clarification) : intervention ? task?.instruction ?? "" : unknown ? "unknown" : detailsOnly ? `detail:${message}` : "";
    if (this.prompt.dataset.key !== promptKey) {
      this.prompt.dataset.key = promptKey;
      this.prompt.replaceChildren();
      if (promptKey) {
        const heading = document.createElement("p");
        heading.className = "geo-prompt-label";
        heading.textContent = approval ? "Execution approval" : clarification ? "Geo needs your input" : "Task details";
        this.prompt.append(heading);
        const text = document.createElement("p");
        text.textContent = approval ? "Allow Geo to perform the approved steps for this task?"
          : clarification ? clarification.prompt : unknown ? "The previous interaction may already have happened." : detailsOnly ? message : task?.instruction ?? "";
        this.prompt.append(text);
        if (approval) {
          const allow = this.button("Allow Geo to act");
          allow.classList.add("geo-primary");
          const deny = this.button("Cancel");
          allow.addEventListener("click", () => controller.authorizeOffer());
          deny.addEventListener("click", () => controller.cancelOffer());
          this.prompt.append(allow, deny);
          queueMicrotask(() => { if (allow.isConnected) allow.focus(); });
        }
        if (!approval && clarification) for (const choice of clarification.choices) {
          const button = this.button(choice.label);
          button.disabled = working;
          button.addEventListener("click", () => { button.disabled = true; void controller.answerClarification(clarification.id, choice.id); });
          this.prompt.append(button);
        }
        if (clarification) queueMicrotask(() => this.prompt.querySelector("button")?.focus());
      }
    }
    if (clarification && !approval) this.prompt.querySelectorAll("button").forEach(control => { control.disabled = working; });
    const panelKey = [promptKey, prompting ? "screen-access" : "", walkthroughPrompt ? "walkthrough-navigation" : ""].filter(Boolean).join("|");
    if (panelKey !== this.panelKey) { this.panelKey = panelKey; this.promptDismissed = detailsOnly; this.setMenuOpen(false); }
    this.syncPrompt();
    this.currentWorking = working || state === "preparing" && !approval && !prompting;
    this.refreshMark();
    this.element.dataset.state = state;
    this.status.title = message;
    if (this.status.textContent !== message) this.status.textContent = message;
  }
}
