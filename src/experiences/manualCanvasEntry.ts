import { paintChecklistAuthoringView } from "./editor/ChecklistEditor";
import type { ChecklistView } from "./checklist/ChecklistMarkup";
import { OnsiteCompositionEditor, type CompositionSelection } from "./editor/OnsiteCompositionEditor";
import { copyPresentationIds, presentationProperties, reconcileWidgetSelectors, releaseWidgetProperty } from "./editor/WidgetPresentationEditing";
import { isSourceAuthored } from "./editor/SourceAuthoring";
import { onsiteDocumentFromBuilder, type OnsiteBlock } from "./onsite/OnsiteDocument";
import { builderPreviewCss, getBuilderWidgetPresentation, resolveBuilderPresentation } from "./runtime/BuilderContent";
import { getGuideStepPattern, type DeliveredChecklist, type DeliveredExperience } from "./types";

type ManualSample = (DeliveredExperience | Omit<DeliveredChecklist, "progress">) & { stepId?: string };
type Identity = { session: string; experienceId: string; stepId?: string; revision: number };

function startEditor(sample: ManualSample, identity: Identity, port: MessagePort, selected?: CompositionSelection) {
  let sequence = 0;
  const send = (event: Record<string, unknown>) => port.postMessage({ ...identity, sequence: ++sequence, ...event });
  const definition = sample.definition;
  const checklist = "items" in definition ? definition : undefined;
  const guide = "steps" in definition;
  const survey = "survey" in definition ? definition.survey : undefined;
  const surveyStep = survey?.steps.find(step => step.id === sample.stepId);
  const guideStep = guide ? definition.steps.find(step => step.id === sample.stepId) : undefined;
  const target = guide ? guideStep : survey ? surveyStep : "content" in definition ? definition : undefined;
  const widgetType = checklist ? "checklist" : guideStep ? getGuideStepPattern(guideStep) : "widgetType" in sample ? sample.widgetType : null;
  const builder = checklist?.builder ?? target?.builder;
  const content = target?.content ?? (checklist && { heading: checklist.title, body: checklist.description ?? "" });
  const host = document.querySelector<HTMLElement>(checklist ? "[data-movcues-checklist]" : "[data-movcues-experience-root]");
  const root = host?.shadowRoot;
  if (!widgetType || !builder || !root || !host || !content || survey && !surveyStep) throw new Error("This design has no editable preview. Open its Live Editor.");
  if (checklist) {
    const checklistSurface = root.querySelector<HTMLElement>(".surface");
    if (checklistSurface) checklistSurface.dataset.movcuesBuilderSurface = "";
    const style = root.querySelector("style");
    if (style) style.dataset.movcuesBuilderStyle = "";
  }
  const surface = root.querySelector<HTMLElement>("[data-movcues-builder-surface] > .movcues-widget");
  if (!surface) throw new Error("Use the Live Editor to edit this widget layout.");
  if (surface.hasAttribute("data-movcues-themed-presentation")) throw new Error("Use the Live Editor to edit this inherited HTML layout.");
  if (!isSourceAuthored(builder) && !onsiteDocumentFromBuilder(builder)) throw new Error("Open the Live Editor to update this legacy layout.");
  if (!document.body.contains(host)) document.body.append(host);
  // Cursor-follow widgets need a stable editing surface inside this iframe.
  if (widgetType === "cursor_follow") {
    const anchor = document.createElement("style");
    anchor.textContent = ".card.cursor{left:50%!important;top:50%!important;transform:translate(-50%,-50%)!important}";
    root.append(anchor);
  }
  const theme = definition.design?.theme.siteTheme;
  const presentation = guide ? (definition.visualTheme?.baseTokens ?? theme)?.presentations?.guide : theme?.presentations?.[widgetType];
  const originalLocal = getBuilderWidgetPresentation(builder);
  const inheritedBuilder = originalLocal ? { ...builder, projectData: { ...builder.projectData, widgetPresentation: undefined } } : builder;
  const resolved = resolveBuilderPresentation(inheritedBuilder, surface.cloneNode(true) as HTMLElement, presentation, guide ? "guide" : "widget");
  const inheritedCss = resolved.mode === "css" ? resolved.css : "";
  let css = originalLocal?.css ?? inheritedCss;
  let view: ChecklistView = "expanded";
  const checklistOverlay = checklist ? document.createElement("style") : undefined;
  if (checklistOverlay) {
    const oldPresentation = [...root.querySelectorAll("style")].slice(2).find(style => css && style.textContent?.includes(css));
    oldPresentation?.remove();
    root.append(checklistOverlay);
  }
  const copies = new Map<string, string>();
  const replaceLocal = (value: string) => {
    css = value || inheritedCss;
    if (value) builder.projectData.widgetPresentation = { version: 1, css: value };
    else delete builder.projectData.widgetPresentation;
  };
  let last = "";
  let enabled = false;
  let typing = false;
  let preparingImage = false;
  let pendingEdit = false;
  const markPending = (pending: boolean) => {
    if (pendingEdit === pending) return;
    pendingEdit = pending;
    send({ type: "pending", pending });
  };
  const preventNavigation = (event: Event) => {
    if (event.composedPath().some(node => node instanceof HTMLAnchorElement)) event.preventDefault();
  };
  root.addEventListener("click", preventNavigation, true);

  function selection() {
    const cell = editor.getSelectedCell();
    const block = editor.getSelectedBlock();
    const cellElement = cell ? root!.querySelector<HTMLElement>(`[data-movcues-node-id="${CSS.escape(cell.id)}"]`) : null;
    const blockElement = block ? root!.querySelector<HTMLElement>(`[data-movcues-block-id="${CSS.escape(block.id)}"]`) : null;
    const controlled = presentationProperties(css, cellElement, blockElement);
    const release = !originalLocal || editor.isSource() ? [] : controlled.flatMap(property => {
      const id = block?.id ?? cell?.id;
      return id && css.includes(id) && releaseWidgetProperty(css, id, property) !== undefined ? [property] : [];
    });
    send({ type: "selection", selection: editor.getSelection(), guide, controlled, release,
      cell: cell ? { ...cell, block: undefined, children: cell.children?.map(child => ({ id: child.id })) } : null,
      block: block?.type === "image" && block.src.startsWith("data:") ? { ...block, src: "data:" } : block,
      task: editor.getSelectedTask(), question: editor.getSelectedQuestion(), checklist: checklist && {
        title: checklist.title, description: checklist.description, behavior: checklist.behavior, view,
      }, source: editor.isSource() });
  }
  function snapshot() {
    return {
      builder,
      content: checklist ? { heading: checklist.title, body: checklist.description ?? "" } : content,
      ...(surveyStep && { questions: surveyStep.questions, branching: surveyStep.branching }),
      ...(checklist && { checklist: {
        title: checklist.title, description: checklist.description, items: checklist.items,
        behavior: checklist.behavior, completionMessage: checklist.completionMessage,
      } }),
    };
  }
  function publish() {
    if (!enabled) return;
    const part = snapshot();
    const state = JSON.stringify(part);
    if (state === last) { markPending(false); return; }
    last = state;
    send({ type: "update", part, typing, selection: editor.getSelection() });
    markPending(false);
  }
  const editor = new OnsiteCompositionEditor(root, builder, content, widgetType, guide, {
    presentationCss(document) {
      const local = getBuilderWidgetPresentation(builder);
      if (local && !isSourceAuthored(builder)) {
        const next = reconcileWidgetSelectors(local.css, document.root, copies);
        if (next !== local.css) replaceLocal(next);
      }
      copies.clear();
      if (checklistOverlay) checklistOverlay.textContent = builderPreviewCss("", css, isSourceAuthored(builder));
      return checklist ? "" : css;
    },
    onPatch() { if (checklist) paintChecklistAuthoringView(host, checklist, view); },
    onDuplicate(original, copy) { copyPresentationIds(original, copy, copies); },
    onChange(isTyping) { typing = Boolean(isTyping); if (typing) markPending(true); else publish(); },
    onTransaction: publish,
    onSelectionChange: selection,
    onValidation(errors) { send({ type: "validation", errors }); },
    onImageStatus(message) { preparingImage = Boolean(message); markPending(preparingImage); send({ type: "image", message }); },
    onUndo() { if (editor.flush()) send({ type: "history", direction: "undo" }); },
    onRedo() { if (editor.flush()) send({ type: "history", direction: "redo" }); },
  }, survey && surveyStep ? { config: survey, step: surveyStep } : undefined, checklist, css);
  editor.start();
  if (selected) editor.restoreSelection(selected);
  // Ignore initial compilation of an already saved document. The first
  // transaction incorporates the normalized compiler output.
  last = JSON.stringify(snapshot());
  enabled = true;
  send({ type: "ready" });
  selection();
  let commandSequence = 0;
  const dispose = () => {
    enabled = false;
    root.removeEventListener("click", preventNavigation, true);
    editor.destroy();
    port.close();
    window.removeEventListener("pagehide", dispose);
  };
  window.addEventListener("pagehide", dispose, { once: true });
  port.onmessage = ({ data }) => {
    if (data?.session !== identity.session || data.experienceId !== identity.experienceId ||
      data.stepId !== identity.stepId || data.revision !== identity.revision ||
      !Number.isSafeInteger(data.sequence) || data.sequence <= commandSequence) return;
    commandSequence = data.sequence;
    if (data.type === "dispose") { dispose(); return; }
    if (data.type === "flush") {
      const valid = !preparingImage && editor.flush();
      send({ type: "flushed", request: commandSequence, valid });
      typing = false;
      return;
    }
    if (data.type !== "command" || !editor.flush()) return;
    const active = editor.getSelection();
    const intended = data.selection as CompositionSelection | undefined;
    if (intended && !["root", "parent", "child", "view"].includes(data.command) &&
      (active.kind !== intended.kind || active.kind !== "step" && active.cellId !== ("cellId" in intended ? intended.cellId : undefined) ||
        active.kind === "block" && active.blockId !== ("blockId" in intended ? intended.blockId : undefined))) return;
    typing = false;
    try {
      const value = data.value;
      switch (data.command) {
        case "edit": editor.editSelected(); break;
        case "root": editor.selectStep(); break;
        case "parent": editor.selectParent(); break;
        case "child": editor.selectChild(); break;
        case "format": if (value === "strong" || value === "em" || value === "u") editor.formatInline(value); break;
        case "list": if (value === "ul" || value === "ol") editor.toggleList(value); break;
        case "link": if (typeof value === "string") editor.applyLink(value); break;
        case "cell": if (value && typeof value === "object") editor.updateCell(value); break;
        case "block": if (value && typeof value === "object") {
          const block = editor.getSelectedBlock();
          if (!block || "id" in value || "action" in value || "type" in value) break;
          editor.updateBlock(value as Partial<OnsiteBlock>);
          break;
        }
        case "release-style": {
          const id = editor.getSelectedBlock()?.id ?? editor.getSelectedCell()?.id;
          const local = getBuilderWidgetPresentation(builder);
          if (!local || editor.isSource() || !id || typeof value !== "string") break;
          const next = releaseWidgetProperty(local.css, id, value);
          if (next !== undefined && (next || resolved.mode !== "layout")) { replaceLocal(next); editor.refreshPresentation(); }
          break;
        }
        case "action": if (value && typeof value === "object") editor.updateButtonAction(value); break;
        case "view":
          if (checklist && (value === "expanded" || value === "launcher" || value === "completion")) {
            view = value;
            editor.setChecklistView(view);
            editor.refreshChecklist();
            editor.selectStep();
          }
          break;
        case "checklist":
          if (checklist && value && typeof value === "object") editor.updateChecklist(next => {
            if (typeof value.title === "string") next.title = value.title;
            if (typeof value.description === "string") next.description = value.description;
            if (value.order === "any" || value.order === "sequential") next.behavior.order = value.order;
            if (value.initialState === "expanded" || value.initialState === "collapsed") next.behavior.initialState = value.initialState;
          });
          break;
        case "task": {
          const task = editor.getSelectedTask();
          if (task && value && typeof value === "object") editor.updateChecklist(next => {
            next.items = next.items.map(item => item.id === task.id ? {
              ...item, title: typeof value.title === "string" ? value.title : item.title,
              description: typeof value.description === "string" ? value.description : item.description,
            } : item);
          });
          break;
        }
        case "question": {
          const question = editor.getSelectedQuestion();
          if (question && value && typeof value === "object") editor.updateQuestion({
            ...question, label: typeof value.label === "string" ? value.label : question.label,
            required: typeof value.required === "boolean" ? value.required : question.required,
          });
          break;
        }
        case "image":
          if (typeof value === "string") editor.setImageSource(value);
          else if (value instanceof File) void editor.setImageFile(value);
          break;
      }
      selection();
    } catch (error) {
      send({ type: "validation", errors: [error instanceof Error ? error.message : "The edit is invalid."] });
    }
  };
}

let connected = false;
// Only the embedding dashboard can transfer the port. All editing traffic
// stays on this private, session-bound channel inside the opaque sandbox.
window.addEventListener("message", event => {
  if (window.parent === window || event.source !== window.parent || event.data?.type !== "movcues:manual-canvas-connect" ||
    connected || event.ports.length !== 1) return;
  const { sample, identity, selection } = event.data as { sample: ManualSample; identity: Identity; selection?: CompositionSelection };
  if (sample?.id !== identity?.experienceId || sample?.stepId !== identity?.stepId ||
    typeof identity?.session !== "string" || !Number.isSafeInteger(identity.revision)) return;
  connected = true;
  const [port] = event.ports;
  let retries = 0;
  const attach = () => {
    const root = document.querySelector(sample.kind === "checklist" ? "[data-movcues-checklist]" : "[data-movcues-experience-root]")?.shadowRoot;
    if (!root?.querySelector(".movcues-widget") && retries++ < 15) { setTimeout(attach, 60); return; }
    try { startEditor(sample, identity, port, selection); }
    catch (error) {
      port.postMessage({ ...identity, sequence: 1, type: "unavailable", message: error instanceof Error ? error.message : "Design editing is unavailable." });
      port.close();
    }
  };
  attach();
});
