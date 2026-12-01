(function(SourceAuthoring, OnsiteDocument, SurveyMarkup, SurveyLogic, postcss, SourceStyles, AiEditing) {
  "use strict";
  function newSurveyQuestion(type) {
    const base = { id: OnsiteDocument.onsiteId("question"), label: "Your question", required: false };
    if (type === "single_choice" || type === "multiple_choice") return { ...base, type, options: [{ id: OnsiteDocument.onsiteId("option"), label: "Yes" }, { id: OnsiteDocument.onsiteId("option"), label: "No" }] };
    if (type === "short_text" || type === "long_text") return { ...base, type, placeholder: "", maxLength: type === "short_text" ? 200 : 2e3 };
    if (type === "rating") return { ...base, type, min: 1, max: 5 };
    return { ...base, type: "nps" };
  }
  function newSurveyStep(submitLabel) {
    const step = { id: OnsiteDocument.onsiteId("step"), content: { heading: "New Survey step", body: "" }, questions: [], builder: { version: 1, html: "", css: "", projectData: {} } };
    step.content = OnsiteDocument.applyOnsiteDocument(step.builder, OnsiteDocument.createOnsiteSurveyDocument(step.questions, step.content), "survey", { questions: step.questions, submitLabel }).content;
    return step;
  }
  function duplicateSurveyStep(source, submitLabel) {
    var _a;
    const copy = OnsiteDocument.cloneOnsite(source);
    copy.id = OnsiteDocument.onsiteId("step");
    const questions = /* @__PURE__ */ new Map(), options = /* @__PURE__ */ new Map();
    copy.questions.forEach((question) => {
      const old = question.id;
      question.id = OnsiteDocument.onsiteId("question");
      questions.set(old, question.id);
      if ("options" in question) question.options.forEach((option) => {
        const old2 = option.id;
        option.id = OnsiteDocument.onsiteId("option");
        options.set(`${question.id}:${old2}`, option.id);
      });
    });
    (_a = copy.branching) == null ? void 0 : _a.rules.forEach((rule) => {
      rule.questionId = questions.get(rule.questionId);
      const key = `${rule.questionId}:${rule.value}`;
      if (typeof rule.value === "string" && options.has(key)) rule.value = options.get(key);
    });
    const document2 = OnsiteDocument.onsiteDocumentFromBuilder(copy.builder);
    if (!document2 || !copy.builder) throw new Error("This Survey step is not an on-site document.");
    const duplicated = OnsiteDocument.duplicateDocument(document2);
    OnsiteDocument.listBlocks(duplicated.root).forEach((block) => {
      if (block.type === "question") block.questionId = questions.get(block.questionId);
    });
    if (SourceAuthoring.isSourceAuthored(copy.builder)) {
      const template = globalThis.document.createElement("template");
      template.innerHTML = copy.builder.html;
      template.content.querySelectorAll("[data-movcues-question-id]").forEach((node) => {
        const id = questions.get(node.dataset.movcuesQuestionId);
        node.dataset.movcuesQuestionId = id;
        node.querySelectorAll("[data-movcues-option-id]").forEach((option) => {
          option.dataset.movcuesOptionId = options.get(`${id}:${option.dataset.movcuesOptionId}`) ?? option.dataset.movcuesOptionId;
        });
      });
      copy.builder.html = template.innerHTML;
      const css = postcss.parse(copy.builder.css);
      const optionIds = /* @__PURE__ */ new Map();
      for (const [key, id] of options) optionIds.set(key.slice(key.indexOf(":") + 1), id);
      css.walkRules((rule) => {
        rule.selector = SourceStyles.remapSourceSelector(SourceStyles.remapSourceSelector(rule.selector, "data-movcues-question-id", questions), "data-movcues-option-id", optionIds);
      });
      copy.builder.css = css.toString();
      const metadata = copy.builder.projectData.movcues;
      metadata.onsiteDocument = duplicated;
      return copy;
    }
    copy.content = OnsiteDocument.applyOnsiteDocument(copy.builder, duplicated, "survey", { questions: copy.questions, submitLabel }).content;
    return copy;
  }
  const LABELS = { single_choice: "Single choice", multiple_choice: "Multiple choice", short_text: "Short text", long_text: "Long text", rating: "Rating", nps: "NPS" };
  class SurveyEditor {
    constructor(root, survey, options) {
      var _a, _b, _c;
      this.root = root;
      this.survey = survey;
      this.options = options;
      this.questionHost = document.createElement("div");
      this.stepHost = document.createElement("div");
      this.dock = document.createElement("div");
      this.style = document.createElement("style");
      this.onChange = (event) => {
        const input = event.target;
        if (!input.dataset || !this.options.canEdit()) return;
        const composer = this.options.composer(), step = this.survey.steps[this.options.index()], question = composer == null ? void 0 : composer.getSelectedQuestion();
        if (input.matches("[data-survey-default-next],[data-rule-question],[data-rule-operator],[data-rule-value],[data-rule-next]")) {
          const branching = OnsiteDocument.cloneOnsite(step.branching ?? { rules: [] });
          if (input.matches("[data-survey-default-next]")) branching.defaultNextStepId = input.value || void 0;
          else {
            const index = Number(input.closest("[data-survey-rule]").dataset.surveyRule), rule = branching.rules[index];
            if (input.matches("[data-rule-question]")) Object.assign(rule, this.defaultRule(step.questions.find((question2) => question2.id === input.value)));
            if (input.matches("[data-rule-operator]")) {
              rule.operator = input.value;
              if (rule.operator === "answered") delete rule.value;
              else if (rule.value === void 0) rule.value = this.defaultRule(step.questions.find((question2) => question2.id === rule.questionId)).value;
            }
            if (input.matches("[data-rule-next]")) rule.nextStepId = input.value;
            if (input.matches("[data-rule-value]")) {
              const question2 = step.questions.find((question3) => question3.id === rule.questionId);
              rule.value = question2.type === "rating" || question2.type === "nps" ? Number(input.value) : input.value;
            }
          }
          composer == null ? void 0 : composer.updateBranching(branching);
          this.sync();
          return;
        }
        if (input.matches("[data-survey-allow-back],[data-survey-show-progress],[data-survey-submit-label]")) {
          if (!this.options.flush()) return;
          if (input.matches("[data-survey-submit-label]") && !input.value.trim()) {
            this.options.error(["Submit label cannot be empty."]);
            return;
          }
          this.survey.allowBack = this.root.querySelector("[data-survey-allow-back]").checked;
          this.survey.showProgress = this.root.querySelector("[data-survey-show-progress]").checked;
          this.survey.submitLabel = this.root.querySelector("[data-survey-submit-label]").value.trim();
          this.recompile();
          composer == null ? void 0 : composer.refreshSurvey();
          this.options.changed();
          return;
        }
        if (input.matches("[data-survey-step-heading]")) {
          composer == null ? void 0 : composer.updateStepHeading(input.value);
          this.sync();
          return;
        }
        if (!question || !composer || !this.questionHost.contains(input)) return;
        if (input.matches("[data-survey-font-size]")) {
          composer.updateBlock({ fontSize: Number(input.value) });
          return;
        }
        if (input.matches("[data-survey-question-color]")) {
          composer.updateBlock({ color: input.value });
          return;
        }
        const next = OnsiteDocument.cloneOnsite(question);
        const value = input.matches("[data-survey-question-type]") ? { ...newSurveyQuestion(input.value), id: question.id, label: question.label, required: question.required } : next;
        if (input.matches("[data-survey-question-label]")) value.label = input.value;
        if (input.matches("[data-survey-question-required]")) value.required = input.checked;
        if ("options" in value && input.matches("[data-survey-options]")) {
          const existing = value.options;
          value.options = input.value.split("\n").map((label, index) => {
            var _a2;
            return { id: ((_a2 = existing[index]) == null ? void 0 : _a2.id) ?? OnsiteDocument.onsiteId("option"), label };
          });
        }
        if (value.type === "short_text" || value.type === "long_text") {
          if (input.matches("[data-survey-placeholder]")) value.placeholder = input.value;
          if (input.matches("[data-survey-max-length]")) value.maxLength = Number(input.value);
        }
        if (value.type === "rating") {
          if (input.matches("[data-survey-rating-min]")) value.min = Number(input.value);
          if (input.matches("[data-survey-rating-max]")) value.max = Number(input.value);
        }
        composer.updateQuestion(value);
        this.sync();
      };
      this.onClick = (event) => {
        var _a2;
        const target = event.target instanceof Element ? event.target.closest("button") : null;
        if (!target || !this.options.canEdit()) return;
        const step = this.survey.steps[this.options.index()], composer = this.options.composer();
        if (target.matches("[data-survey-add-rule]")) {
          if (!step.questions.length) return;
          composer == null ? void 0 : composer.updateBranching({ ...step.branching, rules: [...((_a2 = step.branching) == null ? void 0 : _a2.rules) ?? [], this.defaultRule(step.questions[0])] });
          this.sync();
          return;
        }
        if (target.matches("[data-survey-remove-rule]")) {
          composer == null ? void 0 : composer.updateBranching({ ...step.branching, rules: step.branching.rules.filter((_, index2) => index2 !== Number(target.dataset.surveyRemoveRule)) });
          this.sync();
          return;
        }
        if (!this.dock.contains(target) || !this.options.flush()) return;
        let index = this.options.index();
        const steps = OnsiteDocument.cloneOnsite(this.survey.steps);
        if (target.matches("[data-survey-add-step]")) {
          if (steps.length >= 20) return;
          steps.push(newSurveyStep(this.survey.submitLabel));
          index = steps.length - 1;
        }
        if (target.matches("[data-survey-duplicate-step]")) {
          if (steps.length >= 20) return;
          steps.splice(index + 1, 0, duplicateSurveyStep(steps[index], this.survey.submitLabel));
          index++;
        }
        if (target.matches("[data-survey-move]")) {
          const next = index + Number(target.dataset.surveyMove);
          if (next < 0 || next >= steps.length) return;
          [steps[index], steps[next]] = [steps[next], steps[index]];
          index = next;
        }
        if (target.matches("[data-survey-delete-step]")) {
          if (steps.length === 1) return;
          const removed = steps.splice(index, 1)[0].id;
          index = Math.min(index, steps.length - 1);
          steps.forEach((step2) => {
            if (step2.branching) {
              step2.branching.rules = step2.branching.rules.filter((rule) => rule.nextStepId !== removed);
              if (step2.branching.defaultNextStepId === removed) delete step2.branching.defaultNextStepId;
            }
          });
        }
        const errors = SurveyLogic.surveyBranchErrors({ ...this.survey, steps });
        if (errors.length) {
          this.options.error(errors);
          return;
        }
        this.survey.steps = steps;
        this.dock.querySelector("details").open = false;
        this.options.stepsChanged(index);
      };
      this.questionHost.dataset.block = "question";
      this.questionHost.hidden = true;
      this.questionHost.innerHTML = `<label>Question type<select data-survey-question-type>${SurveyMarkup.QUESTION_TYPES.map((type) => `<option value="${type}">${LABELS[type]}</option>`).join("")}</select></label><label>Question label<input data-survey-question-label aria-label="Question label" maxlength="500"></label><label class="check"><input type="checkbox" data-survey-question-required> Required</label><label data-question-options>Choices (one per line)<textarea data-survey-options rows="4" maxlength="4000"></textarea></label><div data-question-text><label>Placeholder<input data-survey-placeholder maxlength="500"></label><label>Answer length limit<input type="number" data-survey-max-length min="1" max="10000"></label></div><div data-question-rating><label>Minimum<input type="number" data-survey-rating-min min="0" max="99"></label><label>Maximum<input type="number" data-survey-rating-max min="1" max="100"></label></div><label>Question font size<input data-survey-font-size type="number" min="10" max="36"></label><label>Question color<input data-survey-question-color type="color"></label>`;
      this.stepHost.dataset.surveyStepInspector = "";
      this.stepHost.innerHTML = '<label>Survey step heading<input data-survey-step-heading maxlength="160"></label><label class="check"><input type="checkbox" data-survey-allow-back> Allow Back</label><label class="check"><input type="checkbox" data-survey-show-progress> Show progress</label><label>Submit label<input data-survey-submit-label maxlength="80"></label><details data-survey-branch-section><summary>After this step</summary><label>Default next step<select data-survey-default-next></select></label><div data-survey-rules></div><button type="button" class="secondary-button" data-survey-add-rule>Add answer rule</button><small>First matching rule wins. Destinations can only move forward.</small></details>';
      this.dock.dataset.surveyDock = "";
      this.dock.innerHTML = '<button type="button" class="secondary-button compact" data-survey-add-step aria-label="Add Survey step">＋</button><details><summary aria-label="Survey step actions">⋯</summary><div><button type="button" data-survey-duplicate-step>Duplicate step</button><button type="button" data-survey-move="-1">Move step earlier</button><button type="button" data-survey-move="1">Move step later</button><button type="button" data-survey-delete-step>Delete step</button></div></details>';
      this.style.textContent = "[data-survey-step-inspector],[data-block=question]{display:grid;gap:8px}[data-survey-options]{box-sizing:border-box;width:100%;border:1px solid #d7dce3;border-radius:6px;padding:7px;font:12px/1.5 ui-sans-serif,system-ui}[data-survey-branch-section]>summary{cursor:pointer;font-weight:600;margin:4px 0 8px}[data-survey-rule]{display:grid;grid-template-columns:minmax(0,1fr);gap:5px;padding:8px 0;border-top:1px solid #e5e7eb}[data-survey-step-inspector] small{display:block;color:#64748b;font-size:11px;margin-top:6px}.step-navigator>[data-survey-dock]{display:flex;gap:5px;align-items:flex-start}[data-survey-dock][hidden]{display:none!important}[data-survey-dock] details>summary{list-style:none;cursor:pointer;border:1px solid #d7dce3;border-radius:6px;padding:3px 7px}[data-survey-dock] details>div{display:grid;gap:3px;padding:4px}[data-survey-dock] details button{border:0;background:#fff;padding:7px;text-align:left;font:12px ui-sans-serif,system-ui;cursor:pointer}";
      (_a = root.querySelector("[data-inspector=block]")) == null ? void 0 : _a.append(this.questionHost);
      (_b = root.querySelector("[data-inspector=step]")) == null ? void 0 : _b.append(this.stepHost);
      (_c = root.querySelector("[data-guide]")) == null ? void 0 : _c.append(this.dock);
      root.append(this.style);
      root.addEventListener("change", this.onChange);
      root.addEventListener("click", this.onClick);
    }
    setDefinition(survey) {
      this.survey = survey;
    }
    sync() {
      var _a, _b, _c;
      const step = this.survey.steps[this.options.index()], composer = this.options.composer();
      if (!step) return;
      const source = SourceAuthoring.isSourceAuthored(step.builder);
      this.questionHost.querySelectorAll("[data-survey-question-type],[data-survey-rating-min],[data-survey-rating-max]").forEach((control) => {
        control.disabled = source;
        control.title = source ? "Source question type and rating range preserve their canonical answer structure. Labels, input settings, typography and color remain editable." : "";
      });
      this.dock.hidden = !this.options.canEdit();
      this.value("[data-survey-step-heading]", step.content.heading);
      this.check("[data-survey-allow-back]", this.survey.allowBack);
      this.check("[data-survey-show-progress]", this.survey.showProgress);
      this.value("[data-survey-submit-label]", this.survey.submitLabel);
      this.root.querySelectorAll("[data-step] small").forEach((label, index) => {
        if (this.survey.steps[index]) label.textContent = this.survey.steps[index].content.heading || `Step ${index + 1}`;
      });
      const question = composer == null ? void 0 : composer.getSelectedQuestion();
      this.questionHost.hidden = !question;
      if (question) {
        this.value("[data-survey-question-type]", question.type);
        this.value("[data-survey-question-label]", question.label);
        this.check("[data-survey-question-required]", Boolean(question.required));
        this.questionHost.querySelector("[data-question-options]").hidden = !("options" in question);
        this.questionHost.querySelector("[data-question-text]").hidden = !["short_text", "long_text"].includes(question.type);
        this.questionHost.querySelector("[data-question-rating]").hidden = question.type !== "rating";
        if ("options" in question) this.value("[data-survey-options]", question.options.map((option) => option.label).join("\n"));
        if (question.type === "short_text" || question.type === "long_text") {
          this.value("[data-survey-placeholder]", question.placeholder ?? "");
          this.value("[data-survey-max-length]", String(question.maxLength ?? 1e4));
        }
        if (question.type === "rating") {
          this.value("[data-survey-rating-min]", String(question.min));
          this.value("[data-survey-rating-max]", String(question.max));
        }
        const block = composer == null ? void 0 : composer.getSelectedBlock();
        if ((block == null ? void 0 : block.type) === "question") {
          this.value("[data-survey-font-size]", String(block.fontSize));
          this.value("[data-survey-question-color]", block.color ?? "#111827");
        }
      }
      const select = this.root.querySelector("[data-survey-default-next]");
      const choices = this.destinations();
      const markup = '<option value="">Next in order</option>' + choices;
      if (select.innerHTML !== markup) select.innerHTML = markup;
      this.value("[data-survey-default-next]", ((_a = step.branching) == null ? void 0 : _a.defaultNextStepId) ?? "");
      const rules = this.root.querySelector("[data-survey-rules]");
      const signature = JSON.stringify([step.id, step.questions, step.branching, this.survey.steps.map((step2) => [step2.id, step2.content.heading])]);
      if (rules.dataset.signature !== signature) {
        rules.dataset.signature = signature;
        rules.innerHTML = (((_b = step.branching) == null ? void 0 : _b.rules) ?? []).map((rule, index) => this.ruleMarkup(rule, index)).join("");
      }
      this.root.querySelector("[data-survey-add-rule]").disabled = !step.questions.length || (((_c = step.branching) == null ? void 0 : _c.rules.length) ?? 0) >= 10;
    }
    destinations() {
      return this.survey.steps.slice(this.options.index() + 1).map((step, offset) => `<option value="${escape(step.id)}">${this.options.index() + offset + 2}. ${escape(step.content.heading || "Survey step")}</option>`).join("") + '<option value="submit">Submit Survey</option>';
    }
    ruleMarkup(rule, index) {
      const questions = this.survey.steps[this.options.index()].questions, question = questions.find((question2) => question2.id === rule.questionId);
      const operators = (question == null ? void 0 : question.type) === "multiple_choice" ? [["includes", "includes"], ["answered", "has an answer"]] : (question == null ? void 0 : question.type) === "rating" || (question == null ? void 0 : question.type) === "nps" ? [["equals", "equals"], ["not_equals", "does not equal"], ["gte", "is at least"], ["lte", "is at most"], ["answered", "has an answer"]] : [["equals", "equals"], ["not_equals", "does not equal"], ["answered", "has an answer"]];
      const value = rule.operator === "answered" ? "" : question && "options" in question ? `<label>Answer<select data-rule-value>${question.options.map((option) => `<option value="${escape(option.id)}"${rule.value === option.id ? " selected" : ""}>${escape(option.label)}</option>`).join("")}</select></label>` : `<label>Answer<input data-rule-value value="${escape(String(rule.value ?? ""))}"${(question == null ? void 0 : question.type) === "rating" || (question == null ? void 0 : question.type) === "nps" ? ' type="number"' : ""}></label>`;
      return `<div data-survey-rule="${index}"><label>Question<select data-rule-question>${questions.map((question2) => `<option value="${escape(question2.id)}"${question2.id === rule.questionId ? " selected" : ""}>${escape(question2.label)}</option>`).join("")}</select></label><label>Condition<select data-rule-operator>${operators.map(([key, label]) => `<option value="${key}"${key === rule.operator ? " selected" : ""}>${label}</option>`).join("")}</select></label>${value}<label>Go to<select data-rule-next>${this.destinations().replace(`value="${escape(rule.nextStepId)}"`, `value="${escape(rule.nextStepId)}" selected`)}</select></label><button class="secondary-button compact" type="button" data-survey-remove-rule="${index}">Remove rule</button></div>`;
    }
    defaultRule(question) {
      var _a;
      return { questionId: question.id, operator: question.type === "multiple_choice" ? "includes" : "equals", value: "options" in question ? question.options[0].id : question.type === "rating" ? question.min : question.type === "nps" ? 0 : "", nextStepId: ((_a = this.survey.steps[this.options.index() + 1]) == null ? void 0 : _a.id) ?? "submit" };
    }
    recompile() {
      this.survey.steps.forEach((step) => {
        const doc = OnsiteDocument.onsiteDocumentFromBuilder(step.builder);
        if (SourceAuthoring.isSourceAuthored(step.builder) && step.builder) {
          const template = document.createElement("template");
          template.innerHTML = step.builder.html;
          const submit = template.content.querySelector('[data-movcues-survey-action="submit"]');
          if (submit) submit.textContent = this.survey.submitLabel;
          step.builder.html = template.innerHTML;
        } else if (doc && step.builder) Object.assign(step.content, OnsiteDocument.applyOnsiteDocument(step.builder, doc, "survey", { questions: step.questions, submitLabel: this.survey.submitLabel }).content);
      });
    }
    value(selector, value) {
      const input = this.root.querySelector(selector);
      if (input && this.root.activeElement !== input) input.value = value;
    }
    check(selector, value) {
      const input = this.root.querySelector(selector);
      if (input) input.checked = value;
    }
    destroy() {
      this.root.removeEventListener("change", this.onChange);
      this.root.removeEventListener("click", this.onClick);
      this.questionHost.remove();
      this.stepHost.remove();
      this.dock.remove();
      this.style.remove();
    }
  }
  function escape(value) {
    return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  const text = (value, max) => OnsiteDocument.sanitizeRichText(value.trim().slice(0, max).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]));
  const isDocumentOperation = (operation) => ["update_text", "update_block", "update_cell", "update_button_action", "insert_block", "remove_cell", "duplicate_cell", "move_cell"].includes(operation.type);
  function questionFromInput(input, id = OnsiteDocument.onsiteId("question")) {
    var _a;
    const base = { id, label: input.label.trim().slice(0, 500), required: input.required ?? false };
    if (input.type === "single_choice" || input.type === "multiple_choice") return { ...base, type: input.type, options: input.options.map((option) => ({ id: OnsiteDocument.onsiteId("option"), label: option.label.trim().slice(0, 200) })) };
    if (input.type === "short_text" || input.type === "long_text") return { ...base, type: input.type, placeholder: ((_a = input.placeholder) == null ? void 0 : _a.slice(0, 500)) ?? "", maxLength: input.maxLength ?? (input.type === "short_text" ? 200 : 2e3) };
    if (input.type === "rating") return { ...base, type: input.type, min: input.min, max: input.max };
    return { ...base, type: "nps" };
  }
  function documentFor(step) {
    const document2 = OnsiteDocument.onsiteDocumentFromBuilder(step.builder);
    if (!document2 || document2.schemaVersion !== 3 || !step.builder) throw new Error(`Survey step ${step.id} has no editable schema-v3 document.`);
    return document2;
  }
  function referenceCell(document2, questionId) {
    let result = null;
    const walk = (cell) => {
      var _a, _b;
      if (((_a = cell.block) == null ? void 0 : _a.type) === "question" && cell.block.questionId === questionId) result = cell;
      (_b = cell.children) == null ? void 0 : _b.forEach(walk);
    };
    walk(document2.root);
    return result;
  }
  function controlsCell(document2) {
    let result = null;
    const walk = (cell) => {
      var _a, _b;
      if (((_a = cell.block) == null ? void 0 : _a.type) === "survey_controls") result = cell;
      (_b = cell.children) == null ? void 0 : _b.forEach(walk);
    };
    walk(document2.root);
    return result;
  }
  function insertQuestionReference(document2, questionId, afterQuestionId) {
    const target = afterQuestionId ? referenceCell(document2, afterQuestionId) : controlsCell(document2);
    if (!target) throw new Error("Survey question insertion point no longer exists.");
    const parent = OnsiteDocument.parentCell(document2, target.id);
    if (!(parent == null ? void 0 : parent.children)) throw new Error("Survey question insertion point is invalid.");
    const index = parent.children.indexOf(target) + (afterQuestionId ? 1 : 0);
    parent.children.splice(index, 0, { ...OnsiteDocument.emptyCell({ id: OnsiteDocument.onsiteId("block"), type: "question", questionId, fontSize: 14 }), sizing: { mode: "hug" } });
  }
  function removeQuestionReference(document2, questionId) {
    const cell = referenceCell(document2, questionId);
    if (!cell || !OnsiteDocument.removeCell(document2, cell.id)) throw new Error("Survey question reference no longer exists.");
  }
  function moveQuestionReference(document2, questionId, beforeQuestionId) {
    const source = referenceCell(document2, questionId), target = beforeQuestionId ? referenceCell(document2, beforeQuestionId) : controlsCell(document2);
    if (!source || !target || source === target) throw new Error("Survey question move target is invalid.");
    const from = OnsiteDocument.parentCell(document2, source.id), to = OnsiteDocument.parentCell(document2, target.id);
    if (!(from == null ? void 0 : from.children) || !(to == null ? void 0 : to.children)) throw new Error("Survey question move target is invalid.");
    from.children.splice(from.children.indexOf(source), 1);
    to.children.splice(to.children.indexOf(target), 0, source);
  }
  function setStepCopy(step, patch, submitLabel) {
    const document2 = documentFor(step), blocks = OnsiteDocument.listBlocks(document2.root);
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
    step.content = OnsiteDocument.applyOnsiteDocument(step.builder, document2, "survey", { questions: step.questions, submitLabel }).content;
  }
  function compileStep(step, submitLabel) {
    const document2 = documentFor(step), generic = OnsiteDocument.validateOnsiteDocument(document2), survey = OnsiteDocument.validateOnsiteSurveyDocument(document2, { questions: step.questions, submitLabel });
    const errors = [...SurveyMarkup.surveyQuestionErrors(step.questions), ...generic.errors, ...survey];
    if (errors.length) throw new Error(errors.join(" "));
    step.content = OnsiteDocument.applyOnsiteDocument(step.builder, document2, "survey", { questions: step.questions, submitLabel }).content;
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
    const definition = OnsiteDocument.cloneOnsite(source), survey = ensureSurvey(definition), affected = /* @__PURE__ */ new Set(), warnings = [], withinStep = /* @__PURE__ */ new Map();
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
      SourceAuthoring.applySourceMarkup(owner.builder, owner.content, replacement, { widgetType: "survey", guide: false, survey: { questions: owner.questions } });
      const branchErrors2 = SurveyLogic.surveyBranchErrors(survey);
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
        const created = { id: OnsiteDocument.onsiteId("step"), content: { heading: operation.heading.trim().slice(0, 500), body: ((_a = operation.body) == null ? void 0 : _a.trim().slice(0, 1e4)) ?? "" }, questions, builder: { version: 1, projectData: {}, html: "", css: "" } };
        created.content = OnsiteDocument.applyOnsiteDocument(created.builder, OnsiteDocument.createOnsiteSurveyDocument(questions, created.content), "survey", { questions, submitLabel: survey.submitLabel }).content;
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
        const original = question(owner, operation.questionId), copy = OnsiteDocument.cloneOnsite(original);
        copy.id = OnsiteDocument.onsiteId("question");
        if (copy.type === "single_choice" || copy.type === "multiple_choice") copy.options.forEach((value) => {
          value.id = OnsiteDocument.onsiteId("option");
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
        const invalid = SurveyLogic.surveyBranchErrors(survey);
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
          value.options.splice(index, 0, { id: OnsiteDocument.onsiteId("option"), label: op.label.trim().slice(0, 200) });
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
        owner.branching = operation.branching ? OnsiteDocument.cloneOnsite(operation.branching) : void 0;
        affected.add(owner.id);
        warnings.push("Survey branching changed; visitor paths may differ.");
      } else if (operation.type === "remove_survey_branch_rule") {
        const owner = step(operation.stepId);
        if (!owner.branching || operation.ruleIndex < 0 || operation.ruleIndex >= owner.branching.rules.length) throw new Error("Survey branch rule no longer exists.");
        owner.branching.rules.splice(operation.ruleIndex, 1);
        affected.add(owner.id);
        warnings.push("A Survey branch rule was removed.");
      } else if (operation.type === "update_survey_configuration") {
        Object.assign(survey, OnsiteDocument.cloneOnsite(operation.patch));
        if (operation.patch.submitLabel !== void 0) survey.submitLabel = operation.patch.submitLabel.trim().slice(0, 80);
        warnings.push("Survey-wide configuration changed.");
      } else throw new Error("Unsupported Survey AI operation.");
    }
    for (const [stepId, operations] of withinStep) {
      const owner = step(stepId), document2 = AiEditing.applyEditorAiProposal(documentFor(owner), { summary: proposal.summary, operations });
      owner.content = OnsiteDocument.applyOnsiteDocument(owner.builder, document2, "survey", { questions: owner.questions, submitLabel: survey.submitLabel }).content;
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
    const branchErrors = SurveyLogic.surveyBranchErrors(survey);
    if (branchErrors.length) throw new Error(branchErrors.join(" "));
    return { definition, affectedStepIds: [...affected], order: survey.steps.map((value) => value.id), warnings };
  }
  function surveyAiContext(input) {
    const survey = ensureSurvey(input.definition), current = survey.steps.find((step) => step.id === input.currentStepId);
    if (!current) throw new Error("Current Survey step no longer exists.");
    const document2 = documentFor(current);
    return {
      experience: { ...input.experience, kind: "widget", widgetType: "survey" },
      revision: input.revision,
      scope: input.scope ?? (input.selection.kind === "step" ? "survey" : "step"),
      currentStepId: current.id,
      selection: OnsiteDocument.cloneOnsite(input.selection),
      configuration: { showProgress: survey.showProgress, allowBack: survey.allowBack, submitLabel: survey.submitLabel },
      steps: survey.steps.map((step) => ({ id: step.id, heading: step.content.heading, body: step.content.body, questions: OnsiteDocument.cloneOnsite(step.questions), branching: OnsiteDocument.cloneOnsite(step.branching) })),
      currentDocument: SourceAuthoring.aiDocumentContext({ schemaVersion: document2.schemaVersion, id: document2.id, root: document2.root }),
      ...current.builder ? { source: SourceAuthoring.sourceContext(current.builder, false) } : {},
      targeting: OnsiteDocument.cloneOnsite(input.definition.targeting),
      visualTheme: OnsiteDocument.cloneOnsite(input.definition.visualTheme)
    };
  }
  const legacySurveyEditor = { SurveyEditor, applySurveyAiProposal, surveyAiContext };
  window.__movcuesLegacySurveyEditor__ = legacySurveyEditor;
})(MovcuesLegacySurveyServices.source, MovcuesLegacySurveyServices.documents, MovcuesLegacySurveyServices.markup, MovcuesLegacySurveyServices.logic, MovcuesLegacySurveyServices.postcss, MovcuesLegacySurveyServices.styles, MovcuesLegacySurveyServices.ai);
//# sourceMappingURL=sdk-survey-editor.js.map
