import type { DeliveredGeoAgent, GeoAgentBundle, GeoAgentOptions, GeoAgentRuntime, GuidanceStatus, LoadGeoAgent } from "../geoAgent/types";
import type { DeliveredChecklist, DeliveredExperience, ExperienceAction, RuntimeGuideDefinition, SurveyAnswers } from "../types";
import { guideStepRequiresTarget, isGuideDefinition } from "../types";
import type { ExperienceSession } from "../runtimeInterfaces";
import { EligibilityEngine } from "./EligibilityEngine";
import { ExperienceRenderer } from "./ExperienceRenderer";
import { ExperienceStateStore, type GuideProgress } from "./ExperienceStateStore";
import { ChecklistManager } from "./ChecklistManager";
import type { GeoGuidance } from "./GeoGuidance";
import type { SurveyResume } from "./SurveyRenderer";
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
  surveyResponseId: string | null;
  surveyResponsePromise: Promise<SurveyResume> | null;
  surveyResume: SurveyResume | null;
  surveyAnswers: SurveyAnswers;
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
  private renderer = new ExperienceRenderer();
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
  private finishing = new Set<string>();
  private requestGeneration = 0;
  private manifestAbort: AbortController | null = null;
  private owner = "";
  private context = "";
  private triggerLeases = new Map<string, { ids: Set<string>; expiresAt: number }>();

  constructor(
    private apiBase: string, private siteId: string, private session: ExperienceSession,
    private trackEvent?: (name: string) => void, private geoOptions?: GeoAgentOptions, private loadGeoAgent?: LoadGeoAgent,
  ) {
    this.checklist = new ChecklistManager(apiBase, siteId, session, (id, context) => this.launch(id, context));
    this.owner = this.ownerKey(); this.context = this.contextKey();
    this.state = new ExperienceStateStore(this.stateScope());
  }

  async evaluate(trigger?: string): Promise<void> {
    if (this.destroyed) return;
    this.syncContext();
    const epoch = this.deliveryEpoch;
    const request = ++this.requestGeneration;
    const context = this.contextKey();
    this.manifestAbort?.abort();
    const abort = this.manifestAbort = new AbortController();
    try {
      for (const [name, lease] of this.triggerLeases) if (lease.expiresAt <= Date.now()) this.triggerLeases.delete(name);
      const manifest = await this.fetchExperiences(trigger, abort.signal);
      if (!trigger) {
        // Event candidates wait at most 30 seconds, but are revalidated by the
        // server with their original trigger before they can leave the queue.
        for (const [name, lease] of this.triggerLeases) {
          const eventManifest = await this.fetchExperiences(name, abort.signal);
          manifest.experiences.push(...eventManifest.experiences.filter(item => lease.ids.has(item.id)));
        }
      }
      if (this.destroyed || epoch !== this.deliveryEpoch || request !== this.requestGeneration || context !== this.contextKey()) return;
      if (trigger) {
        const ids = new Set(manifest.experiences.filter(item => item.id !== this.active?.experience.id).map(item => item.id));
        if (ids.size) { this.triggerLeases.delete(trigger); this.triggerLeases.set(trigger, { ids, expiresAt: Date.now() + 30_000 }); }
        else this.triggerLeases.delete(trigger);
        while (this.triggerLeases.size > 20) this.triggerLeases.delete(this.triggerLeases.keys().next().value!);
      }
      if (!trigger) {
        this.reconcileGeoAgent(manifest.geoAgent);
        // Continuation may cross pages that do not show the chat launcher.
        if (!this.guidance && this.hasStoredGuidance()) {
          const bundle = await this.loadGeoAgent?.(this.geoOptions?.bundleUrl);
          if (bundle && !this.destroyed && context === this.contextKey()) this.ensureGuidance(bundle);
        }
        await this.guidance?.restore();
        if (this.destroyed || request !== this.requestGeneration || context !== this.contextKey()) return;
      }
      this.hasChecklistCandidates = manifest.hasChecklists;
      this.checklist.setChecklist(manifest.checklists[0] ?? null);
      const experiences = manifest.experiences;
      const candidates = experiences.filter((item, index, all) => item.id !== this.active?.experience.id && item.id !== this.justFinishedId && !this.finishing.has(item.id) && all.findIndex(candidate => candidate.id === item.id) === index);
      const chosen = this.eligibility.choose(candidates);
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
    if (this.guidance?.hasSession()) {
      void this.guidance.check().then(() => { if (!this.destroyed && location.href === route) this.applyRouteChange(); });
    } else this.applyRouteChange();
  }

  private applyRouteChange(): void {
    if (this.geoAgentDelivery?.configuration.persistence === "page") this.clearGeoAgent(true);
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
      this.renderer.destroy(); this.active = null; this.checklist.setTransientActive(false);
    } else if (this.pausedGuide) this.advanceForRoute(this.pausedGuide);
    void this.evaluate();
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
    this.manifestAbort?.abort(); this.requestGeneration++; this.deliveryEpoch++;
    for (const runtime of [this.active, this.pausedGuide]) if (runtime) runtime.invalidated = true;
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
      this.manifestAbort?.abort(); this.requestGeneration++; this.deliveryEpoch++;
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
    try { return !!sessionStorage.getItem(`movcues:geo-guidance:${this.ownerKey()}`); } catch { return false; }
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
    const owner = this.ownerKey();
    const active = this.activeGuide() ?? this.pausedGuide;
    if (this.active && !this.activeGuide()) return false;
    if (active) {
      if (!replace || active.launchContext?.source === "geo_agent") return false;
      await this.finish(active, "dismissed", false, true);
      if (this.destroyed || this.active || this.ownerKey() !== owner || !this.guidance?.hasSession()) return false;
    }
    this.deliveryEpoch++;
    this.manifestAbort?.abort();
    const progress = this.state.getGuideProgress();
    const saved = progress?.launchContext?.source === "geo_agent" && progress.launchContext.guidanceId === id &&
      progress.experienceId === experience.id && progress.versionId === experience.versionId ? progress : undefined;
    this.show({ ...experience, launchContext: { source: "geo_agent", guidanceId: id } }, saved?.currentStepId ?? stepId, saved);
    return this.activeGuide()?.experience.id === experience.id;
  }

  private reconcileGeoAgent(candidate: DeliveredGeoAgent | undefined): void {
    const current = this.geoAgentDelivery;
    if (candidate?.versionId === current?.versionId && candidate?.id === current?.id) return;
    this.clearGeoAgent();
    if (!candidate || candidate.configuration?.schemaVersion !== 1 || !this.loadGeoAgent) return;
    this.geoAgentDelivery = candidate;
    const generation = this.geoGeneration;
    const ownerKey = this.ownerKey();
    void this.loadGeoAgent(this.geoOptions?.bundleUrl).then(bundle => {
      if (generation !== this.geoGeneration || this.destroyed || ownerKey !== this.ownerKey()) return;
      if (!bundle) { this.clearGeoAgent(); return; }
      if (candidate.configuration.guidance?.enabled) this.ensureGuidance(bundle);
      this.geoAgent = bundle.mount(candidate, {
        ...this.geoOptions, guidanceVisitor: this.guidance?.visitor(candidate.id), siteId: this.siteId, apiBase: this.apiBase, ownerKey,
        onUnavailable: () => { if (generation === this.geoGeneration) this.clearGeoAgent(true); },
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
          const manifest = await this.fetchExperiences(undefined, signal);
          if (generation === this.geoGeneration && context === this.contextKey()) {
            await this.guidance?.check();
            this.reconcileGeoAgent(manifest.geoAgent);
          }
        } catch { /* A temporary delivery failure is retried while the launcher is active. */ }
      }
      if (generation === this.geoGeneration && (this.geoAgentDelivery || this.guidance?.hasSession())) this.scheduleGeoAgentCheck(generation);
    }, 60_000);
  }

  destroy(): void { this.destroyed = true; this.guidance?.destroy(); this.clearGeoAgent(); this.manifestAbort?.abort(); this.requestGeneration++; this.renderer.destroy(); this.checklist.destroy(); this.active = null; this.pausedGuide = null; this.queued = null; }

  private async fetchExperiences(trigger?: string, signal?: AbortSignal): Promise<{ experiences: DeliveredExperience[]; checklists: DeliveredChecklist[]; hasChecklists: boolean; geoAgent?: DeliveredGeoAgent }> {
    const query = new URLSearchParams({ url: location.href, anonymousId: this.session.getAnonymousId(), sessionId: this.session.getSessionId() });
    const userId = this.session.getIdentifiedUserId(); if (userId) query.set("trackedUserId", userId); if (trigger) query.set("trigger", trigger);
    const stored = this.state.getGuideProgress();
    if (stored && stored.launchContext?.source !== "geo_agent") { query.set("activeGuideId", stored.experienceId); query.set("activeGuideVersionId", stored.versionId); }
    const response = await fetch(`${this.apiBase}/public/sites/${encodeURIComponent(this.siteId)}/experiences?${query}`, { credentials: "omit", signal });
    if (!response.ok) return { experiences: [], checklists: [], hasChecklists: this.hasChecklistCandidates };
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
    const runtime: ActiveExperience = { identity: { anonymousId: this.session.getAnonymousId(), trackedUserId: this.session.getIdentifiedUserId() ?? undefined, sessionId: this.session.getSessionId(), pageViewId: this.session.getPageViewId() }, owner: this.ownerKey(), invalidated: false, experience, currentStepId, impressionId, shownRequested: Boolean(impressionId || progress?.shownRequested), shownPromise: null, surveyResponseId: null, surveyResponsePromise: null, surveyResume: null, surveyAnswers: {}, stepStartedAt: null, visibleStepId: null, readyStepId: null, seenStepIds: ids(progress?.seenStepIds), completedStepIds: ids(progress?.completedStepIds), finished: false, stepEntryRoute: location.href, launchContext: progress?.launchContext ?? experience.launchContext };
    this.active = runtime;
    this.checklist.setTransientActive(runtime.launchContext?.source === "checklist");
    if (currentStepId) this.persistGuide(runtime, "active");
    const mounted = currentStepId
      ? (progress && progress.clickPending !== true && (!progress.routePath || progress.routePath !== currentPagePath()) && this.advanceForRoute(runtime) ? true : (this.renderActiveGuide(), true))
      : this.renderer.render(experience, this.callbacks(runtime), currentStepId);
    if (!mounted && this.active === runtime) { this.active = null; this.checklist.setTransientActive(false); if (currentStepId) this.state.clearGuideProgress(experience.id); }
  }

  private callbacks(runtime: ActiveExperience) {
    const stepId = runtime.currentStepId;
    const valid = () => { if (runtime.owner !== this.ownerKey()) this.syncContext(); return this.owns(runtime) && this.active === runtime && !runtime.finished && runtime.currentStepId === stepId; };
    return {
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
        if (runtime.currentStepId && runtime.launchContext) { this.state.clearGuideProgress(runtime.experience.id); this.checklist.setTransientActive(false); void this.checklist.refresh(); }
        else if (runtime.currentStepId) { this.pausedGuide = runtime; this.persistGuide(runtime, "paused"); this.checklist.setTransientActive(false); }
      },
      onSurveyLoad: async () => {
        const saved = await this.ensureSurveyResponse(runtime);
        if (saved.closed) await this.finish(runtime, "completed", true);
        return saved;
      },
      onSurveyAnswersChange: (answers: SurveyAnswers) => { if (valid()) runtime.surveyAnswers = answers; },
      onSurveyProgress: async (answers: SurveyAnswers, stepId: string, direction: "next" | "back", destinationStepId?: string) => {
        if (!valid()) return;
        await this.persistSurvey(runtime, answers, destinationStepId ?? stepId);
        if (!valid()) return;
        if (direction === "next" && !runtime.completedStepIds.has(stepId)) {
          runtime.completedStepIds.add(stepId);
          await this.post(runtime, "interaction", undefined, "survey_step_completed", { stepId, stepIndex: this.surveyStepIndex(runtime, stepId) });
        }
      },
      onSurveySubmit: async (answers: SurveyAnswers, stepId: string) => { if (!valid()) return; await this.persistSurvey(runtime, answers, stepId, "submitted"); await this.finish(runtime, "completed", true); },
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
    if (runtime.experience.widgetType === "survey" && event === "dismissed" && !surveyAlreadyPersisted) await this.persistSurvey(runtime, runtime.surveyAnswers, null, "abandoned");
    if (!this.owns(runtime) || runtime.finished) return;
    runtime.finished = true;
    this.deliveryEpoch++; this.finishing.add(runtime.experience.id); this.justFinishedId = runtime.experience.id;
    if (this.active === runtime) { this.renderer.destroy(); this.active = null; }
    if (this.pausedGuide === runtime) this.pausedGuide = null;
    if (runtime.currentStepId) this.state.clearGuideProgress(runtime.experience.id);
    this.reportGuidance(runtime, event === "completed" ? "completed" : "cancelled");
    await runtime.shownPromise;
    if (!this.owns(runtime)) return;
    const guide = isGuideDefinition(runtime.experience.definition);
    const eventType = guide ? (event === "completed" ? "guide_completed" : "guide_dismissed") : runtime.experience.widgetType === "survey" ? (event === "completed" ? "survey_submitted" : "survey_abandoned") : event === "dismissed" ? "widget_dismissed" : "widget_interacted";
    await this.post(runtime, event, undefined, eventType, guide ? this.currentStepPayload(runtime, event === "dismissed") : undefined);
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

  private surveyStepIndex(runtime: ActiveExperience, stepId: string): number {
    const definition = runtime.experience.definition;
    return !isGuideDefinition(definition) ? definition.survey?.steps.findIndex(step => step.id === stepId) ?? -1 : -1;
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
      if (this.active) { if (this.activeGuide()) this.pauseGuide(); else { this.renderer.destroy(); this.active = null; } }
      this.show(experience);
    } catch { this.checklist.setTransientActive(false); }
  }

  private resumeGuide(): void {
    const runtime = this.pausedGuide; if (!runtime) return;
    this.pausedGuide = null; this.active = runtime; this.checklist.setTransientActive(runtime.launchContext?.source === "checklist"); this.persistGuide(runtime, "active"); this.renderActiveGuide();
  }

  private advanceForRoute(runtime: ActiveExperience): boolean {
    const step = this.currentGuideStep(runtime);
    if (runtime.clickPending || step?.advance?.type !== "route" || !matchesGuideRoute(currentPagePath(), step.advance.pageRules)) return false;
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

  private async post(runtime: ActiveExperience, event: "shown" | "dismissed" | "completed" | "action" | "interaction", action?: string, eventType: "experience_shown" | "guide_step_shown" | "guide_step_completed" | "guide_completed" | "guide_dismissed" | "survey_started" | "survey_step_completed" | "survey_submitted" | "survey_abandoned" | "widget_interacted" | "widget_dismissed" = "widget_interacted", detail?: { stepId: string; stepIndex: number; durationMs?: number }): Promise<{ impressionId?: string } | null> {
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

  private async ensureSurveyResponse(runtime: ActiveExperience): Promise<SurveyResume> {
    if (!this.owns(runtime)) throw new Error("Experience context changed.");
    if (runtime.surveyResponseId && runtime.surveyResume) return runtime.surveyResume;
    if (runtime.surveyResponsePromise) return runtime.surveyResponsePromise;
    runtime.surveyResponsePromise = (async () => {
      if (!runtime.shownRequested) this.shown(runtime);
      await runtime.shownPromise;
      if (!this.owns(runtime)) throw new Error("Experience context changed.");
      if (!runtime.impressionId) throw new Error("Survey could not be started. Please retry.");
      const response = await fetch(`${this.apiBase}/public/sites/${encodeURIComponent(this.siteId)}/survey-responses`, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "omit", keepalive: true, body: JSON.stringify(this.surveyIdentity(runtime)) });
      if (!response.ok) throw new Error("Survey could not be started. Please retry.");
      const body = await response.json() as { responseId?: string; currentStepId?: string; answers?: SurveyAnswers; submittedAt?: string | null };
      if (!this.owns(runtime)) throw new Error("Experience context changed.");
      if (!body.responseId) throw new Error("Survey response was not created. Please retry.");
      runtime.surveyResponseId = body.responseId;
      runtime.surveyAnswers = body.answers ?? {};
      runtime.surveyResume = { answers: runtime.surveyAnswers, currentStepId: body.currentStepId, closed: Boolean(body.submittedAt) };
      // The server deduplicates this event by impression, including legacy clients.
      if (response.status === 201) await this.post(runtime, "interaction", undefined, "survey_started");
      return runtime.surveyResume;
    })();
    try { return await runtime.surveyResponsePromise; }
    finally { runtime.surveyResponsePromise = null; }
  }

  private async persistSurvey(runtime: ActiveExperience, answers: SurveyAnswers, currentStepId: string | null, state?: "submitted" | "abandoned"): Promise<void> {
    runtime.surveyAnswers = { ...answers };
    await this.ensureSurveyResponse(runtime);
    if (!this.owns(runtime)) return;
    const response = await fetch(`${this.apiBase}/public/sites/${encodeURIComponent(this.siteId)}/survey-responses/${encodeURIComponent(runtime.surveyResponseId!)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "omit", keepalive: true, body: JSON.stringify({ ...this.surveyIdentity(runtime), currentStepId, answers, ...(state === "submitted" ? { submitted: true } : {}), ...(state === "abandoned" ? { abandoned: true } : {}) }) });
    if (!response.ok) throw new Error("Couldn't save your answers. Please retry.");
  }

  private surveyIdentity(runtime: ActiveExperience) {
    const { pageViewId: _pageViewId, ...identity } = runtime.identity;
    return { experienceId: runtime.experience.id, versionId: runtime.experience.versionId, impressionId: runtime.impressionId!, ...identity };
  }
}

function currentPagePath(): string { return `${location.pathname}${location.search}${location.hash}`; }
