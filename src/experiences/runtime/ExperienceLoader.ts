import type { DeliveredGeoAgent, GeoAgentBundle, GeoAgentOptions, GeoAgentRuntime, GuidanceStatus, LoadGeoAgent } from "../geoAgent/types";
import type { DeliveredChecklist, DeliveredExperience, ExperienceAction, RuntimeGuideDefinition, SurveyAnswers } from "../types";
import { guideStepRequiresTarget, isGuideDefinition } from "../types";
import type { ExperienceSession } from "../runtimeInterfaces";
import { manifestRequestUrl, requestManifest, type InitialManifest } from "../manifestRequest";
import { EligibilityEngine } from "./EligibilityEngine";
import { ExperienceRenderer, mountGuidanceFollower } from "./ExperienceRenderer";
import { ExperienceStateStore, type GuideProgress } from "./ExperienceStateStore";
import { ChecklistManager } from "./ChecklistManager";
import { canRestoreGuidance } from "./GuidanceEntry";
import type { GeoGuidance } from "./GeoGuidance";
import type { LoadSurveyRenderer, SurveyRuntime } from "./SurveyRuntime";
import type { SurveyResponseSession } from "./SurveyResponseSession";
import { matchesGuideRoute, matchesGuideTargetPage } from "./GuideStepLogic";

interface ActiveExperience {
  identity: { anonymousId: string; trackedUserId?: string; sessionId: string; pageViewId: string };
  owner: string;
  invalidated: boolean;
  experience: DeliveredExperience;
  currentStepId?: string;
  impressionId: string | null;
  shownRequested: boolean;
  shownPromise: Promise<void> | null;
  survey?: SurveyResponseSession;
  stepStartedAt: number | null;
  visibleStepId: string | null;
  readyStepId: string | null;
  seenStepIds: Set<string>;
  completedStepIds: Set<string>;
  finished: boolean;
  stepEntryRoute: string;
  clickPending?: boolean;
  launchContext?: DeliveredExperience["launchContext"];
}

export class ExperienceLoader {
  private renderer: ExperienceRenderer;
  private eligibility = new EligibilityEngine();
  private state = new ExperienceStateStore();
  private active: ActiveExperience | null = null;
  private pausedGuide: ActiveExperience | null = null;
  private queued: DeliveredExperience | null = null;
  private justFinishedId: string | null = null;
  private destroyed = false;
  private hasChecklistCandidates = false;
  private checklist: ChecklistManager;
  private geoAgent: GeoAgentRuntime | null = null;
  private guidance: GeoGuidance | null = null;
  private guidanceControl?: HTMLButtonElement;
  private geoAgentDelivery: DeliveredGeoAgent | undefined;
  private geoGeneration = 0;
  private geoRefreshTimer: ReturnType<typeof setTimeout> | undefined;
  private lastRoute = location.href;
  private deliveryEpoch = 0;
  private surveyCheckpoints = new Map<string, Promise<void>>();
  private finishing = new Set<string>();
  private manifestAbort = new AbortController();
  private evaluations = new Map<string, { promise: Promise<void>; followUp?: Promise<void> }>();
  private owner = "";
  private context = "";
  private triggerLeases = new Map<string, { ids: Set<string>; expiresAt: number }>();

  constructor(
    private apiBase: string, private siteId: string, private session: ExperienceSession,
    private trackEvent?: (name: string) => void, private geoOptions?: GeoAgentOptions, private loadGeoAgent?: LoadGeoAgent, loadSurvey?: LoadSurveyRenderer,
  ) {
    this.renderer = new ExperienceRenderer(loadSurvey);
    this.checklist = new ChecklistManager(apiBase, siteId, session, (id, context) => this.launch(id, context));
    this.owner = this.ownerKey(); this.context = this.contextKey();
    this.state = new ExperienceStateStore(this.stateScope());
  }

  evaluate(trigger?: string, revalidate = false, initial?: InitialManifest): Promise<void> {
    if (this.destroyed) return Promise.resolve();
    this.syncContext();
    const url = manifestRequestUrl(this.apiBase, this.siteId, this.session, trigger);
    const current = this.evaluations.get(url);
    if (current) {
      if (!revalidate) return current.followUp ?? current.promise;
      const signal = this.manifestAbort.signal;
      // An ingestion acknowledgement requires a read that starts after the write.
      return current.followUp ??= current.promise.then(() =>
        signal.aborted ? undefined : this.evaluate(trigger));
    }
    const promise = this.deliver(url, trigger, initial).finally(() => {
      if (this.evaluations.get(url)?.promise === promise) this.evaluations.delete(url);
    });
    this.evaluations.set(url, { promise });
    return promise;
  }

  private invalidateDelivery(): void {
    this.manifestAbort.abort();
    this.manifestAbort = new AbortController();
    this.evaluations.clear();
    this.deliveryEpoch++;
  }

