import { expect, test, type Page } from "@playwright/test";
import type { GuidancePresentationOptions, HighlightTarget, InterfaceReader } from "../../src/experiences/interfaceKnowledge/types";

const target: HighlightTarget = { label: "Create project", role: "button", selectors: ['[data-qa="create-project"]'] };
const options: GuidancePresentationOptions = {
  appearance: { name: "Geo Agent", brandColor: "#2563eb", theme: "light" },
  label: target.label,
  instruction: "Select Create project to create your first workspace project.",
  preferences: { mode: "cursor_follow", autoScroll: true, outline: true, backdrop: { enabled: true, opacity: 0.4 } },
  dismissOnTargetClick: true,
};

async function mount(page: Page) {
  await page.goto("/tests/browser/fixture.html");
  await page.setContent(`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  body{margin:0;padding:32px;background:#edf2fb;color:#162a4a;font:16px system-ui,sans-serif}
  main{max-width:700px;margin:auto;background:white;padding:20px 24px;border-radius:16px}
  #scroll{height:260px;overflow:auto;border:1px solid #d5deed;border-radius:8px;scroll-padding-top:52px}
  header{background:#eaf0f9;position:sticky;top:0;padding:12px;z-index:1}
  #space{height:520px;background:repeating-linear-gradient(white,white 47px,#edf2fb 48px)}
  button,input{margin:12px;padding:8px 12px;font:inherit}
  button{background:#e9f0ff;border:1px solid #95afe6;border-radius:7px;cursor:pointer;color:#163871}
</style>
<main><h1>Project workspace</h1><label for="name">Search projects</label><input id="name">
<section id="scroll"><header>Workspace projects</header><div id="space"></div>
<button data-qa="create-project">Create project</button><div style="height:170px"></div></section>
<p id="result">No project selected</p></main>`);
  await page.locator('[data-qa]').evaluate(button => {
    button.addEventListener("click", () => document.getElementById("result")!.textContent = "Project action received");
  });
  await page.addScriptTag({ path: "dist/sdk-interface.min.js" });
}

async function start(page: Page, presentation = options, approved = target) {
  return page.evaluate(async ({ presentation, approved }) => {
    const modulePath = "/src/experiences/runtime/ExperienceRenderer.ts";
    const { mountGuidanceFollower } = await import(modulePath);
    const globals = window as Window & { __movcuesInterfaceReader__: InterfaceReader; abortGuidance?: AbortController };
    globals.abortGuidance?.abort();
    globals.abortGuidance = new AbortController();
    return globals.__movcuesInterfaceReader__.highlight?.(approved, presentation.appearance.brandColor,
      globals.abortGuidance.signal, reason => { document.body.dataset.end = reason; }, { ...presentation, mountFollower: mountGuidanceFollower });
  }, { presentation, approved });
}
const overlay = "[data-movcues-guidance]";
const stop = "[data-movcues-guidance-instruction]";

test("scrolls a nested target past a sticky header and lets the real click pass through the spotlight", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 860, height: 600 });
  await mount(page);
  expect(await start(page)).toBe(true);
  const button = page.getByRole("button", { name: "Create project", exact: true });
  await expect(page.locator(stop)).toBeVisible();
  expect(await page.locator("#scroll").evaluate(element => element.scrollTop)).toBeGreaterThan(300);
  await expect(page.locator("[data-movcues-target-backdrop]")).toHaveCount(4);
  const backdrop = page.locator('[data-movcues-target-backdrop="top"]');
  await expect(backdrop).toHaveCSS("pointer-events", "none");
  await expect(backdrop).toHaveCSS("background-color", "rgba(0, 0, 0, 0.4)");
  await page.mouse.move(835, 570);
  const card = (await page.locator(stop).boundingBox())!;
  expect(card.x).toBeGreaterThanOrEqual(0);
  expect(card.y).toBeGreaterThanOrEqual(0);
  expect(card.x + card.width).toBeLessThanOrEqual(860);
  expect(card.y + card.height).toBeLessThanOrEqual(600);
  expect(card.x + card.width <= 835 || card.y + card.height <= 570).toBe(true);
  if (testInfo.project.name === "chromium" && process.env.MOVCUES_GUIDANCE_SCREENSHOT) {
    await page.screenshot({ path: process.env.MOVCUES_GUIDANCE_SCREENSHOT });
  }
  if (await page.evaluate(() => matchMedia("(any-hover: hover) and (any-pointer: fine)").matches)) {
    await button.hover();
    await expect(button).toHaveCSS("cursor", /data:image\/svg\+xml.*2 2/);
    await page.keyboard.press("Tab");
    await expect(button).toHaveCSS("cursor", "pointer");
    await page.mouse.move(0, 0);
    await button.hover();
    await expect(button).toHaveCSS("cursor", /data:image\/svg\+xml.*2 2/);
  }
  await page.getByLabel("Search projects").hover();
  await expect(page.getByLabel("Search projects")).toHaveCSS("cursor", /^(auto|text)$/);
  await button.click();
  await expect(page.locator("#result")).toHaveText("Project action received");
  await expect(page.locator(overlay)).toHaveCount(0);
  await expect(button).toHaveCSS("cursor", "pointer");
});

