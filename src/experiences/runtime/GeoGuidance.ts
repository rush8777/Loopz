import type { DeliveredExperience } from "../types";
import { isGuideDefinition } from "../types";
import type { DeliveredGeoAgent, GuidanceStart, GuidanceStartResult, GuidanceStatus } from "../geoAgent/types";

interface ActiveGuidance {
  widgetId: string;
  conversationId: string;
  id: string;
  instanceId: string;
  token: string;
  verified: boolean;
  expiresAt: number;
  sequence: number;
  entry?: string;
  navigationApproved?: boolean;
}
type EventType = "visible" | "waiting" | "advanced" | "completed" | "cancelled" | "failed";
type Failure = NonNullable<GuidanceStatus["failure"]>;
type Claim = { state: string; experience?: DeliveredExperience; stepId?: string; sequence?: number };

export interface GeoGuidanceRuntime {
  owner(): string;
  blocker(): "guide" | "experience" | null;
  mount(experience: DeliveredExperience, id: string, stepId: string | undefined, replace: boolean): Promise<boolean>;
  stop(id: string): void;
  notify(status: GuidanceStatus): void;
  navigate?: (url: string) => boolean | Promise<boolean>;
  identity?: () => string | null | Promise<string | null>;
}

const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
export function localEntry(path: unknown, origin: string): URL | null {
  if (typeof path !== "string" || !/^\/(?!\/)/.test(path) || /[\\\u0000-\u0020\u007f]/.test(path) || path.length > 1000) return null;
  try {
    const url = new URL(path, origin);
    return url.origin === origin && !url.username && !url.password && !url.search &&
      (!url.hash || (url.hash.startsWith("#/") && !url.hash.includes("?"))) ? url : null;
  } catch { return null; }
}

class GuidanceError extends Error {
  constructor(readonly code: string, readonly status: number) { super(code); }
}

export class GeoGuidance {
  private current: ActiveGuidance | null = null;
  private snapshot: GuidanceStatus = { state: "idle" };
  private mounting: Promise<void> | null = null;
  private pending = false;
  private sequenceQueue = Promise.resolve();
  private expiry?: ReturnType<typeof setTimeout>;
  private releaseLock?: () => void;
  private restoreFingerprint = "";
  private owner = "";
  private replacePending = false;
  private acceptedAction: { actionId: string; instanceId: string } | null = null;

  constructor(private apiBase: string, private siteId: string, private runtime: GeoGuidanceRuntime) {
    this.owner = runtime.owner();
  }

  private storageKey() { return `movcues:geo-guidance:${this.owner}`; }
  private store() {
    try {
      if (this.current) sessionStorage.setItem(this.storageKey(), JSON.stringify(this.current));
      else sessionStorage.removeItem(this.storageKey());
    } catch { /* The current page can still offer guidance if storage is unavailable. */ }
  }

  status() { return this.snapshot; }
  hasSession() { return !!this.current; }
  visitor(widgetId: string) {
    const session = this.current;
    return session?.widgetId === widgetId && session.expiresAt > Date.now()
      ? { token: session.token, verified: session.verified } : undefined;
  }

  private setStatus(snapshot: GuidanceStatus) {
    this.snapshot = snapshot;
    this.runtime.notify(snapshot);
  }

  private retain(value: ActiveGuidance, persist: boolean) {
    this.current = value;
    if (persist) this.store();
    clearTimeout(this.expiry);
    this.expiry = setTimeout(() => { if (this.current === value) this.end("expired"); }, Math.max(0, value.expiresAt - Date.now()));
  }

  private async request(widget: string, path: string, token: string, body: object, keepalive = false) {
    const base = `${this.apiBase.replace(/\/$/, "")}/public/sites/${encodeURIComponent(this.siteId)}/geo-agent/${encodeURIComponent(widget)}`;
    const response = await fetch(`${base}${path}?${new URLSearchParams({ url: location.href })}`, {
      method: "POST", credentials: "omit", keepalive, signal: AbortSignal.timeout(8000),
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(body),
    });
    if (response.status === 204) return {};
    const content = await response.json() as Record<string, unknown>;
    if (!response.ok) throw new GuidanceError(typeof content.error === "string" ? content.error : "request_failed", response.status);
    return content;
  }

  private path(session: ActiveGuidance, suffix: string) {
    return `/conversations/${encodeURIComponent(session.conversationId)}/guidance/${encodeURIComponent(session.id)}/${suffix}`;
  }

