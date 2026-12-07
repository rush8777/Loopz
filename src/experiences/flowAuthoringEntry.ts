import type { CompositionSelection } from "./editor/OnsiteCompositionEditor";
import { applyEditorAiProposal, applyGuideAiProposal, editorAiContext, guideAiContext, type EditorAiProposal } from "./editor/AiEditing";
import { applyChecklistAiProposal, checklistAiContext, type ChecklistAiProposal } from "./editor/ChecklistAiEditing";
import { applySurveyAiProposal, surveyAiContext, type SurveyAiProposal } from "./editor/SurveyAiEditing";
import { applyOnsiteDocument, cloneOnsite, onsiteDocumentFromBuilder } from "./onsite/OnsiteDocument";
import { isSourceAuthored } from "./editor/SourceAuthoring";
import type { EditorChecklistDefinition, EditorDefinition, EditorDraft, WidgetType } from "./types";

type Definition = EditorDefinition | EditorChecklistDefinition;
type Experience = Pick<EditorDraft["experience"], "id" | "name" | "widgetType">;
type References = NonNullable<EditorDraft["references"]>;
type Scope = { kind: "widget" } | { kind: "step" | "flow"; stepId: string };
type Proposal = (EditorAiProposal | ChecklistAiProposal | SurveyAiProposal) & {
  presentations?: Array<{ stepId?: string; css: string }>;
};

export function flowAiContext(experience: Experience, definition: Definition, revision: number, scope: Scope, references: References, selection: CompositionSelection = { kind: "step", label: "Selected design" }) {
  const editing = { id: experience.id, name: experience.name, builderMode: "onsite" as const };
  const stepId = scope.kind === "widget" ? undefined : scope.stepId;
  const context = "steps" in definition && stepId
    ? guideAiContext({ experience: editing, revision, guide: definition, currentStepId: stepId, selection, scope: scope.kind === "flow" ? "guide" : "step" })
    : "items" in definition
      ? checklistAiContext({ experience: editing, revision, checklist: definition, references, selection, currentView: "expanded" })
      : "survey" in definition && definition.survey && stepId
        ? surveyAiContext({ experience: editing, revision, definition, currentStepId: stepId, selection, scope: scope.kind === "flow" ? "survey" : "step" })
        : widgetContext(experience, definition, selection);
  const { source: _source, ...composition } = context;
  return composition;
}

function widgetContext(experience: Experience, definition: Definition, selection: CompositionSelection) {
  const builder = "builder" in definition ? definition.builder : undefined;
  const document = onsiteDocumentFromBuilder(builder);
  if (!document || isSourceAuthored(builder)) throw new Error("Choose a widget with an editable cell composition.");
  return editorAiContext({ experience: { id: experience.id, name: experience.name, widgetType: experience.widgetType, builderMode: "onsite" }, selection, document });
}

// Dashboard-only adapter for the same typed operations used by the on-site editor.
export function applyFlowAiProposal(definition: Definition, widgetType: WidgetType | null, scope: Scope, proposal: Proposal, references: References): Definition {
  const result = proposal.operations.length ? applyComposition(definition, widgetType, scope, proposal, references) : cloneOnsite(definition);
  for (const style of proposal.presentations ?? []) {
    const builder = "steps" in result ? result.steps.find(step => step.id === style.stepId)?.builder
      : "survey" in result && result.survey ? result.survey.steps.find(step => step.id === style.stepId)?.builder
      : !style.stepId ? result.builder : undefined;
    if (!builder || scope.kind === "step" && style.stepId !== scope.stepId || scope.kind === "widget" && style.stepId) {
      throw new Error("The presentation target changed.");
    }
    builder.projectData = { ...builder.projectData, widgetPresentation: { version: 1, css: style.css } };
  }
  return result;
}

function applyComposition(definition: Definition, widgetType: WidgetType | null, scope: Scope, proposal: Proposal, references: References): Definition {
  if ("steps" in definition) return applyGuideAiProposal(definition, proposal as EditorAiProposal).guide;
  if ("items" in definition) return applyChecklistAiProposal(definition, proposal as ChecklistAiProposal, references).definition;
  if (definition.survey) {
    const next = applySurveyAiProposal(definition, proposal as SurveyAiProposal).definition;
    if (scope.kind === "step" && next.survey) {
      next.survey.steps = next.survey.steps.map((step, index) => step.id === scope.stepId ? step : definition.survey!.steps[index]);
    }
    return next;
  }
  if (!widgetType || !definition.builder) throw new Error("The widget composition is unavailable.");
  const result = cloneOnsite(definition);
  const builder = result.builder!;
  const document = onsiteDocumentFromBuilder(builder);
  if (!document || isSourceAuthored(builder)) throw new Error("The widget composition is unavailable.");
  result.content = applyOnsiteDocument(builder, applyEditorAiProposal(document, proposal as EditorAiProposal), widgetType).content;
  return result;
}
