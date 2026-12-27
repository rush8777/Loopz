export type ExperienceKind = "guide" | "widget" | "checklist";
export type WidgetType = "anchored_card" | "toast" | "cursor_follow" | "modal" | "slideout" | "hotspot" | "banner" | "survey";
export type BuilderMode = "grapesjs" | "onsite";
export interface ExperienceAction {
    id?: string;
    label: string;
    type: "dismiss" | "next_step" | "previous_step" | "open_url" | "track_event";
    url?: string;
    eventName?: string;
}
export interface ExperienceContent {
    heading: string;
    body: string;
    primaryAction?: ExperienceAction;
    secondaryAction?: {
        label: string;
        type: "dismiss";
    };
}
export interface ExperienceTarget {
    primarySelector: string;
    fallbackSelectors: string[];
    label?: string;
    role?: string;
    tagName?: string;
    reliability: "reliable" | "moderate" | "fragile";
    targetContext?: {
        pagePath: string;
        match?: "path";
    };
}
export type LegacyExperienceWidth = "sm" | "md" | "lg";
export interface ExperienceSize {
    width: {
        mode: "auto" | "fixed" | "full";
        value?: number;
    };
    height: {
        mode: "auto" | "fixed" | "viewport";
        value?: number;
    };
}
import type { SiteThemeTokens, VisualThemeState } from "../themes/types";
export interface ExperienceDesign {
    width: LegacyExperienceWidth;
    size?: ExperienceSize;
    theme: {
        background: string;
        foreground: string;
        primary: string;
        borderRadius: "sm" | "md" | "lg";
        spacing?: number;
        siteTheme?: SiteThemeTokens;
    };
}
export interface WidgetBuilderState {
    version: 1;
    projectData: Record<string, unknown>;
    html: string;
    css: string;
}
export type ExperienceLayer = {
    mode: "auto";
} | {
    mode: "relative";
    relation: "above" | "below";
    target: ExperienceTarget;
} | {
    mode: "always_on_top";
} | {
    mode: "custom";
    zIndex: number;
};
export interface ExperienceBehavior {
    dismissible: boolean;
    showCloseButton?: boolean;
    layer?: ExperienceLayer;
    zIndex?: number;
    placement?: "auto" | "top" | "right" | "bottom" | "left";
    alignment?: "start" | "center" | "end";
    offset?: number;
    pointer?: {
        enabled?: boolean;
        size?: number;
    };
    toastPosition?: "top-left" | "top-right" | "bottom-left" | "bottom-right";
    autoDismissMs?: number | null;
    cursorOffset?: {
        x: number;
        y: number;
    };
    modalLayout?: "center" | "fullscreen";
    backdrop?: boolean;
    backdropOpacity?: number;
    closeOnBackdrop?: boolean;
    slideoutPosition?: "top-left" | "top-right" | "bottom-left" | "bottom-right" | "center-left" | "center-right";
    bannerPosition?: "top" | "bottom";
    bannerDisplayMode?: "inline" | "overlay";
    hotspotStyle?: "pulse" | "dot" | "question";
    hotspotColor?: string;
}
export interface PageRule {
    id: string;
    kind: "include" | "exclude";
    operator: "equals" | "starts_with" | "ends_with" | "contains" | "matches_pattern";
    value: string;
}
export interface ExperienceTargeting {
    pageRules: PageRule[];
    audience: {
        type: "all";
    } | {
        type: "segment";
        segmentId: string;
    } | {
        type: "segment_rules";
        logic: "all" | "any";
        conditions: Array<{
            id: string;
            segmentId: string;
            operator: "matches" | "not_matches";
        }>;
    };
    trigger: {
        type: "page_load";
    } | {
        type: "custom_event";
        eventName: string;
    } | {
        type: "manual";
    };
    frequency: {
        mode: "once" | "once_per_session" | "every_time";
        cooldownHours?: number;
        maxImpressions?: number;
    };
    priority: number;
    interruptPolicy?: "queue" | "interrupt";
    schedule?: {
        startsAt?: string;
        endsAt?: string;
    };
    allowedOrigins?: string[];
}
export type GuideAdvance = {
    type: "button";
} | {
    type: "element_click";
    target?: ExperienceTarget;
} | {
    type: "element_hover";
    durationMs?: number;
    target?: ExperienceTarget;
} | {
    type: "custom_event";
    eventName: string;
} | {
    type: "route";
    pageRules: PageRule[];
};
export interface GuidePresentation {
    delayMs?: number;
    missingTarget?: {
        action: "wait" | "skip" | "dismiss";
        timeoutMs: number;
    };
}
export type GuideStepPattern = "anchored_card" | "modal";
export interface GuideStep {
    id: string;
    label?: string;
    pattern?: GuideStepPattern;
    content: ExperienceContent;
    builder?: WidgetBuilderState;
    size?: ExperienceSize;
    advance?: GuideAdvance;
    presentation?: GuidePresentation;
    target?: ExperienceTarget;
    behavior: Pick<ExperienceBehavior, "placement" | "alignment" | "offset" | "pointer" | "dismissible" | "layer" | "backdrop" | "backdropOpacity" | "closeOnBackdrop">;
}
export declare function getGuideStepPattern(step: Pick<GuideStep, "pattern">): GuideStepPattern;
export declare function guideStepRequiresTarget(step: Pick<GuideStep, "pattern">): boolean;
export declare function guideStepSupportsTargetAdvance(step: Pick<GuideStep, "pattern">): boolean;
export interface SurveyOption {
    id: string;
    label: string;
}
export type SurveyQuestion = {
    id: string;
    type: "single_choice";
    label: string;
    required?: boolean;
    options: SurveyOption[];
} | {
    id: string;
    type: "multiple_choice";
    label: string;
    required?: boolean;
    options: SurveyOption[];
} | {
    id: string;
    type: "short_text";
    label: string;
    required?: boolean;
    placeholder?: string;
    maxLength?: number;
} | {
    id: string;
    type: "long_text";
    label: string;
    required?: boolean;
    placeholder?: string;
    maxLength?: number;
} | {
    id: string;
    type: "rating";
    label: string;
    required?: boolean;
    min: number;
    max: number;
} | {
    id: string;
    type: "nps";
    label: string;
    required?: boolean;
};
export interface SurveyBranchRule {
    questionId: string;
    operator: "equals" | "not_equals" | "includes" | "gte" | "lte" | "answered";
    value?: string | number;
    nextStepId: string;
}
export interface SurveyBranching {
    rules: SurveyBranchRule[];
    defaultNextStepId?: string;
}
export interface SurveyStep {
    branching?: SurveyBranching;
    id: string;
    content: {
        heading: string;
        body: string;
    };
    questions: SurveyQuestion[];
    builder?: WidgetBuilderState;
    size?: ExperienceSize;
    behavior?: {
        layer?: ExperienceLayer;
    };
}
export interface SurveyConfig {
    presentation?: "structured";
    instructions?: string;
    steps: SurveyStep[];
    showProgress: boolean;
    allowBack: boolean;
    submitLabel: string;
}
export type SurveyAnswers = Record<string, string | string[] | number>;
export interface RuntimeWidgetDefinition {
    content: ExperienceContent;
    design: ExperienceDesign;
    behavior: ExperienceBehavior;
    builder?: WidgetBuilderState;
    target?: ExperienceTarget;
    survey?: SurveyConfig;
    visualTheme?: VisualThemeState;
    template?: {
        id: string;
        version: 1;
    };
}
export interface RuntimeGuideDefinition {
    steps: GuideStep[];
    design: ExperienceDesign;
    behavior?: {
        layer?: ExperienceLayer;
    };
    visualTheme?: VisualThemeState;
    template?: {
        id: string;
        version: 1;
    };
}
export type ChecklistItemAction = {
    type: "launch_guide";
    experienceId: string;
} | {
    type: "navigate";
    url: string;
} | {
    type: "open_url";
    url: string;
} | {
    type: "none";
};
export type ChecklistItemCompletion = {
    type: "segment";
    segmentId: string;
} | {
    type: "guide_completed";
    experienceId: string;
} | {
    type: "item_clicked";
};
export interface ChecklistItem {
    id: string;
    title: string;
    description?: string;
    action: ChecklistItemAction;
    completion: ChecklistItemCompletion;
}
export interface RuntimeChecklistDefinition {
    title: string;
    description?: string;
    items: ChecklistItem[];
    behavior: {
        position: "bottom-left" | "bottom-right";
        order: "any" | "sequential";
        dismissible: boolean;
        initialState: "expanded" | "collapsed";
        showRemainingCount: boolean;
    };
    completionMessage: {
        title: string;
        description?: string;
        acknowledgeLabel: string;
    };
    builder: WidgetBuilderState;
    design?: ExperienceDesign;
    visualTheme?: VisualThemeState;
    template?: {
        id: string;
        version: 1;
    };
}
export interface ChecklistProgress {
    stateId: string;
    collapsed: boolean;
    dismissed: boolean;
    complete: boolean;
    completionAcknowledged: boolean;
    completedItemIds: string[];
    items: Array<{
        id: string;
        state: "completed" | "available" | "locked";
    }>;
}
export type RuntimeDefinition = RuntimeWidgetDefinition | RuntimeGuideDefinition;
export type ExperienceLaunchContext = {
    source: "geo_agent";
    guidanceId: string;
} | {
    source: "api";
} | {
    source: "checklist";
    sourceExperienceId: string;
    sourceItemId: string;
};
export interface DeliveredExperience {
    id: string;
    versionId: string;
    kind: ExperienceKind;
    widgetType: WidgetType | null;
    priority: number;
    interruptPolicy?: "queue" | "interrupt";
    impressionId?: string;
    definition: RuntimeDefinition;
    launchContext?: ExperienceLaunchContext;
}
export interface DeliveredChecklist {
    id: string;
    versionId: string;
    kind: "checklist";
    priority: number;
    definition: RuntimeChecklistDefinition;
    progress: ChecklistProgress;
}
export type EditorDefinition = RuntimeDefinition & {
    targeting: ExperienceTargeting;
};
export type EditorChecklistDefinition = RuntimeChecklistDefinition & {
    targeting: Pick<ExperienceTargeting, "pageRules" | "audience" | "priority" | "schedule" | "allowedOrigins">;
};
export interface EditorDraft {
    guidedCapture?: boolean;
    recordingPurpose?: "guide" | "skill_demonstration";
    references?: {
        guides: Array<{
            id: string;
            name: string;
            status: string;
        }>;
        segments: Array<{
            id: string;
            name: string;
        }>;
        stylePresets?: Array<{
            id: string;
            name: string;
            tokens: SiteThemeTokens;
        }>;
        siteTheme?: SiteThemeTokens | null;
        themeStudioUrl?: string;
        layoutTemplates?: Array<{
            id: string;
            name: string;
        }>;
    };
    experience: {
        id: string;
        name: string;
        kind: ExperienceKind;
        widgetType: WidgetType | null;
        builderMode: BuilderMode;
    };
    version: {
        id: string;
        versionNumber: number;
        revision: number;
        definition: EditorDefinition | EditorChecklistDefinition;
    };
}
export declare function isGuideDefinition(value: RuntimeDefinition): value is RuntimeGuideDefinition;
export declare function isChecklistDefinition(value: RuntimeDefinition | RuntimeChecklistDefinition): value is RuntimeChecklistDefinition;
