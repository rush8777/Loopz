import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { applyOnsiteDocument, createOnsiteSurveyDocument } from "../../src/experiences/onsite/OnsiteDocument";
import type { EditorDraft } from "../../src/experiences/types";

const artifacts = process.env.MOVCUES_SDK_PREVIEW_DIR;
const site = "http://movcues-survey.test";
const survey = {
  id: "survey", versionId: "published", kind: "widget", widgetType: "survey", priority: 0,
  definition: {
    content: { heading: "", body: "" },
    design: { width: "md", theme: { background: "#edf2ff", foreground: "#181b2a", primary: "#263ea3", borderRadius: "md" } },
    behavior: { dismissible: true },
    survey: {
      presentation: "structured", showProgress: true, allowBack: true, submitLabel: "Send feedback",
      steps: [
        { id: "one", content: { heading: "First step", body: "Your experience" }, questions: [
          { id: "choice", type: "single_choice", label: "Take the short path", required: true, options: [{ id: "yes", label: "Yes" }, { id: "no", label: "No" }] },
          { id: "multi", type: "multiple_choice", label: "Select features", options: [{ id: "report", label: "Reporting" }] },
          { id: "short", type: "short_text", label: "Short answer", required: true },
        ], branching: { rules: [{ questionId: "choice", operator: "equals", value: "yes", nextStepId: "three" }] } },
        { id: "two", content: { heading: "Optional details", body: "" }, questions: [] },
        { id: "three", content: { heading: "Final step", body: "" }, questions: [
          { id: "long", type: "long_text", label: "Long answer" },
          { id: "rating", type: "rating", label: "Task rating", min: 1, max: 5 },
          { id: "nps", type: "nps", label: "Recommend us" },
        ] },
      ],
    },
  },
};

async function install(page: Page, esm = false, base = "/cdn", core = "sdk.min.js") {
  const seen = { assets: [] as string[], urls: [] as string[], writes: [] as Array<Record<string, unknown>>, fail: false, pause: Promise.resolve(), eligible: false };
  await page.context().route(`${site}/**`, async route => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith("/cdn/")) {
      const file = url.pathname.split("/").at(-1)!;
      seen.assets.push(file);
      seen.urls.push(url.pathname + url.search);
      if (file === "sdk-surveys.min.js") {
        await seen.pause;
        if (seen.fail) { await route.abort(); return; }
      }
      await route.fulfill({ contentType: "text/javascript", body: await readFile(join(artifacts!, file)) });
    } else if (url.pathname.endsWith("/experiences")) {
      const origin = url.searchParams.get("url");
      const available = origin?.includes("/survey-again") ? { ...survey, id: "next-survey" } : survey;
      await route.fulfill({ json: { experiences: seen.eligible && origin?.includes("/survey") ? [available] : [] } });
    } else if (url.pathname.endsWith("/experience-events")) {
      seen.writes.push(route.request().postDataJSON());
      await route.fulfill({ status: 201, json: { impressionId: "impression" } });
    } else if (url.pathname.endsWith("/survey-responses")) {
      await route.fulfill({ status: 201, json: { responseId: "response", currentStepId: "one", answers: {} } });
    } else if (url.pathname.endsWith("/survey-responses/response")) {
      seen.writes.push(route.request().postDataJSON());
      await route.fulfill({ status: 204 });
    } else if (route.request().method() === "POST") {
      await route.fulfill({ status: 204 });
    } else {
      const script = esm
        ? '<script type="module">import {createAnalytics} from "/cdn/sdk.esm.js"; createAnalytics(init);</script>'
        : `<script src="${base}/${core}"></script><script>analytics.init(init);</script>`;
      await route.fulfill({ contentType: "text/html", body: `<script>const init={siteId:"test",endpoint:location.origin,experiences:{enabled:true}};</script>${script}<main>Host app</main>` });
    }
  });
  return seen;
}

