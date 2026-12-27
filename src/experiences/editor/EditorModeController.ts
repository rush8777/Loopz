import { EditorDock, dockIcon, dockPopup, dockTrigger, geoDockMark } from "./EditorDock";
import { EDITOR_PANEL_DESIGN, panelIcon } from "./EditorPanelDesign";
import { EditorHistory } from "./EditorHistory";
import { ChecklistEditor } from "./ChecklistEditor";
import type { EditorChecklistDefinition } from "../types";
import { isChecklistDefinition } from "../types";
import type { SurveyEditor } from "./SurveyEditor";
import { loadLegacySurveyEditor, type LegacySurveyEditor, type LoadLegacySurveyEditor } from "./LegacySurveyEditor";
import { surveyBranchErrors } from "../survey/SurveyLogic";
import type {
  EditorDefinition,
  EditorDraft,
  ExperienceBehavior,
  ExperienceContent,
  ExperienceLayer,
  ExperienceTarget,
  ExperienceTargeting,
  GuideAdvance,
  PageRule,
  RuntimeGuideDefinition,
  RuntimeWidgetDefinition,
  SurveyConfig,
  WidgetBuilderState,
} from "../types";
import { getGuideStepPattern, guideStepRequiresTarget, isGuideDefinition } from "../types";
import type { EditorAuthoringState, EditorContinuation, EditorSession } from "../runtimeInterfaces";
import { clearEditorContinuation, readEditorContinuation, storeEditorContinuation } from "../editorContinuation";
import { exchangeEditorSession } from "../editorFastStart";
import { RouteObserver } from "../../dom/RouteObserver";
import { ExperienceRenderer } from "../runtime/ExperienceRenderer";
import { getBuilderWidgetPresentation, resolveBuilderPresentation } from "../runtime/BuilderContent";
import { restoreThemeCells, stageThemeSource } from "./SourceDocumentAdapter";
import { findTarget } from "../runtime/AnchoredCardRenderer";
import { DraftConflictError, EditorAiRequestError, EditorBridge, EditorSessionExpiredError } from "./EditorBridge";
import type { EditorAiStreamEvent, EditorAiProgressStage } from "./EditorAiProgress";
import { GuidedCaptureController } from "./GuidedCaptureController";
import { ElementPicker } from "./ElementPicker";
import { OnsiteContentEditor, type OnsiteComponentSelection } from "./OnsiteContentEditor";
import { OnsiteCompositionEditor, type CompositionSelection } from "./OnsiteCompositionEditor";
import { applyOnsiteDocument, cloneOnsite, createOnsiteDocument, duplicateDocument, listBlocks, onsiteDocumentFromBuilder, remapWidgetStyle, type OnsiteBlock, type OnsiteCell } from "../onsite/OnsiteDocument";
import { guideInteractionTarget, guideStepConfigurationErrors, matchesGuideRoute, matchesGuideTargetPage } from "../runtime/GuideStepLogic";
import type { VisualPresetId, VisualThemeState } from "../../themes/types";
import { EXPERIENCE_PRESETS, resolvedTheme, authoringThemeSnapshot } from "../../themes/ExperienceTheme";
import { applyEditorAiProposal, applyGuideAiProposal, editorAiContext, guideAiContext, type EditorAiProposal } from "./AiEditing";
import type { SurveyAiProposal } from "./SurveyAiEditing";
import { applyChecklistAiProposal, checklistAiContext, type ChecklistAiProposal } from "./ChecklistAiEditing";
import { applySourceMarkup, isSourceAuthored, type ReplaceMarkupOperation } from "./SourceAuthoring";
import { ordinaryButtonActionsFor } from "../OrdinaryButtonAction";

type EditorMode = "design" | "target" | "navigate" | "preview";
type TargetStatus = "found" | "off-page" | "missing" | "unconfigured";
type AiProgressItem = { key: "preparing" | EditorAiProgressStage | "complete"; label: string; detail: string; status: "waiting" | "active" | "complete" | "error" | "cancelled" };
type AiChatMessage = { id: string; role: "user" | "assistant"; text: string; progress?: { startedAt: number; current: string; finished: boolean; items: AiProgressItem[] } };

export class EditorModeController {
  private dock: EditorDock | null = null;
  private root: ShadowRoot | null = null;
  private picker = new ElementPicker();
  private capture: GuidedCaptureController | null = null;
  private preview: ExperienceRenderer;
  private contentEditor: OnsiteContentEditor | null = null;
  private compositionEditor: OnsiteCompositionEditor | null = null;
  private componentSelection: OnsiteComponentSelection | null = null;
  private compositionSelection: CompositionSelection | null = null;
  private routeObserver = new RouteObserver();
  private routeUnsubscribe: (() => void) | null = null;
  private mutationObserver: MutationObserver | null = null;
  private expiryTimer = 0;
  private validationTimer = 0;
  private saveTimer = 0;
  private saveInFlight: Promise<boolean> | null = null;
  private targetRefreshTimer = 0;
  private selectionGeneration = 0;
  private bridge: EditorBridge | null = null;
  private session: EditorSession | null = null;
  private draft: EditorDraft | null = null;
  private definition: EditorDefinition | null = null;
  private guide: RuntimeGuideDefinition | null = null;
  private survey: SurveyConfig | null = null;
  private legacySurveyEditor: LegacySurveyEditor | null = null;
  private structuredSurveyPreview = false;
  private surveyEditor: SurveyEditor | null = null;
  private checklist: EditorChecklistDefinition | null = null;
  private checklistEditor: ChecklistEditor | null = null;
  private stepIndex = 0;
  private mode: EditorMode = "design";
  private dirty = false;
  private editGeneration = 0;
  private history = new EditorHistory<{ definition: EditorDefinition | EditorChecklistDefinition; selection: CompositionSelection | null; stepIndex: number }>(value => JSON.stringify(value.definition));
  private historyTyping = false;
  private restoringHistory = false;
  private preferredSelection: CompositionSelection | null = null;
  private aiPreviewLocation: { index: number; selection: CompositionSelection | null } | null = null;
  private saveState: "clean" | "dirty" | "saving" | "failed" | "conflict" | "expired" = "clean";
  private reconnecting = false;
  private recoveryDraft: string | null = null;
  private lifecycle = 0;
  private previewRendered = false;
  private previewGeneration = 0;
  private currentPath = "";
  private guidePreviewComplete = false;
  private guidePreviewEntryPath = "";
  private guidePreviewClickPending = false;
  private guideLaunchPath: string | undefined;
  private guidePreviewDestination: URL | null = null;
  private previewConsentVersion = 0;
  private previewDevice: "desktop" | "tablet" | "mobile" = "desktop";
  private previewReturnMode: Exclude<EditorMode, "preview"> = "design";
  private aiRetryPrompt = "";
  private aiConversationId: string | undefined;
  private aiMessages: AiChatMessage[] = [];
  private aiProposal: { value: EditorAiProposal | SurveyAiProposal | ChecklistAiProposal; revision: number; generation: number; selectionKey: string } | null = null;
  private aiResolvedTargets = new Map<number, ExperienceTarget>();
  private aiPreviewOriginal: (RuntimeGuideDefinition & { targeting: ExperienceTargeting }) | null = null;
  private aiPreviewCandidate: (RuntimeGuideDefinition & { targeting: ExperienceTargeting }) | null = null;
  private aiPreviewReturnMode: EditorMode | null = null;
  private surveyAiPreviewOriginal: (RuntimeWidgetDefinition & { targeting: ExperienceTargeting }) | null = null;
  private surveyAiPreviewCandidate: (RuntimeWidgetDefinition & { targeting: ExperienceTargeting }) | null = null;
  private checklistAiPreviewOriginal: EditorChecklistDefinition | null = null;
  private checklistAiPreviewCandidate: EditorChecklistDefinition | null = null;
  private widgetAiPreviewOriginal: (RuntimeWidgetDefinition & { targeting: ExperienceTargeting }) | null = null;
  private widgetAiPreviewCandidate: (RuntimeWidgetDefinition & { targeting: ExperienceTargeting }) | null = null;
  private aiAbort: AbortController | null = null;
  private aiRequestGeneration = 0;
  private aiMessageSequence = 0;
  private aiProgressTimer = 0;
  private persistBeforePageLeave = () => this.updateContinuation();
  private restoreAfterBackNavigation = (event: PageTransitionEvent) => {
    if (!event.persisted || !this.guidePreviewDestination) return;
    this.clearGuidePreviewNavigation();
    this.dock?.show(null);
    this.updateContinuation();
  };
  private protectUnsavedChanges = (event: BeforeUnloadEvent) => { if (!this.dirty && !this.saveInFlight && !this.contentEditor?.isComposing() && !this.compositionEditor?.isComposing()) return; event.preventDefault(); event.returnValue = ""; };

  constructor(private apiBase: string, loadSurvey?: import("../runtime/SurveyRuntime").LoadSurveyRenderer, private readonly loadLegacySurvey: LoadLegacySurveyEditor = loadLegacySurveyEditor) {
    this.preview = new ExperienceRenderer(loadSurvey);
  }

  async start(rawToken: string): Promise<boolean> {
    const exchanged = await exchangeEditorSession(this.apiBase, rawToken);
    if (!exchanged) return false;
    return this.startAuthenticatedSession(exchanged.session, exchanged.draft);
  }

  /** The core SDK exchanges the one-time token while the editor bundle downloads. */
  async startAuthenticatedSession(session: EditorSession, draft?: EditorDraft): Promise<boolean> {
    if (!validSession(session)) return false;
    try {
      const clean = new URL(location.href);
      const requestedStep = Number(clean.searchParams.get("movcues_editor_step") ?? "0");
      const requestedStepId = clean.searchParams.get("movcues_editor_step_id") ?? undefined;
      clean.searchParams.delete("movcues_editor_step_id");
      clean.searchParams.delete("movcues_editor_token");
      clean.searchParams.delete("movcues_editor_step");
      history.replaceState(history.state, "", clean.toString());
      return await this.activate(session, { requestedStep, requestedStepId, launchPath: currentPagePath() }, draft);
    } catch {
      this.destroy();
      return false;
    }
  }

  async resume(continuation: EditorContinuation): Promise<boolean> {
    return this.resumeWithDraft(continuation);
  }

  /** Use a fresh server draft already fetched in parallel with the editor bundle. */
  async resumeWithDraft(continuation: EditorContinuation, draft?: EditorDraft): Promise<boolean> {
    if (!validSession(continuation.session)) {
      clearEditorContinuation();
      return false;
    }
    try {
      return await this.activate(continuation.session, { restoredState: continuation.editorState }, draft);
    } catch {
      this.destroy();
      return false;
    }
  }

  private async activate(session: EditorSession, options: { requestedStep?: number; requestedStepId?: string; restoredState?: EditorAuthoringState; launchPath?: string }, prefetchedDraft?: EditorDraft, reuseDock = false): Promise<boolean> {
    this.teardown(false, reuseDock);
    const bridge = new EditorBridge(this.apiBase, session.sessionId, session.accessToken);
    let draft: EditorDraft;
    try { draft = prefetchedDraft ?? await bridge.load(); }
    catch { clearEditorContinuation(); return false; }
    if (draft.experience.kind === "checklist" && draft.experience.builderMode !== "onsite") { clearEditorContinuation(); return false; }

    this.bridge = bridge;
    this.session = session;
    this.draft = draft;
    this.checklist = isChecklistDefinition(draft.version.definition) ? draft.version.definition : null;
    this.definition = this.checklist ? checklistEditorAdapter(this.checklist) : draft.version.definition as EditorDefinition;
    this.guide = isGuideDefinition(this.definition) ? this.definition : null;
    this.survey = !this.guide && draft.experience.widgetType === "survey" ? (this.definition as RuntimeWidgetDefinition).survey ?? null : null;
    this.structuredSurveyPreview = this.survey?.presentation === "structured";
    if (this.survey && !this.structuredSurveyPreview && draft.experience.builderMode === "onsite") {
      const adapter = await this.loadLegacySurvey();
      if (this.bridge !== bridge || !adapter) return false;
      this.legacySurveyEditor = adapter;
    }
    const selectableSteps = this.guide?.steps ?? this.survey?.steps;
    const restored = options.restoredState?.experienceId === draft.experience.id ? options.restoredState : undefined;
    this.guideLaunchPath = this.guide ? options.launchPath ?? restored?.guideLaunchPath : undefined;
    const restoredIndex = selectableSteps && restored?.selectedStepId ? selectableSteps.findIndex(step => step.id === restored.selectedStepId) : -1;
    const requestedIndex = options.requestedStepId ? selectableSteps?.findIndex(step => step.id === options.requestedStepId) ?? -1 : undefined;
    if (requestedIndex === -1) throw new Error("This step is no longer in the saved draft.");
    this.stepIndex = selectableSteps ? restoredIndex >= 0 ? restoredIndex : requestedIndex ?? clampStep(options.requestedStep ?? 0, selectableSteps.length) : 0;
    this.currentPath = currentPagePath();
    const restoredMode = (restored as { mode?: string } | undefined)?.mode;
    this.mode = restoredMode === "select" ? "target" : restoredMode === "design" || restoredMode === "target" || restoredMode === "navigate" || restoredMode === "preview" ? restoredMode : draft.experience.builderMode === "onsite" ? "design" : "target";
    const preview = this.mode === "preview" && restoredIndex >= 0 && restored?.guidePreview?.versionId === draft.version.id
      ? restored.guidePreview : undefined;
    this.previewReturnMode = preview?.returnMode === "design" || preview?.returnMode === "target" || preview?.returnMode === "navigate"
      ? preview.returnMode : draft.experience.builderMode === "onsite" ? "design" : "target";
    if (restored?.guidePreview?.starting && (!preview || this.currentPath !== preview.entryPath)) this.mode = this.previewReturnMode;
    if (this.structuredSurveyPreview) { this.mode = "preview"; this.previewReturnMode = "navigate"; }
    this.guidePreviewClickPending = false;
    this.guidePreviewEntryPath = preview?.clickPending ? this.currentPath : preview?.entryPath ?? this.currentPath;
    this.guidePreviewComplete = preview?.completed ?? false;
    if (preview && !preview.starting && this.guide && this.matchesPreviewRoute(this.currentPath)) {
      this.guidePreviewEntryPath = this.currentPath;
      if (this.stepIndex + 1 < this.guide.steps.length) this.stepIndex++;
      else this.guidePreviewComplete = true;
    }
    this.history.reset({ definition: cloneOnsite(this.checklist ?? this.definition), selection: null, stepIndex: this.stepIndex });
    this.updateContinuation();
    this.dock ??= new EditorDock();
    if (draft.guidedCapture && this.guide && draft.experience.builderMode === "onsite") {
      this.capture = new GuidedCaptureController(bridge, session, draft, version => {
        void this.activate(session, { requestedStep: 0, launchPath: this.guideLaunchPath }, { ...draft, guidedCapture: false, version }, true);
      }, finished => {
        window.opener?.focus();
        this.teardown(true, false, true);
        if (finished && window.opener) window.close();
      }, this.dock);
      this.capture.mount();
    } else this.mount();
    this.expiryTimer = window.setTimeout(() => this.expireSession(), Math.max(0, Date.parse(session.expiresAt) - Date.now()));
    this.validationTimer = window.setInterval(() => { void this.validateSession(bridge); }, 15_000);
    return true;
  }

  private async validateSession(bridge: EditorBridge): Promise<void> {
    try {
      await bridge.checkSession();
      if (this.bridge !== bridge || !this.reconnecting) return;
      this.reconnecting = false;
    } catch (error) {
      if (this.bridge !== bridge) return;
      if (error instanceof EditorSessionExpiredError) { this.expireSession(); return; }
      this.reconnecting = true;
    }
    this.capture?.setReconnecting(this.reconnecting);
    this.showSaveState();
  }

  private mount(): void {
    if (!this.draft || !this.definition) return;
    const dock = this.dock!;
    this.root = dock.root;
    if (this.structuredSurveyPreview) {
      this.mountSurveyPreview(dock);
      return;
    }
    const { controls, popups } = this.panelMarkup(this.draft);
    dock.mount(STYLE + GUIDE_STYLE + EDITOR_PANEL_DESIGN, controls, popups);
    if (this.guide) this.root.querySelector('[data-inspector="step"]')?.insertAdjacentHTML("beforeend", this.guideBehaviorMarkup());

    if (this.survey && this.legacySurveyEditor) this.surveyEditor = new this.legacySurveyEditor.SurveyEditor(this.root, this.survey, {
      index: () => this.stepIndex, composer: () => this.compositionEditor, canEdit: () => this.mode === "design" && this.saveState !== "expired",
      flush: () => this.flushContent(), changed: () => this.changed(false), error: errors => this.showValidation(errors),
      stepsChanged: index => { this.compositionEditor?.destroy(); this.compositionEditor = null; this.compositionSelection = null; this.stepIndex = index; this.changed(); this.refreshStepBar(); },
    });
    if(this.checklist)this.checklistEditor=new ChecklistEditor(this.root,this.checklist,this.draft.references??{guides:[],segments:[]},{
      composer:()=>this.compositionEditor,canEdit:()=>this.mode==="design"&&this.saveState!=="expired",flush:()=>this.flushContent(),changed:()=>this.changed(false),render:()=>{this.renderPreview();this.syncPanel();},error:errors=>this.showValidation(errors)
    });
    this.bindPanel();
    this.syncPanel();
    this.applyMode();

    this.routeUnsubscribe = this.routeObserver.onChange(() => this.onRouteChange());
    this.routeObserver.start();
    window.addEventListener("pagehide", this.persistBeforePageLeave);
    window.addEventListener("pageshow", this.restoreAfterBackNavigation);
    document.addEventListener("click", this.protectPreviewNavigation, true);
    document.addEventListener("submit", this.protectPreviewSubmission, true);
    window.addEventListener("beforeunload", this.protectUnsavedChanges);
    this.configureDiagnostics();
  }

  private mountSurveyPreview(dock: EditorDock): void {
    dock.mount(STYLE, `<div class="dock-group"><span class="dock-indicator">Survey preview</span>
      <select aria-label="Preview step" data-survey-preview-step></select>
      <button type="button" data-reset-preview aria-label="Restart preview">${dockIcon("restart")}</button>
      <button type="button" data-close aria-label="Close preview">${dockIcon("close")}</button>
      <span data-preview-limit role="status"></span></div>`, "");
    dock.setMode("preview");
    const select = dock.root.querySelector<HTMLSelectElement>("[data-survey-preview-step]")!;
    const restart = () => { this.setText("[data-preview-limit]", ""); this.renderPreview(); };
    this.survey!.steps.forEach((step, index) => select.add(new Option(step.content.heading || `Step ${index + 1}`, String(index))));
    select.value = String(this.stepIndex);
    select.addEventListener("change", () => {
      this.stepIndex = Number(select.value);
      this.updateContinuation();
      restart();
    });
    dock.root.querySelector("[data-reset-preview]")?.addEventListener("click", restart);
    dock.root.querySelector("[data-close]")?.addEventListener("click", () => void this.close());
    this.routeUnsubscribe = this.routeObserver.onChange(() => this.onRouteChange());
    this.routeObserver.start();
    this.renderPreview();
  }