test("cleans up for new ambiguity, privacy changes, a replaced target, and a competing experience", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mount(page);
  for (const reason of ["duplicate", "private", "replaced", "competing"]) {
    const button = page.getByRole("button", { name: "Create project" });
    expect(await start(page)).toBe(true);
    await expect(page.locator(stop)).toBeVisible();
    await button.evaluate((element, reason) => {
      if (reason === "duplicate") {
        const duplicate = element.cloneNode(true) as HTMLElement;
        duplicate.id = "conflict";
        element.after(duplicate);
      } else if (reason === "private") element.setAttribute("data-movcues-private", "");
      else if (reason === "replaced") element.replaceWith(element.cloneNode(true));
      else {
        const conflict = document.createElement("div");
        conflict.id = "conflict";
        conflict.dataset.movcuesExperienceRoot = "fixture";
        document.body.append(conflict);
      }
    }, reason);
    await expect(page.locator(overlay)).toHaveCount(0);
    await expect(page.locator("body")).toHaveAttribute("data-end", "missing");
    await page.locator('[data-qa]').first().evaluate(element => {
      element.removeAttribute("data-movcues-private");
      document.getElementById("conflict")?.remove();
    });
  }
});

test("coalesces pointer work and performs no card measurements during normal movement", async ({ page }) => {
  await mount(page);
  test.skip(!await page.evaluate(() => matchMedia("(any-hover: hover) and (any-pointer: fine)").matches), "Requires a fine pointer");
  await page.locator("#scroll").evaluate(element => { element.scrollTop = 480; });
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1000));
  const presentation = { ...options, preferences: { ...options.preferences!, autoScroll: false } };
  expect(await start(page, presentation)).toBe(true);
  await expect(page.locator(stop)).toBeVisible();
  await page.clock.runFor(100);
  const results = await page.evaluate(() => {
    const originalRaf = window.requestAnimationFrame;
    const originalMeasure = Element.prototype.getBoundingClientRect;
    const originalWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth")!;
    const frames: FrameRequestCallback[] = [];
    let measures = 0;
    let styleReads = 0;
    const originalComputedStyle = window.getComputedStyle;
    window.getComputedStyle = (...args) => { styleReads++; return originalComputedStyle(...args); };
    window.requestAnimationFrame = callback => frames.push(callback);
    Element.prototype.getBoundingClientRect = function () { measures++; return originalMeasure.call(this); };
    Object.defineProperty(HTMLElement.prototype, "offsetWidth", { ...originalWidth, get() { measures++; return originalWidth.get?.call(this); } });
    try {
      for (let index = 0; index < 45; index++) {
        document.querySelector("button")!.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
        window.dispatchEvent(new PointerEvent("pointermove", { pointerType: "mouse", clientX: 12 + index, clientY: 35 }));
      }
      const scheduled = frames.length;
      frames.shift()?.(performance.now());
      return { scheduled, measures, styleReads, idle: frames.length };
    } finally {
      window.requestAnimationFrame = originalRaf;
      window.getComputedStyle = originalComputedStyle;
      Element.prototype.getBoundingClientRect = originalMeasure;
      Object.defineProperty(HTMLElement.prototype, "offsetWidth", originalWidth);
    }
  });
  expect(results).toEqual({ scheduled: 1, measures: 0, styleReads: 0, idle: 0 });
  await page.keyboard.press("Escape");
  await expect(page.locator(overlay)).toHaveCount(0);
});

test.describe("touch", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 600 } });
  test("anchors the instruction on a coarse device and restores after Escape", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await mount(page);
    await page.evaluate(() => {
      const native = window.matchMedia;
      Object.defineProperty(window, "matchMedia", { value: (query: string) =>
        native.call(window, query.includes("any-pointer: fine") ? "(width: 0px)" : query) });
    });
    expect(await start(page)).toBe(true);
    await expect(page.locator(stop)).toBeVisible();
    const button = page.getByRole("button", { name: "Create project" });
    await expect(button).toHaveCSS("cursor", "pointer");
    await page.keyboard.press("Escape");
    await expect(page.locator(overlay)).toHaveCount(0);
  });
});
