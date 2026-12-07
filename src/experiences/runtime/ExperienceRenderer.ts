import { MINIMAL_EXPERIENCE_THEME, resolvedTheme, snapshotTheme } from "../../themes/ExperienceTheme";
import { THEME_RUNTIME_CSS } from "./ThemeStyles";
import type { DeliveredExperience, ExperienceAction, ExperienceBehavior, ExperienceContent, ExperienceDesign, RuntimeGuideDefinition, RuntimeWidgetDefinition, SurveyAnswers } from "../types";
import { getGuideStepPattern, isGuideDefinition } from "../types";
import { AnchoredCardRenderer, findTarget, waitForTarget, type RenderCallbacks } from "./AnchoredCardRenderer";
import { ToastRenderer } from "./ToastRenderer";
import { CursorFollowRenderer, type MountGuidanceFollower } from "./CursorFollowRenderer";
import { ModalRenderer } from "./ModalRenderer";
import { SlideoutRenderer } from "./SlideoutRenderer";
import { HotspotRenderer } from "./HotspotRenderer";
import { BannerRenderer } from "./BannerRenderer";
import { loadSurveyRenderer, type LoadSurveyRenderer, type SurveyResume, type SurveyRuntime } from "./SurveyRuntime";
import { LayerManager, type AppliedLayer } from "./layering/LayerManager";
import type { BuilderAction, BuilderRenderCallbacks } from "./BuilderContent";
import { guideInteractionTarget } from "./GuideStepLogic";
import { mountInlineBannerHost } from "./BannerMountManager";

export interface ExperienceRendererCallbacks {
  onVisible: () => void;
  onDismiss: () => void;
  onAction: (action: ExperienceAction) => void;
  onComplete: () => void;
  onGuideAdvance?: (source?: "element_click") => void;
  onGuideBack?: () => void;
  onUnavailable?: () => void;
  onGuideStatus?: (status: "delay" | "waiting" | "ready" | "unavailable") => void;
  prepareSurvey?: (createResponse: SurveyRuntime["createResponse"]) => void;
  onSurveyMounted?: () => void;
  canMountSurvey?: () => boolean;
  onSurveyLoad?: () => Promise<SurveyResume>;
  onSurveyAnswersChange?: (answers: SurveyAnswers) => void;
  onSurveyProgress?: (answers: SurveyAnswers, currentStepId: string, direction: "next" | "back", destinationStepId?: string) => Promise<void> | void;
  onSurveySubmit?: (answers: SurveyAnswers, currentStepId: string) => Promise<void> | void;
}

export class ExperienceRenderer {
  private host: HTMLElement | null = null;
  private renderer: { destroy(): void } | null = null;
  private cancelPendingTarget: (() => void) | null = null;
  private cleanupAdvance: (() => void) | null = null;
  private appliedLayer: AppliedLayer | null = null;
  private layerManager = new LayerManager();
  private guideTimer = 0;
  private visibleFrame = 0;
  private renderGeneration = 0;

  constructor(private readonly loadSurvey: LoadSurveyRenderer = loadSurveyRenderer) {}

  render(experience: DeliveredExperience, callbacks: ExperienceRendererCallbacks, guideStepId?: string): boolean {
    this.destroy();
    if (experience.kind === "checklist") return false;
    if (isGuideDefinition(experience.definition)) return this.renderGuide(experience, experience.definition, callbacks, guideStepId);
    return this.renderWidget(experience, experience.definition, callbacks, guideStepId);
  }

  private root(experienceId: string, behavior: Pick<ExperienceBehavior, "layer" | "zIndex">, targetElement?: Element | null): ShadowRoot {
    const root = this.createRoot(experienceId); this.host!.style.cssText = "position:fixed;inset:0;pointer-events:none"; document.documentElement.appendChild(this.host!);
    this.applyLayer(behavior, targetElement);
    return root;
  }

  private bannerRoot(experienceId: string, behavior: ExperienceBehavior): ShadowRoot {
    if (behavior.bannerDisplayMode !== "inline") return this.root(experienceId, behavior);
    const root = this.createRoot(experienceId);
    mountInlineBannerHost(this.host!, behavior.bannerPosition ?? "top");
    this.applyLayer(behavior);
    return root;
  }

