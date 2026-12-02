import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { resolveHighlightTarget } from "../src/experiences/interfaceKnowledge/highlight";
import { reader, walkInterface } from "../src/experiences/interfaceKnowledge/reader";
import type { HighlightTarget } from "../src/experiences/interfaceKnowledge/types";

const approved: HighlightTarget = { role: "button", label: "Create project", selectors: [] };
const inspect = (target: HighlightTarget = approved) => resolveHighlightTarget(target, new AbortController().signal, walkInterface);
beforeEach(() => { vi.spyOn(performance, "now").mockReturnValue(0); });
afterEach(() => { vi.restoreAllMocks(); document.body.replaceChildren(); });

it("resolves a nested label, rejects duplicate matches and uses an approved fallback", () => {
  document.body.innerHTML = '<button data-qa="create-project"><svg aria-hidden="true"></svg><span>Create project</span></button>';
  const target = document.querySelector("button");
  expect(inspect()).toBe(target);
  document.body.insertAdjacentHTML("beforeend", "<button>Create project</button>");
  expect(inspect()).toBeNull();
  expect(inspect({ ...approved, selectors: ['[data-testid="create-project"]', '[data-qa="create-project"]'] })).toBe(target);
  expect(inspect({ ...approved, selectors: ["button"] })).toBeNull();
});

it("rejects hidden, private, disabled and changed controls even with an approved locator", () => {
  const target = { ...approved, selectors: ['[data-testid="create-project"]'] };
  for (const attributes of ['hidden', 'data-private', 'disabled', 'aria-label="Unrelated"']) {
    document.body.innerHTML = `<button data-testid="create-project" ${attributes}>Create project</button>`;
    expect(inspect(target)).toBeNull();
  }
  document.body.innerHTML = '<div data-private><button data-testid="create-project">Create project</button></div>';
  expect(inspect(target)).toBeNull();
});

it("outlines without activating the control and removes the overlay on cancellation", () => {
  document.body.innerHTML = '<button>Create project</button>';
  const target = document.querySelector("button")!;
  const click = vi.fn();
  target.addEventListener("click", click);
  vi.spyOn(target, "getBoundingClientRect").mockReturnValue(new DOMRect(10, 20, 100, 35));
  const controller = new AbortController();
  expect(reader.highlight?.(approved, "#2563eb", controller.signal, vi.fn())).toBe(true);
  expect(document.querySelector("[data-movcues-target-highlight]")).not.toBeNull();
  expect(click).not.toHaveBeenCalled();
  controller.abort();
  expect(document.querySelector("[data-movcues-target-highlight]")).toBeNull();
});
