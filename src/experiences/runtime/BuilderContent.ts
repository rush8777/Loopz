import type { ThemePresentation } from "../../themes/types";
import type { WidgetBuilderState } from "../types";
import type { RenderCallbacks } from "./AnchoredCardRenderer";
import { BUILDER_ALLOWED_ATTRIBUTES, BUILDER_ALLOWED_TAGS, BUILDER_BLOCKED_TAGS, BUILDER_SURVEY_INPUT_TAGS, builderImageUrlIsSafe, builderInputTypeIsSafe, builderLinkUrlIsSafe, defaultThemeLayoutKey, safeScopedBuilderCss, themeCssIsSafe } from "./BuilderContentContract";
import { resolveOrdinaryButtonAction, type OrdinaryButtonAction as BuilderAction, type OrdinaryButtonContext } from "../OrdinaryButtonAction";
export type { OrdinaryButtonAction as BuilderAction } from "../OrdinaryButtonAction";
export type BuilderRenderCallbacks = RenderCallbacks & { onActionId?: (action: BuilderAction, label: string) => void };

export function mountBuilderContent(root: ShadowRoot, card: HTMLElement, builder: WidgetBuilderState, callbacks: BuilderRenderCallbacks, allowSurveyInputs = false, actionContext: OrdinaryButtonContext = "widget", presentation?: ThemePresentation): boolean {
  const html = sanitizeBuilderHtml(builder.html, allowSurveyInputs);
  const css = safeBuilderCss(builder.css);
  if (!html || css === null) return false;
  let style = root.querySelector<HTMLStyleElement>("style[data-movcues-builder-style]");
  if (!style) { style = document.createElement("style"); style.dataset.movcuesBuilderStyle = ""; root.appendChild(style); }
  const themeCss = presentation?.version === 1 && typeof presentation.css === "string" && themeCssIsSafe(presentation.css) ? presentation.css : "";
  const metadata = builder.projectData.movcues as { authoringSurface?: string } | undefined;
  const isDefaultLayout = themeCss && metadata?.authoringSurface !== "source" &&
    builder.projectData.defaultThemeLayout === defaultThemeLayoutKey(builder.html, builder.css);
  const surface = html.find((node): node is HTMLElement => node instanceof HTMLElement && node.matches(".movcues-widget"));
  const applied = isDefaultLayout && surface && presentation?.html && actionContext === "widget" ? applyThemeLayout(surface, presentation.html) : false;
  style.textContent = `${css}\n${isDefaultLayout && (!presentation?.html || applied) ? themeCss : ""}\n${ISOLATION_CSS}`;
  const content = document.createElement("div");
  content.className = "builder-content";
  content.dataset.movcuesBuilderSurface = "";
  content.append(...html);
  card.appendChild(content);
  card.classList.add("builder-card");
  card.addEventListener("click", event => {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-movcues-action-id]") : null;
    if (!target || !card.contains(target)) return;
    const actionId = target.dataset.movcuesActionId;
    if (actionId === "primary") callbacks.onPrimary();
    else if (actionId === "secondary") callbacks.onSecondary();
    else {
      const action = findOnsiteAction(builder, actionId ?? "", actionContext);
      if (action) callbacks.onActionId?.(action, target.textContent?.trim() ?? "");
    }
  });
  return true;
}

function applyThemeLayout(source: HTMLElement, html: string): boolean {
  if (typeof html !== "string" || html.length > 2400) return false;
  const template = document.createElement("template");
  template.innerHTML = html;
  const layout = template.content.firstElementChild;
  if (!(layout instanceof HTMLElement) || template.content.childElementCount !== 1 ||
    !layout.matches(".movcues-widget") || layout.dataset.movcuesWidgetType !== source.dataset.movcuesWidgetType ||
    layout.dataset.movcuesDocumentVersion !== "1" || template.content.textContent?.trim()) return false;
  const elements = Array.from(template.content.querySelectorAll<HTMLElement>("*"));
  if (elements.length > 32 || elements.some(element => !/^(?:DIV|SECTION|HEADER|H[1-4]|P|SPAN|BR|HR)$/.test(element.tagName) ||
    element.getAttributeNames().some(name => !/^(?:class|aria-hidden|data-movcues-(?:content|widget-type|document-version))$/.test(name)) ||
    element.hasAttribute("aria-hidden") && (element === layout || element.childNodes.length || element.hasAttribute("data-movcues-content")))) return false;
  const slots = ["heading", "body", "image", "primary", "secondary"] as const;
  const containers = slots.map(slot => layout.querySelectorAll<HTMLElement>(`[data-movcues-content="${slot}"]`));
  if (containers.some(nodes => nodes.length !== 1 || nodes[0].childNodes.length || !nodes[0].matches("div,span")) ||
    layout.querySelectorAll("[data-movcues-content]").length !== slots.length) return false;
  const sources = [
    source.querySelector('[data-movcues-content="heading"]'),
    source.querySelector('[data-movcues-content="body"]'),
    source.querySelector("img"),
    ...Array.from(source.querySelectorAll("button[data-movcues-action-id]")),
  ];
  if (sources.length > slots.length || Array.from(source.querySelectorAll("a[href],img,button")).some(node =>
    !sources.some(content => content === node || content?.contains(node)))) return false;
  containers.forEach((nodes, index) => {
    const slot = nodes[0];
    const node = sources[index];
    if (!node) { slot.remove(); return; }
    // Leave semantic content markers on the runtime nodes for Live Editor selection.
    slot.dataset.movcuesThemeSlot = slot.dataset.movcuesContent;
    delete slot.dataset.movcuesContent;
    slot.append(node);
  });
  source.classList.add(...layout.classList);
  source.setAttribute("data-movcues-themed-presentation", "");
  source.replaceChildren(...layout.childNodes);
  return true;
}

