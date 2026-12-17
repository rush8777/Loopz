import type { InterfaceReader, HighlightTarget } from "../interfaceKnowledge/types";
import { waitForTransition } from "./transition";

export type ClaimedOperation = {
  id: string; expiresAt: number; highlightActionId: string;
  action: "click" | "type" | "select" | "navigate";
  completion: "expanded" | "visible" | "local_value" | "route";
  target: HighlightTarget; expected: HighlightTarget; value?: string;
};

function unobstructed(element: HTMLElement) {
  const rect = element.getBoundingClientRect();
  const left = Math.max(0, rect.left), right = Math.min(innerWidth, rect.right);
  const top = Math.max(0, rect.top), bottom = Math.min(innerHeight, rect.bottom);
  if (left >= right || top >= bottom) return false;
  const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
  return !!hit && (hit === element || element.contains(hit));
}

function setValue(element: HTMLInputElement | HTMLSelectElement, value: string) {
  const prototype = element instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLSelectElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
  if (!setter) return false;
  setter.call(element, value);
  element.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
  return true;
}

function nonSubmitting(element: HTMLElement) {
  return !element.closest("a[href],label,[contenteditable]") &&
    (!element.matches("button,input") || element.getAttribute("type")?.toLowerCase() === "button" ||
      element instanceof HTMLButtonElement && !element.form);
}

export async function executeOperation(operation: ClaimedOperation, reader: InterfaceReader, signal: AbortSignal, canDispatch: () => boolean) {
  const resolve = reader.resolveExecutionTarget;
  const initial = resolve?.(operation.target, signal);
  if (!(initial instanceof HTMLElement) || !canDispatch()) return "unknown";
  initial.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  const target = resolve?.(operation.target, signal);
  if (!(target instanceof HTMLElement) || target !== initial || !unobstructed(initial) || signal.aborted || !canDispatch() ||
    Date.now() >= operation.expiresAt || target.closest('[aria-busy="true"],[data-movcues-editor]')) return "unknown";

  if (operation.action === "navigate" && target instanceof HTMLAnchorElement && operation.target.destination &&
    !target.hasAttribute("download") && (!target.target || target.target === "_self") && (!document.querySelector("base[target]") || target.target === "_self")) {
    const destination = new URL(target.href);
    if (destination.origin !== location.origin || destination.search || destination.hash || destination.pathname !== operation.target.destination ||
      destination.pathname === location.pathname) return "unknown";
    target.click();
    return "navigating";
  }
  if (operation.action === "click" && nonSubmitting(target) && reader.matchesTransition &&
    (operation.completion === "expanded" || operation.completion === "visible")) {
    const check = () => reader.matchesTransition!({ target: operation.expected, expanded: operation.completion === "expanded" }, signal);
    if (check() || operation.completion === "expanded" && target.getAttribute("aria-expanded") !== "false") return "unknown";
    const result = waitForTransition(signal, check, 3500);
    target.click();
    return await result ? "observed" : "unknown";
  }
  const value = operation.value;
  if (typeof value !== "string" || operation.completion !== "local_value") return "unknown";
  let check: (() => boolean) | undefined;
  if (operation.action === "type" && target instanceof HTMLInputElement && target.type === "number" &&
      !target.readOnly && !target.matches(":disabled")) {
    // Validate the exact reviewed value on a detached input before dispatching any events.
    const candidate = target.cloneNode() as HTMLInputElement;
    candidate.value = value;
    if (!value || candidate.value !== value || !Number.isFinite(candidate.valueAsNumber) || !candidate.validity.valid) return "unknown";
    if (target.value !== value && !setValue(target, value)) return "unknown";
    check = () => target.value === value && target.validity.valid;
  } else if (operation.action === "type" && target instanceof HTMLInputElement && ["search", "text"].includes(target.type) &&
    !target.readOnly && !target.disabled && !target.form && (target.maxLength < 0 || value.length <= target.maxLength)) {
    if (target.value !== value && !setValue(target, value)) return "unknown";
    check = () => target.value === value;
  } else if (operation.action === "select" && target instanceof HTMLSelectElement && !target.multiple && !target.disabled &&
      Array.from(target.options).filter(option => option.value === value && !option.disabled && !option.closest("optgroup[disabled]")).length === 1) {
    if (target.value !== value && !setValue(target, value)) return "unknown";
    check = () => target.value === value;
  } else if (operation.action === "select" && target instanceof HTMLInputElement && ["radio", "checkbox"].includes(target.type) &&
      target.value === value && !target.disabled) {
    if (!target.checked) target.click();
    check = () => target.checked;
  } else if (operation.action === "select" && operation.target.role === "option" && value === operation.target.label && nonSubmitting(target)) {
    if (target.getAttribute("aria-selected") !== "true") target.click();
    check = () => target.getAttribute("aria-selected") === "true";
  }
  if (!check) return "unknown";
  await new Promise<void>(resolveFrame => requestAnimationFrame(() => resolveFrame()));
  return !signal.aborted && canDispatch() && resolve?.(operation.target, signal) === target && check() ? "local" : "unknown";
}

export type ExecutionAdapter = typeof executeOperation;