  private panelMarkup(draft: EditorDraft): { controls: string; popups: string } {
    const selectableSteps = this.guide?.steps ?? this.survey?.steps;
    const aiEligible = draft.experience.builderMode === "onsite" && ["guide", "widget", "checklist"].includes(draft.experience.kind);
    const stepMarkup = selectableSteps ? `<section class="step-navigator dock-pop-body" data-guide><div class="step-flow" data-step-flow>${this.stepButtons()}</div>${this.guide ? `<div class="step-bar-actions" data-step-bar-actions><button type="button" class="secondary-button compact step-bar-action" data-add-step="modal" aria-label="Add modal step" title="Add modal step"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="3"/><path d="M12 8v8M8 12h8"/></svg></button><button type="button" class="secondary-button compact step-bar-action" data-add-step="anchored_card" aria-label="Add anchored step" title="Add anchored step"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M15 15l4 4"/></svg></button><button type="button" class="secondary-button compact step-bar-action" data-duplicate-step aria-label="Duplicate selected step" title="Duplicate selected step"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="11" height="11" rx="1"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg></button><button type="button" class="secondary-button compact step-bar-action" data-step-left aria-label="Move step earlier" title="Move step earlier"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6M8 12h10"/></svg></button><button type="button" class="secondary-button compact step-bar-action" data-step-right aria-label="Move step later" title="Move step later"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 6 6 6-6 6M16 12H6"/></svg></button><button type="button" class="secondary-button compact step-bar-action step-bar-delete" data-delete-step aria-label="Delete selected step" title="Delete selected step"${this.guide.steps.length <= 1 ? " disabled" : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M9 7l1-2h4l1 2m-9 0 1 13h10l1-13"/></svg></button></div>` : ""}</section>` : "";
    const designDisabled = draft.experience.builderMode !== "onsite" ? " disabled title=\"Content is edited in the GrapesJS Dashboard Builder\"" : "";
    const geoMark = geoDockMark;
    const settings = dockTrigger("settings", "Properties", panelIcon("properties") + '<span class="dock-wide-label">Settings</span>', 'data-inspector-tab="properties"');
    const geo = aiEligible
      ? dockTrigger("geo", "AI assistant", geoMark + 'Geo', 'data-inspector-tab="ai" data-geo')
      : `<span class="dock-brand-mark" title="Movcues">${panelIcon("ai")}</span>`;
    const controls = `
      <div class="dock-group" data-design-controls>${geo}</div>
      <div class="dock-group dock-modes" data-design-controls role="group" aria-label="Editor mode">
        <button type="button" data-mode="design" aria-label="Edit" title="Edit"${designDisabled}>${dockIcon("edit")}<span>Edit</span></button>
        <button type="button" data-mode="target" aria-label="Target" title="Reselect page target">${dockIcon("target")}</button>
        <button type="button" data-mode="navigate" aria-label="Navigate" title="Navigate">${dockIcon("navigate")}<span>Navigate</span></button>
      </div>
      ${selectableSteps ? `<div class="dock-group" data-design-controls>
        <button type="button" data-dock-step="-1" aria-label="Previous step" title="Previous step">${dockIcon("left")}</button>
        ${dockTrigger("steps", "Manage steps", '<span class="dock-chip" data-step-label></span>')}
        <button type="button" data-dock-step="1" aria-label="Next step" title="Next step">${dockIcon("right")}</button>
        ${dockTrigger("steps", "Add step", dockIcon("plus"), 'data-open-add')}
      </div>` : ""}
      <div class="dock-group" data-design-controls>${settings}
        <button type="button" data-mode="preview" aria-label="Preview" title="Preview">${dockIcon("play")}<span class="dock-wide-label">Preview</span></button>
      </div>
      <div class="dock-group" data-preview-dock hidden>
        <span class="dock-indicator">Preview</span>
        ${this.guide ? `<div class="dock-group" data-guide-preview hidden>
          <button type="button" data-preview-back aria-label="Previous preview step" title="Previous preview step">${dockIcon("left")}</button>
          <span class="dock-chip" data-preview-step></span>
          <button type="button" data-preview-next aria-label="Next preview step" title="Next preview step">${dockIcon("right")}</button>
          <button type="button" data-preview-start data-preview-reset data-reset-preview aria-label="Restart preview from the first step" title="Restart preview">${dockIcon("restart")}</button>
          <button type="button" data-preview-test hidden>Test event</button>
        </div>` : `<button type="button" data-reset-preview aria-label="Restart preview" title="Restart preview">${dockIcon("restart")}</button>`}
        ${dockTrigger("preview", "Preview status", dockIcon("more"), 'data-preview-status-button')}
        ${aiEligible ? dockTrigger("geo", "Review Geo proposal", geoMark, 'data-preview-geo hidden') : ""}
        <button type="button" data-exit-preview>Exit preview</button>
      </div>
      <div class="dock-group">
        ${dockTrigger("status", "Draft status", '<span class="dock-status-text" data-save-state role="status" aria-live="polite">Draft saved</span>', 'data-dock-save-state')}
        <button type="button" data-save data-primary aria-label="Save draft">Save</button>
        ${dockTrigger("session", "Editor actions", dockIcon("more"), 'data-session-actions')}
        <button type="button" data-close aria-label="Close editor" title="Close editor">${dockIcon("close")}</button>
      </div>`;

    const geoMarkup = `
        <section class="section ai-panel" data-ai-panel>
          <p class="muted" data-ai-context>Choose an element or ask about the whole widget.</p>
          <div class="ai-chat-history" data-ai-history aria-label="AI chat history" aria-live="polite"><div class="ai-empty-state"><p>Ask Geo to change the copy, layout, or behavior.</p></div><article class="ai-proposal" data-ai-proposal hidden><span class="ai-chat-message__role">Geo</span><strong data-ai-summary></strong><ul data-ai-operations></ul><p class="muted">Review the update, then apply it when you’re ready.</p></article></div>
          <form class="ai-composer" data-ai-form><textarea data-ai-prompt aria-label="Describe your design change" maxlength="4000" rows="2" placeholder="Ask Geo…"></textarea><div class="ai-proposal-actions" data-ai-proposal-actions hidden><button type="button" class="secondary-button" data-ai-target hidden>Select target</button><button type="button" class="secondary-button" data-ai-preview hidden>Preview design</button><button type="button" class="secondary-button" data-ai-apply>Apply</button><button type="button" class="secondary-button" data-ai-discard>Discard</button></div><div class="ai-composer-footer"><button type="button" class="secondary-button compact" data-ai-retry hidden>Retry</button><button type="button" class="secondary-button compact" data-ai-cancel hidden>Stop</button><button type="submit" class="secondary-button" data-ai-send aria-label="Send message" title="Send message">${panelIcon("send")}</button></div></form>
          <div class="ai-status" data-ai-status role="status" aria-live="polite"></div>
        </section>
      `;
    const properties = `<main class="dock-pop-body editor-properties">
        <div data-checklist-settings></div>
        <div class="notice" data-route-notice hidden><b>Page changed</b><span data-route-change></span></div>
        <section class="section composition-inspector" data-composition-inspector hidden>
          <div data-inspector="step"><label>Step label<input data-step-name type="text" maxlength="80" placeholder="Step label"></label></div>
          <div data-inspector="cell" hidden>
            <label>Direction<select data-cell-direction><option value="column">Column</option><option value="row">Row</option></select></label>
            <label>Size<select data-cell-size><option value="flexible">Flexible</option><option value="hug">Hug content</option><option value="fixed">Fixed</option></select></label>
            <label data-fixed-size hidden>Fixed size<div class="number"><input data-cell-fixed type="number" min="24" max="1200"><span>px</span></div></label>
            <label>Align<select data-cell-align><option value="stretch">Stretch</option><option value="start">Start</option><option value="center">Center</option><option value="end">End</option></select></label>
            <label>Gap<div class="number"><input data-cell-gap type="number" min="0" max="96"><span>px</span></div></label>
            <label>Padding<div class="number"><input data-cell-padding type="number" min="0" max="128"><span>px</span></div></label>
            <details class="visual-overrides"><summary>Advanced cell styles</summary><label>Background<input data-cell-background type="color" value="#ffffff"></label><label>Border<div class="number"><input data-cell-border type="number" min="0" max="16"><span>px</span></div></label><label>Radius<div class="number"><input data-cell-radius type="number" min="0" max="100"><span>px</span></div></label></details>
            <label class="check"><input data-cell-stack type="checkbox"> Stack on narrow screens</label>
          </div>
          <div data-inspector="block" hidden>
            <div data-block="heading,text"><div class="formatbar"><button type="button" data-v2-format="strong"><b>B</b></button><button type="button" data-v2-format="em"><i>I</i></button><button type="button" data-v2-format="u"><u>U</u></button><button type="button" data-v2-list="ul">• List</button><button type="button" data-v2-list="ol">1. List</button></div><div class="link-row"><input data-v2-link-url aria-label="Link URL" type="text" inputmode="url" placeholder="https://… or /path"><button type="button" class="secondary-button compact" data-v2-apply-link>Link</button></div><details class="visual-overrides"><summary>Advanced text styles</summary><label>Font size<div class="number"><input data-block-font-size type="number" min="10" max="72"><span>px</span></div></label><label>Line height<input data-block-line-height type="number" min="0.9" max="3" step="0.05"></label><label>Weight<select data-block-weight><option value="400">Regular</option><option value="500">Medium</option><option value="600">Semibold</option><option value="700">Bold</option></select></label><label>Text color<input data-block-color type="color"></label></details></div>
            <div data-block="button"><label>Label<input data-button-label type="text" maxlength="80"></label><label>Variant<select data-button-variant><option value="primary">Primary</option><option value="secondary">Secondary</option><option value="outline">Outline</option></select></label><label>Action<select data-button-action>${ordinaryButtonActionsFor(this.guide ? "guide" : "widget").map(action => `<option value="${action.type}">${action.label}</option>`).join("")}</select></label><label data-action-url hidden>URL<input data-button-url type="url" placeholder="https://example.com/path"></label><label data-action-event hidden>Event<input data-button-event type="text" maxlength="200" placeholder="feature_clicked"></label><p class="muted" data-action-status role="status" aria-live="polite"></p><details class="visual-overrides"><summary>Button colors</summary><label>Background<input data-button-background type="color"></label><label>Text color<input data-button-color type="color"></label></details><label>Width<select data-button-width><option value="hug">Hug content</option><option value="full">Full width</option></select></label><details class="visual-overrides"><summary>Button spacing and radius</summary><label>Horizontal pad<div class="number"><input data-button-padding-x type="number" min="4" max="48"><span>px</span></div></label><label>Vertical pad<div class="number"><input data-button-padding-y type="number" min="4" max="32"><span>px</span></div></label><label>Radius<div class="number"><input data-button-radius type="number" min="0" max="48"><span>px</span></div></label></details></div>
            <div data-block="image"><button type="button" class="secondary-button" data-choose-image>Choose image</button><p class="muted">PNG, JPG or WebP · up to 10 MB. You can also drop a file onto the image.</p><p class="muted" data-image-status role="status" aria-live="polite"></p><label>Image URL<input data-v2-image-src type="url" placeholder="https://… (optional)"></label><label>Alt text<input data-v2-image-alt type="text" maxlength="500"></label><label>Fit<select data-image-fit><option value="cover">Cover</option><option value="contain">Contain</option></select></label><label>Width<div class="number"><input data-image-width type="number" min="1" max="100"><span>%</span></div></label><label>Radius<div class="number"><input data-image-radius type="number" min="0" max="100"><span>px</span></div></label></div>
            <div data-block="divider"><label>Thickness<div class="number"><input data-divider-thickness type="number" min="1" max="16"><span>px</span></div></label><label>Color<input data-divider-color type="color"></label></div>
            <div data-block="spacer"><label>Space<div class="number"><input data-spacer-size type="number" min="4" max="240"><span>px</span></div></label></div>
            <div data-block="icon"><label>Icon<select data-icon-name><option value="check">Check</option><option value="star">Star</option><option value="info">Info</option><option value="warning">Warning</option><option value="sparkles">Sparkles</option><option value="arrow">Arrow</option><option value="heart">Heart</option><option value="rocket">Rocket</option></select></label><label>Size<div class="number"><input data-icon-size type="number" min="12" max="96"><span>px</span></div></label><label>Color<input data-icon-color type="color"></label></div>
            <label>Alignment<select data-block-align><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label>
          </div>
          <div class="history-row"><button type="button" class="secondary-button compact" data-v2-undo>Undo</button><button type="button" class="secondary-button compact" data-v2-redo>Redo</button></div>
        </section>
        <section class="section content-inspector" data-content-inspector hidden>
          <div class="content-heading"><div><div class="eyebrow">Content</div><strong data-component-label>Nothing selected</strong></div><button type="button" class="secondary-button compact" data-edit-component>Edit</button></div>
          <div class="formatbar" data-text-controls><button type="button" data-format="strong" aria-label="Bold"><b>B</b></button><button type="button" data-format="em" aria-label="Italic"><i>I</i></button><button type="button" data-format="u" aria-label="Underline"><u>U</u></button><button type="button" data-list="ul" aria-label="Bulleted list">• List</button><button type="button" data-list="ol" aria-label="Numbered list">1. List</button></div>
          <div class="format-row" data-text-controls><label>Align<select data-text-align><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label></div>
          <div class="link-row" data-text-controls><input data-link-url aria-label="Link URL" type="text" inputmode="url" placeholder="https://… or /path"><button type="button" class="secondary-button compact" data-apply-link>Link</button></div>
          <div class="image-controls" data-image-controls hidden><label>Source URL<input data-image-src type="text" inputmode="url"></label><label>Alt text<input data-image-alt type="text" maxlength="500"></label><button type="button" class="secondary-button" data-apply-image>Apply image</button></div>
          <div class="history-row"><button type="button" class="secondary-button compact" data-undo disabled>Undo</button><button type="button" class="secondary-button compact" data-redo disabled>Redo</button></div>
        </section>

        <section class="section" data-step-only data-for="target">
          <div class="eyebrow">Target</div><strong class="truncate" data-target-label>Not selected</strong><div class="reliability" data-reliability></div>
          <button class="secondary-button" type="button" data-pick>Reselect target</button>
        </section>
        <details class="section settings-disclosure" data-step-only data-layering-section><summary>Layering</summary><div>
          <label>Policy<select data-layer-mode><option value="auto">Automatic</option><option value="relative">Relative to an element</option><option value="always_on_top">Always on top</option><option value="custom">Advanced / Custom</option></select></label>
          <div class="muted" data-layer-description></div>
          <div data-layer-relative hidden><strong class="truncate" data-layer-target>Not selected</strong><button class="secondary-button" type="button" data-pick-layer>Select element from page</button><label>Relationship<select data-layer-relation><option value="above">Above</option><option value="below">Below</option></select></label></div>
          <label data-layer-custom hidden>Custom z-index<input data-layer-z-index type="number" min="1" max="2147483647"></label>
        </div></details>
        <details class="section settings-disclosure" data-step-only data-close-button-section><summary>Behavior</summary><div>
          <label class="check"><input data-show-close-button type="checkbox"> Show close button</label>
        </div></details>
        <details class="section settings-disclosure" data-step-only data-placement-section><summary>Placement</summary><div>
          <div data-for="anchored"><div class="placement-grid">${placementButton("top", "Top")}${placementButton("left", "Left")}${placementButton("auto", "Auto")}${placementButton("right", "Right")}${placementButton("bottom", "Bottom")}</div><label>Alignment<select data-alignment><option value="start">Start</option><option value="center">Center</option><option value="end">End</option></select></label><label>Offset<div class="number"><input data-offset type="number" min="0" max="100"><span>px</span></div></label></div>
          <div data-for="toast"><label>Position<select data-toast-position><option value="top-left">Top left</option><option value="top-right">Top right</option><option value="bottom-left">Bottom left</option><option value="bottom-right">Bottom right</option></select></label><label>Auto-dismiss<div class="number"><input data-auto-dismiss type="number" min="500" placeholder="Disabled"><span>ms</span></div></label></div>
          <div data-for="modal"><label>Layout<select data-modal-layout><option value="center">Centered</option><option value="fullscreen">Fullscreen</option></select></label></div>
          <div data-for="backdrop"><label class="check"><input data-backdrop type="checkbox"> Backdrop</label><label>Backdrop opacity<input data-backdrop-opacity type="number" min="0" max="0.9" step="0.05"></label><label class="check"><input data-close-backdrop type="checkbox"> Dismiss on backdrop click</label></div>
          <div data-for="slideout"><label>Position<select data-slideout-position><option value="top-left">Top left</option><option value="top-right">Top right</option><option value="center-left">Center left</option><option value="center-right">Center right</option><option value="bottom-left">Bottom left</option><option value="bottom-right">Bottom right</option></select></label></div>
          <div data-for="banner"><label>Display<select data-banner-display-mode><option value="inline">Inline with page</option><option value="overlay">Overlay viewport</option></select></label><label>Position<select data-banner-position><option value="top">Top</option><option value="bottom">Bottom</option></select></label></div>
          <div data-for="cursor"><label>X offset<div class="number"><input data-cursor-x type="number"><span>px</span></div></label><label>Y offset<div class="number"><input data-cursor-y type="number"><span>px</span></div></label></div>
          <div data-for="hotspot"><label>Beacon style<select data-hotspot-style><option value="pulse">Pulse</option><option value="dot">Dot</option><option value="question">Question mark</option></select></label><label>Beacon color<input data-hotspot-color type="color"></label></div>
        </div></details>
        <section class="section" data-step-only data-step-summary hidden><div class="eyebrow">Step</div><dl><dt>Advances on</dt><dd data-advance></dd><dt>Dismissible</dt><dd data-dismissible></dd></dl></section>
        <details class="section settings-disclosure" data-step-only><summary>Experience rules</summary><dl data-configured></dl></details>
        <section class="section theme-panel" data-theme-section aria-label="Appearance">
          <div class="appearance-heading"><strong>Appearance</strong><a data-manage-themes target="_blank" rel="noopener noreferrer" hidden>Manage themes</a></div>
          <label>Theme<select data-theme-source aria-label="Theme"><option value="template">Template defaults</option><option value="site"${draft.references?.siteTheme ? "" : " disabled"}>Site default</option><option value="snapshot" disabled>Saved snapshot</option><optgroup label="Built-in presets"><option value="minimal">Editorial</option><option value="modern">Glacier</option><option value="soft">Botanical</option><option value="dark">Midnight</option></optgroup>${draft.references?.stylePresets?.length ? `<optgroup label="Saved themes">${draft.references.stylePresets.map(style => `<option value="saved:${escapeText(style.id)}">${escapeText(style.name)}</option>`).join("")}</optgroup>` : ""}</select></label>
          <div class="appearance-heading"><div class="theme-swatches" aria-label="Theme colors"><i data-theme-swatch="background"></i><i data-theme-swatch="text"></i><i data-theme-swatch="primary"></i></div><button type="button" class="secondary-button compact" data-theme-reset>Reset overrides</button></div>
          ${draft.references?.layoutTemplates?.length ? `<div data-layout-controls class="appearance-template" hidden><label>Template<select data-layout-template aria-label="Template"><option value="">Current layout</option>${draft.references.layoutTemplates.map(template => `<option value="${escapeText(template.id)}">${escapeText(template.name)}</option>`).join("")}</select></label><button type="button" class="secondary-button compact" data-apply-layout>Apply layout</button><p class="muted" data-layout-status role="status" aria-live="polite"></p></div>` : ""}
          <details class="visual-overrides"><summary>Advanced customization</summary>
          <div class="theme-group-title">Color palette</div><label>Primary<input type="color" data-theme-primary></label><label>Secondary / surface<input type="color" data-theme-secondary></label><label>Background<input type="color" data-theme-background></label><label>Text<input type="color" data-theme-text></label>
          <div class="theme-group-title">Typography</div><label>Body font<input type="text" maxlength="200" data-theme-body-font></label><label>Heading font<input type="text" maxlength="200" data-theme-heading-font></label>
          <label>Body size<div class="number"><input type="number" min="8" max="72" data-theme-body-size><span>px</span></div></label><label>Heading size<div class="number"><input type="number" min="10" max="72" data-theme-heading-size><span>px</span></div></label>
          <div class="theme-group-title">Shape & spacing</div><label>Radius<div class="number"><input type="number" min="0" max="48" data-theme-radius><span>px</span></div></label><label>Button radius<div class="number"><input type="number" min="0" max="48" data-theme-button-radius><span>px</span></div></label><label>Shadow<select data-theme-shadow><option value="theme">Theme shadow</option><option value="none">None</option><option value="soft">Soft</option><option value="strong">Strong</option></select></label><label>Spacing<div class="number"><input type="number" min="0" max="64" data-theme-spacing><span>px</span></div></label>
          </details>
          <p class="muted" data-style-status role="status" hidden></p>
        </section>
        <details class="section live"><summary>Connection & target status</summary><div class="status-ok">✓ SDK/editor connected</div><div data-preview-status></div><div data-live-target></div><div class="status-ok">✓ Current page available</div><code data-current-path></code><div data-missing-selector hidden><span>Target selector</span><code></code><button class="secondary-button" type="button" data-pick>Reselect target</button></div></details>
        <p class="hint" data-mode-hint></p>
      </main>`;
    const recovery = `<div class="dock-pop-body" data-status-content>
      <p class="muted" data-connection-status>Editor connected</p>
        <p class="hint status-error" role="alert" data-content-error hidden></p>
        <div class="save-recovery" data-save-recovery hidden><button type="button" class="secondary-button" data-retry-save>Retry save</button><button type="button" class="secondary-button" data-reload-draft hidden>Reload latest</button><button type="button" class="secondary-button" data-export-draft>Copy / Export unsaved draft</button><button type="button" class="secondary-button" data-discard-draft>Discard and close</button><span data-recovery-message>Local edits are preserved.</span></div>
      </div>`;
    const preview = `<div class="dock-pop-body">
      <p class="muted" data-trigger-status role="status" aria-live="polite"></p>
      <p class="hint"data-preview-limit>${this.guide ? "Test this Guide on the page. No production events or progress are recorded. External links are disabled. Website interactions can still run your site's JavaScript." : this.survey ? "Preview tests the full Survey. No responses, production events or progress are recorded. Website interactions can still run your site's JavaScript." : "Preview tests this step only. Links and external actions are disabled. Website interactions can still run your site's JavaScript."}</p>
      <div data-preview-checklist></div>
    </div>`;
    const previewConsent = `<div class="dock-pop-body preview-consent">
      <p>Open the Guide’s starting page in this tab and preview from step 1.</p>
      <code data-preview-destination></code>
      <p class="hint status-error" data-preview-consent-status role="status" hidden></p>
      <div class="preview-consent-actions">
        <button type="button" class="secondary-button" data-dismiss-popup data-preview-cancel>Cancel</button>
        <button type="button" class="secondary-button" data-preview-confirm>Go to start &amp; preview</button>
      </div>
    </div>`;
    const session = `<div class="dock-pop-body dock-session" aria-label="Editor actions">
      <strong class="truncate">${escapeText(draft.experience.name)}</strong>
      <div class="history-row"><button type="button" class="secondary-button" data-global-undo>Undo</button><button type="button" class="secondary-button" data-global-redo>Redo</button></div>
      <button type="button" class="secondary-button" data-return-dashboard>Return to dashboard</button>
    </div>`;
    return {
      controls,
      popups: (aiEligible ? dockPopup("geo", "Geo", geoMarkup, geoMark) : "") +
        dockPopup("settings", "Properties", properties) +
        (selectableSteps ? dockPopup("steps", this.guide ? "Guide steps" : "Survey steps", stepMarkup) : "") +
        dockPopup("status", "Draft status", recovery) + dockPopup("preview", "Journey preview", preview) +
        (this.guide ? dockPopup("preview-start", "Start Guide preview", previewConsent, "", "dialog") : "") +
        dockPopup("session", "Movcues Live Editor", session),
    };
  }

  private stepButtons(): string {
    const steps = this.guide?.steps ?? this.survey?.steps ?? [];
    return steps.map((step, index) => `<button class="step" type="button" data-step="${index}" aria-label="Open step ${index + 1}"><span>${index + 1}</span><small>${escapeText("label" in step && typeof step.label === "string" && step.label.trim() ? step.label : "content" in step && step.content.heading.trim() ? step.content.heading : `Step ${index + 1}`)}</small><i data-step-icon>○</i></button>`).join("");
  }

  private bindPanel(): void {
    const root = this.root!;
    root.querySelectorAll("[data-inspector-tab=ai],[data-preview-geo]").forEach(button => button.addEventListener("click", () => this.syncAiPanel()));
    root.querySelectorAll<HTMLButtonElement>("[data-dock-step]").forEach(button => button.addEventListener("click", () => this.switchStep(this.stepIndex + Number(button.dataset.dockStep))));
    root.querySelector("[data-exit-preview]")?.addEventListener("click", () => {
      if (this.aiPreviewReturnMode) this.discardAiPreview();
      else this.setMode(this.previewReturnMode);
    });
    root.querySelector<HTMLFormElement>("[data-ai-form]")?.addEventListener("submit", event => { event.preventDefault(); void this.sendAiPrompt(); });
    root.querySelector("[data-ai-retry]")?.addEventListener("click", () => {
      const field = root.querySelector<HTMLTextAreaElement>("[data-ai-prompt]");
      if (field && !field.value.trim()) field.value = this.aiRetryPrompt;
      void this.sendAiPrompt();
    });
    root.querySelector<HTMLButtonElement>("[data-ai-cancel]")?.addEventListener("click", () => this.cancelAiRequest());
    root.querySelector<HTMLButtonElement>("[data-ai-target]")?.addEventListener("click", () => this.resolveAiGuideTarget());
    root.querySelector<HTMLButtonElement>("[data-ai-preview]")?.addEventListener("click", () => this.checklist ? this.previewAiChecklistProposal() : this.survey ? this.previewAiSurveyProposal() : this.guide ? this.previewAiGuideProposal() : this.previewAiWidgetSourceProposal());
    root.querySelector<HTMLButtonElement>("[data-ai-apply]")?.addEventListener("click", () => this.applyAiProposal());
    root.querySelector<HTMLButtonElement>("[data-ai-discard]")?.addEventListener("click", () => this.discardAiProposal());
    root.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach(button => button.addEventListener("click", () => {
      if (button.dataset.mode === "preview" && this.guide) this.requestGuidePreview(button);
      else this.setMode(button.dataset.mode as EditorMode);
    }));
    root.querySelector<HTMLButtonElement>("[data-preview-confirm]")?.addEventListener("click", event => {
      void this.confirmGuidePreview(event.currentTarget as HTMLButtonElement);
    });
    root.querySelectorAll<HTMLButtonElement>("[data-pick]").forEach(button => button.addEventListener("click", () => { if (this.mode !== "target") this.setMode("target"); else this.startPicker(); }));
    root.querySelector<HTMLButtonElement>("[data-pick-layer]")?.addEventListener("click", () => this.startLayerPicker());
    root.querySelectorAll<HTMLButtonElement>("[data-step]").forEach(button => button.addEventListener("click", () => this.switchStep(Number(button.dataset.step))));
    root.querySelector<HTMLButtonElement>("[data-save]")?.addEventListener("click", () => void this.persist());
    root.querySelector<HTMLButtonElement>("[data-close]")?.addEventListener("click", () => void this.close());
    root.querySelector<HTMLButtonElement>("[data-return-dashboard]")?.addEventListener("click", () => { window.opener?.focus(); void this.close(); });
    root.querySelector<HTMLButtonElement>("[data-retry-save]")?.addEventListener("click", () => void this.persist());
    root.querySelector<HTMLButtonElement>("[data-reload-draft]")?.addEventListener("click", () => { if (window.confirm("Reloading discards local edits. Copy / Export them first if you need them. Reload latest?")) { this.recoveryDraft = null; window.location.reload(); } });
    root.querySelector<HTMLButtonElement>("[data-export-draft]")?.addEventListener("click", () => this.exportRecovery());
    root.querySelector<HTMLButtonElement>("[data-discard-draft]")?.addEventListener("click", () => { if (window.confirm("Discard unsaved edits and close?")) { this.recoveryDraft = null; this.destroy(); } });
    if (!this.guide) root.querySelector<HTMLButtonElement>("[data-reset-preview]")?.addEventListener("click", () => this.renderPreview());
    root.querySelector<HTMLButtonElement>("[data-global-undo]")?.addEventListener("click", () => this.globalUndo());
    root.querySelector<HTMLButtonElement>("[data-global-redo]")?.addEventListener("click", () => this.globalRedo());
    root.querySelectorAll<HTMLButtonElement>("[data-add-step]").forEach(button => button.addEventListener("click", () => this.addGuideStep(button.dataset.addStep as "modal" | "anchored_card")));
    root.querySelector<HTMLButtonElement>("[data-duplicate-step]")?.addEventListener("click", () => this.duplicateGuideStep());
    root.querySelector<HTMLButtonElement>("[data-delete-step]")?.addEventListener("click", () => this.deleteGuideStep());
    root.querySelector<HTMLButtonElement>("[data-step-left]")?.addEventListener("click", () => this.moveGuideStep(-1));
    root.querySelector<HTMLButtonElement>("[data-step-right]")?.addEventListener("click", () => this.moveGuideStep(1));
    root.querySelector<HTMLInputElement>("[data-step-name]")?.addEventListener("change", event => { if (!this.guide) return; this.guide.steps[this.stepIndex].label = (event.currentTarget as HTMLInputElement).value.trim().slice(0, 80) || undefined; this.changed(); this.refreshStepBar(); });
    root.querySelector<HTMLButtonElement>("[data-edit-component]")?.addEventListener("click", () => { this.compositionEditor?.editSelected(); this.contentEditor?.editSelected(); });
    root.querySelectorAll<HTMLButtonElement>("[data-format]").forEach(button => button.addEventListener("click", () => { this.compositionEditor?.formatInline(button.dataset.format as "strong" | "em" | "u"); this.contentEditor?.formatInline(button.dataset.format as "strong" | "em" | "u"); this.syncContentInspector(); }));
    root.querySelectorAll<HTMLButtonElement>("[data-list]").forEach(button => button.addEventListener("click", () => { this.compositionEditor?.toggleList(button.dataset.list as "ul" | "ol"); this.contentEditor?.toggleList(button.dataset.list as "ul" | "ol"); this.syncContentInspector(); }));
    root.querySelector<HTMLSelectElement>("[data-text-align]")?.addEventListener("change", event => { const value = (event.currentTarget as HTMLSelectElement).value as "left" | "center" | "right"; this.compositionEditor?.setAlignment(value); this.contentEditor?.setAlignment(value); this.syncContentInspector(); });
    root.querySelector<HTMLButtonElement>("[data-apply-link]")?.addEventListener("click", () => { const input = root.querySelector<HTMLInputElement>("[data-link-url]"); const applied = input ? (this.compositionEditor?.applyLink(input.value) ?? this.contentEditor?.applyLink(input.value)) : false; if (input && !applied) { input.setCustomValidity("Select text in a heading or body and use an HTTP(S), email, phone, relative, or hash URL."); input.reportValidity(); } else input?.setCustomValidity(""); this.syncContentInspector(); });
    root.querySelector<HTMLButtonElement>("[data-apply-image]")?.addEventListener("click", () => { const source = root.querySelector<HTMLInputElement>("[data-image-src]"); const alt = root.querySelector<HTMLInputElement>("[data-image-alt]"); if (source && alt && !this.contentEditor?.updateImage(source.value, alt.value)) source.setCustomValidity("Use an HTTP(S), relative, or supported data image URL."); else source?.setCustomValidity(""); this.syncContentInspector(); });
    root.querySelector<HTMLButtonElement>("[data-undo]")?.addEventListener("click", () => { this.contentEditor?.undo(); this.syncContentInspector(); });
    root.querySelector<HTMLButtonElement>("[data-redo]")?.addEventListener("click", () => { this.contentEditor?.redo(); this.syncContentInspector(); });
    root.addEventListener("pointerdown", event => {
      this.contentEditor?.rememberSelection();
      this.compositionEditor?.rememberSelection();
      if (!(event.target instanceof Element)) return;
      const active = document.activeElement?.shadowRoot?.activeElement;
      if (event.target.closest("[data-v2-format],[data-v2-list]") ||
        active instanceof HTMLElement && active.isContentEditable && event.target.closest('[data-open-popup="settings"]')) {
        event.preventDefault();
      }
    }, true);
    root.addEventListener("focusin", () => { this.contentEditor?.rememberSelection(); this.compositionEditor?.rememberSelection(); }, true);
    root.addEventListener("keydown", rawEvent => {
      const event = rawEvent as KeyboardEvent;
      if (event.key === "Escape") { this.contentEditor?.editSelected(); event.preventDefault(); }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") { event.preventDefault(); void this.persist(); }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z" && !(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)) { event.preventDefault(); if (event.shiftKey) this.globalRedo(); else this.globalUndo(); }
    });
    this.bindThemeControls();

