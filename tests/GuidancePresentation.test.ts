import { afterEach, expect, it, vi } from "vitest";
import { guidanceColor, guidanceCursor, manageGuidanceCursor } from "../src/experiences/interfaceKnowledge/GuidanceCursor";
import { FloatingPosition, positionFrame } from "../src/experiences/runtime/FloatingPosition";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); document.body.replaceChildren(); });

it("creates a colored native triangle with its hotspot at the tip and validates the color", () => {
  expect(guidanceColor("#5123ab")).toBe("#5123ab");
  expect(guidanceColor('red");color:blue')).toBe("#2563eb");
  expect(guidanceCursor("#5123ab")).toMatch(/^url\("data:image\/svg\+xml,.*%235123ab.*"\) 2 2$/);
});

it("restores the original inline cursor and priority and keeps a native text cursor", () => {
  const button = document.createElement("button");
  const input = document.createElement("input");
  button.style.setProperty("cursor", "pointer", "important");
  input.style.cursor = "text";
  document.body.append(button, input);
  const lifecycle = new AbortController();
  const apply = manageGuidanceCursor("#2563eb", lifecycle.signal);
  apply(input);
  expect(input.style.cursor).toBe("text");
  apply(button);
  expect(button.style.cursor).toContain("data:image/svg+xml");
  lifecycle.abort();
  lifecycle.abort();
  expect(button.style.cursor).toBe("pointer");
  expect(button.style.getPropertyPriority("cursor")).toBe("important");
});

it("keeps later application cursor changes when guidance releases the element", () => {
  const button = document.createElement("button");
  button.style.cursor = "pointer";
  document.body.append(button);
  const lifecycle = new AbortController();
  manageGuidanceCursor("#2563eb", lifecycle.signal)(button);
  button.style.cursor = "wait";
  lifecycle.abort();
  expect(button.style.cursor).toBe("wait");
});

it("coalesces frames and moves a measured card without measuring it again", () => {
  const card = document.createElement("div");
  const width = vi.spyOn(card, "offsetWidth", "get").mockReturnValue(180);
  const height = vi.spyOn(card, "offsetHeight", "get").mockReturnValue(40);
  const request = vi.fn<(cb: FrameRequestCallback) => number>().mockReturnValue(1);
  vi.stubGlobal("requestAnimationFrame", request);
  const cancel = vi.fn();
  vi.stubGlobal("cancelAnimationFrame", cancel);
  const position = new FloatingPosition(card, vi.fn());
  const frame = positionFrame(() => position.move(15, 20));

  expect(request).not.toHaveBeenCalled();
  frame.request();
  frame.request();
  expect(request).toHaveBeenCalledTimes(1);
  request.mock.calls[0][0](0);
  expect(card.style.transform).toBe("translate3d(15px,20px,0)");
  expect(width).toHaveBeenCalledTimes(1);
  expect(height).toHaveBeenCalledTimes(1);
  frame.request();
  frame.cancel();
  frame.cancel();
  expect(cancel).toHaveBeenCalledTimes(1);
  position.destroy();
});
