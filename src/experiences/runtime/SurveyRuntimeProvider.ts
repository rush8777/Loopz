import { SurveyRenderer } from "./SurveyRenderer";
import { SurveyResponseSession } from "./SurveyResponseSession";
import type { SurveyRuntime } from "./SurveyRuntime";

export const surveyRuntime: SurveyRuntime = {
  createRenderer: modal => new SurveyRenderer(modal),
  createResponse: (...args) => new SurveyResponseSession(...args),
};
