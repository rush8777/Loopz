import { expect, test, type Page } from "@playwright/test";

const api = "http://127.0.0.1:4310";
const host = "http://127.0.0.1:4179";
const canvas = (page: Page) => page.getByRole("region", { name: "Experience flow canvas" });
const geo = (page: Page) => page.getByRole("region", { name: "Geo experience designer" });
const title = "Launch your workspace";
const revisedTitle = "Your next workspace";

async function ask(page: Page, prompt: string) {
  await geo(page).getByLabel("Design request").fill(prompt);
  await geo(page).getByRole("button", { name: "Ask Geo" }).click();
}

async function checkAppearance(surface: ReturnType<Page["locator"]>, heading = title) {
  await expect(surface.locator('[data-movcues-content="heading"]').filter({ hasText: heading })).toHaveCSS("font-size", "34px");
  await expect(surface.locator('[data-movcues-content="heading"]').filter({ hasText: heading })).toHaveCSS("color", "rgb(83, 34, 129)");
  await expect(surface.locator('img[alt="Workspace illustration"]')).toBeVisible();
  // CSS is checked on the actual composed root, not its preview container.
  const rootCell = surface.locator(".movcues-widget > .movcues-cell");
  await expect(rootCell).toHaveCSS("background-color", "rgb(231, 211, 255)");
  await expect(rootCell).toHaveCSS("gap", "28px");
}

