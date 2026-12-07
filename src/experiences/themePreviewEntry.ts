import { presentGuidance } from "./interfaceKnowledge/GuidancePresentation";
import type { GuidancePresentationOptions } from "./interfaceKnowledge/types";
import { mountGeoAgent } from "./geoAgent/widget";
import type { DeliveredGeoAgent, GeoAgentRuntime } from "./geoAgent/types";
import { ChecklistRenderer } from "./runtime/ChecklistRenderer";
import { ExperienceRenderer, mountGuidanceFollower } from "./runtime/ExperienceRenderer";
import { getGuideStepPattern, isGuideDefinition, type DeliveredChecklist, type DeliveredExperience } from "./types";

type Preview = ((DeliveredExperience & { kind: "widget" | "guide" }) | Omit<DeliveredChecklist, "progress">) & { stepId?: string };

type GeoThemeSample = { kind: "widget"; widgetType: "geo_agent"; definition: Pick<DeliveredGeoAgent, "configuration"> };

const experience = new ExperienceRenderer();
const checklist = new ChecklistRenderer();
const ignore = () => {};
const previewTarget = { primarySelector: "#theme-preview-target", fallbackSelectors: [], reliability: "reliable" as const };
let observer: ResizeObserver | undefined;
let geoAgent: GeoAgentRuntime | undefined;


function prepareCanvasSample(sample: Preview): Preview {
  if (sample.kind === "checklist") return sample;
  const definition = sample.definition;
  if (isGuideDefinition(definition)) {
    return { ...sample, definition: { ...definition, steps: definition.steps.map(step => {
      if (step.id !== sample.stepId) return step;
      // Use a representative element in this document and show the step immediately.
      const anchored = getGuideStepPattern(step) === "anchored_card";
      const advance = step.advance;
      return {
        ...step, presentation: undefined, target: anchored ? previewTarget : undefined,
        advance: advance?.type === "element_click" || advance?.type === "element_hover"
          ? { ...advance, target: previewTarget }
          : advance,
      };
    }) } };
  }
  if (sample.widgetType === "anchored_card" || sample.widgetType === "hotspot")
    return { ...sample, definition: { ...definition, target: previewTarget } };
  return sample;
}

function reportCanvasBounds(renderId: number, anchored: boolean, inspection?: { css?: string }) {
  const experienceRoot = document.querySelector("[data-movcues-experience-root]")?.shadowRoot;
  const checklistRoot = document.querySelector("[data-movcues-checklist]")?.shadowRoot;
  const geoPanel = document.querySelector("[data-movcues-geo-agent]")?.shadowRoot?.querySelector("section");
  const component = geoPanel ?? experienceRoot?.querySelector(".card") ?? checklistRoot?.querySelector(".surface");
  const target = anchored ? document.getElementById("theme-preview-target") : null;
  let previous = "";
  function fail() {
    if (inspection) window.parent.postMessage({ type: "movcues:theme-preview-unrenderable", renderId }, "*");
  }
  function publish() {
    const boxes = [component, target].flatMap(element => element ? [element.getBoundingClientRect()] : []);
    if (!component || !boxes.length) { fail(); return; }
    const x = Math.max(0, Math.floor(Math.min(...boxes.map(item => item.left)) - 12));
    const y = Math.max(0, Math.floor(Math.min(...boxes.map(item => item.top)) - 12));
    const right = Math.min(innerWidth, Math.ceil(Math.max(...boxes.map(item => item.right)) + 12));
    const bottom = Math.min(innerHeight, Math.ceil(Math.max(...boxes.map(item => item.bottom)) + 12));
    if (right <= x || bottom <= y) { fail(); return; }
    const bounds = { x, y, width: right - x, height: bottom - y };
    const surface = component.querySelector<HTMLElement>(".movcues-widget") ?? component;
    if (inspection?.css && !Array.from(component.getRootNode() instanceof ShadowRoot
      ? (component.getRootNode() as ShadowRoot).querySelectorAll("style") : []).some(style => style.textContent?.includes(inspection.css!))) {
      fail();
      return;
    }
    const outside = (rect: DOMRect) => rect.left < -4 || rect.right > innerWidth + 4;
    const measured = [component, surface];
    if (inspection) measured.push(...surface.querySelectorAll<HTMLElement>('[data-movcues-content="heading"],[data-movcues-content="body"]'));
    const horizontalOverflow = measured.some(node => (inspection && node.clientWidth > 0 && outside(node.getBoundingClientRect())) || node.getBoundingClientRect().width > innerWidth + 4 || node.clientWidth > 0 && node.scrollWidth > node.clientWidth + 4);
    const hiddenControl = Array.from(component.querySelectorAll<HTMLElement>("button,input,select,textarea")).some(control => {
      if (control.closest('[hidden],[aria-hidden="true"],[data-movcues-checklist-view]:not(.is-active)')) return false;
      if (!inspection && !control.parentElement?.getClientRects().length) return false;
      const rect = control.getBoundingClientRect();
      const style = getComputedStyle(control);
      return style.display === "none" || style.visibility === "hidden" || rect.width === 0 || rect.height === 0 || Boolean(inspection && outside(rect));
    });
    const checks = { horizontalOverflow, hiddenControl };
    const key = JSON.stringify({ bounds, checks });
    if (key === previous) return;
    previous = key;
    window.parent.postMessage({ type: "movcues:theme-preview-rendered", renderId, bounds, inspection: checks }, "*");
  }
  // An opaque-origin iframe below the fold may not get animation frames.
  // The first measurement uses the runtime DOM that has just been mounted.
  publish();
  observer?.disconnect();
  if (component && typeof ResizeObserver !== "undefined") {
    observer = new ResizeObserver(publish);
    observer.observe(component);
  }
}

