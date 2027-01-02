import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";

// Offline transport only. The SDK, DOM, framework renderers and navigation are real.
// Backend authorization, transactions and signed enrichment are covered separately.
const root = fileURLToPath(new URL("../../", import.meta.url));
const server = await createServer({
  root, configFile: false, logLevel: "error",
  server: { host: "127.0.0.1", port: 0, hmr: false },
  plugins: [{ name: "workspace-pages", configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (/^\/[a-z]+\/[a-z]+(?:\?|$)/.test(req.url)) req.url = "/tests/learning/index.html";
      next();
    });
  } }],
});
await server.listen();
const base = "http://127.0.0.1:" + server.httpServer.address().port;
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
const dashboard = await browser.newPage();
const opened = dashboard.waitForEvent("popup");
await dashboard.evaluate(() => { window.open("about:blank", "_blank").opener = null; });
const page = await opened;
const pages = new Map();
const sessions = new Map();
const stats = { writes: 0, previews: 0, enrichmentRequests: 0, tokens: 0, errors: [] };
const samples = [];
const memory = [];
const expiry = new Date(Date.now() + 3600000).toISOString();
let stopped = false;
page.on("pageerror", error => stats.errors.push(error.message));
await page.route("**/offline/**", async route => {
  const request = route.request();
  const path = new URL(request.url()).pathname.split("/").at(-1);
  const payload = request.postDataJSON() || {};
  const respond = json => route.fulfill({ json });
  if (path === "exchange") return respond({ continuous: true, token: "root", expiresAt: expiry });
  if (path === "stop") { stopped = true; return respond({}); }
  if (path === "resume") {
    assert.equal(payload.siteId, "workspace");
    if (!pages.has(payload.path) && !payload.save) return respond({ newPage: true });
    if (!pages.has(payload.path)) pages.set(payload.path, { id: randomUUID(), elements: [], version: 1 });
    const model = pages.get(payload.path);
    const token = randomUUID();
    sessions.set(token, model);
    return respond({ token, pageId: model.id, route: payload.path, version: model.version, expiresAt: expiry,
      elements: model.elements, destinationRoutes: [...pages.keys()].filter(path => path !== payload.path), autoApprove: false });
  }
  const model = sessions.get(request.headers().authorization?.slice(7));
  if (!model || payload.version !== model.version) return route.fulfill({ status: 409, json: {} });
  if (path === "draft") {
    assert.ok(!JSON.stringify(payload).includes("private-value"));
    assert.ok(!JSON.stringify(payload).includes("Private customer details"));
    const matches = payload.elements.map((entry, index) => {
      const prior = model.elements.find(element => element.label === entry.label && element.role === entry.role);
      const element = { ...entry, id: prior?.id ?? randomUUID(), needsDescription: !prior?.provenance, provenance: prior?.provenance };
      if (prior) Object.assign(prior, element);
      else model.elements.push(element);
      return { index, element };
    });
    stats.writes++;
    return respond({ matches, differences: { ambiguous: 0, overflow: 0 }, version: ++model.version });
  }
  if (path === "enrich") {
    stats.enrichmentRequests++;
    const suggestions = payload.ids.map(id => ({ id, description: "Verified label", proof: "offline",
      semantic: { goals: [], evidence: { kind: "observed" } } }));
    return respond({ suggestions, uncertain: [], tokens: 0 });
  }
  if (path === "descriptions") {
    const elements = payload.changes.map(change => {
      const item = model.elements.find(element => element.id === change.id);
      return Object.assign(item, { needsDescription: false, provenance: "observed", description: change.description });
    });
    stats.writes++;
    return respond({ version: ++model.version, elements });
  }
  if (path === "preview") {
    assert.ok(payload.image.startsWith("/9j/"));
    stats.previews++;
    model.preview = true;
    return respond({ saved: true });
  }
  return route.fulfill({ status: 404, json: {} });
});
try {
  const count = Number(process.env.LEARNING_PAGES || 60);
  const start = performance.now();
  for (let index = 0; index < count; index++) {
    const before = performance.now();
    if (!index) await page.goto(base + "/sales/overview?movcues_editor_token=isc_demo");
    else await page.getByRole("link", { name: "Next workspace" }).click();
    if (!index) {
      await page.getByRole("button", { name: "Skip" }).click();
      assert.equal(pages.size, 0);
      await page.reload();
    }
    await page.getByRole("button", { name: "Save page" }).click();
    await page.waitForFunction(() => document.querySelector("[data-movcues-editor]")?.shadowRoot
      ?.querySelector("[data-status]")?.textContent === "Draft saved", null, { timeout: 12000 });
    const model = pages.get(new URL(page.url()).pathname);
    for (const label of ["Scan", "Interact", "Finish"]) {
      assert.ok(await page.getByRole("button", { name: label, exact: true }).isVisible());
    }
    assert.ok(model?.preview, JSON.stringify({ index, path: page.url(), stats, status: await page.locator("[data-scan-message]").textContent() }));
    assert.ok(model.elements.filter(item => item.role === "button").length >= 20);
    samples.push(performance.now() - before);
    memory.push(await page.evaluate(() => performance.memory?.usedJSHeapSize ?? 0));
    if (!index) {
      await page.locator("#review").click();
      await page.waitForFunction(() => document.querySelector("[data-movcues-editor]")?.shadowRoot
        ?.querySelector("[data-count]")?.textContent > 28);
      await page.locator("#next-step").click();
      await page.waitForTimeout(900);
      assert.ok(model.elements.some(item => item.label === "Quantity"));
      await page.locator("#dismiss").click();
    }
  }
  const before = stats.writes;
  const beforeCalls = stats.enrichmentRequests;
  await page.reload();
  await page.waitForFunction(() => document.querySelector("[data-movcues-editor]")?.shadowRoot
    ?.querySelector("[data-status]")?.textContent === "Up to date", null, { timeout: 12000 });
  assert.equal(stats.writes, before);
  assert.equal(stats.enrichmentRequests, beforeCalls);
  assert.equal(pages.size, count);
  await page.locator("[data-scan]").click();
  await page.locator("#review").evaluate(button => { button.textContent = "Review updated request"; });
  await page.waitForTimeout(500);
  assert.equal(stats.writes, before);
  await page.locator("[data-interact]").click();
  await page.waitForFunction(() => document.querySelector("[data-movcues-editor]")?.shadowRoot
    ?.querySelector("[data-status]")?.textContent === "Draft saved");
  assert.ok(stats.writes > before);
  await page.locator("[data-scan]").click();
  await page.locator("[data-clear-review]").click();
  const chosen = page.getByRole("checkbox", { name: "Include reviewed Open filters" });
  await chosen.check();
  const regenerated = page.waitForRequest(request => request.url().endsWith("/enrich") && request.postDataJSON().regenerate);
  await page.locator("[data-generate]").click();
  const batch = (await regenerated).postDataJSON();
  assert.equal(batch.ids.length, 1);
  await page.waitForFunction(() => document.querySelector("[data-movcues-editor]")?.shadowRoot
    ?.querySelector("[data-generation-progress]")?.textContent.includes("1 descriptions saved"));
  await page.locator("[data-interact]").click();
  const closed = page.waitForEvent("close", { timeout: 5000 });
  const stop = page.waitForResponse(response => response.url().endsWith("/stop"));
  await page.locator("[data-finish]").click();
  await stop;
  await closed;
  assert.ok(!dashboard.isClosed());
  assert.ok(stopped);
  assert.deepEqual(stats.errors, []);
  samples.sort((a,b) => a-b);
  console.log(JSON.stringify({ pages: pages.size, elements: [...pages.values()].reduce((n,p) => n+p.elements.length,0),
    ...stats, duplicateWrites: 0, medianMs: Math.round(samples[Math.floor(count/2)]),
    p95Ms: Math.round(samples[Math.ceil(count*0.95)-1]), peakHeapBytes: Math.max(...memory), elapsedMs: Math.round(performance.now()-start) }));
} finally {
  await browser.close();
  await server.close();
}
