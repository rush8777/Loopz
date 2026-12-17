import type { ClaimedOperation } from "./executionAdapter";
import { waitForTransition } from "./transition";
import { ScreenAccess, type ScreenAvailability, type SiteScreenConsent } from "./screenAccess";
import { completedActions } from "./actions";
import { applyThemeStyles, mountThemePresentation } from "../runtime/ThemeStyles";
export { createGeoGuidance } from "../runtime/GeoGuidance";
import type { AdaptiveTaskAction, AdaptiveTaskView, DeliveredGeoAgent, GeoAgentMountOptions, GeoAgentRuntime, GuideRecommendationAction, HighlightRecommendationAction, GuidanceStatus } from "./types";

interface Citation { documentId: string; title: string; url: string | null }
interface Answer { schemaVersion: number; messageId: string; message: string; citations: Citation[]; actions?: unknown; requiresScreen?: true }
interface Turn { requestId: string; question: string; answer?: Answer; partial?: string; feedback?: string; error?: string }
interface StoredSession { token: string; verified: boolean; conversationId?: string }

const styles = `
.geo-dock{position:fixed;bottom:max(16px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:6px;max-width:calc(100vw - 24px);width:max-content;padding:4px 6px;border-radius:22px;background:var(--bg);color:var(--ink);border:1px solid var(--border);box-shadow:0 6px 24px #11182722;pointer-events:auto;font:13px/1.35 system-ui,sans-serif;z-index:2}
.geo-dock[hidden]{display:none}.geo-dock-mark{display:grid;place-items:center;flex:none;background:var(--brand);color:var(--on-brand);width:24px;height:24px;border-radius:50%;font-weight:700}.geo-dock-status{min-width:0;max-width:170px;overflow-wrap:anywhere;font-size:12px}.geo-dock-actions{display:flex;flex:none;gap:1px;align-items:center}.geo-dock button{display:grid;place-items:center;flex:none;width:28px;height:28px;min-height:28px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--muted)}.geo-dock button svg{width:16px;height:16px}.geo-dock button:hover{background:var(--surface);color:var(--ink)}.geo-dock[data-state="working"] .geo-dock-mark{animation:geo-dock-pulse 1.3s ease-in-out infinite}@keyframes geo-dock-pulse{50%{opacity:.55}}@media(prefers-reduced-motion:reduce){.geo-dock-mark{animation:none!important}}@media(max-width:480px){.geo-dock{bottom:max(76px,calc(env(safe-area-inset-bottom) + 60px));gap:4px}.geo-dock-status{max-width:min(170px,42vw)}.geo-dock button{width:32px;height:32px}}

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

function create<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function button(text: string, className?: string) {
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
  unhelpful: "M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88ZM17 14V2",
};

function setButtonIcon(control: HTMLButtonElement, label: string, icon: keyof typeof iconPaths) {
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

function safeUrl(value: string | null | undefined, protocols: string[]): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return protocols.includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

function tokenPayload(token: string): { sub?: string; exp?: number } {
  try { return JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); }
  catch { return {}; }
}

function usable(session: StoredSession) {
  return Number(tokenPayload(session.token).exp) * 1000 > Date.now() + 20_000;
}

class GeoRequestError extends Error {
  constructor(readonly code: string, readonly status: number) { super(code); }
}

const guidanceLive = (state: GuidanceStatus["state"]) => ["starting", "navigate", "started", "waiting"].includes(state);
const guidanceMessage: Partial<Record<GuidanceStatus["state"], string>> = {
  starting: "Preparing walkthrough…", waiting: "The walkthrough is waiting for the next step.",
  completed: "Your walkthrough is complete.", cancelled: "The walkthrough was cancelled.",
  expired: "This walkthrough expired. Ask for fresh guidance.",
};

async function readFrames(response: Response, onDelta: (text: string) => void): Promise<Answer> {
  if (!response.body) throw new Error("empty_response");
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  let answer: Answer | undefined;
  const consume = (line: string) => {
    if (!line.trim()) return;
    const frame = JSON.parse(line);
    if (frame.type === "delta" && typeof frame.text === "string") onDelta(frame.text);
    if (frame.type === "complete" && frame.result?.schemaVersion === 1) answer = frame.result as Answer;
    if (frame.type === "error") throw new GeoRequestError(frame.code, 502);
  };
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      pending += value;
      if (pending.length > 100_000) throw new Error("response_limit");
      const lines = pending.split("\n");
      pending = lines.pop() ?? "";
      lines.forEach(consume);
    }
    if (pending) consume(pending);
    if (!answer) throw new Error("incomplete_response");
    return answer;
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

function onBrand(color: string) {
  const channel = (offset: number) => {
    const value = parseInt(color.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return channel(1) * 0.2126 + channel(3) * 0.7152 + channel(5) * 0.0722 > 0.179 ? "#000" : "#fff";
}

class GeoAgentWidget implements GeoAgentRuntime {
  private host = create("div");
  private launcher = button("", "launcher");
  private panel = create("section");
  private messages = create("div", undefined, "messages");
  private status = create("p", "", "status");
  private dock = create("div", undefined, "geo-dock");
  private dockStatus = create("span", undefined, "geo-dock-status");
  private dockActions = create("div", undefined, "geo-dock-actions");
  private dockIssue = "";
  private dockTerminal = "";
  private dockTimer?: number;
  private guidancePanel = create("div", undefined, "guidance");
  private guidance: GuidanceStatus = { state: "idle" };
  private conflict?: GuideRecommendationAction;
  private acceptedActions = new Set<string>();
  private actionPending = false;
  private highlight?: AbortController;
  private highlightVisible = false;
  private collapsedForHighlight = false;
  private taskKey: string | null;
  private task?: Pick<AdaptiveTaskView, "id" | "revision" | "expiresAt"> & Partial<AdaptiveTaskView>;
  private taskRequest?: AbortController;
  private transition?: AbortController;
  private queuedTaskEvent?: "pause" | "cancel" | "take_control";
  private executionRun?: AbortController;
  private taskExpiry?: number;
  private taskRoute?: string;
  private taskArrival?: string;
  private hasStartedGuidance = false;
  private announcement = create("span");
  private input = create("input");
  private submitButton = button("", "icon-button");
  private cancelButton = button("Stop");
  private screenButton = button("", "icon-button screen-access");
  private screenNotice = create("div", undefined, "guidance");
  private screen: ScreenAccess;
  private screenBusy = false;
  private screenKey: string | null;
  private afterScreenConsent?: () => void;
  private conversationOpening: Promise<string> | null = null;
  private newButton = button("", "icon-button");
  private lifecycle = new AbortController();
  private pending: { requestId: string; controller: AbortController } | null = null;
  private session: StoredSession | null = null;
  private authentication: Promise<StoredSession> | null = null;
  private turns: Turn[] = [];
  private restored = false;
  private screenContextRoute?: string;
  private screenRequest?: AbortController;
  private verifiedRoute = location.href;
  private rejectedSession?: StoredSession;
  private checkedIdentity = false;
  private opening = false;
  private destroyed = false;
  private storageKey: string | null;
  private base: string;

  constructor(private delivery: DeliveredGeoAgent, private options: GeoAgentMountOptions) {
    const { appearance, persistence } = delivery.configuration;
    const scope = JSON.stringify([options.siteId, delivery.id, delivery.versionId, options.ownerKey]);
    this.storageKey = !options.preview && persistence === "tab" ? "movcues:geo-agent:" + scope : null;
    this.taskKey = !options.preview ? "movcues:geo-task:" + scope : null;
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
        if (typeof saved?.withdrawn === "string") this.screen.rememberWithdrawal(saved.withdrawn);
        else if (saved?.expiresAt > Date.now() && saved.session?.conversationId && usable(saved.session)) this.session ??= saved.session;
        else if (saved) sessionStorage.removeItem(this.screenKey);
      }
      if (this.taskKey) {
        const saved = JSON.parse(sessionStorage.getItem(this.taskKey) ?? "null");
        if (saved?.task.expiresAt > Date.now() && saved.session?.conversationId && usable(saved.session)) {
          this.task = saved.task;
          this.session = saved.session;
          this.armTaskExpiry();
        } else if (saved) sessionStorage.removeItem(this.taskKey);
      }
    } catch { /* Storage may be unavailable. */ }
    this.session ??= options.guidanceVisitor ?? null;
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
      applyThemeStyles(this.host, { width: "md", theme: { siteTheme: theme, spacing: theme.spacing,
        primary: color, background: theme.colors.background, foreground: theme.colors.text, borderRadius: "md" } });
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
    this.screenNotice.append(create("p", "Allow Geo to read approved controls and their permitted state on eligible pages of this website during this session? You can turn access off at any time. Geo reads neither screenshots nor form contents."),
      button("Allow for this website"), button("Keep off"));
    const [allow, deny] = this.screenNotice.querySelectorAll("button");
    allow.addEventListener("click", () => void this.enableScreen());
    deny.addEventListener("click", () => {
      this.dismissScreenPrompt();
      if (this.screenBusy) this.screen.clear();
      this.setStatus("Screen access stayed off. You can still ask Geo for directions.");
      this.renderDock();
      if (!this.panel.hidden) this.screenButton.focus();
    });
    this.screenButton.addEventListener("click", () => {
      if (this.screen.state === "enabled" || this.screen.siteConsent) {
        this.screenRequest?.abort();
        this.screen.clear();
        this.persistScreenConsent();
      }
      else if (this.screenNotice.hidden) this.promptScreenAccess();
      else { this.dismissScreenPrompt(); this.renderDock(); }
    });
    this.renderScreen();
    const controls = create("div", undefined, "header-controls");
    controls.append(this.screenButton, this.newButton, close);
    header.append(title, controls);
    this.messages.setAttribute("role", "log");
    this.messages.setAttribute("aria-label", "Chat messages");
    this.messages.setAttribute("aria-live", "off");
    this.guidancePanel.hidden = true;
    this.status.setAttribute("role", "status");
    this.input.placeholder = appearance.placeholder;
    this.input.maxLength = 1000;
    this.input.required = true;
    this.input.setAttribute("aria-label", "Your message");
    this.input.autocomplete = "off";
    setButtonIcon(this.submitButton, "Send", "send");
    this.submitButton.type = "submit";
    this.cancelButton.hidden = true;
    this.cancelButton.addEventListener("click", () => this.cancel());
    const form = create("form");
    form.addEventListener("submit", event => {
      event.preventDefault();
      const value = this.input.value.trim();
      if (value && !this.pending && !this.opening) { this.input.value = ""; void this.send(value); }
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
    this.panel.addEventListener("keydown", event => {
      if (!options.preview && event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        event.stopPropagation();
        if (this.highlight) { if (this.task) this.dockIssue = "Highlight dismissed."; this.transition?.abort(); this.endHighlight(); }
        this.toggle(false);
      }
    });
    if (options.preview) {
      this.input.disabled = true;
      this.submitButton.disabled = true;
      this.launcher.disabled = true;
      this.newButton.disabled = true;
      close.disabled = true;
      this.turns = [{ requestId: "preview", question: "How do I create an invoice?",
        answer: { schemaVersion: 1, messageId: "preview", message: "Open Billing and create a new invoice.", citations: [] } }];
    }
    this.render();
    if (options.guidance) this.guidanceChanged(options.guidance.status(), false);
    this.dock.hidden = true;
    this.dock.dataset.movcuesGuidanceDock = "";
    this.dock.setAttribute("role", "region");
    this.dock.setAttribute("aria-label", "Geo guidance dock");
    this.dockStatus.setAttribute("role", "status");
    const mark = create("span", "G", "geo-dock-mark"); mark.setAttribute("aria-hidden", "true");
    this.dock.append(mark, this.dockStatus, this.dockActions);
    root.append(style, this.panel, this.launcher, this.dock);
    this.renderDock();
    this.panel.classList.add("panel");
    mountThemePresentation(this.panel, root, theme?.presentations?.geo_agent);
    if (this.panel.classList.contains("movcues-widget")) this.launcher.classList.add("movcues-widget");
    (document.body ?? document.documentElement).append(this.host);
    // A persisted adaptive task must resume even when the launcher is collapsed.
    if (this.task && !options.preview) void this.restore();
  }

  private renderScreen() {
    if (this.destroyed) return;
    const state = this.screen.state;
    if (state !== "enabled") { this.executionRun?.abort(); this.transition?.abort(); if (this.highlight) this.endHighlight(); }
    const consent = state === "enabled" || !!this.screen.siteConsent;
    const label = consent ? "Turn off screen access" : state === "unavailable" ? "Screen access unavailable" : "Turn on screen access";
    this.screenButton.disabled = this.screenBusy || state === "unavailable" && !consent;
    setButtonIcon(this.screenButton, label, consent ? "pointer" : "pointerOff");
    this.screenButton.setAttribute("aria-pressed", String(consent));
    if (state === "unavailable") this.dismissScreenPrompt();
    else if (state === "enabled") this.screenNotice.hidden = true;
    this.renderDock();
  }

  private dismissScreenPrompt() {
    this.afterScreenConsent = undefined;
    this.screenNotice.hidden = true;
  }

  private promptScreenAccess(after?: () => void) {
    if (this.screenBusy) return;
    if (this.screen.state === "unavailable") {
      this.setStatus("Screen access is unavailable on this page. You can still ask Geo for directions.");
      return;
    }
    this.afterScreenConsent = after;
    this.screenNotice.hidden = false;
    if (this.panel.hidden) this.toggle(true, true);
    this.renderDock();
    this.screenNotice.querySelector("button")?.focus();
  }

  private async enableScreen() {
    if (this.screenBusy || this.screenNotice.hidden) return;
    const url = location.href;
    this.screenRequest?.abort();
    this.screenBusy = true;
    this.renderScreen();
    try {
      const conversationId = await this.conversation();
      if (this.screenNotice.hidden || this.destroyed || url !== location.href) return;
      await this.screen.enable({ conversationId, token: this.session!.token }, url);
      if (!this.destroyed && url === location.href && this.screen.state === "enabled") {
        this.persistScreenConsent();
        this.setStatus("Screen access enabled for eligible pages on this website.");
        const resume = this.afterScreenConsent;
        this.afterScreenConsent = undefined;
        if (resume) resume();
        else this.resumeTaskPresentation();
      }
    } catch {
      if (!this.destroyed && url === location.href && !this.screenNotice.hidden)
        this.setStatus("Screen access is unavailable. You can still ask Geo for directions.");
    } finally {
      this.screenBusy = false;
      this.dismissScreenPrompt();
      this.renderScreen();
      if (!this.panel.hidden && !this.destroyed) this.screenButton.focus();
    }
  }

  private persistScreenConsent() {
    if (!this.screenKey) return;
    try {
      const consent = this.screen.siteConsent;
      if (consent && this.session?.conversationId) sessionStorage.setItem(this.screenKey, JSON.stringify({ session: this.session, expiresAt: consent.expiresAt }));
      else if (this.screen.withdrawnConsent) sessionStorage.setItem(this.screenKey, JSON.stringify({ withdrawn: this.screen.withdrawnConsent }));
      else sessionStorage.removeItem(this.screenKey);
    } catch { /* Storage may be unavailable. */ }
  }

  private syncScreen(availability: ScreenAvailability | undefined, url: string, consent?: SiteScreenConsent | null) {
    const session = this.session;
    this.screen.update(availability, url, consent, session?.conversationId ? { token: session.token, conversationId: session.conversationId } : undefined);
    if (url === location.href && consent !== undefined) this.persistScreenConsent();
  }

  hasAdaptiveTask() { return Boolean(this.task); }

  screenRouteChanged() {
    if (this.task && (this.taskRoute === location.href || this.taskArrival === location.href)) return;
    this.executionRun?.abort();
    this.transition?.abort();
    this.endHighlight(false);
    this.screen.clear(true, true);
    this.screenContextRoute = undefined;
    this.screenRequest?.abort();
    if (this.taskRoute !== location.href) this.taskRequest?.abort();
    if (this.task) {
      if (this.taskRoute !== location.href) {
        const { id, revision, expiresAt } = this.task;
        this.task = { id, revision, expiresAt };
        this.renderGuidance();
        void this.updateTask("arrive");
      }
      return;
    }
  }

  screenRouteVerified() {
    this.verifiedRoute = location.href;
    if (this.panel.hidden && !this.task) return;
    if (this.task && (this.taskRequest || this.taskRoute === location.href)) return;
    if (this.restored) void this.refreshScreenContext();
    else if (!this.pending) void this.restore();
  }

  private async refreshScreenContext() {
    const url = location.href;
    if (url !== this.verifiedRoute || url === this.screenContextRoute || this.screenRequest || this.opening || this.screenBusy) return;
    const controller = this.screenRequest = new AbortController();
    try {
      const session = await this.authenticate();
      if (controller.signal.aborted || url !== location.href || !session.conversationId) return;
      const response = await this.request(`/conversations/${encodeURIComponent(session.conversationId)}`, "GET", undefined,
        controller.signal, false, false, url, true);
      const { screen, screenConsent } = await response.json() as { screen?: ScreenAvailability; screenConsent?: SiteScreenConsent | null };
      if (controller.signal.aborted || this.destroyed || session !== this.session || url !== location.href) return;
      this.syncScreen(screen, url, screenConsent);
      this.screenContextRoute = url;
      this.resumeTaskPresentation();
    } catch { /* A temporary failure does not erase the conversation. */ }
    finally {
      if (this.screenRequest === controller) this.screenRequest = undefined;
      if (controller.signal.aborted && !this.destroyed && !this.panel.hidden) void this.refreshScreenContext();
    }
  }

  revokeGuidance() {
    this.clearTask();
    this.screen.clear(true);
    this.persistScreenConsent();
    const session = this.session;
    if (!session?.conversationId || !session.token) return;
    void fetch(`${this.base}/conversations/${encodeURIComponent(session.conversationId)}/guidance/revoke?${new URLSearchParams({ url: location.href })}`, {
      method: "POST", credentials: "omit", keepalive: true, headers: { authorization: `Bearer ${session.token}` },
    }).catch(() => {});
  }

  destroy(clearPersistence = false) {
    this.executionRun?.abort();
    this.transition?.abort();
    this.destroyed = true;
    this.endHighlight();
    this.screen.dispose(clearPersistence);
    if (clearPersistence) this.persistScreenConsent();
    this.lifecycle.abort();
    this.screenRequest?.abort();
    this.taskRequest?.abort();
    window.clearTimeout(this.taskExpiry);
    window.clearTimeout(this.dockTimer);
    if (clearPersistence) this.clearTask();
    this.pending?.controller.abort();
    this.pending = null;
    this.host.remove();
    if (clearPersistence && this.storageKey) {
      try { sessionStorage.removeItem(this.storageKey); } catch { /* Storage may be unavailable. */ }
    }
  }

  private toggle(open: boolean, automatic = false) {
    if (!automatic) this.collapsedForHighlight = false;
    this.launcher.getAnimations().forEach(animation => animation.cancel());
    this.launcher.querySelector("span")?.getAnimations().forEach(animation => animation.cancel());
    if (!open) {
      this.dismissScreenPrompt();
      this.setLauncherExpanded(false);
      if (!this.launcher.hidden && (!automatic || this.panel.contains(this.host.shadowRoot?.activeElement ?? null))) this.launcher.focus({ preventScroll: automatic });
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
          { opacity: 1, width: `${width}px`, borderRadius: "12px", offset: 1 },
        ].map(frame => ({ ...frame, overflow: "hidden", justifyContent: "flex-start" })), { duration: 500 });
        label?.animate([
          { opacity: 0, whiteSpace: "nowrap", flexShrink: "0", offset: 0 },
          { opacity: 0, whiteSpace: "nowrap", flexShrink: "0", offset: 0.7 },
          { opacity: 1, whiteSpace: "nowrap", flexShrink: "0", offset: 1 },
        ], { duration: 500, easing: "linear" });
      }
      if (!automatic) { void this.event("closed"); this.renderDock(); }
    }
  }

  private setLauncherExpanded(expanded: boolean) {
    this.launcher.inert = expanded;
    this.launcher.setAttribute("aria-expanded", String(expanded));
  }

  private async restore() {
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
          const history = await response.json() as { screen?: ScreenAvailability; screenConsent?: SiteScreenConsent | null; messages: { messageId: string; question: string; answer: Answer; feedback?: string }[] };
          if (this.destroyed || session !== this.session) return;
          this.syncScreen(history.screen, url, history.screenConsent);
          if (url === location.href) this.screenContextRoute = url;
          this.turns = (history.messages ?? []).map(item => ({ requestId: item.messageId, question: item.question, answer: item.answer, feedback: item.feedback }));
          const last = (history as { guidance?: GuidanceStatus }).guidance;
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
      if (this.task && !this.taskRequest && !this.task.status) void this.updateTask("arrive");
      this.setStatus("");
      this.render();
      if (!this.destroyed && !this.panel.hidden) {
        void this.event("launcher_impression");
        void this.event("opened");
      }
    } catch { this.setStatus("Couldn’t connect. Close and reopen to retry."); }
    finally {
      this.opening = false;
      this.updateControls();
      if (!this.destroyed && (!this.panel.hidden || this.task) && this.restored && url !== location.href) void this.refreshScreenContext();
    }
  }

  private authenticate(): Promise<StoredSession> {
    if (this.session && this.rejectedSession !== this.session && usable(this.session) && (!this.session.verified || this.checkedIdentity)) return Promise.resolve(this.session);
    if (!this.authentication) {
      const prior = this.session;
      this.authentication = (async () => {
        const url = location.href;
        const identityToken = await this.options.identityToken?.();
        const response = await this.request("/session", "POST", { url: location.href, ...(identityToken ? { identityToken } : {}) }, undefined, true);
        const { screen, ...result } = await response.json() as StoredSession & { screen?: ScreenAvailability };
        this.lifecycle.signal.throwIfAborted();
        // A verified identity can renew its authority without creating a new conversation.
        if (result.verified && prior?.verified && prior.conversationId
          && tokenPayload(prior.token).sub && tokenPayload(prior.token).sub === tokenPayload(result.token).sub) {
          result.conversationId = prior.conversationId;
        }
        if (prior && prior.conversationId !== result.conversationId) {
          this.screen.clear();
          this.persistScreenConsent();
          this.turns = this.pending ? this.turns.filter(turn => turn.requestId === this.pending?.requestId) : [];
          this.render();
        }
        if (this.task && prior?.conversationId !== result.conversationId) this.clearTask();
        this.checkedIdentity = result.verified;
        this.session = result;
        this.syncScreen(screen, url);
        if (location.href === url) this.screenContextRoute = url;
        this.persist();
        return result;
      })().finally(() => { this.authentication = null; });
    }
    return this.authentication;
  }

  private persist() {
    if (this.destroyed || !this.storageKey || !this.session) return;
    try { sessionStorage.setItem(this.storageKey, JSON.stringify(this.session)); } catch { /* Storage may be unavailable. */ }
  }

  private async request(path: string, method = "GET", body?: object, signal?: AbortSignal, isSession = false, keepalive = false, screenRoute?: string, screenOnly = false) {
    const session = isSession ? undefined : await this.authenticate();
    const token = session?.token;
    const url = screenRoute ?? location.href;
    const query = new URLSearchParams({ url });
    if (screenOnly) query.set("screenOnly", "1");
    const response = await fetch(`${this.base}${path}?${query}`, {
      method, credentials: "omit", keepalive, ...(screenRoute && { referrerPolicy: "no-referrer" as const }),
      headers: { ...(body && { "Content-Type": "application/json" }), ...(token && { Authorization: `Bearer ${token}` }) },
      body: body && JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, this.lifecycle.signal]) : this.lifecycle.signal,
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!this.destroyed && url === location.href && (data.error === "geo_agent_unavailable" || data.error === "geo_agent_ineligible")) this.options.onUnavailable();
      if (response.status === 401 && session && session === this.session) this.rejectedSession = session;
      throw new GeoRequestError(data.error ?? "request_failed", response.status);
    }
    return response;
  }

  private conversation(): Promise<string> {
    if (!this.conversationOpening) {
      this.conversationOpening = this.openConversation().finally(() => { this.conversationOpening = null; });
    }
    return this.conversationOpening;
  }

  private async openConversation() {
    const session = await this.authenticate();
    if (session.conversationId) return session.conversationId;
    const url = location.href;
    const response = await this.request("/conversations", "POST");
    const data = await response.json() as { conversationId: string; screen?: ScreenAvailability };
    session.conversationId = data.conversationId;
    this.syncScreen(data.screen, url);
    this.persist();
    return data.conversationId;
  }

  private async send(question: string, existing?: Turn) {
    if (this.pending || this.opening || this.destroyed) return;
    const turn = existing ?? { question, requestId: crypto.randomUUID() };
    if (!existing) this.turns.push(turn);
    turn.error = undefined;
    turn.partial = "";
    const pending = { requestId: turn.requestId, controller: new AbortController() };
    this.pending = pending;
    this.announcement.textContent = "";
    this.setStatus("Preparing a response…");
    this.updateControls();
    this.render();
    try {
      const id = await this.conversation();
      const captured = await this.screen.capture(turn.requestId, { conversationId: id, token: this.session!.token }, pending.controller.signal, question);
      const screen = this.screen.state === "enabled" ? captured : undefined;
      pending.controller.signal.throwIfAborted();
      const response = await this.request(`/conversations/${encodeURIComponent(id)}/messages`, "POST",
        { question, requestId: turn.requestId, ...(screen && { screen: screen.snapshot }) }, pending.controller.signal, false, false, screen?.anchor);
      const answer = await readFrames(response, text => {
        pending.controller.signal.throwIfAborted();
        turn.partial = (turn.partial ?? "") + text;
        const element = this.messages.querySelector<HTMLElement>("[data-current-response]");
        if (element) element.textContent = turn.partial ?? "";
        this.messages.scrollTop = this.messages.scrollHeight;
      });
      pending.controller.signal.throwIfAborted();
      turn.answer = answer;
      this.setStatus("");
      this.announcement.textContent = answer.message;
    } catch (error) {
      turn.error = pending.controller.signal.aborted ? "Response stopped."
        : error instanceof GeoRequestError && error.status === 429 ? "Message limit reached. Try again later."
        : "Couldn’t answer. Try again.";
      if (error instanceof GeoRequestError && error.code === "conversation_not_found" && this.session) {
        delete this.session.conversationId;
        this.persist();
      }
      this.setStatus(turn.error);
    } finally {
      if (this.pending === pending) this.pending = null;
      turn.partial = undefined;
      if (!this.destroyed) { this.updateControls(); this.render(); }
    }
  }

  private cancel() {
    const pending = this.pending;
    if (!pending) return;
    const id = this.session?.conversationId;
    pending.controller.abort();
    if (id) void this.request(`/conversations/${encodeURIComponent(id)}/messages/${pending.requestId}/cancel`, "POST", undefined, undefined, false, true).catch(() => {});
  }

  private async newConversation() {
    if (this.pending || this.opening || this.screenBusy || guidanceLive(this.guidance.state) || this.task) return;
    this.dismissScreenPrompt();
    this.endHighlight(false);
    const consent = this.screen.siteConsent;
    const from = this.session?.conversationId;
    if (consent && from) {
      const url = location.href;
      const body = { transfer: { from, to: crypto.randomUUID(), consent: consent.consent } };
      this.screenRequest?.abort();
      this.opening = true;
      this.screenBusy = true;
      this.renderScreen();
      this.updateControls();
      try {
        const start = () => this.request("/conversations", "POST", body, AbortSignal.timeout(5000));
        const response = await start().catch(error => {
          if (this.destroyed || error instanceof GeoRequestError && error.status < 500) throw error;
          return start();
        });
        const data = await response.json() as { conversationId: string; screen?: ScreenAvailability; screenConsent?: SiteScreenConsent | null };
        if (this.destroyed || !this.session) return;
        this.session.conversationId = data.conversationId;
        if (url !== location.href) this.screen.clear(false, true);
        this.syncScreen(data.screen, url, data.screenConsent ?? null);
        this.screenContextRoute = undefined;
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

  private async event(type: string) {
    if (!this.session || this.destroyed) return;
    await this.request("/events", "POST", { type, eventId: crypto.randomUUID() }, undefined, false, true).catch(() => {});
  }

  private async feedback(turn: Turn, value: "helpful" | "unhelpful") {
    const id = this.session?.conversationId;
    if (!id || !turn.answer) return;
    try {
      await this.request(`/conversations/${encodeURIComponent(id)}/messages/${encodeURIComponent(turn.answer.messageId)}/feedback`, "PUT", { value });
      turn.feedback = value;
      this.render();
      this.setStatus("Feedback saved.");
    } catch { this.setStatus("Couldn’t save feedback. Try again."); }
  }

  guidanceChanged(status: GuidanceStatus, managePanel = true) {
    if (this.destroyed) return;
    const wasLive = guidanceLive(this.guidance.state);
    this.guidance = status;
    if (guidanceLive(status.state)) { this.endHighlight(); this.clearTask(); }
    this.renderGuidance();
    this.render();
    this.updateControls();
    if (!managePanel) return;
    if (status.state === "started" && !this.hasStartedGuidance) {
      this.hasStartedGuidance = true;
      if (this.delivery.configuration.guidance?.collapseOnStart && !this.panel.hidden) this.toggle(false);
    }
    if (wasLive && !guidanceLive(status.state)) {
      this.hasStartedGuidance = false;
      if (this.delivery.configuration.guidance?.reopenOnEnd && this.panel.hidden) this.toggle(true);
    }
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

  private clearTask() {
    this.executionRun?.abort();
    this.transition?.abort();
    this.queuedTaskEvent = undefined;
    if (this.task) this.endHighlight();
    this.taskRequest?.abort();
    window.clearTimeout(this.taskExpiry);
    this.task = undefined;
    this.dockIssue = "";
    this.renderDock();
    this.taskRoute = this.taskArrival = undefined;
    try { if (this.taskKey) { sessionStorage.removeItem(this.taskKey); sessionStorage.removeItem(this.taskKey + ":activation"); } } catch { /* Storage may be unavailable. */ }
  }

  private armTaskExpiry() {
    window.clearTimeout(this.taskExpiry);
    if (this.task) this.taskExpiry = window.setTimeout(() => {
      this.clearTask();
      this.endHighlight();
      this.renderGuidance();
      this.updateControls();
    }, Math.max(0, this.task.expiresAt - Date.now()));
  }

  private startTask(action: AdaptiveTaskAction, requiresScreen: boolean) {
    if (action.expiresAt <= Date.now()) { this.setStatus("This recommendation expired. Ask for fresh guidance."); return; }
    if (requiresScreen && this.screen.state !== "enabled") {
      this.promptScreenAccess(() => this.startTask(action, true));
      return;
    }
    void this.updateTask("accept", action, requiresScreen);
  }

  private async updateTask(event: "accept" | "arrive" | "pause" | "resume" | "continue" | "cancel" | "observe" | "extend" | "operation_result" | "take_control",
    offer?: AdaptiveTaskAction, requiresScreen = false, observedAction?: string,
    operation?: { id: string; outcome?: "verified" | "unknown" }) {
    const taskId = offer?.actionId ?? this.task?.id;
    if (!taskId || this.destroyed || guidanceLive(this.guidance.state)) return;
    const stopping = event === "cancel" || event === "pause" || event === "take_control";
    if (stopping) this.executionRun?.abort();
    if (this.taskRequest && !this.taskRequest.signal.aborted) {
      if (stopping) { this.queuedTaskEvent = event; this.transition?.abort(); this.endHighlight(false); }
      return;
    }
    this.transition?.abort();
    const controller = new AbortController();
    const url = location.href;
    this.taskRequest = controller;
    this.dockIssue = this.dockTerminal = "";
    window.clearTimeout(this.dockTimer);
    this.renderDock();
    this.taskArrival = event === "arrive" ? url : undefined;
    this.dismissScreenPrompt();
    this.endHighlight(!["arrive", "continue", "observe", "extend"].includes(event));
    let extend = false;
    let automatic = false;
    try {
      const session = await this.authenticate();
      if (!session.conversationId) return;
      const identityToken = session.verified ? await this.options.identityToken?.() : undefined;
      const activation = event === "arrive" ? this.targetActivation() : undefined;
      const send = async (revision = this.task?.revision) => {
        const requestId = observedAction || event === "extend" ? crypto.randomUUID() : undefined;
        const capture = requestId ? await this.screen.capture(requestId, { conversationId: session.conversationId!, token: session.token }, controller.signal) : undefined;
        if (requestId && !capture) throw new Error("Screen observation unavailable");
        const response = await this.request(`/conversations/${encodeURIComponent(session.conversationId!)}/task`, "POST", {
          event, taskId, ...(event !== "accept" && { revision }), ...(offer?.label === "Allow Geo to act" && { executionConsent: true }),
          ...(operation && { operationId: operation.id, ...(operation.outcome && { outcome: operation.outcome }) }), ...(activation && { activation }),
          ...(capture && { screen: capture.snapshot, requestId, ...(observedAction && { actionId: observedAction }) }), ...(identityToken && { identityToken }),
        }, controller.signal, false, false, capture?.anchor);
        return await response.json() as AdaptiveTaskView;
      };
      let state = await send();
      if (controller.signal.aborted || url !== location.href || this.destroyed) return;
      if (event === "arrive" && state.refreshRequired) {
        if (this.task?.id === state.id) this.task = { ...this.task, revision: state.revision };
        state = await send(state.revision);
        if (controller.signal.aborted || url !== location.href || this.destroyed) return;
        if (state.refreshRequired) throw new Error("Task changed during navigation");
      }
      if (state.screen || event === "arrive") this.syncScreen(state.screen, url, state.screenConsent);
      this.taskRoute = url;
      if (state.status === "completed" || state.status === "cancelled" || state.status === "expired") {
        this.clearTask();
        this.endHighlight();
        this.dockTerminal = state.status === "expired" ? "Guidance expired." : state.status === "completed" ? "Guidance completed." : "Guidance cancelled.";
        this.dockTimer = window.setTimeout(() => { this.dockTerminal = ""; this.renderDock(); }, 3000);
        this.setStatus(state.instruction || this.dockTerminal);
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
          this.promptScreenAccess(() => this.startTask(offer, true));
        } else {
          if (error instanceof GeoRequestError && (error.status === 404 || error.status === 401)) this.clearTask();
          this.dockIssue = "Couldn’t verify the next step.";
          this.setStatus("Couldn’t continue guidance on this page.");
          if (event === "observe") this.resumeTaskPresentation();
        }
      }
    } finally {
      if (this.taskRequest === controller) {
        this.taskRequest = undefined;
        this.taskArrival = undefined;
        if (!this.destroyed) {
          this.renderGuidance(); this.render(); this.updateControls();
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
      if (!event.isTrusted || event.composedPath().includes(this.host)) return;
      controller.abort();
      void this.updateTask("pause");
    };
    for (const event of ["pointerdown", "keydown", "input"]) {
      document.addEventListener(event, takeover, { capture: true, signal: controller.signal });
    }
    this.renderDock();
    let operation: ClaimedOperation | undefined;
    let outcome: Awaited<ReturnType<import("./executionAdapter").ExecutionAdapter>> = "unknown";
    try {
      const [adapter, reader, session] = await Promise.all([this.options.loadExecutionAdapter?.(), this.screen.reader(), this.authenticate()]);
      if (!adapter || !reader || !session.conversationId) throw new Error("Execution unavailable");
      const identityToken = session.verified ? await this.options.identityToken?.() : undefined;
      if (!current()) return;
      const response = await this.request(`/conversations/${encodeURIComponent(session.conversationId)}/task`, "POST", {
        event: "claim_operation", taskId: task.id, revision: task.revision, ...(identityToken && { identityToken }),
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
        if (operation && outcome === "observed") void this.updateTask("observe", undefined, false, operation.highlightActionId, { id: operation.id });
        else if (operation) void this.updateTask("operation_result", undefined, false, undefined,
          { id: operation.id, outcome: outcome === "local" ? "verified" : "unknown" });
        else {
          this.dockIssue = "Geo could not authorize the interaction.";
          void this.updateTask("pause");
        }
      }
      this.renderDock();
    }
  }

  private renderGuidance() {
    this.guidancePanel.replaceChildren();
    const status = this.guidance;
    let message = guidanceMessage[status.state];
    if (status.state === "navigate") message = `This walkthrough starts at ${status.path ?? "another page"}.`;
    if (status.state === "started") message = status.step && status.total ? `Walkthrough in progress · Step ${status.step} of ${status.total}` : "Walkthrough in progress";
    if (status.state === "failed") message = status.failure === "missing_target" ? "I couldn’t find the next element."
      : status.failure === "unavailable" ? "The guide is no longer available." : "The walkthrough couldn’t continue. Ask for fresh guidance.";
    if (this.conflict) {
      const action = this.conflict;
      const keep = button("Continue current guide");
      const change = button("Switch guide");
      const notice = create("p", "A different guide is already active.");
      keep.addEventListener("click", () => { this.conflict = undefined; this.renderGuidance(); this.input.focus(); });
      change.addEventListener("click", () => { this.conflict = undefined; void this.startGuidance(action, true); });
      this.guidancePanel.append(notice, keep, change);
    } else if (message) {
      const notice = create("p", message);
      notice.setAttribute("role", "status");
      this.guidancePanel.append(notice);
    }
    if (status.state === "navigate") {
      const navigate = button("Go to start page", "guide-action");
      navigate.addEventListener("click", () => this.options.guidance?.navigate());
      this.guidancePanel.append(navigate);
    }
    if (guidanceLive(status.state)) {
      const cancel = button("Cancel walkthrough");
      cancel.addEventListener("click", () => this.options.guidance?.cancel());
      this.guidancePanel.append(cancel);
    }
    this.renderDock();
    if (this.highlightVisible && !this.task) {
      const dismiss = button(this.delivery.configuration.guidancePresentation ? "Dismiss guidance" : "Dismiss highlight");
      dismiss.addEventListener("click", () => { this.transition?.abort(); this.endHighlight(); });
      this.guidancePanel.append(dismiss);
    }
    this.guidancePanel.hidden = !this.guidancePanel.childElementCount;
  }

  private renderDock() {
    if (this.destroyed || this.options.preview) return;
    const task = this.task;
    const working = !!this.executionRun && !this.executionRun.signal.aborted || !!this.taskRequest && !this.taskRequest.signal.aborted || !!this.transition && !this.transition.signal.aborted || !!task && this.actionPending;
    const dockActive = !!task || working || !!this.dockTerminal;
    // During guidance the chip is the only Geo surface. An explicitly requested
    // screen consent prompt temporarily takes its place, never both at once.
    const consentPrompt = !this.screenNotice.hidden || this.screenBusy;
    this.launcher.hidden = dockActive;
    this.dock.hidden = !dockActive || consentPrompt;
    if (this.dock.hidden) return;
    if (!this.panel.hidden) this.toggle(false, true);
    const paused = task?.status === "paused", blocked = task?.status === "blocked", access = !!(task?.highlight || task?.needsObservation) && this.screen.state !== "enabled";
    const confirm = task?.status === "guiding" && task.canConfirm && !working && !access;
    const state = working ? "working" : !task ? "completed" : paused ? "paused" : blocked || this.dockIssue || access ? "blocked" : confirm ? "confirmation" : "guiding";
    const message = working ? task?.execution ? task.instruction || "Waiting for the interface…" : "Geo is working…"
      : !task ? this.dockTerminal : paused ? task.uncertain ? "Interaction unverified. Take control to check the result."
        : task.execution ? "Execution paused" : "Guidance paused" :
      access ? "Geo needs screen access" : blocked ? task.reason || task.instruction || "Couldn’t verify the next step" : this.dockIssue ||
      (confirm ? (task.highlight ? "Confirm when you’ve finished this step" : task.instruction || "Need your confirmation") : task.highlight ? `Geo${task.step ? ` · Step ${task.step}` : " is guiding"}` : task.instruction || "Geo is guiding you");
    this.dock.dataset.state = state;
    if (this.dockStatus.textContent !== message) this.dockStatus.textContent = message;
    const controls: [string, keyof typeof iconPaths, () => void][] = [];
    if (task) {
      if (paused && !working && !task.uncertain) controls.push([task.execution ? "Resume execution" : "Resume guidance", "play", () => void this.updateTask("resume")]);
      else if (access && !working && this.screen.state !== "unavailable") controls.push(["Enable screen access", "pointer", () => this.promptScreenAccess(() => { if (this.task?.status === "blocked") void this.updateTask("resume"); else this.resumeTaskPresentation(); })]);
      else if (blocked && !working) controls.push(["Retry guidance", "retry", () => void this.updateTask("resume")]);
      else if (confirm) controls.push(["Continue", "confirm", () => void this.updateTask("continue")]);
      else if (!working && this.dockIssue && task.highlight) controls.push(["Retry highlight", "retry", () => { this.dockIssue = ""; this.endHighlight(false); this.resumeTaskPresentation(); }]);
      if (!paused && !blocked) controls.push(["Pause guidance", "pause", () => void this.updateTask("pause")]);
      // Screen access must remain revocable even while chat and launcher are hidden.
      if (this.screen.state === "enabled" || this.screen.siteConsent) controls.push(["Turn off screen access", "pointerOff", () => { this.screenRequest?.abort(); this.screen.clear(); this.persistScreenConsent(); }]);
      if (task.execution) controls.push(["Take control", "pointer", () => void this.updateTask("take_control")]);
      controls.push(["Cancel task", "cancel", () => void this.updateTask("cancel")]);
    }
    const key = controls.map(([label]) => label).join("|");
    if (this.dockActions.dataset.key !== key) {
      this.dockActions.dataset.key = key;
      this.dockActions.replaceChildren(...controls.map(([label, icon, action]) => { const control = button(""); setButtonIcon(control, label, icon); control.addEventListener("click", action); return control; }));
    }
  }

  private endHighlight(reopenPanel = true) {
    const hadHighlight = !!this.highlight;
    this.highlight?.abort();
    this.highlight = undefined;
    this.highlightVisible = false;
    const reopen = !this.task && reopenPanel && this.collapsedForHighlight && this.delivery.configuration.guidance?.reopenOnEnd;
    if (reopenPanel) this.collapsedForHighlight = false;
    if (!this.destroyed && (hadHighlight || reopen)) {
      this.renderGuidance();
      if (reopen && this.panel.hidden) this.toggle(true, true);
    }
  }

  private resumeTaskPresentation() {
    if (!this.task?.automatic && !this.highlight && !this.actionPending && this.taskRoute === location.href && this.screen.state === "enabled" &&
      this.task?.status === "guiding" && this.task.highlight) {
      void this.startHighlight(this.task.highlight, this.task.instruction);
    }
  }

  private waitForHighlight(show: () => boolean, signal: AbortSignal, expiresAt: number) {
    return new Promise<boolean>(resolve => {
      let frame = 0;
      const observer = new MutationObserver(() => {
        if (!frame) frame = requestAnimationFrame(() => {
          frame = 0;
          if (!signal.aborted && Date.now() < expiresAt && show()) finish(true);
        });
      });
      const timeout = window.setTimeout(() => finish(false), Math.min(3000, Math.max(0, expiresAt - Date.now())));
      const abort = () => finish(false);
      function finish(shown: boolean) {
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

  private async startHighlight(action: HighlightRecommendationAction, instruction?: string) {
    if (this.actionPending || guidanceLive(this.guidance.state) || this.destroyed) return;
    if (action.expiresAt <= Date.now()) { this.setStatus("This recommendation expired. Ask again."); return; }
    if (this.screen.state !== "enabled") {
      this.promptScreenAccess(() => void this.startHighlight(action, instruction));
      return;
    }
    this.endHighlight(!instruction);
    const controller = new AbortController();
    this.highlight = controller;
    this.actionPending = true;
    this.dockIssue = "";
    this.renderDock();
    this.setStatus("Finding the control…");
    this.render();
    const unavailable = () => {
      if (this.transition && !this.transition.signal.aborted) { this.endHighlight(false); return; }
      if (instruction && location.href !== this.taskRoute) { this.endHighlight(false); return; }
      this.endHighlight();
      this.dockIssue = "Couldn’t locate the next control.";
      this.renderDock();
      this.setStatus("I couldn’t locate that control on this page. It may have moved or become unavailable.");
    };
    try {
      const accept = async () => this.screen.authorizeHighlight(action.actionId,
        await this.options.identityToken?.(), controller.signal);
      const policy = await accept();
      if (controller.signal.aborted) return;
      if (!policy) { unavailable(); return; }
      const reader = await this.screen.reader();
      if (controller.signal.aborted || this.screen.state !== "enabled" || Date.now() >= policy.expiresAt) return;
      const { appearance, theme, guidancePresentation, guidance, guidanceCursor } = this.delivery.configuration;
      const themeColor = theme?.colors.primary ?? appearance.brandColor;
      if (guidancePresentation && guidance?.collapseOnStart && !this.panel.hidden) {
        this.toggle(false, true);
        this.collapsedForHighlight = true;
      }
      const show = () => Boolean(reader?.highlight?.(policy.target, themeColor, controller.signal, reason => {
        if (reason === "missing") unavailable();
        else { if (this.task && !this.transition) this.dockIssue = "Highlight dismissed."; this.transition?.abort(); this.endHighlight(!instruction || location.href === this.taskRoute); this.renderDock(); }
      }, (guidancePresentation || policy.canFollowClick || policy.observeAfterClick) ? { appearance, theme, preferences: guidancePresentation, label: policy.target.label, cursorDesign: guidanceCursor,
        mountFollower: this.options.mountGuidanceFollower, instruction: instruction ?? policy.instruction, dismissOnTargetClick: !this.task && !instruction,
        ...((policy.canFollowClick || policy.observeAfterClick) && { onTargetClick: (element, event) => {
          if (policy.canFollowClick) this.rememberTargetClick(action.actionId, element, event);
          else if (!this.transition && this.task && this.screen.state === "enabled") {
            const revision = this.task.revision, url = location.href;
            const watch = this.transition = new AbortController();
            this.renderDock();
            const check = reader?.matchesTransition;
            const candidates = check && policy.transitionCandidates?.filter(target => !check({ target }, watch.signal));
            const condition = check && (policy.transition ? () => check(policy.transition!, watch.signal)
              : candidates?.length ? () => candidates.some(target => check({ target }, watch.signal)) : undefined);
            void waitForTransition(watch.signal, condition).then(ready => {
              if (this.transition === watch) this.transition = undefined;
              if (watch.signal.aborted || this.task?.revision !== revision || this.screen.state !== "enabled" || url !== location.href) return;
              if (ready) void this.updateTask("observe", undefined, false, action.actionId);
              else { this.dockIssue = "Couldn’t verify the change. Try the highlighted control again."; this.renderDock(); this.setStatus(this.dockIssue); }
            });
          }
        } }) } : undefined));
      const shown = show() || Boolean(instruction && await this.waitForHighlight(show, controller.signal, policy.expiresAt));
      if (controller.signal.aborted) return;
      if (!shown) { unavailable(); return; }
      this.highlightVisible = true;
      if (policy.locationTask) void Promise.resolve(this.options.identityToken?.()).then(token =>
        this.screen.confirmLocation(policy.locationTask!, action.actionId, token, controller.signal)).catch(() => {});
      this.renderGuidance();
      this.setStatus(guidancePresentation ? "Guidance active. Press Escape to dismiss." : "Control highlighted.");
      const expireAfter = (expiresAt: number) => window.setTimeout(() => this.endHighlight(), Math.max(0, expiresAt - Date.now()));
      let expires = expireAfter(policy.expiresAt);
      let validating = false;
      const revalidate = window.setInterval(async () => {
        if (validating) return;
        validating = true;
        try {
          const renewed = await accept();
          if (controller.signal.aborted) return;
          if (!renewed || renewed.page !== policy.page ||
            renewed.revision !== policy.revision || renewed.instruction !== policy.instruction || renewed.canFollowClick !== policy.canFollowClick || renewed.observeAfterClick !== policy.observeAfterClick ||
            JSON.stringify(renewed.transition) !== JSON.stringify(policy.transition) ||
            JSON.stringify(renewed.transitionCandidates) !== JSON.stringify(policy.transitionCandidates) ||
            JSON.stringify(renewed.target) !== JSON.stringify(policy.target)) unavailable();
          else if (this.task?.status === "guiding" && this.task.highlight?.actionId === action.actionId) {
            clearTimeout(expires);
            expires = expireAfter(renewed.expiresAt);
          }
        }
        catch { if (!controller.signal.aborted) unavailable(); }
        finally { validating = false; }
      }, 5000);
      controller.signal.addEventListener("abort", () => {
        window.clearTimeout(expires);
        window.clearInterval(revalidate);
      }, { once: true });
    } catch { if (!controller.signal.aborted) unavailable(); }
    finally {
      if (!this.highlightVisible && this.highlight === controller) this.endHighlight();
      this.actionPending = false;
      this.renderDock();
      if (!this.destroyed) {
        this.render();
        if (controller.signal.aborted && this.task?.highlight?.actionId !== action.actionId) this.resumeTaskPresentation();
      }
    }
  }

  private async startGuidance(action: GuideRecommendationAction, replace = false) {
    if (this.actionPending || guidanceLive(this.guidance.state) || !this.options.guidance) return;
    if (action.expiresAt <= Date.now()) { this.setStatus("This recommendation expired. Ask for fresh guidance."); return; }
    this.actionPending = true;
    this.render();
    this.setStatus("Checking guide availability…");
    try {
      const session = await this.authenticate();
      if (!session.conversationId || this.destroyed) return;
      const result = await this.options.guidance.start({ actionId: action.actionId, conversationId: session.conversationId,
        token: session.token, verified: session.verified, replace });
      if (this.destroyed) return;
      if (result === "starting" || result === "navigate") this.acceptedActions.add(action.actionId);
      this.setStatus(result === "expired" ? "This recommendation expired. Ask for fresh guidance."
        : result === "no_entry" ? "The guide has no available start page."
        : result === "busy" ? "Close the current experience or finish the active walkthrough, then try again."
        : result === "unavailable" ? "The guide is no longer available."
        : result === "retry" ? "Couldn’t start the walkthrough. Try again or ask for fresh guidance." : "");
      if (result === "conflict") { this.conflict = action; this.renderGuidance(); }
    } catch { this.setStatus("Couldn’t check this walkthrough. Try again."); }
    finally { this.actionPending = false; if (!this.destroyed) this.render(); }
  }

  private render() {
    const appearance = this.delivery.configuration.appearance;
    this.messages.replaceChildren();
    if (!this.turns.length) {
      this.messages.append(create("p", appearance.welcome));
      if (appearance.suggestions.length) {
        const suggestions = create("div", undefined, "suggestions");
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
      const response = create("article", undefined, "response");
      const body = create("p", turn.answer?.message ?? turn.error ?? turn.partial);
      if (turn.partial !== undefined && !turn.answer && !turn.error) body.dataset.currentResponse = "";
      response.append(body);
      if (turn.answer?.citations.length) {
        const links = create("div", undefined, "sources");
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
        const actions = create("div", undefined, "actions");
        if (turn.answer) {
          for (const action of completedActions(turn.answer.actions)) {
            if (action.type === "start_task") {
              const guide = button(action.label, "guide-action");
              guide.disabled = !!this.task || !!this.taskRequest || guidanceLive(this.guidance.state) || action.expiresAt <= Date.now();
              guide.addEventListener("click", () => this.startTask(action, turn.answer?.requiresScreen === true));
              actions.append(guide);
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
          for (const [value, label] of [["helpful", "Helpful"], ["unhelpful", "Unhelpful"]] as const) {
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

  private setStatus(text: string) { if (!this.destroyed) this.status.textContent = text; }
  private updateControls() {
    this.submitButton.disabled = Boolean(this.pending) || this.opening;
    this.newButton.disabled = this.submitButton.disabled || guidanceLive(this.guidance.state) || !!this.task;
    this.cancelButton.hidden = !this.pending;
  }
}
export function mountGeoAgent(delivery: DeliveredGeoAgent, options: GeoAgentMountOptions): GeoAgentRuntime {
  return new GeoAgentWidget(delivery, options);
}
