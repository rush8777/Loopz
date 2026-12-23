import { expect, test } from "@playwright/test";

const api = "http://127.0.0.1:4310";
const siteOrigin = "https://interface-fixture.example";

test("automatically restores guidance across navigation and reload with explicit website consent", async ({ page, context, request }) => {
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
      content: "1. Open Workspace settings.\n2. Select Billing tools.\n3. Find Subscription settings.\n\nChoose Create project to open the setup form." },
  } });
  expect(source.status(), await source.text()).toBe(201);
  const sourceId = (await source.json()).source.id;
  await expect.poll(async () => {
    const response = await request.get(`${admin}/knowledge/sources`, { headers });
    const list = (await response.json()).sources ?? [];
    return list.find((item: { id: string; status: string }) => item.id === sourceId)?.status === "ready";
  }, { timeout: 20000 }).toBe(true);

  const interfaces = admin + "/knowledge/interface/pages";
  async function approve(name: string, route: string, elements: object[] = [], discovery = false) {
    const registered = await request.post(interfaces, { headers, data: { name, route, url: siteOrigin + route } });
    expect(registered.status(), await registered.text()).toBe(201);
    const { page: created } = await registered.json();
    const url = `${interfaces}/${created.id}`;
    const { page: { draft } } = await (await request.get(url, { headers })).json();
    const updated = await request.patch(url, { headers, data: { version: 1, draft: { ...draft, liveEnabled: true, ...(discovery && { mode: "live", discoverEnabled: true }), elements } } });
    expect(updated.status(), await updated.text()).toBe(200);
    const approved = await request.post(url + "/approve", { headers, data: { version: 2 } });
    expect(approved.status(), await approved.text()).toBe(200);
  }

  await approve("Billing", "/interface-billing");
  await approve("Discovery", "/interface-fixture/discovery", [], true);
  await approve("Settings", "/interface-settings", [{ id: crypto.randomUUID(), label: "Billing", role: "link",
    category: "Navigation", readable: true, destination: "/interface-billing", selectors: [], description: "" },
    { id: crypto.randomUUID(), label: "Billing tools", role: "link", category: "Navigation", readable: true,
      selectors: ['[data-testid="billing-tools"]'], description: "" }]);
  await approve("Dashboard", "/interface-fixture/example", [{ id: crypto.randomUUID(), label: "Workspace settings", role: "link",
    category: "Navigation", readable: true, destination: "/interface-settings", selectors: ['[data-testid="workspace-settings"]'], description: "" },
    { id: crypto.randomUUID(), label: "Create project", role: "button", category: "Controls", readable: true, selectors: [], description: "" },
    { id: crypto.randomUUID(), label: "Project filter", role: "combobox", category: "Forms", readable: true,
      selectors: ['[data-testid="project-filter"]'], description: "Opens the Archived option." },
    { id: crypto.randomUUID(), label: "Archived", role: "option", category: "Controls", readable: true,
      selectors: [], description: "" }]);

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

  const modelCalls = async () => (await (await request.get(api + "/__test__/geo-model-calls")).json()).calls as number;
  const geoRequests: string[] = [];
  const taskRequests: unknown[] = [];
  const screenRequests: string[] = [];
  const consentRequests: unknown[] = [];
  page.on("request", req => {
    if (req.url().startsWith("https://interface-api.example/public/sites/") && req.url().includes("/geo-agent/") && req.method() !== "OPTIONS") {
      geoRequests.push(req.method() + " " + new URL(req.url()).pathname.replace(/.*\/conversations\/[^/]+/, "conversation").split("/").at(-1));
    }
    if (req.method() === "POST" && req.url().includes("/screen-access?")) consentRequests.push(req.postDataJSON());
    if (req.url().includes("/task?")) taskRequests.push(req.postDataJSON());
    if (/\/(?:screen-access|highlight)(?:\/ticket)?\?/.test(req.url())) screenRequests.push(new URL(req.url()).pathname);
  });
  await page.goto(siteOrigin + "/interface-fixture/example?site=" + site.siteId);
  const launcher = page.getByRole("button", { name: "Explore with Geo Agent" });
  const open = () => launcher.click();
  const chat = page.getByRole("dialog", { name: "Geo Agent" });
  const dock = page.getByRole("region", { name: "Geo guidance dock" });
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
  await expect(chat).toBeHidden();
  await expect(launcher).toBeHidden();
  await dock.getByRole("button", { name: "Enable screen access" }).click();
  await expect(dock).toBeVisible();
  await expect(chat).toBeHidden();
  await dock.getByRole("button", { name: "Allow for this website" }).click();
  await dock.getByRole("button", { name: "More task controls" }).click();
  await expect(dock.getByRole("button", { name: "Turn off screen access" })).toBeVisible();
  await dock.getByRole("button", { name: "More task controls" }).click();
  await expect(page.locator("[data-movcues-target-highlight]")).toBeAttached();
  const follower = page.locator("[data-movcues-guidance-instruction]");
  await expect(follower).toContainText("Open Workspace settings.");
  await expect(follower.locator(".geo-custom")).toHaveCSS("background-color", "rgb(72, 38, 106)");
  await expect(follower).toHaveAttribute("inert", "");
  await page.mouse.move(60, 50, { steps: 15 });
  await expect.poll(async () => (await follower.boundingBox())?.x).toBe(76);
  await dock.getByRole("button", { name: "Pause guidance" }).click();
  await expect(dock).toHaveAttribute("data-state", "paused");
  await expect(page.locator("[data-movcues-target-highlight]")).toHaveCount(0);
  await dock.getByRole("button", { name: "Resume guidance" }).click();
  await expect(page.locator("[data-movcues-guidance-instruction]")).toContainText("Open Workspace settings.");
  await expect(chat).toBeHidden();
  await expect(launcher).toBeHidden();
  const fullCalls = await modelCalls();
  const fullNetwork = geoRequests.length;
  await page.getByRole("link", { name: "Workspace settings" }).click();
  await expect(page).toHaveURL(/\/interface-settings$/);
  await expect(follower).toContainText("Select Billing tools.");
  await expect(chat).toBeHidden();
  const fullMs = await page.evaluate(() => performance.now());
  expect(await modelCalls()).toBe(fullCalls);
  console.info("Geo full navigation", { arrivalToObservedHighlightMs: Math.round(fullMs), requests: geoRequests.slice(fullNetwork), additionalModelCalls: 0 });
  expect(taskRequests).toHaveLength(4);

  await page.reload();
  await expect(follower).toContainText("Select Billing tools.");
  await page.evaluate(() => history.pushState({}, "", "/interface-settings?view=advanced"));
  await expect.poll(() => taskRequests.length).toBe(6);
  await expect(follower).toContainText("Select Billing tools.");
  expect(consentRequests).toEqual([expect.objectContaining({ scope: "site" })]);
  await expect(follower.locator(".geo-custom")).toHaveCSS("border-radius", "19px");
  const unclickedArrival = page.waitForResponse(response => response.url().includes("/task?") &&
    response.request().method() === "POST");
  await page.goto(siteOrigin + "/interface-billing");
  expect(await (await unclickedArrival).json()).toMatchObject({ step: 2, instruction: "Select Billing tools." });
  await page.goto(siteOrigin + "/interface-settings");
  await expect(follower).toContainText("Select Billing tools.");
  const clickedArrival = page.waitForResponse(response => response.url().includes("/task?") &&
    response.request().postDataJSON()?.activation);
  await page.getByRole("link", { name: "Billing tools", exact: true }).click();
  await expect(page).toHaveURL(/\/interface-billing$/);
  expect(await (await clickedArrival).json()).toMatchObject({ step: 3, instruction: "Find Subscription settings." });
  await expect(chat).toBeHidden();
  await expect(launcher).toBeHidden();
  await dock.getByRole("button", { name: "More task controls" }).click();
  await expect(dock.getByRole("button", { name: "Turn off screen access" })).toBeVisible();
  await dock.getByRole("button", { name: "More task controls" }).click();
  await expect(page.locator("[data-movcues-guidance-instruction]")).toHaveCount(0);
  await expect(page.getByText("Find Subscription settings.", { exact: true })).toBeVisible();
  const confirm = dock.getByRole("button", { name: "Continue", exact: true });
  await expect(confirm).toHaveText("");
  await expect(confirm).toHaveAttribute("title", "Continue");
  await confirm.click();
  await expect(dock).toContainText("Guidance completed.");
  await expect(dock).toContainText("You confirmed the documented steps.");
  await expect(chat).toBeHidden();
  await expect(launcher).toBeHidden();
  await expect(dock).toBeHidden({ timeout: 5000 });
  await expect(launcher).toBeVisible();

  await page.goto(siteOrigin + "/interface-fixture/example");
  await open();
  await page.getByRole("button", { name: "Turn off screen access" }).click();
  await input.fill("How do I go to Billing?");
  await input.press("Enter");
  await expect(start).toHaveCount(2);
  const routeOffer = start.last();
  const routeRequests = taskRequests.length;
  const screenBeforeOffer = screenRequests.length;
  await routeOffer.click();
  await expect(page.getByRole("button", { name: "Allow for this website" })).toBeVisible();
  expect(taskRequests).toHaveLength(routeRequests);
  expect(screenRequests).toHaveLength(screenBeforeOffer);
  await page.getByRole("button", { name: "Keep off" }).click();
  await expect(launcher).toBeVisible();
  expect(taskRequests).toHaveLength(routeRequests);
  await open();
  await expect(page.getByText("Screen access stayed off.", { exact: false })).toBeVisible();
  await routeOffer.click();
  await page.getByRole("button", { name: "Allow for this website" }).click();
  await expect(follower).toContainText("Workspace settings");
  await expect(page).toHaveURL(/\/interface-fixture\/example/);
  if (await chat.isVisible()) await chat.getByRole("button", { name: "Close", exact: true }).click();
  const spaCalls = await modelCalls();
  await page.evaluate(() => {
    document.addEventListener("click", event => {
      const link = (event.target as Element).closest<HTMLAnchorElement>("a");
      if (!link || !["/interface-settings", "/interface-billing"].includes(link.pathname)) return;
      event.preventDefault();
      if (link.pathname === "/interface-settings") {
        const billing = document.querySelector('a[href="/interface-billing"]')!;
        const parent = billing.parentNode!;
        billing.remove();
        window.setTimeout(() => parent.appendChild(billing), 850);
      }
      performance.mark("geo-spa-arrival");
      history.pushState({}, "", link.href);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }, true);
  });
  let authorizationFailed = false;
  await page.route("**/highlight?*", async route => {
    const url = new URL(route.request().url()).searchParams.get("url");
    if (route.request().method() !== "POST" || !url?.endsWith("/interface-settings") || authorizationFailed) return route.fallback();
    authorizationFailed = true;
    await route.fulfill({ status: 503, headers: { "access-control-allow-origin": siteOrigin } });
  });
  const spaNetwork = geoRequests.length;
  await page.getByRole("link", { name: "Workspace settings" }).click();
  await expect(page).toHaveURL(/\/interface-settings$/);
  await expect(follower).toContainText("Billing");
  await expect(chat).toBeHidden();
  await expect(page.locator("[data-movcues-target-highlight]")).toHaveCount(1);
  const spaMs = await page.evaluate(() => performance.now() - performance.getEntriesByName("geo-spa-arrival").at(-1)!.startTime);
  expect(await modelCalls()).toBe(spaCalls);
  expect(authorizationFailed).toBe(true);
  console.info("Geo SPA navigation", { arrivalToObservedHighlightMs: Math.round(spaMs), delayedTargetMs: 850,
    requests: geoRequests.slice(spaNetwork), additionalModelCalls: 0 });
  const completion = page.waitForResponse(response => response.url().includes("/task?") && response.request().method() === "POST");
  const completionNetwork = geoRequests.length;
  await page.getByRole("link", { name: "Billing", exact: true }).click();
  await expect(page).toHaveURL(/\/interface-billing$/);
  expect(await (await completion).json()).toMatchObject({ status: "completed" });
  console.info("Geo verified destination", { requests: geoRequests.slice(completionNetwork), additionalModelCalls: 0 });
  await expect(follower).toHaveCount(0);
  await expect(chat).toBeHidden();
  expect(await modelCalls()).toBe(spaCalls);
  await expect(dock).toContainText("You reached the requested page.");
  await expect(chat).toBeHidden();

  await page.goto(siteOrigin + "/interface-fixture/example");
  await open();
  await page.getByRole("button", { name: "Turn off screen access" }).click();
  const revokedTicketCount = screenRequests.filter(path => path.endsWith("/ticket")).length;
  await page.goto(siteOrigin + "/interface-settings");
  await page.reload();
  await open();
  await expect(page.getByRole("button", { name: "Turn on screen access" })).toBeVisible();
  await expect(follower).toHaveCount(0);
  await page.goto(siteOrigin + "/interface-fixture/example");
  await open();
  await expect(page.getByRole("button", { name: "Turn on screen access" })).toBeVisible();
  await input.fill("How to create project?");
  await input.press("Enter");
  await expect(page.getByRole("log", { name: "Chat messages" }).getByText("Choose Create project to open the setup form.")).toBeVisible();
  expect(screenRequests.filter(path => path.endsWith("/ticket"))).toHaveLength(revokedTicketCount);
  const beforeHighlight = screenRequests.length;
  await input.fill("Show me where Create project is");
  await input.press("Enter");
  await page.getByRole("button", { name: "Show me where" }).click();
  await expect(page.getByRole("button", { name: "Allow for this website" })).toBeVisible();
  expect(screenRequests).toHaveLength(beforeHighlight);
  await expect(follower).toHaveCount(0);
  await page.getByRole("button", { name: "Allow for this website" }).click();
  await expect(follower).toContainText("Create project");
  await page.getByRole("button", { name: "Turn off screen access" }).click();
  await expect(follower).toHaveCount(0);
  await input.fill("Guide me through the project filter and Archived option");
  await input.press("Enter");
  await start.last().click();
  await page.getByRole("button", { name: "Allow for this website" }).click();
  await expect(follower).toContainText("Project filter");
  const workflowCalls = await modelCalls();
  const interactionAt = Date.now();
  await page.getByRole("combobox", { name: "Project filter" }).click();
  await expect(follower).toContainText("Archived");
  expect(await modelCalls()).toBe(workflowCalls);
  console.info("Geo workflow transition", { observedHighlightMs: Date.now() - interactionAt, additionalModelCalls: 0 });
  await expect(page.getByRole("option", { name: "Archived" })).toBeVisible();
  await expect(chat).toBeHidden();
  await expect(launcher).toBeHidden();
  await dock.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(follower).toHaveCount(0);
  await page.goto(siteOrigin + "/interface-fixture/discovery");
  await open();
  await expect(page.getByRole("button", { name: "Turn off screen access" })).toBeVisible();
  await input.fill("Show me Export report");
  const discoveryAt = Date.now();
  const discoveryCalls = await modelCalls();
  const discoveredMessage = page.waitForRequest(req => req.url().includes("/messages?") && req.method() === "POST");
  await input.press("Enter");
  const discovery = (await discoveredMessage).postDataJSON().screen.discovered;
  expect(discovery).toEqual([{ label: "Export report", role: "button", selector: '[data-movcues-target="export-report"]' }]);
  await page.getByRole("article").filter({ hasText: "I can show you the control." }).getByRole("button", { name: "Show me where" }).click();
  await expect(follower).toContainText("Export report");
  console.info("Geo discovery", { observedHighlightMs: Date.now() - discoveryAt, modelCalls: (await modelCalls()) - discoveryCalls });
  if (!(await chat.isVisible())) await open();
  await page.goto(siteOrigin + "/interface-fixture/restricted");
  await open();
  await input.fill("Show me Export report");
  const restrictedMessage = page.waitForRequest(req => req.url().includes("/messages?") && req.method() === "POST");
  await input.press("Enter");
  expect((await restrictedMessage).postDataJSON().screen).toBeUndefined();
  await expect(page.getByRole("log", { name: "Chat messages" }).getByText("I couldn’t verify that control.", { exact: true })).toBeVisible();
  await expect(follower).toHaveCount(0);
  await page.goto(siteOrigin + "/interface-fixture/discovery");
  await open();
  await expect(page.getByRole("button", { name: "Turn off screen access" })).toBeVisible();
  await page.getByRole("button", { name: "Turn off screen access" }).click();
  await expect(follower).toHaveCount(0);
  await context.unrouteAll({ behavior: "ignoreErrors" });
});
