import { expect, test } from "@playwright/test";

const api = "http://127.0.0.1:4310";
const siteOrigin = "https://interface-fixture.example";
const route = "/interface-fixture/automation";

test("trusted unscanned page discovers documented ordinary controls and continues the same task", async ({ page, context, request }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    const stats = { active: 0, maximum: 0, started: 0, callbackMs: 0 };
    (window as any).__geoTransitionStats = stats;
    const Native = window.MutationObserver;
    window.MutationObserver = class extends Native {
      private tracked = false;
      constructor(callback: MutationCallback) {
        super((records, observer) => {
          const start = performance.now(); callback(records, observer);
          if ((observer as any).tracked) stats.callbackMs += performance.now() - start;
        });
      }
      observe(target: Node, options?: MutationObserverInit) {
        if (!this.tracked && options?.attributeFilter?.includes("aria-selected") && options.attributeFilter.includes("aria-expanded")) {
          this.tracked = true; stats.started++; stats.active++; stats.maximum = Math.max(stats.maximum, stats.active);
        }
        super.observe(target, options);
      }
      disconnect() { if (this.tracked) { this.tracked = false; stats.active--; } super.disconnect(); }
    };
  });
  await context.route(url => !["127.0.0.1", "interface-fixture.example", "interface-api.example"].includes(url.hostname), route => route.abort());
  for (const [host, local] of [[siteOrigin, "http://127.0.0.1:4179"], ["https://interface-api.example", api]]) {
    await context.route(`${host}/**`, async route => route.fulfill({ response: await route.fetch({ url: route.request().url().replace(host, local) }) }));
  }
  const account = await request.post(api + "/auth/signup", { data: { email: `unified-${Date.now()}@example.test`, password: "correct-horse-battery-staple" } });
  const headers = { authorization: `Bearer ${(await account.json()).accessToken}` };
  const setup = await request.post(api + "/auth/onboarding", { headers, data: { workspaceName: "Geo workflow fixtures", siteName: "Workspace", domain: siteOrigin } });
  expect(setup.status(), await setup.text()).toBe(201);
  const { organization, site } = await setup.json();
  const admin = `${api}/orgs/${organization.id}/sites/${site.id}`;
  const registered = await request.post(admin + "/knowledge/interface/pages", { headers, data: { name: "Automation", route, url: siteOrigin + route } });
  expect(registered.status(), await registered.text()).toBe(201);
  const url = admin + "/knowledge/interface/pages/" + (await registered.json()).page.id;
  const { page: { draft } } = await (await request.get(url, { headers })).json();
  const updated = await request.patch(url, { headers, data: { version: 1, draft: { ...draft, liveEnabled: true,
    mode: "live", discoverEnabled: true, ordinaryDiscovery: true, elements: [] } } });
  expect(updated.status(), await updated.text()).toBe(200);
  const approved = await request.post(url + "/approve", { headers, data: { version: 2 } });
  expect(approved.status(), await approved.text()).toBe(200);
  const source = await request.post(admin + "/knowledge/sources", { headers, data: { type: "manual", visibility: "public",
    name: "Automation instructions", config: { title: "Automation instructions",
      content: 'For task completion, open "Select a trigger" and choose Task completed. Report data is available as a downloadable file.' } } });
  expect(source.status(), await source.text()).toBe(201);
  const sourceId = (await source.json()).source.id;
  await expect.poll(async () => {
    const response = await request.get(admin + "/knowledge/sources", { headers });
    return ((await response.json()).sources ?? []).find((item: any) => item.id === sourceId)?.status;
  }, { timeout: 20000 }).toBe("ready");
  const created = await request.post(admin + "/experiences", { headers, data: { kind: "widget", widgetType: "geo_agent", name: "Geo", builderMode: "geo_agent" } });
  expect(created.status(), await created.text()).toBe(201);
  const widget = await created.json();
  const draftVersion = widget.draftVersion;
  const revised = await request.patch(admin + "/experiences/" + widget.id, { headers, data: { revision: draftVersion.revision,
    definition: { ...draftVersion.definition, geoAgent: { ...draftVersion.definition.geoAgent, sourceIds: [sourceId] } } } });
  expect(revised.status(), await revised.text()).toBe(200);
  const published = await request.post(admin + "/experiences/" + widget.id + "/publish", { headers, data: { draftVersionId: draftVersion.id, revision: (await revised.json()).draftVersion.revision } });
  expect(published.status(), await published.text()).toBe(200);
  const calls = async () => (await (await request.get(api + "/__test__/geo-model-calls")).json()).calls as number;
  const taskRequests: any[] = [];
  const network: string[] = [];
  page.on("request", req => {
    if (req.url().includes("/geo-agent/") && req.method() !== "OPTIONS") network.push(new URL(req.url()).pathname.split("/").at(-1)!);
    if (req.url().includes("/task?") && req.method() === "POST") taskRequests.push(req.postDataJSON());
  });
  await page.goto(siteOrigin + route + "?delay=850&site=" + site.siteId);
  // Remove the old annotation from the export control, leaving ordinary semantic HTML.
  await page.getByRole("button", { name: "Export report", exact: true }).evaluate(element => {
    for (const name of element.getAttributeNames()) if (name.startsWith("data-movcues-")) element.removeAttribute(name);
    element.textContent = "Export report";
  });
  const launcher = page.getByRole("button", { name: "Explore with Geo Agent" });
  await launcher.click();
  await page.getByRole("button", { name: "Turn on screen access" }).click();
  await page.getByRole("button", { name: "Allow for this website" }).click();
  await expect(page.getByRole("button", { name: "Turn off screen access" })).toBeVisible();
  const input = page.getByRole("textbox", { name: "Your message" });
  const follower = page.locator("[data-movcues-guidance-instruction]");
  const before = await calls();
  const start = Date.now();
  const observed = page.waitForRequest(req => req.url().includes("/messages?") && req.method() === "POST");
  await input.fill("Where can I download a report?"); await input.press("Enter");
  const captured = (await observed).postDataJSON().screen;
  expect(captured.discovered).toContainEqual(expect.objectContaining({ label: "Export report", role: "button", ordinary: true }));
  expect(JSON.stringify(captured)).not.toMatch(/fixture-private-query|fixture-secret-value|fixture-customer-name/);
  await page.getByRole("article").last().getByRole("button", { name: "Show me where" }).click();
  await expect(follower).toContainText("Export report");
  expect(await calls()).toBe(before + 1);
  console.info("Trusted ordinary location", { highlightMs: Date.now() - start, modelCalls: 1 });
  await page.keyboard.press("Escape");
  await expect(follower).toHaveCount(0);
  if (!(await input.isVisible())) await launcher.click();
  const workflowStart = Date.now(), workflowCalls = await calls();
  await input.fill("Help me select a trigger for task completion"); await input.press("Enter");
  await page.getByRole("article").last().getByRole("button", { name: "Guide me through this" }).click();
  await expect(follower).toContainText("Select a trigger");
  expect(await calls()).toBe(workflowCalls + 1);
  const accepted = taskRequests.find(item => item.event === "accept");
  const transitionStart = Date.now(), networkStart = network.length;
  await page.getByRole("combobox", { name: "Select a trigger" }).click();
  await expect(follower).toContainText("Task completed");
  expect(await calls()).toBe(workflowCalls + 1);
  expect(taskRequests.find(item => item.event === "observe").taskId).toBe(accepted.taskId);
  console.info("Trusted delayed workflow", { firstHighlightMs: transitionStart - workflowStart, nextHighlightMs: Date.now() - transitionStart,
    requests: network.slice(networkStart), calls: 1 });
  // Exercise the full lease boundary while paused; resume must rebind from a
  // fresh observation rather than retaining the expired control ID.
  const dock = page.getByRole("region", { name: "Geo guidance dock" });
  await dock.getByRole("button", { name: "Pause guidance" }).click();
  await expect(dock.getByRole("button", { name: "Resume guidance" })).toBeVisible();
  await page.waitForTimeout(61_000);
  const resumeAt = Date.now();
  await dock.getByRole("button", { name: "Resume guidance" }).click();
  await expect(follower).toContainText("Task completed");
  expect(await calls()).toBe(workflowCalls + 1);
  console.info("Trusted expired lease renewal", { highlightMs: Date.now() - resumeAt, additionalModelCalls: 0 });
  await page.getByRole("option", { name: "Task created" }).click();
  await expect(follower).toContainText("Task completed");
  const finish = page.waitForResponse(response => response.url().includes("/task?") && response.request().postDataJSON()?.event === "observe");
  await page.getByRole("option", { name: "Task completed" }).click();
  expect(await (await finish).json()).toMatchObject({ id: accepted.taskId, status: "completed" });
  expect(await calls()).toBe(workflowCalls + 1);
  await expect(follower).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).__geoTransitionStats.active)).toBe(0);
  await context.unrouteAll({ behavior: "ignoreErrors" });
});
