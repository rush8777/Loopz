import { a as applyEditorAiProposal } from "./AiEditing-DmPK7063.js";
import { c as cloneOnsite, a as applySourceMarkup, o as onsiteId, L as applyOnsiteDocument, U as createOnsiteSurveyDocument, T as duplicateSurveyStep, f as sourceContext, M as aiDocumentContext, F as listBlocks, q as onsiteDocumentFromBuilder, u as validateOnsiteDocument, w as validateOnsiteSurveyDocument, J as surveyQuestionErrors, K as sanitizeRichText, d as parentCell, j as emptyCell, G as removeCell } from "./SurveyEditing-CrpIeS35.js";
import { b as surveyBranchErrors } from "./SurveyLogic-tBHPXudV.js";
const text = (value, max) => sanitizeRichText(value.trim().slice(0, max).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]));
const isDocumentOperation = (operation) => ["update_text", "update_block", "update_cell", "update_button_action", "insert_block", "remove_cell", "duplicate_cell", "move_cell"].includes(operation.type);
function questionFromInput(input, id = onsiteId("question")) {
  var _a;
  const base = { id, label: input.label.trim().slice(0, 500), required: input.required ?? false };
  if (input.type === "single_choice" || input.type === "multiple_choice") return { ...base, type: input.type, options: input.options.map((option) => ({ id: onsiteId("option"), label: option.label.trim().slice(0, 200) })) };
  if (input.type === "short_text" || input.type === "long_text") return { ...base, type: input.type, placeholder: ((_a = input.placeholder) == null ? void 0 : _a.slice(0, 500)) ?? "", maxLength: input.maxLength ?? (input.type === "short_text" ? 200 : 2e3) };
  if (input.type === "rating") return { ...base, type: input.type, min: input.min, max: input.max };
  return { ...base, type: "nps" };
}
function documentFor(step) {
  const document = onsiteDocumentFromBuilder(step.builder);
  if (!document || document.schemaVersion !== 3 || !step.builder) throw new Error(`Survey step ${step.id} has no editable schema-v3 document.`);
  return document;
}
function referenceCell(document, questionId) {
  let result = null;
  const walk = (cell) => {
    var _a, _b;
    if (((_a = cell.block) == null ? void 0 : _a.type) === "question" && cell.block.questionId === questionId) result = cell;
    (_b = cell.children) == null ? void 0 : _b.forEach(walk);
  };
  walk(document.root);
  return result;
}
function controlsCell(document) {
  let result = null;
  const walk = (cell) => {
    var _a, _b;
    if (((_a = cell.block) == null ? void 0 : _a.type) === "survey_controls") result = cell;
    (_b = cell.children) == null ? void 0 : _b.forEach(walk);
  };
  walk(document.root);
  return result;
}
function insertQuestionReference(document, questionId, afterQuestionId) {
  const target = afterQuestionId ? referenceCell(document, afterQuestionId) : controlsCell(document);
  if (!target) throw new Error("Survey question insertion point no longer exists.");
  const parent = parentCell(document, target.id);
  if (!(parent == null ? void 0 : parent.children)) throw new Error("Survey question insertion point is invalid.");
  const index = parent.children.indexOf(target) + (afterQuestionId ? 1 : 0);
  parent.children.splice(index, 0, { ...emptyCell({ id: onsiteId("block"), type: "question", questionId, fontSize: 14 }), sizing: { mode: "hug" } });
}
function removeQuestionReference(document, questionId) {
  const cell = referenceCell(document, questionId);
  if (!cell || !removeCell(document, cell.id)) throw new Error("Survey question reference no longer exists.");
}
function moveQuestionReference(document, questionId, beforeQuestionId) {
  const source = referenceCell(document, questionId), target = beforeQuestionId ? referenceCell(document, beforeQuestionId) : controlsCell(document);
  if (!source || !target || source === target) throw new Error("Survey question move target is invalid.");
  const from = parentCell(document, source.id), to = parentCell(document, target.id);
  if (!(from == null ? void 0 : from.children) || !(to == null ? void 0 : to.children)) throw new Error("Survey question move target is invalid.");
  from.children.splice(from.children.indexOf(source), 1);
  to.children.splice(to.children.indexOf(target), 0, source);
}
function setStepCopy(step, patch, submitLabel) {
  const document = documentFor(step), blocks = listBlocks(document.root);
  if (patch.heading !== void 0) {
    step.content.heading = patch.heading.trim().slice(0, 500);
    const block = blocks.find((value) => value.type === "heading");
    if ((block == null ? void 0 : block.type) === "heading") block.html = text(patch.heading, 500);
  }
  if (patch.body !== void 0) {
    step.content.body = patch.body.trim().slice(0, 1e4);
    const block = blocks.find((value) => value.type === "text");
    if ((block == null ? void 0 : block.type) === "text") block.html = text(patch.body, 1e4);
  }
  step.content = applyOnsiteDocument(step.builder, document, "survey", { questions: step.questions, submitLabel }).content;
}
function compileStep(step, submitLabel) {
  const document = documentFor(step), generic = validateOnsiteDocument(document), survey = validateOnsiteSurveyDocument(document, { questions: step.questions });
  const errors = [...surveyQuestionErrors(step.questions), ...generic.errors, ...survey];
  if (errors.length) throw new Error(errors.join(" "));
  step.content = applyOnsiteDocument(step.builder, document, "survey", { questions: step.questions, submitLabel }).content;
}
function referencedByBranch(survey, predicate) {
  return survey.steps.some((step) => {
    var _a;
    return (_a = step.branching) == null ? void 0 : _a.rules.some(predicate);
  });
}
function ensureSurvey(definition) {
  if (!definition.survey) throw new Error("This definition is not a Survey.");
  return definition.survey;
}
function applySurveyAiProposal(source, proposal) {
  var _a, _b, _c, _d;
  if (!proposal.operations.length || proposal.operations.length > 30) throw new Error("AI proposal has an invalid operation count.");
  const definition = cloneOnsite(source), survey = ensureSurvey(definition), affected = /* @__PURE__ */ new Set(), warnings = [], withinStep = /* @__PURE__ */ new Map();
  const step = (id) => {
    const value = survey.steps.find((item) => item.id === id);
    if (!value) throw new Error(`Survey step no longer exists: ${id}`);
    return value;
  };
  const question = (owner, id) => {
    const value = owner.questions.find((item) => item.id === id);
    if (!value) throw new Error(`Survey question no longer exists: ${id}`);
    return value;
  };
  const replacement = proposal.operations.find((operation) => operation.type === "replace_markup");
  if (replacement) {
    if (proposal.operations.length !== 1 || !replacement.stepId) throw new Error("A Survey source replacement must be one atomic step-scoped operation.");
    const owner = step(replacement.stepId);
    if (!owner.builder) throw new Error("Survey step has no builder source.");
    applySourceMarkup(owner.builder, owner.content, replacement, { widgetType: "survey", guide: false, survey: { questions: owner.questions } });
    const branchErrors2 = surveyBranchErrors(survey);
    if (branchErrors2.length) throw new Error(branchErrors2.join(" "));
    return { definition, affectedStepIds: [owner.id], order: survey.steps.map((value) => value.id), warnings: ["This Survey step now uses Source mode; its protected questions and controls remain canonical."] };
  }
  for (const operation of proposal.operations) {
    if (isDocumentOperation(operation)) {
      if (!operation.stepId) throw new Error("Survey layout operations require a stable step ID.");
      step(operation.stepId);
      withinStep.set(operation.stepId, [...withinStep.get(operation.stepId) ?? [], operation]);
      affected.add(operation.stepId);
      continue;
    }
    if (operation.type === "add_survey_step") {
      if (survey.steps.length >= 20) throw new Error("A Survey can contain up to 20 steps.");
      const questions = (operation.questions ?? []).map((value) => questionFromInput(value));
      const created = { id: onsiteId("step"), content: { heading: operation.heading.trim().slice(0, 500), body: ((_a = operation.body) == null ? void 0 : _a.trim().slice(0, 1e4)) ?? "" }, questions, builder: { version: 1, projectData: {}, html: "", css: "" } };
      created.content = applyOnsiteDocument(created.builder, createOnsiteSurveyDocument(questions, created.content), "survey", { questions, submitLabel: survey.submitLabel }).content;
      const index = operation.afterStepId ? survey.steps.findIndex((value) => value.id === operation.afterStepId) : survey.steps.length - 1;
      if (operation.afterStepId && index < 0) throw new Error("Survey step insertion point no longer exists.");
      survey.steps.splice(index + 1, 0, created);
      affected.add(created.id);
    } else if (operation.type === "duplicate_survey_step") {
      if (survey.steps.length >= 20) throw new Error("A Survey can contain up to 20 steps.");
      const original = step(operation.stepId), copy = duplicateSurveyStep(original, survey.submitLabel);
      const index = operation.afterStepId ? survey.steps.findIndex((value) => value.id === operation.afterStepId) : survey.steps.indexOf(original);
      if (index < 0) throw new Error("Survey step insertion point no longer exists.");
      survey.steps.splice(index + 1, 0, copy);
      affected.add(copy.id);
    } else if (operation.type === "remove_survey_step") {
      if (survey.steps.length <= 1) throw new Error("The final Survey step cannot be removed.");
      const inbound = referencedByBranch(survey, (rule) => rule.nextStepId === operation.stepId);
      if (inbound && !operation.removeBranchRules) throw new Error("This step is a branch destination. Explicitly allow removal of dependent branch rules.");
      if (inbound) {
        survey.steps.forEach((value) => {
          if (value.branching) {
            value.branching.rules = value.branching.rules.filter((rule) => rule.nextStepId !== operation.stepId);
            if (value.branching.defaultNextStepId === operation.stepId) delete value.branching.defaultNextStepId;
          }
        });
        warnings.push("Dependent branch destinations were removed with the Survey step.");
      }
      survey.steps.splice(survey.steps.indexOf(step(operation.stepId)), 1);
      affected.add(operation.stepId);
      warnings.push("A Survey step and its questions were removed.");
    } else if (operation.type === "move_survey_step") {
      const value = step(operation.stepId);
      survey.steps.splice(survey.steps.indexOf(value), 1);
      const index = operation.beforeStepId ? survey.steps.findIndex((item) => item.id === operation.beforeStepId) : survey.steps.length;
      if (index < 0) throw new Error("Survey step move destination no longer exists.");
      survey.steps.splice(index, 0, value);
      affected.add(value.id);
      warnings.push("Survey step order changed; branch paths were revalidated.");
    } else if (operation.type === "update_survey_step") setStepCopy(step(operation.stepId), operation.patch, survey.submitLabel), affected.add(operation.stepId);
    else if (operation.type === "add_survey_question") {
      const owner = step(operation.stepId);
      if (owner.questions.length >= 20) throw new Error("A Survey step can contain up to 20 questions.");
      if (operation.afterQuestionId) question(owner, operation.afterQuestionId);
      const created = questionFromInput(operation.question), index = operation.afterQuestionId ? owner.questions.findIndex((value) => value.id === operation.afterQuestionId) + 1 : owner.questions.length;
      owner.questions.splice(index, 0, created);
      insertQuestionReference(documentFor(owner), created.id, operation.afterQuestionId);
      affected.add(owner.id);
    } else if (operation.type === "duplicate_survey_question") {
      const owner = step(operation.stepId);
      if (owner.questions.length >= 20) throw new Error("A Survey step can contain up to 20 questions.");
      const original = question(owner, operation.questionId), copy = cloneOnsite(original);
      copy.id = onsiteId("question");
      if (copy.type === "single_choice" || copy.type === "multiple_choice") copy.options.forEach((value) => {
        value.id = onsiteId("option");
      });
      const afterId = operation.afterQuestionId ?? original.id;
      question(owner, afterId);
      owner.questions.splice(owner.questions.findIndex((value) => value.id === afterId) + 1, 0, copy);
      insertQuestionReference(documentFor(owner), copy.id, afterId);
      affected.add(owner.id);
    } else if (operation.type === "remove_survey_question") {
      const owner = step(operation.stepId);
      question(owner, operation.questionId);
      const dependent = (_b = owner.branching) == null ? void 0 : _b.rules.some((rule) => rule.questionId === operation.questionId);
      if (dependent && !operation.removeBranchRules) throw new Error("This question controls branching. Explicitly allow removal of dependent branch rules.");
      if (dependent) {
        owner.branching.rules = owner.branching.rules.filter((rule) => rule.questionId !== operation.questionId);
        warnings.push("Dependent branch rules were removed with the Survey question.");
      }
      owner.questions = owner.questions.filter((value) => value.id !== operation.questionId);
      removeQuestionReference(documentFor(owner), operation.questionId);
      affected.add(owner.id);
      warnings.push("A Survey question and any collected value for it were removed.");
    } else if (operation.type === "move_survey_question") {
      const owner = step(operation.stepId), value = question(owner, operation.questionId);
      if (operation.beforeQuestionId) question(owner, operation.beforeQuestionId);
      owner.questions.splice(owner.questions.indexOf(value), 1);
      const index = operation.beforeQuestionId ? owner.questions.findIndex((item) => item.id === operation.beforeQuestionId) : owner.questions.length;
      owner.questions.splice(index, 0, value);
      moveQuestionReference(documentFor(owner), value.id, operation.beforeQuestionId);
      affected.add(owner.id);
    } else if (operation.type === "update_survey_question") {
      const owner = step(operation.stepId), value = question(owner, operation.questionId), patch = operation.patch;
      if (patch.label !== void 0) value.label = patch.label.trim().slice(0, 500);
      if (patch.required !== void 0) value.required = patch.required;
      if (value.type === "short_text" || value.type === "long_text") {
        if (patch.placeholder !== void 0) value.placeholder = patch.placeholder.slice(0, 500);
        if (patch.maxLength !== void 0) value.maxLength = patch.maxLength;
      }
      if (value.type === "rating") {
        if (patch.min !== void 0) value.min = patch.min;
        if (patch.max !== void 0) value.max = patch.max;
      }
      affected.add(owner.id);
    } else if (operation.type === "change_survey_question_type") {
      const owner = step(operation.stepId), value = question(owner, operation.questionId), replacement2 = questionFromInput(operation.question, value.id), oldRules = ((_c = owner.branching) == null ? void 0 : _c.rules) ?? [];
      owner.questions.splice(owner.questions.indexOf(value), 1, replacement2);
      const invalid = surveyBranchErrors(survey);
      if (invalid.length && oldRules.some((rule) => rule.questionId === value.id)) {
        if (!operation.removeInvalidBranchRules) throw new Error("Changing this question type invalidates branching. Explicitly allow removal of dependent rules.");
        owner.branching.rules = oldRules.filter((rule) => rule.questionId !== value.id);
        warnings.push("Branch rules using the converted question were removed.");
      }
      warnings.push(`Question type changed from ${value.type} to ${replacement2.type}; existing answers may no longer be comparable.`);
      affected.add(owner.id);
    } else if (["add_survey_option", "update_survey_option", "remove_survey_option", "move_survey_option"].includes(operation.type)) {
      const op = operation, owner = step(op.stepId), value = question(owner, op.questionId);
      if (value.type !== "single_choice" && value.type !== "multiple_choice") throw new Error("Options are available only on choice questions.");
      if (op.type === "add_survey_option") {
        if (value.options.length >= 20) throw new Error("A choice question supports up to 20 options.");
        const index = op.afterOptionId ? value.options.findIndex((item) => item.id === op.afterOptionId) + 1 : value.options.length;
        if (op.afterOptionId && index === 0) throw new Error("Survey option insertion point no longer exists.");
        value.options.splice(index, 0, { id: onsiteId("option"), label: op.label.trim().slice(0, 200) });
      } else {
        const index = value.options.findIndex((item) => item.id === op.optionId);
        if (index < 0) throw new Error("Survey option no longer exists.");
        if (op.type === "update_survey_option") value.options[index].label = op.label.trim().slice(0, 200);
        else if (op.type === "move_survey_option") {
          const [item] = value.options.splice(index, 1), destination = op.beforeOptionId ? value.options.findIndex((option) => option.id === op.beforeOptionId) : value.options.length;
          if (destination < 0) throw new Error("Survey option move destination no longer exists.");
          value.options.splice(destination, 0, item);
        } else {
          const dependent = (_d = owner.branching) == null ? void 0 : _d.rules.some((rule) => rule.questionId === value.id && rule.value === op.optionId);
          if (dependent && !op.removeBranchRules) throw new Error("This option controls branching. Explicitly allow removal of dependent branch rules.");
          if (dependent) {
            owner.branching.rules = owner.branching.rules.filter((rule) => !(rule.questionId === value.id && rule.value === op.optionId));
            warnings.push("Dependent branch rules were removed with the Survey option.");
          }
          value.options.splice(index, 1);
          warnings.push("A Survey option and its answer value were removed.");
        }
      }
      affected.add(owner.id);
    } else if (operation.type === "update_survey_branching") {
      const owner = step(operation.stepId);
      owner.branching = operation.branching ? cloneOnsite(operation.branching) : void 0;
      affected.add(owner.id);
      warnings.push("Survey branching changed; visitor paths may differ.");
    } else if (operation.type === "remove_survey_branch_rule") {
      const owner = step(operation.stepId);
      if (!owner.branching || operation.ruleIndex < 0 || operation.ruleIndex >= owner.branching.rules.length) throw new Error("Survey branch rule no longer exists.");
      owner.branching.rules.splice(operation.ruleIndex, 1);
      affected.add(owner.id);
      warnings.push("A Survey branch rule was removed.");
    } else if (operation.type === "update_survey_configuration") {
      Object.assign(survey, cloneOnsite(operation.patch));
      if (operation.patch.submitLabel !== void 0) survey.submitLabel = operation.patch.submitLabel.trim().slice(0, 80);
      warnings.push("Survey-wide configuration changed.");
    } else throw new Error("Unsupported Survey AI operation.");
  }
  for (const [stepId, operations] of withinStep) {
    const owner = step(stepId), document = applyEditorAiProposal(documentFor(owner), { summary: proposal.summary, operations });
    owner.content = applyOnsiteDocument(owner.builder, document, "survey", { questions: owner.questions, submitLabel: survey.submitLabel }).content;
    affected.add(stepId);
  }
  if (survey.steps.length < 1 || survey.steps.length > 20) throw new Error("A Survey must contain 1–20 steps.");
  const ids = /* @__PURE__ */ new Set();
  for (const owner of survey.steps) {
    if (ids.has(owner.id)) throw new Error("Survey step IDs must be unique.");
    ids.add(owner.id);
    for (const value of owner.questions) {
      if (ids.has(value.id)) throw new Error("Survey question IDs must be unique.");
      ids.add(value.id);
      if (value.type === "single_choice" || value.type === "multiple_choice") for (const option of value.options) {
        if (ids.has(option.id)) throw new Error("Survey option IDs must be unique.");
        ids.add(option.id);
      }
    }
    compileStep(owner, survey.submitLabel);
  }
  const branchErrors = surveyBranchErrors(survey);
  if (branchErrors.length) throw new Error(branchErrors.join(" "));
  return { definition, affectedStepIds: [...affected], order: survey.steps.map((value) => value.id), warnings };
}
function surveyAiContext(input) {
  const survey = ensureSurvey(input.definition), current = survey.steps.find((step) => step.id === input.currentStepId);
  if (!current) throw new Error("Current Survey step no longer exists.");
  const document = documentFor(current);
  return {
    experience: { ...input.experience, kind: "widget", widgetType: "survey" },
    revision: input.revision,
    scope: input.scope ?? (input.selection.kind === "step" ? "survey" : "step"),
    currentStepId: current.id,
    selection: cloneOnsite(input.selection),
    configuration: { showProgress: survey.showProgress, allowBack: survey.allowBack, submitLabel: survey.submitLabel },
    steps: survey.steps.map((step) => ({ id: step.id, heading: step.content.heading, body: step.content.body, questions: cloneOnsite(step.questions), branching: cloneOnsite(step.branching) })),
    currentDocument: aiDocumentContext({ schemaVersion: document.schemaVersion, id: document.id, root: document.root }),
    ...current.builder ? { source: sourceContext(current.builder, false) } : {},
    targeting: cloneOnsite(input.definition.targeting),
    visualTheme: cloneOnsite(input.definition.visualTheme)
  };
}
export {
  applySurveyAiProposal,
  surveyAiContext
};
//# sourceMappingURL=SurveyAiEditing-DHhFguNk.js.map
