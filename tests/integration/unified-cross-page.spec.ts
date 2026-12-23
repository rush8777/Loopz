import { expect, test } from "@playwright/test";

const api = "http://127.0.0.1:4310", origin = "https://interface-fixture.example";
test("continues one objective across three pages and two verified same-page interactions", async ({ page, context, request }) => {
  await context.route(url => !["127.0.0.1", "interface-fixture.example", "interface-api.example"].includes(url.hostname), route => route.abort());
  for (const [host, local] of [[origin, "http://127.0.0.1:4179"], ["https://interface-api.example", api]]) {
    await context.route(`${host}/**`, async route => route.fulfill({ response: await route.fetch({ url: route.request().url().replace(host, local) }) }));
  }
  const account = await request.post(api + "/auth/signup", { data: { email: `journey-${Date.now()}@example.test`, password: "correct-horse-battery-staple" } });
  const headers = { authorization: `Bearer ${(await account.json()).accessToken}` };
  const setup = await request.post(api + "/auth/onboarding", { headers, data: { workspaceName: "Geo journey", siteName: "Workspace", domain: origin } });
  expect(setup.status(), await setup.text()).toBe(201);
  const { organization, site } = await setup.json();
  const admin = `${api}/orgs/${organization.id}/sites/${site.id}`;
  const control = (label: string, role: string, target: string, description = "", destination?: string) => ({ id: crypto.randomUUID(), label, role,
    category: role === "link" ? "Navigation" : "Controls", readable: true, selectors: [`[data-testid="${target}"]`], description, ...(destination && { destination }) });
  async function approve(name: string, route: string, elements: object[]) {
    const registered = await request.post(admin + "/knowledge/interface/pages", { headers, data: { name, route, url: origin + route } });
    expect(registered.status(), await registered.text()).toBe(201);
    const url = admin + "/knowledge/interface/pages/" + (await registered.json()).page.id;
    const { page: { draft } } = await (await request.get(url, { headers })).json();
    const updated = await request.patch(url, { headers, data: { version: 1, draft: { ...draft, liveEnabled: true, elements } } });
    expect(updated.status(), await updated.text()).toBe(200);
    const approved = await request.post(url + "/approve", { headers, data: { version: 2 } });
    expect(approved.status(), await approved.text()).toBe(200);
  }
  await approve("Automation", "/interface-fixture/automation", [control("Select a trigger", "combobox", "trigger-selector", "Opens Task completed and Task created."),
    control("Task completed", "option", "task-completed"), control("Task created", "option", "task-created")]);
  await approve("Settings", "/interface-settings", [control("Automation", "link", "automation-link", "", "/interface-fixture/automation")]);
  await approve("Workspace", "/interface-fixture/entry", [control("Workspace settings", "link", "workspace-settings", "", "/interface-settings")]);
  const created = await request.post(admin + "/experiences", { headers, data: { kind: "widget", widgetType: "geo_agent", name: "Geo", builderMode: "geo_agent" } });
  expect(created.status(), await created.text()).toBe(201);
  const widget = await created.json();
  const published = await request.post(`${admin}/experiences/${widget.id}/publish`, { headers, data: { draftVersionId: widget.draftVersion.id, revision: widget.draftVersion.revision } });
  expect(published.status(), await published.text()).toBe(200);
  const calls = async () => (await (await request.get(api + "/__test__/geo-model-calls")).json()).calls as number;
  const ids = new Set<string>(); let consents = 0; const requests: string[] = [];
  page.on("request", req => {
    if (req.url().includes("/task?") && req.method() === "POST") ids.add(req.postDataJSON().taskId);
    if (req.method() === "POST" && req.url().includes("/screen-access?")) consents++;
    if (req.url().includes("/geo-agent/") && req.method() !== "OPTIONS") requests.push(req.method() + " " + new URL(req.url()).pathname.split("/").at(-1));
  });
  await page.goto(origin + "/interface-fixture/entry?site=" + site.siteId);
  await page.getByRole("button", { name: "Explore with Geo Agent" }).click();
  const input = page.getByRole("textbox", { name: "Your message" });
  await input.fill("Go to automation and select the task completion trigger"); await input.press("Enter");
  await page.getByRole("button", { name: "Guide me through this" }).click();
  await page.getByRole("button", { name: "Allow for this website" }).click();
  const follower = page.locator("[data-movcues-guidance-instruction]");
  const dock = page.getByRole("region", { name: "Geo guidance dock" });
  const chat = page.getByRole("dialog", { name: "Geo Agent" });
  const launcher = page.getByRole("button", { name: "Explore with Geo Agent" });
  await expect(follower).toContainText("Workspace settings");
  const initialCalls = await calls(); expect(initialCalls).toBe(3);
  await expect(chat).toBeHidden();
  await expect(launcher).toBeHidden();
  const before = Date.now(), network = requests.length;
  await page.getByRole("link", { name: "Workspace settings" }).click();
  await expect(page).toHaveURL(/\/interface-settings$/);
  await expect(follower).toContainText("Automation");
  await expect(chat).toBeHidden();
  await expect(dock).toBeVisible();
  await expect(launcher).toBeHidden();
  await page.reload(); await expect(follower).toContainText("Automation");
  await expect(chat).toBeHidden();
  await expect(dock).toBeVisible();
  await expect(launcher).toBeHidden();
  await page.getByRole("link", { name: "Automation" }).click();
  await expect(page).toHaveURL(/\/interface-fixture\/automation$/);
  await expect(follower).toContainText("Select a trigger");
  await expect(chat).toBeHidden();
  await expect(dock).toBeVisible();
  await expect(launcher).toBeHidden();
  await page.getByRole("combobox", { name: "Select a trigger" }).click();
  await expect(follower).toContainText("Task completed");
  const finished = page.waitForResponse(response => response.url().includes("/task?") && response.request().postDataJSON()?.event === "observe");
  await page.getByRole("option", { name: "Task completed" }).click();
  expect(await (await finished).json()).toMatchObject({ id: [...ids][0], status: "completed" });
  await expect(follower).toHaveCount(0);
  await expect(chat).toBeHidden();
  expect(ids.size).toBe(1); expect(consents).toBe(1); expect(await calls()).toBe(initialCalls);
  console.info("Unified three-page workflow", { totalAfterAcceptanceMs: Date.now() - before, requests: requests.slice(network), additionalModelCalls: 0, taskIds: ids.size, consents });
  await context.unrouteAll({ behavior: "ignoreErrors" });
});
