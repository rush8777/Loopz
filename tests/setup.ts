import { SurveyEditor } from "../src/experiences/editor/SurveyEditor";
import { applySurveyAiProposal, surveyAiContext } from "../src/experiences/editor/SurveyAiEditing";
import { surveyRuntime } from "../src/experiences/runtime/SurveyRuntimeProvider";

if (typeof window !== "undefined") {
  window.__movcuesLegacySurveyEditor__ = { SurveyEditor, applySurveyAiProposal, surveyAiContext };
  window.__movcuesSurveyRuntime__ = surveyRuntime;
}

// Unit suites use explicit fetch mocks. Never let an async cleanup or a missing
// mock send analytics or customer responses to the SDK's default API endpoint.
globalThis.fetch = async () => { throw new Error('Unit-test HTTP requires an explicit fetch mock.'); };