test.describe("generated survey bundles", () => {
  test.skip(!artifacts, "Set MOVCUES_SDK_PREVIEW_DIR to a full SDK build directory.");

  for (const esm of [false, true]) {
    test(`${esm ? "ESM" : "IIFE"} loads only for eligible surveys and reuses the loaded module`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 670 });
      const seen = await install(page, esm);
      const noSurvey = page.waitForResponse(response => response.url().includes("/experiences?"));
      await page.goto(`${site}/`);
      await noSurvey;
      expect(seen.assets.some(file => /sdk-surveys|SurveyRuntimeProvider/i.test(file))).toBe(false);
      seen.eligible = true;
      await page.evaluate(() => history.pushState({}, "", "/survey"));
      const dialog = page.getByRole("dialog", { name: "Survey" });
      await expect(dialog.getByRole("heading", { name: "First step" })).toBeVisible();
      await dialog.getByRole("button", { name: "Next" }).click();
      await expect(dialog.getByRole("alert")).toContainText("required");
      await expect(dialog.getByRole("button", { name: "Yes" })).toBeFocused();
      await dialog.getByRole("button", { name: "Yes" }).press("Enter");
      await dialog.getByRole("button", { name: "Reporting" }).click();
      await dialog.getByRole("textbox", { name: "Short answer" }).fill("Easy");
      await dialog.getByRole("button", { name: "Next" }).click();
      await expect(dialog.getByRole("heading", { name: "Final step" })).toBeFocused();
      await dialog.getByRole("button", { name: "Back", exact: true }).click();
      await expect(dialog.getByRole("textbox", { name: "Short answer" })).toHaveValue("Easy");
      await dialog.getByRole("button", { name: "Next" }).click();
      await dialog.getByRole("textbox", { name: "Long answer" }).fill("It worked well");
      await dialog.getByRole("button", { name: "4", exact: true }).first().click();
      await dialog.getByRole("button", { name: "9", exact: true }).click();
      await dialog.getByRole("button", { name: "Send feedback" }).click();
      await expect(dialog).toHaveCount(0);
      expect(seen.writes.at(-1)).toMatchObject({ submitted: true, answers: {
        choice: "yes", multi: ["report"], short: "Easy", long: "It worked well", rating: 4, nps: 9,
      } });
      await page.evaluate(() => history.pushState({}, "", "/survey-again"));
      await expect(dialog).toBeVisible();
      expect(seen.assets.filter(file => /sdk-surveys|SurveyRuntimeProvider/i.test(file))).toHaveLength(1);
    });
  }

  for (const [core, suffix] of [["sdk.js", ""], ["v1.js", ".min"]]) {
    test(`the versioned CDN path keeps ${core} and its survey siblings together`, async ({ page }) => {
      const errors: Error[] = [];
      page.on("pageerror", error => errors.push(error));
      const seen = await install(page, false, "/cdn/releases/1", core + "?build=stable");
      seen.eligible = true;
      await page.goto(`${site}/survey`);
      await expect(page.getByRole("dialog", { name: "Survey" })).toBeVisible();
      expect(seen.urls).toContain(`/cdn/releases/1/sdk-experiences${suffix}.js?build=stable`);
      expect(seen.urls.filter(url => url === `/cdn/releases/1/sdk-surveys${suffix}.js?build=stable`)).toHaveLength(1);
      expect(errors).toEqual([]);
    });
  }

  test("failed and stale IIFE requests create neither a host nor a survey impression", async ({ page }) => {
    const seen = await install(page);
    seen.eligible = true;
    seen.fail = true;
    const failed = page.waitForEvent("requestfailed", request => request.url().endsWith("sdk-surveys.min.js"));
    await page.goto(`${site}/survey`);
    await failed;
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(seen.writes).toHaveLength(0);

    seen.fail = false;
    let release!: () => void;
    seen.pause = new Promise<void>(resolve => { release = resolve; });
    const pending = page.waitForRequest(request => request.url().endsWith("sdk-surveys.min.js"));
    await page.evaluate(() => history.pushState({}, "", "/survey-retry"));
    await pending;
    const away = page.waitForResponse(response => response.url().includes("/experiences?") && response.url().includes("outside"));
    await page.evaluate(() => history.pushState({}, "", "/outside"));
    await away;
    release();
    await expect.poll(() => page.evaluate(() => Boolean(window.__movcuesSurveyRuntime__))).toBe(true);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(seen.writes).toHaveLength(0);

    await page.evaluate(() => history.pushState({}, "", "/survey-return"));
    await expect(page.getByRole("dialog", { name: "Survey" })).toBeVisible();
    expect(seen.assets.filter(file => file === "sdk-surveys.min.js")).toHaveLength(2);
  });

  test("the sandboxed preview uses survey theme tokens and sends no responses", async ({ page }) => {
    const assets = new Map(await Promise.all(["sdk-theme-preview.min.js", "sdk-surveys.min.js"].map(async file =>
      [`/cdn/${file}`, await readFile(join(artifacts!, file))] as const)));
    const writes: string[] = [];
    const server = createServer((request, response) => {
      if (request.method !== "GET") writes.push(request.url ?? "");
      const asset = assets.get(request.url ?? "");
      if (asset) response.writeHead(200, { "Content-Type": "text/javascript" }).end(asset);
      else if (request.url === "/preview") response.writeHead(200, { "Content-Type": "text/html" }).end("<main>Dashboard</main>");
      else response.writeHead(404).end();
    });
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      await page.goto(`${base}/preview`);
      const tokens = {
        version: 2,
        colors: { background: "#f9f0ff", surface: "#fff", text: "#20152b", mutedText: "#4b4650", primary: "#5d2688", primaryForeground: "#fff", border: "#e2d6ee" },
        typography: { bodyFontFamily: "serif", headingFontFamily: "serif", bodyFontSize: 16, headingFontSize: 24, bodyFontWeight: 400, headingFontWeight: 700, bodyLineHeight: 1.5, headingLineHeight: 1.2 },
        radii: { sm: 4, md: 8, lg: 16 },
        shadows: { sm: { x: 0, y: 0, blur: 0, spread: 0, color: "#000" }, md: { x: 0, y: 0, blur: 0, spread: 0, color: "#000" } },
        shared: { validation: { foreground: "#772020", background: "#fce5e5" } },
      };
      const sample = { ...survey, definition: {
        ...survey.definition, survey: { ...survey.definition.survey, showProgress: false, steps: [{
          id: "feedback", content: { heading: "How was your experience?", body: "Tell us what worked well and what we can improve." },
          questions: [
            { id: "rating", type: "rating", label: "Overall satisfaction", required: true, min: 1, max: 5 },
            { id: "notes", type: "long_text", label: "What could we improve?" },
          ],
        }] },
      } };
      await page.evaluate(async ({ sample, base, tokens }) => {
        const frame = document.createElement("iframe");
        frame.title = "Dashboard preview";
        frame.style.cssText = "width:600px;height:600px";
        frame.sandbox.add("allow-scripts");
        frame.srcdoc = `<script src="${base}/cdn/sdk-theme-preview.min.js"></script>`;
        const ready = new Promise<void>(resolve => frame.addEventListener("load", () => resolve(), { once: true }));
        document.body.append(frame);
        await ready;
        sample.definition.visualTheme = { source: "site", baseTokens: tokens, templateTokens: tokens, overrides: { background: "#e7f7ee" } };
        frame.contentWindow?.postMessage({ type: "movcues:theme-preview", interactive: true, renderId: 1, sample }, "*");
      }, { sample: sample as typeof sample & { definition: { visualTheme?: unknown } }, base, tokens });
      const dialog = page.frameLocator("iframe").getByRole("dialog", { name: "Survey" });
      await expect(dialog).toHaveCSS("background-color", "rgb(231, 247, 238)");
      await expect(dialog.getByRole("heading", { name: "How was your experience?" })).toBeVisible();
      const notes = dialog.getByRole("textbox", { name: "What could we improve?" });
      const submit = dialog.getByRole("button", { name: "Send feedback" });
      await expect(notes).toHaveCSS("display", "block");
      await expect(submit).toBeVisible();
      await page.locator("iframe").evaluate(frame => { frame.style.width = "390px"; });
      await expect.poll(async () => Math.abs((await notes.boundingBox())!.width - (await submit.boundingBox())!.width)).toBeLessThan(1);
      await submit.click();
      const status = dialog.getByRole("alert");
      await expect(status).toHaveCSS("color", "rgb(119, 32, 32)");
      expect(writes).toHaveLength(0);
    } finally {
      server.closeAllConnections();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });

  test("the onsite editor IIFE loads authoring controls only for legacy survey drafts", async ({ page }) => {
    const seen = await install(page);
    await page.goto(`${site}/`);
    await page.addScriptTag({ url: "/cdn/sdk-editor.min.js" });
    const definition = { ...survey.definition, targeting: { pageRules: [], audience: { type: "all" }, trigger: { type: "page_load" }, frequency: { mode: "once" }, priority: 0 } };
    const draft = {
      experience: { id: "structured", name: "Survey", kind: "widget", widgetType: "survey", builderMode: "onsite" },
      version: { id: "draft", versionNumber: 1, revision: 1, definition },
    } as unknown as EditorDraft;
    const open = (value: EditorDraft) => page.evaluate(async props => {
      const controller = window.__movcuesEditorRuntime__?.createController(location.origin);
      const started = await controller?.startAuthenticatedSession?.({
        sessionId: "preview", accessToken: "fixture-token", expiresAt: new Date(Date.now() + 60_000).toISOString(),
      }, props);
      return started;
    }, value);
    expect(await open(draft)).toBe(true);
    await expect(page.getByRole("combobox", { name: "Preview step" })).toBeVisible();
    expect(seen.assets).not.toContain("sdk-survey-editor.min.js");
    await page.getByRole("button", { name: "Close preview" }).click();
    await expect(page.locator("[data-movcues-editor]")).toHaveCount(0);

    const copy = structuredClone(draft);
    const legacy = copy.version.definition as Extract<EditorDraft["version"]["definition"], { survey?: unknown }>;
    delete legacy.survey!.presentation;
    for (const step of legacy.survey!.steps) {
      const builder = { version: 1 as const, html: "", css: "", projectData: {} };
      const context = { questions: step.questions, submitLabel: legacy.survey!.submitLabel };
      step.content = applyOnsiteDocument(builder, createOnsiteSurveyDocument(step.questions, step.content), "survey", context).content;
      step.builder = builder;
    }
    expect(await open(copy)).toBe(true);
    await expect(page.locator("[data-movcues-editor]").locator("[data-mode=design]")).toBeVisible();
    await expect(page.locator('[data-movcues-experience] .movcues-widget')).toBeVisible();
    expect(seen.assets.filter(file => file === "sdk-survey-editor.min.js")).toHaveLength(1);
    expect(seen.writes).toHaveLength(0);
  });
});