  private createRoot(experienceId: string): ShadowRoot {
    this.host = document.createElement("div"); this.host.dataset.movcuesExperience = experienceId; this.host.dataset.movcuesExperienceRoot = experienceId;
    const root = this.host.attachShadow({ mode: "open" }); const style = document.createElement("style"); style.textContent = STYLES + THEME_RUNTIME_CSS; root.appendChild(style);
    return root;
  }

  private applyLayer(behavior: Pick<ExperienceBehavior, "layer" | "zIndex">, targetElement?: Element | null): void {
    if (!this.host) return;
    this.appliedLayer?.destroy();
    this.appliedLayer = this.layerManager.apply(this.host, { layer: behavior.layer, legacyZIndex: behavior.zIndex, targetElement });
  }

  private renderWidget(experience: DeliveredExperience, definition: RuntimeWidgetDefinition, callbacks: ExperienceRendererCallbacks, requestedStepId?: string): boolean {
    if (experience.widgetType === "anchored_card" || experience.widgetType === "hotspot") {
      const mount = (target: Element) => { const root = this.root(experience.id, definition.behavior, target); const renderer = experience.widgetType === "hotspot" ? new HotspotRenderer() : new AnchoredCardRenderer(); this.renderer = renderer; renderer.render(root, target, definition.content, definition.design, definition.behavior, this.callbacks(definition.content, callbacks), definition.builder, experience.widgetType ?? "anchored_card"); requestAnimationFrame(callbacks.onVisible); };
      const target = findTarget(definition.target);
      if (target) mount(target); else this.cancelPendingTarget = waitForTarget(definition.target, (element) => { this.cancelPendingTarget = null; mount(element); }, () => { this.cancelPendingTarget = null; callbacks.onUnavailable?.(); });
    } else if (experience.widgetType === "toast") {
      const root = this.root(experience.id, definition.behavior); const renderer = new ToastRenderer(); this.renderer = renderer;
      renderer.render(root, definition.content, definition.design, definition.behavior, this.callbacks(definition.content, callbacks), definition.builder);
    } else if (experience.widgetType === "cursor_follow") {
      const root = this.root(experience.id, definition.behavior); const renderer = new CursorFollowRenderer(); this.renderer = renderer;
      renderer.render(root, definition.content, definition.design, definition.behavior, this.callbacks(definition.content, callbacks), definition.builder);
    } else if (experience.widgetType === "modal") {
      const root = this.root(experience.id, definition.behavior); const renderer = new ModalRenderer(); this.renderer = renderer;
      renderer.render(root, definition.content, definition.design, definition.behavior, this.callbacks(definition.content, callbacks), definition.builder);
    } else if (experience.widgetType === "survey" && definition.survey) {
      return this.renderSurvey(experience.id, definition, definition.survey, callbacks, requestedStepId);
    } else if (experience.widgetType === "slideout") {
      const root = this.root(experience.id, definition.behavior); const renderer = new SlideoutRenderer(); this.renderer = renderer;
      renderer.render(root, definition.content, definition.design, definition.behavior, this.callbacks(definition.content, callbacks), definition.builder);
    } else if (experience.widgetType === "banner") {
      const root = this.bannerRoot(experience.id, definition.behavior); const renderer = new BannerRenderer(); this.renderer = renderer;
      renderer.render(root, definition.content, definition.design, definition.behavior, this.callbacks(definition.content, callbacks), definition.builder);
    } else return false;
    if (experience.widgetType !== "anchored_card" && experience.widgetType !== "hotspot") requestAnimationFrame(callbacks.onVisible); return true;
  }

