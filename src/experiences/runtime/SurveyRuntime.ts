import { surveyBundleUrl } from "../survey/SurveyBundleUrl";
import { loadSdkBundle } from "../../core/sdkBundleLoader";
import type { ModalRenderer } from "./ModalRenderer";
import type { SurveyResponseSession } from "./SurveyResponseSession";
import type { SurveyRenderer } from "./SurveyRenderer";
import type { SurveyAnswers } from "../types";

export interface SurveyResume {
  answers: SurveyAnswers;
  currentStepId?: string;
  closed?: boolean;
}

export interface SurveyRuntime {
  createRenderer(modal: ModalRenderer): SurveyRenderer;
  createResponse(...args: ConstructorParameters<typeof SurveyResponseSession>): SurveyResponseSession;
}
export type LoadSurveyRenderer = () => SurveyRuntime | Promise<SurveyRuntime | null>;

declare global {
  interface Window {
    __movcuesSurveyRuntime__?: SurveyRuntime;
  }
}

export const loadSurveyRenderer: LoadSurveyRenderer = () =>
  window.__movcuesSurveyRuntime__ ?? loadSdkBundle(
    surveyBundleUrl("surveys"), () => window.__movcuesSurveyRuntime__, "survey runtime", { timeoutMs: 8000 },
  );
