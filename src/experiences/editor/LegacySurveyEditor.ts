import { surveyBundleUrl } from "../survey/SurveyBundleUrl";
import type { SurveyEditor } from "./SurveyEditor";
import type { applySurveyAiProposal, surveyAiContext } from "./SurveyAiEditing";
import { loadSdkBundle } from "../../core/sdkBundleLoader";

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

export const loadLegacySurveyEditor: LoadLegacySurveyEditor = () =>
  window.__movcuesLegacySurveyEditor__ ?? loadSdkBundle(
    surveyBundleUrl("survey-editor"), () => window.__movcuesLegacySurveyEditor__, "legacy survey editor", { timeoutMs: 8000 },
  );
