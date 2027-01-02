import { createGeoMark, setGeoMarkWorking } from "./companion";
import type { ScreenAccess } from "./screenAccess";
import type { GeoTaskController } from "./taskController";
import type { DeliveredGeoAgent, GuidanceStatus } from "./types";

type DockIcon = "play" | "pointer" | "retry" | "confirm" | "pause" | "pointerOff" | "cancel" | "more" | "expand" | "compass" | "chat" | "send";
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
.geo-dock-expanded form input{width:100%;box-sizing:border-box;margin:0 0 6px;padding:9px;border:1px solid var(--border);border-radius:10px;background:var(--surface);color:var(--ink)}
.geo-dock-expanded form{margin-bottom:6px}
.geo-dock-expanded .geo-prompt-label{font-size:11px;font-weight:650;color:var(--muted);margin-bottom:6px}
.geo-dock-expanded button,.geo-dock-menu button{display:flex;align-items:center;justify-content:space-between;width:100%;height:auto;min-height:38px;text-align:start;font-size:12px;line-height:1.35;padding:9px 11px;border:1px solid var(--border);border-radius:10px;background:var(--surface);color:var(--ink);margin:0;white-space:normal;overflow-wrap:anywhere}
.geo-dock-expanded button+button,.geo-dock-menu button+button{margin-top:6px}.geo-dock-expanded button:hover,.geo-dock-menu button:hover{border-color:var(--brand)}
.geo-dock-expanded button.geo-primary{background:var(--brand);color:var(--on-brand);border-color:transparent;font-weight:600}
.geo-dock-expanded .guidance{padding:0;border:0;margin:0}.geo-dock-expanded .guidance button{margin:6px 0 0}.geo-dock-expanded .guidance p{margin-bottom:8px}
.geo-dock-menu{width:min(220px,calc(100vw - 24px));padding:6px}
.geo-dock-menu button{border:none;background:transparent}.geo-dock-menu button:hover{background:var(--surface)}
.geo-dock[data-state="idle"]{bottom:max(var(--geo-dock-offset,16px),env(safe-area-inset-bottom));width:min(var(--geo-dock-width,440px),calc(100vw - 24px))}
.geo-dock-shell{display:contents}
.geo-dock-conversation-slot{display:none}
.geo-dock[data-state="idle"] .geo-dock-shell{display:block;overflow:hidden;border:1px solid #ffffff24;border-radius:var(--geo-dock-radius,24px);background:var(--dock-bg);color:var(--dock-ink);box-shadow:0 6px 22px #172e5940;pointer-events:auto}
.geo-dock[data-state="idle"] .geo-dock-row{min-height:50px;padding:5px 8px;border:0;border-radius:0;gap:8px;background:transparent;box-shadow:none}
.geo-dock[data-state="idle"] .geo-dock-conversation-slot{display:block;max-height:0;overflow:hidden;opacity:0;visibility:hidden;pointer-events:none}
.geo-dock[data-state="idle"][data-conversation-open="true"] .geo-dock-conversation-slot{max-height:min(430px,max(0px,calc(100dvh - max(var(--geo-dock-offset,16px),env(safe-area-inset-bottom)) - 68px)));opacity:1;visibility:visible;pointer-events:auto}
.geo-dock[data-state="idle"][data-conversation-open="true"] .geo-dock-row{border-top:1px solid var(--dock-line,#ffffff24)}
.geo-dock[data-state="idle"] .screen-access[aria-pressed="true"]{color:var(--brand);box-shadow:none}
@media(prefers-reduced-motion:no-preference){.geo-dock[data-state="idle"] .geo-dock-conversation-slot{transition:max-height 250ms cubic-bezier(.2,.75,.25,1),opacity 130ms ease,visibility 0s 250ms}.geo-dock[data-state="idle"][data-conversation-open="true"] .geo-dock-conversation-slot{transition:max-height 250ms cubic-bezier(.2,.75,.25,1),opacity 180ms 70ms ease,visibility 0s}}

.geo-dock[data-state="idle"][data-preset="light"]{--dock-bg:#fff;--dock-ink:#172033;--dock-muted:#54647d;--dock-line:#d7deea}
.geo-dock[data-state="idle"][data-preset="light"] .geo-dock-shell{border-color:#d7deea}
.geo-dock[data-state="idle"][data-preset="glass"] .geo-dock-shell{background:#233149cc;backdrop-filter:blur(18px);border-color:#ffffff44}
.geo-dock[data-state="idle"][data-preset="gradient"] .geo-dock-shell{background:linear-gradient(115deg,#253044,#314a79);border-color:#ffffff40}
.geo-dock-command{flex:1;display:flex;align-items:center;min-width:0;gap:4px}.geo-dock-row .geo-dock-command{border:0;padding:0;background:transparent}.geo-dock-row .geo-dock-command input{background:transparent;color:var(--dock-ink);min-height:36px;padding:4px 2px;flex:1;font-size:13px;outline-offset:0}.geo-dock-row .geo-dock-command input:focus-visible{outline:0;box-shadow:none}.geo-dock-row .geo-dock-command input::placeholder{color:var(--dock-muted)}
.geo-dock-row .geo-dock-command .geo-command-send{background:var(--brand);color:var(--on-brand);width:34px;height:34px}
.geo-dock[data-state="idle"][data-preset="light"] .geo-dock-row button:not(.geo-command-send):hover{background:#e9eef7;color:#172033}
.geo-dock[data-state="completed"] .geo-dock-status{color:#a3edc2}

/* Prompt and compact task row share the same expanding shell. */
.geo-dock[data-prompt-open="true"]{width:min(var(--geo-dock-width,440px),calc(100vw - 24px))}
.geo-dock[data-prompt-open="true"] .geo-dock-shell{display:block;overflow:hidden;border:1px solid #ffffff24;border-radius:var(--geo-dock-radius,24px);background:var(--dock-bg);color:var(--dock-ink);box-shadow:0 6px 22px #172e5940;pointer-events:auto}
.geo-dock[data-prompt-open="true"] .geo-dock-row{border:0;border-top:1px solid var(--dock-line,#ffffff24);border-radius:0;box-shadow:none;background:transparent}
.geo-dock[data-prompt-open="true"] .geo-dock-expanded{position:static;transform:none;width:100%;max-height:min(340px,calc(100dvh - 100px));padding:18px;overflow:auto;border:0;border-radius:0;box-shadow:none;background:transparent;color:var(--dock-ink);--ink:var(--dock-ink);--muted:var(--dock-muted);--border:var(--dock-line,#ffffff24);--surface:color-mix(in srgb,var(--dock-ink) 7%,transparent)}
.geo-dock[data-preset="light"][data-prompt-open="true"]{--dock-bg:#fff;--dock-ink:#172033;--dock-muted:#54647d;--dock-line:#d7deea}
.geo-dock[data-preset="light"][data-prompt-open="true"] .geo-dock-shell{border-color:#d7deea}
.geo-dock[data-preset="glass"][data-prompt-open="true"] .geo-dock-shell{background:#233149cc;backdrop-filter:blur(18px)}
.geo-dock[data-preset="gradient"][data-prompt-open="true"] .geo-dock-shell{background:linear-gradient(115deg,#253044,#314a79)}
.geo-dock[data-prompt-open="true"] .geo-dock-expanded button:not(.geo-primary):not(.guide-action){background:transparent;color:var(--dock-ink);border-color:var(--dock-line,#ffffff24)}
.geo-dock[data-prompt-open="true"] .geo-dock-expanded button:hover{border-color:var(--brand)}
@media(prefers-reduced-motion:no-preference){.geo-dock[data-prompt-open="true"] .geo-dock-expanded{animation:geo-prompt-reveal 200ms ease-out}@keyframes geo-prompt-reveal{from{opacity:0;max-height:0;padding-top:0;padding-bottom:0}to{opacity:1;max-height:min(340px,calc(100dvh - 100px));padding-top:18px;padding-bottom:18px}}}

@media(max-width:480px){.geo-dock{bottom:max(16px,env(safe-area-inset-bottom))}.geo-dock-row{gap:4px}.geo-dock-status{max-width:min(145px,35vw)}.geo-dock-row button{width:34px;height:34px;min-height:34px}.geo-dock-expanded,.geo-dock-menu{max-height:calc(100dvh - 90px)}}
`;

export class GeoTaskDock {
  readonly element = document.createElement("div");
  readonly expanded = document.createElement("div");
  private shell = document.createElement("div");
  private conversation = document.createElement("div");
  private idle = document.createElement("form");
  readonly commandInput = document.createElement("input");
  private idleSend!: HTMLButtonElement;
  private idleCancel!: HTMLButtonElement;
  private idleEnabled = false;
  private idleBusy = false;
  private status = document.createElement("span");
  private actions = document.createElement("div");
  private prompt = document.createElement("div");
  private mark = createGeoMark("geo-dock-mark");
  private menu = document.createElement("div");
  private menuToggle: HTMLButtonElement;
  private promptToggle: HTMLButtonElement;
  private promptDismissed = false;
  private panelKey = "";
  private standalonePrompt = false;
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
    this.idle.hidden = true;
    row.append(this.mark, this.status, this.promptToggle, this.actions, this.idle);
    this.expanded.append(this.prompt);
    this.shell.className = "geo-dock-shell";
    this.conversation.className = "geo-dock-conversation-slot";
    this.conversation.inert = true;
    this.shell.append(this.conversation, this.expanded, row);
    this.element.append(this.menu, this.shell);
  }

  configureIdle(appearance: DeliveredGeoAgent["configuration"]["appearance"], actions: {
    submit(value: string): Promise<void>; resources(): void; open(): void; screen: HTMLButtonElement; cancel(): void;
  }) {
    this.idleEnabled = appearance.presentation !== "side";
    const config = appearance.dock;
    this.element.dataset.preset = config?.preset ?? "dark";
    this.element.style.setProperty("--geo-dock-width", `${config?.width ?? 440}px`);
    this.element.style.setProperty("--geo-dock-radius", `${config?.radius ?? 24}px`);
    this.element.style.setProperty("--geo-dock-offset", `${config?.offset ?? 16}px`);
    this.idle.className = "geo-dock-command";
    this.commandInput.placeholder = appearance.placeholder === "Ask a question…" ? "What would you like to do?" : appearance.placeholder;
    this.commandInput.setAttribute("aria-label", "Geo command");
    this.commandInput.maxLength = 1000;
    this.commandInput.autocomplete = "off";
    const resources = this.button("");
    this.icon(resources, "Explore resources", "compass");
    resources.hidden = config?.showResources === false;
    resources.addEventListener("click", actions.resources);
    this.commandInput.addEventListener("click", actions.open);
    this.commandInput.setAttribute("aria-controls", "geo-agent-panel");
    this.idleSend = this.button("");
    this.icon(this.idleSend, "Send command", "send");
    this.idleSend.className = "geo-command-send";
    this.idleSend.type = "submit";
    this.idleCancel = this.button("");
    this.icon(this.idleCancel, "Cancel response", "cancel");
    this.idleCancel.hidden = true;
    this.idleCancel.addEventListener("click", actions.cancel);
    this.idle.append(this.commandInput, resources, actions.screen, this.idleSend, this.idleCancel);
    this.idle.addEventListener("submit", event => {
      event.preventDefault();
      const value = this.commandInput.value.trim();
      if (!value || this.idleBusy || this.standalonePrompt) return;
      this.commandInput.value = "";
      void actions.submit(value).catch(() => { this.commandInput.value = value; });
    });
  }

  attachConversation(panel: HTMLElement) {
    this.conversation.append(panel);
  }

  setConversationOpen(open: boolean) {
    this.element.dataset.conversationOpen = String(open);
    this.conversation.inert = !open;
    this.commandInput.setAttribute("aria-expanded", String(open));
  }

  setIdleBusy(busy: boolean) {
    this.idleBusy = busy;
    if (this.idleSend) { this.idleSend.disabled = busy || this.standalonePrompt; this.idleSend.hidden = busy; this.idleCancel.hidden = !busy; }
    if (this.element.dataset.state === "idle") { this.currentWorking = busy; this.refreshMark(); }
  }

  refreshMark() { setGeoMarkWorking(this.mark, this.currentWorking && !this.element.hidden); }

  private setMenuOpen(open: boolean) {
    this.menu.hidden = !open;
    this.menuToggle.setAttribute("aria-expanded", String(open));
  }

  setStandalonePrompt(open: boolean) {
    this.standalonePrompt = open;
    this.commandInput.readOnly = open;
    if (this.idleSend) this.idleSend.disabled = open || this.idleBusy;
    if (open) this.setMenuOpen(false);
    this.syncPrompt();
  }

  private syncPrompt() {
    this.expanded.hidden = !(this.standalonePrompt || this.panelKey && !this.promptDismissed) || !this.menu.hidden;
    this.element.dataset.promptOpen = String(!this.expanded.hidden);
    this.promptToggle.hidden = !this.panelKey;
    this.promptToggle.setAttribute("aria-expanded", String(!this.expanded.hidden));
  }

  render({ controller, screen, prompting, walkthrough, walkthroughPrompt, cancelWalkthrough, requestScreen, revokeScreen, highlighting }: DockOptions) {
    const task = controller.task;
    const active = controller.active || !!walkthrough;
    this.element.hidden = !active && !this.idleEnabled;
    this.idle.hidden = active || !this.idleEnabled;
    if (active) this.setConversationOpen(false);
    this.status.hidden = !active;
    this.actions.hidden = !active;
    this.element.setAttribute("aria-label", active ? "Geo guidance dock" : "Geo command dock");
    if (!active) { this.element.dataset.state = "idle"; this.currentWorking = this.idleBusy; this.refreshMark(); this.setMenuOpen(false); this.panelKey = ""; this.promptDismissed = false; this.syncPrompt(); return; }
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
        if (!approval && clarification?.input) {
          const form = document.createElement("form");
          const field = document.createElement("input");
          field.type = "text";
          field.inputMode = clarification.input.type === "number" ? "decimal" : "text";
          field.maxLength = clarification.input.maxLength;
          field.required = true;
          field.autocomplete = "off";
          field.setAttribute("aria-label", "Value for this step");
          field.placeholder = "Enter value";
          const submit = this.button("Use this value");
          submit.type = "submit";
          submit.classList.add("geo-primary");
          form.append(field, submit);
          form.addEventListener("submit", event => {
            event.preventDefault();
            if (field.value.trim()) void controller.answerClarification(clarification.id, "visitor", field.value);
          });
          this.prompt.append(form);
        }
        if (!approval && clarification) for (const choice of clarification.choices) {
          const button = this.button(choice.label);
          button.disabled = working;
          button.addEventListener("click", () => {
            button.disabled = true;
            if (choice.value === undefined) void controller.answerClarification(clarification.id, choice.id);
            else void controller.answerClarification(clarification.id, choice.id, choice.value);
          });
          this.prompt.append(button);
        }
        if (clarification) queueMicrotask(() => (this.prompt.querySelector("input") ?? this.prompt.querySelector("button"))?.focus());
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