// Keep the builder surface scoped, but do not clip its visual overflow. The
// authored widget owns internal scrolling (`.movcues-widget { overflow: … }`)
// while shadows, outlines, and corner decorations must be able to paint beyond
// its layout box just as they do in the GrapesJS canvas.
const ISOLATION_CSS = `[data-movcues-themed-presentation] [hidden]{display:none!important}[data-movcues-builder-surface]{position:relative;overflow:visible;contain:layout style}[data-movcues-builder-surface]>.movcues-widget{position:relative!important;inset:auto!important}`;

export function sanitizeBuilderHtml(input: string, allowSurveyInputs = false): ChildNode[] | null {
  const template = document.createElement("template");
  template.innerHTML = input;
  for (const element of Array.from(template.content.querySelectorAll("*"))) {
    const allowedTag = BUILDER_ALLOWED_TAGS.has(element.tagName) || (allowSurveyInputs && BUILDER_SURVEY_INPUT_TAGS.has(element.tagName));
    if (!allowedTag) {
      if (BUILDER_BLOCKED_TAGS.test(element.tagName)) element.remove();
      else element.replaceWith(...Array.from(element.childNodes));
      continue;
    }
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase();
      if (!BUILDER_ALLOWED_ATTRIBUTES.has(name) || name.startsWith("on") || /javascript\s*:/i.test(attribute.value)) element.removeAttribute(attribute.name);
    }
    const action = element.getAttribute("data-movcues-action-id");
    if (action && action !== "primary" && action !== "secondary" && !/^[A-Za-z][A-Za-z0-9_-]{2,63}$/.test(action)) element.removeAttribute("data-movcues-action-id");
    const surveyAction = element.getAttribute("data-movcues-survey-action");
    if (surveyAction && surveyAction !== "back" && surveyAction !== "next" && surveyAction !== "submit") element.removeAttribute("data-movcues-survey-action");
    if (element.tagName === "IMG") {
      const source = element.getAttribute("src") ?? "";
      if (!builderImageUrlIsSafe(source)) element.removeAttribute("src");
    }
    if (element.hasAttribute("src") && element.tagName !== "IMG") element.removeAttribute("src");
    if (element.tagName === "A") {
      const href = element.getAttribute("href") ?? "";
      if (!builderLinkUrlIsSafe(href)) element.removeAttribute("href");
      const target = element.getAttribute("target");
      if (target && target !== "_blank" && target !== "_self") element.removeAttribute("target");
      if (target === "_blank") element.setAttribute("rel", "noopener noreferrer");
    } else {
      element.removeAttribute("href"); element.removeAttribute("target"); element.removeAttribute("rel");
    }
    if (element.tagName === "INPUT") {
      const type = (element.getAttribute("type") ?? "text").toLowerCase();
      if (!builderInputTypeIsSafe(type)) element.setAttribute("type", "text");
    }
  }
  const root = template.content.querySelector(".movcues-widget");
  if (!root) return null;
  for (const slot of ["primary", "secondary"]) {
    const actions = Array.from(template.content.querySelectorAll(`[data-movcues-action-id="${slot}"]`));
    actions.slice(1).forEach(action => action.remove());
  }
  return Array.from(template.content.childNodes);
}

function findOnsiteAction(builder: WidgetBuilderState, id: string, context: OrdinaryButtonContext): BuilderAction | null {
  const movcues = builder.projectData.movcues; const bindings = movcues && typeof movcues === "object" ? (movcues as Record<string, unknown>).actionBindings : null;
  const candidate = bindings && typeof bindings === "object" ? (bindings as Record<string, unknown>)[id] : null;
  const action = resolveOrdinaryButtonAction(id, candidate, context);
  if (action?.type === "open_url" && !builderLinkUrlIsSafe(action.url)) return null;
  return action;
}

export function safeBuilderCss(input: string): string | null {
  return safeScopedBuilderCss(input);
}
