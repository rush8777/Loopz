import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { executeOperation, type ClaimedOperation } from "../src/experiences/geoAgent/executionAdapter";
import { reader } from "../src/experiences/interfaceKnowledge/reader";

const target = { label: "Invoice search", role: "textbox", selectors: ['[data-testid="invoice-search"]'] };
const claim = (overrides: Partial<ClaimedOperation> = {}): ClaimedOperation => ({
  id: "claim", expiresAt: Date.now() + 8000, highlightActionId: "highlight",
  action: "type", target, expected: target, completion: "local_value", value: "Acme", ...overrides,
});
const dispatch = (op = claim(), signal = new AbortController().signal) => executeOperation(op, reader, signal, () => true);

describe("Geo execution browser adapter", () => {
  beforeEach(() => {
    document.body.innerHTML = '<input type="search" aria-label="Invoice search" data-testid="invoice-search">';
    const field = document.querySelector("input")!;
    Object.defineProperty(field, "scrollIntoView", { value: vi.fn() });
    vi.spyOn(field, "getBoundingClientRect").mockReturnValue(new DOMRect(1, 1, 100, 20));
    Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => field });
  });
  afterEach(() => { vi.restoreAllMocks(); document.body.replaceChildren(); Reflect.deleteProperty(document, "elementFromPoint"); });

  it("expands a live disclosure only when it starts closed and cannot submit a form", async () => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Filters";
    button.setAttribute("aria-expanded", "false");
    Object.defineProperty(button, "scrollIntoView", { value: vi.fn() });
    vi.spyOn(button, "getBoundingClientRect").mockReturnValue(new DOMRect(1, 1, 100, 20));
    document.body.replaceChildren(button);
    Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => button });
    const click = vi.fn(() => button.setAttribute("aria-expanded", "true"));
    button.addEventListener("click", click);
    const field = { label: "Filters", role: "button", selectors: [], liveMatch: true as const };
    const operation = claim({ target: field, expected: field, action: "click", completion: "expanded" });
    expect(await dispatch(operation)).toBe("observed");
    expect(await dispatch(operation)).toBe("unknown");
    button.setAttribute("aria-expanded", "false");
    button.type = "submit";
    expect(await dispatch(operation)).toBe("unknown");
    expect(click).toHaveBeenCalledTimes(1);
  });

  it("selects a unique live dropdown value and refuses duplicates", async () => {
    const select = document.createElement("select");
    Object.defineProperty(select, "scrollIntoView", { value: vi.fn() });
    vi.spyOn(select, "getBoundingClientRect").mockReturnValue(new DOMRect(1, 1, 100, 20));
    select.setAttribute("aria-label", "Country");
    select.innerHTML = "<option>Canada</option><option>Germany</option>";
    document.body.replaceChildren(select);
    Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => select });
    const field = { label: "Country", role: "combobox", selectors: [], liveMatch: true as const };
    const operation = claim({ target: field, expected: field, action: "select", value: "Germany" });
    expect(await dispatch(operation)).toBe("local");
    expect(select.value).toBe("Germany");
    select.append(new Option("Canada", "Canada"));
    expect(await dispatch({ ...operation, value: "Canada" })).toBe("unknown");
    expect(select.value).toBe("Germany");
  });

  it("uses the native setter and verifies the authorized value after events", async () => {
    const input = document.querySelector("input")!;
    const fieldInput = vi.fn();
    const fieldChange = vi.fn();
    input.addEventListener("input", fieldInput);
    input.addEventListener("change", fieldChange);
    expect(await dispatch()).toBe("local");
    expect(input.value).toBe("Acme");
    expect(fieldInput).toHaveBeenCalledTimes(1);
    expect(fieldChange).toHaveBeenCalledTimes(1);
  });

  it("enters a reviewed numeric form value without submitting the form", async () => {
    const input = document.querySelector("input")!;
    const form = document.createElement("form");
    input.after(form);
    form.append(input);
    input.type = "number";
    input.min = "1";
    input.max = "500";
    input.step = "1";
    const inputEvent = vi.fn();
    const changeEvent = vi.fn();
    const submit = vi.fn();
    input.addEventListener("input", inputEvent);
    input.addEventListener("change", changeEvent);
    form.addEventListener("submit", submit);

    expect(await dispatch(claim({ value: "200" }))).toBe("local");
    expect(input.value).toBe("200");
    expect(inputEvent).toHaveBeenCalledTimes(1);
    expect(changeEvent).toHaveBeenCalledTimes(1);
    expect(submit).not.toHaveBeenCalled();
  });

  it.each(["", "Acme", "0", "501", "2.5"])("leaves the form untouched for an invalid reviewed numeric value %s", async value => {
    const input = document.querySelector("input")!;
    input.type = "number";
    input.min = "1";
    input.max = "500";
    input.step = "1";
    input.value = "10";
    const changed = vi.fn();
    input.addEventListener("input", changed);
    input.addEventListener("change", changed);
    expect(await dispatch(claim({ value }))).toBe("unknown");
    expect(input.value).toBe("10");
    expect(changed).not.toHaveBeenCalled();
  });

  it("changes native checkbox state in both directions, without toggling twice", async () => {
    const field = document.querySelector("input")!;
    field.type = "checkbox";
    const checkbox = { ...target, role: "checkbox" };
    const changed = vi.fn();
    field.addEventListener("change", changed);
    const check = claim({ target: checkbox, expected: checkbox, action: "select", valueKind: "checkbox_state", value: "true" });
    expect(await dispatch(check)).toBe("local");
    expect(field.checked).toBe(true);
    expect(await dispatch(check)).toBe("local");
    expect(changed).toHaveBeenCalledTimes(1);
    expect(await dispatch({ ...check, value: "false" })).toBe("local");
    expect(field.checked).toBe(false);
    expect(changed).toHaveBeenCalledTimes(2);
    field.indeterminate = true;
    expect(await dispatch(check)).toBe("unknown");
    expect(field.checked).toBe(false);
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it("enters a reviewed text field inside a form without submitting", async () => {
    const field = document.querySelector("input")!;
    field.type = "text";
    const form = document.createElement("form");
    field.after(form);
    form.append(field);
    const submit = vi.fn();
    form.addEventListener("submit", submit);
    expect(await dispatch(claim({ value: "Visitor value" }))).toBe("local");
    expect(field.value).toBe("Visitor value");
    expect(submit).not.toHaveBeenCalled();
  });

  it.each(["hidden", "disabled", "duplicate", "sensitive", "obstructed", "expired", "cancelled", "read-only"] as const)(
    "leaves a %s target untouched", async issue => {
      const input = document.querySelector("input")!;
      const controller = new AbortController();
      if (issue === "hidden") input.hidden = true;
      if (issue === "disabled") input.disabled = true;
      if (issue === "duplicate") document.body.append(input.cloneNode(true));
      if (issue === "sensitive") input.type = "password";
      if (issue === "obstructed") Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => document.body });
      if (issue === "cancelled") controller.abort();
      if (issue === "read-only") input.readOnly = true;
      const operation = claim(issue === "expired" ? { expiresAt: Date.now() - 1 } : {});
      expect(await dispatch(operation, controller.signal)).toBe("unknown");
      expect(input.value).toBe("");
    },
  );
});
