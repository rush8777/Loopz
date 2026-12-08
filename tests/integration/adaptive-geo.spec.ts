import { expect, test } from "@playwright/test";

const api = "http://127.0.0.1:4310";
const siteOrigin = "https://interface-fixture.example";

test("restores a documented task across full navigation and reload without screen access carryover", async ({ page, context, request }) => {
  await context.route(url => !["127.0.0.1", "interface-fixture.example", "interface-api.example"].includes(url.hostname), route => route.abort());
  for (const [host, local] of [[siteOrigin, "http://127.0.0.1:4179"], ["https://interface-api.example", api]]) {
    await context.route(`${host}/**`, async route => {
      await route.fulfill({ response: await route.fetch({ url: route.request().url().replace(host, local) }) });
    });
  }
  const account = await request.post(api + "/auth/signup", { data: {
    email: `adaptive-${Date.now()}@example.test`, password: "correct-horse-battery-staple",
  } });
  const headers = { authorization: `Bearer ${(await account.json()).accessToken}` };
  const setup = await request.post(api + "/auth/onboarding", { headers, data: {
    workspaceName: "Geo adaptive fixtures", siteName: "Workspace", domain: siteOrigin,
  } });
  expect(setup.status(), await setup.text()).toBe(201);
  const { organization, site } = await setup.json();
  const admin = `${api}/orgs/${organization.id}/sites/${site.id}`;
  const source = await request.post(admin + "/knowledge/sources", { headers, data: { type: "manual", visibility: "public",
    name: "Subscription settings", config: { title: "Subscription settings",
      content: "1. Open Workspace settings.\n2. Select Billing.\n3. Find Subscription settings.\n\nChoose Create project to open the setup form." },
  } });
  expect(source.status(), await source.text()).toBe(201);
  const sourceId = (await source.json()).source.id;
  await expect.poll(async () => {
    const response = await request.get(`${admin}/knowledge/sources`, { headers });
    const list = (await response.json()).sources ?? [];
    return list.find((item: { id: string; status: string }) => item.id === sourceId)?.status === "ready";
  }, { timeout: 20000 }).toBe(true);

  const interfaces = admin + "/knowledge/interface/pages";
  async function approve(name: string, route: string, elements: object[] = []) {
    const registered = await request.post(interfaces, { headers, data: { name, route, url: siteOrigin + route } });
    expect(registered.status(), await registered.text()).toBe(201);
    const { page: created } = await registered.json();
    const url = `${interfaces}/${created.id}`;
    const { page: { draft } } = await (await request.get(url, { headers })).json();
    const updated = await request.patch(url, { headers, data: { version: 1, draft: { ...draft, liveEnabled: true, elements } } });
    expect(updated.status(), await updated.text()).toBe(200);
    const approved = await request.post(url + "/approve", { headers, data: { version: 2 } });
    expect(approved.status(), await approved.text()).toBe(200);
  }

  await approve("Billing", "/interface-billing");
  await approve("Settings", "/interface-settings", [{ id: crypto.randomUUID(), label: "Billing", role: "link",
    category: "Navigation", readable: true, destination: "/interface-billing", selectors: [], description: "" }]);
  await approve("Dashboard", "/interface-fixture/example", [{ id: crypto.randomUUID(), label: "Workspace settings", role: "link",
    category: "Navigation", readable: true, destination: "/interface-settings", selectors: ['[data-testid="workspace-settings"]'], description: "" },
    { id: crypto.randomUUID(), label: "Create project", role: "button", category: "Controls", readable: true, selectors: [], description: "" }]);

  const cursor = await request.post(admin + "/experiences", { headers, data: {
    kind: "widget", widgetType: "cursor_follow", name: "Guidance widget", builderMode: "grapesjs",
    buildUrl: siteOrigin + "/interface-fixture/example",
  } });
  expect(cursor.status(), await cursor.text()).toBe(201);
  const cursorWidget = await cursor.json();
  expect(cursorWidget.publishedVersion).toBeNull();
  const cursorDraft = cursorWidget.draftVersion;
  cursorDraft.definition.builder = {
    version: 1, projectData: {},
    html: '<section class="movcues-widget geo-custom" data-movcues-widget-type="cursor_follow"><h2 data-movcues-content="heading">Guide</h2><p data-movcues-content="body">Instruction</p></section>',
    css: ".movcues-widget.geo-custom{display:grid;gap:12px;background:#48266a;border-radius:19px}",
  };
  cursorDraft.definition.behavior.cursorOffset = { x: 16, y: 16 };
  cursorDraft.definition.targeting.trigger = { type: "manual" };
  const cursorSaved = await request.patch(`${admin}/experiences/${cursorWidget.id}`, { headers,
    data: { revision: cursorDraft.revision, definition: cursorDraft.definition } });
  expect(cursorSaved.status(), await cursorSaved.text()).toBe(200);
  const { id: cursorVersionId, revision: cursorVersionRevision } = (await cursorSaved.json()).draftVersion;
  const created = await request.post(admin + "/experiences", { headers, data: { kind: "widget", widgetType: "geo_agent", name: "Geo", builderMode: "geo_agent" } });
  expect(created.status(), await created.text()).toBe(201);
  const widget = await created.json();
  const widgetApi = `${admin}/experiences/${widget.id}`;
  const { draftVersion: draft } = await (await request.get(widgetApi, { headers })).json();
  const revised = await request.patch(widgetApi, { headers, data: { revision: draft.revision, definition: { ...draft.definition,
    geoAgent: { ...draft.definition.geoAgent, sourceIds: [sourceId], persistence: "page", guidancePresentation: { ...draft.definition.geoAgent.guidancePresentation, cursorVersionId, cursorVersionRevision } } } } });
  expect(revised.status(), await revised.text()).toBe(200);
  const published = await request.post(widgetApi + "/publish", { headers, data: { draftVersionId: draft.id, revision: (await revised.json()).draftVersion.revision } });
  expect(published.status(), await published.text()).toBe(200);

  const taskRequests: unknown[] = [];
  const screenRequests: string[] = [];
  page.on("request", req => {
    if (req.url().includes("/task?")) taskRequests.push(req.postDataJSON());
    if (/\/(?:screen-access|highlight)(?:\/ticket)?\?/.test(req.url())) screenRequests.push(new URL(req.url()).pathname);
  });
  await page.goto(siteOrigin + "/interface-fixture/example?site=" + site.siteId);
  const open = () => page.getByRole("button", { name: "Chat with Geo Agent" }).click();
  await open();
  const input = page.getByRole("textbox", { name: "Your message" });
  await input.fill("Help me manage subscription settings");
  await input.press("Enter");
  const start = page.getByRole("button", { name: "Guide me through this" });
  await expect(start).toBeVisible();
  expect(taskRequests).toHaveLength(0);
  await start.click();
  await expect(page.getByRole("button", { name: "Pause guidance" })).toBeVisible();
  expect(taskRequests).toHaveLength(1);
  await page.getByRole("button", { name: "Turn on screen access" }).click();
  await page.getByRole("button", { name: "Allow for this page" }).click();
  await expect(page.getByRole("button", { name: "Turn off screen access" })).toBeVisible();
  await expect(page.locator("[data-movcues-target-highlight]")).toBeAttached();
  const follower = page.locator("[data-movcues-guidance-instruction]");
  await expect(follower).toContainText("Open Workspace settings.");
  await expect(follower.locator(".geo-custom")).toHaveCSS("background-color", "rgb(72, 38, 106)");
  await expect(follower).toHaveAttribute("inert", "");
  await page.mouse.move(60, 50, { steps: 15 });
  await expect.poll(async () => (await follower.boundingBox())?.x).toBe(76);
  await page.getByRole("button", { name: "Pause guidance" }).click();
  await expect(page.locator("[data-movcues-target-highlight]")).toHaveCount(0);
  await page.getByRole("button", { name: "Resume guidance" }).click();
  await expect(page.locator("[data-movcues-guidance-instruction]")).toContainText("Open Workspace settings.");
  await page.getByRole("link", { name: "Workspace settings" }).click();
  await expect(page).toHaveURL(/\/interface-settings$/);
  await open();
  await expect(page.getByRole("button", { name: "Pause guidance" })).toBeVisible();
  await expect(page.getByText("Select Billing.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Turn on screen access" })).toBeVisible();
  await expect(page.locator("[data-movcues-target-highlight]")).toHaveCount(0);
  expect(taskRequests).toHaveLength(4);

  await page.reload();
  await open();
  await expect(page.getByRole("button", { name: "Pause guidance" })).toBeVisible();
  await page.evaluate(() => history.pushState({}, "", "/interface-settings?view=advanced"));
  await expect.poll(() => taskRequests.length).toBe(6);
  await expect(page.getByText("Select Billing.", { exact: true }).first()).toBeVisible();
  await expect(page.locator("[data-movcues-guidance-instruction]")).toHaveCount(0);
  await page.getByRole("button", { name: "Turn on screen access" }).click();
  await page.getByRole("button", { name: "Allow for this page" }).click();
  await expect(follower).toContainText("Select Billing.");
  await expect(follower.locator(".geo-custom")).toHaveCSS("border-radius", "19px");
  await page.getByRole("link", { name: "Billing", exact: true }).click();
  await expect(page).toHaveURL(/\/interface-billing$/);
  await open();
  await expect(page.getByRole("button", { name: "Turn on screen access" })).toBeVisible();
  await expect(page.locator("[data-movcues-guidance-instruction]")).toHaveCount(0);
  await expect(page.getByText("Find Subscription settings.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByText("You confirmed the documented steps.")).toBeVisible();

  await page.goto(siteOrigin + "/interface-fixture/example");
  await open();
  await input.fill("How do I go to Billing?");
  await input.press("Enter");
  const routeRequests = taskRequests.length;
  const screenBeforeOffer = screenRequests.length;
  await start.click();
  await expect(page.getByRole("button", { name: "Allow for this page" })).toBeVisible();
  expect(taskRequests).toHaveLength(routeRequests);
  expect(screenRequests).toHaveLength(screenBeforeOffer);
  await page.getByRole("button", { name: "Keep off" }).click();
  await expect(page.getByText("Screen access stayed off.", { exact: false })).toBeVisible();
  expect(taskRequests).toHaveLength(routeRequests);
  await start.click();
  await page.getByRole("button", { name: "Allow for this page" }).click();
  await expect(follower).toContainText("Workspace settings");
  await expect(page).toHaveURL(/\/interface-fixture\/example/);
  await page.getByRole("link", { name: "Workspace settings" }).click();
  await expect(page).toHaveURL(/\/interface-settings$/);
  await open();
  await expect(follower).toHaveCount(0);
  await page.getByRole("button", { name: "Show me where" }).click();
  await page.getByRole("button", { name: "Allow for this page" }).click();
  await expect(follower).toContainText("Billing");
  await page.getByRole("link", { name: "Billing", exact: true }).click();
  await expect(page).toHaveURL(/\/interface-billing$/);
  await open();
  await expect(page.getByText("You reached the requested page.")).toBeVisible();

  await page.goto(siteOrigin + "/interface-fixture/example");
  await open();
  await input.fill("How to create project?");
  await input.press("Enter");
  await expect(page.getByRole("log", { name: "Chat messages" }).getByText("Choose Create project to open the setup form.")).toBeVisible();
  const beforeHighlight = screenRequests.length;
  await input.fill("Show me where Create project is");
  await input.press("Enter");
  await page.getByRole("button", { name: "Show me where" }).click();
  await expect(page.getByRole("button", { name: "Allow for this page" })).toBeVisible();
  expect(screenRequests).toHaveLength(beforeHighlight);
  await expect(follower).toHaveCount(0);
  await page.getByRole("button", { name: "Allow for this page" }).click();
  await expect(follower).toContainText("Create project");
  await page.getByRole("button", { name: "Turn off screen access" }).click();
  await expect(follower).toHaveCount(0);
  await context.unrouteAll({ behavior: "ignoreErrors" });
});
