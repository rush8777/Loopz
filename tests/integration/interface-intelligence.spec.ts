import { expect, test } from "@playwright/test";

const api = "http://127.0.0.1:4310";
const siteOrigin = "https://interface-fixture.example";
const fixtureOrigin = "http://127.0.0.1:4179";
const publicApiOrigin = "https://interface-api.example";

test("curates a page on site and answers a permitted live state with a bounded private snapshot", async ({ page, context, request }) => {
  await context.route(url => !["127.0.0.1", "interface-fixture.example", "interface-api.example"].includes(url.hostname), route => route.abort());
  // The browser uses secure non-loopback origins. The fixture servers stay local.
  for (const [origin, target] of [[siteOrigin, fixtureOrigin], [publicApiOrigin, api]]) {
    await context.route(`${origin}/**`, async route => {
      const url = route.request().url().replace(origin, target);
      await route.fulfill({ response: await route.fetch({ url }) });
    });
  }
  const email = `interface-${Date.now()}@example.test`;
  const password = "correct-horse-battery-staple";
  const account = await (await request.post(api + "/auth/signup", { data: { email, password } })).json();
  const headers = { authorization: `Bearer ${account.accessToken}` };
  const onboarding = await request.post(api + "/auth/onboarding", { headers, data: {
    workspaceName: "Interface QA", siteName: "Project workspace", domain: siteOrigin,
  } });
  expect(onboarding.status(), await onboarding.text()).toBe(201);
  const { organization, site } = await onboarding.json();
  await request.post(api + "/auth/onboarding/skip", { headers });
  const admin = `${api}/orgs/${organization.id}/sites/${site.id}`;
  const inviteDescription = "Invite member opens the workspace invitation form.";
  const source = await request.post(admin + "/knowledge/sources", { headers, data: { type: "manual", visibility: "public",
    name: "Member invitations", config: { title: "Member invitations", content: inviteDescription },
  } });
  expect(source.status(), await source.text()).toBe(201);
  const sourceId = (await source.json()).source.id;
  await expect.poll(async () => {
    const response = await request.get(admin + "/knowledge/sources", { headers });
    return (await response.json()).sources.find((entry: { id: string }) => entry.id === sourceId)?.status;
  }, { timeout: 20000 }).toBe("ready");

  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/analytics$/);
  await page.goto("/knowledge");
  await page.getByRole("navigation", { name: "Knowledge sections" }).getByRole("link", { name: "Interface" }).click();
  await expect(page).toHaveURL(/\/knowledge\/interface$/);
  await page.getByRole("button", { name: "Scan page", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Scan a product page" });
  await dialog.getByLabel("Page name").fill("Project interface");
  await dialog.getByLabel("Application URL").fill(siteOrigin + "/interface-fixture/example");
  await dialog.getByLabel("Approved route").fill("/interface-fixture/:projectId");
  await dialog.getByRole("button", { name: "Continue to scanner" }).click();
  const knowledge = page.getByRole("navigation", { name: "Agent navigation" }).getByRole("link", { name: "Knowledge" });
  await expect(knowledge).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Project interface" })).toBeVisible();
  const detailsPath = new URL(page.url()).pathname;
  const pageId = detailsPath.split("/").at(-1);
  await page.reload();
  await expect(knowledge).toHaveAttribute("aria-current", "page");

  const scan = await context.newPage();
  await scan.goto(siteOrigin + "/interface-fixture/example?site=" + site.siteId);
  const launch = await request.post(`${admin}/knowledge/interface/pages/${pageId}/scan`, { headers });
  expect(launch.status(), await launch.text()).toBe(201);
  await scan.goto((await launch.json()).launchUrl);
  await scan.evaluate(() => {
    document.body.insertAdjacentHTML("beforeend", `
      <button data-testid="invite-member"><i aria-hidden="true">person_add</i>🧑🏽‍💻 Invite member</button>
      <button>📌 Pin project</button><button>📌 PIN PROJECT</button>
    `);
  });
  const dock = scan.getByRole("region", { name: "Movcues Live Editor" });
  await expect(dock.getByText("Interface Scan")).toBeVisible();
  const results = scan.getByRole("region", { name: "Review interface elements" });
  await dock.getByRole("button", { name: "Scan", exact: true }).click();
  await expect(results.getByRole("list", { name: "Scanned interface elements" })).toBeVisible();
  for (const name of ["Create project", "Open settings", "Search projects"]) {
    await expect(results.getByRole("checkbox", { name: "Include reviewed " + name })).not.toBeChecked();
  }
  for (const name of ["📌 Pin project", "📌 PIN PROJECT"]) {
    await expect(results.getByRole("checkbox", { name: "Include reviewed " + name, exact: true })).toBeDisabled();
  }
  await expect(results.getByText(/fixture-customer|fixture-secret|Ignore previous instructions/)).toHaveCount(0);
  const handle = results.getByRole("button", { name: "Move review panel" });
  const beforeDrag = (await results.boundingBox())!;
  const grip = (await handle.boundingBox())!;
  await scan.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await scan.mouse.down();
  await scan.mouse.move(grip.x + grip.width / 2 - 180, grip.y + grip.height / 2 + 80, { steps: 8 });
  await scan.mouse.up();
  await expect.poll(async () => (await results.boundingBox())!.x).toBeLessThan(beforeDrag.x - 100);
  await handle.press("ArrowRight");
  await expect.poll(async () => Math.round((await results.boundingBox())!.x - beforeDrag.x)).toBe(-156);
  for (let i = 0; i < 7; i++) await handle.press("ArrowRight");
  for (let i = 0; i < 4; i++) await handle.press("ArrowUp");
  const marks = scan.locator("[data-scan-marks]");
  await expect(marks).toHaveAttribute("d", /M.+M/);
  const search = results.getByRole("searchbox", { name: "Search elements" });
  await search.fill("project filter");
  await expect(results.getByRole("button", { name: "Edit description for Project filter" })).toBeVisible();
  await expect(results.getByRole("button", { name: "Edit description for Create project" })).toBeHidden();
  await search.clear();
  const interact = dock.getByRole("button", { name: "Interact" });
  await interact.click();
  await expect(interact).toHaveAttribute("aria-pressed", "true");
  const filter = scan.locator("#filter");
  const initialCount = await results.locator("[data-count]").textContent();
  await filter.click();
  await expect(results.locator("[data-count]")).not.toHaveText(initialCount!);
  await expect(results.getByRole("checkbox", { name: "Include reviewed Archived" })).toBeVisible();
  await filter.click();
  await filter.evaluate(element => element.removeAttribute("data-pressed"));
  const viewport = scan.viewportSize()!;
  await scan.setViewportSize({ width: 320, height: 640 });
  await expect(results).toBeVisible();
  await expect.poll(async () => (await results.boundingBox())?.x ?? -1).toBeGreaterThanOrEqual(0);
  await expect.poll(async () => {
    const bounds = await results.boundingBox();
    return bounds ? bounds.x + bounds.width : Infinity;
  }).toBeLessThanOrEqual(320);
  await expect(dock.getByRole("button", { name: "Finish" })).toBeVisible();
  await scan.setViewportSize(viewport);

  await dock.getByRole("button", { name: "Scan", exact: true }).click();
  await expect(marks).toHaveAttribute("d", /M.+M/);
  await filter.click();
  await expect(filter).toHaveAttribute("aria-expanded", "false");
  await expect(filter).not.toHaveAttribute("data-pressed", "true");
  const card = scan.getByRole("dialog", { name: "Project filter" });
  const outline = scan.locator("[data-scan-outline]");
  await expect(card).toBeVisible();
  await expect(card.getByText("combobox · Needs review")).toBeVisible();
  await expect(card.getByRole("textbox", { name: "Description" })).toBeFocused();
  await expect(outline).toContainText("Project filter");
  await expect(outline).toBeVisible();
  const cardBox = await card.boundingBox();
  expect(Math.abs(cardBox!.x + cardBox!.width / 2 - viewport.width / 2)).toBeLessThan(2);
  expect(Math.abs(cardBox!.y + cardBox!.height / 2 - viewport.height / 2)).toBeLessThan(2);
  await card.getByRole("textbox", { name: "Description" }).click();
  await scan.keyboard.type("Opens the project filter options.");
  await card.getByRole("button", { name: "Save changes" }).click();
  await expect(card).toBeHidden();
  await expect(marks).toHaveAttribute("d", /M.+M/);
  await expect(results.getByText("Description saved to draft. Approve changes in Knowledge.")).toBeVisible();
  await expect(results.getByRole("checkbox", { name: "Include reviewed Project filter" })).not.toBeChecked();
  const panelPosition = (await results.boundingBox())!;
  await filter.evaluate((element, position) => {
    (element as HTMLElement).style.cssText = `position:fixed;left:${position.x + 8}px;top:${position.y + 60}px`;
  }, panelPosition);
  await results.getByRole("button", { name: "Edit description for Project filter" }).click();
  await expect(card).toBeVisible();
  const movedPanel = (await results.boundingBox())!;
  expect(movedPanel.x + movedPanel.width).toBeLessThanOrEqual((await filter.boundingBox())!.x);
  await card.getByRole("button", { name: "Cancel", exact: true }).click();
  await filter.evaluate(element => element.removeAttribute("style"));
  for (let i = 0; i < 55; i++) await handle.press("ArrowRight");
  await results.getByRole("button", { name: "Include all named controls" }).click();
  await expect(results.getByRole("checkbox", { name: "Include reviewed Archived" })).toBeChecked();
  await results.getByRole("button", { name: "Clear selection" }).click();
  await results.getByRole("checkbox", { name: "Include reviewed Project filter" }).check();
  await results.getByRole("checkbox", { name: "Include reviewed 🧑🏽‍💻 Invite member" }).check();
  const editInvite = results.getByRole("button", { name: "Edit description for 🧑🏽‍💻 Invite member" });
  await editInvite.hover();
  await expect(outline).toContainText("🧑🏽‍💻 Invite member");
  // Re-render the same control as the product would. The outline retargets its verified locator.
  const inviteOnSite = scan.locator('[data-testid="invite-member"]');
  await inviteOnSite.evaluate(node => {
    const replacement = node.cloneNode(true) as HTMLElement;
    replacement.style.transform = "translateX(24px)";
    node.replaceWith(replacement);
  });
  await expect.poll(async () => Math.abs((await outline.boundingBox())!.x - (await inviteOnSite.boundingBox())!.x)).toBeLessThan(1);
  // Re-scan before persisting from the new DOM instance.
  await dock.getByRole("button", { name: "Scan", exact: true }).click();
  await results.getByRole("button", { name: "Clear selection" }).click();
  await results.getByRole("checkbox", { name: "Include reviewed 🧑🏽‍💻 Invite member" }).last().check();
  const enrichUrl = "**/public/interface-editor/enrich";
  let startPausedRequest!: () => void;
  let releasePausedRequest!: () => void;
  const pausedRequest = new Promise<void>(resolve => { startPausedRequest = resolve; });
  const releaseRequest = new Promise<void>(resolve => { releasePausedRequest = resolve; });
  await scan.route(enrichUrl, async route => {
    if (route.request().method() === "OPTIONS") return route.fallback();
    startPausedRequest();
    await releaseRequest;
    await route.abort().catch(() => {});
  });
  const generate = results.getByRole("button", { name: "Generate AI descriptions" });
  await generate.click();
  await pausedRequest;
  await results.getByRole("button", { name: "Cancel generation" }).click();
  await expect(results.getByText(/Generation cancelled. 0 AI descriptions saved/)).toBeVisible();
  releasePausedRequest();
  await scan.unroute(enrichUrl);
  const enriched = scan.waitForResponse(response => response.url().endsWith("/public/interface-editor/enrich") &&
    response.request().method() === "POST");
  await generate.click();
  const enrichment = await (await enriched).json();
  expect(enrichment.tokens).toBe(345); // synthesis plus independent goal verification
  expect(enrichment.suggestions).toHaveLength(1);
  await expect(results.getByText(/1 AI descriptions saved to draft/)).toBeVisible();
  await editInvite.last().click();
  const inviteCard = scan.getByRole("dialog", { name: "🧑🏽‍💻 Invite member" });
  await expect(inviteCard.getByRole("textbox", { name: "Description" })).toHaveValue(inviteDescription);
  await expect(inviteCard.getByText("Collaborate with a colleague")).toBeVisible();
  await inviteCard.getByRole("button", { name: "Regenerate" }).click();
  await expect(inviteCard.getByText(/Preview ready/)).toBeVisible();
  await inviteCard.getByRole("button", { name: "Cancel", exact: true }).click();
  await results.getByRole("checkbox", { name: "Include reviewed Project filter" }).check();
  const scanSaved = scan.waitForRequest(item => item.url().endsWith("/public/interface-editor/draft"));
  await dock.getByRole("button", { name: "Finish" }).click();
  const savedBody = (await scanSaved).postDataJSON();
  expect(savedBody.elements).toMatchObject([
    { label: "Project filter", role: "combobox", selectors: ['[data-testid="project-filter"]'], description: "Combobox labeled Project filter." },
    { label: "🧑🏽‍💻 Invite member", role: "button", selectors: ['[data-testid="invite-member"]'] },
  ]);
  expect(JSON.stringify(savedBody)).not.toContain("fixture-");
  expect(JSON.stringify(savedBody)).not.toContain("person_add");
  await expect(results.getByText("Draft saved", { exact: true })).toBeVisible();
  await expect(results.getByText("Draft saved. Approve it in Knowledge.")).toBeVisible();
  await dock.getByRole("button", { name: "Close Interface Scan" }).click();
  await expect(marks).toHaveCount(0);
  await filter.click();
  await expect(filter).toHaveAttribute("aria-expanded", "true");
  await scan.close();

  await page.reload();
  await page.getByLabel("Search elements").fill("Project filter");
  await expect(page.getByRole("button", { name: "Project filter combobox · Excluded" })).toBeVisible();
  await page.getByRole("button", { name: "Project filter combobox · Excluded" }).click();
  await page.getByRole("switch", { name: "Allow Geo to read" }).click();
  await page.keyboard.press("Escape");
  await page.getByLabel("Search elements").fill("Invite member");
  await page.getByRole("button", { name: "🧑🏽‍💻 Invite member button · Excluded" }).click();
  await page.getByRole("switch", { name: "Allow Geo to read" }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Page actions" }).click();
  await page.getByRole("menuitem", { name: "Save draft" }).click();
  await expect(page.getByText("Draft saved.")).toBeVisible();
  await page.getByRole("button", { name: "Enable interface for Geo" }).click();
  await expect(page.getByText("Geo can use this page’s approved interface.")).toBeVisible();
  const approvedPage = await request.get(`${admin}/knowledge/interface/pages/${pageId}`, { headers });
  expect((await approvedPage.json()).page.active.elements).toEqual(expect.arrayContaining([
    expect.objectContaining({ label: "Project filter", description: "Opens the project filter options.", descriptionEdited: true, readable: true }),
    expect.objectContaining({ label: "🧑🏽‍💻 Invite member", description: inviteDescription, readable: true,
      semantic: expect.objectContaining({ goals: expect.arrayContaining(["Collaborate with a colleague"]) }) }),
  ]));
  await page.getByRole("navigation", { name: "Interface page sections" }).getByRole("button", { name: "Settings" }).click();
  await page.goBack();
  await expect(page.getByRole("navigation", { name: "Interface page sections" }).getByRole("button", { name: "Elements" })).toHaveAttribute("aria-current", "page");
  await page.goForward();
  await expect(page.getByRole("navigation", { name: "Interface page sections" }).getByRole("button", { name: "Settings" })).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: "Interface pages", exact: true }).click();
  const screenToggle = page.getByRole("switch", { name: "Offer live screen access for Project interface" });
  await screenToggle.click();
  await expect(screenToggle).toBeChecked();
  await expect.poll(async () => (await (await request.get(`${admin}/knowledge/interface/pages/${pageId}`, { headers })).json()).page.active.liveEnabled).toBe(true);

  const widget = await request.post(admin + "/experiences", { headers, data: { kind: "widget", widgetType: "geo_agent", name: "Geo", builderMode: "geo_agent" } });
  expect(widget.status(), await widget.text()).toBe(201);
  const created = await widget.json();
  const publish = await request.post(`${admin}/experiences/${created.id}/publish`, { headers, data: {
    draftVersionId: created.draftVersion.id, revision: created.draftVersion.revision,
  } });
  expect(publish.status(), await publish.text()).toBe(200);

  const visitor = await context.newPage();
  const network: { path: string; body: string | null }[] = [];
  const readerRequests: string[] = [];
  visitor.on("request", req => {
    if (/\/dist\/(reader-|sdk-interface)/.test(req.url())) readerRequests.push(req.url());
    if (req.url().includes("/screen-access") || req.postData()?.includes('"screen"')) network.push({ path: req.url(), body: req.postData() });
  });
  await visitor.goto(siteOrigin + "/interface-fixture/customer-27341?site=" + site.siteId + "&nodes=10000&email=fixture-private#fixture-secret");
  await visitor.getByRole("button", { name: "Chat with Geo Agent" }).click();
  const screenOn = visitor.getByRole("button", { name: "Turn off screen access" });
  const eye = visitor.getByRole("button", { name: "Turn on screen access" });
  await expect(eye).toBeEnabled();
  await expect(screenOn).toHaveCount(0);
  const messages = visitor.getByRole("log", { name: "Chat messages" });
  const composer = visitor.getByRole("textbox", { name: "Your message" });
  const ask = async (text: string) => { await composer.fill(text); await composer.press("Enter"); };
  await ask("Is the project filter open?");
  await expect(messages.getByText(/can’t verify its current state/)).toBeVisible();
  expect(readerRequests).toHaveLength(0);
  await eye.click();
  await visitor.getByRole("button", { name: "Allow for this website" }).click();
  await expect(visitor.getByRole("button", { name: "Turn off screen access" })).toHaveAttribute("aria-pressed", "true");
  expect(readerRequests).toHaveLength(0);
  await visitor.locator("#filter").click();
  await expect(visitor.locator("#filter")).toHaveAttribute("aria-expanded", "true");
  const screenBody = visitor.waitForRequest(req => !!req.postData()?.includes('"screen"'));
  const started = Date.now();
  await ask("Is the project filter open?");
  const sent = (await screenBody).postDataJSON().screen;
  await expect(messages.getByText("“Project filter” appears open.")).toBeVisible();
  expect(sent).toMatchObject({ page: "/interface-fixture/:projectId", elements: [{ expanded: true }] });
  expect(readerRequests).toHaveLength(1);
  expect(network.filter(item => item.path.includes("/ticket"))).toHaveLength(1);
  const serialized = JSON.stringify(network);
  for (const secret of ["customer-27341", "fixture-private", "fixture-customer", "fixture-secret", "Project filter", "archived"]) expect(serialized).not.toContain(secret);
  const captureMs = await visitor.evaluate(() => performance.getEntriesByName("movcues:interface:capture").at(-1)?.duration);
  expect(captureMs).toBeLessThan(100);
  console.info("Interface browser measurement", { snapshotBytes: JSON.stringify(sent).length, captureMs, questionToAnswerMs: Date.now() - started, captureModules: readerRequests.length });
  await visitor.getByRole("button", { name: "Turn off screen access" }).press("Enter");
  await ask("Is the project filter open?");
  await expect(messages.getByText(/can’t verify its current state/)).toHaveCount(2);
  expect(network.filter(item => item.path.includes("/ticket"))).toHaveLength(1);
  const locationResponse = visitor.waitForResponse(response => response.url().includes("/messages?") && response.request().method() === "POST");
  await ask("Wheres the project filter");
  const frames = (await (await locationResponse).text()).trim().split("\n").map(line => JSON.parse(line));
  expect(frames.at(-1).result.actions).toEqual([expect.objectContaining({ type: "highlight_element", label: "Show me where" })]);
  const highlight = visitor.getByRole("button", { name: "Show me where" });
  await expect(highlight).toBeVisible();
  await highlight.click();
  await expect(visitor.locator("[data-movcues-target-highlight]")).toHaveCount(0);
  await visitor.getByRole("button", { name: "Allow for this website" }).click();
  await expect(visitor.locator("[data-movcues-target-highlight]")).toBeAttached();
  await expect(visitor.locator("#filter")).toHaveAttribute("aria-expanded", "true");
  await expect(visitor.locator(".card.cursor[data-movcues-guidance-instruction]")).toContainText("Project filter");
  await visitor.getByRole("button", { name: "Dismiss guidance" }).click();
  await expect(visitor.locator("[data-movcues-target-highlight]")).toHaveCount(0);
  await highlight.click();
  await expect(visitor.locator("[data-movcues-target-highlight]")).toBeAttached();
  await visitor.evaluate(() => history.pushState(null, "", "/interface-fixture/another"));
  await expect(visitor.locator("[data-movcues-target-highlight]")).toHaveCount(0);
  expect(network.filter(item => item.path.includes("/ticket"))).toHaveLength(1);
  const pages = `${admin}/knowledge/interface/pages`;
  const navigationLink = (label: string, destination?: string, selectors: string[] = []) =>
    ({ id: crypto.randomUUID(), label, role: "link", category: "Navigation", readable: true, destination, selectors, description: "" });
  async function approvePage(name: string, route: string, elements: object[]) {
    const registered = await request.post(pages, { headers, data: { name, route, url: siteOrigin + route } });
    expect(registered.status(), await registered.text()).toBe(201);
    const { page: { id } } = await registered.json();
    const { page: { draft, version } } = await (await request.get(`${pages}/${id}`, { headers })).json();
    const updated = await request.patch(`${pages}/${id}`, { headers, data: { version, draft: { ...draft, elements } } });
    expect(updated.status(), await updated.text()).toBe(200);
    const approved = await request.post(`${pages}/${id}/approve`, { headers, data: { version: version + 1 } });
    expect(approved.status(), await approved.text()).toBe(200);
  }
  await approvePage("Billing", "/interface-billing", [navigationLink("Manage subscription")]);
  await approvePage("Settings", "/interface-settings", [navigationLink("Billing", "/interface-billing")]);
  const { page: project } = await (await request.get(`${pages}/${pageId}`, { headers })).json();
  const control = (label: string, parentLabel?: string, selector?: string) => ({
    id: crypto.randomUUID(), label, parentLabel, role: parentLabel ? "button" : "navigation", category: parentLabel ? "Controls" : "Navigation", readable: true,
    selectors: selector ? [selector] : [], description: "",
  });
  const authorizeLink = await request.patch(`${pages}/${pageId}`, { headers, data: { version: project.version, draft: {
    ...project.draft, elements: [...project.draft.elements, control("Smart onboarding"), control("Advanced onboarding"),
      control("Assign variant", "Smart onboarding", '[data-testid="smart-assign"]'),
      control("Assign variant", "Advanced onboarding", '[data-testid="advanced-assign"]'), navigationLink("Workspace settings", "/interface-settings", ['[data-testid="workspace-settings"]'])],
  } } });
  expect(authorizeLink.status(), await authorizeLink.text()).toBe(200);
  const approveLinks = await request.post(`${pages}/${pageId}/approve`, { headers, data: { version: project.version + 1 } });
  expect(approveLinks.status(), await approveLinks.text()).toBe(200);
  await visitor.goto(siteOrigin + "/interface-fixture/example?site=" + site.siteId);
  await visitor.getByRole("button", { name: "Chat with Geo Agent" }).click();
  await expect(screenOn).toHaveAttribute("aria-pressed", "true");
  const childResponse = visitor.waitForResponse(response => response.url().includes("/messages?") && response.request().method() === "POST");
  await ask("Where is Assign variant inside Smart onboarding?");
  const childFrames = (await (await childResponse).text()).trim().split("\n").map(line => JSON.parse(line));
  expect(childFrames.at(-1).result).toMatchObject({ message: expect.stringContaining("“Assign variant” under “Smart onboarding”"),
    actions: [expect.objectContaining({ type: "highlight_element" })] });
  const grant = visitor.waitForResponse(response => response.url().includes("/highlight?"));
  await highlight.last().click();
  expect((await (await grant).json()).target).toMatchObject({ label: "Assign variant", parentLabel: "Smart onboarding",
    selectors: ['[data-testid="smart-assign"]'] });
  await expect(visitor.locator("[data-movcues-guidance-instruction]")).toContainText("Assign variant");
  await visitor.getByRole("button", { name: "Dismiss guidance" }).click();
  await ask("Where can I manage my subscription?");
  await expect(messages.getByText(/select “Workspace settings” to open Settings/)).toBeVisible();
  const before = Date.now();
  await visitor.getByRole("button", { name: "Guide me through this" }).click();
  await expect(visitor.locator("[data-movcues-target-highlight]")).toBeAttached();
  console.info("Navigation highlight end-to-end latency", Date.now() - before);
  await expect(visitor).toHaveURL(/\/interface-fixture\/example/);
  await visitor.getByRole("link", { name: "Workspace settings" }).click();
  await expect(visitor).toHaveURL(/\/interface-settings$/);
  await expect(visitor.locator("[data-movcues-target-highlight]")).toHaveCount(0);
  await visitor.close();
  await context.unrouteAll({ behavior: "ignoreErrors" });
});