    this.bindCompositionInspector(); this.bindGuideBehavior();

    this.onSelect("[data-alignment]", value => { this.currentBehavior().alignment = value as NonNullable<ExperienceBehavior["alignment"]>; });
    this.onSelect("[data-layer-mode]", value => {
      if (value === "relative") { this.startLayerPicker(); return; }
      if (value === "auto") this.setLayer({ mode: "auto" });
      else if (value === "always_on_top") this.setLayer({ mode: "always_on_top" });
      else { const current = this.currentLayer(); this.setLayer({ mode: "custom", zIndex: current?.mode === "custom" ? current.zIndex : 1000 }); }
    });
    this.onSelect("[data-layer-relation]", value => { const layer = this.currentLayer(); if (layer?.mode === "relative") this.setLayer({ ...layer, relation: value as "above" | "below" }); });
    this.onInput("[data-layer-z-index]", value => { this.setLayer({ mode: "custom", zIndex: Math.max(1, Math.min(2_147_483_647, Math.trunc(numberValue(value, 1000)))) }); });
    this.onInput("[data-offset]", value => { this.currentBehavior().offset = numberValue(value, 8); });
    root.querySelectorAll<HTMLButtonElement>("[data-placement]").forEach(button => button.addEventListener("click", () => { this.currentBehavior().placement = button.dataset.placement as NonNullable<ExperienceBehavior["placement"]>; this.changed(); }));
    this.onSelect("[data-toast-position]", value => { this.currentBehavior().toastPosition = value as NonNullable<ExperienceBehavior["toastPosition"]>; });
    this.onInput("[data-auto-dismiss]", value => { this.currentBehavior().autoDismissMs = value ? numberValue(value, 0) : null; });
    this.onSelect("[data-modal-layout]", value => { this.currentBehavior().modalLayout = value as NonNullable<ExperienceBehavior["modalLayout"]>; });
    this.onCheck("[data-backdrop]", value => { this.currentBehavior().backdrop = value; });
    this.onInput("[data-backdrop-opacity]", value => { this.currentBehavior().backdropOpacity = numberValue(value, 0.45); });
    this.onCheck("[data-close-backdrop]", value => { this.currentBehavior().closeOnBackdrop = value; });
    this.onCheck("[data-show-close-button]", value => { this.currentBehavior().showCloseButton = value; });
    this.onSelect("[data-slideout-position]", value => { this.currentBehavior().slideoutPosition = value as NonNullable<ExperienceBehavior["slideoutPosition"]>; });
    this.onSelect("[data-banner-display-mode]", value => { this.currentBehavior().bannerDisplayMode = value as NonNullable<ExperienceBehavior["bannerDisplayMode"]>; });
    this.onSelect("[data-banner-position]", value => { this.currentBehavior().bannerPosition = value as NonNullable<ExperienceBehavior["bannerPosition"]>; });
    this.onInput("[data-cursor-x]", value => { this.currentBehavior().cursorOffset = { x: numberValue(value, 16), y: this.currentBehavior().cursorOffset?.y ?? 16 }; });
    this.onInput("[data-cursor-y]", value => { this.currentBehavior().cursorOffset = { x: this.currentBehavior().cursorOffset?.x ?? 16, y: numberValue(value, 16) }; });
    this.onSelect("[data-hotspot-style]", value => { this.currentBehavior().hotspotStyle = value as NonNullable<ExperienceBehavior["hotspotStyle"]>; });
    this.onInput("[data-hotspot-color]", value => { this.currentBehavior().hotspotColor = value; });
  }

  private bindCompositionInspector(): void {
    const root = this.root!;
    const change = (selector: string, run: (value: string) => void) => root.querySelector<HTMLInputElement | HTMLSelectElement>(selector)?.addEventListener("change", event => run((event.currentTarget as HTMLInputElement | HTMLSelectElement).value));
    const input = (selector: string, run: (value: string) => void) => root.querySelector<HTMLInputElement>(selector)?.addEventListener("input", event => run((event.currentTarget as HTMLInputElement).value));
    const number = (value: string, fallback: number) => { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : fallback; };
    change("[data-cell-direction]", value => this.compositionEditor?.updateCell({ direction: value as OnsiteCell["direction"] }));
    change("[data-cell-size]", value => { const cell = this.compositionEditor?.getSelectedCell(); if (!cell) return; this.compositionEditor?.updateCell({ sizing: value === "fixed" ? { mode: "fixed", value: 160 } : value === "hug" ? { mode: "hug" } : { mode: "flexible", weight: 1 } }); });
    change("[data-cell-fixed]", value => this.compositionEditor?.updateCell({ sizing: { mode: "fixed", value: Math.max(24, Math.min(1_200, number(value, 160))) } }));
    change("[data-cell-align]", value => this.compositionEditor?.updateCell({ align: value as OnsiteCell["align"] }));
    change("[data-cell-gap]", value => this.compositionEditor?.updateCell({ gap: Math.max(0, Math.min(96, number(value, 0))) }));
    change("[data-cell-padding]", value => { const padding = Math.max(0, Math.min(128, number(value, 0))); this.compositionEditor?.updateCell({ padding: { top: padding, right: padding, bottom: padding, left: padding } }); });
    change("[data-cell-background]", value => { const cell = this.compositionEditor?.getSelectedCell(); this.compositionEditor?.updateCell({ style: { ...cell?.style, background: value } }); });
    change("[data-cell-border]", value => { const cell = this.compositionEditor?.getSelectedCell(); this.compositionEditor?.updateCell({ style: { ...cell?.style, borderWidth: Math.max(0, Math.min(16, number(value, 0))) } }); });
    change("[data-cell-radius]", value => { const cell = this.compositionEditor?.getSelectedCell(); this.compositionEditor?.updateCell({ style: { ...cell?.style, borderRadius: Math.max(0, Math.min(100, number(value, 0))) } }); });
    root.querySelector<HTMLInputElement>("[data-cell-stack]")?.addEventListener("change", event => this.compositionEditor?.updateCell({ responsiveStack: (event.currentTarget as HTMLInputElement).checked }));
    change("[data-block-align]", value => this.compositionEditor?.updateBlock({ align: value as "left" | "center" | "right" } as Partial<OnsiteBlock>));
    change("[data-block-font-size]", value => this.compositionEditor?.updateBlock({ inheritTypography: false, fontSize: Math.max(10, Math.min(72, number(value, 15))) } as Partial<OnsiteBlock>));
    change("[data-block-line-height]", value => this.compositionEditor?.updateBlock({ inheritTypography: false, lineHeight: Math.max(.9, Math.min(3, number(value, 1.5))) } as Partial<OnsiteBlock>));
    change("[data-block-weight]", value => this.compositionEditor?.updateBlock({ inheritTypography: false, weight: number(value, 400) as 400 | 500 | 600 | 700 } as Partial<OnsiteBlock>));
    change("[data-block-color]", value => this.compositionEditor?.updateBlock({ color: value } as Partial<OnsiteBlock>));
    change("[data-button-label]", value => this.compositionEditor?.updateBlock({ label: value.trim().slice(0, 80) || "Button" } as Partial<OnsiteBlock>));
    change("[data-button-variant]", value => this.compositionEditor?.updateBlock({ variant: value as "primary" | "secondary" | "outline" } as Partial<OnsiteBlock>));
    change("[data-button-width]", value => this.compositionEditor?.updateBlock({ width: value as "hug" | "full" } as Partial<OnsiteBlock>));
    change("[data-button-background]", value => this.compositionEditor?.updateBlock({ background: value } as Partial<OnsiteBlock>));
    change("[data-button-color]", value => this.compositionEditor?.updateBlock({ color: value } as Partial<OnsiteBlock>));
    input("[data-button-padding-x]", value => this.compositionEditor?.updateBlock({ paddingX: Math.max(4, Math.min(48, number(value, 16))) } as Partial<OnsiteBlock>));
    change("[data-button-padding-y]", value => this.compositionEditor?.updateBlock({ paddingY: Math.max(4, Math.min(32, number(value, 9))) } as Partial<OnsiteBlock>));
    change("[data-button-radius]", value => this.compositionEditor?.updateBlock({ inheritRadius: false, radius: Math.max(0, Math.min(48, number(value, 8))) } as Partial<OnsiteBlock>));
    change("[data-button-action]", value => {
      if (value === "open_url" || value === "track_event") {
        this.root?.querySelectorAll<HTMLElement>("[data-action-url],[data-action-event]").forEach(group => { group.hidden = true; });
        const field = this.root?.querySelector<HTMLElement>(value === "open_url" ? "[data-action-url]" : "[data-action-event]"); if (field) field.hidden = false;
        const input = this.root?.querySelector<HTMLInputElement>(value === "open_url" ? "[data-button-url]" : "[data-button-event]"); if (input) { input.value = ""; input.focus(); }
        this.setText("[data-action-status]", value === "open_url" ? "Enter a complete HTTP(S) URL to apply this action." : "Enter an event name to apply this action."); return;
      }
      this.setText("[data-action-status]", ""); this.compositionEditor?.updateButtonAction({ type: value as "dismiss" | "next_step" | "previous_step" });
    });
    change("[data-button-url]", value => { const url = value.trim(); if (!/^https?:\/\//i.test(url)) { this.setText("[data-action-status]", "Enter a complete HTTP(S) URL to apply this action."); return; } this.setText("[data-action-status]", ""); this.compositionEditor?.updateButtonAction({ type: "open_url", url }); });
    change("[data-button-event]", value => { const eventName = value.trim(); if (!eventName) { this.setText("[data-action-status]", "Enter an event name to apply this action."); return; } this.setText("[data-action-status]", ""); this.compositionEditor?.updateButtonAction({ type: "track_event", eventName }); });
    change("[data-v2-image-src]", value => this.compositionEditor?.setImageSource(value.trim()));
    root.querySelector<HTMLButtonElement>("[data-choose-image]")?.addEventListener("click", () => this.compositionEditor?.chooseImageFile());
    change("[data-v2-image-alt]", value => this.compositionEditor?.updateBlock({ alt: value.slice(0, 500) } as Partial<OnsiteBlock>));
    change("[data-image-fit]", value => this.compositionEditor?.updateBlock({ fit: value as "cover" | "contain" } as Partial<OnsiteBlock>));
    change("[data-image-width]", value => this.compositionEditor?.updateBlock({ width: Math.max(1, Math.min(100, number(value, 100))) } as Partial<OnsiteBlock>));
    change("[data-image-radius]", value => this.compositionEditor?.updateBlock({ radius: Math.max(0, Math.min(100, number(value, 0))) } as Partial<OnsiteBlock>));
    change("[data-divider-thickness]", value => this.compositionEditor?.updateBlock({ thickness: Math.max(1, Math.min(16, number(value, 1))) } as Partial<OnsiteBlock>));
    change("[data-divider-color]", value => this.compositionEditor?.updateBlock({ color: value } as Partial<OnsiteBlock>));
    change("[data-spacer-size]", value => this.compositionEditor?.updateBlock({ size: Math.max(4, Math.min(240, number(value, 24))) } as Partial<OnsiteBlock>));
    change("[data-icon-name]", value => this.compositionEditor?.updateBlock({ icon: value as Extract<OnsiteBlock, { type: "icon" }>["icon"] } as Partial<OnsiteBlock>));
    change("[data-icon-size]", value => this.compositionEditor?.updateBlock({ size: Math.max(12, Math.min(96, number(value, 28))) } as Partial<OnsiteBlock>));
    change("[data-icon-color]", value => this.compositionEditor?.updateBlock({ color: value } as Partial<OnsiteBlock>));
    root.querySelectorAll<HTMLButtonElement>("[data-v2-format]").forEach(button => button.addEventListener("click", () => this.compositionEditor?.formatInline(button.dataset.v2Format as "strong" | "em" | "u")));
    root.querySelectorAll<HTMLButtonElement>("[data-v2-list]").forEach(button => button.addEventListener("click", () => this.compositionEditor?.toggleList(button.dataset.v2List as "ul" | "ol")));
    root.querySelector<HTMLButtonElement>("[data-v2-apply-link]")?.addEventListener("click", () => { const input = root.querySelector<HTMLInputElement>("[data-v2-link-url]"); if (input && !this.compositionEditor?.applyLink(input.value)) { input.setCustomValidity("Use an HTTP(S), email, phone, relative, or hash URL."); input.reportValidity(); } else input?.setCustomValidity(""); });
    root.querySelector<HTMLButtonElement>("[data-v2-undo]")?.addEventListener("click", () => this.compositionEditor?.undo());
    root.querySelector<HTMLButtonElement>("[data-v2-redo]")?.addEventListener("click", () => this.compositionEditor?.redo());
  }

  private themeState(): VisualThemeState {
    const owner = this.checklist ?? this.definition!;
    if (owner.visualTheme) return owner.visualTheme;
    const design = this.checklist?.design ?? this.definition!.design;
    const base = cloneOnsite(design.theme.siteTheme ?? EXPERIENCE_PRESETS.modern);
    base.colors.background = design.theme.background;
    base.colors.text = design.theme.foreground;
    base.colors.primary = design.theme.primary;
    base.spacing = design.theme.spacing ?? base.spacing;
    return { source: "template", templateTokens: cloneOnsite(base), baseTokens: base, overrides: {} };
  }

  private ensureThemeState(): VisualThemeState {
    const owner = this.checklist ?? this.definition!;
    owner.visualTheme ??= this.themeState();
    if (this.checklist) this.definition!.visualTheme = owner.visualTheme;
    return owner.visualTheme;
  }

  private applyVisualTheme(render = true): void {
    const state=this.ensureThemeState(),tokens=resolvedTheme(state),radius=tokens.radii.md<=6?"sm":tokens.radii.md>=18?"lg":"md";
    const design=this.checklist?.design??this.definition!.design;
    design.theme={background:tokens.colors.background,foreground:tokens.colors.text,primary:tokens.colors.primary,borderRadius:radius,spacing:state.overrides.spacing??tokens.spacing,siteTheme:tokens};
    if(this.checklist){this.checklist.design=design;this.checklist.visualTheme=state;this.definition!.design=design;this.definition!.visualTheme=state;}
    if(render)this.changed();
  }

  private setThemeStatus(message: string): void {
    const status = this.root?.querySelector<HTMLElement>("[data-style-status]");
    if (status) { status.hidden = !message; status.textContent = message; }
  }

  private bindThemeControls():void{
    const root = this.root!;
    const manage = root.querySelector<HTMLAnchorElement>("[data-manage-themes]");
    const studioUrl = this.draft?.references?.themeStudioUrl;
    if (manage && studioUrl && /^https?:\/\//i.test(studioUrl)) { manage.href = studioUrl; manage.hidden = false; }
    // Keep the snapshot on open. Only an explicit selection applies the current library tokens.
    root.querySelector<HTMLSelectElement>("[data-theme-source]")?.addEventListener("change", event => {
      const value = (event.currentTarget as HTMLSelectElement).value;
      if (!this.flushContent()) { this.syncPanel(); return; }
      this.setThemeStatus("");
      const builder = this.currentBuilder(), content = this.currentContent();
      const widgetType = this.draft?.experience.widgetType;
      if (builder?.projectData.themeSourceBaseline !== undefined && content && widgetType) {
        const restored = restoreThemeCells(builder, widgetType);
        if (!restored) {
          this.syncPanel();
          this.setThemeStatus("This layout has local design edits. The current theme and widget were kept. Undo those edits to switch layouts.");
          return;
        }
        Object.assign(builder, restored.builder);
        Object.assign(content, restored.content);
      }
      this.compositionEditor?.destroy();
      this.compositionEditor = null;
      this.contentEditor?.destroy();
      this.contentEditor = null;
      const state = this.ensureThemeState();
      const component = this.checklist ? "checklist" : this.guide ? "guide" : this.draft?.experience.widgetType ?? "modal";
      const style = this.draft?.references?.stylePresets?.find(item => `saved:${item.id}` === value);
      const site = this.draft?.references?.siteTheme;
      delete state.preset;
      delete state.savedStyleId;
      if (style) {
        state.source = "preset";
        state.savedStyleId = style.id;
        state.baseTokens = authoringThemeSnapshot(style.tokens, component);
      } else if (value === "site" && site) {
        state.source = "site";
        state.baseTokens = authoringThemeSnapshot(site, component);
      } else if (Object.prototype.hasOwnProperty.call(EXPERIENCE_PRESETS, value)) {
        state.source = "preset";
        state.preset = value as VisualPresetId;
        state.baseTokens = authoringThemeSnapshot(EXPERIENCE_PRESETS[state.preset], component);
      } else {
        state.source = "template";
        state.baseTokens = cloneOnsite(state.templateTokens);
      }
      this.applyVisualTheme();
    });
    root.querySelector<HTMLButtonElement>("[data-apply-layout]")?.addEventListener("click", event => {
      const id = root.querySelector<HTMLSelectElement>("[data-layout-template]")?.value;
      if (id) void this.applyLayoutTemplate(id, event.currentTarget as HTMLButtonElement);
    });
    const override=(key:keyof VisualThemeState['overrides'],value:string|number|undefined)=>{const next=this.ensureThemeState();if(value===''||value===undefined)delete next.overrides[key];else (next.overrides as Record<string,unknown>)[key]=value;this.applyVisualTheme();};
    const color=(selector:string,key:keyof VisualThemeState['overrides'])=>root.querySelector<HTMLInputElement>(selector)?.addEventListener('change',event=>override(key,(event.currentTarget as HTMLInputElement).value));
    const textInput=(selector:string,key:keyof VisualThemeState['overrides'])=>root.querySelector<HTMLInputElement>(selector)?.addEventListener('change',event=>override(key,(event.currentTarget as HTMLInputElement).value.trim()));
    const number=(selector:string,key:keyof VisualThemeState['overrides'],min:number,max:number)=>root.querySelector<HTMLInputElement>(selector)?.addEventListener('change',event=>{const value=Number((event.currentTarget as HTMLInputElement).value);override(key,Number.isFinite(value)?Math.max(min,Math.min(max,value)):undefined);});
    color('[data-theme-primary]','primary');color('[data-theme-secondary]','secondary');color('[data-theme-background]','background');color('[data-theme-text]','text');textInput('[data-theme-body-font]','bodyFontFamily');textInput('[data-theme-heading-font]','headingFontFamily');number('[data-theme-body-size]','bodyFontSize',8,72);number('[data-theme-heading-size]','headingFontSize',10,72);number('[data-theme-radius]','radius',0,48);number('[data-theme-button-radius]','buttonRadius',0,48);number('[data-theme-spacing]','spacing',0,64);
    root.querySelector<HTMLSelectElement>('[data-theme-shadow]')?.addEventListener('change',event=>{const mode=(event.currentTarget as HTMLSelectElement).value;if(mode==='theme')return override('shadow',undefined);if(mode==='none')return override('shadow',{x:0,y:0,blur:0,spread:0,color:'transparent'} as never);const source=this.ensureThemeState().baseTokens.shadows.md;override('shadow',{...source,y:mode==='soft'?Math.min(source.y,10):Math.max(source.y,20),blur:mode==='soft'?Math.min(source.blur,28):Math.max(source.blur,56)} as never);});
    root.querySelector("[data-theme-reset]")?.addEventListener("click", () => {
      this.ensureThemeState().overrides = {};
      this.applyVisualTheme();
      const status = root.querySelector<HTMLElement>("[data-style-status]");
      if (status) { status.hidden = false; status.textContent = "Theme defaults restored. Block and cell styles were kept."; }
    });
  }

  private async applyLayoutTemplate(id: string, button: HTMLButtonElement): Promise<void> {
    const definition = this.definition;
    const widgetType = this.draft?.experience.widgetType;
    const bridge = this.bridge;
    if (!definition || !("content" in definition) || !widgetType || !bridge || this.mode !== "design" || !this.flushContent()) return;
    const builder = definition.builder;
    const current = onsiteDocumentFromBuilder(builder);
    if (!builder || !current || current.schemaVersion !== 2 || isSourceAuthored(builder)) return;
    const generation = this.editGeneration;
    button.disabled = true;
    try {
      const template = await bridge.loadLayoutTemplate(id);
      if (this.definition !== definition || this.editGeneration !== generation || this.mode !== "design") {
        throw new Error("The design changed. Choose the template again to apply it.");
      }
      if (template.version !== 1 || template.document.schemaVersion !== 2) throw new Error("This template version is unavailable.");
      const next = duplicateDocument(template.document);
      const slots = new Map<OnsiteBlock["type"], OnsiteBlock[]>();
      for (const block of listBlocks(current.root)) {
        const sameType = slots.get(block.type) ?? [];
        sameType.push(block);
        slots.set(block.type, sameType);
      }
      function fill(cell: OnsiteCell): void {
        if (cell.block) {
          const original = slots.get(cell.block.type)?.shift();
          if (!original) throw new Error("This layout needs a different set of blocks. Choose it when creating a new experience.");
          cell.block = cloneOnsite(original);
        }
        cell.children?.forEach(fill);
      }
      fill(next.root);
      if ([...slots.values()].some(blocks => blocks.length)) throw new Error("This layout would leave out existing content. Choose it when creating a new experience.");
      const candidate = cloneOnsite(builder);
      const presentation = template.widgetPresentation?.version === 1 ? template.widgetPresentation : undefined;
      const css = remapWidgetStyle(presentation?.css, template.document, next);
      if (css) candidate.projectData.widgetPresentation = { version: 1, css };
      const { content } = applyOnsiteDocument(candidate, next, widgetType);
      definition.builder = candidate;
      definition.content = content;
      definition.template = { id: template.id, version: 1 };
      this.compositionEditor?.destroy();
      this.compositionEditor = null;
      this.compositionSelection = { kind: "step", label: "Step" };
      this.changed();
      this.setText("[data-layout-status]", "Layout applied. Content and actions were kept.");
    } catch (error) {
      this.setText("[data-layout-status]", error instanceof Error ? error.message : "The layout could not be applied.");
    } finally { button.disabled = false; }
  }

  private syncThemeInspector(): void {
    if (!this.root || !this.definition) return;
    const layoutControls = this.root.querySelector<HTMLElement>("[data-layout-controls]");
    if (layoutControls) {
      const builder = this.currentBuilder();
      layoutControls.hidden = this.mode !== "design" || isSourceAuthored(builder) || onsiteDocumentFromBuilder(builder)?.schemaVersion !== 2;
      const template = (this.definition as RuntimeWidgetDefinition).template;
      this.setValue("[data-layout-template]", this.draft?.references?.layoutTemplates?.some(item => item.id === template?.id) ? template!.id : "");
    }
    const state = this.themeState();
    const tokens = resolvedTheme(state);
    const saved = this.draft?.references?.stylePresets?.some(style => style.id === state.savedStyleId);
    const source = state.source === "preset" ? state.preset ?? (saved ? `saved:${state.savedStyleId}` : "snapshot")
      : state.source === "site" && !this.draft?.references?.siteTheme ? "snapshot" : state.source;
    this.setValue("[data-theme-source]", source);
    for (const color of ["background", "primary", "text"] as const) {
      const swatch = this.root.querySelector<HTMLElement>(`[data-theme-swatch="${color}"]`);
      if (swatch) { swatch.style.background = tokens.colors[color]; swatch.title = tokens.colors[color]; }
    }
    this.setValue("[data-theme-primary]", tokens.colors.primary);
    this.setValue("[data-theme-secondary]", tokens.colors.surface);
    this.setValue("[data-theme-background]", tokens.colors.background);
    this.setValue("[data-theme-text]", tokens.colors.text);
    this.setValue("[data-theme-body-font]", tokens.typography.bodyFontFamily);
    this.setValue("[data-theme-heading-font]", tokens.typography.headingFontFamily);
    this.setValue("[data-theme-body-size]", String(tokens.typography.bodyFontSize));
    this.setValue("[data-theme-heading-size]", String(tokens.typography.headingFontSize));
    this.setValue("[data-theme-radius]", String(state.overrides.radius ?? tokens.radii.md));
    this.setValue("[data-theme-button-radius]", String(tokens.radii.md));
    this.setValue("[data-theme-shadow]", state.overrides.shadow?.color === "transparent" ? "none" : state.overrides.shadow ? "strong" : "theme");
    this.setValue("[data-theme-spacing]", String(state.overrides.spacing ?? tokens.spacing ?? 0));
  }

  private guideBehaviorMarkup(): string {
    return `<div class="guide-behavior"><div class="eyebrow">Step behavior</div>
      <label>Advance when<select data-guide-trigger aria-label="Advance when"><option value="button">Guide button</option><option value="element_click">Website element click</option><option value="element_hover">Website element hover</option><option value="custom_event">Custom event</option><option value="route">Route change</option></select></label>
      <p class="muted" data-guide-trigger-help></p>
      <div data-guide-config="element"><label class="check"><input type="checkbox" data-guide-use-position> Use the positioning element</label><strong class="truncate" data-guide-interaction-label></strong><p class="muted" data-guide-interaction-status role="status"></p><button type="button" class="secondary-button" data-guide-pick-interaction>Select website element</button></div>
      <label data-guide-config="hover">Hover duration<div class="number"><input type="number" min="100" max="60000" step="100" data-guide-hover aria-label="Hover duration"><span>ms</span></div></label>
      <label data-guide-config="event">Event name<input type="text" maxlength="200" placeholder="e.g. project_created" data-guide-event aria-label="Guide event name"></label>
      <div data-guide-config="route"><label>Page matches<select data-guide-route-operator aria-label="Guide route comparison"><option value="equals">Exactly</option><option value="starts_with">Starts with</option><option value="ends_with">Ends with</option><option value="contains">Contains</option><option value="matches_pattern">Wildcard pattern</option></select></label><label>Page path<input type="text" maxlength="500" data-guide-route placeholder="/projects" aria-label="Guide route path"></label><p class="muted" data-guide-route-extra>Existing additional page rules are preserved.</p></div>
      <label>Show after<div class="number"><input type="number" min="0" max="30000" step="100" data-guide-delay aria-label="Presentation delay"><span>ms</span></div></label>
      <div data-guide-missing><label>Missing target<select data-guide-missing-action aria-label="Missing-target behavior"><option value="wait">Wait for target</option><option value="skip">Skip to next step</option><option value="dismiss">Dismiss Guide</option></select></label><label>Wait up to<div class="number"><input type="number" min="100" max="60000" step="100" data-guide-timeout aria-label="Target wait timeout"><span>ms</span></div></label><p class="muted">Wait pauses this Guide at the timeout. Navigation or reopening retries discovery.</p></div>
      <label class="check"><input type="checkbox" data-guide-dismissible> Allow visitors to dismiss</label>
    </div>`;
  }

  private bindGuideBehavior(): void {
    if (!this.guide || !this.root) return;
    const change = (selector: string, run: (value: string) => void) => this.root!.querySelector<HTMLInputElement | HTMLSelectElement>(selector)?.addEventListener("change", event => { run((event.currentTarget as HTMLInputElement).value); this.changed(); });
    const bounded = (value: string, min: number, max: number, fallback: number) => Math.max(min, Math.min(max, Math.round(numberValue(value, fallback))));
    change("[data-guide-trigger]", value => {
      const step = this.guide!.steps[this.stepIndex]; if ((value === "element_click" || value === "element_hover") && !guideStepRequiresTarget(step)) return;
      const old = step.advance; const target = old?.type === "element_click" || old?.type === "element_hover" ? old.target : undefined;
      step.advance = value === "custom_event" ? { type: value, eventName: old?.type === value ? old.eventName : "" } : value === "route" ? { type: value, pageRules: old?.type === value ? old.pageRules : [{ id: editorId("rule"), kind: "include", operator: "equals", value: currentPagePath() }] } : value === "element_hover" ? { type: value, durationMs: old?.type === value ? old.durationMs : 500, ...(target ? { target } : {}) } : value === "element_click" ? { type: value, ...(target ? { target } : {}) } : { type: "button" };
    });
    change("[data-guide-hover]", value => { const advance = this.guide!.steps[this.stepIndex].advance; if (advance?.type === "element_hover") advance.durationMs = bounded(value, 100, 60_000, 500); });
    change("[data-guide-event]", value => { const advance = this.guide!.steps[this.stepIndex].advance; if (advance?.type === "custom_event") advance.eventName = value.trim(); });
    const route = () => { const advance = this.guide!.steps[this.stepIndex].advance; return advance?.type === "route" ? advance.pageRules.find(rule => rule.kind === "include") : undefined; };
    change("[data-guide-route]", value => { const rule = route(); if (rule) rule.value = value.trim(); });
    change("[data-guide-route-operator]", value => { const rule = route(); if (rule) rule.operator = value as PageRule["operator"]; });
    change("[data-guide-delay]", value => { const step = this.guide!.steps[this.stepIndex]; step.presentation = { ...step.presentation, delayMs: bounded(value, 0, 30_000, 0) }; });
    const missing = () => { const step = this.guide!.steps[this.stepIndex]; return step.presentation = { ...step.presentation, missingTarget: step.presentation?.missingTarget ?? { action: "wait", timeoutMs: 5000 } }; };
    change("[data-guide-missing-action]", value => { missing().missingTarget!.action = value as "wait" | "skip" | "dismiss"; });
    change("[data-guide-timeout]", value => { missing().missingTarget!.timeoutMs = bounded(value, 100, 60_000, 5000); });
    this.root.querySelector<HTMLInputElement>("[data-guide-use-position]")?.addEventListener("change", event => { const advance = this.guide!.steps[this.stepIndex].advance; if ((event.currentTarget as HTMLInputElement).checked && (advance?.type === "element_click" || advance?.type === "element_hover")) { delete advance.target; this.changed(); } else this.pickGuideInteraction(); });
    this.root.querySelector("[data-guide-pick-interaction]")?.addEventListener("click", () => this.pickGuideInteraction());
    this.root.querySelector<HTMLInputElement>("[data-guide-dismissible]")?.addEventListener("change", event => { this.guide!.steps[this.stepIndex].behavior.dismissible = (event.currentTarget as HTMLInputElement).checked; this.changed(); });
    this.root.querySelector<HTMLButtonElement>("[data-preview-reset]")?.addEventListener("click", event => {
      this.requestGuidePreview(event.currentTarget as HTMLButtonElement);
    });
    this.root.querySelector("[data-preview-next]")?.addEventListener("click", () => this.advanceGuidePreview(1));
    this.root.querySelector("[data-preview-back]")?.addEventListener("click", () => this.advanceGuidePreview(-1));
    this.root.querySelector("[data-preview-test]")?.addEventListener("click", () => { const advance = this.guide?.steps[this.stepIndex].advance; if (this.mode === "preview" && !this.guidePreviewComplete && (advance?.type === "custom_event" || advance?.type === "route")) this.advanceGuidePreview(1); });
  }

  private pickGuideInteraction(): void {
    const step = this.guide?.steps[this.stepIndex]; if (!step || !this.flushContent() || !(step.advance?.type === "element_click" || step.advance?.type === "element_hover")) return;
    const generation = ++this.selectionGeneration; this.picker.cancel();
    this.dock?.show(null);
    this.contentEditor?.destroy(); this.contentEditor = null; this.compositionEditor?.destroy(); this.compositionEditor = null; this.previewGeneration++; this.preview.destroy(); this.previewRendered = false;
    this.setText("[data-mode-hint]", "Select the website element that advances this step. Its positioning target stays unchanged. Escape cancels.");
    void this.picker.pick().then(target => {
      if (generation !== this.selectionGeneration || this.guide?.steps[this.stepIndex]?.id !== step.id) return;
      if (target && (step.advance?.type === "element_click" || step.advance?.type === "element_hover")) { step.advance.target = { ...target, targetContext: { pagePath: currentPagePath() } }; this.changed(); }
      else { this.renderPreview(); this.syncPanel(); }
    });
  }

  private syncGuideBehavior(): void {
    if (!this.root) return;
    const controls = this.root.querySelector<HTMLElement>("[data-guide-preview]"); if (controls) controls.hidden = !this.guide || this.mode !== "preview";
    if (!this.guide) return;
    const step = this.guide.steps[this.stepIndex]; const advance = step.advance; const type = advance?.type ?? "button"; const anchored = guideStepRequiresTarget(step);
    this.setValue("[data-guide-trigger]", type);
    this.root.querySelectorAll<HTMLOptionElement>('[data-guide-trigger] option').forEach(option => { option.disabled = !anchored && ["element_click", "element_hover"].includes(option.value); });
    this.setText("[data-guide-trigger-help]", type === "button" ? "Buttons configured as Next step advance this Guide. Website click and hover triggers are available on Anchored Cards." : type === "element_click" ? "A click on the selected website element advances once; the normal click still works." : type === "element_hover" ? "Keep the pointer over the selected element for the specified duration." : type === "custom_event" ? "Advance when the SDK receives this exact event name." : "Advance on a future navigation matching this path. Use * for wildcard patterns.");
    this.root.querySelectorAll<HTMLElement>("[data-guide-config]").forEach(group => { const config = group.dataset.guideConfig; group.hidden = config === "element" ? !["element_click", "element_hover"].includes(type) : config === "hover" ? type !== "element_hover" : config === "event" ? type !== "custom_event" : type !== "route"; });
    const target = guideInteractionTarget(step); const hasTarget = advance?.type === "element_click" || advance?.type === "element_hover" ? Boolean(advance.target) : false;
    this.setChecked("[data-guide-use-position]", !hasTarget); this.setText("[data-guide-interaction-label]", target?.label ?? target?.primarySelector ?? "No element selected");
    let count = 0; if (target) try { count = document.querySelectorAll(target.primarySelector).length; } catch { /* Invalid selectors remain a warning, never executable input. */ }
    this.setText("[data-guide-interaction-status]", target ? `${capitalize(target.reliability)} selector · ${count} primary matches · ${this.targetStatus(target) === "found" ? "Found" : "Missing or on another page"}` : "Select an element or configure a positioning target first.");
    this.setValue("[data-guide-hover]", String(advance?.type === "element_hover" ? advance.durationMs ?? 500 : 500)); this.setValue("[data-guide-event]", advance?.type === "custom_event" ? advance.eventName : "");
    const rule = advance?.type === "route" ? advance.pageRules.find(item => item.kind === "include") : undefined;
    this.setValue("[data-guide-route]", rule?.value ?? ""); this.setValue("[data-guide-route-operator]", rule?.operator ?? "equals");
    this.root.querySelector<HTMLElement>("[data-guide-route-extra]")!.hidden = advance?.type !== "route" || advance.pageRules.length <= 1;
    this.setValue("[data-guide-delay]", String(step.presentation?.delayMs ?? 0)); this.setValue("[data-guide-missing-action]", step.presentation?.missingTarget?.action ?? "wait"); this.setValue("[data-guide-timeout]", String(step.presentation?.missingTarget?.timeoutMs ?? 5000));
    this.root.querySelector<HTMLElement>("[data-guide-missing]")!.hidden = !anchored; this.setChecked("[data-guide-dismissible]", step.behavior.dismissible ?? true);
    this.setText("[data-preview-step]", `${this.guidePreviewComplete ? "Complete · " : ""}${this.stepIndex + 1}/${this.guide.steps.length}`);
    this.root.querySelector("[data-preview-step]")?.setAttribute("aria-label",
      this.guidePreviewComplete ? "Journey complete" : `Step ${this.stepIndex + 1} of ${this.guide.steps.length}`);
    this.root.querySelector<HTMLButtonElement>("[data-preview-back]")!.disabled = this.stepIndex === 0;
    this.root.querySelector<HTMLButtonElement>("[data-preview-next]")!.disabled = this.guidePreviewComplete;
    const test = this.root.querySelector<HTMLButtonElement>("[data-preview-test]")!; test.hidden = !["custom_event", "route"].includes(type) || this.guidePreviewComplete; test.textContent = type === "route" ? "Simulate match" : "Test event";
  }

  private previewTriggerHint(): string {
    const advance = this.guide?.steps[this.stepIndex].advance;
    return this.guidePreviewComplete ? "Guide preview complete. Reset to start again." : advance?.type === "custom_event" ? `Waiting for “${advance.eventName}”. Test event is preview-only.` : advance?.type === "route" ? "Waiting for matching navigation. Simulate match does not navigate." : advance?.type === "element_click" ? "Click the configured website element." : advance?.type === "element_hover" ? "Hover over the configured website element." : "Click a Next step button.";
  }

  private guidePreviewStartPage(): URL | null {
    if (!this.guide) return null;
    const first = this.guide.steps[0];
    const context = first && guideStepRequiresTarget(first) ? first.target?.targetContext : undefined;
    const launch = sameOriginGuidePage(this.guideLaunchPath);
    const targetPage = sameOriginGuidePage(context?.pagePath);
    if (targetPage) {
      if (matchesGuideTargetPage(first.target, currentPagePath())) return null;
      if (launch && matchesGuideTargetPage(first.target, launch.pathname + launch.search + launch.hash)) return launch;
      return targetPage;
    }

    const exact = this.definition?.targeting.pageRules.filter(rule => rule.kind === "include" && rule.operator === "equals") ?? [];
    const buildRule = exact.find(rule => rule.id === "build_page" || rule.id === "build_page_exact");
    const configured = sameOriginGuidePage((buildRule ?? (exact.length === 1 ? exact[0] : undefined))?.value);
    // A build rule may record only the path. Retain app query parameters from the original launch.
    const start = configured && (!launch || launch.pathname !== configured.pathname ||
      configured.search && launch.search !== configured.search || configured.hash && launch.hash !== configured.hash)
      ? configured : launch ?? configured;
    if (!start) return null;
    if (start.pathname === location.pathname && (!start.search || start.search === location.search) &&
        (!start.hash || start.hash === location.hash)) return null;
    return start;
  }

  private requestGuidePreview(opener: HTMLButtonElement): void {
    if (this.guidePreviewDestination || (this.mode !== "preview" && this.aiPreviewReturnMode)) return;
    this.previewConsentVersion++;
    const destination = this.aiPreviewReturnMode ? null : this.guidePreviewStartPage();
    if (!destination) { this.startGuidePreview(); return; }
    this.setText("[data-preview-destination]", destination.pathname + destination.hash);
    this.setGuidePreviewConsentStatus("");
    this.dock?.show("preview-start", opener);
    this.root?.querySelector<HTMLButtonElement>("[data-preview-cancel]")?.focus({ preventScroll: true });
  }

  private setGuidePreviewConsentStatus(message: string): void {
    const status = this.root?.querySelector<HTMLElement>("[data-preview-consent-status]");
    if (status) { status.textContent = message; status.hidden = !message; }
  }

  private async confirmGuidePreview(button: HTMLButtonElement): Promise<void> {
    if (this.dock?.activePopup !== "preview-start" || this.guidePreviewDestination) return;
    const destination = this.guidePreviewStartPage();
    if (!destination) { this.dock?.show(null); this.startGuidePreview(); return; }
    const lifecycle = this.lifecycle;
    const consent = this.previewConsentVersion;
    button.disabled = true;
    this.setGuidePreviewConsentStatus(this.dirty || this.saveInFlight ? "Saving your changes before opening the starting page…" : "");
    try {
      if (!await this.persist() || this.dirty) {
        this.setGuidePreviewConsentStatus("Resolve the draft’s save or validation issue before starting preview.");
        return;
      }
      if (lifecycle !== this.lifecycle || consent !== this.previewConsentVersion ||
          this.dock?.activePopup !== "preview-start" || !this.session) return;
      this.guidePreviewDestination = destination;
      this.updateContinuation();
      const next = readEditorContinuation();
      if (next?.session.sessionId !== this.session.sessionId || !next.editorState?.guidePreview?.starting) {
        this.guidePreviewDestination = null;
        this.setGuidePreviewConsentStatus("Preview couldn’t resume after navigation. Check this site’s storage settings and try again.");
        return;
      }
      if (destination.pathname === location.pathname && destination.search === location.search && destination.hash !== location.hash) {
        window.addEventListener("hashchange", this.completeGuidePreviewNavigation);
      }
      location.assign(destination.href);
    } catch {
      this.clearGuidePreviewNavigation();
      this.updateContinuation();
      this.setGuidePreviewConsentStatus("Couldn’t open the starting page. Try again.");
    } finally {
      if (!this.guidePreviewDestination && this.saveState !== "expired") button.disabled = false;
    }
  }

  private completeGuidePreviewNavigation = (): void => {
    if (this.guidePreviewDestination?.href !== location.href) return;
    this.currentPath = currentPagePath();
    this.clearGuidePreviewNavigation();
    this.dock?.show(null);
    this.startGuidePreview();
  };

  private clearGuidePreviewNavigation(): void {
    this.guidePreviewDestination = null;
    window.removeEventListener("hashchange", this.completeGuidePreviewNavigation);
    const button = this.root?.querySelector<HTMLButtonElement>("[data-preview-confirm]");
    if (button && this.saveState !== "expired") button.disabled = false;
  }

  private startGuidePreview(): void {
    if (!this.guide || !this.flushContent()) return;
    this.guidePreviewComplete = false;
    this.stepIndex = 0;
    this.guidePreviewClickPending = false;
    this.guidePreviewEntryPath = currentPagePath();
    if (this.mode !== "preview") this.setMode("preview");
    else { this.updateContinuation(); this.renderPreview(); this.syncPanel(); }
  }

  private advanceGuidePreview(delta: -1 | 1, source?: "element_click"): void {
    if (!this.guide || this.mode !== "preview" || this.guidePreviewComplete && delta > 0) return;
    if (this.stepIndex + delta >= this.guide.steps.length) { this.guidePreviewComplete = true; this.previewGeneration++; this.preview.destroy(); this.previewRendered = false; this.updateContinuation(); this.syncGuideBehavior(); this.setText("[data-trigger-status]", this.previewTriggerHint()); return; }
    this.guidePreviewComplete = false; this.switchStep(this.stepIndex + delta, source);
  }

  private addGuideStep(pattern: "modal" | "anchored_card"): void {
    if (!this.guide || !this.flushContent()) return;
    if (this.guide.steps.length >= 20) { this.showValidation(["A Guide can contain up to 20 steps."]); return; }
    const document = createOnsiteDocument(true); const builder: WidgetBuilderState = { version: 1, projectData: {}, html: "", css: "" }; const compiled = applyOnsiteDocument(builder, document, pattern);
    const step = { id: editorId("step"), label: pattern === "modal" ? "Modal step" : "Anchored step", pattern, content: compiled.content, builder, advance: { type: "button" as const }, behavior: pattern === "modal" ? { dismissible: true, layer: { mode: "always_on_top" as const } } : { placement: "auto" as const, alignment: "center" as const, offset: 8, pointer: { enabled: true, size: 10 }, dismissible: true, layer: { mode: "auto" as const } } };
    this.guide.steps.splice(this.stepIndex + 1, 0, step); this.stepIndex++; this.changed(); this.refreshStepBar();
  }

  private duplicateGuideStep(): void {
    if (!this.guide || !this.flushContent()) return; const source = this.guide.steps[this.stepIndex]; const copy = cloneOnsite(source); copy.id = editorId("step"); copy.label = `${source.label || source.content.heading || "Step"} copy`;
    const document = onsiteDocumentFromBuilder(copy.builder);
    if (document && copy.builder && !isSourceAuthored(copy.builder)) {
      const next = duplicateDocument(document);
      const css = remapWidgetStyle(getBuilderWidgetPresentation(copy.builder)?.css, document, next);
      if (css) copy.builder.projectData.widgetPresentation = { version: 1, css };
      copy.content = applyOnsiteDocument(copy.builder, next, getGuideStepPattern(copy)).content;
    }
    this.guide.steps.splice(this.stepIndex + 1, 0, copy); this.stepIndex++; this.changed(); this.refreshStepBar();
  }

  private deleteGuideStep(): void { if (!this.guide || this.guide.steps.length <= 1 || !window.confirm("Delete this Guide step?")) return; if (!this.flushContent()) return; this.guide.steps.splice(this.stepIndex, 1); this.stepIndex = Math.min(this.stepIndex, this.guide.steps.length - 1); this.changed(); this.refreshStepBar(); }
  private moveGuideStep(delta: -1 | 1): void { if (!this.guide || !this.flushContent()) return; const next = this.stepIndex + delta; if (next < 0 || next >= this.guide.steps.length) return; const [step] = this.guide.steps.splice(this.stepIndex, 1); this.guide.steps.splice(next, 0, step); this.stepIndex = next; this.changed(); this.refreshStepBar(); }
  private refreshStepBar(): void { const flow = this.root?.querySelector<HTMLElement>("[data-step-flow]"); if (!flow) return; flow.innerHTML = this.stepButtons(); flow.querySelectorAll<HTMLButtonElement>("[data-step]").forEach(button => button.addEventListener("click", () => this.switchStep(Number(button.dataset.step)))); const remove = this.root?.querySelector<HTMLButtonElement>("[data-step-bar-actions] [data-delete-step]"); if (remove) remove.disabled = !this.guide || this.guide.steps.length <= 1; this.syncPanel(); }

  private onSelect(selector: string, update: (value: string) => void): void {
    this.root?.querySelector<HTMLSelectElement>(selector)?.addEventListener("change", event => { update((event.currentTarget as HTMLSelectElement).value); this.changed(); });
  }

  private onInput(selector: string, update: (value: string) => void): void {
    this.root?.querySelector<HTMLInputElement>(selector)?.addEventListener("input", event => { update((event.currentTarget as HTMLInputElement).value); this.changed(); });
  }

  private onCheck(selector: string, update: (value: boolean) => void): void {
    this.root?.querySelector<HTMLInputElement>(selector)?.addEventListener("change", event => { update((event.currentTarget as HTMLInputElement).checked); this.changed(); });
  }

  private switchStep(index: number, source?: "element_click"): void {
    const steps = this.guide?.steps ?? this.survey?.steps;
    if (!steps || index < 0 || index >= steps.length || index === this.stepIndex) return;
    if (!this.flushContent()) return;
    this.selectionGeneration++;
    this.picker.cancel();
    this.contentEditor?.destroy(); this.contentEditor = null; this.componentSelection = null;
    this.compositionEditor?.destroy(); this.compositionEditor = null; this.compositionSelection = null;
    if (this.dirty) void this.persist();
    this.stepIndex = index;
    if (this.mode === "preview") {
      this.guidePreviewEntryPath = currentPagePath();
      this.guidePreviewClickPending = source === "element_click" && this.guide?.steps[index].advance?.type === "route";
      if (this.guidePreviewClickPending) {
        const lifecycle = this.lifecycle;
        const entered = steps[index].id;
        // The same click can also synchronously navigate. Let its handlers settle first.
        window.setTimeout(() => {
          if (this.lifecycle !== lifecycle || this.mode !== "preview" || this.guide?.steps[this.stepIndex]?.id !== entered) return;
          this.guidePreviewClickPending = false;
          this.guidePreviewEntryPath = currentPagePath();
          this.updateContinuation();
        }, 0);
      }
    }
    this.updateContinuation();
    this.syncPanel();
    this.applyMode();
  }

  private setMode(mode: EditorMode): void {
    if (this.structuredSurveyPreview && mode !== "preview" && mode !== "navigate") return;
    if (mode === "design" && this.draft?.experience.builderMode !== "onsite") return;
    if (this.mode === mode && (mode !== "target" || this.pickerIsSelecting())) return;
    if (!this.flushContent()) return;
    this.selectionGeneration++;
    this.picker.cancel();
    this.contentEditor?.destroy(); this.contentEditor = null; this.componentSelection = null;
    this.compositionEditor?.destroy(); this.compositionEditor = null; this.compositionSelection = null;
    if (this.dirty) void this.persist();
    if (mode === "preview" && this.mode !== "preview") this.previewReturnMode = this.mode;
    this.dock?.show(null);
    this.mode = mode; this.guidePreviewComplete = false; this.guidePreviewClickPending = false;
    if (mode === "preview") this.guidePreviewEntryPath = currentPagePath();
    this.configureDiagnostics();
    this.updateContinuation();
    this.applyMode();
  }

  private applyMode(): void {
    if (this.mode === "navigate") { this.previewGeneration++; this.checklistEditor?.destroyView(); this.preview.destroy(); this.previewRendered = false; this.syncPanel(); return; }
    this.renderPreview(); this.syncPanel(); if (this.mode === "target") this.startPicker();
  }

  private startPicker(): void {
    if (!this.isTargetedType() || this.mode !== "target") return;
    const generation = ++this.selectionGeneration;
    this.setText("[data-mode-hint]", "Select an element · Hold Shift to interact temporarily");
    void this.picker.pick().then(target => {
      if (generation !== this.selectionGeneration || !this.definition || !target) return;
      this.setTarget(target);
      this.updateContinuation();
      this.changed();
    });
  }

  private startLayerPicker(): void {
    if (this.mode === "navigate" || this.mode === "preview") this.mode = "target";
    const generation = ++this.selectionGeneration;
    this.dock?.show(null);
    this.picker.cancel();
    this.setText("[data-mode-hint]", "Select the page element this experience should appear above or below");
    void this.picker.pick().then(target => {
      if (generation !== this.selectionGeneration || !this.definition || !target) return;
      const current = this.currentLayer();
      this.setLayer({ mode: "relative", relation: current?.mode === "relative" ? current.relation : "above", target: { ...target, targetContext: { pagePath: currentPagePath() } } });
      this.changed();
    });
  }

  private pickerIsSelecting(): boolean {
    return !!document.querySelector("[data-movcues-picker-overlay]");
  }

  private changed(render = true, preserveAiHistory = false): void {
    if (this.saveState === "expired") return;
    if (!render && !this.compositionEditor?.isComposing()) this.compositionEditor?.flush();
    this.recordHistory();
    this.dirty = true; this.editGeneration++;
    this.updateContinuation();
    if (render) this.syncPanel(); else { this.syncContentInspector(); this.syncCompositionInspector(); }
    if (render && this.mode !== "navigate") this.renderPreview();
    if (this.saveState !== "conflict" && this.saveState !== "failed") this.saveState = this.saveInFlight ? "saving" : "dirty";
    this.showSaveState();
    clearTimeout(this.saveTimer);
    this.saveTimer = this.saveState === "failed" || this.saveState === "conflict" ? 0 : window.setTimeout(() => void this.persist(), 350);
  }

  private flushContent(): boolean {
    if (this.contentEditor && !this.contentEditor.flush()) {
      this.setText("[data-save-state]", "Finish composing text before continuing"); return false;
    }
    const errors = this.contentEditor?.getValidation() ?? [];
    if (this.compositionEditor && !this.compositionEditor.flush()) { const compositionErrors = this.compositionEditor.getValidation(); this.showValidation(compositionErrors); return false; }
    const allErrors = [...errors, ...(this.compositionEditor?.getValidation() ?? []), ...(this.guide?.steps.flatMap(guideStepConfigurationErrors) ?? []), ...(this.survey ? surveyBranchErrors(this.survey) : [])];
    this.showValidation(allErrors); if (!allErrors.length) this.recordHistory(); return !allErrors.length;
  }

  private showValidation(errors: string[]): void {
    const element = this.root?.querySelector<HTMLElement>("[data-content-error]");
    if (element) { element.hidden = !errors.length; element.textContent = errors.join(" "); }
    this.showSaveState();
  }

  private showSaveState(): void {
    const labels = { clean: "Draft saved", dirty: "Unsaved", saving: "Saving…", failed: "Save failed", conflict: "Draft conflict", expired: "Session expired" };
    const recovering = ["failed", "conflict", "expired"].includes(this.saveState);
    const invalid = this.root?.querySelector("[data-content-error]:not([hidden])");
    const state = this.root?.querySelector<HTMLElement>("[data-dock-save-state]");
    const label = recovering ? labels[this.saveState] : invalid ? "Review changes" :
      this.reconnecting && this.saveState === "clean" ? "Reconnecting…" : labels[this.saveState];
    if (state) {
      state.classList.add("dock-status");
      state.dataset.tone = recovering ? "error" : invalid || this.saveState === "dirty" ? "warn" :
        this.saveState === "saving" || this.reconnecting ? "busy" : "ok";
      state.title = label;
      state.setAttribute("aria-label", `Draft status · ${label}`);
    }
    const previous = this.root?.querySelector<HTMLElement>("[data-save-state]");
    if (previous && previous.textContent !== label) {
      previous.textContent = label;
      previous.animate?.([{ opacity: .5 }, { opacity: 1 }], { duration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 200 });
    }
    const save = this.root?.querySelector<HTMLButtonElement>("[data-save]");
    if (save) save.disabled = !this.dirty || recovering && this.saveState !== "failed" || this.saveState === "saving" || Boolean(this.aiPreviewReturnMode);
    const recovery = this.root?.querySelector<HTMLElement>("[data-save-recovery]"); if (recovery) recovery.hidden = !recovering;
    const retry = this.root?.querySelector<HTMLButtonElement>("[data-retry-save]"); if (retry) retry.hidden = this.saveState !== "failed";
    const reload = this.root?.querySelector<HTMLButtonElement>("[data-reload-draft]"); if (reload) reload.hidden = !["conflict", "expired"].includes(this.saveState);
    this.setText("[data-recovery-message]", "Local edits remain in memory in this tab. Export before reloading or leaving.");
    this.setText("[data-connection-status]", this.saveState === "expired" ? "Reconnect from the dashboard to continue authoring." :
      this.saveState === "failed" ? "Retry to reconnect and save your edits." :
      this.reconnecting ? "Trying to reconnect to the editor service." : "Editor connected");
  }

  private captureRecovery(): void {
    if (!this.definition || (!this.dirty && !this.contentEditor?.isComposing() && !this.compositionEditor?.isComposing())) return;
    // Contains only authored data, never the session or access token. No website storage.
    const definition = JSON.parse(JSON.stringify(this.checklist ?? this.definition)) as EditorDefinition | EditorChecklistDefinition;
    const snapshot = this.compositionEditor?.snapshot() ?? this.contentEditor?.snapshot();
    if (snapshot) {
      const part = isGuideDefinition(definition as EditorDefinition) ? (definition as RuntimeGuideDefinition).steps[this.stepIndex] : "survey" in definition && definition.survey ? definition.survey.steps[this.stepIndex] : definition;
      (part as {builder?:WidgetBuilderState}).builder = snapshot.builder; if(!isChecklistDefinition(part as EditorDefinition | EditorChecklistDefinition)) (part as {content:ExperienceContent}).content = snapshot.content;
    }
    this.recoveryDraft = JSON.stringify({ experienceId: this.draft?.experience.id, revision: this.draft?.version.revision, definition }, null, 2);
  }

  private exportRecovery(): void {
    this.contentEditor?.flush();
    if (this.saveState !== "expired" || !this.recoveryDraft) this.captureRecovery();
    if (!this.recoveryDraft) return;
    let output = this.root?.querySelector<HTMLTextAreaElement>("[data-recovery-export]");
    if (!output && this.root) { output = document.createElement("textarea"); output.dataset.recoveryExport = ""; output.setAttribute("aria-label", "Unsaved draft JSON; copy and save before leaving"); output.readOnly = true; this.root.querySelector("[data-status-content]")?.append(output); }
    if (output) { output.value = this.recoveryDraft; output.focus(); output.select(); }
  }

  private expireSession(): void {
    if (this.saveState === "expired") return;
    this.capture?.expire();
    this.contentEditor?.flush(); this.compositionEditor?.flush(); this.captureRecovery();
    this.dirty = this.dirty || !!this.contentEditor?.isComposing() || !!this.compositionEditor?.isComposing();
    this.saveState = "expired"; this.lifecycle++;
    clearTimeout(this.saveTimer); clearTimeout(this.expiryTimer); clearInterval(this.validationTimer);
    this.contentEditor?.destroy(); this.contentEditor = null; this.compositionEditor?.destroy(); this.compositionEditor = null;
    this.previewGeneration++; this.preview.destroy(); this.previewRendered = false; this.picker.cancel();
    this.mutationObserver?.disconnect(); this.routeUnsubscribe?.(); this.routeObserver.stop();
    this.bridge = null; this.session = null; clearEditorContinuation();
    this.root?.querySelectorAll<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>("button,input,select").forEach(control => { if (!control.matches("[data-export-draft],[data-discard-draft],[data-reload-draft],[data-dock-save-state],[data-dismiss-popup],[data-close]")) control.disabled = true; });
    this.showSaveState();
  }

  private async persist(): Promise<boolean> {
    clearTimeout(this.saveTimer); this.saveTimer = 0;
    if (!this.flushContent()) return false;
    if (this.saveState === "conflict" || this.saveState === "expired" || this.aiPreviewReturnMode) return false;
    if (this.saveInFlight) {
      const saved = await this.saveInFlight;
      return saved && this.dirty ? this.persist() : saved;
    }
    if (!this.dirty || !this.bridge || !this.definition) return true;
    const bridge = this.bridge; const generation = this.editGeneration; const lifecycle = this.lifecycle;
    const definition = JSON.parse(JSON.stringify(this.checklist ?? this.definition)) as EditorDefinition | EditorChecklistDefinition;
    const revision = this.draft?.version.revision ?? 1;
    this.saveState = "saving"; this.showSaveState();
    const request = bridge.save(definition, revision).then(version => {
      if (lifecycle !== this.lifecycle) return false;
      if (this.draft) this.draft.version.revision = version.revision;
      this.dirty = this.editGeneration !== generation;
      this.saveState = this.dirty ? "dirty" : "clean";
      if (!this.dirty) { this.recoveryDraft = null; this.root?.querySelector("[data-recovery-export]")?.remove(); }
      this.showSaveState(); return true;
    }).catch(error => {
      if (lifecycle !== this.lifecycle) return false;
      this.dirty = true; this.captureRecovery();
      clearTimeout(this.saveTimer); this.saveTimer = 0;
      if (error instanceof EditorSessionExpiredError) { this.expireSession(); return false; }
      this.saveState = error instanceof DraftConflictError ? "conflict" : "failed";
      this.showSaveState();
      this.setText("[data-recovery-message]", `${error instanceof Error ? error.message : "Request failed"}. Local edits remain in this tab; retry or export.`);
      return false;
    });
    this.saveInFlight = request;
    const saved = await request;
    if (this.saveInFlight === request) this.saveInFlight = null;
    if (saved && this.dirty) return this.persist();
    return saved;
  }

  private async close(): Promise<void> {
    if (this.aiPreviewReturnMode) this.discardAiPreview();
    if (!this.flushContent()) return;
    if ((this.dirty || this.saveInFlight) && !await this.persist()) return;
    this.teardown(true, false, true);
  }

  private renderPreview(): void {
    if (!this.definition || !this.draft || this.mode === "navigate" || this.saveState === "expired") return;
    if (!this.flushContent()) return;
    const generation = ++this.previewGeneration;
    this.previewRendered = false;
    if (this.mode === "preview" && this.guide && (this.guidePreviewComplete || !matchesGuideTargetPage(this.currentTarget(), currentPagePath()))) {
      this.preview.destroy();
      this.updateDiagnostics();
      return;
    }
    this.contentEditor?.destroy(); this.contentEditor = null; this.componentSelection = null;
    this.compositionEditor?.destroy(); this.compositionEditor = null; this.compositionSelection = null;
    if(this.checklist && this.checklistEditor){
      this.preview.destroy();this.previewRendered=this.checklistEditor.render(this.draft.experience.id,this.draft.version.id,this.mode==="preview");
      this.applyPreviewDevice();if(this.mode==="design"&&this.previewRendered)this.attachContentEditor();this.updateDiagnostics();return;
    }
    const definition = this.definition;
    // Editor-only behavior overrides; production renderers and definitions stay unchanged.
    const rendered = JSON.parse(JSON.stringify(definition)) as EditorDefinition;
    if (this.mode !== "preview") {
      if (isGuideDefinition(rendered)) rendered.steps.forEach(step => { step.behavior.dismissible = false; step.advance = { type: "button" }; delete step.presentation; });
      else { rendered.behavior = { ...rendered.behavior, autoDismissMs: null, dismissible: false, closeOnBackdrop: false }; }
    }
    if (this.mode !== "preview" && this.draft.experience.widgetType === "cursor_follow") {
      const theme = rendered.design.theme.siteTheme;
      if (theme?.presentations) theme.presentations.toast = theme.presentations.cursor_follow;
    }
    if (this.mode === "target") {
      if (isGuideDefinition(rendered)) rendered.steps.forEach(step => { step.behavior.backdrop = false; });
      else if (this.draft.experience.widgetType === "anchored_card") rendered.behavior.backdrop = false;
    }
    const selectedStepId = this.guide?.steps[this.stepIndex]?.id ?? (this.mode === "preview" && !this.structuredSurveyPreview ? undefined : this.survey?.steps[this.stepIndex]?.id);
    this.preview.render({
      id: this.draft.experience.id,
      versionId: this.draft.version.id,
      kind: this.draft.experience.kind,
      // Freeze cursor-follow cards using the stationary toast shell only while authoring.
      widgetType: this.mode !== "preview" && this.draft.experience.widgetType === "cursor_follow" ? "toast" : this.draft.experience.widgetType,
      priority: 0,
      definition: rendered,
    }, {
      onVisible: () => {
        if (generation !== this.previewGeneration || this.saveState === "expired" || !this.root) return;
        const host = Array.from(document.querySelectorAll<HTMLElement>("[data-movcues-experience]")).find(element => element.dataset.movcuesExperience === this.draft?.experience.id);
        host?.shadowRoot?.addEventListener("click", event => { if ((event.target as Element)?.closest?.("a")) { event.preventDefault(); event.stopImmediatePropagation(); } }, true);
        // A production hotspot starts collapsed. Authoring needs the existing
        // expanded card mounted before the composition editor can find its
        // builder surface, so open it only in Design mode.
        if (this.mode === "design" && this.draft?.experience.widgetType === "hotspot" && !host?.shadowRoot?.querySelector(".card")) {
          host?.shadowRoot?.querySelector<HTMLButtonElement>(".hotspot")?.click();
        }
        this.previewRendered = true; this.applyPreviewDevice(); if (this.mode === "design") this.attachContentEditor(); this.updateDiagnostics(); },
      onDismiss: () => { if (this.structuredSurveyPreview) this.preview.destroy(); this.previewRendered = false; this.setText("[data-trigger-status]", "Preview closed. Start or Reset to try again."); this.updateDiagnostics(); },
      onAction: () => void 0,
      onGuideAdvance: source => { if (this.mode === "preview" && this.guide) this.advanceGuidePreview(1, source); },
      onGuideBack: () => { if (this.mode === "preview" && this.guide) this.advanceGuidePreview(-1); },
      onGuideStatus: status => { if (generation === this.previewGeneration && this.mode === "preview") this.setText("[data-trigger-status]", status === "delay" ? "Waiting for presentation delay…" : status === "waiting" ? "Waiting for a website element…" : status === "unavailable" ? "Target missing; use Next, Reset or reselect the target." : this.previewTriggerHint()); },
      onSurveySubmit: this.mode === "preview" && this.survey ? () => { this.setText("[data-preview-limit]", "Preview complete. No response or production analytics were sent. Website interactions can still run your site's JavaScript."); } : undefined,
      onComplete: () => { this.previewRendered = false; this.updateDiagnostics(); },
      onUnavailable: () => { this.previewRendered = false; this.updateDiagnostics(); },
    }, selectedStepId);
    this.updateDiagnostics();
  }

  private applyPreviewDevice():void{
    if(!this.draft)return;const host=Array.from(document.querySelectorAll<HTMLElement>('[data-movcues-experience],[data-movcues-checklist]')).find(element=>(element.dataset.movcuesExperience??element.dataset.movcuesChecklist)===this.draft!.experience.id),surface=host?.shadowRoot?.querySelector<HTMLElement>('.card,.movcues-widget');if(!surface)return;
    if(surface.dataset.movcuesOriginalMaxWidth===undefined)surface.dataset.movcuesOriginalMaxWidth=surface.style.maxWidth;
    const width=this.previewDevice==='mobile'?360:this.previewDevice==='tablet'?720:null;
    if(width){surface.style.maxWidth=`min(${width}px, calc(100vw - 16px))`;surface.dataset.movcuesViewportPreview=this.previewDevice;}else{surface.style.maxWidth=surface.dataset.movcuesOriginalMaxWidth;delete surface.dataset.movcuesViewportPreview;}
  }

  private attachContentEditor(): void {
    if (this.draft?.experience.builderMode !== "onsite" || this.mode !== "design") return;
    const host = Array.from(document.querySelectorAll<HTMLElement>("[data-movcues-experience],[data-movcues-checklist]")).find(
      element => (element.dataset.movcuesExperience ?? element.dataset.movcuesChecklist) === this.draft!.experience.id,
    );
    const builder = this.currentBuilder(); const content = this.currentContent();
    if (!host?.shadowRoot || !builder || !content) return;
    // Gecko/WebKit cannot reliably edit a shadow tree mounted outside <body>.
    // Only the authoring instance moves; visitor rendering and positioning stay intact.
    if (document.body && !document.body.contains(host)) document.body.appendChild(host);
    this.contentEditor?.destroy(); this.compositionEditor?.destroy();
    const widgetType = this.draft.experience.widgetType ?? "modal";
    const component = this.guide ? "guide" : widgetType;
    const theme = this.definition?.design.theme.siteTheme;
    const presentation = component === "guide"
      ? (this.definition?.visualTheme?.baseTokens ?? theme)?.presentations?.guide
      : theme?.presentations?.[component];
    const surface = host.shadowRoot.querySelector<HTMLElement>("[data-movcues-builder-surface] > .movcues-widget");
    const localPresentation = getBuilderWidgetPresentation(builder);
    const layoutMounted = Boolean(!localPresentation && presentation?.html && !isSourceAuthored(builder) && surface?.hasAttribute("data-movcues-themed-presentation"));
    const resolved = !layoutMounted && !this.checklist && !this.survey
      ? resolveBuilderPresentation(builder, surface?.cloneNode(true) as HTMLElement | undefined, presentation, this.guide ? "guide" : "widget")
      : undefined;
    if (resolved?.reason && builder.projectData.themeSourceBaseline === undefined) {
      this.setThemeStatus({
        stylesheet: "This theme’s stylesheet could not be validated.",
        authored: "The theme’s tokens apply. Your authored layout and actions were kept.",
        layout: "The theme’s tokens apply. Your local layout and styles were kept.",
        content: "The theme layout could not fit this widget’s content and actions. Your layout was kept.",
      }[resolved.reason]);
    }
    try {
        const staged = layoutMounted && surface && presentation ? stageThemeSource(builder, content, surface, presentation.css, widgetType) : null;
        const initialSource = staged?.builder.projectData;
        const persistSourceEdits = () => {
          if (staged && staged.builder.projectData !== initialSource) {
            Object.assign(builder, staged.builder);
            Object.assign(content, staged.content);
          }
        };
        this.compositionEditor = new OnsiteCompositionEditor(host.shadowRoot, staged?.builder ?? builder, staged?.content ?? content, this.checklist ? "checklist" : this.guide ? getGuideStepPattern(this.guide.steps[this.stepIndex]) : widgetType, Boolean(this.guide), {
          onPatch: () => { this.checklistEditor?.applyDesign(this.draft!.experience.id); },
          onChange: typing => { persistSourceEdits(); this.historyTyping = Boolean(typing); try { this.syncOnsiteAnchoredPointer(host.shadowRoot!, builder); this.changed(false); } finally { this.historyTyping = false; } },
          onValidation: errors => this.showValidation(errors),
          onImageStatus: message => this.setText("[data-image-status]", message),
          onSelectionChange: selection => { this.history.endGroup(); this.compositionSelection = selection; this.recordHistory(); this.syncCompositionInspector(); this.syncAiPanel(); },
          onUndo: () => this.globalUndo(), onRedo: () => this.globalRedo(),
          canUndo: () => this.history.canUndo(), canRedo: () => this.history.canRedo(), onTransaction: () => { persistSourceEdits(); this.recordHistory(); },
        }, this.survey ? { config: this.survey, step: this.survey.steps[this.stepIndex] } : undefined, this.checklist ?? undefined, localPresentation?.css ?? (resolved?.mode === "css" ? resolved.css : ""));
        this.compositionEditor.start(); if (this.preferredSelection) { this.compositionEditor.restoreSelection(this.preferredSelection); this.preferredSelection = null; } this.syncOnsiteAnchoredPointer(host.shadowRoot, builder); return;
    } catch (error) {
      const message = error instanceof Error ? error.message : "This layout could not be converted safely.";
      this.showValidation([message]);
      if (layoutMounted) this.setThemeStatus(message);
      this.compositionEditor = null;
    }
    if (layoutMounted || isSourceAuthored(builder)) { this.contentEditor = null; this.compositionSelection = { kind: "step", label: "Source design" }; this.syncCompositionInspector(); this.syncAiPanel(); return; }
    this.contentEditor = new OnsiteContentEditor(host.shadowRoot, builder, content, {
      onChange: () => this.changed(false),
      onValidation: errors => this.showValidation(errors),
      onSelectionChange: selection => { this.componentSelection = selection; this.syncContentInspector(); },
    });
    this.contentEditor.start();
  }

  private syncOnsiteAnchoredPointer(root: ShadowRoot, builder: WidgetBuilderState): void {
    const pointer = root.querySelector<HTMLElement>(".movcues-anchor-pointer"); if (!pointer) return;
    const color = onsiteDocumentFromBuilder(builder)?.root.style?.background;
    if (color) {
      if (pointer.dataset.movcuesAuthoringPointerColor === undefined) pointer.dataset.movcuesAuthoringPointerColor = pointer.style.color;
      pointer.style.setProperty("color", color, "important");
    } else if (pointer.dataset.movcuesAuthoringPointerColor !== undefined) {
      pointer.style.setProperty("color", pointer.dataset.movcuesAuthoringPointerColor);
      delete pointer.dataset.movcuesAuthoringPointerColor;
    }
  }

  private currentBuilder(): WidgetBuilderState | undefined {
    if (!this.definition) return undefined;
    if (this.guide) return this.guide.steps[this.stepIndex]?.builder;
    if (this.survey) return this.survey.steps[this.stepIndex]?.builder;
    return (this.definition as RuntimeWidgetDefinition).builder;
  }

  private currentContent(): ExperienceContent | undefined {
    if (!this.definition) return undefined;
    if (this.guide) return this.guide.steps[this.stepIndex]?.content;
    if (this.survey) return this.survey.steps[this.stepIndex]?.content;
    return (this.definition as RuntimeWidgetDefinition).content;
  }

  private syncContentInspector(): void {
    if (!this.root) return; const selection = this.componentSelection; const inspector = this.root.querySelector<HTMLElement>("[data-content-inspector]");
    if (!inspector) return; inspector.hidden = this.mode !== "design" || !selection;
    if (!selection) return; this.setText("[data-component-label]", `${capitalize(selection.label)}${selection.editing ? " · Editing" : ""}`);
    this.root.querySelectorAll<HTMLElement>("[data-text-controls]").forEach(element => { element.hidden = selection.kind === "image"; });
    const imageControls = this.root.querySelector<HTMLElement>("[data-image-controls]"); if (imageControls) imageControls.hidden = selection.kind !== "image";
    const edit = this.root.querySelector<HTMLButtonElement>("[data-edit-component]"); if (edit) edit.hidden = selection.kind === "image";
    this.root.querySelectorAll<HTMLButtonElement>("[data-list]").forEach(button => { button.disabled = selection.kind !== "text" || selection.label !== "body"; });
    const link = this.root.querySelector<HTMLButtonElement>("[data-apply-link]"); if (link) link.disabled = selection.kind !== "text";
    if (selection.kind === "image") { this.setValue("[data-image-src]", selection.src ?? ""); this.setValue("[data-image-alt]", selection.alt ?? ""); }
    const undo = this.root.querySelector<HTMLButtonElement>("[data-undo]"); if (undo) undo.disabled = !this.contentEditor?.canUndo();
    const redo = this.root.querySelector<HTMLButtonElement>("[data-redo]"); if (redo) redo.disabled = !this.contentEditor?.canRedo();
  }

  private syncCompositionInspector(): void {
    this.surveyEditor?.sync();this.checklistEditor?.sync();
    if (!this.root) return; const editor = this.compositionEditor; const selection = this.compositionSelection; const inspector = this.root.querySelector<HTMLElement>("[data-composition-inspector]"); if (!inspector) return;
    const globalUndo = this.root.querySelector<HTMLButtonElement>("[data-global-undo]"); const globalRedo = this.root.querySelector<HTMLButtonElement>("[data-global-redo]");
    if (globalUndo) globalUndo.disabled = !this.history.canUndo() && !this.contentEditor?.canUndo();
    if (globalRedo) globalRedo.disabled = !this.history.canRedo() && !this.contentEditor?.canRedo();
    inspector.hidden = this.mode !== "design" || !editor || !selection || (selection.kind === "step" && !this.guide && !this.checklist && !this.survey); this.root.querySelector<HTMLElement>("[data-content-inspector]")!.hidden = Boolean(editor) || this.mode !== "design" || !this.componentSelection;
    if (!editor || !selection) return; if (selection.kind === "step") this.syncGuideBehavior(); this.setText("[data-composition-label]", selection.label);
    this.root.querySelectorAll<HTMLElement>("[data-step-only]").forEach(group => { if (selection.kind !== "step") group.hidden = true; });
    if (selection.kind === "step") this.root.querySelectorAll<HTMLElement>("[data-step-only]").forEach(group => { group.hidden = group.hasAttribute("data-for") ? !this.isTargetedType() : group.hasAttribute("data-step-summary") ? !this.guide : group.hasAttribute("data-placement-section") ? Boolean(this.guide && getGuideStepPattern(this.guide.steps[this.stepIndex]) === "modal") : false; });
    const stepName = this.root.querySelector<HTMLInputElement>("[data-step-name]")?.closest("label"); if (stepName) stepName.hidden = !this.guide;
    this.root.querySelectorAll<HTMLElement>("[data-inspector]").forEach(group => { group.hidden = group.dataset.inspector !== selection.kind; });
    const step = this.guide?.steps[this.stepIndex]; this.setValue("[data-step-name]", step?.label ?? step?.content.heading ?? "");
    const cell = editor.getSelectedCell(); if (cell) { this.setValue("[data-cell-direction]", cell.direction); this.setValue("[data-cell-size]", cell.sizing.mode); this.setValue("[data-cell-fixed]", String(cell.sizing.mode === "fixed" ? cell.sizing.value : 160)); this.root.querySelector<HTMLElement>("[data-fixed-size]")!.hidden = cell.sizing.mode !== "fixed"; this.setValue("[data-cell-align]", cell.align); this.setValue("[data-cell-gap]", String(cell.gap)); this.setValue("[data-cell-padding]", String(cell.padding.top)); this.setValue("[data-cell-background]", cell.style?.background && /^#[0-9a-f]{6}$/i.test(cell.style.background) ? cell.style.background : "#ffffff"); this.setValue("[data-cell-border]", String(cell.style?.borderWidth ?? 0)); this.setValue("[data-cell-radius]", String(cell.style?.borderRadius ?? 0)); this.setChecked("[data-cell-stack]", Boolean(cell.responsiveStack)); }
    const block = editor.getSelectedBlock(); this.root.querySelectorAll<HTMLElement>("[data-block]").forEach(group => { group.hidden = !block || !group.dataset.block!.split(",").includes(block.type); });
    if (block) { this.setValue("[data-block-align]", block.align ?? "left"); if (block.type === "heading" || block.type === "text") { this.setValue("[data-block-font-size]", String(block.fontSize)); this.setValue("[data-block-line-height]", String(block.lineHeight ?? (block.type === "heading" ? 1.25 : 1.5))); this.setValue("[data-block-weight]", String(block.weight)); this.setValue("[data-block-color]", block.color && /^#[0-9a-f]{6}$/i.test(block.color) ? block.color : "#111827"); } if (block.type === "button") { this.setValue("[data-button-label]", block.label); this.setValue("[data-button-variant]", block.variant); this.setValue("[data-button-action]", block.action.type); this.setValue("[data-button-url]", "url" in block.action ? block.action.url : ""); this.setValue("[data-button-event]", "eventName" in block.action ? block.action.eventName : ""); this.setValue("[data-button-background]", block.background && /^#[0-9a-f]{6}$/i.test(block.background) ? block.background : "#2563eb"); this.setValue("[data-button-color]", block.color && /^#[0-9a-f]{6}$/i.test(block.color) ? block.color : "#ffffff"); this.setValue("[data-button-width]", block.width); this.setValue("[data-button-padding-x]", String(block.paddingX)); this.setValue("[data-button-padding-y]", String(block.paddingY)); this.setValue("[data-button-radius]", String(block.radius)); this.root.querySelector<HTMLElement>("[data-action-url]")!.hidden = block.action.type !== "open_url"; this.root.querySelector<HTMLElement>("[data-action-event]")!.hidden = block.action.type !== "track_event"; } if (block.type === "image") { this.setValue("[data-v2-image-src]", block.src); this.setValue("[data-v2-image-alt]", block.alt); this.setValue("[data-image-fit]", block.fit); this.setValue("[data-image-width]", String(block.width)); this.setValue("[data-image-radius]", String(block.radius)); } if (block.type === "divider") { this.setValue("[data-divider-thickness]", String(block.thickness)); this.setValue("[data-divider-color]", block.color); } if (block.type === "spacer") this.setValue("[data-spacer-size]", String(block.size)); if (block.type === "icon") { this.setValue("[data-icon-name]", block.icon); this.setValue("[data-icon-size]", String(block.size)); this.setValue("[data-icon-color]", block.color ?? "#2563eb"); } }
    if (block?.type === "image") {
      const local = block.src.startsWith("data:"); if (local) this.setValue("[data-v2-image-src]", "");
      this.root.querySelector<HTMLInputElement>("[data-v2-image-src]")!.placeholder = local ? "Added from file; paste a URL to replace" : "https://… (optional)";
      this.setText("[data-choose-image]", block.src ? "Replace image" : "Choose image");
    }
    this.hideChecklistWidgetControls();
    const undo = this.root.querySelector<HTMLButtonElement>("[data-v2-undo]"); if (undo) undo.disabled = !editor.canUndo(); const redo = this.root.querySelector<HTMLButtonElement>("[data-v2-redo]"); if (redo) redo.disabled = !editor.canRedo();
    if (globalUndo) globalUndo.disabled = !editor.canUndo(); if (globalRedo) globalRedo.disabled = !editor.canRedo();
  }

  private syncAiPanel(): void {
    if (!this.root) return; this.syncDock(); const selection = this.compositionSelection;
    this.setText("[data-ai-context]", this.guide ? `Guide · step ${this.stepIndex + 1} of ${this.guide.steps.length}${selection ? ` · ${selection.label}` : ""}` : this.survey ? `Survey · step ${this.stepIndex + 1} of ${this.survey.steps.length}${selection ? ` · ${selection.label}` : ""}` : this.checklist ? `Checklist · ${this.checklistEditor?.getView() ?? "expanded"}${selection ? ` · ${selection.label}` : ""}` : selection ? `Editing ${selection.label} · ${selection.kind}` : "Choose an element or ask about the whole widget.");
    const history = this.root.querySelector<HTMLElement>("[data-ai-history]");
    if (history) {
      const following = history.scrollHeight - history.scrollTop - history.clientHeight < 28;
      const ids = new Set(this.aiMessages.map(message => message.id));
      history.querySelectorAll<HTMLElement>("[data-ai-message-id]").forEach(item => { if (!ids.has(item.dataset.aiMessageId ?? "")) item.remove(); });
      for (const message of this.aiMessages) {
        let item = history.querySelector<HTMLElement>(`[data-ai-message-id="${message.id}"]`);
        if (!item) {
          item = document.createElement("article"); item.dataset.aiMessageId = message.id; item.className = `ai-chat-message ai-chat-message--${message.role}`;
          const label = document.createElement("span"); label.className = "ai-chat-message__role"; label.textContent = message.role === "user" ? "You" : "Geo";
          const text = document.createElement("p"); text.dataset.aiMessageText = ""; item.append(label, text); history.append(item);
        }
        const text = item.querySelector<HTMLElement>("[data-ai-message-text]"); if (text) { if (text.textContent !== message.text) text.textContent = message.text; text.hidden = Boolean(message.progress && !message.progress.finished); }
        this.syncAiProgressItem(item, message);
      }
      if (following) history.scrollTop = history.scrollHeight;
    }
    const proposal = this.root.querySelector<HTMLElement>("[data-ai-proposal]"); if (proposal) { proposal.hidden = !this.aiProposal; if (this.aiProposal && history && history.lastElementChild !== proposal) { history.append(proposal); history.scrollTop = history.scrollHeight; } }
    const proposalActions = this.root.querySelector<HTMLElement>("[data-ai-proposal-actions]"); if (proposalActions) proposalActions.hidden = !this.aiProposal;
    if (!this.aiProposal) return;
    this.setText("[data-ai-summary]", this.aiProposal.value.summary);
    const list = this.root.querySelector<HTMLElement>("[data-ai-operations]"); if (list) { const items = this.aiProposal.value.operations.map((operation, index) => { const item = document.createElement("li"); const stepId = "stepId" in operation ? operation.stepId : undefined; const steps = this.guide?.steps.map(value => ({ id: value.id, label: value.label || value.content.heading })) ?? this.survey?.steps.map(value => ({ id: value.id, label: value.content.heading })) ?? []; const stepIndex = stepId ? steps.findIndex(value => value.id === stepId) : -1; item.textContent = `${operation.type.replace(/_/g, " ")}${stepIndex >= 0 ? ` · ${steps[stepIndex].label || `step ${stepIndex + 1}`}` : ""}${operation.type === "request_guide_target" && this.aiResolvedTargets.has(index) ? " · target selected" : ""}`; return item; }); try { const warnings = this.survey && this.definition ? this.legacySurveyEditor!.applySurveyAiProposal(this.definition as RuntimeWidgetDefinition & { targeting: ExperienceTargeting }, this.aiProposal.value as SurveyAiProposal).warnings : this.checklist ? applyChecklistAiProposal(this.checklist, this.aiProposal.value as ChecklistAiProposal, this.draft?.references ?? { guides: [], segments: [] }).warnings : []; for (const warning of warnings) { const item = document.createElement("li"); item.textContent = `Warning · ${warning}`; items.push(item); } } catch { /* Apply reports any late validation error. */ } list.replaceChildren(...items); }
    const stale = this.aiProposalIsStale();
    const unresolved = this.aiProposal.value.operations.some((operation, index) => operation.type === "request_guide_target" && !this.aiResolvedTargets.has(index));
    const target = this.root.querySelector<HTMLButtonElement>("[data-ai-target]"); if (target) target.hidden = !this.guide || !unresolved;
    const sourceProposal = this.aiProposal.value.operations.some(operation => operation.type === "replace_markup");
    const preview = this.root.querySelector<HTMLButtonElement>("[data-ai-preview]"); if (preview) { preview.hidden = !this.guide && !this.survey && !this.checklist && !sourceProposal; preview.textContent = sourceProposal ? "Preview design" : this.guide ? "Preview Guide" : "Preview"; preview.disabled = stale || unresolved; }
    const apply = this.root.querySelector<HTMLButtonElement>("[data-ai-apply]"); if (apply) { apply.disabled = stale || unresolved; apply.title = stale ? "Draft changed; generate a fresh proposal." : unresolved ? "Select each requested website target first." : "Apply as one undoable change"; }
    if (stale) this.setText("[data-ai-status]", "The draft changed. Discard this proposal and generate a fresh one.");
  }

  private syncAiProgressItem(item: HTMLElement, message: AiChatMessage): void {
    let progress = item.querySelector<HTMLElement>("[data-ai-progress]");
    if (!message.progress) { progress?.remove(); return; }
    const wasOpen = progress?.querySelector("details")?.hasAttribute("open") ?? false;
    if (!progress) { progress = document.createElement("div"); progress.dataset.aiProgress = ""; progress.className = "ai-progress"; item.append(progress); }
    let current = progress.querySelector<HTMLElement>("[data-ai-progress-current]");
    if (!current) { current = document.createElement("div"); current.className = "ai-progress-current"; current.dataset.aiProgressCurrent = ""; current.setAttribute("role", "status"); current.setAttribute("aria-live", "polite"); progress.append(current); }
    const active = message.progress.items.find(stage => stage.status === "active") ?? message.progress.items[message.progress.items.length - 1];
    const currentLabel = active?.label ?? message.progress.current; if (current.textContent !== currentLabel) current.textContent = currentLabel;
    let elapsed = progress.querySelector<HTMLElement>("[data-ai-progress-elapsed]");
    if (!elapsed) { elapsed = document.createElement("span"); elapsed.className = "ai-progress-elapsed"; elapsed.dataset.aiProgressElapsed = ""; elapsed.setAttribute("aria-hidden", "true"); progress.append(elapsed); }
    elapsed.textContent = formatAiElapsed(Date.now() - message.progress.startedAt);
    progress.dataset.status = active?.status ?? "active";
    let details = progress.querySelector<HTMLDetailsElement>("details");
    if (!details) { details = document.createElement("details"); const summary = document.createElement("summary"); summary.textContent = "Step details"; const detail = document.createElement("p"); detail.dataset.aiProgressDetail = ""; details.append(summary, detail); progress.append(details); }
    const detail = details.querySelector<HTMLElement>("[data-ai-progress-detail]")!;
    if (detail.textContent !== (active?.detail ?? "")) detail.textContent = active?.detail ?? "";
    details.open = !message.progress.finished && wasOpen;
  }

  private updateAiProgress(messageId: string, event: EditorAiStreamEvent): void {
    const message = this.aiMessages.find(value => value.id === messageId); if (!message?.progress) return;
    if (event.type === "heartbeat") { this.syncAiElapsed(messageId); return; }
    if (event.type !== "progress") return;
    message.progress.items.forEach(item => { if (item.status === "active") item.status = "complete"; });
    const labels: Record<EditorAiProgressStage, string> = { creating: "Creating your change.", checking: "Checking layout and button actions.", repairing: "Adjusting the change after checks.", rechecking: "Checking the updated change.", ready: "Finalizing your response." };
    const existing = message.progress.items.find(item => item.key === event.stage);
    if (existing) { existing.status = "active"; existing.detail = event.detail; } else message.progress.items.push({ key: event.stage, label: labels[event.stage], detail: event.detail, status: "active" });
    message.progress.current = labels[event.stage]; this.syncAiPanel();
  }

  private syncAiElapsed(messageId: string): void {
    const message = this.aiMessages.find(value => value.id === messageId); const elapsed = this.root?.querySelector<HTMLElement>(`[data-ai-message-id="${messageId}"] [data-ai-progress-elapsed]`);
    if (message?.progress && elapsed) elapsed.textContent = formatAiElapsed(Date.now() - message.progress.startedAt);
  }

  private finishAiProgress(messageId: string, outcome: "proposal" | "response" | "error" | "cancelled", detail: string): void {
    const message = this.aiMessages.find(value => value.id === messageId); if (!message?.progress) return;
    message.progress.items.forEach(item => { if (item.status === "active") item.status = outcome === "error" ? "error" : outcome === "cancelled" ? "cancelled" : "complete"; });
    const label = outcome === "proposal" ? "Proposal ready." : outcome === "response" ? "Response ready." : outcome === "cancelled" ? "Request canceled." : "Request stopped.";
    message.progress.items.push({ key: "complete", label, detail, status: outcome === "error" ? "error" : outcome === "cancelled" ? "cancelled" : "complete" });
    message.progress.current = label; message.progress.finished = true; clearInterval(this.aiProgressTimer); this.aiProgressTimer = 0; this.syncAiPanel();
  }

  private async sendAiPrompt(): Promise<void> {
    const input = this.root?.querySelector<HTMLTextAreaElement>("[data-ai-prompt]"); const prompt = input?.value.trim();
    const builder = this.currentBuilder(), sourceMode = isSourceAuthored(builder);
    if (!prompt || this.aiAbort || !this.bridge || !this.draft || !builder || !this.compositionSelection || (!this.compositionEditor && !sourceMode) || !this.flushContent()) return;
    this.aiRetryPrompt = prompt;
    this.root?.querySelector<HTMLElement>("[data-ai-retry]")?.setAttribute("hidden", "");
    const generation = ++this.aiRequestGeneration; const abort = new AbortController(); this.aiAbort = abort; this.syncDock(); const messageId = `ai_${++this.aiMessageSequence}`;
    const send = this.root?.querySelector<HTMLButtonElement>("[data-ai-send]"); if (send) send.disabled = true;
    const cancel = this.root?.querySelector<HTMLButtonElement>("[data-ai-cancel]"); if (cancel) cancel.hidden = false;
    this.aiMessages.push({ id: `user_${++this.aiMessageSequence}`, role: "user", text: prompt }, { id: messageId, role: "assistant", text: "Preparing your request...", progress: { startedAt: Date.now(), current: "Preparing your request.", finished: false, items: [{ key: "preparing", label: "Preparing your request.", detail: this.dirty || this.saveInFlight ? "Saving the current draft before generation starts." : "Building verified editor context locally.", status: "active" }] } }); if (input) input.value = "";
    this.setText("[data-ai-status]", ""); this.discardAiPreview(); this.aiProposal = null; this.aiResolvedTargets.clear(); this.syncAiPanel();
    clearInterval(this.aiProgressTimer); this.aiProgressTimer = window.setInterval(() => this.syncAiElapsed(messageId), 1_000);
    try {
      if (this.dirty && !await this.persist()) throw new Error("The current draft could not be saved, so generation did not start.");
      if (generation !== this.aiRequestGeneration || abort.signal.aborted) return;
      this.setText("[data-ai-status]", "");
      const document = onsiteDocumentFromBuilder(builder); if (!document) throw new Error("This draft has no recoverable on-site document.");
      const context = this.guide ? guideAiContext({ experience: { id: this.draft.experience.id, name: this.draft.experience.name, builderMode: "onsite" }, revision: this.draft.version.revision, guide: this.guide as RuntimeGuideDefinition & { targeting: ExperienceTargeting }, currentStepId: this.guide.steps[this.stepIndex].id, selection: this.compositionSelection, theme: resolvedTheme(this.themeState()), scope: this.compositionSelection.kind === "step" ? "guide" : "step" }) : this.survey ? this.legacySurveyEditor!.surveyAiContext({ experience: { id: this.draft.experience.id, name: this.draft.experience.name, builderMode: "onsite" }, revision: this.draft.version.revision, definition: this.definition as RuntimeWidgetDefinition & { targeting: ExperienceTargeting }, currentStepId: this.survey.steps[this.stepIndex].id, selection: this.compositionSelection, scope: this.compositionSelection.kind === "step" ? "survey" : "step" }) : this.checklist ? checklistAiContext({ experience: { id: this.draft.experience.id, name: this.draft.experience.name, builderMode: "onsite" }, revision: this.draft.version.revision, checklist: this.checklist, references: this.draft.references ?? { guides: [], segments: [] }, selection: this.compositionSelection, currentView: this.checklistEditor?.getView() ?? "expanded", theme: resolvedTheme(this.themeState()) }) : editorAiContext({ experience: { id: this.draft.experience.id, name: this.draft.experience.name, widgetType: this.draft.experience.widgetType ?? null, builderMode: "onsite" }, selection: this.compositionSelection, document, builder });
      const requestEditGeneration = this.editGeneration, requestSelectionKey = this.aiSelectionKey();
      const response = await this.bridge.chat({ conversationId: this.aiConversationId, prompt, revision: this.draft.version.revision, context }, abort.signal, event => { if (generation === this.aiRequestGeneration && !abort.signal.aborted) this.updateAiProgress(messageId, event); });
      if (generation !== this.aiRequestGeneration) return;
      this.aiConversationId = response.conversationId; this.aiProposal = response.proposal ? { value: response.proposal as EditorAiProposal | SurveyAiProposal | ChecklistAiProposal, revision: response.revision, generation: requestEditGeneration, selectionKey: requestSelectionKey } : null;
      const message = this.aiMessages.find(value => value.id === messageId); if (message) message.text = response.markdown.trim() || (response.proposal ? "Proposal generated." : "Response complete."); this.finishAiProgress(messageId, response.proposal ? "proposal" : "response", response.proposal ? "The validated proposal is ready for Preview or Apply." : "No proposal was needed for this response."); this.setText("[data-ai-status]", ""); this.syncAiPanel();
    } catch (error) {
      if (generation === this.aiRequestGeneration && !abort.signal.aborted) { const message = this.aiMessages.find(value => value.id === messageId); const detail = error instanceof Error ? error.message : "Geo could not complete this request."; if (message) message.text = detail; this.finishAiProgress(messageId, "error", detail); this.root?.querySelector<HTMLElement>("[data-ai-retry]")?.removeAttribute("hidden"); if (error instanceof DraftConflictError) this.saveState = "conflict"; if (error instanceof EditorAiRequestError && error.conversationId) this.aiConversationId = error.conversationId; this.setText("[data-ai-status]", detail); this.showSaveState(); }
    } finally { if (generation === this.aiRequestGeneration) { clearInterval(this.aiProgressTimer); this.aiProgressTimer = 0; this.aiAbort = null; this.syncDock(); if (send) send.disabled = false; if (cancel) cancel.hidden = true; } }
  }

  private cancelAiRequest(): void { if (!this.aiAbort) return; this.aiAbort.abort(); this.aiAbort = null; this.syncDock(); this.aiRequestGeneration++; clearInterval(this.aiProgressTimer); this.aiProgressTimer = 0; const pending = [...this.aiMessages].reverse().find(message => message.progress && !message.progress.finished); if (pending) { pending.text = "Request canceled."; this.finishAiProgress(pending.id, "cancelled", "No proposal from this request can be applied."); } this.setText("[data-ai-status]", "Request canceled."); const send = this.root?.querySelector<HTMLButtonElement>("[data-ai-send]"); if (send) send.disabled = false; const cancel = this.root?.querySelector<HTMLButtonElement>("[data-ai-cancel]"); if (cancel) cancel.hidden = true; }

  private applyAiProposal(): void {
    if (!this.aiProposal || !this.draft || this.aiProposalIsStale()) { this.syncAiPanel(); return; }
    if (this.checklist) { try { const before = cloneOnsite(this.checklistAiPreviewOriginal ?? this.checklist), candidate = this.checklistAiPreviewCandidate ?? applyChecklistAiProposal(before, this.aiProposal.value as ChecklistAiProposal, this.draft.references ?? { guides: [], segments: [] }).definition;  this.setChecklistDefinition(cloneOnsite(candidate)); this.checklistAiPreviewOriginal = null; this.checklistAiPreviewCandidate = null; this.aiPreviewReturnMode = null; this.aiProposal = null; this.finishAiApply(); this.setText("[data-ai-status]", "Applied. Undo restores the complete Checklist in one step."); this.syncAiPanel(); } catch (error) { this.setText("[data-ai-status]", error instanceof Error ? error.message : "The Checklist proposal is invalid."); } return; }
    if (this.survey) {
      try { const before = cloneOnsite(this.surveyAiPreviewOriginal ?? this.definition as RuntimeWidgetDefinition & { targeting: ExperienceTargeting }); const candidate = this.surveyAiPreviewCandidate ?? this.legacySurveyEditor!.applySurveyAiProposal(before, this.aiProposal.value as SurveyAiProposal).definition;  this.setSurveyDefinition(cloneOnsite(candidate)); this.surveyAiPreviewOriginal = null; this.surveyAiPreviewCandidate = null; this.aiPreviewReturnMode = null; this.aiProposal = null; this.finishAiApply(); this.refreshStepBar(); this.setText("[data-ai-status]", "Applied. Undo restores the complete Survey in one step."); this.syncAiPanel(); } catch (error) { this.setText("[data-ai-status]", error instanceof Error ? error.message : "The Survey proposal is invalid."); } return;
    }
    if (!this.guide) {
      if (this.aiProposal.value.operations.some(operation => operation.type === "replace_markup")) { try { const before = cloneOnsite(this.widgetAiPreviewOriginal ?? this.definition as RuntimeWidgetDefinition & { targeting: ExperienceTargeting }), candidate = this.widgetAiPreviewCandidate ?? this.applyWidgetSourceProposal(before);  this.definition = cloneOnsite(candidate); this.widgetAiPreviewOriginal = null; this.widgetAiPreviewCandidate = null; this.aiPreviewReturnMode = null; this.aiProposal = null; this.finishAiApply(); this.setText("[data-ai-status]", "Applied. You can continue editing this design directly. Undo restores the entire proposal."); this.syncAiPanel(); } catch (error) { this.setText("[data-ai-status]", error instanceof Error ? error.message : "The source proposal is invalid."); } return; }
      if (this.compositionEditor) {
        if (this.compositionEditor.applyAiProposal(this.aiProposal.value as EditorAiProposal)) { this.aiProposal = null; this.setText("[data-ai-status]", "Applied. Use Undo to revert the entire proposal."); this.syncAiPanel(); }
        return;
      }
      try {
        const candidate = cloneOnsite(this.definition as RuntimeWidgetDefinition & { targeting: ExperienceTargeting });
        const document = onsiteDocumentFromBuilder(candidate.builder); if (!candidate.builder || !document) throw new Error("The current design is unavailable. Reopen Design mode and try again.");
        const next = applyEditorAiProposal(document, this.aiProposal.value as EditorAiProposal);
        const compiled = applyOnsiteDocument(candidate.builder, next, this.draft.experience.widgetType ?? "modal");
        candidate.content = compiled.content; this.definition = candidate; this.aiProposal = null;
        this.finishAiApply(); this.setText("[data-ai-status]", "Applied. Use Undo to revert the entire proposal."); this.syncAiPanel();
      } catch (error) { this.setText("[data-ai-status]", error instanceof Error ? error.message : "The proposal could not be applied."); }
      return;
    }
    try {
      const before = cloneOnsite(this.aiPreviewOriginal ?? this.guide as RuntimeGuideDefinition & { targeting: ExperienceTargeting });
      const candidate = this.aiPreviewCandidate ?? applyGuideAiProposal(before, this.aiProposal.value as EditorAiProposal, this.aiResolvedTargets).guide;

      this.setGuideDefinition(cloneOnsite(candidate)); this.aiPreviewOriginal = null; this.aiPreviewCandidate = null; this.aiPreviewReturnMode = null; this.aiProposal = null; this.aiResolvedTargets.clear();
      this.finishAiApply(); this.refreshStepBar(); this.setText("[data-ai-status]", "Applied. Undo restores the complete Guide in one step."); this.syncAiPanel();
    } catch (error) { this.setText("[data-ai-status]", error instanceof Error ? error.message : "The Guide proposal is invalid."); }
  }

  private resolveAiGuideTarget(): void {
    if (!this.aiProposal || !this.guide) return; this.discardAiPreview();
    const operationIndex = this.aiProposal.value.operations.findIndex((operation, index) => operation.type === "request_guide_target" && !this.aiResolvedTargets.has(index));
    const operation = this.aiProposal.value.operations[operationIndex]; if (!operation || operation.type !== "request_guide_target") return;
    const index = this.guide.steps.findIndex(step => step.id === operation.stepId); if (index < 0 || !this.flushContent()) return;
    this.dock?.show(null);
    this.stepIndex = index; const generation = ++this.selectionGeneration; this.picker.cancel(); this.compositionEditor?.destroy(); this.compositionEditor = null; this.compositionSelection = null; this.preview.destroy(); this.previewRendered = false;
    this.setText("[data-ai-status]", `Select the website element for this step's ${operation.targetKind === "position" ? "position" : "advance trigger"}. Escape cancels.`);
    void this.picker.pick().then(target => {
      if (generation !== this.selectionGeneration) return;
      if (!target) { this.renderPreview(); this.syncPanel(); return; }
      this.aiResolvedTargets.set(operationIndex, { ...target, targetContext: { pagePath: currentPagePath() } }); this.renderPreview(); this.syncPanel(); this.syncAiPanel();
      this.dock?.show("geo");
    });
  }

  private previewAiGuideProposal(): void {
    if (!this.aiProposal || !this.guide || !this.draft || this.aiProposal.revision !== this.draft.version.revision || this.aiProposal.generation !== this.editGeneration) return;
    try {
      this.discardAiPreview(); this.aiPreviewLocation = { index: this.stepIndex, selection: this.compositionSelection }; const original = cloneOnsite(this.guide as RuntimeGuideDefinition & { targeting: ExperienceTargeting }); this.aiPreviewReturnMode = this.mode;
      const result = applyGuideAiProposal(original, this.aiProposal.value as EditorAiProposal, this.aiResolvedTargets); this.aiPreviewOriginal = original; this.aiPreviewCandidate = cloneOnsite(result.guide);
      this.setGuideDefinition(cloneOnsite(result.guide)); this.stepIndex = 0; this.refreshStepBar(); this.startGuidePreview(); this.setText("[data-ai-status]", "Previewing the complete proposed Guide. Apply or Discard to finish.");
    } catch (error) { this.setText("[data-ai-status]", error instanceof Error ? error.message : "The Guide proposal is invalid."); }
  }

  private discardAiPreview(): void {
    if (this.widgetAiPreviewOriginal) { const returnMode = this.aiPreviewReturnMode; this.definition = this.widgetAiPreviewOriginal; this.widgetAiPreviewOriginal = null; this.widgetAiPreviewCandidate = null; this.aiPreviewReturnMode = null; if (returnMode && returnMode !== this.mode) this.setMode(returnMode); else if (this.mode !== "navigate") this.renderPreview(); return; }
    if (this.checklistAiPreviewOriginal) { const returnMode = this.aiPreviewReturnMode; this.setChecklistDefinition(this.checklistAiPreviewOriginal); this.checklistAiPreviewOriginal = null; this.checklistAiPreviewCandidate = null; this.aiPreviewReturnMode = null; if (returnMode && returnMode !== this.mode) this.setMode(returnMode); else if (this.mode !== "navigate") this.renderPreview(); return; }
    if (this.surveyAiPreviewOriginal) { const returnMode = this.aiPreviewReturnMode; this.setSurveyDefinition(this.surveyAiPreviewOriginal); this.surveyAiPreviewOriginal = null; this.surveyAiPreviewCandidate = null; this.aiPreviewReturnMode = null; this.stepIndex = clampStep(this.stepIndex, this.survey!.steps.length); this.refreshStepBar(); if (returnMode && returnMode !== this.mode) this.setMode(returnMode); else if (this.mode !== "navigate") this.renderPreview(); return; }
    if (!this.aiPreviewOriginal) return; const returnMode = this.aiPreviewReturnMode; this.setGuideDefinition(this.aiPreviewOriginal); this.aiPreviewOriginal = null; this.aiPreviewCandidate = null; this.aiPreviewReturnMode = null; this.stepIndex = clampStep(this.stepIndex, this.guide!.steps.length); this.refreshStepBar(); if (returnMode && returnMode !== this.mode) this.setMode(returnMode); else if (this.mode !== "navigate") this.renderPreview();
  }

  private discardAiProposal(): void { this.discardAiPreview(); this.aiProposal = null; this.aiResolvedTargets.clear(); this.setText("[data-ai-status]", "Proposal discarded. No draft changes were made."); this.syncAiPanel(); }

  private setGuideDefinition(value: RuntimeGuideDefinition & { targeting: ExperienceTargeting }): void { this.guide = value; this.definition = value; }

  private setSurveyDefinition(value: RuntimeWidgetDefinition & { targeting: ExperienceTargeting }): void { this.definition = value; this.survey = value.survey ?? null; if (this.survey) this.surveyEditor?.setDefinition(this.survey); }

  private setChecklistDefinition(value: EditorChecklistDefinition): void { this.checklist = value; this.definition = checklistEditorAdapter(value); this.checklistEditor?.setDefinition(value); }

  private applyWidgetSourceProposal(source: RuntimeWidgetDefinition & { targeting: ExperienceTargeting }): RuntimeWidgetDefinition & { targeting: ExperienceTargeting } {
    if (!this.aiProposal || !this.draft || this.guide || this.survey || this.checklist) throw new Error("Source proposal target is unavailable.");
    const operations = this.aiProposal.value.operations, operation = operations[0] as ReplaceMarkupOperation | undefined;
    if (operations.length !== 1 || operation?.type !== "replace_markup" || operation.stepId) throw new Error("A widget source replacement must be one atomic widget-scoped operation.");
    const candidate = cloneOnsite(source); if (!candidate.builder) throw new Error("Widget has no builder source.");
    if (operation.widthPx !== undefined) {
      if (this.draft.experience.widgetType !== "modal") throw new Error("Only modal source replacements can change the outer width.");
      candidate.design.size = { width: { mode: "fixed", value: operation.widthPx }, height: candidate.design.size?.height ?? { mode: "auto" } };
    }
    applySourceMarkup(candidate.builder, candidate.content, operation, { widgetType: this.draft.experience.widgetType ?? "modal", guide: false }); return candidate;
  }

  private previewAiWidgetSourceProposal(): void {
    if (!this.aiProposal || !this.draft || !this.definition || this.aiProposalIsStale()) return;
    try { this.discardAiPreview(); this.aiPreviewLocation = { index: this.stepIndex, selection: this.compositionSelection }; const original = cloneOnsite(this.definition as RuntimeWidgetDefinition & { targeting: ExperienceTargeting }), candidate = this.applyWidgetSourceProposal(original); this.aiPreviewReturnMode = this.mode; this.widgetAiPreviewOriginal = original; this.widgetAiPreviewCandidate = cloneOnsite(candidate); this.definition = cloneOnsite(candidate); this.setMode("preview"); this.setText("[data-ai-status]", "Previewing the complete source-authored design. Apply or Discard to finish."); }
    catch (error) { this.setText("[data-ai-status]", error instanceof Error ? error.message : "The source proposal is invalid."); }
  }

  private previewAiChecklistProposal(): void { if (!this.aiProposal || !this.checklist || !this.draft || this.aiProposalIsStale()) return; try { this.discardAiPreview(); this.aiPreviewLocation = { index: this.stepIndex, selection: this.compositionSelection }; const original = cloneOnsite(this.checklist), result = applyChecklistAiProposal(original, this.aiProposal.value as ChecklistAiProposal, this.draft.references ?? { guides: [], segments: [] }); this.aiPreviewReturnMode = this.mode; this.checklistAiPreviewOriginal = original; this.checklistAiPreviewCandidate = cloneOnsite(result.definition); this.setChecklistDefinition(cloneOnsite(result.definition)); this.setMode("preview"); this.setText("[data-ai-status]", `Previewing the complete proposed Checklist.${result.warnings.length ? ` ${result.warnings.join(" ")}` : ""} Apply or Discard to finish.`); } catch (error) { this.setText("[data-ai-status]", error instanceof Error ? error.message : "The Checklist proposal is invalid."); } }

  private aiSelectionKey(): string { return JSON.stringify({ selection: this.compositionSelection, checklistView: this.checklistEditor?.getView() }); }
  private aiProposalIsStale(): boolean { return !this.aiProposal || this.aiProposal.revision !== this.draft?.version.revision || this.aiProposal.generation !== this.editGeneration || !this.aiPreviewOriginal && !this.surveyAiPreviewOriginal && !this.checklistAiPreviewOriginal && !this.widgetAiPreviewOriginal && this.aiProposal.selectionKey !== this.aiSelectionKey(); }

  private previewAiSurveyProposal(): void {
    if (!this.aiProposal || !this.survey || !this.draft || this.aiProposal.revision !== this.draft.version.revision || this.aiProposal.generation !== this.editGeneration) return;
    try { this.discardAiPreview(); this.aiPreviewLocation = { index: this.stepIndex, selection: this.compositionSelection }; const original = cloneOnsite(this.definition as RuntimeWidgetDefinition & { targeting: ExperienceTargeting }), result = this.legacySurveyEditor!.applySurveyAiProposal(original, this.aiProposal.value as SurveyAiProposal); this.aiPreviewReturnMode = this.mode; this.surveyAiPreviewOriginal = original; this.surveyAiPreviewCandidate = cloneOnsite(result.definition); this.setSurveyDefinition(cloneOnsite(result.definition)); this.stepIndex = 0; this.refreshStepBar(); this.setMode("preview"); this.setText("[data-ai-status]", `Previewing the complete proposed Survey.${result.warnings.length ? ` ${result.warnings.join(" ")}` : ""} Apply or Discard to finish.`); }
    catch (error) { this.setText("[data-ai-status]", error instanceof Error ? error.message : "The Survey proposal is invalid."); }
  }

  private recordHistory(): void {
    if (this.restoringHistory || !this.definition || this.compositionEditor?.isComposing() || this.widgetAiPreviewOriginal || this.aiPreviewOriginal || this.surveyAiPreviewOriginal || this.checklistAiPreviewOriginal) return;
    this.history.record({ definition: cloneOnsite(this.checklist ?? this.definition), selection: this.compositionSelection, stepIndex: this.stepIndex }, this.historyTyping);
  }

  private finishAiApply(): void {
    const location = this.aiPreviewLocation;
    this.preferredSelection = location?.selection ?? this.compositionSelection;
    if (location) this.stepIndex = location.index;
    this.aiPreviewLocation = null;
    this.contentEditor?.destroy(); this.contentEditor = null;
    this.compositionEditor?.destroy(); this.compositionEditor = null;
    this.mode = "design"; this.guidePreviewComplete = false;
    this.changed(true, true);
  }

  private globalUndo(): void {
    if (!this.flushContent()) return;
    this.recordHistory(); const value = this.history.undo();
    if (value) this.restoreHistory(value); else this.contentEditor?.undo();
  }

  private globalRedo(): void {
    if (!this.flushContent()) return;
    const value = this.history.redo();
    if (value) this.restoreHistory(value); else this.contentEditor?.redo();
  }

  private restoreHistory(entry: { definition: EditorDefinition | EditorChecklistDefinition; selection: CompositionSelection | null; stepIndex: number }): void {
    const value = entry.definition;
    this.restoringHistory = true;
    try {
      if (this.compositionEditor && !this.checklist && entry.stepIndex === this.stepIndex) {
        const current = cloneOnsite(this.definition!), target = cloneOnsite(value) as EditorDefinition;
        const owner = (definition: EditorDefinition) => "steps" in definition ? definition.steps[this.stepIndex] : definition.survey ? definition.survey.steps[this.stepIndex] : definition;
        const a = owner(current), b = owner(target);
        if (a?.builder && b?.builder) {
          const builder = b.builder, content = b.content;
          a.builder = b.builder; a.content = b.content;
          if (JSON.stringify(current) === JSON.stringify(target)) {
            this.compositionEditor.restoreBuilder(builder, content); this.compositionEditor.restoreSelection(entry.selection ?? { kind: "step", label: "Step" }); this.changed(false, true); return;
          }
        }
      }
      this.preferredSelection = entry.selection; this.stepIndex = entry.stepIndex;
      this.compositionEditor?.destroy(); this.compositionEditor = null;
      this.contentEditor?.destroy(); this.contentEditor = null;
      if (this.checklist) this.setChecklistDefinition(value as EditorChecklistDefinition);
      else if (this.guide) this.setGuideDefinition(value as RuntimeGuideDefinition & { targeting: ExperienceTargeting });
      else if (this.survey) this.setSurveyDefinition(value as RuntimeWidgetDefinition & { targeting: ExperienceTargeting });
      else this.definition = value as EditorDefinition;
      this.stepIndex = clampStep(this.stepIndex, this.guide?.steps.length ?? this.survey?.steps.length ?? 1);
      this.changed(true, true); this.refreshStepBar();
    } finally { this.restoringHistory = false; }
  }

  private syncDock(): void {
    const root = this.root;
    if (!root) return;
    const preview = this.mode === "preview";
    const frame = root.querySelector<HTMLElement>("[data-editor-dock]");
    this.dock?.setMode(this.mode);
    root.querySelectorAll<HTMLElement>("[data-design-controls],[data-session-actions]").forEach(group => group.hidden = preview);
    root.querySelector("[data-preview-dock]")?.toggleAttribute("hidden", !preview);
    root.querySelector("[data-preview-geo]")?.toggleAttribute("hidden", !this.aiPreviewReturnMode);
    frame?.toggleAttribute("data-geo-thinking", Boolean(this.aiAbort));
    root.querySelector("[data-geo]")?.toggleAttribute("data-proposal-ready", Boolean(this.aiProposal));
    if (this.checklist) {
      const tools = root.querySelector("[data-checklist-tools]");
      const target = root.querySelector(preview ? "[data-preview-checklist]" : "[data-checklist-settings]");
      if (tools && target && tools.parentElement !== target) target.append(tools);
    }
    root.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach(button => {
      const active = button.dataset.mode === this.mode;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    const steps = this.guide?.steps ?? this.survey?.steps;
    root.querySelectorAll<HTMLButtonElement>("[data-dock-step]").forEach(button => {
      const index = this.stepIndex + Number(button.dataset.dockStep);
      button.disabled = !steps || index < 0 || index >= steps.length;
    });
    const targetButton = root.querySelector<HTMLButtonElement>("[data-mode=target]");
    if (targetButton) targetButton.hidden = !this.isTargetedType() && this.mode !== "target";
    this.showSaveState();
  }

  private syncPanel(): void {
    if (!this.root || !this.definition || !this.draft) return;
    this.syncGuideBehavior();
    this.syncDock();
    const behavior = this.currentBehavior();
    const widgetType = this.draft.experience.widgetType;
    const guidePattern = this.guide ? getGuideStepPattern(this.guide.steps[this.stepIndex]) : null;
    const activeGroups = new Set<string>(guidePattern === "anchored_card" ? ["target", "anchored", "backdrop"] : !this.guide && widgetType === "anchored_card" ? ["target", "anchored", "backdrop"] : guidePattern === "modal" ? [] : widgetType === "hotspot" ? ["target", "anchored", "hotspot"] : widgetType === "toast" ? ["toast"] : widgetType === "modal" || widgetType === "survey" ? ["modal", "backdrop"] : widgetType === "slideout" ? ["slideout", "backdrop"] : widgetType === "banner" ? ["banner"] : ["cursor"]);
    this.root.querySelectorAll<HTMLElement>("[data-for]").forEach(group => { group.hidden = !activeGroups.has(group.dataset.for!); });
    this.root.querySelectorAll<HTMLElement>("[data-step-only]").forEach(group => { group.hidden = this.mode !== "design" && (this.mode !== "target" || group.dataset.for !== "target" || !activeGroups.has("target")); });
    const placementSection = this.root.querySelector<HTMLElement>("[data-placement-section]"); if (placementSection) placementSection.hidden = this.mode !== "design" || Boolean(this.guide && guidePattern === "modal");
    const closeButtonSection = this.root.querySelector<HTMLElement>("[data-close-button-section]");
    if (closeButtonSection) closeButtonSection.hidden = Boolean(this.guide || !widgetType || !behavior.dismissible || (this.mode !== "design" && this.mode !== "preview"));
    const closeButtonLabel = this.root.querySelector<HTMLElement>("[data-show-close-button]")?.closest("label");
    if (closeButtonLabel) closeButtonLabel.hidden = widgetType === "cursor_follow";
    this.root.querySelector<HTMLElement>("[data-step-summary]")!.hidden = !this.guide;
    this.root.querySelectorAll<HTMLButtonElement>("[data-placement]").forEach(button => button.classList.toggle("active", button.dataset.placement === (behavior.placement ?? "auto")));

    const layer = this.currentLayer();
    const layerMode = layer?.mode ?? "always_on_top";
    this.setValue("[data-layer-mode]", layerMode);
    const relative = this.root.querySelector<HTMLElement>("[data-layer-relative]"); if (relative) relative.hidden = layer?.mode !== "relative";
    const custom = this.root.querySelector<HTMLElement>("[data-layer-custom]"); if (custom) custom.hidden = layer?.mode !== "custom";
    this.setText("[data-layer-description]", layerMode === "auto" ? "Respect the application's UI layers." : layerMode === "relative" ? "Place this experience around a selected page element." : layerMode === "custom" ? "Use an advanced numeric layer." : layer ? "Keep this experience above normal application UI." : "Legacy compatibility: keep this experience above normal application UI.");
    if (layer?.mode === "relative") { this.setText("[data-layer-target]", layer.target.label ?? layer.target.primarySelector); this.setValue("[data-layer-relation]", layer.relation); }
    if (layer?.mode === "custom") this.setValue("[data-layer-z-index]", String(layer.zIndex));

    this.setValue("[data-alignment]", behavior.alignment ?? "center");
    this.setValue("[data-offset]", String(behavior.offset ?? 8));
    this.setValue("[data-toast-position]", behavior.toastPosition ?? "bottom-right");
    this.setValue("[data-auto-dismiss]", behavior.autoDismissMs ? String(behavior.autoDismissMs) : "");
    this.setValue("[data-modal-layout]", behavior.modalLayout ?? "center");
    this.setChecked("[data-backdrop]", behavior.backdrop ?? widgetType === "modal");
    this.setValue("[data-backdrop-opacity]", String(behavior.backdropOpacity ?? 0.45));
    this.setChecked("[data-close-backdrop]", behavior.closeOnBackdrop ?? false);
    this.setChecked("[data-show-close-button]", behavior.showCloseButton !== false);
    this.setValue("[data-slideout-position]", behavior.slideoutPosition ?? "bottom-right");
    this.setValue("[data-banner-display-mode]", behavior.bannerDisplayMode ?? "overlay");
    this.setValue("[data-banner-position]", behavior.bannerPosition ?? "top");
    this.setValue("[data-cursor-x]", String(behavior.cursorOffset?.x ?? 16));
    this.setValue("[data-cursor-y]", String(behavior.cursorOffset?.y ?? 16));
    this.setValue("[data-hotspot-style]", behavior.hotspotStyle ?? "pulse");
    this.setValue("[data-hotspot-color]", behavior.hotspotColor ?? this.definition.design.theme.primary);

    if (this.guide) {
      const step = this.guide.steps[this.stepIndex];
      this.setText("[data-step-label]", `Step ${this.stepIndex + 1} of ${this.guide.steps.length}`);
      this.setText("[data-advance]", formatAdvance(step.advance));
      this.setText("[data-dismissible]", (step.behavior.dismissible ?? true) ? "Yes" : "No");
    }
    if (this.survey) this.setText("[data-step-label]", `Step ${this.stepIndex + 1} of ${this.survey.steps.length}`);
    this.renderConfigured(this.definition.targeting);
    this.updateDiagnostics();
    this.syncContentInspector();
    this.syncCompositionInspector();
    this.syncThemeInspector();
    this.hideChecklistWidgetControls();
    this.setText("[data-mode-hint]", this.mode === "design" && this.draft.experience.widgetType === "cursor_follow" ? "Stationary authoring view · Preview tests cursor-follow movement" : this.mode === "design" && this.isTargetedType() && !this.currentTarget() ? "Select a page target in Target mode before editing this anchored card" : this.mode === "design" ? "Click a component to select · Double-click text to edit" : this.mode === "target" ? this.isTargetedType() ? "Select an element · Hold Shift to interact temporarily" : "This experience does not need a page target" : this.mode === "navigate" ? "Customer app interaction is enabled" : "End-user preview · analytics and actions are disabled");
  }

  private hideChecklistWidgetControls():void {
    if(!this.checklist||!this.root)return;
    this.root.querySelectorAll<HTMLElement>('[data-step-only],[data-edge]').forEach(node=>node.hidden=true);
    const target=this.root.querySelector<HTMLButtonElement>('[data-mode=target]');if(target){target.hidden=true;target.disabled=true;}
    this.setText('[data-preview-limit]',"Simulated Checklist progress only. No visitor records, Guide launches, navigation or production analytics are sent. Website JavaScript may still have side effects.");
  }

  private renderConfigured(targeting: ExperienceTargeting): void {
    const items: Array<[string, string]> = [];
    items.push(["Trigger", targeting.trigger.type === "custom_event" ? `Custom event · ${targeting.trigger.eventName}` : "Page load"]);
    items.push(["Page", formatPageRules(targeting.pageRules)]);
    items.push(["Frequency", formatFrequency(targeting.frequency)]);
    items.push(["Priority", String(targeting.priority)]);
    items.push(["Interrupt", targeting.interruptPolicy === "interrupt" ? "Interrupt" : "Wait"]);
    if (this.guide) items.push(["Advance", formatAdvance(this.guide.steps[this.stepIndex].advance)]);
    const configured = this.root?.querySelector<HTMLElement>("[data-configured]");
    if (configured) configured.innerHTML = items.map(([label, value]) => `<dt>${escapeText(label)}</dt><dd>${escapeText(value)}</dd>`).join("");
  }

  private updateDiagnostics(): void {
    if (!this.root) return;
    const target = this.currentTarget();
    const targeted = this.isTargetedType();
    const targetStatus = targeted ? this.targetStatus(target) : "unconfigured";
    const found = targetStatus === "found";
    this.setText("[data-current-path]", this.currentPath || currentPagePath());
    this.setText("[data-preview-status]", `${this.previewRendered ? "✓" : "○"} Preview ${this.previewRendered ? "rendered" : this.mode === "navigate" ? "paused for navigation" : "waiting"}`);
    const previewStatus = this.root.querySelector<HTMLElement>("[data-preview-status]");
    previewStatus?.classList.toggle("status-ok", this.previewRendered);
    const liveTarget = this.root.querySelector<HTMLElement>("[data-live-target]");
    if (liveTarget) {
      liveTarget.hidden = !targeted;
      liveTarget.textContent = targetStatus === "found" ? "✓ Found on current page" : targetStatus === "off-page" ? "○ Configured on another page" : targetStatus === "missing" ? "⚠ Expected on current page but not found" : "○ Not configured";
      liveTarget.className = found ? "status-ok" : targetStatus === "missing" ? "status-error" : "muted";
    }
    this.setText("[data-target-label]", target?.label || target?.primarySelector || "Not selected");
    this.setText("[data-reliability]", target ? `${reliabilityIcon(target.reliability)} ${capitalize(target.reliability)} selector` : "○ No selector configured");
    const reliability = this.root.querySelector<HTMLElement>("[data-reliability]");
    if (reliability) reliability.dataset.level = target?.reliability ?? "none";
    const missing = this.root.querySelector<HTMLElement>("[data-missing-selector]");
    if (missing) {
      missing.hidden = targetStatus !== "missing";
      const code = missing.querySelector("code"); if (code) code.textContent = target?.primarySelector ?? "";
    }
    if (this.guide) this.root.querySelectorAll<HTMLButtonElement>("[data-step]").forEach((button, index) => {
      const guideStep = this.guide!.steps[index];
      if (!guideStep) { button.remove(); return; }
      const stepTarget = guideStep.target;
      const state = index === this.stepIndex ? "current" : guideStepRequiresTarget(guideStep) ? this.targetStatus(stepTarget) : "found";
      button.dataset.stepStatus = state;
      const icon = button.querySelector("[data-step-icon]"); if (icon) icon.textContent = state === "current" ? "●" : state === "found" ? "✓" : state === "missing" ? "⚠" : "○";
      button.classList.toggle("active", index === this.stepIndex);
    });
    else if (this.survey) this.root.querySelectorAll<HTMLButtonElement>("[data-step]").forEach((button, index) => {
      button.dataset.stepStatus = index === this.stepIndex ? "current" : "found";
      button.classList.toggle("active", index === this.stepIndex);
      const icon = button.querySelector("[data-step-icon]"); if (icon) icon.textContent = index === this.stepIndex ? "●" : "✓";
    });
  }

  private configureDiagnostics(): void {
    this.mutationObserver?.disconnect(); this.mutationObserver = null;
    if (this.mode !== "target" || typeof MutationObserver === "undefined") return;
    this.mutationObserver = new MutationObserver(() => this.scheduleTargetRefresh());
    this.mutationObserver.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["id", "class", "data-testid", "hidden"] });
  }

  private scheduleTargetRefresh(): void {
    clearTimeout(this.targetRefreshTimer);
    this.targetRefreshTimer = window.setTimeout(() => this.updateDiagnostics(), 80);
  }

  private onRouteChange(): void {
    const previous = this.currentPath;
    const next = currentPagePath();
    if (next === previous) return;
    this.currentPath = next;
    const notice = this.root?.querySelector<HTMLElement>("[data-route-notice]");
    if (notice) notice.hidden = false;
    this.setText("[data-route-change]", `${previous} → ${next}`);
    this.updateDiagnostics();
    if (this.mode === "preview") {
      if (this.matchesPreviewRoute(next)) { this.advanceGuidePreview(1); return; }
      this.guidePreviewEntryPath = next;
    }
    this.updateContinuation();
    if (this.mode !== "navigate" && !this.guidePreviewComplete) { this.renderPreview(); if (this.mode === "target") this.startPicker(); }
  }

  private matchesPreviewRoute(path: string): boolean {
    const advance = this.guide?.steps[this.stepIndex]?.advance;
    return !this.guidePreviewComplete && !this.guidePreviewClickPending && path !== this.guidePreviewEntryPath && advance?.type === "route" && matchesGuideRoute(path, advance.pageRules);
  }

  private currentTarget(): ExperienceTarget | undefined {
    if (!this.definition) return undefined;
    if (this.guide) { const step = this.guide.steps[this.stepIndex]; return step && guideStepRequiresTarget(step) ? step.target : undefined; }
    return (this.definition as RuntimeWidgetDefinition).target;
  }

  private targetStatus(target?: ExperienceTarget): TargetStatus {
    if (!target) return "unconfigured";
    if (!matchesGuideTargetPage(target, this.currentPath || currentPagePath())) return "off-page";
    return findTarget(target) ? "found" : "missing";
  }

  private currentBehavior(): ExperienceBehavior {
    if (!this.definition) return { dismissible: true };
    return (this.guide ? this.guide.steps[this.stepIndex].behavior : (this.definition as RuntimeWidgetDefinition).behavior) as ExperienceBehavior;
  }

  private currentLayer(): ExperienceLayer | undefined {
    if (!this.definition) return undefined;
    if (this.guide) return this.guide.steps[this.stepIndex].behavior.layer ?? this.guide.behavior?.layer;
    const widget = this.definition as RuntimeWidgetDefinition;
    return this.survey ? this.survey.steps[this.stepIndex].behavior?.layer ?? widget.behavior.layer : widget.behavior.layer;
  }

  private setLayer(layer: ExperienceLayer): void {
    if (!this.definition) return;
    if (this.guide) this.guide.steps[this.stepIndex].behavior.layer = layer;
    else if (this.survey) { const step = this.survey.steps[this.stepIndex]; step.behavior = { ...step.behavior, layer }; }
    else (this.definition as RuntimeWidgetDefinition).behavior.layer = layer;
  }

  private setTarget(target: ExperienceTarget): void {
    if (!this.definition) return;
    const contextualTarget: ExperienceTarget = { ...target, targetContext: { pagePath: currentPagePath() } };
    if (this.guide) { const step = this.guide.steps[this.stepIndex]; if (!guideStepRequiresTarget(step)) return; step.target = contextualTarget; }
    else (this.definition as RuntimeWidgetDefinition).target = contextualTarget;
  }

  private updateContinuation(): void {
    if (!this.session || !this.draft || this.saveState === "expired") return;
    const destination = this.guidePreviewDestination;
    const returnMode = this.mode === "preview" ? this.previewReturnMode : this.mode;
    const starting = destination && this.guide && {
      versionId: this.draft.version.id, entryPath: destination.pathname + destination.search + destination.hash,
      completed: false, starting: true, returnMode,
    };
    storeEditorContinuation({
      session: this.session,
      editorState: {
        experienceId: this.draft.experience.id,
        selectedStepId: this.guide?.steps[starting ? 0 : this.stepIndex]?.id ?? this.survey?.steps[this.stepIndex]?.id,
        mode: starting ? "preview" : this.mode,
        ...(this.guideLaunchPath ? { guideLaunchPath: this.guideLaunchPath } : {}),
        ...(starting ? { guidePreview: starting } : this.mode === "preview" && this.guide && !this.aiPreviewOriginal ? {
          guidePreview: { versionId: this.draft.version.id, entryPath: this.guidePreviewEntryPath, completed: this.guidePreviewComplete, returnMode, ...(this.guidePreviewClickPending ? { clickPending: true } : {}) },
        } : {}),
      },
    });
  }

  private isTargetedType(): boolean {
    const type = this.draft?.experience.widgetType;
    return this.guide ? guideStepRequiresTarget(this.guide.steps[this.stepIndex]) : type === "anchored_card" || type === "hotspot";
  }

  private protectPreviewSubmission = (event: Event): void => {
    if (this.mode !== "preview") return;
    event.preventDefault();
    this.setText("[data-trigger-status]", "Form submission is disabled in preview. Use Next to continue safely.");
  };

  private protectPreviewNavigation = (event: MouseEvent): void => {
    if (this.mode !== "preview") return;
    const link = event.composedPath().find(node => node instanceof HTMLAnchorElement) as HTMLAnchorElement | undefined;
    if (!link) return;
    try {
      const url = new URL(link.href, location.href);
      if (url.origin !== location.origin || !["http:", "https:"].includes(url.protocol) || link.target === "_blank" || link.hasAttribute("download")) {
        event.preventDefault();
        this.setText("[data-trigger-status]", "External navigation is disabled in preview. Use Next to continue safely.");
      }
    } catch { event.preventDefault(); }
  };

  private setText(selector: string, value: string): void { const element = this.root?.querySelector<HTMLElement>(selector); if (element) element.textContent = value; }
  private setValue(selector: string, value: string): void { const element = this.root?.querySelector<HTMLInputElement | HTMLSelectElement>(selector); if (element && element !== this.root?.activeElement) element.value = value; }
  private setChecked(selector: string, value: boolean): void { const element = this.root?.querySelector<HTMLInputElement>(selector); if (element) element.checked = value; }

  destroy(): void { this.teardown(true); }

  private teardown(clearContinuation: boolean, keepDock = false, animate = false): void {
    this.capture?.destroy(true);
    this.capture = null;
    this.lifecycle++;
    this.cancelAiRequest(); this.aiProposal = null; this.aiConversationId = undefined; this.aiMessages = []; this.aiResolvedTargets.clear(); this.aiPreviewOriginal = null; this.aiPreviewCandidate = null; this.surveyAiPreviewOriginal = null; this.surveyAiPreviewCandidate = null; this.checklistAiPreviewOriginal = null; this.checklistAiPreviewCandidate = null; this.widgetAiPreviewOriginal = null; this.widgetAiPreviewCandidate = null; this.aiPreviewReturnMode = null;
    clearInterval(this.aiProgressTimer); this.aiProgressTimer = 0;
    clearTimeout(this.expiryTimer);
    clearInterval(this.validationTimer);
    clearTimeout(this.saveTimer);
    clearTimeout(this.targetRefreshTimer);
    this.selectionGeneration++;
    this.routeUnsubscribe?.(); this.routeUnsubscribe = null;
    this.routeObserver.stop();
    window.removeEventListener("pagehide", this.persistBeforePageLeave);
    window.removeEventListener("pageshow", this.restoreAfterBackNavigation);
    document.removeEventListener("click", this.protectPreviewNavigation, true);
    document.removeEventListener("submit", this.protectPreviewSubmission, true);
    window.removeEventListener("beforeunload", this.protectUnsavedChanges);
    this.mutationObserver?.disconnect(); this.mutationObserver = null;
    this.contentEditor?.flush(); this.compositionEditor?.flush();
    this.previewGeneration++; this.preview.destroy();
    this.contentEditor?.destroy(); this.contentEditor = null; this.componentSelection = null;
    this.compositionEditor?.destroy(); this.compositionEditor = null; this.compositionSelection = null;
    this.picker.cancel();
    if (!keepDock) { this.dock?.destroy(animate); this.dock = null; }
    this.surveyEditor?.destroy(); this.surveyEditor = null;
    this.checklistEditor?.destroy();this.checklistEditor=null;this.checklist=null;
    this.root = null; this.bridge = null; this.session = null; this.draft = null; this.definition = null; this.guide = null; this.survey = null; this.legacySurveyEditor = null; this.structuredSurveyPreview = false;
    this.previewReturnMode = "design"; this.aiRetryPrompt = ""; this.reconnecting = false;
    this.guideLaunchPath = undefined;
    this.clearGuidePreviewNavigation();
    this.saveState = "clean"; this.editGeneration = 0; this.recoveryDraft = null;
    this.dirty = false; this.previewRendered = false; this.saveInFlight = null;
    if (clearContinuation) clearEditorContinuation();
  }
}

function placementButton(value: NonNullable<ExperienceBehavior["placement"]>, label: string): string { return `<button type="button" data-placement="${value}">${label}</button>`; }
function editorId(prefix: string): string { const bytes = crypto.getRandomValues(new Uint32Array(2)); return `${prefix}_${Array.from(bytes).map(value => value.toString(36)).join("")}`.slice(0, 64); }
function clampStep(value: number, length: number): number { return Number.isFinite(value) && length ? Math.max(0, Math.min(Math.trunc(value), length - 1)) : 0; }
function validSession(value: Partial<EditorSession> | null): value is EditorSession { return !!value && typeof value.sessionId === "string" && !!value.sessionId && typeof value.accessToken === "string" && !!value.accessToken && typeof value.expiresAt === "string" && Number.isFinite(Date.parse(value.expiresAt)) && Date.parse(value.expiresAt) > Date.now(); }
function numberValue(value: string, fallback: number): number { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : fallback; }
function currentPagePath(): string { return `${location.pathname}${location.search}${location.hash}`; }
function sameOriginGuidePage(path: string | undefined): URL | null {
  if (!path?.startsWith("/") || path.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(path)) return null;
  try {
    const url = new URL(path, location.origin);
    if (url.origin !== location.origin) return null;
    for (const name of ["movcues_editor_token", "movcues_editor_step", "movcues_editor_step_id"]) {
      if (url.searchParams.has(name)) url.searchParams.delete(name);
    }
    return url;
  } catch { return null; }
}
function formatAiElapsed(milliseconds: number): string { const seconds = Math.max(0, Math.floor(milliseconds / 1_000)); return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`; }
function capitalize(value: string): string { return value.charAt(0).toUpperCase() + value.slice(1); }
function reliabilityIcon(value: ExperienceTarget["reliability"]): string { return value === "reliable" ? "✓" : value === "moderate" ? "●" : "⚠"; }
function formatFrequency(value: ExperienceTargeting["frequency"]): string {
  const mode = value.mode === "once" ? "Once ever" : value.mode === "once_per_session" ? "Once per session" : "Every qualifying time";
  const limits = [value.maxImpressions ? `max ${value.maxImpressions}` : "", value.cooldownHours ? `${value.cooldownHours}h cooldown` : ""].filter(Boolean);
  return limits.length ? `${mode} · ${limits.join(" · ")}` : mode;
}
function formatPageRules(rules: PageRule[]): string {
  if (!rules.length) return "All pages";
  return rules.map(rule => `${rule.kind === "exclude" ? "Exclude" : "Include"} ${rule.value}`).join(" · ");
}
function formatAdvance(advance?: GuideAdvance): string {
  if (!advance || advance.type === "button") return "Button click";
  if (advance.type === "element_click") return "Target element click";
  if (advance.type === "element_hover") return `Target element hover${advance.durationMs ? ` · ${advance.durationMs}ms` : ""}`;
  if (advance.type === "custom_event") return `Custom event · ${advance.eventName}`;
  return `Route · ${formatPageRules(advance.pageRules)}`;
}
function escapeText(value: string): string { const span = document.createElement("span"); span.textContent = value; return span.innerHTML; }

const BASE_STYLE = `
:host{all:initial}*{box-sizing:border-box}.secondary-button,.placement-grid button,.formatbar button{border:1px solid #d7dce3;border-radius:7px;background:#fff;color:#334155;font:600 12px inherit;cursor:pointer}.placement-grid button.active{border-color:#2563eb;background:#eff6ff;color:#1d4ed8}.notice{display:grid;gap:2px;margin:8px 10px 0;padding:8px;border:1px solid #bfdbfe;border-radius:7px;background:#eff6ff;color:#1e40af;font-size:11px}.section{display:grid;gap:8px;padding:10px 12px;border-bottom:1px solid #eef0f3}.eyebrow{color:#64748b;font-size:10px;font-weight:700;letter-spacing:.09em;text-transform:uppercase}.muted,.hint{color:#64748b;font-size:11px}.hint{margin:0;padding:9px 12px}.truncate{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.step-flow{display:grid;gap:4px}.step{display:grid;grid-template-columns:auto minmax(54px,1fr) auto;align-items:center;gap:4px;flex:none;max-width:130px;padding:5px 7px;border:0;border-radius:6px;background:transparent;color:#64748b;font:600 11px inherit;cursor:pointer}.step small{overflow:hidden;font:10px/1.2 inherit;text-overflow:ellipsis;white-space:nowrap}.step i{font-style:normal}.step.active{background:#eff6ff;color:#1d4ed8}.step[data-step-status=found]{color:#15803d}.step[data-step-status=missing]{color:#b45309}.step.active{color:#1d4ed8}.reliability{color:#64748b;font-size:11px}.reliability[data-level=reliable]{color:#15803d}.reliability[data-level=fragile]{color:#b45309}.secondary-button{padding:7px 9px}.secondary-button.compact{padding:5px 7px}.content-heading,.history-row,.link-row,.save-recovery{display:flex;align-items:center;justify-content:space-between;gap:6px}.content-heading>div{min-width:0}.formatbar{display:flex;flex-wrap:wrap;gap:4px}.formatbar button{padding:5px 7px}.link-row input{min-width:0}.history-row{justify-content:flex-start;flex-wrap:wrap}.save-recovery{flex-wrap:wrap;padding:8px 12px;border-bottom:1px solid #fee2e2;background:#fff7ed;color:#9a3412;font-size:11px}.placement-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}.placement-grid button{padding:6px}.placement-grid button[data-placement=top]{grid-column:2}.placement-grid button[data-placement=left]{grid-column:1}.placement-grid button[data-placement=auto]{grid-column:2}.placement-grid button[data-placement=right]{grid-column:3}.placement-grid button[data-placement=bottom]{grid-column:2}label{display:grid;grid-template-columns:92px minmax(0,1fr);align-items:center;gap:8px;color:#475569;font-size:11px}label.check{display:flex}label.check input{width:auto}input,select{min-width:0;width:100%;padding:6px 7px;border:1px solid #d7dce3;border-radius:6px;background:#fff;color:#111827;font:12px inherit}.number{display:grid;grid-template-columns:1fr auto;align-items:center;gap:5px}.number span{color:#64748b;font-size:11px}dl{display:grid;grid-template-columns:82px minmax(0,1fr);gap:5px 8px;margin:0;font-size:11px}dt{color:#64748b}dd{min-width:0;margin:0;overflow-wrap:anywhere;color:#1f2937}.live{font-size:11px}.status-ok{color:#15803d}.status-error{color:#b91c1c}.live code{display:block;overflow:hidden;padding:4px 6px;border-radius:5px;background:#f8fafc;color:#475569;font:11px/1.35 ui-monospace,SFMono-Regular,monospace;text-overflow:ellipsis;white-space:nowrap}[data-missing-selector]{display:grid;gap:5px;padding-top:4px;color:#b91c1c}button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid #2563eb;outline-offset:2px}textarea[data-recovery-export]{box-sizing:border-box;width:100%;height:180px;font:11px monospace}[hidden]{display:none!important}
`;

const STYLE = `${BASE_STYLE}

main{overscroll-behavior:contain}
.settings-disclosure>summary,.live>summary{cursor:pointer;font-size:12px;font-weight:650;color:#334764}
.settings-disclosure[open]>div,.settings-disclosure[open]>dl,.live[open]>div{margin-top:7px}
.step-navigator,.dock-session{display:grid;gap:8px}
.step-flow .step{max-width:none;min-height:32px;text-align:start;background:#f6f8fc;padding:6px 8px}
.step-flow .step.active{background:#eaf1ff}
.step-flow .step small{font-size:12px}
.step-bar-actions{display:flex;flex-wrap:wrap;gap:4px;border-top:1px solid #e3eaf5;padding-top:8px}
.step-bar-action{width:32px;height:29px;padding:0!important}
.step-bar-action svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round;stroke-width:1.7}
.step-bar-delete{color:#b42342}
.secondary-button:hover:not(:disabled),.step-bar-action:hover:not(:disabled){background:#eff5ff;color:#2455ba}
.dock-bar [data-geo]{color:#224fac;font-weight:750}
.dock-bar [data-proposal-ready]::after{content:"";width:6px;height:6px;border-radius:50%;background:#2c68da}
[data-guide-preview]{min-width:0;flex-wrap:wrap}
[data-status-content] .save-recovery{border-radius:8px}
[data-status-content] .hint{padding:0 0 8px}
[data-dock-popup=settings]{max-height:min(340px,41dvh,calc(var(--dock-height,100dvh) - 100% - 46px))}
.preview-consent{display:grid;gap:9px;color:#334764}
.preview-consent p{margin:0}
.preview-consent code{background:#f1f5fb;border-radius:7px;padding:6px 8px;overflow-wrap:anywhere}
.preview-consent .hint{padding:0}
.preview-consent-actions{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:6px}
.preview-consent-actions [data-preview-confirm]{background:#2458d3;color:#fff;border-color:#2458d3}
.preview-consent-actions [data-preview-confirm]:hover:not(:disabled){background:#1948ba;color:#fff}
.preview-consent-actions [data-preview-confirm]:disabled{opacity:.55;cursor:wait}
@media(max-width:550px){[data-dock-popup=settings]{max-height:min(250px,36dvh,calc(var(--dock-height,100dvh) - 100% - 30px))}}
.ai-panel{min-height:0;display:flex;flex-direction:column;gap:10px;background:#fcfcfd}.ai-panel .content-heading{flex:none}.ai-panel .muted{margin:0}.ai-chat-history{display:grid;align-content:start;gap:8px;flex:1;min-height:260px;overflow:auto;padding:2px}.ai-chat-message{display:grid;gap:3px;max-width:92%;padding:8px 10px;border:1px solid #e5e7eb;border-radius:10px;background:#fff;color:#334155}.ai-chat-message--user{justify-self:end;border-color:#dbeafe;background:#eff6ff;color:#1e3a8a}.ai-chat-message__role{font-size:10px;font-weight:700;color:#64748b}.ai-chat-message--user .ai-chat-message__role{color:#2563eb}.ai-chat-message p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;line-height:1.45}.ai-composer{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:7px;padding-top:8px;border-top:1px solid #eef0f3}.ai-panel textarea{min-height:72px;width:100%;resize:vertical;padding:8px;border:1px solid #d7dce3;border-radius:8px;font:12px/1.4 inherit}.ai-composer button{padding:8px 10px}.ai-status{min-height:16px;margin:0;white-space:pre-wrap;color:#64748b;font-size:11px}.ai-proposal{display:grid;gap:6px;padding:8px;border:1px solid #bfdbfe;border-radius:8px;background:#f8fbff}.ai-proposal ul{margin:0;padding-left:18px;color:#475569;font-size:11px}
.ai-composer{grid-template-columns:minmax(0,1fr) auto;gap:8px;padding:7px;border:1px solid #d9e1ec;border-radius:12px;background:#fff;box-shadow:0 1px 2px rgb(15 23 42 / .04);transition:border-color .16s ease,box-shadow .16s ease}.ai-composer:focus-within{border-color:#93c5fd;box-shadow:0 0 0 3px rgb(59 130 246 / .12)}.ai-composer textarea{min-height:54px;padding:5px 3px;border:0;border-radius:0;background:transparent;outline:0;box-shadow:none;line-height:1.45}.ai-composer textarea:focus{outline:0}.ai-composer textarea::placeholder{color:#94a3b8}.ai-composer button{min-width:58px;min-height:34px;margin-bottom:2px;border:0;border-radius:8px;background:#2563eb;color:#fff;font-weight:700;box-shadow:0 1px 2px rgb(37 99 235 / .25);transition:background .16s ease,transform .16s ease,box-shadow .16s ease}.ai-composer button:hover:not(:disabled){background:#1d4ed8;box-shadow:0 4px 10px rgb(37 99 235 / .24);transform:translateY(-1px)}.ai-composer button:active:not(:disabled){transform:translateY(0);box-shadow:none}.ai-composer button:disabled{opacity:.5;cursor:not-allowed}
.ai-chat-message [data-ai-progress]{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:3px 8px;padding-top:5px;border-top:1px solid #eef2f7;color:#64748b;font-size:10px}.ai-progress-current{font-weight:700;color:#475569}.ai-progress-elapsed{font-variant-numeric:tabular-nums}.ai-chat-message [data-ai-progress] details{grid-column:1/-1}.ai-chat-message [data-ai-progress] summary{cursor:pointer;color:#2563eb;font-weight:600}.ai-chat-message [data-ai-progress] ol{display:grid;gap:5px;margin:6px 0 0;padding-left:18px}.ai-chat-message [data-ai-progress] li{color:#94a3b8}.ai-chat-message [data-ai-progress] li[data-status=active]{color:#1d4ed8}.ai-chat-message [data-ai-progress] li[data-status=error],.ai-chat-message [data-ai-progress] li[data-status=cancelled]{color:#b91c1c}.ai-chat-message [data-ai-progress] li strong,.ai-chat-message [data-ai-progress] li span{display:block}.ai-chat-message [data-ai-progress] li span{margin-top:1px;font-weight:400;color:#64748b}@media(prefers-reduced-motion:reduce){.ai-composer,.ai-composer button{transition:none!important}}
.step-navigator .step-bar-action{transition:border-color .16s ease,background .16s ease,color .16s ease,transform .16s ease}.step-navigator .step-bar-action:hover:not(:disabled){border-color:#bfdbfe;background:#eff6ff;color:#1d4ed8;transform:translateY(-1px)}.step-navigator .step-bar-delete:hover:not(:disabled){color:#b91c1c}
[data-composition-inspector]>.history-row{display:none}
`;

const GUIDE_STYLE = `.guide-behavior{display:grid;gap:8px;border-top:1px solid #eef0f3;padding-top:10px;margin-top:8px}.guide-behavior [data-guide-config],.guide-behavior [data-guide-missing]{display:grid;gap:7px}.guide-behavior .muted{margin:0;overflow-wrap:anywhere}`;

function checklistEditorAdapter(value:EditorChecklistDefinition):EditorDefinition {
 return {content:{heading:value.title,body:value.description??""},builder:value.builder,design:value.design??{width:"sm",theme:{background:"#fff",foreground:"#111827",primary:"#2563eb",borderRadius:"md"}},behavior:{dismissible:false},targeting:{...value.targeting,trigger:{type:"page_load"},frequency:{mode:"once"}},visualTheme:value.visualTheme,template:value.template};
}