  private async deliver(url: string, trigger?: string, initial?: InitialManifest): Promise<void> {
    const context = this.contextKey();
    const signal = this.manifestAbort.signal;
    const isCurrent = () => !this.destroyed && !signal.aborted && context === this.contextKey();
    try {
      for (const [name, lease] of this.triggerLeases) if (lease.expiresAt <= Date.now()) this.triggerLeases.delete(name);
      const manifest = await this.fetchExperiences(url, signal, initial);
      if (!isCurrent() || url !== manifestRequestUrl(this.apiBase, this.siteId, this.session, trigger)) return;
      if (!trigger) this.reconcileGeoAgent(manifest.geoAgent);
      if (!trigger) {
        // Event candidates wait at most 30 seconds, but are revalidated by the
        // server with their original trigger before they can leave the queue.
        const leases = [...this.triggerLeases];
        for (let offset = 0; offset < leases.length && isCurrent(); offset += 4) {
          const candidates = await Promise.all(leases.slice(offset, offset + 4).map(async ([name, lease]) => {
            const url = manifestRequestUrl(this.apiBase, this.siteId, this.session, name);
            const result = await this.fetchExperiences(url, signal).catch(() => undefined);
            return result && this.triggerLeases.get(name) === lease && lease.expiresAt > Date.now()
              ? result.experiences.filter(item => lease.ids.has(item.id)) : [];
          }));
          manifest.experiences.push(...candidates.flat());
        }
      }
      if (!isCurrent()) return;
      if (trigger) {
        const ids = new Set(manifest.experiences.filter(item => item.id !== this.active?.experience.id).map(item => item.id));
        if (ids.size) { this.triggerLeases.delete(trigger); this.triggerLeases.set(trigger, { ids, expiresAt: Date.now() + 30_000 }); }
        else this.triggerLeases.delete(trigger);
        while (this.triggerLeases.size > 20) this.triggerLeases.delete(this.triggerLeases.keys().next().value!);
      }
      this.hasChecklistCandidates = manifest.hasChecklists;
      this.checklist.setChecklist(manifest.checklists[0] ?? null);
      const restoration = !trigger && (this.guidance?.hasSession() || this.hasStoredGuidance()) ? this.restoreGuidance(context) : undefined;
      const experiences = manifest.experiences;
      const candidates = experiences.filter((item, index, all) => item.id !== this.active?.experience.id && item.id !== this.justFinishedId && !this.finishing.has(item.id) && all.findIndex(candidate => candidate.id === item.id) === index);
      const chosen = this.eligibility.choose(candidates);
      // The checklist and launcher are already independent. Only a new overlay
      // competing for the guide's renderer needs to wait for an actual claim.
      if (restoration && chosen && !this.active && !this.pausedGuide) {
        await restoration;
        if (!isCurrent()) return;
      }
      this.justFinishedId = null;

      if (this.active) {
        const activeGuide = this.activeGuide();
        if (activeGuide && activeGuide.launchContext?.source !== "geo_agent" && chosen && chosen.priority > activeGuide.experience.priority && chosen.interruptPolicy === "interrupt") {
          this.pauseGuide();
          this.show(chosen);
        } else if (chosen) this.queued = chosen;
        return;
      }

      if (this.pausedGuide) {
        if (chosen && chosen.id !== this.pausedGuide.experience.id && chosen.priority > this.pausedGuide.experience.priority && chosen.interruptPolicy === "interrupt") this.show(chosen);
        else this.resumeGuide();
        return;
      }

      if (!chosen) return;
      const stored = this.state.getGuideProgress();
      const stepId = stored?.launchContext?.source !== "geo_agent" && isGuideDefinition(chosen.definition) && stored?.experienceId === chosen.id && stored.versionId === chosen.versionId ? stored.currentStepId : undefined;
      if (stepId && stored?.launchContext && stored.navigationAttempted && isGuideDefinition(chosen.definition)) { const step = chosen.definition.steps.find(item => item.id === stepId); const target = step && guideStepRequiresTarget(step) ? step.target : undefined; if (!matchesGuideTargetPage(target, currentPagePath())) { this.state.clearGuideProgress(chosen.id); this.checklist.setTransientActive(false); return; } }
      this.show(chosen, stepId, stepId ? stored ?? undefined : undefined);
    } catch { /* experience delivery must never affect analytics or host code */ }
  }

  onRouteChange(): void {
    if (this.destroyed) return;
    if (this.lastRoute === location.href) return;
    this.lastRoute = location.href;
    const route = this.lastRoute;
    const activeGuide = this.activeGuide();
    if (!this.geoAgent || this.geoAgentDelivery?.configuration.persistence === "page" && !this.geoAgent.hasAdaptiveTask?.()) this.clearGeoAgent();
    else this.geoAgent.screenRouteChanged?.();

    if (activeGuide?.launchContext?.source === "geo_agent") {
      this.renderer.destroy();
      activeGuide.readyStepId = null;
      const guidance = this.guidance;
      void this.evaluate();
      void guidance?.check().then(authorized => {
        if (authorized !== false && guidance.hasSession() && !this.destroyed && location.href === route && this.active === activeGuide) this.applyRouteChange(false);
      });
    } else this.applyRouteChange();
  }

  private applyRouteChange(refresh = true): void {
    const activeGuide = this.activeGuide();
    if (activeGuide) {
      const advanced = activeGuide.stepEntryRoute !== location.href && this.advanceForRoute(activeGuide);
      if (!advanced) {
        activeGuide.stepEntryRoute = location.href;
        this.persistGuide(activeGuide, "active");
        this.renderActiveGuide();
      }
      else if (!this.active) return;
    } else if (this.active) {
      this.leaveSurvey(this.active);
      this.renderer.destroy(); this.active = null; this.checklist.setTransientActive(false);
    } else if (this.pausedGuide) this.advanceForRoute(this.pausedGuide);
    if (refresh) void this.evaluate();
  }