  private renderSurvey(id: string, definition: RuntimeWidgetDefinition, survey: NonNullable<RuntimeWidgetDefinition["survey"]>, callbacks: ExperienceRendererCallbacks, requestedStepId?: string): boolean {
    const generation = this.renderGeneration;
    const route = location.href;
    const current = () => this.renderGeneration === generation;
    const unavailable = () => {
      if (!current()) return;
      this.clearSurface();
      callbacks.onUnavailable?.();
    };
    const mount = (runtime: SurveyRuntime | null) => {
      if (!current()) return;
      if (!runtime || location.href !== route || callbacks.canMountSurvey?.() === false) {
        unavailable();
        return;
      }
      const layerFor = (stepId?: string) => survey.steps.find(step => step.id === stepId)?.behavior?.layer ?? definition.behavior.layer;
      const theme = survey.presentation === "structured" && definition.visualTheme ? resolvedTheme(definition.visualTheme) : null;
      const design = theme ? { ...definition.design, theme: { ...definition.design.theme,
        siteTheme: theme, background: theme.colors.background, foreground: theme.colors.text, primary: theme.colors.primary, spacing: theme.spacing,
      } } : definition.design;
      const root = this.root(id, { ...definition.behavior, layer: layerFor(requestedStepId ?? survey.steps[0]?.id) });
      callbacks.prepareSurvey?.(runtime.createResponse);
      const renderer = runtime.createRenderer(new ModalRenderer());
      this.renderer = renderer;
      const card = renderer.render(root, definition.content, design, definition.behavior, survey, {
        onDismiss: callbacks.onDismiss,
        onLoad: callbacks.onSurveyLoad,
        onAnswersChange: callbacks.onSurveyAnswersChange,
        onProgress: (...args) => callbacks.onSurveyProgress?.(...args),
        onSubmit: (...args) => callbacks.onSurveySubmit?.(...args),
        onStepChange: stepId => this.applyLayer({ ...definition.behavior, layer: layerFor(stepId) }),
      }, requestedStepId);
      if (!card) { unavailable(); return; }
      callbacks.onSurveyMounted?.();
      this.visibleFrame = requestAnimationFrame(() => { if (current()) callbacks.onVisible(); });
    };
    try {
      const loaded = this.loadSurvey();
      if ("createRenderer" in loaded) mount(loaded);
      else void loaded.then(mount).catch(unavailable);
    } catch { unavailable(); }
    return true;
  }

