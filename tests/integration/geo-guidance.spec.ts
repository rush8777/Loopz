import { expect, test, type APIRequestContext } from "@playwright/test";

const api = "http://127.0.0.1:4310";
const host = "http://127.0.0.1:4179";
const metadata = { name: "Create an invoice", description: "Create and save a customer invoice in Billing.",
  intentExamples: ["I need to bill a customer"], keywords: ["billing", "invoice"] };

test.skip(process.env.GEO_AGENT_INTEGRATION !== "true", "Requires the isolated Geo Agent worker");

async function fixture(request: APIRequestContext, missingTarget = false, homeOnly = false, continueOnFirst = false) {
  const account = await (await request.post(api + "/auth/signup", { data: {
    email: `guidance-${Date.now()}@example.test`, password: "correct-horse-battery-staple",
  } })).json();
  const headers = { authorization: `Bearer ${account.accessToken}` };
  const onboarding = await request.post(api + "/auth/onboarding", { headers, data: { workspaceName: "Invoice QA", siteName: "Invoice app", domain: host } });
  expect(onboarding.status(), await onboarding.text()).toBe(201);
  const { organization, site } = await onboarding.json();
  const root = `${api}/orgs/${organization.id}/sites/${site.id}`;

  const publish = async (id: string, skill = false) => {
    const { draftVersion } = await (await request.get(`${root}/experiences/${id}`, { headers })).json();
    const response = await request.post(`${root}/experiences/${id}/publish`, { headers, data: {
      draftVersionId: draftVersion.id, revision: draftVersion.revision,
      ...(skill ? { skill: { enabled: true, metadata } } : {}),
    } });
    expect(response.status(), await response.text()).toBe(200);
  };
  const creation = await request.post(root + "/experiences", { headers, data: {
    kind: "guide", guidePattern: "anchored_card", builderMode: "grapesjs", name: "Invoice walkthrough",
    buildUrl: host + "/guidance/invoices", useBuildPageAsTarget: true, template: "blank",
  } });
  expect(creation.status(), await creation.text()).toBe(201);
  const { id: guideId, draftVersion: { definition, revision } } = await creation.json();
  const steps = [
    { id: "open", selector: "#new-invoice", pagePath: "/guidance/invoices", heading: "Open a new invoice", advance: { type: continueOnFirst ? "button" : "element_click" } },
    { id: "details", selector: "#details", pagePath: "/guidance/new-invoice", heading: "Open invoice details", advance: { type: "element_click" } },
    { id: "save", selector: "#save-invoice", pagePath: "/guidance/new-invoice#/details", heading: "Enter a customer and save", advance: { type: "custom_event", eventName: "test_invoice_saved" } },
  ];
  const changed = await request.patch(`${root}/experiences/${guideId}`, { headers, data: { revision, definition: {
    ...definition,
    steps: steps.map(step => ({
      id: step.id, pattern: "anchored_card", content: { heading: step.heading, body: step.heading }, behavior: { dismissible: true },
      target: { primarySelector: missingTarget && step.id === "open" ? "#absent" : step.selector, fallbackSelectors: [], reliability: "reliable",
        targetContext: { pagePath: step.pagePath, match: "path" } },
      advance: step.advance, ...(missingTarget ? { presentation: { missingTarget: { action: "wait", timeoutMs: 200 } } } : {}),
    })),
    targeting: { ...definition.targeting, trigger: { type: "manual" } },
  } } });
  expect(changed.status(), await changed.text()).toBe(200);
  await publish(guideId, true);
  let skillId = "";
  await expect.poll(async () => {
    const data = await (await request.get(root + "/agent-skills", { headers })).json();
    skillId = data.skills[0]?.id;
    return data.skills[0]?.status;
  }, { timeout: 15_000 }).toBe("ready");
  const widget = await (await request.post(root + "/experiences", { headers, data: {
    name: "Invoice assistant", kind: "widget", widgetType: "geo_agent", builderMode: "geo_agent",
  } })).json();
  const config = widget.draftVersion.definition;
  config.geoAgent.skillIds = [skillId];
  if (homeOnly) config.targeting.pageRules = [{ id: "home", kind: "include", operator: "starts_with", value: "/guidance/home" }];
  config.geoAgent.guidance = { enabled: true, collapseOnStart: true, reopenOnEnd: true };
  const saved = await request.patch(`${root}/experiences/${widget.id}`, { headers, data: { definition: config, revision: widget.draftVersion.revision } });
  expect(saved.status(), await saved.text()).toBe(200);
  await publish(widget.id);
  return { guideId, widget, root, headers, url: `${host}/guidance/home?site=${site.siteId}` };
}