const themeElementSelectors = {
  heading: '[data-movcues-content="heading"]',
  description: '[data-movcues-content="body"]',
  image: 'img',
  primary: '.movcues-button--primary',
  secondary: '.movcues-button--secondary',
  surveyHeading: '.survey-heading h2',
  surveyOptions: '.movcues-survey-option',
  surveyInput: '.movcues-survey-input',
  surveyProgress: '[data-movcues-survey-progress-bar]',
  surveyNavigation: '[data-movcues-survey-action]',
  checklistTitle: '[data-movcues-checklist-role="title"]',
  checklistProgress: '.movcues-checklist-progress-track',
  checklistItems: '.movcues-checklist__item',
  geoMessages: '.messages',
  geoComposer: 'form',
  geoSuggestion: '.suggestions button',
} as const;

let studioRenderId: number | undefined;
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && studioRenderId !== undefined) {
    window.parent.postMessage({ type: "movcues:theme-preview-clear", renderId: studioRenderId }, "*");
  }
}, true);
document.addEventListener("click", event => {
  if (!event.shiftKey || studioRenderId === undefined) return;
  const path = event.composedPath().filter((node): node is Element => node instanceof Element);
  const selection = Object.entries(themeElementSelectors).find(([, selector]) => path.some(node => node.matches(selector)));
  if (!selection) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  window.parent.postMessage({ type: "movcues:theme-preview-element", renderId: studioRenderId, element: selection[0] }, "*");
}, true);

let guidancePreview: AbortController | undefined;
if (window.parent !== window) window.addEventListener("message", event => {
  if (event.source !== window.parent || event.data?.type !== "movcues:guidance-preview") return;
  const target = document.getElementById("geo-guidance-preview-target");
  const presentation = event.data.presentation as GuidancePresentationOptions | undefined;
  if (!target || !presentation?.preferences) return;
  guidancePreview?.abort();
  guidancePreview = new AbortController();
  const preferences = event.data.touch && presentation.preferences.mode === "cursor_follow"
    ? { ...presentation.preferences, mode: "anchored" as const } : presentation.preferences;
  const rendered = presentGuidance(target, { ...presentation, preferences, mountFollower: mountGuidanceFollower }, guidancePreview.signal,
    () => target.isConnected, ignore);
  if (rendered) window.parent.postMessage({ type: "movcues:guidance-preview-ready", renderId: event.data.renderId }, "*");
});