  onCustomEvent(name: string): void {
    const activeGuide = this.activeGuide();
    if (activeGuide) {
      const step = this.currentGuideStep(activeGuide);
      if (activeGuide.readyStepId === activeGuide.currentStepId && step?.advance?.type === "custom_event" && step.advance.eventName === name) { this.advanceGuide(); return; }
    }
    void this.evaluate(name);
  }

  refreshChecklist(): Promise<void> { return this.evaluate(); }
  hasActiveChecklist(): boolean { return this.hasChecklistCandidates || this.checklist.hasChecklist(); }

  private ownerKey(): string { return JSON.stringify([this.siteId, this.session.getAnonymousId(), this.session.getIdentifiedUserId()]); }
  private contextKey(): string { return JSON.stringify([this.ownerKey(), this.session.getSessionId(), location.href]); }
  private stateScope(): string { return JSON.stringify([this.siteId, this.session.getIdentifiedUserId() ?? this.session.getAnonymousId()]); }

  /** First identification promotes anonymous guide continuation. Different
   * accounts/logout never inherit active UI; persisted server progress is kept. */
  resetContext(preserveAnonymousProgress = false): void {
    const progress = preserveAnonymousProgress ? this.state.getGuideProgress() : null;
    if (this.state.getGuideProgress()?.launchContext?.source === "geo_agent") this.state.clearGuideProgress();
    this.geoAgent?.revokeGuidance?.();
    this.guidance?.reset();
    this.guidanceControl?.remove();
    this.invalidateDelivery();
    for (const runtime of [this.active, this.pausedGuide]) if (runtime) runtime.invalidated = true;
    window.removeEventListener("pagehide", this.checkpointSurvey);
    this.surveyCheckpoints.clear();
    this.renderer.destroy(); this.active = null; this.pausedGuide = null; this.queued = null;
    this.triggerLeases.clear(); this.finishing.clear(); this.justFinishedId = null;
    this.checklist.destroy();
    this.clearGeoAgent(true);
    this.checklist = new ChecklistManager(this.apiBase, this.siteId, this.session, (id, context) => this.launch(id, context));
    this.hasChecklistCandidates = false;
    this.owner = this.ownerKey(); this.context = this.contextKey();
    this.state = new ExperienceStateStore(this.stateScope());
    if (progress && progress.launchContext?.source !== "geo_agent") this.state.setGuideProgress(progress);
  }

  private syncContext(): void {
    if (this.owner !== this.ownerKey()) this.resetContext();
    else if (this.context !== this.contextKey()) {
      this.invalidateDelivery();
      this.triggerLeases.clear(); this.queued = null; this.context = this.contextKey();
    }
  }

  private owns(runtime: ActiveExperience): boolean { return !this.destroyed && !runtime.invalidated && runtime.owner === this.ownerKey(); }

  launchExperience(experienceId: string): Promise<void> { return this.launch(experienceId, { source: "api" }); }

  private clearGeoAgent(clearPersistence = false) {
    this.geoGeneration++;
    clearTimeout(this.geoRefreshTimer);
    this.geoRefreshTimer = undefined;
    this.geoAgent?.destroy(clearPersistence);
    this.geoAgent = null;
    this.geoAgentDelivery = undefined;
    if (this.guidance) this.notifyGuidance(this.guidance.status());
  }

  private hasStoredGuidance() {
    try {
      const stored = JSON.parse(sessionStorage.getItem(`movcues:geo-guidance:${this.ownerKey()}`) ?? "null") as
        (Parameters<typeof canRestoreGuidance>[0] & { expiresAt: number }) | null;
      return Boolean(stored && Number.isFinite(stored.expiresAt) && stored.expiresAt > Date.now() && canRestoreGuidance(stored));
    } catch { return false; }
  }

  private async restoreGuidance(context: string): Promise<void> {
    try {
      if (!this.guidance) {
        const bundle = await this.loadGeoAgent?.(this.geoOptions?.bundleUrl);
        if (!bundle || this.destroyed || context !== this.contextKey()) return;
        this.ensureGuidance(bundle);
      }
      await this.guidance?.restore();
    } catch { /* A Geo claim failure cannot stop ordinary delivery. */ }
  }

  private notifyGuidance(status: GuidanceStatus) {
    this.geoAgent?.guidanceChanged?.(status);
    this.guidanceControl?.remove();
    this.guidanceControl = undefined;
    if (this.destroyed || this.geoAgent || !["starting", "started", "waiting"].includes(status.state)) return;
    this.scheduleGeoAgentCheck(this.geoGeneration);
    const control = document.createElement("button");
    control.type = "button";
    control.textContent = "Cancel walkthrough";
    control.dataset.movcuesGuidanceCancel = "";
    control.dataset.private = "";
    control.style.cssText = "position:fixed;bottom:16px;right:16px;z-index:2147483647;padding:8px 12px;border:1px solid #64748b;border-radius:8px;background:#fff;color:#0f172a;font:14px system-ui;cursor:pointer";
    control.onclick = () => this.guidance?.cancel();
    (document.body ?? document.documentElement).append(control);
    this.guidanceControl = control;
  }

  private ensureGuidance(bundle: GeoAgentBundle) {
    if (this.guidance || !bundle.createGuidance) return;
    this.guidance = bundle.createGuidance(this.apiBase, this.siteId, {
      owner: () => this.ownerKey(),
      identity: this.geoOptions?.identityToken,
      navigate: this.geoOptions?.navigateToGuidanceEntry,
      blocker: () => this.activeGuide() || this.pausedGuide ? "guide" : this.active ? "experience" : null,
      mount: (experience, id, stepId, replace) => this.mountGuidance(experience, id, stepId, replace),
      stop: id => {
        const context = this.active?.launchContext;
        if (context?.source === "geo_agent" && context.guidanceId === id) {
          void this.finish(this.active!, "dismissed", false, true);
        }
        const progress = this.state.getGuideProgress();
        if (progress?.launchContext?.source === "geo_agent" && progress.launchContext.guidanceId === id) this.state.clearGuideProgress();
      },
      notify: status => this.notifyGuidance(status),
    });
  }