test("asks for consent, resumes the published guide across navigation, and records walkthrough completion", async ({ page, request }) => {
  const data = await fixture(request);
  const moduleRequests: string[] = [];
  page.on("request", request => { if (/\/dist\/(widget-|sdk-geo-agent)/.test(request.url())) moduleRequests.push(request.url()); });
  await page.goto(data.url);
  const launcher = page.getByRole("button", { name: "Explore with Geo Agent" });
  await launcher.click();
  const chat = page.getByRole("dialog", { name: "Geo Agent" });
  const composer = chat.getByRole("textbox", { name: "Your message" });
  const ask = async () => { await composer.fill("I need to bill a customer"); await composer.press("Enter"); };
  await ask();
  await expect(chat.getByRole("button", { name: "Guide me", exact: true })).toBeVisible();
  const start = Date.now();
  await chat.getByRole("button", { name: "Guide me", exact: true }).click();
  await expect(page).toHaveURL(/\/guidance\/home/);
  await expect(page.locator("[data-movcues-experience]")).toHaveCount(0);
  await page.getByRole("region", { name: "Geo guidance dock" }).getByRole("button", { name: "Go to start page" }).click();
  await expect(page).toHaveURL(/\/guidance\/invoices$/);
  const guide = page.locator(`[data-movcues-experience="${data.guideId}"]`);
  await expect(guide.getByText("Open a new invoice", { exact: true }).first()).toBeVisible();
  console.log(`Mock launch with explicit entry navigation: ${Date.now() - start} ms`);
  await page.getByRole("link", { name: "New invoice", exact: true }).click();
  await expect(page).toHaveURL(/\/guidance\/new-invoice$/);
  await expect(guide.getByText("Open invoice details", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Invoice details", exact: true }).click();
  await expect(page).toHaveURL(/#\/details$/);
  await expect(guide.getByText("Enter a customer and save", { exact: true }).first()).toBeVisible();
  const customer = page.getByLabel("Customer");
  await expect(customer).toHaveValue("");
  expect(await page.evaluate(() => sessionStorage.getItem("test-invoice-saved"))).toBeNull();
  await page.reload();
  await expect(guide.getByText("Enter a customer and save", { exact: true }).first()).toBeVisible();
  await expect(chat).toBeHidden();
  await expect(launcher).toBeHidden();
  await expect(page.getByRole("region", { name: "Geo guidance dock" })).toContainText("Step 3 of 3");
  await customer.fill("QA customer");
  await page.getByRole("button", { name: "Save invoice", exact: true }).click();
  await expect(page.getByText("Invoice saved by the host app")).toBeVisible();
  await expect(page.getByRole("region", { name: "Geo guidance dock" })).toContainText("Your walkthrough is complete.");
  await expect(chat).toBeHidden();
  await expect(guide).toHaveCount(0);
  expect(moduleRequests.length).toBeGreaterThan(0);
  const metrics = await (await request.get(`${data.root}/experiences/${data.widget.id}/geo-agent/metrics`, { headers: data.headers })).json();
  expect(metrics.guidance).toMatchObject({ accepted: 1, started: 1, completed: 1 });
});

test("leaves a seen Continue step when the next authored page is reached", async ({ page, request }) => {
  const data = await fixture(request, false, false, true);
  await page.goto(data.url);
  await page.getByRole("button", { name: "Explore with Geo Agent" }).click();
  const chat = page.getByRole("dialog", { name: "Geo Agent" });
  await chat.getByRole("textbox", { name: "Your message" }).fill("I need to bill a customer");
  await chat.getByRole("textbox", { name: "Your message" }).press("Enter");
  await chat.getByRole("button", { name: "Guide me", exact: true }).click();
  await page.getByRole("region", { name: "Geo guidance dock" }).getByRole("button", { name: "Go to start page" }).click();
  const guide = page.locator(`[data-movcues-experience="${data.guideId}"]`);
  await expect(guide.getByText("Open a new invoice", { exact: true }).first()).toBeVisible();
  await page.reload();
  await expect(guide.getByText("Open a new invoice", { exact: true }).first()).toBeVisible();
  await page.getByRole("link", { name: "New invoice", exact: true }).click();
  await expect(guide.getByText("Open invoice details", { exact: true }).first()).toBeVisible();
  await expect(guide.getByText("Open a new invoice", { exact: true })).toHaveCount(0);
  await expect(chat).toBeHidden();
});

test("reports a missing target and lets visitors cancel accepted navigation", async ({ page, request }) => {
  const data = await fixture(request, true);
  await page.goto(data.url);
  await page.getByRole("button", { name: "Explore with Geo Agent" }).click();
  const chat = page.getByRole("dialog", { name: "Geo Agent" });
  const composer = chat.getByRole("textbox", { name: "Your message" });
  const ask = async () => {
    await composer.fill("I need to bill a customer");
    await composer.press("Enter");
    await chat.getByRole("button", { name: "Guide me", exact: true }).last().click();
  };
  await ask();
  await page.getByRole("region", { name: "Geo guidance dock" }).getByRole("button", { name: "Cancel walkthrough", exact: true }).click();
  const dock = page.getByRole("region", { name: "Geo guidance dock" });
  await expect(dock).toContainText("The walkthrough was cancelled.");
  await expect(page).toHaveURL(/\/guidance\/home/);
  await dock.getByRole("button", { name: "Dismiss", exact: true }).click();
  await page.getByRole("button", { name: "Explore with Geo Agent" }).click();
  await ask();
  await page.getByRole("region", { name: "Geo guidance dock" }).getByRole("button", { name: "Go to start page" }).click();
  await expect(page).toHaveURL(/\/guidance\/invoices$/);
  await expect(dock).toContainText("I couldn’t find the next element.");
  await expect(chat).toBeHidden();
  await expect.poll(async () => (await (await request.get(`${data.root}/experiences/${data.widget.id}/geo-agent/metrics`,
    { headers: data.headers })).json()).guidance).toMatchObject({ accepted: 2, cancelled: 1, failed: 1, missingTargets: 1 });
});

test("revalidates a guide when the chat launcher is absent on the entry page", async ({ page, request }) => {
  const data = await fixture(request, false, true);
  await page.clock.install();
  await page.goto(data.url);
  await page.getByRole("button", { name: "Explore with Geo Agent" }).click();
  const chat = page.getByRole("dialog", { name: "Geo Agent" });
  const composer = chat.getByRole("textbox", { name: "Your message" });
  await composer.fill("I need to bill a customer");
  await composer.press("Enter");
  await chat.getByRole("button", { name: "Guide me", exact: true }).click();
  await page.getByRole("region", { name: "Geo guidance dock" }).getByRole("button", { name: "Go to start page" }).click();
  await expect(page).toHaveURL(/\/guidance\/invoices$/);
  const guide = page.locator(`[data-movcues-experience="${data.guideId}"]`);
  await expect(guide.getByText("Open a new invoice", { exact: true }).first()).toBeVisible();
  await expect(page.locator("[data-movcues-geo-agent]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Cancel walkthrough" })).toBeVisible();
  const paused = await request.post(`${data.root}/experiences/${data.widget.id}/pause`, { headers: data.headers });
  expect(paused.status()).toBe(200);
  await page.clock.fastForward(61_000);
  await expect(guide).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Cancel walkthrough" })).toHaveCount(0);
});
