import type { DeliveredExperience, ExperienceAction, SurveyAnswers } from "../types";
import { type MountGuidanceFollower } from "./CursorFollowRenderer";
import { type LoadSurveyRenderer, type SurveyResume, type SurveyRuntime } from "./SurveyRuntime";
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
export declare class ExperienceRenderer {
    private readonly loadSurvey;
    private host;
    private renderer;
    private cancelPendingTarget;
    private cleanupAdvance;
    private appliedLayer;
    private layerManager;
    private guideTimer;
    private visibleFrame;
    private renderGeneration;
    constructor(loadSurvey?: LoadSurveyRenderer);
    render(experience: DeliveredExperience, callbacks: ExperienceRendererCallbacks, guideStepId?: string): boolean;
    private root;
    private bannerRoot;
    private createRoot;
    private applyLayer;
    private renderWidget;
    private renderSurvey;
    private renderGuide;
    private listenForAdvance;
    private callbacks;
    private dispatchBuilderAction;
    private clearSurface;
    destroy(): void;
}
export declare const mountGuidanceFollower: MountGuidanceFollower;
