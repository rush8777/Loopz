import { loadSdkBundle, sdkBundleUrl } from "../../core/sdkBundleLoader";
import type { HighlightGrant, InterfaceReader, ScreenObservation, ScreenPolicy } from "../interfaceKnowledge/types";

export type ScreenAvailability = { page: string; revision: string };
export type ScreenCredential = { token: string; conversationId: string };
export type ObservationTicket={ticket:string;requestId:string;expiresAt:number;policy:ScreenPolicy};
export type SiteScreenConsent = { consent: string; expiresAt: number };
type SiteGrant = ScreenCredential & SiteScreenConsent & { anchor: string };
const revoked = () => new DOMException("Screen access ended", "AbortError");

export class ScreenAccess {
  private available?: ScreenAvailability;
  private grant?: SiteGrant & { url: string };
  private siteGrant?: SiteGrant;
  private withdrawn?: string;
  private expiration?: ReturnType<typeof setTimeout>;
  private pending = new AbortController();

  constructor(private base: string, private onChange: () => void, private loadReader?: () => Promise<InterfaceReader>) {}

  get state() {
    if (this.grant?.url === location.href && this.grant.expiresAt > Date.now()) return "enabled";
    return this.available ? "off" : "unavailable";
  }

  get siteConsent() {
    const grant = this.siteGrant;
    return grant && grant.expiresAt > Date.now() ? { consent: grant.consent, expiresAt: grant.expiresAt } : undefined;
  }

  get withdrawnConsent() { return this.withdrawn; }

  rememberWithdrawal(consent: string) { this.withdrawn = consent; }

  private invalidatePage() {
    this.grant = undefined;
    this.pending.abort(revoked());
    this.pending = new AbortController();
  }

  private armExpiry() {
    clearTimeout(this.expiration);
    const grant = this.siteGrant ?? this.grant;
    if (grant) this.expiration = setTimeout(() => this.clear(), Math.max(0, grant.expiresAt - Date.now()));
  }

  update(availability: ScreenAvailability | undefined, url: string,
    consent?: SiteScreenConsent | null, credential?: ScreenCredential) {
    if (url !== location.href) return;
    if (this.available?.revision !== availability?.revision || this.grant && this.grant.url !== url) this.invalidatePage();
    this.available = availability;
    if (consent !== undefined) {
      if (consent?.consent !== this.siteGrant?.consent) this.invalidatePage();
      const anchor = availability
        ? location.origin + availability.page.replace(/:[a-zA-Z]+/g, "item")
        : this.siteGrant?.anchor ?? location.origin + location.pathname;
      // A locally revoked grant must never be restored by an in-flight response
      // or a reload. Retry server withdrawal if the previous DELETE did not arrive.
      if (consent && credential && consent.consent === this.withdrawn) {
        void this.request(credential, anchor, "DELETE", { consent: consent.consent }).catch(() => {});
      }
      this.siteGrant = consent && credential && consent.consent !== this.withdrawn && consent.expiresAt > Date.now()
        ? { ...credential, ...consent, anchor } : undefined;
    } else if (credential && this.siteGrant?.conversationId === credential.conversationId) {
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
    // A late successful grant must be explicitly withdrawn if the visitor cancelled
    // or left the page while consent was being established.
    const response = await this.request(credential, anchor, "POST", { revision, scope: "site" }, false, AbortSignal.timeout(5000));
    if (!response.ok) throw new Error("Screen access is unavailable");
    const grant = await response.json() as { consent: string; expiresAt: number };
    if (pending.signal.aborted || url !== location.href || revision !== this.available?.revision) {
      void this.request(credential, anchor, "DELETE", { consent: grant.consent }).catch(() => {});
      return;
    }
    this.siteGrant = { ...credential, ...grant, anchor };
    this.withdrawn = undefined;
    this.grant = { ...this.siteGrant, url };
    this.armExpiry();
    this.onChange();
  }

  clear(forget = false, preserveSiteConsent = false) {
    const grant = this.siteGrant ?? this.grant;
    const revoke = !preserveSiteConsent || !this.siteGrant;
    this.invalidatePage();
    if (forget) this.available = undefined;
    if (revoke) {
      this.siteGrant = undefined;
      if (grant) {
        this.withdrawn = grant.consent;
        void this.request(grant, grant.anchor, "DELETE", { consent: grant.consent }).catch(() => {});
      }
    }
    this.armExpiry();
    this.onChange();
  }

  async authorizeHighlight(actionId: string, identityToken: string | null | undefined, signal: AbortSignal) {
    const grant = this.grant;
    if (!grant || this.state !== "enabled") return;
    const deadline = AbortSignal.any([signal, this.pending.signal, AbortSignal.timeout(5000)]);
    const authorize = () => this.request(grant, grant.anchor, "POST", { actionId, consent: grant.consent,
      identityToken: identityToken ?? undefined }, false, deadline, "/highlight");
    let response = await authorize();
    if (response.status >= 500 && !deadline.aborted && this.grant === grant) response = await authorize();
    if (!response.ok || signal.aborted || this.grant !== grant || this.state !== "enabled") return;
    const policy = await response.json() as HighlightGrant;
    if (policy.revision === this.available?.revision && policy.page === this.available.page && policy.expiresAt > Date.now()) return policy;
  }

  async confirmLocation(task: NonNullable<HighlightGrant["locationTask"]>, actionId: string, identityToken: string | null | undefined, signal: AbortSignal) {
    const grant = this.grant;
    if (!grant || this.state !== "enabled" || signal.aborted) return;
    try { await this.request(grant, grant.anchor, "POST", { event: "located", taskId: task.id, revision: task.revision,
      actionId, identityToken: identityToken ?? undefined }, false, AbortSignal.any([signal, this.pending.signal, AbortSignal.timeout(5000)]), "/task"); }
    catch { /* The verified highlight has already been presented. */ }
  }

  reader() {
    return this.loadReader ? this.loadReader()
      : loadSdkBundle(sdkBundleUrl("interface"), () => window.__movcuesInterfaceReader__, "interface reader", { timeoutMs: 4000 });
  }

  dispose(revoke: boolean) {
    this.clear(true, !revoke);
    clearTimeout(this.expiration);
    this.siteGrant = undefined;
  }

  async capture(requestId: string, credential: ScreenCredential, sendSignal: AbortSignal, question?: string, issued?:ObservationTicket): Promise<{ snapshot: ScreenObservation & { ticket: string }; anchor: string } | undefined> {
    const grant = this.grant;
    if (!grant) return;
    if (this.state !== "enabled" || grant.token !== credential.token || grant.conversationId !== credential.conversationId) { this.clear(false, true); return; }
    const signal = AbortSignal.any([this.pending.signal, sendSignal, AbortSignal.timeout(6000)]);
    try {
      let data:{ticket:string;policy:ScreenPolicy};
      if(issued&&issued.requestId===requestId&&issued.expiresAt>Date.now()+500&&issued.policy.live&&issued.policy.revision===this.available?.revision){
        data=issued;
      }else{
        const response = await this.request(grant, grant.anchor, "POST", { consent: grant.consent, requestId, ...(question && { question }) }, true, signal);
        if (!response.ok) { if (this.grant === grant) this.clear(response.status !== 429, true); return; }
        data = await response.json() as { ticket: string; policy: ScreenPolicy };
      }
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
