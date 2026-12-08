import { o as onsiteDocumentFromBuilder, l as listBlocks, c as cloneOnsite, s as sourceContext, M as aiDocumentContext, w as findBlock, k as findCell, I as removeCell, D as duplicateCell, v as validateOnsiteDocument, e as applySourceMarkup, m as onsiteId, b as applyOnsiteDocument, N as duplicateDocument, g as parentCell, R as createOnsiteDocument, a as sanitizeRichText, r as createBlock, q as emptyCell, C as insertAdjacentCell } from "./SurveyEditing-BJr-T8zK.js";
import { J as getGuideStepPattern, D as guideStepRequiresTarget, K as guideStepConfigurationErrors } from "./module-B3lMiC6f.js";
const BLOCK_PATCH_KEYS = /* @__PURE__ */ new Set(["align", "fontSize", "weight", "lineHeight", "color", "label", "variant", "background", "width", "paddingX", "paddingY", "radius", "alt", "fit", "size", "thickness", "icon"]);
const CELL_PATCH_KEYS = /* @__PURE__ */ new Set(["direction", "sizing", "align", "justify", "gap", "padding", "responsiveStack", "style"]);
const plainText = (value) => sanitizeRichText(value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]));
function patchBlock(block, patch) {
  for (const key of Object.keys(patch)) if (!BLOCK_PATCH_KEYS.has(key)) throw new Error(`Unsupported block property: ${key}`);
  if ((block.type === "heading" || block.type === "text") && ("fontSize" in patch || "lineHeight" in patch || "weight" in patch)) block.inheritTypography = false;
  if (block.type === "button" && "radius" in patch) block.inheritRadius = false;
  Object.assign(block, cloneOnsite(patch));
}
function patchCell(cell, patch) {
  for (const key of Object.keys(patch)) if (!CELL_PATCH_KEYS.has(key)) throw new Error(`Unsupported cell property: ${key}`);
  const { style, ...properties } = cloneOnsite(patch);
  if (style !== void 0) {
    if (!style || typeof style !== "object" || Array.isArray(style)) throw new Error("Invalid cell style patch.");
    cell.style = { ...cell.style, ...style };
  }
  Object.assign(cell, properties);
}
function moveCandidate(document, sourceId, targetId, before = false) {
  if (sourceId === document.root.id || sourceId === targetId) throw new Error("The root cell cannot be moved.");
  const source = findCell(document, sourceId), target = findCell(document, targetId), from = parentCell(document, sourceId);
  if (!source || !target || !(from == null ? void 0 : from.children) || findCell({ ...document, root: source }, targetId)) throw new Error("Invalid move target.");
  from.children.splice(from.children.indexOf(source), 1);
  if (!from.children.length) delete from.children;
  if (!target.block && !target.children) target.children = [source];
  else {
    const to = parentCell(document, targetId);
    if (!(to == null ? void 0 : to.children)) throw new Error("Invalid move target.");
    to.children.splice(to.children.indexOf(target) + (before ? 0 : 1), 0, source);
  }
}
function applyEditorAiProposal(document, proposal) {
  if (document.schemaVersion !== 2 && document.schemaVersion !== 3 && document.schemaVersion !== 4) throw new Error("AI editing requires an on-site document.");
  if (!proposal.operations.length || proposal.operations.length > 30) throw new Error("AI proposal has an invalid operation count.");
  const candidate = cloneOnsite(document);
  for (const operation of proposal.operations) {
    if (operation.type === "replace_markup") throw new Error("Source proposals must be applied to the complete builder.");
    if (operation.type === "update_text") {
      const block = findBlock(candidate, operation.blockId);
      if (!block || block.type !== "heading" && block.type !== "text") throw new Error("Text target no longer exists.");
      block.html = plainText(operation.text.slice(0, 1e4));
    } else if (operation.type === "update_block") {
      const block = findBlock(candidate, operation.blockId);
      if (!block || block.type === "question" || block.type === "survey_controls" || block.type.startsWith("checklist_")) throw new Error("Block target is unavailable.");
      patchBlock(block, operation.patch);
    } else if (operation.type === "update_cell") {
      const cell = findCell(candidate, operation.cellId);
      if (!cell) throw new Error("Cell target no longer exists.");
      patchCell(cell, operation.patch);
    } else if (operation.type === "update_button_action") {
      const block = findBlock(candidate, operation.blockId);
      if ((block == null ? void 0 : block.type) !== "button") throw new Error("Button target no longer exists.");
      block.action = { id: block.action.id, ...cloneOnsite(operation.action) };
    } else if (operation.type === "insert_block") {
      const target = findCell(candidate, operation.targetCellId);
      if (!target) throw new Error("Insert target no longer exists.");
      const block = createBlock(operation.blockType);
      if (operation.text && (block.type === "heading" || block.type === "text")) block.html = plainText(operation.text);
      if (block.type === "image") {
        block.src = operation.src ?? block.src;
        block.alt = operation.alt ?? block.alt;
      }
      if (operation.position === "inside") {
        if (!target.block && !target.children) target.block = block;
        else {
          target.children ?? (target.children = target.block ? [emptyCell(target.block)] : []);
          delete target.block;
          target.children.push(emptyCell(block));
        }
      } else {
        const id = insertAdjacentCell(candidate, target.id, operation.position === "before" ? "top" : "bottom");
        if (!id) throw new Error("Block could not be inserted.");
        findCell(candidate, id).block = block;
      }
    } else if (operation.type === "remove_cell") {
      if (operation.cellId === candidate.root.id || !removeCell(candidate, operation.cellId)) throw new Error("Cell cannot be removed.");
    } else if (operation.type === "duplicate_cell") {
      if (operation.cellId === candidate.root.id || !duplicateCell(candidate, operation.cellId)) throw new Error("Cell cannot be duplicated.");
    } else if (operation.type === "move_cell") moveCandidate(candidate, operation.cellId, operation.targetCellId, operation.before);
    else throw new Error("Unsupported AI operation.");
  }
  const validation = validateOnsiteDocument(candidate);
  if (!validation.valid) throw new Error(validation.errors.join(" "));
  return candidate;
}
function setDocumentCopy(step, heading, body) {
  const document = onsiteDocumentFromBuilder(step.builder);
  if (!document || !step.builder) throw new Error(`Step ${step.id} has no editable on-site document.`);
  const blocks = listBlocks(document.root);
  const headingBlock = blocks.find((block) => block.type === "heading");
  if (heading !== void 0 && (headingBlock == null ? void 0 : headingBlock.type) === "heading") headingBlock.html = plainText(heading.slice(0, 160));
  const bodyBlock = blocks.find((block) => block.type === "text");
  if (body !== void 0 && (bodyBlock == null ? void 0 : bodyBlock.type) === "text") bodyBlock.html = plainText(body.slice(0, 1e4));
  const compiled = applyOnsiteDocument(step.builder, document, getGuideStepPattern(step));
  step.content = compiled.content;
}
function newGuideStep(operation) {
  var _a;
  const document = createOnsiteDocument(true), builder = { version: 1, projectData: {}, html: "", css: "" };
  const step = { id: onsiteId("step"), label: ((_a = operation.label) == null ? void 0 : _a.trim().slice(0, 80)) || (operation.pattern === "modal" ? "Modal step" : "Anchored step"), pattern: operation.pattern, content: { heading: "", body: "" }, builder, advance: { type: "button" }, behavior: operation.pattern === "modal" ? { dismissible: true, layer: { mode: "always_on_top" } } : { placement: "auto", alignment: "center", offset: 8, pointer: { enabled: true, size: 10 }, dismissible: true, layer: { mode: "auto" } } };
  applyOnsiteDocument(builder, document, operation.pattern);
  setDocumentCopy(step, operation.heading, operation.body);
  return step;
}
function normalizePattern(step, pattern) {
  var _a, _b, _c;
  step.pattern = pattern;
  if (pattern === "modal") {
    delete step.target;
    (_a = step.presentation) == null ? true : delete _a.missingTarget;
    if (((_b = step.advance) == null ? void 0 : _b.type) === "element_click" || ((_c = step.advance) == null ? void 0 : _c.type) === "element_hover") step.advance = { type: "button" };
    step.behavior = { dismissible: step.behavior.dismissible ?? true, backdrop: step.behavior.backdrop, backdropOpacity: step.behavior.backdropOpacity, closeOnBackdrop: step.behavior.closeOnBackdrop, layer: step.behavior.layer ?? { mode: "always_on_top" } };
  } else step.behavior = { placement: step.behavior.placement ?? "auto", alignment: step.behavior.alignment ?? "center", offset: step.behavior.offset ?? 8, pointer: step.behavior.pointer ?? { enabled: true, size: 10 }, dismissible: step.behavior.dismissible ?? true, layer: step.behavior.layer ?? { mode: "auto" } };
  if (step.builder) {
    const document = onsiteDocumentFromBuilder(step.builder);
    if (document) step.content = applyOnsiteDocument(step.builder, document, pattern).content;
  }
}
function withPageRuleIds(rules) {
  return rules.map((rule) => ({ ...cloneOnsite(rule), id: onsiteId("cell") }));
}
function applyGuideAiProposal(source, proposal, resolvedTargets = /* @__PURE__ */ new Map()) {
  var _a;
  if (!proposal.operations.length || proposal.operations.length > 30) throw new Error("AI proposal has an invalid operation count.");
  const guide = cloneOnsite(source), affected = /* @__PURE__ */ new Set(), withinStep = /* @__PURE__ */ new Map();
  const step = (id) => {
    const value = guide.steps.find((item) => item.id === id);
    if (!value) throw new Error(`Guide step no longer exists: ${id}`);
    return value;
  };
  const replacement = proposal.operations.find((operation) => operation.type === "replace_markup");
  if (replacement) {
    if (proposal.operations.length !== 1 || !replacement.stepId) throw new Error("A source replacement must be one atomic step-scoped operation.");
    const owner = step(replacement.stepId);
    if (!owner.builder) throw new Error("Guide step has no builder source.");
    if (replacement.widthPx !== void 0) {
      if (getGuideStepPattern(owner) !== "modal") throw new Error("Only modal source replacements can change the outer width.");
      owner.size = { width: { mode: "fixed", value: replacement.widthPx }, height: ((_a = owner.size) == null ? void 0 : _a.height) ?? { mode: "auto" } };
    }
    applySourceMarkup(owner.builder, owner.content, replacement, { widgetType: getGuideStepPattern(owner), guide: true });
    return { guide, affectedStepIds: [owner.id], order: guide.steps.map((value) => value.id), warnings: ["This source design remains visually editable; Undo restores the complete prior step."] };
  }
  proposal.operations.forEach((operation, operationIndex) => {
    var _a2, _b, _c, _d, _e;
    if (["update_text", "update_block", "update_cell", "update_button_action", "insert_block", "remove_cell", "duplicate_cell", "move_cell"].includes(operation.type)) {
      const documentOperation = operation;
      if (!documentOperation.stepId) throw new Error("Within-step operations require a stable step ID.");
      step(documentOperation.stepId);
      withinStep.set(documentOperation.stepId, [...withinStep.get(documentOperation.stepId) ?? [], documentOperation]);
      affected.add(documentOperation.stepId);
      return;
    }
    const guideOperation = operation;
    if (guideOperation.type === "add_guide_step") {
      if (guide.steps.length >= 20) throw new Error("A Guide can contain up to 20 steps.");
      const created = newGuideStep(guideOperation), after = guideOperation.afterStepId ? guide.steps.findIndex((item) => item.id === guideOperation.afterStepId) : guide.steps.length - 1;
      if (guideOperation.afterStepId && after < 0) throw new Error("The requested insertion step no longer exists.");
      guide.steps.splice(after + 1, 0, created);
      affected.add(created.id);
    } else if (guideOperation.type === "duplicate_guide_step") {
      if (guide.steps.length >= 20) throw new Error("A Guide can contain up to 20 steps.");
      const original = step(guideOperation.stepId), copy = cloneOnsite(original);
      copy.id = onsiteId("step");
      copy.label = ((_a2 = guideOperation.label) == null ? void 0 : _a2.trim().slice(0, 80)) || `${original.label || original.content.heading || "Step"} copy`;
      const document = onsiteDocumentFromBuilder(copy.builder);
      if (document && copy.builder) copy.content = applyOnsiteDocument(copy.builder, duplicateDocument(document), getGuideStepPattern(copy)).content;
      setDocumentCopy(copy, guideOperation.heading, guideOperation.body);
      const after = guideOperation.afterStepId ? guide.steps.findIndex((item) => item.id === guideOperation.afterStepId) : guide.steps.indexOf(original);
      if (after < 0) throw new Error("The requested insertion step no longer exists.");
      guide.steps.splice(after + 1, 0, copy);
      affected.add(copy.id);
    } else if (guideOperation.type === "remove_guide_step") {
      if (guide.steps.length <= 1) throw new Error("The final Guide step cannot be removed.");
      const index = guide.steps.findIndex((item) => item.id === guideOperation.stepId);
      if (index < 0) throw new Error("Guide step no longer exists.");
      guide.steps.splice(index, 1);
      affected.add(guideOperation.stepId);
    } else if (guideOperation.type === "move_guide_step") {
      const value = step(guideOperation.stepId), from = guide.steps.indexOf(value);
      guide.steps.splice(from, 1);
      const before = guideOperation.beforeStepId ? guide.steps.findIndex((item) => item.id === guideOperation.beforeStepId) : guide.steps.length;
      if (before < 0) throw new Error("Move destination no longer exists.");
      guide.steps.splice(before, 0, value);
      affected.add(value.id);
    } else if (guideOperation.type === "update_guide_step") {
      const value = step(guideOperation.stepId);
      if (guideOperation.patch.label !== void 0) value.label = guideOperation.patch.label.trim().slice(0, 80) || void 0;
      if (guideOperation.patch.pattern) normalizePattern(value, guideOperation.patch.pattern);
      affected.add(value.id);
    } else if (guideOperation.type === "update_guide_step_behavior") {
      const value = step(guideOperation.stepId);
      Object.assign(value.behavior, cloneOnsite(guideOperation.patch));
      affected.add(value.id);
    } else if (guideOperation.type === "update_guide_advance") {
      const value = step(guideOperation.stepId);
      if ((guideOperation.advance.type === "element_click" || guideOperation.advance.type === "element_hover") && !guideStepRequiresTarget(value)) throw new Error("Website interaction advancement requires an Anchored Card step.");
      const target = ((_b = value.advance) == null ? void 0 : _b.type) === "element_click" || ((_c = value.advance) == null ? void 0 : _c.type) === "element_hover" ? value.advance.target : void 0;
      const advance = cloneOnsite(guideOperation.advance);
      value.advance = advance.type === "route" ? { ...advance, pageRules: withPageRuleIds(advance.pageRules) } : { ...advance, ...target ? { target } : {} };
      affected.add(value.id);
    } else if (guideOperation.type === "update_guide_presentation") {
      const value = step(guideOperation.stepId), { missingTarget, ...presentationPatch } = cloneOnsite(guideOperation.presentation);
      value.presentation = { ...value.presentation, ...presentationPatch, ...missingTarget && { missingTarget } };
      if (missingTarget === null && value.presentation) delete value.presentation.missingTarget;
      affected.add(value.id);
    } else if (guideOperation.type === "update_guide_targeting") {
      const patch = cloneOnsite(guideOperation.patch);
      Object.assign(guide.targeting, patch, patch.pageRules ? { pageRules: withPageRuleIds(patch.pageRules) } : {});
    } else if (guideOperation.type === "request_guide_target") {
      const value = step(guideOperation.stepId), target = resolvedTargets.get(operationIndex);
      if (!target) throw new Error(`Select a ${guideOperation.targetKind === "position" ? "positioning" : "interaction"} target before applying.`);
      const safe = { ...cloneOnsite(target) };
      if (guideOperation.targetKind === "position") value.target = safe;
      else {
        if (!(((_d = value.advance) == null ? void 0 : _d.type) === "element_click" || ((_e = value.advance) == null ? void 0 : _e.type) === "element_hover")) throw new Error("Configure click or hover advancement before selecting its target.");
        value.advance.target = safe;
      }
      affected.add(value.id);
    } else throw new Error("Unsupported Guide AI operation.");
  });
  for (const [stepId, operations] of withinStep) {
    const value = step(stepId), document = onsiteDocumentFromBuilder(value.builder);
    if (!document || !value.builder) throw new Error(`Step ${stepId} has no editable on-site document.`);
    const next = applyEditorAiProposal(document, { summary: proposal.summary, operations });
    value.content = applyOnsiteDocument(value.builder, next, getGuideStepPattern(value)).content;
  }
  const warnings = [];
  guide.steps.forEach((value, index) => {
    var _a2, _b;
    warnings.push(...guideStepConfigurationErrors(value, index));
    if (((_b = (_a2 = value.presentation) == null ? void 0 : _a2.missingTarget) == null ? void 0 : _b.action) === "skip" && index === guide.steps.length - 1) warnings.push(`Step ${index + 1}: Skip cannot be used on the final step.`);
    const document = onsiteDocumentFromBuilder(value.builder);
    if (!document || !validateOnsiteDocument(document).valid) warnings.push(`Step ${index + 1}: on-site document is invalid.`);
  });
  if (warnings.length) throw new Error(warnings.join(" "));
  return { guide, affectedStepIds: [...affected], order: guide.steps.map((value) => value.id), warnings };
}
function editorAiContext(input) {
  return { experience: input.experience, selection: cloneOnsite(input.selection), document: aiDocumentContext(input.document), ...input.builder ? { source: sourceContext(input.builder, false) } : {}, ...input.theme ? { theme: cloneOnsite(input.theme) } : {} };
}
function guideAiContext(input) {
  var _a;
  const selected = input.guide.steps.find((step) => step.id === input.currentStepId);
  if (!selected) throw new Error("Selected Guide step no longer exists.");
  const target = (value) => {
    var _a2;
    return value ? { configured: true, label: value.label, reliability: value.reliability, pagePath: (_a2 = value.targetContext) == null ? void 0 : _a2.pagePath } : { configured: false };
  };
  const summaries = input.guide.steps.map((step, index) => {
    const document = onsiteDocumentFromBuilder(step.builder), buttons = document ? listBlocks(document.root).filter((block) => block.type === "button").map((block) => ({ id: block.id, label: block.label, action: block.action.type })) : [];
    return { id: step.id, index, label: step.label, pattern: getGuideStepPattern(step), heading: step.content.heading, description: step.content.body, buttons, advance: step.advance ? { ...cloneOnsite(step.advance), ...step.advance.type === "element_click" || step.advance.type === "element_hover" ? { target: target(step.advance.target ?? step.target) } : {} } : { type: "button" }, presentation: step.presentation, dismissible: step.behavior.dismissible, positionTarget: target(step.target) };
  });
  const layer = (_a = input.guide.behavior) == null ? void 0 : _a.layer;
  const behavior = layer ? { layer: layer.mode === "relative" ? { mode: layer.mode, relation: layer.relation, target: target(layer.target) } : cloneOnsite(layer) } : void 0;
  return { experience: { ...input.experience, kind: "guide", widgetType: null }, selection: { ...cloneOnsite(input.selection), scope: input.scope ?? "step", stepId: selected.id }, guide: { id: input.experience.id, name: input.experience.name, revision: input.revision, currentStepId: selected.id, totalSteps: input.guide.steps.length, steps: summaries, targeting: cloneOnsite(input.guide.targeting), ...behavior ? { behavior } : {}, theme: cloneOnsite(input.theme ?? null) }, currentDocument: aiDocumentContext(onsiteDocumentFromBuilder(selected.builder) ?? null), ...selected.builder ? { source: sourceContext(selected.builder, true) } : {} };
}
export {
  applyEditorAiProposal as a,
  applyGuideAiProposal as b,
  editorAiContext as e,
  guideAiContext as g
};
//# sourceMappingURL=AiEditing-DzYAbv4u.js.map