  private async mountGuidance(experience: DeliveredExperience, id: string, stepId: string | undefined, replace: boolean) {
    const context = this.contextKey();
    const active = this.activeGuide() ?? this.pausedGuide;
    if (this.active && !this.activeGuide()) return false;
    if (active) {
      if (!replace || active.launchContext?.source === "geo_agent") return false;
      await this.finish(active, "dismissed", false, true);
      if (this.destroyed || this.active || this.contextKey() !== context || !this.guidance?.hasSession()) return false;
    }
    this.deliveryEpoch++;
    const progress = this.state.getGuideProgress();
    const saved = progress?.launchContext?.source === "geo_agent" && progress.launchContext.guidanceId === id &&
      progress.experienceId === experience.id && progress.versionId === experience.versionId ? progress : undefined;
    this.show({ ...experience, launchContext: { source: "geo_agent", guidanceId: id } }, saved?.currentStepId ?? stepId, saved);
    return this.activeGuide()?.experience.id === experience.id;
  }

  private reconcileGeoAgent(candidate: DeliveredGeoAgent | undefined): void {
    const current = this.geoAgentDelivery;
    if (candidate?.versionId === current?.versionId && candidate?.id === current?.id) {
      this.geoAgent?.screenRouteVerified?.();
      return;
    }
    this.clearGeoAgent();
    if (!candidate || candidate.configuration?.schemaVersion !== 1 || !this.loadGeoAgent) return;
    this.geoAgentDelivery = candidate;
    const generation = this.geoGeneration;
    const ownerKey = this.ownerKey();
    const route = location.href;
    void this.loadGeoAgent(this.geoOptions?.bundleUrl).then(bundle => {
      if (generation !== this.geoGeneration || this.destroyed || ownerKey !== this.ownerKey() || route !== location.href) return;
      if (!bundle) { this.clearGeoAgent(); return; }
      if (candidate.configuration.guidance?.enabled) this.ensureGuidance(bundle);
      this.geoAgent = bundle.mount(candidate, {
        ...this.geoOptions, mountGuidanceFollower, guidanceVisitor: this.guidance?.visitor(candidate.id), siteId: this.siteId, apiBase: this.apiBase, ownerKey,
        onUnavailable: () => { if (generation === this.geoGeneration) this.clearGeoAgent(); },
        ...(this.guidance && candidate.configuration.guidance?.enabled ? { guidance: {
          start: input => this.guidance!.start(candidate, input),
          navigate: () => { void this.guidance!.navigate(); },
          cancel: () => this.guidance!.cancel(),
          status: () => this.guidance!.status(),
        } } : {}),
      });
      if (this.guidance) this.notifyGuidance(this.guidance.status());
      this.scheduleGeoAgentCheck(generation);
    }).catch(() => { if (generation === this.geoGeneration) this.clearGeoAgent(); });
  }

  private scheduleGeoAgentCheck(generation: number): void {
    if (this.geoRefreshTimer !== undefined || this.destroyed) return;
    this.geoRefreshTimer = setTimeout(async () => {
      this.geoRefreshTimer = undefined;
      if (generation !== this.geoGeneration || this.destroyed) return;
      if (document.visibilityState !== "hidden") {
        const context = this.contextKey();
        const signal = AbortSignal.timeout(8000);
        try {
          const url = manifestRequestUrl(this.apiBase, this.siteId, this.session);
          const evaluation = this.evaluations.get(url);
          const manifest = evaluation ? await evaluation.promise.then(() => undefined) : await this.fetchExperiences(url, signal);
          if (generation === this.geoGeneration && context === this.contextKey()) {
            if (manifest) this.reconcileGeoAgent(manifest.geoAgent);
            await this.guidance?.check();
          }
        } catch { /* A temporary delivery failure is retried while the launcher is active. */ }
      }
      if (generation === this.geoGeneration && (this.geoAgentDelivery || this.guidance?.hasSession())) this.scheduleGeoAgentCheck(generation);
    }, 60_000);
  }

  destroy(): void { window.removeEventListener("pagehide", this.checkpointSurvey); this.surveyCheckpoints.clear(); this.destroyed = true; this.guidance?.destroy(); this.clearGeoAgent(); this.invalidateDelivery(); this.renderer.destroy(); this.checklist.destroy(); this.active = null; this.pausedGuide = null; this.queued = null; }

  private async fetchExperiences(url: string, signal: AbortSignal, initial?: InitialManifest): Promise<{ experiences: DeliveredExperience[]; checklists: DeliveredChecklist[]; hasChecklists: boolean; geoAgent?: DeliveredGeoAgent }> {
    const response = await (initial?.url === url ? initial.response : requestManifest(url, signal));
    if (!response.ok) {
      if (response.status >= 500 || response.status === 429) throw new Error("Experience delivery is temporarily unavailable");
      return { experiences: [], checklists: [], hasChecklists: this.hasChecklistCandidates };
    }
    const manifest = await response.json() as { experiences?: DeliveredExperience[]; checklists?: DeliveredChecklist[]; hasChecklists?: boolean; geoAgent?: DeliveredGeoAgent };
    return { experiences: Array.isArray(manifest.experiences) ? manifest.experiences : [], checklists: Array.isArray(manifest.checklists) ? manifest.checklists : [], hasChecklists: manifest.hasChecklists === true, geoAgent: manifest.geoAgent };
  }