  private renderGuide(experience: DeliveredExperience, definition: RuntimeGuideDefinition, callbacks: ExperienceRendererCallbacks, guideStepId?: string): boolean {
    const stepIndex = guideStepId ? definition.steps.findIndex(item => item.id === guideStepId) : 0;
    const step = definition.steps[stepIndex]; if (!step) return false;
    const generation = this.renderGeneration; let finished = false;
    const alive = () => generation === this.renderGeneration && !finished;
    const once = (run: () => void) => { if (!alive()) return; finished = true; run(); };
    const advance = (source?: "element_click") => once(() => callbacks.onGuideAdvance?.(source));
    const back = () => once(() => callbacks.onGuideBack?.());
    const dismiss = () => { if (generation !== this.renderGeneration) return; finished = true; callbacks.onDismiss(); this.destroy(); };
    const guarded = { ...callbacks, onGuideAdvance: advance, onGuideBack: back, onDismiss: dismiss };
    let stepDesign = step.size ? { ...definition.design, size: step.size } : definition.design;
    const theme = stepDesign.theme.siteTheme;
    if (theme?.version === 2 && (theme.components || theme.presentations)) {
      const state = definition.visualTheme;
      const base = snapshotTheme(state?.baseTokens ?? theme, getGuideStepPattern(step) === "modal" ? "modal" : "guide");
      const guidePresentation = (state?.baseTokens ?? theme).presentations?.guide;
      base.presentations = guidePresentation ? { guide: guidePresentation } : undefined;
      const resolved = state ? resolvedTheme({ ...state, baseTokens: base }) : base;
      stepDesign = { ...stepDesign, theme: { ...stepDesign.theme, background: resolved.colors.background,
        foreground: resolved.colors.text, primary: resolved.colors.primary, spacing: state?.overrides.spacing ?? resolved.spacing, siteTheme: resolved } };
    }
    const stepCallbacks: BuilderRenderCallbacks = {
      ordinaryActionContext: "guide",
      onDismiss: dismiss, onSecondary: dismiss,
      onPrimary: () => { if (!alive()) return; const action = step.content.primaryAction; if (action) callbacks.onAction(action); if ((step.advance?.type ?? "button") === "button") advance(); },
      onActionId: (action, label) => { if (generation === this.renderGeneration && (!finished || !["next_step", "previous_step"].includes(action.type))) this.dispatchBuilderAction(action, label, guarded); },
    };
    const visible = () => {
      if (!alive()) return; callbacks.onGuideStatus?.("ready");
      this.visibleFrame = requestAnimationFrame(() => { this.visibleFrame = 0; if (alive()) callbacks.onVisible(); });
    };
    const addBack = (card: HTMLElement) => {
      if (stepIndex === 0) return;
      const button = document.createElement("button"); button.className = "secondary"; button.textContent = "Back"; button.addEventListener("click", back); card.querySelector("footer")?.prepend(button);
    };
    const run = () => {
      if (!alive()) return; this.guideTimer = 0;
      if (getGuideStepPattern(step) === "modal") {
        const root = this.root(experience.id, { layer: step.behavior.layer ?? definition.behavior?.layer }); const renderer = new ModalRenderer(); this.renderer = renderer;
        const card = renderer.render(root, step.content, stepDesign, { dismissible: step.behavior.dismissible ?? true }, stepCallbacks, step.builder); addBack(card); visible(); return;
      }
      const missing = step.presentation?.missingTarget; const timeout = Math.max(100, Math.min(60_000, missing?.timeoutMs ?? 5000)); const deadline = Date.now() + timeout;
      const unavailable = () => {
        if (!alive()) return; callbacks.onGuideStatus?.("unavailable");
        if (missing?.action === "skip") advance(); else if (missing?.action === "dismiss") dismiss(); else callbacks.onUnavailable?.();
      };
      const resolve = (spec: import("../types").ExperienceTarget | undefined, found: (target: Element) => void) => {
        if (!alive()) return; const target = findTarget(spec); if (target) { found(target); return; }
        callbacks.onGuideStatus?.("waiting");
        this.cancelPendingTarget = waitForTarget(spec, element => { this.cancelPendingTarget = null; if (alive()) found(element); }, () => { this.cancelPendingTarget = null; unavailable(); }, Math.max(0, deadline - Date.now()));
      };
      resolve(step.target, target => {
        const mount = (interaction?: Element) => {
          if (!alive()) return; ensureGuideTargetInView(target);
          const root = this.root(experience.id, { layer: step.behavior.layer ?? definition.behavior?.layer }, target); const renderer = new AnchoredCardRenderer(); this.renderer = renderer;
          const behavior: ExperienceBehavior = { ...step.behavior, dismissible: step.behavior.dismissible ?? true };
          // A page can replace a DOM target immediately after a route update.
          // Reuse target discovery and the existing missing-target timeout in that case.
          const reconnect = step.target?.targetContext?.match === "path"
            ? () => { if (alive()) this.render(experience, callbacks, step.id); }
            : undefined;
          const card = renderer.render(root, target, step.content, stepDesign, behavior, { ...stepCallbacks, onTargetDetached: reconnect }, step.builder, "anchored_card"); addBack(card);
          if (interaction) this.listenForAdvance(interaction, step.advance?.type ?? "button", step.advance?.type === "element_hover" ? step.advance.durationMs : undefined, advance);
          visible();
        };
        const interaction = guideInteractionTarget(step);
        if (interaction && interaction !== step.target) resolve(interaction, mount); else mount(interaction ? target : undefined);
      });
    };
    const delay = Math.max(0, Math.min(30_000, step.presentation?.delayMs ?? 0));
    if (delay) { callbacks.onGuideStatus?.("delay"); this.guideTimer = window.setTimeout(run, delay); } else run();
    return true;
  }

  private listenForAdvance(target: Element, type: string, durationMs: number | undefined, advance?: (source?: "element_click") => void): void {
    if (!advance) return;
    if (type === "element_click") {
      let active = true;
      const click = (event: MouseEvent) => {
        if (!event.composedPath().includes(target)) return;
        // Observe the host activation before its handlers can stop propagation or navigate.
        queueMicrotask(() => { if (active) advance("element_click"); });
      };
      document.addEventListener("click", click, true);
      this.cleanupAdvance = () => { active = false; document.removeEventListener("click", click, true); };
    } else if (type === "element_hover") {
      let timer: number | null = null;
      const leave = () => { if (timer !== null) window.clearTimeout(timer); timer = null; };
      const enter = () => { leave(); timer = window.setTimeout(advance, durationMs ?? 500); };
      target.addEventListener("mouseenter", enter); target.addEventListener("mouseleave", leave);
      this.cleanupAdvance = () => { leave(); target.removeEventListener("mouseenter", enter); target.removeEventListener("mouseleave", leave); };
    }
  }

  private callbacks(content: ExperienceContent, callbacks: ExperienceRendererCallbacks): BuilderRenderCallbacks {
    return {
      onDismiss: () => { callbacks.onDismiss(); this.destroy(); },
      onSecondary: () => { callbacks.onDismiss(); this.destroy(); },
      onPrimary: () => { if (content.primaryAction) callbacks.onAction(content.primaryAction); if (content.primaryAction?.type === "dismiss") { callbacks.onDismiss(); this.destroy(); } },
      onActionId: (action, label) => this.dispatchBuilderAction(action, label, callbacks),
    };
  }

