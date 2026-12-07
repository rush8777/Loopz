import type { CompositionSelection } from "./editor/OnsiteCompositionEditor";
import { type EditorAiProposal } from "./editor/AiEditing";
import { type ChecklistAiProposal } from "./editor/ChecklistAiEditing";
import { type SurveyAiProposal } from "./editor/SurveyAiEditing";
import type { EditorChecklistDefinition, EditorDefinition, EditorDraft, WidgetType } from "./types";
type Definition = EditorDefinition | EditorChecklistDefinition;
type Experience = Pick<EditorDraft["experience"], "id" | "name" | "widgetType">;
type References = NonNullable<EditorDraft["references"]>;
type Scope = {
    kind: "widget";
} | {
    kind: "step" | "flow";
    stepId: string;
};
type Proposal = (EditorAiProposal | ChecklistAiProposal | SurveyAiProposal) & {
    presentations?: Array<{
        stepId?: string;
        css: string;
    }>;
};
export declare function flowAiContext(experience: Experience, definition: Definition, revision: number, scope: Scope, references: References, selection?: CompositionSelection): {
    [x: string]: unknown;
} | {
    theme?: Record<string, string | number | boolean | null> | undefined;
    experience: {
        id: string;
        name: string;
        widgetType: string | null;
        builderMode: "onsite";
    };
    selection: CompositionSelection;
    document: import("./onsite/OnsiteDocument").OnsiteDocument;
} | {
    experience: {
        kind: "guide";
        widgetType: null;
        id: string;
        name: string;
        builderMode: "onsite";
    };
    selection: {
        scope: "guide" | "step";
        stepId: string;
        kind: "step";
        label: string;
    } | {
        scope: "guide" | "step";
        stepId: string;
        kind: "cell";
        label: string;
        cellId: string;
    } | {
        scope: "guide" | "step";
        stepId: string;
        kind: "block";
        label: string;
        cellId: string;
        blockId: string;
        blockType: import("./onsite/OnsiteDocument").OnsiteBlock["type"];
    };
    guide: {
        theme: {} | null;
        behavior?: {
            layer: {
                mode: "auto";
            } | {
                mode: "always_on_top";
            } | {
                mode: "custom";
                zIndex: number;
            } | {
                mode: "relative";
                relation: "above" | "below";
                target: {
                    configured: boolean;
                    label: string | undefined;
                    reliability: "reliable" | "moderate" | "fragile";
                    pagePath: string | undefined;
                } | {
                    configured: boolean;
                    label?: undefined;
                    reliability?: undefined;
                    pagePath?: undefined;
                };
            };
        } | undefined;
        id: string;
        name: string;
        revision: number;
        currentStepId: string;
        totalSteps: number;
        steps: {
            id: string;
            index: number;
            label: string | undefined;
            pattern: import("./types").GuideStepPattern;
            heading: string;
            description: string;
            buttons: {
                id: string;
                label: string;
                action: "dismiss" | "next_step" | "previous_step" | "open_url" | "track_event";
            }[];
            advance: {
                target?: {
                    configured: boolean;
                    label: string | undefined;
                    reliability: "reliable" | "moderate" | "fragile";
                    pagePath: string | undefined;
                } | {
                    configured: boolean;
                    label?: undefined;
                    reliability?: undefined;
                    pagePath?: undefined;
                } | undefined;
                type: "button";
            } | {
                target?: import("./types").ExperienceTarget | {
                    configured: boolean;
                    label: string | undefined;
                    reliability: "reliable" | "moderate" | "fragile";
                    pagePath: string | undefined;
                } | {
                    configured: boolean;
                    label?: undefined;
                    reliability?: undefined;
                    pagePath?: undefined;
                } | undefined;
                type: "element_click";
            } | {
                target?: import("./types").ExperienceTarget | {
                    configured: boolean;
                    label: string | undefined;
                    reliability: "reliable" | "moderate" | "fragile";
                    pagePath: string | undefined;
                } | {
                    configured: boolean;
                    label?: undefined;
                    reliability?: undefined;
                    pagePath?: undefined;
                } | undefined;
                type: "element_hover";
                durationMs?: number;
            } | {
                target?: {
                    configured: boolean;
                    label: string | undefined;
                    reliability: "reliable" | "moderate" | "fragile";
                    pagePath: string | undefined;
                } | {
                    configured: boolean;
                    label?: undefined;
                    reliability?: undefined;
                    pagePath?: undefined;
                } | undefined;
                type: "custom_event";
                eventName: string;
            } | {
                target?: {
                    configured: boolean;
                    label: string | undefined;
                    reliability: "reliable" | "moderate" | "fragile";
                    pagePath: string | undefined;
                } | {
                    configured: boolean;
                    label?: undefined;
                    reliability?: undefined;
                    pagePath?: undefined;
                } | undefined;
                type: "route";
                pageRules: import("./types").PageRule[];
            } | {
                type: string;
            };
            presentation: import("./types").GuidePresentation | undefined;
            dismissible: boolean;
            positionTarget: {
                configured: boolean;
                label: string | undefined;
                reliability: "reliable" | "moderate" | "fragile";
                pagePath: string | undefined;
            } | {
                configured: boolean;
                label?: undefined;
                reliability?: undefined;
                pagePath?: undefined;
            };
        }[];
        targeting: import("./types").ExperienceTargeting;
    };
    currentDocument: import("./onsite/OnsiteDocument").OnsiteDocument | null;
};
export declare function applyFlowAiProposal(definition: Definition, widgetType: WidgetType | null, scope: Scope, proposal: Proposal, references: References): Definition;
export {};