  private show(experience: DeliveredExperience, requestedStepId?: string, progress?: GuideProgress): void {
    if (this.queued?.id === experience.id) this.queued = null;
    for (const [name, lease] of this.triggerLeases) { lease.ids.delete(experience.id); if (!lease.ids.size) this.triggerLeases.delete(name); }
    const definition = isGuideDefinition(experience.definition) ? experience.definition : null;
    const currentStepId = definition?.steps.some(step => step.id === requestedStepId) ? requestedStepId : definition?.steps[0]?.id;
    const impressionId = progress?.impressionId ?? experience.impressionId ?? null;
    const ids = (value?: string[]) => new Set(Array.isArray(value) ? value.filter(id => typeof id === "string").slice(0, 20) : []);
    const runtime: ActiveExperience = { identity: { anonymousId: this.session.getAnonymousId(), trackedUserId: this.session.getIdentifiedUserId() ?? undefined, sessionId: this.session.getSessionId(), pageViewId: this.session.getPageViewId() }, owner: this.ownerKey(), invalidated: false, experience, currentStepId, impressionId, shownRequested: Boolean(impressionId || progress?.shownRequested), shownPromise: null, stepStartedAt: null, visibleStepId: null, readyStepId: null, seenStepIds: ids(progress?.seenStepIds), completedStepIds: ids(progress?.completedStepIds), finished: false, stepEntryRoute: location.href, launchContext: progress?.launchContext ?? experience.launchContext };
    this.active = runtime;
    this.checklist.setTransientActive(runtime.launchContext?.source === "checklist");
    if (currentStepId) this.persistGuide(runtime, "active");
    const mounted = currentStepId
      ? (progress && progress.clickPending !== true && (!progress.routePath || progress.routePath !== currentPagePath()) && this.advanceForRoute(runtime, progress.routePath) ? true : (this.renderActiveGuide(), true))
      : this.renderer.render(experience, this.callbacks(runtime), currentStepId);
    if (!mounted && this.active === runtime) { this.active = null; this.checklist.setTransientActive(false); if (currentStepId) this.state.clearGuideProgress(experience.id); }
  }

  private callbacks(runtime: ActiveExperience) {
    const stepId = runtime.currentStepId;
    const valid = () => { if (runtime.owner !== this.ownerKey()) this.syncContext(); return this.owns(runtime) && this.active === runtime && !runtime.finished && runtime.currentStepId === stepId; };
    return {
      canMountSurvey: valid,
      prepareSurvey: (factory: SurveyRuntime["createResponse"]) => { runtime.survey = this.createSurveySession(runtime, factory); },
      onVisible: () => {
        if (!valid()) return;
        runtime.readyStepId = stepId ?? null;
        this.shown(runtime); this.stepVisible(runtime);
        this.reportGuidance(runtime, "visible");
      },
      onGuideStatus: (status: "delay" | "waiting" | "ready" | "unavailable") => {
        if (!valid()) return;
        if (status === "delay" || status === "waiting") this.reportGuidance(runtime, "waiting");
      },
      onDismiss: () => { if (valid()) return this.finish(runtime, "dismissed"); },
      onAction: (action: ExperienceAction) => { if (valid()) this.handleAction(runtime, action); },
      onComplete: () => { if (valid()) void this.finish(runtime, "completed"); },
      onGuideAdvance: (source?: "element_click") => { if (valid()) this.advanceGuide(source); },
      onGuideBack: () => { if (valid()) this.backGuide(); },
      onUnavailable: () => {
        if (!valid()) return;
        if (runtime.launchContext?.source === "geo_agent") {
          this.reportGuidance(runtime, "failed", "missing_target");
          return;
        }
        this.active = null;
        this.checklist.setTransientActive(false);
        if (runtime.currentStepId && runtime.launchContext) { this.state.clearGuideProgress(runtime.experience.id); this.checklist.setTransientActive(false); void this.checklist.refresh(); }
        else if (runtime.currentStepId) { this.pausedGuide = runtime; this.persistGuide(runtime, "paused"); this.checklist.setTransientActive(false); }
      },
      onSurveyLoad: runtime.experience.widgetType === "survey" ? async () => {
        window.addEventListener("pagehide", this.checkpointSurvey);
        const saved = await runtime.survey!.load();
        if (saved.closed && valid()) await this.finish(runtime, "completed", true);
        return saved;
      } : undefined,
      onSurveyAnswersChange: (answers: SurveyAnswers) => { if (valid()) runtime.survey?.answer(answers); },
      onSurveyProgress: async (answers: SurveyAnswers, stepId: string, _direction: "next" | "back", destinationStepId?: string) => {
        if (valid()) await runtime.survey?.progress(answers, destinationStepId ?? stepId);
      },
      onSurveySubmit: async (answers: SurveyAnswers, stepId: string) => {
        if (!valid()) return;
        await runtime.survey?.finish("submitted", answers, stepId);
        if (valid()) await this.finish(runtime, "completed", true);
      },
    };
  }