test("an approved Geo composition survives draft reload, Live Editor, publish, SDK reload and template reuse", async ({ page, request, context }) => {
  test.setTimeout(120_000);
  await context.route(url => url.hostname !== "127.0.0.1", route => route.abort());
  const email = `flow-ai-${Date.now()}@example.test`;
  const password = "correct-horse-battery-staple";
  const { accessToken } = await (await request.post(api + "/auth/signup", { data: { email, password } })).json();
  const headers = { authorization: `Bearer ${accessToken}` };
  const { organization, site } = await (await request.post(api + "/auth/onboarding", {
    headers, data: { workspaceName: "Contextual studio", siteName: "Studio", domain: host },
  })).json();
  await request.post(api + "/auth/onboarding/skip", { headers });
  const siteApi = `${api}/orgs/${organization.id}/sites/${site.id}`;
  const endpoint = `${siteApi}/experiences`;
  const buildUrl = `${host}/tests/integration/host.html?site=${site.siteId}`;
  const response = await request.post(endpoint, { headers, data: {
    kind: "widget", widgetType: "modal", builderMode: "onsite", buildUrl, template: "widget-welcome-modal",
    name: "Website welcome", useBuildPageAsTarget: false,
  } });
  expect(response.status(), await response.text()).toBe(201);
  const created = await response.json();
  const read = async () => (await (await request.get(`${endpoint}/${created.id}`, { headers })).json());
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/analytics$/);
  await page.goto(`/experiences/${created.id}/edit`);
  await expect(canvas(page).locator('.flow-preview[data-rendered="true"]')).toHaveCount(1, { timeout: 15000 });
  await canvas(page).locator(".flow-card").click();
  await page.getByRole("button", { name: "Focus design" }).click();
  await expect(geo(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "Back to flow" })).toBeVisible();
  await geo(page).getByRole("button", { name: "Hide Geo" }).click();
  await canvas(page).getByRole("button", { name: "Geo", exact: true }).click();
  await expect(page.getByRole("button", { name: "Back to flow" })).toBeVisible();

  await ask(page, "Make the typography and spacing stronger and add an image.");
  await geo(page).getByRole("button", { name: "Preview", exact: true }).click();
  const frame = canvas(page).frameLocator("iframe");
  await checkAppearance(frame.locator("[data-movcues-experience-root]"));
  expect((await read()).draftVersion.revision).toBe(1);
  await geo(page).getByRole("button", { name: "Show current" }).click();
  await expect(frame.locator('[data-movcues-content="heading"]').filter({ hasText: title })).toHaveCount(0);
  await geo(page).getByRole("button", { name: "Apply", exact: true }).click();
  await expect.poll(async () => (await read()).draftVersion.definition.content.heading).toBe(title);
  const persisted = (await read()).draftVersion.definition;
  expect(persisted.builder.projectData.movcues.onsiteDocument.root).toMatchObject({ gap: 28, style: { background: "#e7d3ff" } });
  expect(persisted.builder.css).toContain("#532281");

  await geo(page).getByRole("button", { name: "Undo Geo edit" }).click();
  await expect.poll(async () => (await read()).draftVersion.definition.content.heading).toBe(created.draftVersion.definition.content.heading);
  await geo(page).getByRole("button", { name: "Redo Geo edit" }).click();
  await expect.poll(async () => (await read()).draftVersion.definition.content.heading).toBe(title);
  await ask(page, "Second edit: rename this heading.");
  await geo(page).getByRole("button", { name: "Apply", exact: true }).click();
  await expect.poll(async () => (await read()).draftVersion.definition.content.heading).toBe(revisedTitle);

  await page.reload();
  await checkAppearance(canvas(page).frameLocator("iframe").locator("[data-movcues-experience-root]"), revisedTitle);
  const popup = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Open on-site builder" }).click();
  const liveEditor = await popup;
  await expect(liveEditor.locator("[data-editor-dock]")).toBeVisible();
  await checkAppearance(liveEditor.locator("[data-movcues-experience]"), revisedTitle);
  await liveEditor.close();

  await page.getByRole("button", { name: "Review & publish" }).click();
  const review = page.getByRole("dialog");
  await expect(review).toBeVisible();
  for (let index = 0; index < 5; index++) {
    if (index === 3) await review.getByRole("radio", { name: /Whenever they qualify/ }).check();
    await review.getByRole("button", { name: "Continue", exact: true }).click();
  }
  const acknowledgement = review.getByRole("checkbox", { name: /I intend to show/ });
  await acknowledgement.check();
  await review.getByRole("button", { name: "Publish now", exact: true }).click();
  await expect.poll(async () => (await read()).publishedVersion?.definition.content.heading).toBe(revisedTitle);
  const visitor = await context.newPage();
  const requests: string[] = [];
  visitor.on("request", request => requests.push(request.url()));
  const manifest = visitor.waitForResponse(response => response.url().includes("/public/sites/") && response.url().includes("/experiences?"));
  await visitor.goto(buildUrl);
  const delivery = await (await manifest).json();
  expect(delivery.experiences.find((item: { id: string }) => item.id === created.id)?.definition.builder.css).toContain("#532281");
  const rendered = visitor.locator("[data-movcues-experience]");
  await checkAppearance(rendered, revisedTitle);
  await visitor.reload();
  await checkAppearance(rendered, revisedTitle);
  await rendered.getByRole("button", { name: created.draftVersion.definition.content.primaryAction.label }).click();
  await expect(rendered).toHaveCount(0);
  expect(requests.some(url => /flow-ai|flow-authoring|sdk-editor/.test(url))).toBe(false);
  const published = (await read()).publishedVersion;

  // Set a template from the approved authoritative draft, then render the
  // persisted template through Theme Studio and instantiate fresh IDs.
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await canvas(page).locator(".flow-card").click();
  await canvas(page).getByRole("button", { name: "Save as template" }).click();
  const templateDialog = page.getByRole("dialog");
  await templateDialog.getByLabel("Template name").fill("Workspace welcome design");
  await templateDialog.getByRole("button", { name: "Save template", exact: true }).click();
  await templateDialog.getByRole("button", { name: "Set as default template" }).click();
  await expect(templateDialog.getByRole("status")).toHaveText("Default template set.");
  await templateDialog.getByRole("button", { name: "Done", exact: true }).click();
  await page.goto("/experiences/themes");
  const modalPreview = page.frameLocator('iframe[title="Modal runtime preview"]');
  const galleryModal = modalPreview.locator("[data-movcues-experience-root]");
  await expect(page.getByText("Workspace welcome design", { exact: true })).toBeVisible();
  await expect(page.getByText("Custom default", { exact: true })).toBeVisible();
  await checkAppearance(galleryModal, revisedTitle);
  await page.reload();
  await checkAppearance(galleryModal, revisedTitle);
  await page.getByRole("button", { name: "Edit brand" }).click();
  await page.getByRole("textbox", { name: "Background", exact: true }).fill("#eeeeee");
  await expect(galleryModal.locator(".movcues-widget")).toHaveCSS("background-color", "rgb(238, 238, 238)");
  await checkAppearance(galleryModal, revisedTitle);
  expect((await read()).publishedVersion).toEqual(published);

  const catalog = await (await request.get(`${siteApi}/experience-templates?kind=widget&widgetType=modal`, { headers })).json();
  const saved = catalog.templates.find((item: { defaultComponent?: string }) => item.defaultComponent === "modal");
  const fresh = await request.post(endpoint, { headers, data: {
    kind: "widget", widgetType: "modal", builderMode: "onsite", buildUrl, name: "Template based welcome", template: saved.id,
  } });
  expect(fresh.status(), await fresh.text()).toBe(201);
  const next = (await fresh.json()).draftVersion.definition;
  expect(next.content.heading).toBe(revisedTitle);
  const newCells = next.builder.projectData.movcues.onsiteDocument;
  const originalCells = published.definition.builder.projectData.movcues.onsiteDocument;
  expect(newCells.root.id).not.toBe(originalCells.root.id);
  expect(newCells.root).toMatchObject({ gap: 28, style: { background: "#e7d3ff" } });
  expect(Object.keys(next.builder.projectData.movcues.actionBindings)[0]).not.toBe(Object.keys(published.definition.builder.projectData.movcues.actionBindings)[0]);

  const queuedGuide = await request.post(endpoint, { headers, data: {
    kind: "guide", builderMode: "onsite", buildUrl, template: "guide-product-tour", name: "Contextual tour",
  } });
  expect(queuedGuide.status(), await queuedGuide.text()).toBe(201);
  const guide = await queuedGuide.json();
  const readGuide = async () => (await (await request.get(`${endpoint}/${guide.id}`, { headers })).json()).draftVersion;
  await page.goto(`/experiences/${guide.id}/edit`);
  const cards = canvas(page).locator(".flow-card");
  await cards.nth(1).click();
  await canvas(page).getByRole("button", { name: "Geo", exact: true }).click();
  await expect(geo(page).getByLabel("Editing scope")).toHaveValue("selection");
  await ask(page, "Invalid design");
  await expect(geo(page).getByRole("alert")).toContainText("did not pass the editor checks");
  await ask(page, "Provider failure");
  await expect(geo(page).getByRole("alert")).toContainText("Scripted provider failure");
  await ask(page, "Rewrite just this step");
  await geo(page).getByRole("button", { name: "Apply", exact: true }).click();
  await expect.poll(async () => (await readGuide()).definition.steps[1].content.heading).toBe(title);
  const selected = (await readGuide()).definition.steps;
  expect(selected[0]).toEqual(guide.draftVersion.definition.steps[0]);
  expect(selected[2]).toEqual(guide.draftVersion.definition.steps[2]);
  expect(selected.map((step: { id: string }) => step.id)).toEqual(guide.draftVersion.definition.steps.map((step: { id: string }) => step.id));
  const stale = await request.patch(`${endpoint}/${guide.id}`, { headers, data: {
    revision: guide.draftVersion.revision, composition: guide.draftVersion.definition,
  } });
  expect(stale.status(), await stale.text()).toBe(409);

  await ask(page, "Try another design");
  await expect(geo(page).getByRole("button", { name: "Apply", exact: true })).toBeVisible();
  await cards.nth(2).click();
  await expect(geo(page).getByText("The draft or selection changed. Ask Geo again.")).toBeVisible();
  await expect(geo(page).getByRole("button", { name: "Apply", exact: true })).toHaveCount(0);
  await geo(page).getByLabel("Editing scope").selectOption("flow");
  await ask(page, "Make all steps consistent");
  await geo(page).getByRole("button", { name: "Apply", exact: true }).click();
  await expect.poll(async () => (await readGuide()).definition.steps[0].content.heading).toBe("Flow design 1");
  const fullFlow = (await readGuide()).definition.steps;
  expect(fullFlow.map((step: { id: string; advance: unknown }) => ({ id: step.id, advance: step.advance })))
    .toEqual(selected.map((step: { id: string; advance: unknown }) => ({ id: step.id, advance: step.advance })));
  await expect(canvas(page).locator(".react-flow__edge")).toHaveCount(5);
});
