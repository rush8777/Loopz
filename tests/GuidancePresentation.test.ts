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

it.each([
  ["unlabelled paragraphs", '<p class="first"></p><p></p>', ".first"],
  ["multiple description blocks", '<p class="first" data-movcues-content="body"></p><p data-movcues-content="body"></p>', ".first"],
  ["heading only", '<h2 class="title"></h2>', ".title"],
  ["no copy", '<div aria-hidden="true"></div>', ".movcues-widget > p"],
])("keeps the layout and adds guidance for %s", (_name, html, slot) => {
  const root = document.body.appendChild(document.createElement("div")).attachShadow({ mode: "open" });
  const css = ".movcues-widget.layout{border-radius:19px}";
  const mounted = mountGuidanceFollower(root, {
    design: { width: "md", theme: { background: "#221133", foreground: "#ffffff", primary: "#556699", borderRadius: "md" } },
    builder: { version: 1, projectData: {}, css, html: `<section class="movcues-widget layout">${html}</section>` },
  }, { target: new DOMRect(10, 10, 20, 20), label: "Geo", instruction: "Open Billing", trackPointer: false });
  try {
    expect(root.querySelector(".layout")).not.toBeNull();
    expect(root.querySelector("style[data-movcues-builder-style]")?.textContent).toContain(css);
    expect(root.querySelector(slot)?.textContent).toBe("Open Billing");
  } finally { mounted.destroy(); }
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