  private shown(runtime: ActiveExperience): void {
    if (!this.owns(runtime) || runtime.shownRequested) return;
    runtime.shownRequested = true;
    this.persistGuide(runtime, "active");
    this.state.markSeen(runtime.experience.id);
    runtime.shownPromise = this.post(runtime, "shown", undefined, "experience_shown").then(result => {
      runtime.impressionId = result?.impressionId ?? null;
      if (!runtime.impressionId && runtime.experience.widgetType === "survey") runtime.shownRequested = false;
      if (this.active === runtime) this.persistGuide(runtime, "active");
      else if (this.pausedGuide === runtime) this.persistGuide(runtime, "paused");
    });

  }

  private handleAction(runtime: ActiveExperience, action: ExperienceAction): void {
    if (!isGuideDefinition(runtime.experience.definition) || action.id) void this.recordAction(runtime, action.type);
    if (action.type === "open_url" && action.url) window.location.assign(action.url);
    if (action.type === "track_event" && action.eventName) this.trackEvent?.(action.eventName);
  }

  private async recordAction(runtime: ActiveExperience, action: string): Promise<void> {
    await runtime.shownPromise; await this.post(runtime, "action", action, "widget_interacted");
  }

  private async finish(runtime: ActiveExperience, event: "dismissed" | "completed", surveyAlreadyPersisted = false, suppressDelivery = false): Promise<void> {
    if (!this.owns(runtime) || runtime.finished) return;
    if (runtime.survey && event === "dismissed" && !surveyAlreadyPersisted) await runtime.survey.finish("abandoned");
    if (!this.owns(runtime) || runtime.finished) return;
    runtime.finished = true;
    this.deliveryEpoch++; this.finishing.add(runtime.experience.id); this.justFinishedId = runtime.experience.id;
    if (this.active === runtime) {
      if (runtime.survey) window.removeEventListener("pagehide", this.checkpointSurvey);
      this.renderer.destroy(); this.active = null;
    }
    if (this.pausedGuide === runtime) this.pausedGuide = null;
    if (runtime.currentStepId) this.state.clearGuideProgress(runtime.experience.id);
    this.reportGuidance(runtime, event === "completed" ? "completed" : "cancelled");
    await runtime.shownPromise;
    if (!this.owns(runtime)) return;
    const guide = isGuideDefinition(runtime.experience.definition);
    const eventType = guide ? (event === "completed" ? "guide_completed" : "guide_dismissed") : event === "dismissed" ? "widget_dismissed" : "widget_interacted";
    if (!runtime.survey) await this.post(runtime, event, undefined, eventType, guide ? this.currentStepPayload(runtime, event === "dismissed") : undefined);
    if (!this.owns(runtime)) return;
    this.justFinishedId = runtime.experience.id;
    this.finishing.delete(runtime.experience.id);
    this.checklist.setTransientActive(false);
    void this.checklist.refresh();
    if (!this.destroyed && !suppressDelivery) void this.evaluate();
  }

  private reportGuidance(runtime: ActiveExperience, type: Parameters<GeoGuidance["report"]>[0], failure?: "missing_target" | "runtime") {
    if (runtime.launchContext?.source !== "geo_agent" || !isGuideDefinition(runtime.experience.definition)) return;
    const steps = runtime.experience.definition.steps;
    this.guidance?.report(type, runtime.currentStepId, steps.findIndex(step => step.id === runtime.currentStepId) + 1, steps.length, failure);
  }

  private advanceGuide(source?: "element_click"): void {
    const runtime = this.activeGuide(); if (!runtime) return;
    const definition = runtime.experience.definition;
    const index = definition.steps.findIndex(step => step.id === runtime.currentStepId);
    if (index < 0) return;
    if (!runtime.completedStepIds.has(runtime.currentStepId) && runtime.visibleStepId === runtime.currentStepId) {
      runtime.completedStepIds.add(runtime.currentStepId);
      void this.post(runtime, "interaction", undefined, "guide_step_completed", this.currentStepPayload(runtime, true));
    }
    if (index === definition.steps.length - 1) { void this.finish(runtime, "completed"); return; }
    const next = definition.steps[index + 1];
    runtime.currentStepId = next.id;
    this.reportGuidance(runtime, "advanced");
    runtime.stepEntryRoute = location.href;
    runtime.clickPending = source === "element_click" && next.advance?.type === "route";
    if (runtime.clickPending) window.setTimeout(() => {
      if (!this.owns(runtime) || runtime.finished || runtime.currentStepId !== next.id) return;
      runtime.clickPending = false;
      runtime.stepEntryRoute = location.href;
      if (this.active === runtime) this.persistGuide(runtime, "active");
      else if (this.pausedGuide === runtime) this.persistGuide(runtime, "paused");
    }, 0);
    this.persistGuide(runtime, "active");
    this.renderActiveGuide();
  }

  private backGuide(): void {
    const runtime = this.activeGuide(); if (!runtime) return;
    const definition = runtime.experience.definition;
    const index = definition.steps.findIndex(step => step.id === runtime.currentStepId);
    if (index <= 0) return;
    runtime.clickPending = false;
    runtime.currentStepId = definition.steps[index - 1].id;
    runtime.stepEntryRoute = location.href;
    runtime.stepStartedAt = null; runtime.visibleStepId = null;
    this.persistGuide(runtime, "active");
    this.renderActiveGuide();
  }

  private renderActiveGuide(): void {
    const runtime = this.activeGuide(); if (!runtime) return;
    this.renderer.destroy();
    runtime.readyStepId = null;
    if (!this.currentGuideStepMatchesPage(runtime)) { this.reportGuidance(runtime, "waiting"); return; }
    this.renderer.render(runtime.experience, this.callbacks(runtime), runtime.currentStepId);
  }

