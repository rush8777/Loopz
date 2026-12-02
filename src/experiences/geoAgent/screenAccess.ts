import { loadSdkBundle, sdkBundleUrl } from "../../core/sdkBundleLoader";
import type { HighlightGrant, InterfaceReader, ScreenObservation, ScreenPolicy } from "../interfaceKnowledge/types";

export type ScreenAvailability = { page: string; revision: string };
export type ScreenCredential = { token: string; conversationId: string };
const revoked = () => new DOMException("Screen access ended", "AbortError");

export class ScreenAccess {
  private available?: ScreenAvailability;
  private grant?: ScreenCredential & { consent: string; expiresAt: number; anchor: string; url: string };
  private expiration?: ReturnType<typeof setTimeout>;
  private pending = new AbortController();

  constructor(private base: string, private onChange: () => void, private loadReader?: () => Promise<InterfaceReader>) {}

  get state() {
    if (this.grant?.url === location.href && this.grant.expiresAt > Date.now()) return "enabled";
    return this.available ? "off" : "unavailable";
  }

  update(availability: ScreenAvailability | undefined, url: string) {
    if (url !== location.href) return;
    if (this.available?.revision !== availability?.revision) this.clear();
    this.available = availability;
    this.onChange();
  }

  private async request(credential: ScreenCredential, anchor: string, method: string, body: object, ticket = false, signal?: AbortSignal, actionPath?: string) {
    const suffix = ticket ? "/ticket" : "";
    return fetch(`${this.base}/conversations/${encodeURIComponent(credential.conversationId)}${actionPath ?? "/screen-access" + suffix}?${new URLSearchParams({ url: anchor })}`, {
      method, credentials: "omit", headers: { Authorization: `Bearer ${credential.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body), signal, keepalive: method === "DELETE", referrerPolicy: "no-referrer",
    });
  }

  async enable(credential: ScreenCredential, url: string) {
    if (!this.available || url !== location.href || this.state === "enabled") return;
    const { page, revision } = this.available;
    const anchor = location.origin + page.replace(/:[a-zA-Z]+/g, "item");
    const pending = this.pending;
    const response = await this.request(credential, anchor, "POST", { revision }, false, AbortSignal.any([pending.signal, AbortSignal.timeout(5000)]));
    if (!response.ok) throw new Error("Screen access is unavailable");
    const grant = await response.json() as { consent: string; expiresAt: number };
    if (pending.signal.aborted || url !== location.href || revision !== this.available?.revision) {
      void this.request(credential, anchor, "DELETE", { consent: grant.consent }).catch(() => {});
      return;
    }
    this.grant = { ...credential, ...grant, url, anchor };
    clearTimeout(this.expiration);
    this.expiration = setTimeout(() => this.clear(), Math.max(0, grant.expiresAt - Date.now()));
    this.onChange();
  }

  clear(forget = false) {
    const grant = this.grant;
    this.grant = undefined;
    clearTimeout(this.expiration);
    if (forget) this.available = undefined;
    this.pending.abort(revoked());
    this.pending = new AbortController();
    if (grant) void this.request(grant, grant.anchor, "DELETE", { consent: grant.consent }).catch(() => {});
    this.onChange();
  }

  async authorizeHighlight(actionId: string, identityToken: string | null | undefined, signal: AbortSignal) {
    const grant = this.grant;
    if (!grant || this.state !== "enabled") return;
    const response = await this.request(grant, grant.anchor, "POST", { actionId, consent: grant.consent, identityToken: identityToken ?? undefined },
      false, AbortSignal.any([signal, this.pending.signal, AbortSignal.timeout(5000)]), "/highlight");
    if (!response.ok || signal.aborted || this.grant !== grant || this.state !== "enabled") return;
    const policy = await response.json() as HighlightGrant;
    if (policy.revision === this.available?.revision && policy.page === this.available.page && policy.expiresAt > Date.now()) return policy;
  }

  reader() {
    return this.loadReader ? this.loadReader()
      : loadSdkBundle(sdkBundleUrl("interface"), () => window.__movcuesInterfaceReader__, "interface reader", { timeoutMs: 4000 });
  }

  async capture(requestId: string, credential: ScreenCredential, sendSignal: AbortSignal): Promise<{ snapshot: ScreenObservation & { ticket: string }; anchor: string } | undefined> {
    const grant = this.grant;
    if (!grant) return;
    if (this.state !== "enabled" || grant.token !== credential.token || grant.conversationId !== credential.conversationId) { this.clear(); return; }
    const signal = AbortSignal.any([this.pending.signal, sendSignal, AbortSignal.timeout(6000)]);
    try {
      const response = await this.request(grant, grant.anchor, "POST", { consent: grant.consent, requestId }, true, signal);
      if (!response.ok) { if (this.grant === grant) this.clear(response.status !== 429); return; }
      const data = await response.json() as { ticket: string; policy: ScreenPolicy };
      const reader = await this.reader();
      if (signal.aborted || this.grant !== grant || grant.url !== location.href || !reader) return;
      const start = performance.now();
      const snapshot = reader.capture(data.policy, signal);
      try { performance.measure("movcues:interface:capture", { start, end: performance.now() }); }
      catch { /* Optional local timing. */ }
      return snapshot ? { snapshot: { ...snapshot, ticket: data.ticket }, anchor: grant.anchor } : undefined;
    } catch { /* A failed screen read leaves ordinary Geo answers available. */ }
  }
}
