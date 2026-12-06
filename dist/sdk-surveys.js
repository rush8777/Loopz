(function() {
  "use strict";
  const themePaint = /^(?:background(?:-color|-image|-position|-size|-repeat)?|color|border(?:-(?:top|bottom|left|right|color|width|style|radius))?|border-(?:top|bottom)-(?:left|right)-radius|box-shadow|text-shadow|outline(?:-color|-width|-style|-offset)?|accent-color|backdrop-filter)$/;
  const themeType = /^(?:font(?:-family|-size|-weight|-style)?|line-height|letter-spacing|text-(?:align|transform|decoration|wrap|underline-offset)|white-space|overflow-wrap)$/;
  const themeLayout = /^(?:display|box-sizing|gap|row-gap|column-gap|padding(?:-(?:inline|block|left|right|top|bottom))?|margin(?:-(?:inline|block|left|right|top|bottom))?|grid-template-(?:columns|rows|areas)|grid-(?:column|row|area|auto-columns|auto-rows)|(?:align|justify|place)-(?:items|content|self)|flex(?:-direction|-wrap|-grow|-shrink|-basis)?|min-(?:width|height)|max-width|width|aspect-ratio)$/;
  function themeCssIsSafe(input) {
    const stripped = input.replace(/\/\*[\s\S]*?\*\//g, " ");
    if (input.length > 5e3 || /[\\<@]|\/\*|!\s*important|(?:url|image(?:-set)?|src|attr|element|paint|expression)\s*\(/i.test(stripped.replace(/@media\s*(?=\()/g, ""))) return false;
    const media = /@media\s*\(\s*(?:(?:min|max)-width:\s*\d{2,4}px|prefers-reduced-motion:\s*reduce)\s*\)\s*\{/g;
    const css = stripped.replace(media, "\n");
    if (css.includes("@")) return false;
    const rule = /([^{}]+)\{([^{}]*)\}/g;
    if (css.replace(rule, "").replace(/}/g, "").trim()) return false;
    let count = 0;
    let match;
    while ((match = rule.exec(css)) !== null) {
      const [, selectors, body] = match;
      const selectorList = selectors.trim().split(",");
      if (selectorList.some((selector) => !/^\.movcues-widget(?=$|[\s.:[>])(?:[\w\s.:[\]="'>-]|::(?:before|after))*$/.test(selector.trim()) || /:(?:host|has|not|is|where|slotted|part|visited)\b/i.test(selector))) return false;
      for (const declaration of body.split(";")) {
        if (!declaration.trim()) continue;
        const match2 = /^\s*([a-z-]+)\s*:\s*([^;]+?)\s*$/.exec(declaration);
        if (!match2 || ++count > 100) return false;
        const [, property, value] = match2;
        if (/[!{}@]|\b(?:inherit|initial|unset|revert(?:-layer)?)\b/i.test(value)) return false;
        if (property === "content" && selectorList.every((selector) => /::(?:before|after)\s*$/.test(selector)) && /^(?:""|'')$/.test(value)) continue;
        if (property === "position" && value === "relative") continue;
        if (property === "height" && /^\d{1,3}px$/.test(value) && parseFloat(value) > 0 && parseFloat(value) <= 240 && selectorList.every((value2) => /::(?:before|after)\s*$/.test(value2))) continue;
        if (!themePaint.test(property) && !themeType.test(property) && !themeLayout.test(property)) return false;
        if (property === "display" && !/^(?:block|inline-block|inline|flex|inline-flex|grid|inline-grid)$/.test(value)) return false;
        if (property === "font-size" && (value.match(/\d+(?:\.\d+)?px/g) ?? []).some((size) => parseFloat(size) < 10)) return false;
        if (/^(?:font|line-height|flex)/.test(property) && /\b(?:0(?:[a-z%]+)?|reverse)\b/i.test(value)) return false;
        if (themeLayout.test(property) && (/(?:^|[^\w-])-\d|\b(?:calc|clamp|var)\s*\(|\d(?:vw|vh|dvh|svh|lvh)\b/i.test(value) || (value.match(/\d+(?:\.\d+)?/g) ?? []).some((number) => Number(number) > 960))) return false;
      }
    }
    return count > 0;
  }
  function mountThemePresentation(surface, root, presentation, authoredSource = false) {
    if ((presentation == null ? void 0 : presentation.version) !== 1 || presentation.html !== void 0 || typeof presentation.css !== "string" || !themeCssIsSafe(presentation.css)) return;
    surface.classList.add("movcues-widget");
    const style = document.createElement("style");
    style.textContent = `${authoredSource ? `@layer movcues-presentation{${presentation.css}}` : presentation.css}
.movcues-widget[hidden],.movcues-widget [hidden]{display:none!important}`;
    root.append(style);
  }
  function nextSurveyStep(survey, index, answers) {
    var _a, _b;
    const step = survey.steps[index];
    if (!step) return null;
    const rule = (_a = step.branching) == null ? void 0 : _a.rules.find((rule2) => matches(rule2, answers[rule2.questionId]));
    const destination = (rule == null ? void 0 : rule.nextStepId) ?? ((_b = step.branching) == null ? void 0 : _b.defaultNextStepId);
    if (destination === "submit") return null;
    const next = destination ? survey.steps.findIndex((step2) => step2.id === destination) : index + 1;
    return next > index && next < survey.steps.length ? next : null;
  }
  function surveyPath(survey, answers) {
    const path = [];
    let index = survey.steps.length ? 0 : null;
    while (index !== null && path.length < survey.steps.length) {
      path.push(index);
      index = nextSurveyStep(survey, index, answers);
    }
    return path;
  }
  function answersOnSurveyPath(survey, answers) {
    const ids = new Set(surveyPath(survey, answers).flatMap((index) => survey.steps[index].questions.map((question) => question.id)));
    return Object.fromEntries(Object.entries(answers).filter(([id]) => ids.has(id)));
  }
  function matches(rule, answer) {
    if (rule.operator === "answered") return answer !== void 0 && answer !== "" && (!Array.isArray(answer) || answer.length > 0);
    if (rule.operator === "equals") return answer === rule.value;
    if (rule.operator === "not_equals") return answer !== void 0 && answer !== rule.value;
    if (rule.operator === "includes") return Array.isArray(answer) && typeof rule.value === "string" && answer.includes(rule.value);
    if (rule.operator === "gte") return typeof answer === "number" && typeof rule.value === "number" && answer >= rule.value;
    if (rule.operator === "lte") return typeof answer === "number" && typeof rule.value === "number" && answer <= rule.value;
    return false;
  }
  const LEGACY_SURVEY_STYLES = `
  [data-movcues-theme="2"] .movcues-widget .movcues-survey-input {
    min-height:var(--movcues-input-height,36px);border-color:var(--movcues-border);border-radius:var(--movcues-input-radius,6px);
    background:var(--movcues-input-bg,var(--movcues-surface));color:var(--movcues-input-fg,var(--movcues-fg));
  }
  [data-movcues-theme="2"] .movcues-widget textarea.movcues-survey-input {min-height:max(68px,var(--movcues-input-height,36px))}
  [data-movcues-theme="2"] .movcues-widget .movcues-survey-option {
    min-height:var(--movcues-selection-height,36px);border-color:var(--movcues-border);border-radius:var(--movcues-selection-radius,6px);
    background:var(--movcues-selection-bg,var(--movcues-surface));color:var(--movcues-selection-fg,var(--movcues-fg));
  }
  [data-movcues-theme="2"] .movcues-widget .movcues-survey-option.is-selected {
    border-color:var(--movcues-primary);background:var(--movcues-primary);color:var(--movcues-primary-fg);
  }
  [data-movcues-theme="2"] .movcues-widget [data-movcues-survey-action] {
    min-height:var(--movcues-navigation-height,36px);border-radius:var(--movcues-navigation-radius,var(--movcues-button-radius));border-color:var(--movcues-border);
    background:var(--movcues-navigation-bg,var(--movcues-surface));color:var(--movcues-navigation-fg,var(--movcues-fg));
  }
  [data-movcues-theme="2"] .movcues-widget [data-movcues-survey-progress-bar] {
    height:var(--movcues-progress-height,4px);border-radius:var(--movcues-progress-radius,4px);background:var(--movcues-progress-bg,var(--movcues-border));
  }
  [data-movcues-theme="2"] .movcues-widget [data-movcues-survey-progress-bar] {
    background:var(--movcues-progress-fg,var(--movcues-primary));
  }
  .movcues-survey-question.has-error{outline:2px solid #fecaca;outline-offset:6px;border-radius:6px}
  .movcues-survey-validation{color:#b91c1c}
  :where(.movcues-survey-option.is-selected){border-color:var(--movcues-primary);background:color-mix(in srgb,var(--movcues-primary) 12%,white)}
  .movcues-survey-input{font:inherit}
`;
  const surveyStyles = `
  .card.survey-card:not(.builder-card) {
    max-height:calc(100dvh - 24px);
    padding:var(--movcues-theme-spacing,clamp(20px,5vw,32px));
    border-color:var(--movcues-border,#e2e8f0);
    border-radius:var(--movcues-theme-radius,16px);
    box-shadow:var(--movcues-theme-shadow,0 18px 54px rgba(0,0,0,.2));
    font:var(--movcues-font-body-weight,400) var(--movcues-font-body-size,14px)/var(--movcues-font-body-line-height,1.5) var(--movcues-font-body,system-ui);
  }
  .survey-card .structured-survey {
    display:grid;gap:22px;min-width:0;max-width:36rem;margin-inline:auto;overflow-wrap:anywhere;
  }
  .structured-survey [hidden]{display:none!important}
  .structured-survey .survey-heading {
    display:grid;gap:6px;padding:2px 26px 18px 0;border-bottom:1px solid var(--movcues-border,#e2e8f0);
  }
  .structured-survey .survey-heading::before {
    content:"";inline-size:28px;block-size:3px;margin-bottom:5px;border-radius:2px;background:var(--movcues-primary);
  }
  .structured-survey h2 {
    margin:0;font:var(--movcues-font-heading-weight,700) var(--movcues-font-heading-size,24px)/var(--movcues-font-heading-line-height,1.2) var(--movcues-font-heading,system-ui);
  }
  .structured-survey .survey-heading p{margin:0;color:var(--movcues-muted,var(--movcues-fg))}
  .structured-survey [data-questions]{display:grid;gap:18px;min-width:0}
  .structured-survey .movcues-survey-question{margin:0;padding:0;border:0;min-width:0}
  .structured-survey .movcues-survey-question__label{display:block;margin:0 0 8px;padding:0;font-weight:650}
  .structured-survey .movcues-survey-options{display:flex;gap:6px;flex-wrap:wrap}
  .structured-survey :is(.movcues-survey-question--rating,.movcues-survey-question--nps) .movcues-survey-options {
    display:grid;grid-template-columns:repeat(auto-fit,minmax(min(42px,100%),1fr));
  }
  .structured-survey button,.structured-survey input,.structured-survey textarea{font:inherit}
  .survey-card .structured-survey .movcues-survey-option,.survey-card .structured-survey .movcues-survey-input {
    box-sizing:border-box;min-height:var(--movcues-selection-height,42px);padding:8px 10px;
    border:1px solid var(--movcues-border,#cbd5e1);border-radius:var(--movcues-selection-radius,8px);
    background:var(--movcues-selection-bg,var(--movcues-surface,#f8fafc));color:var(--movcues-selection-fg,var(--movcues-fg));
  }
  .survey-card .structured-survey .movcues-survey-input {
    display:block;width:100%;min-height:var(--movcues-input-height,42px);padding:10px 12px;
    background:var(--movcues-input-bg,var(--movcues-surface,#f8fafc));color:var(--movcues-input-fg,var(--movcues-fg));
    border-radius:var(--movcues-input-radius,8px);
  }
  .survey-card .structured-survey textarea.movcues-survey-input{min-height:max(80px,var(--movcues-input-height,42px));resize:vertical}
  .survey-card .structured-survey .movcues-survey-option:hover{border-color:var(--movcues-primary)}
  .survey-card .structured-survey .movcues-survey-option.is-selected{
    background:var(--movcues-primary);border-color:var(--movcues-primary);color:var(--movcues-primary-fg,#fff)
  }
  .structured-survey nav {
    display:flex;align-items:center;gap:8px;flex-wrap:wrap;
    border-top:1px solid var(--movcues-border,#e2e8f0);padding-top:14px;
  }
  .survey-card .structured-survey button[data-movcues-survey-action]{padding:8px 16px;border:1px solid var(--movcues-border,transparent);font-weight:650}
  .survey-card .structured-survey button.primary[data-movcues-survey-action] {
    margin-inline-start:auto;min-height:var(--movcues-primary-height,42px);border-radius:var(--movcues-primary-radius,8px);
    background:var(--movcues-primary-bg,var(--movcues-primary));color:var(--movcues-primary-fg,#fff)
  }
  .survey-card .structured-survey button.secondary[data-movcues-survey-action] {
    min-height:var(--movcues-secondary-height,42px);border-radius:var(--movcues-secondary-radius,8px);
    background:var(--movcues-secondary-bg,var(--movcues-surface,transparent));color:var(--movcues-secondary-fg,inherit)
  }
  .structured-survey :is(button,input,textarea):focus-visible{outline:2px solid var(--movcues-focus,var(--movcues-primary));outline-offset:2px}
  .structured-survey [data-movcues-survey-progress]{display:grid;gap:4px;font-size:.875em}
  .structured-survey [data-movcues-survey-progress] > div{background:var(--movcues-progress-bg,var(--movcues-border,#e2e8f0));border-radius:var(--movcues-progress-radius,4px)}
  .structured-survey [data-movcues-survey-progress-bar]{display:block;height:var(--movcues-progress-height,4px);border-radius:inherit;background:var(--movcues-progress-fg,var(--movcues-primary))}
  .structured-survey .movcues-survey-validation{color:var(--movcues-validation-fg,#b91c1c);background:var(--movcues-validation-bg,transparent);border-radius:var(--movcues-validation-radius,0);min-height:var(--movcues-validation-height,0)}
  @media(max-width:480px){
    .survey-card .structured-survey{gap:16px}
    .structured-survey [data-questions]{gap:14px}
    .structured-survey .survey-heading{padding-bottom:12px}
    .survey-card .structured-survey button.primary[data-movcues-survey-action]{flex:1}
  }
`;
  function createSurveySurface(card, instructions) {
    card.classList.add("survey-card");
    card.style.overflow = "auto";
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", "Survey");
    const surface = document.createElement("section");
    surface.className = "movcues-widget structured-survey";
    surface.innerHTML = `<header class="survey-heading"><h2 tabindex="-1"></h2><p data-description></p><p data-instructions hidden></p></header>
    <div data-movcues-survey-progress><span></span><div><span data-movcues-survey-progress-bar></span></div></div>
    <div data-questions></div><p class="movcues-survey-validation" role="alert" hidden></p>
    <nav aria-label="Survey navigation"><button type="button" class="secondary" data-movcues-survey-action="back">Back</button>
    <button type="button" class="primary" data-movcues-survey-action="next">Next</button>
    <button type="button" class="primary" data-movcues-survey-action="submit">Submit</button></nav>`;
    const style = document.createElement("style");
    style.textContent = surveyStyles;
    card.append(style, surface);
    const instruction = surface.querySelector("[data-instructions]");
    instruction.textContent = instructions ?? "";
    instruction.hidden = !instructions;
    return surface;
  }
  function showSurveyStep(surface, step) {
    const heading = surface.querySelector("h2");
    heading.textContent = step.content.heading;
    heading.hidden = !step.content.heading;
    const description = surface.querySelector("[data-description]");
    description.textContent = step.content.body;
    description.hidden = !step.content.body;
    surface.querySelector("header").hidden = heading.hidden && description.hidden && surface.querySelector("[data-instructions]").hidden;
    const questions = surface.querySelector("[data-questions]");
    questions.replaceChildren(...step.questions.map(questionNode));
  }
  function questionNode(question) {
    const node = document.createElement("fieldset");
    node.dataset.movcuesQuestionId = question.id;
    const label = document.createElement("legend");
    label.className = "movcues-survey-question__label";
    label.textContent = question.label + (question.required ? " (required)" : "");
    node.append(label);
    switch (question.type) {
      case "short_text":
      case "long_text":
        node.append(TextInput(question));
        break;
      case "single_choice":
      case "multiple_choice":
        node.append(ChoiceInput(question.options));
        break;
      case "rating":
      case "nps":
        node.append(ScaleInput(question.type === "nps" ? 0 : question.min, question.type === "nps" ? 10 : question.max));
        break;
    }
    return node;
  }
  function TextInput(question) {
    const input = document.createElement(question.type === "long_text" ? "textarea" : "input");
    input.dataset.movcuesQuestionInput = "";
    input.className = "movcues-survey-input";
    input.setAttribute("aria-label", question.label);
    input.required = Boolean(question.required);
    return input;
  }
  function ChoiceInput(options) {
    const group = document.createElement("div");
    group.className = "movcues-survey-options";
    for (const option of options) {
      const control = document.createElement("button");
      control.type = "button";
      control.className = "movcues-survey-option";
      control.dataset.movcuesOptionId = option.id;
      control.textContent = option.label;
      group.append(control);
    }
    return group;
  }
  function ScaleInput(min, max) {
    return ChoiceInput(Array.from({ length: max - min + 1 }, (_, index) => {
      const value = String(index + min);
      return { id: value, label: value };
    }));
  }
  class SurveyRenderer {
    constructor(modal) {
      this.modal = modal;
      this.shell = null;
      this.styles = null;
      this.stepIndex = 0;
      this.answers = {};
      this.root = null;
      this.busy = false;
      this.completed = false;
      this.generation = 0;
      this.retry = null;
      this.dismiss = () => {
        if (!this.busy) void this.run(async () => {
          await this.callbacks.onDismiss();
        });
      };
    }
    render(root, content, design, behavior, survey, callbacks, requestedStepId) {
      if (!survey.steps.length) return null;
      this.root = root;
      this.shell = null;
      this.styles = document.createElement("style");
      this.styles.dataset.movcuesSurveyStyles = "";
      this.styles.textContent = LEGACY_SURVEY_STYLES;
      root.append(this.styles);
      this.content = content;
      this.design = design;
      this.behavior = behavior;
      this.survey = survey;
      this.callbacks = callbacks;
      const requested = requestedStepId ? survey.steps.findIndex((step) => step.id === requestedStepId) : -1;
      this.stepIndex = requested >= 0 ? requested : 0;
      this.generation++;
      this.completed = false;
      this.answers = {};
      this.busy = false;
      this.retry = null;
      const card = this.renderStep();
      if (callbacks.onLoad) void this.run(async (isCurrent) => {
        const saved = await callbacks.onLoad();
        if (!isCurrent()) return;
        this.answers = { ...saved.answers };
        const index = survey.steps.findIndex((step) => step.id === saved.currentStepId);
        if (index >= 0) this.stepIndex = index;
        if (!saved.closed) this.renderStep();
      });
      return card;
    }
    renderStep(focus = false) {
      var _a, _b, _c, _d, _e, _f, _g;
      const root = this.root;
      const step = this.survey.steps[this.stepIndex];
      (_b = (_a = this.callbacks).onStepChange) == null ? void 0 : _b.call(_a, step.id);
      if (this.survey.presentation === "structured") {
        if (!this.shell) {
          const card3 = this.modal.render(root, { heading: "", body: "" }, this.design, this.behavior, {
            onDismiss: this.dismiss,
            onPrimary: this.dismiss,
            onSecondary: this.dismiss
          }, void 0, "survey");
          (_c = card3.querySelector(".legacy-content")) == null ? void 0 : _c.remove();
          const surface3 = createSurveySurface(card3, this.survey.instructions);
          mountThemePresentation(surface3, card3, (_e = (_d = this.design.theme.siteTheme) == null ? void 0 : _d.presentations) == null ? void 0 : _e.survey);
          this.shell = { card: card3, surface: surface3 };
        }
        const { card: card2, surface: surface2 } = this.shell;
        surface2.dataset.movcuesSurveyStepId = step.id;
        this.status("");
        showSurveyStep(surface2, step);
        this.syncQuestions(surface2, step.questions);
        this.syncNavigation(surface2);
        if (focus) {
          const target = surface2.querySelector("h2:not([hidden]),input,textarea,button[data-movcues-option-id]") ?? surface2.querySelector("button.primary:not([hidden])");
          target == null ? void 0 : target.focus();
        }
        return card2;
      }
      const baseStyle = root.firstElementChild;
      Array.from(root.children).forEach((element) => {
        if (element !== baseStyle && element !== this.styles) element.remove();
      });
      const content = { heading: step.content.heading || this.content.heading, body: step.content.body || this.content.body };
      const stepDesign = step.size ? { ...this.design, size: step.size } : this.design;
      const card = this.modal.render(root, content, stepDesign, this.behavior, { onDismiss: this.dismiss, onPrimary: this.dismiss, onSecondary: this.dismiss }, step.builder, "survey");
      let surface = card.querySelector(".movcues-widget");
      if (!surface) {
        (_f = card.querySelector(".legacy-content")) == null ? void 0 : _f.remove();
        surface = document.createElement("section");
        surface.className = "movcues-widget movcues-widget--survey";
        card.appendChild(surface);
      }
      surface.dataset.movcuesSurveyStepId = step.id;
      this.syncQuestions(surface, step.questions);
      if (!surface.querySelector(".movcues-survey-validation")) {
        const status = document.createElement("p");
        status.className = "movcues-survey-validation";
        surface.append(status);
      }
      (_g = surface.querySelector(".movcues-survey-validation")) == null ? void 0 : _g.setAttribute("role", "alert");
      this.syncNavigation(surface);
      return card;
    }
    syncQuestions(surface, questions) {
      const ids = new Set(questions.map((question) => question.id));
      surface.querySelectorAll("[data-movcues-question-id]").forEach((node) => {
        if (!ids.has(node.dataset.movcuesQuestionId ?? "")) node.remove();
      });
      let navigation = surface.querySelector("[data-movcues-survey-action]");
      while (navigation && navigation.parentElement !== surface) navigation = navigation.parentElement;
      for (const question of questions) {
        const matches2 = Array.from(surface.querySelectorAll(`[data-movcues-question-id="${cssEscape(question.id)}"]`));
        matches2.slice(1).forEach((node2) => node2.remove());
        const node = matches2[0] ?? createQuestionNode(question);
        if (!matches2[0]) surface.insertBefore(node, navigation);
        node.dataset.movcuesQuestionType = question.type;
        node.classList.add("movcues-survey-question", `movcues-survey-question--${question.type}`);
        this.bindQuestion(node, question);
        navigation = navigation ?? node.nextElementSibling;
      }
    }
    bindQuestion(node, question) {
      node.classList.remove("has-error");
      if (question.type === "single_choice" || question.type === "multiple_choice" || question.type === "rating" || question.type === "nps") {
        const allowed = question.type === "rating" ? range(question.min, question.max).map(String) : question.type === "nps" ? range(0, 10).map(String) : question.options.map((option) => option.id);
        let controls = Array.from(node.querySelectorAll("[data-movcues-option-id]"));
        if (!controls.length) {
          node.append(ChoiceInput(allowed.map((id) => ({
            id,
            label: "options" in question ? question.options.find((option) => option.id === id).label : id
          }))));
          controls = Array.from(node.querySelectorAll("[data-movcues-option-id]"));
        }
        const updateSelection = () => {
          const answer = this.answers[question.id];
          for (const control2 of controls) {
            const id = control2.dataset.movcuesOptionId;
            const selected = Array.isArray(answer) ? answer.includes(id) : String(answer ?? "") === id;
            control2.classList.toggle("is-selected", selected);
            control2.setAttribute("aria-pressed", String(selected));
          }
        };
        for (const control2 of controls) {
          const id = control2.dataset.movcuesOptionId;
          control2.setAttribute("role", "button");
          control2.onclick = () => {
            if (!allowed.includes(id)) return;
            if (question.type === "multiple_choice") {
              const answer = this.answers[question.id];
              const current = Array.isArray(answer) ? answer : [];
              this.answers[question.id] = current.includes(id) ? current.filter((value2) => value2 !== id) : [...current, id];
            } else this.answers[question.id] = question.type === "rating" || question.type === "nps" ? Number(id) : id;
            updateSelection();
            this.answerChanged(node);
          };
        }
        updateSelection();
        return;
      }
      let input = node.querySelector("[data-movcues-question-input]");
      if (!input) {
        input = TextInput(question);
        node.append(input);
      }
      const control = input;
      const value = this.answers[question.id];
      control.value = typeof value === "string" ? value : "";
      control.placeholder = question.placeholder ?? "";
      if (question.maxLength !== void 0 || this.shell) control.maxLength = question.maxLength ?? 1e4;
      control.oninput = () => {
        this.answers[question.id] = control.value.slice(0, question.maxLength ?? 1e4);
        control.removeAttribute("aria-invalid");
        this.answerChanged(node);
      };
    }
    answerChanged(node) {
      var _a, _b, _c;
      node.classList.remove("has-error");
      (_b = (_a = this.callbacks).onAnswersChange) == null ? void 0 : _b.call(_a, { ...this.answers });
      const surface = (_c = this.root) == null ? void 0 : _c.querySelector(".movcues-widget");
      if (surface) this.syncNavigation(surface);
    }
    status(message) {
      var _a;
      const status = ((_a = this.root) == null ? void 0 : _a.querySelector(".movcues-survey-validation")) ?? null;
      if (status) {
        status.textContent = message;
        if (this.shell) status.hidden = !message;
      }
      return status;
    }
    syncNavigation(surface) {
      const nextIndex = nextSurveyStep(this.survey, this.stepIndex, this.answers);
      const final = nextIndex === null;
      const path = surveyPath(this.survey, this.answers), previousIndex = path[path.indexOf(this.stepIndex) - 1];
      const step = this.survey.steps[this.stepIndex];
      const buttons = Array.from(surface.querySelectorAll("[data-movcues-survey-action]"));
      const back = buttons.filter((button) => button.dataset.movcuesSurveyAction === "back");
      const next = buttons.filter((button) => button.dataset.movcuesSurveyAction === "next");
      const submit = buttons.filter((button) => button.dataset.movcuesSurveyAction === "submit");
      const legacyControls = Boolean(surface.querySelector("[data-movcues-survey-controls]"));
      for (const button of back) {
        button.hidden = !this.survey.allowBack || previousIndex === void 0;
        button.onclick = () => {
          if (this.busy || this.completed || !this.survey.allowBack || previousIndex === void 0) return;
          void this.run(async (isCurrent) => {
            await this.callbacks.onProgress({ ...this.answers }, step.id, "back", this.survey.steps[previousIndex].id);
            if (!isCurrent()) return;
            this.stepIndex = previousIndex;
            this.renderStep(true);
          });
        };
      }
      for (const button of next) {
        button.hidden = final;
        button.onclick = () => {
          if (this.busy || this.completed || nextIndex === null || !this.validateStep()) return;
          void this.run(async (isCurrent) => {
            this.answers = answersOnSurveyPath(this.survey, this.answers);
            await this.callbacks.onProgress({ ...this.answers }, step.id, "next", this.survey.steps[nextIndex].id);
            if (!isCurrent()) return;
            this.stepIndex = nextIndex;
            this.renderStep(true);
          });
        };
      }
      for (const button of submit) {
        button.hidden = !final;
        if (legacyControls || this.shell) button.textContent = this.survey.submitLabel;
        button.onclick = () => {
          if (this.busy || this.completed || !this.validateAll()) return;
          void this.run(async (isCurrent) => {
            this.answers = answersOnSurveyPath(this.survey, this.answers);
            await this.callbacks.onSubmit({ ...this.answers }, step.id);
            if (isCurrent()) this.completed = true;
          });
        };
      }
      this.syncProgress(surface);
    }
    async run(operation) {
      var _a;
      if (this.busy || !this.root) return;
      const generation = this.generation;
      this.busy = true;
      this.retry = operation;
      this.setBusy(true);
      (_a = this.root.querySelector("[data-movcues-survey-retry]")) == null ? void 0 : _a.remove();
      try {
        await operation(() => generation === this.generation && Boolean(this.root));
        if (generation === this.generation) this.retry = null;
      } catch {
        if (generation !== this.generation || !this.root) return;
        const status = this.status("Couldn't save your answers. They are still here. Try again.");
        if (status) {
          const retry = document.createElement("button");
          retry.type = "button";
          retry.dataset.movcuesSurveyRetry = "";
          retry.textContent = "Retry";
          retry.onclick = () => {
            if (this.retry) void this.run(this.retry);
          };
          status.append(" ", retry);
        }
      } finally {
        if (generation === this.generation) {
          this.busy = false;
          this.setBusy(false);
        }
      }
    }
    setBusy(value) {
      var _a;
      (_a = this.root) == null ? void 0 : _a.querySelectorAll("[data-movcues-survey-action],[data-movcues-option-id],[data-movcues-question-input]").forEach((control) => {
        control.disabled = value || this.completed;
      });
    }
    syncProgress(surface) {
      const progress = surface.querySelector("[data-movcues-survey-progress]");
      if (progress) progress.hidden = !this.survey.showProgress;
      const progressLabel = progress == null ? void 0 : progress.querySelector("span:not([data-movcues-survey-progress-bar])");
      if (progressLabel && !progressLabel.querySelector("[data-movcues-survey-progress-bar]")) progressLabel.textContent = `Step ${surveyPath(this.survey, this.answers).indexOf(this.stepIndex) + 1} of ${surveyPath(this.survey, this.answers).length}`;
      const bar = surface.querySelector("[data-movcues-survey-progress-bar]");
      if (bar) bar.style.width = `${(surveyPath(this.survey, this.answers).indexOf(this.stepIndex) + 1) / surveyPath(this.survey, this.answers).length * 100}%`;
    }
    validateStep() {
      return this.validateQuestions(this.survey.steps[this.stepIndex].questions);
    }
    validateAll() {
      const valid = this.validateStep();
      const priorMissing = surveyPath(this.survey, this.answers).some((index) => index !== this.stepIndex && !this.validateQuestions(this.survey.steps[index].questions, false));
      if (valid && priorMissing) this.status("Please go back and answer all required questions before submitting.");
      return valid && !priorMissing;
    }
    validateQuestions(questions, show = true) {
      var _a, _b;
      const missing = questions.filter((question) => question.required && isEmpty(this.answers[question.id]));
      if (show && this.root) {
        for (const question of missing) {
          const node = this.root.querySelector(`[data-movcues-question-id="${cssEscape(question.id)}"]`);
          node == null ? void 0 : node.classList.add("has-error");
          (_a = node == null ? void 0 : node.querySelector("[data-movcues-question-input]")) == null ? void 0 : _a.setAttribute("aria-invalid", "true");
        }
        this.status(missing.length ? "Please answer the required questions before continuing." : "");
        if (this.shell && missing.length) (_b = this.shell.surface.querySelector(".has-error input,.has-error textarea,.has-error button")) == null ? void 0 : _b.focus();
      }
      return missing.length === 0;
    }
    destroy() {
      var _a;
      this.generation++;
      this.modal.destroy();
      (_a = this.styles) == null ? void 0 : _a.remove();
      this.styles = null;
      this.shell = null;
      this.root = null;
      this.retry = null;
    }
  }
  function createQuestionNode(question) {
    const node = document.createElement("div");
    node.dataset.movcuesQuestionId = question.id;
    const label = document.createElement("p");
    label.className = "movcues-survey-question__label";
    label.textContent = `${question.label}${question.required ? " *" : ""}`;
    node.appendChild(label);
    return node;
  }
  function isEmpty(value) {
    return value === void 0 || value === "" || Array.isArray(value) && value.length === 0;
  }
  function range(min, max) {
    return Array.from({ length: max - min + 1 }, (_, index) => min + index);
  }
  function cssEscape(value) {
    return typeof CSS !== "undefined" && CSS.escape ? CSS.escape(value) : value.replace(/["\\]/g, "\\$&");
  }
  class SurveyResponseSession {
    constructor(endpoint, getIdentity, owns) {
      this.endpoint = endpoint;
      this.getIdentity = getIdentity;
      this.owns = owns;
      this.current = { answers: {} };
      this.closed = false;
      this.terminalPending = false;
    }
    load() {
      if (this.resume) return Promise.resolve(this.resume);
      this.starting ?? (this.starting = this.start().finally(() => {
        this.starting = void 0;
      }));
      return this.starting;
    }
    async start() {
      const identity = await this.getIdentity();
      this.requireOwner();
      const response = await this.request(this.endpoint, "POST", identity);
      const data = await response.json();
      this.requireOwner();
      if (!data.responseId) throw new Error("Survey response was not created.");
      this.responseId = data.responseId;
      this.current = this.saved = { answers: data.answers ?? {}, currentStepId: data.currentStepId };
      this.closed = Boolean(data.submittedAt);
      return this.resume = { ...this.current, closed: this.closed };
    }
    answer(answers) {
      this.current = { ...this.current, answers };
    }
    progress(answers, currentStepId) {
      const snapshot = { answers, currentStepId };
      return this.write(snapshot).then(() => {
        this.current = snapshot;
      });
    }
    finish(state, answers = this.current.answers, currentStepId = this.current.currentStepId) {
      this.terminalPending = true;
      return this.write({ answers, currentStepId }, state).finally(() => {
        this.terminalPending = false;
      });
    }
    checkpoint() {
      if (!this.responseId || this.closed || !this.owns()) return;
      if (this.terminalPending) return this.pending;
      if (this.pending) return this.pending.catch(() => {
      }).then(() => this.checkpoint());
      if (this.saved && JSON.stringify(this.current) !== JSON.stringify(this.saved)) return this.write(this.current);
    }
    write(snapshot, state) {
      var _a;
      const operation = (((_a = this.pending) == null ? void 0 : _a.catch(() => {
      })) ?? Promise.resolve()).then(async () => {
        await this.load();
        if (this.closed) return;
        const identity = await this.getIdentity();
        this.requireOwner();
        await this.request(`${this.endpoint}/${encodeURIComponent(this.responseId)}`, "PATCH", {
          ...identity,
          ...snapshot,
          ...state ? { [state]: true } : {}
        });
        this.saved = snapshot;
        if (state === "submitted" || state === "abandoned") this.closed = true;
      });
      const settled = operation.finally(() => {
        if (this.pending === settled) this.pending = void 0;
      });
      this.pending = settled;
      return settled;
    }
    requireOwner() {
      if (!this.owns()) throw new Error("Survey context changed.");
    }
    async request(url, method, data) {
      const body = JSON.stringify(data);
      const options = {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "omit",
        body,
        keepalive: body.length <= 16e3,
        signal: AbortSignal.timeout(12e3)
      };
      const response = await fetch(url, options);
      if (!response.ok) throw new Error("Survey response could not be saved.");
      return response;
    }
  }
  const surveyRuntime = {
    createRenderer: (modal) => new SurveyRenderer(modal),
    createResponse: (...args) => new SurveyResponseSession(...args)
  };
  window.__movcuesSurveyRuntime__ = surveyRuntime;
})();
//# sourceMappingURL=sdk-surveys.js.map