  async start(delivery: DeliveredGeoAgent, input: GuidanceStart): Promise<GuidanceStartResult> {
    if (!delivery.configuration.guidance?.enabled || !uuid.test(input.actionId)) return "unavailable";
    if (this.pending || this.current) return "busy";
    const blocker = this.runtime.blocker();
    if (blocker === "experience") return "busy";
    if (blocker === "guide" && !input.replace) return "conflict";
    const owner = this.runtime.owner();
    if (this.acceptedAction?.actionId !== input.actionId) this.acceptedAction = { actionId: input.actionId, instanceId: crypto.randomUUID() };
    const { instanceId } = this.acceptedAction;
    this.pending = true;
    try {
      const identityToken = input.verified ? await this.runtime.identity?.() : undefined;
      if (input.verified && !identityToken) return "unavailable";
      const data = await this.request(delivery.id, `/conversations/${encodeURIComponent(input.conversationId)}/guidance`, input.token, {
        actionId: input.actionId, instanceId, ...(identityToken ? { identityToken } : {}),
      });
      if (owner !== this.runtime.owner()) return "unavailable";
      const entry = data.entry as { mode?: string; path?: unknown } | undefined;
      if (typeof data.guidanceId !== "string" || !uuid.test(data.guidanceId) || typeof data.expiresAt !== "number" ||
        !Number.isFinite(data.expiresAt) || data.expiresAt <= Date.now() || data.expiresAt > Date.now() + 31 * 60_000) return "unavailable";
      const session = { widgetId: delivery.id, conversationId: input.conversationId, id: data.guidanceId,
        instanceId, token: input.token, verified: input.verified, expiresAt: data.expiresAt, sequence: 0 };
      if (entry?.mode === "navigate") {
        const destination = localEntry(entry.path, location.origin);
        if (!destination) return "no_entry";
        this.replacePending = input.replace;
        this.retain({ ...session, entry: destination.pathname + destination.hash }, false);
        this.setStatus({ state: "navigate", path: destination.pathname + destination.hash });
        return "navigate";
      }
      if (entry?.mode !== "here") return "no_entry";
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
    } finally { this.pending = false; }
  }

  async navigate() {
    const value = this.current;
    const destination = localEntry(value?.entry, location.origin);
    const blocker = this.runtime.blocker();
    if (!value || !destination || blocker === "experience" || (blocker === "guide" && !this.replacePending)) return;
    value.navigationApproved = true;
    this.store();
    if (this.runtime.navigate) {
      const navigated = await Promise.resolve().then(() => this.runtime.navigate!(destination.href)).catch(() => false);
      if (!navigated && this.current === value && value.entry) {
        value.navigationApproved = false;
        this.store();
        this.setStatus({ state: "navigate", path: value.entry });
      }
      return;
    }
    // The host retains its normal beforeunload guard.
    location.assign(destination.href);
  }

  private async acquire(id: string) {
    if (!navigator.locks) return true;
    return new Promise<boolean>(resolve => {
      void navigator.locks.request(`movcues:guide:${this.siteId}:${id}`, { ifAvailable: true }, lock => {
        if (!lock) { resolve(false); return; }
        return new Promise<void>(release => { this.releaseLock = release; resolve(true); });
      }).catch(() => resolve(false));
    });
  }

  private async mountSession(value: ActiveGuidance, restore: boolean, replace = false): Promise<boolean> {
    if (this.current !== value) return false;
    if (!await this.acquire(value.id)) { this.end("failed", "unavailable"); return false; }
    if (this.current !== value) { this.releaseLock?.(); return false; }
    this.setStatus({ state: "starting" });
    try {
      const identityToken = restore && value.verified ? await this.runtime.identity?.() : undefined;
      if (restore && value.verified && !identityToken) { this.end("failed", "unavailable"); return false; }
      const data = await this.request(value.widgetId, this.path(value, "claim"), value.token, {
        instanceId: value.instanceId, operation: restore ? "restore" : "launch", ...(identityToken ? { identityToken } : {}),
      }) as Claim;
      if (this.current !== value) return false;
      if (data.state === "unavailable" || !data.experience || !isGuideDefinition(data.experience.definition)) {
        this.end("failed", "unavailable"); return false;
      }
      delete value.entry;
      delete value.navigationApproved;
      if (typeof data.sequence === "number") value.sequence = Math.max(value.sequence, data.sequence);
      this.store();
      if (!await this.runtime.mount(data.experience, value.id, data.stepId, replace)) {
        if (this.current === value) { this.report("failed", data.stepId, undefined, undefined, "runtime"); this.end("failed", "runtime"); }
        return false;
      }
      return true;
    } catch (error) {
      if (this.current === value) {
        if (error instanceof GuidanceError && error.status === 410) this.end("expired");
        else this.end("failed", error instanceof GuidanceError && error.status < 500 ? "unavailable" : "runtime");
      }
      return false;
    }
  }

