import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const modal = { id: "modal", versionId: "v1", kind: "widget", widgetType: "modal", priority: 1, definition: {
  content: { heading: "Ordinary widget", body: "Delivery fixture", primaryAction: { label: "Dismiss", type: "dismiss" } },
  behavior: { dismissible: true },
  design: { width: "md", theme: { background: "#fff", foreground: "#111", primary: "#2563eb", borderRadius: "md" } },
} };
const appearance = {
  name: "Geo Agent", presentation: "side", brandColor: "#2563eb", theme: "light", launcher: "icon", launcherLabel: "Ask Geo",
  position: "bottom-right", welcome: "How can I help?", placeholder: "Ask a question", suggestions: [],
};
const answer = { schemaVersion: 1, conversationId: "chat-1", messageId: "turn-1", message: "Retained reply", citations: [], actions: [] };
const token = `fixture.${Buffer.from(JSON.stringify({ sub: "visitor", exp: Date.now() / 1000 + 3600 })).toString("base64url")}.fixture`;

async function host(page: Page) {
  await page.route("**/runtime-delivery/*", route => route.fulfill({
    contentType: "text/html",
    body: `<!doctype html><title>Delivery fixture</title><h1>Host app</h1>
      <script async src="/dist/sdk.min.js" data-site-id="site" data-endpoint="${new URL(route.request().url()).origin}"></script>`,
  }));
  await page.route("**/public/config/site?*", route => route.fulfill({ json: {} }));
}

test("overlaps the initial manifest and runtime download, and renders without a failed Geo bundle", async ({ page }) => {
  await host(page);
  let releaseRuntime!: () => void;
  const runtimeGate = new Promise<void>(resolve => { releaseRuntime = resolve; });
  let releaseGeo!: () => void;
  const geoGate = new Promise<void>(resolve => { releaseGeo = resolve; });
  let manifests = 0;
  let geoRequested = false;
  await page.route("**/dist/sdk-experiences.min.js", async route => { await runtimeGate; await route.continue(); });
  await page.route("**/dist/sdk-geo-agent.min.js", async route => { geoRequested = true; await geoGate; await route.abort(); });
  await page.route("**/public/sites/site/experiences?*", route => {
    manifests++;
    return route.fulfill({ json: { experiences: [modal], geoAgent: { id: "agent", versionId: "v1",
      configuration: { schemaVersion: 1, appearance, persistence: "tab" } } } });
  });
  await page.route("**/public/sites/site/experience-events", route => route.fulfill({ json: { impressionId: "imp" } }));
  await page.route("**/public/sites/site/events", route => route.fulfill({ status: 503, json: {} }));
  try {
    await page.goto("/runtime-delivery/start", { waitUntil: "commit" });
    await expect.poll(() => manifests).toBe(1);
    await expect(page.getByText("Ordinary widget")).toHaveCount(0);
    releaseRuntime();
    await expect.poll(() => geoRequested).toBe(true);
    await expect(page.getByText("Ordinary widget")).toBeVisible();
    expect(manifests).toBe(1);
    releaseGeo();
    await expect(page.getByText("Ordinary widget")).toBeVisible();
    await expect(page.getByRole("button", { name: "Explore with Geo Agent" })).toHaveCount(0);
  } finally {
    releaseRuntime();
    releaseGeo();
  }
});