  private dispatchBuilderAction(action: BuilderAction, label: string, callbacks: ExperienceRendererCallbacks): void {
    const runtimeAction: ExperienceAction = { ...action, label };
    if (action.type === "next_step") { callbacks.onAction(runtimeAction); callbacks.onGuideAdvance?.(); }
    else if (action.type === "previous_step") { callbacks.onAction(runtimeAction); callbacks.onGuideBack?.(); }
    else {
      callbacks.onAction(runtimeAction);
      if (action.type === "dismiss") { callbacks.onDismiss(); this.destroy(); }
    }
  }

  private clearSurface(): void { this.renderGeneration++; clearTimeout(this.guideTimer); this.guideTimer = 0; cancelAnimationFrame(this.visibleFrame); this.visibleFrame = 0; this.cleanupAdvance?.(); this.cleanupAdvance = null; this.cancelPendingTarget?.(); this.cancelPendingTarget = null; this.renderer?.destroy(); this.renderer = null; this.appliedLayer?.destroy(); this.appliedLayer = null; this.host?.remove(); this.host = null; }
  destroy(): void { this.clearSurface(); }
}

const GUIDE_TARGET_VIEWPORT_MARGIN = 48;

function ensureGuideTargetInView(target: Element): void {
  const rect = target.getBoundingClientRect();
  const comfortablyVisible = rect.width > 0 && rect.height > 0
    && rect.top >= GUIDE_TARGET_VIEWPORT_MARGIN
    && rect.left >= GUIDE_TARGET_VIEWPORT_MARGIN
    && rect.bottom <= window.innerHeight - GUIDE_TARGET_VIEWPORT_MARGIN
    && rect.right <= window.innerWidth - GUIDE_TARGET_VIEWPORT_MARGIN;
  if (comfortablyVisible || typeof target.scrollIntoView !== "function") return;
  const prefersReducedMotion = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "center", inline: "nearest" });
}

let defaultGuidanceDesign: ExperienceDesign | undefined;
function defaultGuidanceCursorDesign(): ExperienceDesign {
  if (defaultGuidanceDesign) return defaultGuidanceDesign;
  const theme = snapshotTheme(MINIMAL_EXPERIENCE_THEME, "cursor_follow");
  return defaultGuidanceDesign = { width: "md", theme: {
    background: theme.colors.background, foreground: theme.colors.text, primary: theme.colors.primary,
    spacing: theme.spacing, borderRadius: "sm", siteTheme: theme,
  } };
}

// Geo already has the Experiences bundle. Reuse its renderer without loading
// a second rendering stack into the independently lazy interface reader.
export const mountGuidanceFollower: MountGuidanceFollower = (root, saved, input) => {
  const design = saved?.design ?? defaultGuidanceCursorDesign();
  const style = document.createElement("style");
  style.textContent = STYLES + THEME_RUNTIME_CSS;
  root.append(style);
  const renderer = new CursorFollowRenderer();
  const ignore = () => {};
  renderer.render(root, { heading: input.label, body: input.instruction }, design,
    { dismissible: false, cursorOffset: saved?.cursorOffset },
    { onPrimary: ignore, onSecondary: ignore, onDismiss: ignore }, saved?.builder, input);
  return { setTarget: target => renderer.setTarget(target), setTracking: tracking => renderer.setTracking(tracking),
    destroy: () => renderer.destroy() };
};