// Loaded only in the dashboard preview iframe. No SDK initialization,
// analytics, storage, navigation, or visitor requests are needed.
if (window.parent !== window) window.addEventListener("message", event => {
  if (event.source !== window.parent || event.data?.type !== "movcues:theme-preview") return;
  const requested = event.data.sample as Preview | GeoThemeSample;
  if (!requested?.definition) return;
  const canvas = event.data.canvas === true && Number.isSafeInteger(event.data.renderId);
  const studio = canvas && event.data.studio === true;
  const editing = canvas && event.data.editing === true;
  const inspection = canvas && event.data.inspection === true ? {
    css: typeof event.data.expectedCss === "string" && event.data.expectedCss.length <= 5000 ? event.data.expectedCss as string : undefined,
  } : undefined;
  studioRenderId = studio ? event.data.renderId : undefined;
  observer?.disconnect();
  geoAgent?.destroy();
  geoAgent = undefined;
  experience.destroy();
  checklist.destroy();
  if (requested.kind === "widget" && requested.widgetType === "geo_agent") {
    document.getElementById("theme-preview-target")?.remove();
    const { configuration } = requested.definition;
    if (configuration?.schemaVersion !== 1) return;
    geoAgent = mountGeoAgent({ id: "theme-preview-geo-agent", versionId: "preview", configuration },
      { preview: true, ownerKey: "", siteId: "", apiBase: "", onUnavailable: ignore });
    if (canvas) reportCanvasBounds(event.data.renderId, false, inspection);
    return;
  }
  const sample = canvas ? prepareCanvasSample(requested) : requested;
  const anchoredGuide = sample.kind === "guide" && isGuideDefinition(sample.definition) &&
    sample.definition.steps.some(step => step.id === sample.stepId && getGuideStepPattern(step) === "anchored_card");
  const needsTarget = (canvas ? anchoredGuide : sample.kind === "guide") || (sample.kind === "widget" && (sample.widgetType === "anchored_card" || sample.widgetType === "hotspot"));
  if (canvas) document.getElementById("theme-preview-target")?.remove();
  if (needsTarget && !document.getElementById("theme-preview-target")) {
    const target = document.createElement("button");
    target.id = "theme-preview-target";
    target.type = "button";
    target.textContent = canvas ? event.data.targetLabel ?? "Target element" : "Example page element";
    document.body.append(target);
  }
  if (sample.kind === "checklist") {
    const completedOnLoad = studio && sample.definition.items.length > 1 ? [sample.definition.items[0].id] : [];
    const render = (collapsed = false, completed: string[] = []): void => {
      const mounted = checklist.render({
      ...sample,
      kind: "checklist",
      definition: sample.definition,
      progress: {
        stateId: "preview",
        collapsed,
        dismissed: false,
        complete: completed.length > 0 && completed.length === sample.definition.items.length,
        completionAcknowledged: false,
        completedItemIds: completed,
        items: sample.definition.items.map(item => ({ id: item.id, state: completed.includes(item.id) ? "completed" : "available" })),
      },
    }, {
      onOpen: editing ? ignore : () => render(false, completed),
      onCollapse: editing ? ignore : () => render(true, completed),
      onDismiss: editing ? ignore : () => render(true, completed),
      onAcknowledge: editing ? ignore : () => render(false, completedOnLoad),
      onItemClick: editing ? ignore : id => render(false, [...new Set([...completed, id])]),
      });
      if (canvas && mounted) reportCanvasBounds(event.data.renderId, false, inspection);
      if (canvas && !mounted) window.parent.postMessage({ type: "movcues:theme-preview-unrenderable", renderId: event.data.renderId }, "*");
    };
    render(canvas && !studio && !inspection && !editing && sample.definition.behavior.initialState === "collapsed", completedOnLoad);
  } else {
    const survey = sample.widgetType === "survey";
    const interactive = event.data.interactive === true || (survey && studio);
    const rendered = () => {
      if (canvas) reportCanvasBounds(event.data.renderId, false, inspection);
      else window.parent.postMessage({ type: "movcues:theme-preview-rendered", renderId: event.data.renderId }, "*");
    };
    const mounted = experience.render(sample, {
      onVisible: ignore, onDismiss: interactive && !editing ? () => experience.destroy() : ignore, onAction: ignore, onComplete: ignore,
      onSurveyMounted: rendered,
      onSurveySubmit: interactive ? () => {
        const card = document.querySelector("[data-movcues-experience-root]")?.shadowRoot?.querySelector(".structured-survey");
        if (card) { const status = document.createElement("p"); status.setAttribute("role", "status"); status.textContent = "Preview complete"; card.replaceChildren(status); }
      } : ignore,
    }, sample.stepId);
    if (!mounted && canvas) {
      window.parent.postMessage({ type: "movcues:theme-preview-unrenderable", renderId: event.data.renderId }, "*");
      return;
    }
    if (survey) return;
    if (sample.widgetType === "hotspot") document.querySelector("[data-movcues-experience-root]")?.shadowRoot
      ?.querySelector<HTMLButtonElement>(".hotspot")?.click();
  }
  if (canvas && sample.kind !== "checklist") reportCanvasBounds(event.data.renderId, needsTarget, inspection);
  if (!canvas) window.parent.postMessage({ type: "movcues:theme-preview-rendered" }, "*");
});
