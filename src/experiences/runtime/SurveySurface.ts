import type { SurveyQuestion, SurveyStep } from "../types";

export const LEGACY_SURVEY_STYLES = `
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

export function createSurveySurface(card: HTMLElement, instructions?: string) {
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
  const instruction = surface.querySelector<HTMLElement>("[data-instructions]")!;
  instruction.textContent = instructions ?? "";
  instruction.hidden = !instructions;
  return surface;
}

export function showSurveyStep(surface: HTMLElement, step: SurveyStep): void {
  const heading = surface.querySelector("h2")!;
  heading.textContent = step.content.heading;
  heading.hidden = !step.content.heading;
  const description = surface.querySelector<HTMLElement>("[data-description]")!;
  description.textContent = step.content.body;
  description.hidden = !step.content.body;
  surface.querySelector("header")!.hidden = heading.hidden && description.hidden && surface.querySelector<HTMLElement>("[data-instructions]")!.hidden;
  const questions = surface.querySelector<HTMLElement>("[data-questions]")!;
  questions.replaceChildren(...step.questions.map(questionNode));
}

function questionNode(question: SurveyQuestion): HTMLElement {
  const node = document.createElement("fieldset");
  node.dataset.movcuesQuestionId = question.id;
  const label = document.createElement("legend");
  label.className = "movcues-survey-question__label";
  label.textContent = question.label + (question.required ? " (required)" : "");
  node.append(label);
  switch (question.type) {
    case "short_text": case "long_text": node.append(TextInput(question)); break;
    case "single_choice": case "multiple_choice": node.append(ChoiceInput(question.options)); break;
    case "rating": case "nps": node.append(ScaleInput(question.type === "nps" ? 0 : question.min, question.type === "nps" ? 10 : question.max)); break;
  }
  return node;
}

export function TextInput(question: Extract<SurveyQuestion, { type: "short_text" | "long_text" }>): HTMLInputElement | HTMLTextAreaElement {
  const input = document.createElement(question.type === "long_text" ? "textarea" : "input");
  input.dataset.movcuesQuestionInput = "";
  input.className = "movcues-survey-input";
  input.setAttribute("aria-label", question.label);
  input.required = Boolean(question.required);
  return input;
}

export function ChoiceInput(options: { id: string; label: string }[]): HTMLElement {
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

function ScaleInput(min: number, max: number): HTMLElement {
  return ChoiceInput(Array.from({ length: max - min + 1 }, (_, index) => {
    const value = String(index + min);
    return { id: value, label: value };
  }));
}
