import postcss from "postcss";
import { applyEditorAiProposal } from "./editor/AiEditing";
import { aiDocumentContext, applySourceMarkup, isSourceAuthored, sourceContext } from "./editor/SourceAuthoring";
import { remapSourceSelector } from "./editor/SourceStyles";
import {
  applyOnsiteDocument, cloneOnsite, createOnsiteSurveyDocument, duplicateDocument, emptyCell, findCell, listBlocks,
  onsiteDocumentFromBuilder, onsiteId, parentCell, removeCell, sanitizeRichText, validateOnsiteDocument, validateOnsiteSurveyDocument,
} from "./onsite/OnsiteDocument";
import { surveyBranchErrors } from "./survey/SurveyLogic";
import { QUESTION_TYPES, surveyQuestionErrors } from "./survey/SurveyMarkup";
import { EditorModeController } from "./editor/EditorModeController";
import type { EditorRuntime } from "./runtimeInterfaces";

const runtime: EditorRuntime = {
  createController: (apiBase) => new EditorModeController(apiBase),
};

window.__movcuesEditorRuntime__ = runtime;

// The legacy survey IIFE runs after the editor and reuses its compiler and PostCSS.
Object.assign(window, {
  MovcuesLegacySurveyServices: {
    postcss,
    ai: { applyEditorAiProposal },
    source: { aiDocumentContext, applySourceMarkup, isSourceAuthored, sourceContext },
    styles: { remapSourceSelector },
    documents: {
      applyOnsiteDocument, cloneOnsite, createOnsiteSurveyDocument, duplicateDocument, emptyCell, findCell, listBlocks,
      onsiteDocumentFromBuilder, onsiteId, parentCell, removeCell, sanitizeRichText, validateOnsiteDocument, validateOnsiteSurveyDocument,
    },
    markup: { QUESTION_TYPES, surveyQuestionErrors },
    logic: { surveyBranchErrors },
  },
});
