import { afterEach, expect, it, vi } from "vitest";
import { mountGuidanceFollower } from "../src/experiences/runtime/ExperienceRenderer";
import { FloatingPosition, positionFrame } from "../src/experiences/runtime/FloatingPosition";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); document.body.replaceChildren(); });

it("uses one pointer listener for two mounted followers without overriding host cursors", () => {
  const add = vi.spyOn(window, "addEventListener");
  const remove = vi.spyOn(window, "removeEventListener");
  const request = vi.fn<(cb: FrameRequestCallback) => number>().mockReturnValue(1);
  vi.stubGlobal("requestAnimationFrame", request);
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  const host = document.createElement("button");
  host.style.cursor = "pointer";
  document.body.append(host);
  const target = new DOMRect(100, 100, 60, 25);
  const root = () => document.body.appendChild(document.createElement("div")).attachShadow({ mode: "open" });
  const one = root(), two = root();
  const first = mountGuidanceFollower(one, undefined, { target, label: "Geo", instruction: "Open settings", trackPointer: true });
  const second = mountGuidanceFollower(two, undefined, { target, label: "Geo", instruction: "Choose Billing", trackPointer: true });
  try {
    expect(add.mock.calls.filter(([type]) => type === "pointermove")).toHaveLength(1);
    expect(one.querySelector(".cursor")?.textContent).toContain("Open settings");
    expect(two.querySelector(".cursor")?.textContent).toContain("Choose Billing");
    expect(one.querySelector(".cursor")).toHaveProperty("inert", true);
    host.dispatchEvent(new MouseEvent("pointerover", { bubbles: true }));
    expect(host.style.cursor).toBe("pointer");
    first.destroy();
    expect(remove.mock.calls.filter(([type]) => type === "pointermove")).toHaveLength(0);
  } finally { first.destroy(); second.destroy(); }
  expect(remove.mock.calls.filter(([type]) => type === "pointermove")).toHaveLength(1);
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