  private stepVisible(runtime: ActiveExperience): void {
    if (!runtime.currentStepId || runtime.visibleStepId === runtime.currentStepId) return;
    runtime.visibleStepId = runtime.currentStepId;
    runtime.stepStartedAt = performance.now();
    if (runtime.seenStepIds.has(runtime.currentStepId)) return;
    runtime.seenStepIds.add(runtime.currentStepId); this.persistGuide(runtime, "active");
    const definition = runtime.experience.definition as RuntimeGuideDefinition;
    const stepIndex = definition.steps.findIndex(step => step.id === runtime.currentStepId);
    const stepId = runtime.currentStepId;
    void (runtime.shownPromise ?? Promise.resolve()).then(() => this.post(runtime, "interaction", undefined, "guide_step_shown", { stepId, stepIndex }));
  }

  private currentStepPayload(runtime: ActiveExperience, includeDuration: boolean): { stepId: string; stepIndex: number; durationMs?: number } | undefined {
    if (!runtime.currentStepId || !isGuideDefinition(runtime.experience.definition)) return undefined;
    const stepIndex = runtime.experience.definition.steps.findIndex(step => step.id === runtime.currentStepId);
    const durationMs = includeDuration && runtime.stepStartedAt !== null ? Math.max(0, Math.round(performance.now() - runtime.stepStartedAt)) : undefined;
    return { stepId: runtime.currentStepId, stepIndex, ...(durationMs !== undefined ? { durationMs } : {}) };
  }

  private currentGuideStepMatchesPage(runtime: ActiveExperience): boolean {
    const step = this.currentGuideStep(runtime);
    return matchesGuideTargetPage(step && guideStepRequiresTarget(step) ? step.target : undefined, currentPagePath());
  }

  private pauseGuide(): void {
    const runtime = this.activeGuide(); if (!runtime) return;
    this.renderer.destroy(); this.active = null; this.pausedGuide = runtime; this.persistGuide(runtime, "paused");
  }

