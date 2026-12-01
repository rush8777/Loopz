import type { ExperienceBehavior, ExperienceContent, ExperienceDesign, SurveyAnswers, SurveyConfig } from "../types";
import type { ModalRenderer } from "./ModalRenderer";
import type { SurveyResume } from "./SurveyRuntime";
export interface SurveyCallbacks {
    onLoad?: () => Promise<SurveyResume>;
    onAnswersChange?: (answers: SurveyAnswers) => void;
    onDismiss: () => Promise<void> | void;
    onProgress: (answers: SurveyAnswers, currentStepId: string, direction: "next" | "back", destinationStepId?: string) => Promise<void> | void;
    onSubmit: (answers: SurveyAnswers, currentStepId: string) => Promise<void> | void;
    onStepChange?: (stepId: string) => void;
}
export declare class SurveyRenderer {
    private readonly modal;
    private shell;
    private styles;
    private stepIndex;
    private answers;
    private root;
    private content;
    private design;
    private behavior;
    private survey;
    private callbacks;
    private busy;
    private completed;
    private generation;
    private retry;
    constructor(modal: ModalRenderer);
    render(root: ShadowRoot, content: ExperienceContent, design: ExperienceDesign, behavior: ExperienceBehavior, survey: SurveyConfig, callbacks: SurveyCallbacks, requestedStepId?: string): HTMLElement | null;
    private renderStep;
    private syncQuestions;
    private bindQuestion;
    private answerChanged;
    private status;
    private syncNavigation;
    private dismiss;
    private run;
    private setBusy;
    private syncProgress;
    private validateStep;
    private validateAll;
    private validateQuestions;
    destroy(): void;
}