  restore(): Promise<void> {
    if (this.mounting) return this.mounting;
    const fingerprint = location.href;
    if (this.restoreFingerprint === fingerprint) return Promise.resolve();
    this.restoreFingerprint = fingerprint;
    let value = this.current;
    if (!value) {
      try { value = JSON.parse(sessionStorage.getItem(this.storageKey()) ?? "null") as ActiveGuidance | null; }
      catch { return Promise.resolve(); }
      if (!value) return Promise.resolve();
      if (!uuid.test(value.id) || !uuid.test(value.instanceId) || !uuid.test(value.conversationId) ||
        typeof value.widgetId !== "string" || typeof value.token !== "string" || value.token.length > 5000 ||
        !Number.isFinite(value.sequence) || !Number.isFinite(value.expiresAt) || value.expiresAt <= Date.now()) {
        this.store(); return Promise.resolve();
      }
    } else if (!value.entry) return Promise.resolve();
    if (value.entry) {
      if (!value.navigationApproved) return Promise.resolve();
      const destination = localEntry(value.entry, location.origin);
      if (!destination || destination.pathname + destination.hash !== location.pathname + location.hash.split("?")[0]) return Promise.resolve();
    }
    this.retain(value, true);
    this.mounting = this.mountSession(value, true, this.replacePending).then(() => {}).finally(() => { this.mounting = null; });
    return this.mounting;
  }

  async check() {
    if (!this.current || this.current.entry || this.pending || this.mounting) return;
    const value = this.current;
    try {
      const data = await this.request(value.widgetId, this.path(value, "claim"), value.token, { instanceId: value.instanceId, operation: "check" });
      if (value === this.current && data.state === "unavailable") this.end("failed", "unavailable");
    } catch (error) {
      if (value !== this.current) return;
      if (error instanceof GuidanceError && error.status === 410) this.end("expired");
      else this.end("failed", error instanceof GuidanceError && error.status < 500 ? "unavailable" : "runtime");
    }
  }

  report(type: EventType, stepId?: string, step?: number, total?: number, failure?: Exclude<Failure, "unavailable">) {
    const value = this.current;
    if (!value) return;
    // A duplicate render of the same lifecycle state does not need a network event.
    const state = type === "visible" ? "started" : type === "advanced" ? "waiting" : type;
    if ((type === "visible" || type === "waiting") && state === this.snapshot.state && step === this.snapshot.step) return;
    const body = { instanceId: value.instanceId, sequence: ++value.sequence, type, stepId, failure };
    if (!value.entry) this.store();
    if (type !== "completed") this.setStatus({ state, step, total, failure });
    this.sequenceQueue = this.sequenceQueue.then(async () => {
      const send = () => this.request(value.widgetId, this.path(value, "events"), value.token, body, true);
      const result = await send().catch(error => { if (error instanceof GuidanceError && error.status < 500) throw error; return send(); });
      if (this.current !== value) return;
      if (result.state === "failed" || result.state === "expired") this.end(result.state, "unavailable");
      else if (type === "completed") this.end(result.state === "completed" ? "completed" : "failed");
    }).catch(error => {
      if (this.current !== value) return;
      if (error instanceof GuidanceError && [401, 403, 404, 410].includes(error.status)) {
        this.end(error.status === 410 ? "expired" : "failed", "unavailable");
      } else if (type === "completed") this.end("failed", "runtime");
    });
    if (type === "cancelled" || type === "failed") this.end(state, failure);
  }

  cancel() { this.report("cancelled"); }

  private end(state: GuidanceStatus["state"], failure?: Failure) {
    const value = this.current;
    this.current = null;
    this.replacePending = false;
    this.store();
    clearTimeout(this.expiry);
    this.releaseLock?.();
    this.releaseLock = undefined;
    if (value) this.runtime.stop(value.id);
    if (this.snapshot.state !== state || this.snapshot.failure !== failure) this.setStatus({ state, failure });
  }

  reset() {
    const value = this.current;
    if (value) void this.request(value.widgetId, `/conversations/${encodeURIComponent(value.conversationId)}/guidance/revoke`,
      value.token, {}, true).catch(() => {});
    this.cancel();
    this.store();
    this.owner = this.runtime.owner();
    this.restoreFingerprint = "";
    this.acceptedAction = null;
    this.setStatus({ state: "idle" });
  }

  destroy() {
    clearTimeout(this.expiry);
    this.current = null; // Retain tab continuation on a normal unload.
    this.releaseLock?.();
    this.releaseLock = undefined;
  }
}


export function createGeoGuidance(apiBase: string, siteId: string, runtime: GeoGuidanceRuntime) {
  return new GeoGuidance(apiBase, siteId, runtime);
}