test("keeps an open tab conversation across SPA navigation, a transient manifest failure and reload", async ({ page }) => {
  await host(page);
  let histories = 0;
  let screenContexts = 0;
  let created = 0;
  let failureChecked = false;
  await page.route("**/public/sites/site/experiences?*", route => {
    const url = new URL(route.request().url()).searchParams.get("url");
    if (url?.endsWith("/temporary")) {
      failureChecked = true;
      return route.fulfill({ status: 503, json: {} });
    }
    const geoAgent = url?.endsWith("/outside") ? undefined : {
      id: "agent", versionId: "v1", configuration: { schemaVersion: 1, appearance, persistence: "tab" },
    };
    return route.fulfill({ json: { experiences: [], geoAgent } });
  });
  await page.route("**/public/sites/site/geo-agent/agent/**", route => {
    const { pathname, searchParams } = new URL(route.request().url());
    if (pathname.endsWith("/session")) return route.fulfill({ json: { token, verified: false } });
    if (pathname.endsWith("/messages")) return route.fulfill({
      contentType: "application/x-ndjson", body: JSON.stringify({ type: "complete", result: answer }), });
    if (pathname.endsWith("/conversations")) {
      created++;
      return route.fulfill({ json: { conversationId: answer.conversationId } });
    }
    if (pathname.endsWith(`/conversations/${answer.conversationId}`)) {
      if (searchParams.get("screenOnly") === "1") {
        screenContexts++;
        return route.fulfill({ json: { conversationId: answer.conversationId } });
      }
      histories++;
      if (searchParams.get("url")?.endsWith("/temporary")) return route.fulfill({ status: 403, json: { error: "geo_agent_ineligible" } });
      return route.fulfill({ json: { messages: [{ messageId: answer.messageId, question: "Hello", answer }] } });
    }
    return route.fulfill({ status: 204 });
  });
  await page.goto("/runtime-delivery/start");
  const launcher = page.getByRole("button", { name: "Explore with Geo Agent" });
  const composer = page.getByRole("textbox", { name: "Your message" });
  const log = page.getByRole("log", { name: "Chat messages" });
  await launcher.click();
  await composer.fill("Hello");
  await composer.press("Enter");
  await expect(log.getByText("Retained reply")).toBeVisible();
  await page.evaluate(() => history.pushState({}, "", "/runtime-delivery/next"));
  await expect.poll(() => screenContexts).toBe(1);
  expect(histories).toBe(0);
  await page.evaluate(() => history.pushState({}, "", "/runtime-delivery/temporary"));
  await expect.poll(() => failureChecked).toBe(true);
  await expect(log.getByText("Retained reply")).toBeVisible();
  await page.evaluate(() => history.pushState({}, "", "/runtime-delivery/outside"));
  await expect(log).toHaveCount(0);
  await page.evaluate(() => history.pushState({}, "", "/runtime-delivery/next"));
  await launcher.click();
  await expect(log.getByText("Retained reply")).toBeVisible();
  expect(histories).toBe(1);
  await page.reload();
  await launcher.click();
  await expect(log.getByText("Retained reply")).toBeVisible();
  expect(histories).toBe(2);
  expect(created).toBe(1);
});

test("shows a checklist while a stored Geo walkthrough is awaiting authorization", async ({ page }) => {
  await host(page);
  const definition = JSON.parse(readFileSync(new URL("../fixtures/checklist-legacy.json", import.meta.url), "utf8"));
  const checklist = {
    id: "checklist", kind: "checklist", versionId: "v1", priority: 0, definition,
    progress: { stateId: "checklist-state", collapsed: false, dismissed: false, complete: false,
      completionAcknowledged: false, completedItemIds: [], items: [{ id: "legacy_task", state: "available" }] },
  };
  const id = "ef883da0-6643-4f22-b5f8-146c32a0c948";
  await page.addInitScript(({ id, token }) => {
    localStorage.setItem("__aa_anon_id__", "anon-fixture");
    sessionStorage.setItem(`movcues:geo-guidance:${JSON.stringify(["site", "anon-fixture", null])}`, JSON.stringify({
      id, instanceId: id, conversationId: id, widgetId: "agent", token, verified: false, expiresAt: Date.now() + 60_000, sequence: 0,
    }));
  }, { id, token });
  let releaseClaim!: () => void;
  const claimGate = new Promise<void>(resolve => { releaseClaim = resolve; });
  let claimStarted = false;
  await page.route("**/public/sites/site/experiences?*", route => route.fulfill({
    json: { experiences: [], checklists: [checklist], hasChecklists: true },
  }));
  await page.route("**/checklists/checklist/actions", route => route.fulfill({ json: { impressionId: "fixture" } }));
  await page.route("**/guidance/*/claim?*", async route => {
    claimStarted = true;
    await claimGate;
    await route.fulfill({ json: { state: "unavailable" } });
  });
  try {
    await page.goto("/runtime-delivery/start");
    await expect.poll(() => claimStarted).toBe(true);
    await expect(page.getByRole("heading", { name: "Getting started" })).toBeVisible();
    releaseClaim();
    await expect(page.getByRole("heading", { name: "Getting started" })).toBeVisible();
  } finally {
    releaseClaim();
  }
});