const STYLES = `
  :host{all:initial}.card{pointer-events:auto;position:fixed;box-sizing:border-box;width:320px;max-width:calc(100vw - 16px);padding:18px;background:var(--movcues-bg);color:var(--movcues-fg);font:14px/1.45 ui-sans-serif,system-ui,sans-serif;box-shadow:0 12px 38px rgba(0,0,0,.22);border:1px solid rgba(0,0,0,.12)}
  .card[data-width=sm]{width:260px}.card[data-width=lg]{width:400px}.card[data-radius=sm]{border-radius:6px}.card[data-radius=md]{border-radius:12px}.card[data-radius=lg]{border-radius:20px}
  .builder-card{padding:0;background:transparent;border:0;box-shadow:none}.builder-content{box-sizing:border-box;width:100%;max-width:100%;overflow:visible}
  .movcues-anchor-pointer{position:absolute;width:var(--movcues-pointer-size);height:var(--movcues-pointer-size);pointer-events:none;z-index:0}.movcues-anchor-pointer svg{display:block;width:100%;height:100%;overflow:visible}.movcues-anchor-pointer[data-placement=bottom]{top:calc(-1 * var(--movcues-pointer-size));transform:translateX(-50%)}.movcues-anchor-pointer[data-placement=top]{bottom:calc(-1 * var(--movcues-pointer-size));transform:translateX(-50%) rotate(180deg)}.movcues-anchor-pointer[data-placement=right]{left:calc(-1 * var(--movcues-pointer-size));transform:translateY(-50%) rotate(-90deg)}.movcues-anchor-pointer[data-placement=left]{right:calc(-1 * var(--movcues-pointer-size));transform:translateY(-50%) rotate(90deg)}.builder-content,.legacy-content{position:relative;z-index:1}
  h2{font:600 17px/1.3 ui-sans-serif,system-ui,sans-serif;margin:0 24px 7px 0}p{margin:0;white-space:pre-wrap}footer{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}button{border:0;border-radius:7px;padding:8px 12px;font:600 13px ui-sans-serif,system-ui,sans-serif;cursor:pointer}.primary{background:var(--movcues-primary);color:#fff}.secondary{background:transparent;color:inherit}
  .toast{position:fixed!important}.toast[data-position=top-left]{top:16px;left:16px}.toast[data-position=top-right]{top:16px;right:16px}.toast[data-position=bottom-left]{bottom:16px;left:16px}.toast[data-position=bottom-right]{bottom:16px;right:16px}.cursor{left:0;top:0}@media(prefers-reduced-motion:reduce){.card{transition:none!important}}
  .backdrop{pointer-events:auto;position:fixed;inset:0;background:rgba(0,0,0,var(--movcues-backdrop-opacity,.45))}
  .modal{left:50%;top:50%;transform:translate(-50%,-50%)}.modal[data-layout=fullscreen],.modal[data-size-width=full]{inset:12px;width:auto!important;max-width:none!important;transform:none;display:flex;flex-direction:column;justify-content:center}.modal[data-layout=fullscreen] footer,.modal[data-size-width=full] footer{justify-content:center}
  .slideout[data-position=top-left]{top:16px;left:16px}.slideout[data-position=top-right]{top:16px;right:16px}.slideout[data-position=bottom-left]{bottom:16px;left:16px}.slideout[data-position=bottom-right]{bottom:16px;right:16px}.slideout[data-position=center-left]{left:16px;top:50%;transform:translateY(-50%)}.slideout[data-position=center-right]{right:16px;top:50%;transform:translateY(-50%)}
  .banner{max-width:none;border-radius:0!important}.banner[data-display-mode=overlay]{left:0;right:0;width:auto!important}.banner[data-display-mode=overlay][data-position=top]{top:0}.banner[data-display-mode=overlay][data-position=bottom]{bottom:0}.banner[data-display-mode=inline]{position:relative;inset:auto;width:100%!important;max-width:none}.banner.builder-card{display:block}.banner .builder-content{width:100%;max-width:100%}.banner:not(.builder-card) .legacy-content{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:16px;align-items:center}.banner:not(.builder-card) h2,.banner:not(.builder-card) p{grid-column:1}.banner:not(.builder-card) footer{grid-column:2;grid-row:1/span 2;margin:0;padding-right:24px}
  .hotspot{pointer-events:auto;position:fixed;width:18px;height:18px;padding:0;border:3px solid #fff;border-radius:50%;background:var(--movcues-hotspot);box-shadow:0 1px 5px rgba(0,0,0,.35);color:#fff;font:700 12px/12px ui-sans-serif,system-ui,sans-serif}.hotspot[data-style=pulse]::after{content:"";position:absolute;inset:-7px;border:2px solid var(--movcues-hotspot);border-radius:50%;animation:movcues-pulse 1.8s ease-out infinite}.hotspot[data-style=dot]{width:14px;height:14px}.hotspot[data-style=question]{width:22px;height:22px}@keyframes movcues-pulse{0%{transform:scale(.65);opacity:.85}100%{transform:scale(1.45);opacity:0}}@media(prefers-reduced-motion:reduce){.hotspot::after{animation:none}}
`;
