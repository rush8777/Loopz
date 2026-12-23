import { expect, test } from "@playwright/test";

const api = "http://127.0.0.1:4310";
const siteOrigin = "https://interface-fixture.example";
const route = "/interface-fixture/automation";

test("one canonical lifecycle for a location, incremental trigger selection and known transitions", async ({ page, context, request }) => {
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
  const control = (label: string, role: string, target: string, description = "") => ({ id: crypto.randomUUID(), label, role, category: "Controls", readable: true,
    selectors: [`[data-testid="${target}"]`], description });
  const updated = await request.patch(url, { headers, data: { version: 1, draft: { ...draft, liveEnabled: true, elements: [
    control("Select a trigger", "combobox", "trigger-selector", "Opens Task created and Task completed."),
    control("Task created", "option", "task-created"), control("Task completed", "option", "task-completed", "Reveals Configure email."),
    control("Configure email", "button", "email-settings", "Reveals Review automation."), control("Review automation", "button", "review-automation", "Reveals Review ready."),
    control("Review ready", "button", "review-ready"), { ...control("Export report", "button", "export-report"), selectors: ['[data-movcues-target="export-report"]'] },
  ] } } });
  expect(updated.status(), await updated.text()).toBe(200);
  const approved = await request.post(url + "/approve", { headers, data: { version: 2 } });
  expect(approved.status(), await approved.text()).toBe(200);
  const created = await request.post(admin + "/experiences", { headers, data: { kind: "widget", widgetType: "geo_agent", name: "Geo", builderMode: "geo_agent" } });
  expect(created.status(), await created.text()).toBe(201);
  const widget = await created.json();
  const published = await request.post(`${admin}/experiences/${widget.id}/publish`, { headers, data: { draftVersionId: widget.draftVersion.id, revision: widget.draftVersion.revision } });
  expect(published.status(), await published.text()).toBe(200);
  const calls = async () => (await (await request.get(api + "/__test__/geo-model-calls")).json()).calls as number;
  const requestLog: string[] = [];
  const taskRequests: object[] = [];
  page.on("request", req => {
    if (req.url().startsWith("https://interface-api.example/public/sites/") && req.url().includes("/geo-agent/") && req.method() !== "OPTIONS") requestLog.push(req.method() + " " + new URL(req.url()).pathname.split("/").at(-1));
    if (req.url().includes("/task?") && req.method() === "POST") taskRequests.push(req.postDataJSON());
  });
  const chat = page.getByRole("dialog", { name: "Geo Agent" });
  const open = async () => { if (!(await chat.isVisible())) await page.getByRole("button", { name: "Explore with Geo Agent" }).click(); };
  const input = page.getByRole("textbox", { name: "Your message" });
  const follower = page.locator("[data-movcues-guidance-instruction]");
  const dock = page.getByRole("region", { name: "Geo guidance dock" });
  const launcher = page.getByRole("button", { name: "Explore with Geo Agent" });
  const ask = async (question: string, label = "Guide me through this") => {
    await open(); await input.fill(question); const start = Date.now(); const prior = await calls();
    await input.press("Enter");
    const offer = page.getByRole("article").last().getByRole("button", { name: label, exact: true });
    await expect(offer).toBeEnabled();
    const answerMs = Date.now() - start;
    await offer.click();
    if (await page.getByRole("button", { name: "Allow for this website" }).isVisible()) await page.getByRole("button", { name: "Allow for this website" }).click();
    return { prior, start, answerMs };
  };
  await page.goto(siteOrigin + route + "?delay=850&site=" + site.siteId);
  const location = await ask("Where is the Export button?", "Show me where");
  await expect(follower).toContainText("Export report");
  expect(await calls()).toBe(location.prior + 1);
  console.info("Unified location", { responseMs: location.answerMs, highlightMs: Date.now() - location.start, modelCalls: 1 });
  await page.keyboard.press("Escape");
  await expect(follower).toHaveCount(0);
  const incremental = await ask("Help me select a trigger for task completion");
  await expect(follower).toContainText("Select a trigger");
  await expect(dock).toBeVisible();
  for (const label of ["Pause guidance", "Cancel task"]) {
    const control = dock.getByRole("button", { name: label, exact: true });
    await expect(control).toHaveText("");
    await expect(control).toHaveAttribute("title", label);
    await expect(control.locator("svg")).toHaveCount(1);
  }
  expect((await dock.boundingBox())!.width).toBeLessThan(210);
  await expect(dock.getByRole("button", { name: "Continue", exact: true })).toHaveCount(0);
  await expect(dock.getByRole("button", { name: "Check progress" })).toHaveCount(0);
  expect(await calls()).toBe(incremental.prior + 1);
  const acceptedTask = taskRequests.filter((req: any) => req.event === "accept").at(-1) as any;
  await expect(chat).toBeHidden();
  await expect(launcher).toBeHidden();
  expect(await page.evaluate(() => (window as any).__geoTransitionStats.active)).toBe(0);
  const t = Date.now(), network = requestLog.length;
  await page.getByRole("combobox", { name: "Select a trigger" }).click();
  await expect(dock).toBeVisible();
  await expect(follower).toContainText("Task completed");
  await expect(dock.getByRole("button", { name: "Resume guidance" })).toHaveCount(0);
  expect(await calls()).toBe(incremental.prior + 2);
  expect(taskRequests.filter((req: any) => req.event === "observe").at(-1)).toMatchObject({ taskId: acceptedTask.taskId });
  expect(await chat.isVisible()).toBe(false);
  console.info("Unified incremental", { nextHighlightMs: Date.now() - t, requests: requestLog.slice(network), additionalModelCalls: 1 });
  await page.getByRole("option", { name: "Task created" }).click();
  await expect(follower).toContainText("Task completed");
  await expect(page.getByRole("option", { name: "Task completed" })).toHaveAttribute("aria-selected", "false");
  const finish = page.waitForResponse(response => response.url().includes("/task?") && response.request().postDataJSON()?.event === "observe");
  await page.getByRole("option", { name: "Task completed" }).click();
  expect(await (await finish).json()).toMatchObject({ id: acceptedTask.taskId, status: "completed" });
  await expect(follower).toHaveCount(0);
  await expect(dock).toContainText("Guidance completed.");
  await expect(launcher).toBeHidden();
  await expect(dock).toBeHidden({ timeout: 5000 });
  await expect(launcher).toBeVisible();
  expect(await calls()).toBe(incremental.prior + 2);
  expect(await page.evaluate(() => (window as any).__geoTransitionStats)).toMatchObject({ active: 0, maximum: 1, started: 2 });

  for (const delay of [0, 300, 850, 1000, 1600]) {
    await page.goto(siteOrigin + route + "?delay=" + delay);
    const plan = await ask("Help me select a trigger for task completion with a planned workflow");
    await expect(follower).toContainText("Select a trigger");
    expect(await calls()).toBe(plan.prior + 2);
    const current = await calls(), before = Date.now(), log = requestLog.length;
    await page.getByRole("combobox", { name: "Select a trigger" }).click();
    await expect(follower).toContainText("Task completed");
    expect(await calls()).toBe(current);
    console.info("Unified delayed transition", { delay, highlightMs: Date.now() - before, requests: requestLog.slice(log), additionalModelCalls: 0 });
    const complete = page.waitForResponse(response => response.url().includes("/task?") && response.request().postDataJSON()?.event === "observe");
    await page.getByRole("option", { name: "Task completed" }).click();
    expect(await (await complete).json()).toMatchObject({ status: "completed" });
    await expect(follower).toHaveCount(0);
    const observation = await page.evaluate(() => (window as any).__geoTransitionStats);
    expect(observation).toMatchObject({ active: 0, maximum: 1, started: 2 });
    console.info("Unified observation lifecycle", { delay, ...observation });
  }
  await page.goto(siteOrigin + route);
  const four = await ask("Guide me through configuring the task completion email");
  await expect(follower).toContainText("Select a trigger");
  expect(await calls()).toBe(four.prior + 2);
  const fourCalls = await calls();
  for (const [target, next] of [["Select a trigger", "Task completed"], ["Task completed", "Configure email"], ["Configure email", "Review automation"]]) {
    await page.getByRole(target === "Select a trigger" ? "combobox" : target === "Task completed" ? "option" : "button", { name: target, exact: true }).click();
    await expect(follower).toContainText(next);
  }
  const finalized = page.waitForResponse(response => response.url().includes("/task?") && response.request().postDataJSON()?.event === "observe");
  await page.getByRole("button", { name: "Review automation" }).click();
  expect(await (await finalized).json()).toMatchObject({ status: "completed" });
  await expect(follower).toHaveCount(0);
  expect(await calls()).toBe(fourCalls);
  console.info("Unified four verified transitions", { modelCalls: fourCalls - four.prior, additionalModelCalls: 0, totalMs: Date.now() - four.start });
  await page.goto(siteOrigin + route + "?delay=6500");
  const blocked = await ask("Help me select a trigger for task completion with a planned workflow");
  await expect(follower).toContainText("Select a trigger");
  await expect(chat).toBeHidden();
  await expect(launcher).toBeHidden();
  await page.getByRole("combobox", { name: "Select a trigger" }).click();
  await expect(dock).toHaveAttribute("data-state", "blocked", { timeout: 6000 });
  await expect(dock).toContainText("Couldn’t verify the change");
  await expect(dock.getByRole("button", { name: "Retry highlight" })).toBeVisible();
  expect(await calls()).toBe(blocked.prior + 2);
  await expect(chat).toBeHidden();
  await expect(launcher).toBeHidden();
  await dock.getByRole("button", { name: "More task controls" }).click();
  await dock.getByRole("button", { name: "Turn off screen access" }).click();
  await expect(dock).toContainText("Geo needs screen access");
  await expect(follower).toHaveCount(0);
  await dock.getByRole("button", { name: "Cancel task" }).click();
  await expect(dock).toContainText("Guidance cancelled.");
  await expect(dock).toBeHidden({ timeout: 5000 });
  await expect(launcher).toBeVisible();
  await expect(chat).toBeHidden();
  await expect(follower).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).__geoTransitionStats.active)).toBe(0);
  await context.unrouteAll({ behavior: "ignoreErrors" });
});
