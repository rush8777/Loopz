import type { InterfaceReader, HighlightTarget, LiveControl } from "../interfaceKnowledge/types";
import { waitForTransition } from "./transition";
import { ExecutionCursor } from "./executionCursor";

export type ClaimedOperation = {
  id: string; expiresAt: number; highlightActionId: string;
  action: "click" | "type" | "select" | "navigate" | "clear";
  live?:true;
  completion: "expanded" | "visible" | "local_value" | "route";
  target: HighlightTarget & Partial<LiveControl>; expected: HighlightTarget; value?: string; valueKind?: "checkbox_state";
};

function unobstructed(element: HTMLElement) {
  const rect = element.getBoundingClientRect();
  const left = Math.max(0, rect.left), right = Math.min(innerWidth, rect.right);
  const top = Math.max(0, rect.top), bottom = Math.min(innerHeight, rect.bottom);
  if (left >= right || top >= bottom) return false;
  const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
  return !!hit && (hit === element || element.contains(hit));
}

function setValue(element: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string) {
  const prototype = element instanceof HTMLInputElement ? HTMLInputElement.prototype : element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLSelectElement.prototype;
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
  const resolve = operation.live ? (target:HighlightTarget,signal:AbortSignal) => reader.resolveLiveTarget?.(target as LiveControl,signal) : reader.resolveExecutionTarget;
  const initial = resolve?.(operation.target, signal);
  if (!(initial instanceof HTMLElement) || !canDispatch()) return "unknown";
  initial.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  const target = initial;
  const valid = () => !signal.aborted && canDispatch() && Date.now() < operation.expiresAt &&
    resolve?.(operation.target, signal) === initial && unobstructed(initial) &&
    !initial.closest('[aria-busy="true"],[data-movcues-editor]');
  if (!valid()) return "unknown";

  const cursor = new ExecutionCursor(signal);
  let navigating = false;
  try {
    if (!await cursor.move(initial, () => !signal.aborted && canDispatch() && Date.now() < operation.expiresAt) || !valid()) return "unknown";
    // Focus can cause application handlers to replace or disable the input.
    // Recheck the exact authorized target and constraints before any mutation.
    const focus = () => { initial.focus({ preventScroll: true }); return valid(); };
    const dispatch = () => cursor.dispatch(initial);
    const verified = async (outcome: "local" | "observed") => {
      if (!signal.aborted && canDispatch()) await cursor.verified(initial);
      return !signal.aborted && canDispatch() ? outcome : "unknown";
    };

    if (operation.live) {
      const facts=operation.target as LiveControl;
      const stillSame=()=>!signal.aborted&&canDispatch()&&reader.resolveLiveTarget?.(facts,signal,false)===target;
      if(operation.action==="navigate" && target instanceof HTMLAnchorElement && facts.destination) {
        const url=new URL(target.href);
        if(url.origin!==location.origin||url.search||url.hash||(url.pathname.replace(/\/$/,"")||"/")!==facts.destination||target.hasAttribute("download")) return "unknown";
        cursor.dispatch(target,true);
        // Use only the verified same-origin URL, not an arbitrary click handler.
        navigating=true;location.assign(url.href);return "navigating";
      }
      if(operation.action==="navigate" && target instanceof HTMLAnchorElement && !facts.destination) {
        const url=new URL(target.href || location.href,location.href);
        if(url.origin!==location.origin || url.username || url.password || url.search || url.hash || url.pathname!==location.pathname || target.hasAttribute("download") ||
          target.target && target.target!=="_self" || document.querySelector("base[target]") && !target.target || !valid()) return "unknown";
        dispatch();target.click();
        return "unknown";
      }
      let check:(()=>boolean)|undefined;
      if(operation.action==="click" && nonSubmitting(target)) {
        if(facts.role==="tab" && facts.selected!==true) check=()=>target.getAttribute("aria-selected")==="true";
        else if(facts.expanded===false) check=()=>target.getAttribute("aria-expanded")==="true";
        else if(facts.role==="option"&&facts.selected!==true) check=()=>target.getAttribute("aria-selected")==="true";
        if(!check||check()||!valid()) return "unknown";
        const changed=waitForTransition(signal,check,3500);
        dispatch();target.click();
        if(!await changed) return "unknown";
      } else if((operation.action==="type"||operation.action==="clear") && (target instanceof HTMLTextAreaElement||target instanceof HTMLInputElement&&["number","search","text"].includes(target.type))) {
        const value=operation.action==="clear"?"":operation.value;
        if(typeof value!=="string"||target.readOnly||target.maxLength>=0&&value.length>target.maxLength) return "unknown";
        const candidate=target.cloneNode() as HTMLInputElement|HTMLTextAreaElement;
        candidate.value=value;
        if(candidate.value!==value||operation.action!=="clear"&&!candidate.validity.valid||!valid()) return "unknown";
        if(target.value!==value){dispatch();if(!setValue(target,value))return "unknown";}
        check=()=>target.value===value;
      } else if(operation.action==="select"&&target instanceof HTMLSelectElement&&!target.multiple) {
        const options=Array.from(target.options).filter(o=>!o.disabled&&!o.closest("optgroup[disabled]")&&(o.label||o.textContent)?.normalize("NFKC").replace(/\s+/g," ").trim()===operation.value);
        if(options.length!==1||!valid())return "unknown";
        if(target.value!==options[0].value){dispatch();if(!setValue(target,options[0].value))return "unknown";}
        check=()=>target.selectedOptions.length===1&&target.selectedOptions[0]===options[0];
      } else if(operation.action==="select"&&target instanceof HTMLInputElement&&["checkbox","radio"].includes(target.type)&&["true","false"].includes(operation.value??"")) {
        const desired=operation.value==="true";
        if(target.indeterminate||target.type==="radio"&&!desired||!valid())return "unknown";
        if(target.checked!==desired){dispatch();target.click();}
        check=()=>target.checked===desired&&!target.indeterminate;
      }
      if(!check)return "unknown";
      await new Promise<void>(done=>requestAnimationFrame(()=>done()));
      if(!stillSame()||!check())return "unknown";
      const outcome=await verified("local");
      return outcome==="local"&&stillSame()&&check()?"local":"unknown";
    }

    if (operation.action === "navigate" && target instanceof HTMLAnchorElement && operation.target.destination &&
      !target.hasAttribute("download") && (!target.target || target.target === "_self") && (!document.querySelector("base[target]") || target.target === "_self")) {
      const destination = new URL(target.href);
      if (destination.origin !== location.origin || destination.search || destination.hash || destination.pathname !== operation.target.destination ||
        destination.pathname === location.pathname) return "unknown";
      cursor.dispatch(target, true);
      target.click();
      navigating = true;
      return "navigating";
    }
    if (operation.action === "click" && nonSubmitting(target) && reader.matchesTransition &&
      (operation.completion === "expanded" || operation.completion === "visible")) {
      const check = () => reader.matchesTransition!({ target: operation.expected, expanded: operation.completion === "expanded" }, signal);
      if (check() || operation.completion === "expanded" && target.getAttribute("aria-expanded") !== "false") return "unknown";
      const result = waitForTransition(signal, check, 3500);
      dispatch();
      target.click();
      if (!await result) return "unknown";
      const outcome = await verified("observed");
      return outcome === "observed" && check() ? "observed" : "unknown";
    }
    const value = operation.value;
    if (typeof value !== "string" || operation.completion !== "local_value") return "unknown";
    let check: (() => boolean) | undefined;
    if (operation.action === "type" && (target instanceof HTMLTextAreaElement ||
      target instanceof HTMLInputElement && ["number", "search", "text"].includes(target.type))) {
      const acceptable = () => {
        if (!value || target.readOnly || target.matches(":disabled") || target instanceof HTMLInputElement && !["number", "search", "text"].includes(target.type)) return false;
        if (target.maxLength >= 0 && value.length > target.maxLength) return false;
        if (target.minLength >= 0 && value.length < target.minLength) return false;
        const candidate = target.cloneNode() as HTMLInputElement | HTMLTextAreaElement;
        candidate.value = value;
        return candidate.value === value && candidate.validity.valid &&
          (!(candidate instanceof HTMLInputElement) || candidate.type !== "number" || Number.isFinite(candidate.valueAsNumber));
      };
      if (!acceptable() || !focus() || !acceptable()) return "unknown";
      if (target.value !== value) { dispatch(); if (!setValue(target, value)) return "unknown"; }
      check = () => target.value === value && target.validity.valid;
    } else if (operation.action === "select" && operation.valueKind === "checkbox_state") {
      if (!["true", "false"].includes(value)) return "unknown";
      const desired = value === "true";
      if (target instanceof HTMLInputElement && target.type === "checkbox" && !target.matches(":disabled")) {
        if (target.indeterminate) return "unknown";
        if (target.checked !== desired) { dispatch(); target.click(); }
        check = () => target.checked === desired && !target.indeterminate;
      } else if (operation.target.role === "checkbox" && target.getAttribute("role") === "checkbox" && nonSubmitting(target) &&
        ["true", "false"].includes(target.getAttribute("aria-checked") ?? "")) {
        if (target.getAttribute("aria-checked") !== value) { dispatch(); target.click(); }
        check = () => target.getAttribute("aria-checked") === value;
      }
    } else if (operation.action === "select" && target instanceof HTMLSelectElement && !target.multiple && !target.matches(":disabled") &&
        Array.from(target.options).filter(option => option.value === value && !option.disabled && !option.closest("optgroup[disabled]")).length === 1) {
      if (target.value !== value) { dispatch(); if (!setValue(target, value)) return "unknown"; }
      check = () => target.value === value;
    } else if (operation.action === "select" && target instanceof HTMLInputElement && ["radio", "checkbox"].includes(target.type) &&
        target.value === value && !target.matches(":disabled")) {
      if (!target.checked) { dispatch(); target.click(); }
      check = () => target.checked;
    } else if (operation.action === "select" && operation.target.role === "option" && value === operation.target.label && nonSubmitting(target)) {
      if (target.getAttribute("aria-selected") !== "true") { dispatch(); target.click(); }
      check = () => target.getAttribute("aria-selected") === "true";
    }
    if (!check) return "unknown";
    await new Promise<void>(resolveFrame => requestAnimationFrame(() => resolveFrame()));
    if (!signal.aborted && canDispatch() && resolve?.(operation.target, signal) === target && check()) {
      const result = await verified("local");
      return result === "local" && resolve?.(operation.target, signal) === target && check() ? "local" : "unknown";
    }
    return "unknown";
  } finally { if (!navigating) cursor.dispose(); }
}

export type ExecutionAdapter = typeof executeOperation;
