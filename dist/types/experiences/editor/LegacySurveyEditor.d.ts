import type { SurveyEditor } from "./SurveyEditor";
import type { applySurveyAiProposal, surveyAiContext } from "./SurveyAiEditing";
export interface LegacySurveyEditor {
    SurveyEditor: typeof SurveyEditor;
    applySurveyAiProposal: typeof applySurveyAiProposal;
    surveyAiContext: typeof surveyAiContext;
}
export type LoadLegacySurveyEditor = () => LegacySurveyEditor | Promise<LegacySurveyEditor | null>;
declare global {
    interface Window {
        __movcuesLegacySurveyEditor__?: LegacySurveyEditor;
    }
}
export declare const loadLegacySurveyEditor: LoadLegacySurveyEditor;
