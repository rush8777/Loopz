import { SurveyEditor } from "./editor/SurveyEditor";
import { applySurveyAiProposal, surveyAiContext } from "./editor/SurveyAiEditing";
import type { LegacySurveyEditor } from "./editor/LegacySurveyEditor";

const legacySurveyEditor: LegacySurveyEditor = { SurveyEditor, applySurveyAiProposal, surveyAiContext };
window.__movcuesLegacySurveyEditor__ = legacySurveyEditor;
