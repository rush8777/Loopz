import { expect, test } from "@playwright/test";

const api = "http://127.0.0.1:4310";
const host = "http://127.0.0.1:4179";

test.skip(process.env.GEO_AGENT_INTEGRATION !== "true", "Enable the isolated Geo Agent provider and Knowledge worker for this workflow");

test("indexes knowledge, configures and publishes Geo Agent, and chats on the customer site", async ({ page, context, request }) => {
  test.setTimeout(120_000);
  await context.route(url => url.hostname !== "127.0.0.1", route => route.abort());
  const email = `geo-agent-${Date.now()}@example.test`;
  const password = "correct-horse-battery-staple";
  const account = await (await request.post(`${api}/auth/signup`, { data: { email, password } })).json();
  const headers = { authorization: `Bearer ${account.accessToken}` };
  const setup = await request.post(`${api}/auth/onboarding`, { headers, data: { workspaceName: "Geo Agent QA", siteName: "Test host", domain: host } });
  expect(setup.status()).toBe(201);
  const { organization, site } = await setup.json();
  await request.post(`${api}/auth/onboarding/skip`, { headers });
  const launch = `${host}/integration/start?site=${site.siteId}`;
  const visitor = await context.newPage();
  const lazyRequests: string[] = [];
  visitor.on("request", request => {
    if (/\/dist\/(widget-|sdk-geo-agent)/.test(request.url())) lazyRequests.push(request.url());
  });
  await visitor.goto(launch);
  await expect(visitor.locator("#nav-feature")).toBeVisible();
  await expect(visitor.locator("[data-movcues-geo-agent]")).toHaveCount(0);
  expect(lazyRequests).toEqual([]);

  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/analytics$/);
  await page.goto("/knowledge");
  await page.getByRole("button", { name: "Add source" }).click();
  const source = page.getByRole("dialog", { name: "Add knowledge source" });
  await source.getByLabel("Source type").selectOption("manual");
  await source.getByLabel("Name", { exact: true }).fill("Invoice help");
  await source.getByLabel("Article title").fill("Creating invoices");
  await source.getByLabel("Content", { exact: true }).fill("Open Billing and choose New invoice. Fill out the invoice details.");
  await source.getByLabel("Source reference (optional)").fill("https://docs.example.com/invoices");
  await source.getByLabel("Access").selectOption("public");
  await source.getByRole("button", { name: "Add source" }).click();
  await expect(page.getByText("Ready", { exact: true })).toBeVisible({ timeout: 15_000 });

  await page.goto("/experiences/geo-agents");
  await page.getByLabel("Agent name", { exact: true }).fill("Billing assistant");
  const creation = page.waitForResponse(response => response.url().endsWith(`/sites/${site.id}/experiences`) && response.request().method() === "POST");
  await page.getByRole("button", { name: "Set up Geo Agent" }).click();
  const created = await creation;
  expect(created.status()).toBe(201);
  const { id } = await created.json();
  const cursorApi = `${api}/orgs/${organization.id}/sites/${site.id}/experiences`;
  const cursor = await request.post(cursorApi, { headers, data: {
    kind: "widget", widgetType: "cursor_follow", builderMode: "grapesjs", buildUrl: launch, name: "Branded cursor",
  } });
  expect(cursor.status(), await cursor.text()).toBe(201);
  const cursorWidget = await cursor.json();
  const { definition, revision, id: draftVersionId } = cursorWidget.draftVersion;
  definition.targeting.trigger = { type: "manual" };
  definition.builder = { version: 1, projectData: {},
    html: '<section class="movcues-widget branded-cursor"><h2 data-movcues-content="heading">Original title</h2><p data-movcues-content="body">Original body</p></section>',
    css: ".movcues-widget.branded-cursor{background:#442266;border-radius:15px;padding:14px;color:white}",
  };
  const savedCursor = await request.patch(`${cursorApi}/${cursorWidget.id}`, { headers, data: { definition, revision } });
  expect(savedCursor.status(), await savedCursor.text()).toBe(200);
  const publishedCursor = await request.post(`${cursorApi}/${cursorWidget.id}/publish`, { headers, data: {
    draftVersionId, revision: (await savedCursor.json()).draftVersion.revision,
  } });
  expect(publishedCursor.status(), await publishedCursor.text()).toBe(200);

  await expect(page).toHaveURL(/\/experiences\/geo-agents$/);
  await expect(page.getByRole("heading", { name: "Billing assistant" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Set up Geo Agent" })).toHaveCount(0);
  const navigateAgent = async (name: string) => {
    await page.getByRole("navigation", { name: "Agent navigation" }).getByRole("link", { name, exact: true }).click();
  };
  await navigateAgent("Settings");
  await page.getByRole("textbox", { name: "Assistant name" }).fill("Invoice assistant");
  await navigateAgent("Knowledge");
  await expect(page.getByRole("heading", { name: "Knowledge", exact: true })).toBeVisible();
  await page.getByRole("switch", { name: /Invoice help/ }).click();
  await navigateAgent("Overview");
  await page.getByRole("textbox", { name: "Preview question" }).fill("How do I create an invoice?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByText("Open Billing and choose New invoice.")).toBeVisible();
  await navigateAgent("Settings");
  await page.getByRole("button", { name: "Guidance" }).click();
  const guidance = page.getByLabel("Presentation style");
  await expect(guidance).toHaveValue("cursor_follow");
  const preview = page.frameLocator('iframe[title="Guidance preview"]');
  const instruction = preview.locator("[data-movcues-guidance-instruction]");
  await expect(instruction).toContainText("Invoice assistant");
  await page.getByLabel("Cursor Follower design").selectOption({ label: "Branded cursor" });
  await expect(instruction.locator(".branded-cursor")).toHaveCSS("background-color", "rgb(68, 34, 102)");
  await expect(instruction).not.toContainText("Original body");
  await guidance.selectOption("anchored");
  await page.getByRole("switch", { name: "Enable backdrop" }).click();
  await expect(preview.locator("[data-movcues-target-backdrop]")).toHaveCount(4);
  await guidance.selectOption("cursor_follow");
  await page.getByLabel("Preview device").selectOption("mobile");
  await expect(instruction).toContainText("Select Create project");
  await page.getByRole("button", { name: "Launcher", exact: true }).click();
  await page.getByLabel("Product page").selectOption("custom");
  await page.getByLabel("Page rule 1 path").fill("/integration");
  await page.getByRole("button", { name: "Review & publish" }).click();
  await page.getByRole("button", { name: "Publish now" }).click();
  await expect(page.getByText("Geo Agent published.")).toBeVisible();
  await navigateAgent("Activity");
  await expect(page.getByRole("heading", { name: "Agent usage" })).toBeVisible();
  await navigateAgent("Overview");

  await visitor.reload();
  const launcher = visitor.getByRole("button", { name: "Chat with Invoice assistant" });
  await expect(launcher).toBeVisible();
  expect(lazyRequests).toHaveLength(1);
  await visitor.setViewportSize({ width: 320, height: 650 });
  await launcher.click();
  const panel = visitor.getByRole("dialog", { name: "Invoice assistant" });
  const composer = panel.getByRole("textbox", { name: "Your message" });
  await expect(composer).toBeFocused();
  const box = await panel.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(320);
  await composer.fill("How do I create an invoice?");
  await expect(panel.getByRole("button", { name: "Send", exact: true })).toBeEnabled();
  await composer.press("Enter");
  await expect(panel.getByText("Open Billing and choose New invoice.", { exact: true }).first()).toBeVisible();
  await expect(panel.getByRole("link", { name: "Creating invoices" })).toHaveAttribute("href", "https://docs.example.com/invoices");
  await panel.getByRole("button", { name: "Helpful", exact: true }).click();
  await expect(panel.getByRole("button", { name: "Helpful", exact: true })).toHaveAttribute("aria-pressed", "true");
  await composer.press("Escape");
  await expect(launcher).toBeFocused();

  await visitor.locator("#nav-feature").click();
  await expect(launcher).toBeVisible();
  expect(lazyRequests).toHaveLength(1);
  await visitor.reload();
  await launcher.click();
  await expect(panel.getByRole("link", { name: "Creating invoices" })).toBeVisible();
  await composer.fill("slow invoice question");
  await expect(panel.getByRole("button", { name: "Send", exact: true })).toBeEnabled();
  const started = visitor.waitForResponse(response => response.url().includes("/messages?") && response.request().method() === "POST");
  await composer.press("Enter");
  await started;
  await panel.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(panel.getByRole("button", { name: "Retry" })).toBeVisible();
  await panel.getByRole("button", { name: "New chat" }).click();
  await expect(panel.getByText("Hi! How can I help?")).toBeVisible();
  await expect(panel.getByRole("link", { name: "Creating invoices" })).toHaveCount(0);

  await visitor.evaluate(() => (window as any).analytics.reset());
  await expect(launcher).toBeVisible();
  await launcher.click();
  await expect(panel.getByText("Hi! How can I help?")).toBeVisible();
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(page.getByText("Geo Agent paused.")).toBeVisible();
  await visitor.evaluate(() => history.pushState({}, "", "/integration/start"));
  await expect(visitor.locator("[data-movcues-geo-agent]")).toHaveCount(0);
  const metrics = await request.get(`${api}/orgs/${organization.id}/sites/${site.id}/experiences/${id}/geo-agent/metrics`, { headers });
  expect(metrics.status()).toBe(200);
  const activity = await metrics.json();
  expect(activity).toMatchObject({ conversations: 1, responses: 1, helpful: 1, tokens: 160 });

  await page.getByRole("button", { name: "Select site" }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settings.getByRole("button", { name: "+ Add site" }).click();
  await settings.getByLabel("Site name").fill("Second host");
  await settings.getByLabel("Primary domain (optional)").fill("https://second.example.test");
  await settings.getByRole("button", { name: "Create site" }).click();
  await expect(settings.getByRole("button", { name: /Second host/, pressed: true })).toBeVisible();
  await settings.getByRole("button", { name: "Close settings" }).click();
  await expect(page.getByRole("button", { name: "Set up Geo Agent" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Billing assistant" })).toHaveCount(0);

  await page.getByRole("button", { name: "Select site" }).click();
  await settings.getByRole("button", { name: /Test host/ }).click();
  await settings.getByRole("button", { name: "Close settings" }).click();
  await expect(page.getByRole("heading", { name: "Billing assistant" })).toBeVisible();
  await navigateAgent("Settings");
  await expect(page.getByRole("textbox", { name: "Assistant name" })).toHaveValue("Invoice assistant");
  await expect(page.getByText("paused", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Guidance" }).click();
  await expect(page.getByLabel("Cursor Follower design")).toHaveValue((await publishedCursor.json()).publishedVersion.id);
  console.log(`Local mock provider: ${activity.averageFirstDeltaMs} ms to first delta, ${activity.tokens} model tokens for the completed answer`);
});