  private async launch(experienceId: string, context: { source: "api" } | { source: "checklist"; checklistExperienceId: string; itemId: string }): Promise<void> {
    if (this.destroyed || this.guidance?.hasSession()) return;
    this.syncContext();
    const contextKey = this.contextKey(); const epoch = this.deliveryEpoch;
    try {
      const userId = this.session.getIdentifiedUserId();
      const response = await fetch(`${this.apiBase}/public/sites/${encodeURIComponent(this.siteId)}/experiences/${encodeURIComponent(experienceId)}/launch`, { method: "POST", credentials: "omit", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: location.href, anonymousId: this.session.getAnonymousId(), ...(userId ? { trackedUserId: userId } : {}), sessionId: this.session.getSessionId(), pageViewId: this.session.getPageViewId(), timestamp: Date.now(), source: context.source, ...(context.source === "checklist" ? { checklistExperienceId: context.checklistExperienceId, itemId: context.itemId } : {}) }) });
      if (!response.ok || this.destroyed) { this.checklist.setTransientActive(false); return; }
      const experience = await response.json() as DeliveredExperience;
      if (this.destroyed || epoch !== this.deliveryEpoch || contextKey !== this.contextKey() || !isGuideDefinition(experience.definition)) return;
      const first = experience.definition.steps[0]; const targetPath = first && guideStepRequiresTarget(first) ? first.target?.targetContext?.pagePath : undefined;
      if (targetPath && !matchesGuideTargetPage(first.target, currentPagePath())) {
        const destination = new URL(targetPath, location.origin); if (destination.origin !== location.origin) return;
        this.state.setGuideProgress({ experienceId: experience.id, versionId: experience.versionId, currentStepId: first.id, status: "paused", launchContext: experience.launchContext, navigationAttempted: true });
        this.checklist.setTransientActive(true); location.assign(destination.href); return;
      }
      if (this.active) { if (this.activeGuide()) this.pauseGuide(); else { this.leaveSurvey(this.active); this.renderer.destroy(); this.active = null; } }
      this.show(experience);
    } catch { this.checklist.setTransientActive(false); }
  }

  private resumeGuide(): void {
    const runtime = this.pausedGuide; if (!runtime) return;
    this.pausedGuide = null; this.active = runtime; this.checklist.setTransientActive(runtime.launchContext?.source === "checklist"); this.persistGuide(runtime, "active"); this.renderActiveGuide();
  }

  private advanceForRoute(runtime: ActiveExperience, previousPath?: string): boolean {
    const step = this.currentGuideStep(runtime);
    if (runtime.clickPending || !step) return false;
    if (step.advance?.type === "route") {
      if (!matchesGuideRoute(currentPagePath(), step.advance.pageRules)) return false;
    } else {
      if (runtime.launchContext?.source !== "geo_agent" || (step.advance?.type ?? "button") !== "button" ||
        !runtime.seenStepIds.has(step.id) || !isGuideDefinition(runtime.experience.definition)) return false;
      const steps = runtime.experience.definition.steps;
      const next = steps[steps.findIndex(item => item.id === step.id) + 1];
      const origin = new URL(runtime.stepEntryRoute);
      const from = previousPath ?? origin.pathname + origin.search + origin.hash;
      const to = currentPagePath();
      // Arrival can replace Continue only for an already shown step whose
      // immediate successor has a distinct, authored page target.
      if (!step.target?.targetContext || !next?.target?.targetContext ||
        !matchesGuideTargetPage(step.target, from) || matchesGuideTargetPage(step.target, to) ||
        !matchesGuideTargetPage(next.target, to)) return false;
    }
    if (runtime === this.active) this.advanceGuide();
    else {
      const definition = runtime.experience.definition as RuntimeGuideDefinition;
      const index = definition.steps.findIndex(item => item.id === runtime.currentStepId);
      if (index >= 0 && index < definition.steps.length - 1) { runtime.currentStepId = definition.steps[index + 1].id; this.persistGuide(runtime, "paused"); }
    }
    return true;
  }

  private currentGuideStep(runtime: ActiveExperience | null) {
    if (!runtime || !isGuideDefinition(runtime.experience.definition)) return undefined;
    return runtime.experience.definition.steps.find(step => step.id === runtime.currentStepId);
  }

  private activeGuide(): (ActiveExperience & { currentStepId: string; experience: DeliveredExperience & { definition: RuntimeGuideDefinition } }) | null {
    const runtime = this.active;
    return runtime?.currentStepId && isGuideDefinition(runtime.experience.definition) ? runtime as ActiveExperience & { currentStepId: string; experience: DeliveredExperience & { definition: RuntimeGuideDefinition } } : null;
  }

  private persistGuide(runtime: ActiveExperience, status: GuideProgress["status"]): void {
    if (runtime.currentStepId) { const previous = this.state.getGuideProgress(); this.state.setGuideProgress({ experienceId: runtime.experience.id, versionId: runtime.experience.versionId, currentStepId: runtime.currentStepId, status, shownRequested: runtime.shownRequested, seenStepIds: [...runtime.seenStepIds], completedStepIds: [...runtime.completedStepIds], routePath: currentPagePath(), ...(runtime.clickPending ? { clickPending: true } : {}), ...(runtime.impressionId ? { impressionId: runtime.impressionId } : {}), ...(runtime.launchContext ? { launchContext: runtime.launchContext } : {}), ...(previous?.experienceId === runtime.experience.id && previous.navigationAttempted ? { navigationAttempted: true } : {}) }); }
  }

  private async post(runtime: ActiveExperience, event: "shown" | "dismissed" | "completed" | "action" | "interaction", action?: string, eventType: "experience_shown" | "guide_step_shown" | "guide_step_completed" | "guide_completed" | "guide_dismissed" | "widget_interacted" | "widget_dismissed" = "widget_interacted", detail?: { stepId: string; stepIndex: number; durationMs?: number }): Promise<{ impressionId?: string } | null> {
    const experience = runtime.experience;
    if (!this.owns(runtime)) return null;
    try {
      if (event !== "shown" && runtime.shownPromise) await runtime.shownPromise;
      if (!this.owns(runtime)) return null;
      const launchContext = runtime.launchContext ? runtime.launchContext.source === "checklist" ? { launchSource: "checklist", sourceExperienceId: runtime.launchContext.sourceExperienceId, sourceItemId: runtime.launchContext.sourceItemId } : { launchSource: "api" } : undefined;
      const response = await fetch(`${this.apiBase}/public/sites/${encodeURIComponent(this.siteId)}/experience-events`, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "omit", keepalive: true, body: JSON.stringify({ experienceId: experience.id, versionId: experience.versionId, ...runtime.identity, impressionId: runtime.impressionId ?? undefined, event, eventType, timestamp: Date.now(), action, ...(event === "shown" && launchContext ? { launchContext } : {}), ...detail }) });
      return response.ok && response.status !== 204 ? await response.json() as { impressionId?: string } : null;
    } catch { return null; }
  }

  private createSurveySession(runtime: ActiveExperience, factory: SurveyRuntime["createResponse"]): SurveyResponseSession {
    const previousCheckpoint = this.surveyCheckpoints.get(this.surveyKey(runtime));
    const endpoint = `${this.apiBase}/public/sites/${encodeURIComponent(this.siteId)}/survey-responses`;
    const identity = async () => {
      await previousCheckpoint;
      if (!this.owns(runtime)) throw new Error("Survey context changed.");
      if (!runtime.shownRequested) this.shown(runtime);
      await runtime.shownPromise;
      if (!runtime.impressionId) throw new Error("Survey could not be started.");
      const { pageViewId: _pageViewId, ...visitor } = runtime.identity;
      return { ...visitor, impressionId: runtime.impressionId, experienceId: runtime.experience.id, versionId: runtime.experience.versionId };
    };
    return factory(endpoint, identity, () => this.owns(runtime));
  }

  private surveyKey(runtime: ActiveExperience): string {
    return JSON.stringify([runtime.owner, runtime.identity.sessionId, runtime.experience.id, runtime.experience.versionId]);
  }

  private checkpointSurvey = (): void => {
    void this.active?.survey?.checkpoint()?.catch(() => {});
  };

  private leaveSurvey(runtime: ActiveExperience): void {
    if (!runtime.survey) return;
    window.removeEventListener("pagehide", this.checkpointSurvey);
    const pending = runtime.survey.checkpoint();
    if (!pending) return;
    const key = this.surveyKey(runtime);
    const checkpoint = pending.catch(() => {}).finally(() => {
      if (this.surveyCheckpoints.get(key) === checkpoint) this.surveyCheckpoints.delete(key);
    });
    this.surveyCheckpoints.set(key, checkpoint);
  }

}

function currentPagePath(): string { return `${location.pathname}${location.search}${location.hash}`; }
