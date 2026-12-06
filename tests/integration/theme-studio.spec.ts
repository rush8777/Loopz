import { closeDockPopup, openDockPopup } from "../fixtures/openDockPopup";
import { expect, test } from "@playwright/test";

const api = "http://127.0.0.1:4310";
const host = "http://127.0.0.1:4179";

test.beforeEach(async ({ context }) => {
  // Keep dashboard telemetry and any other external assets out of the fixture.
  await context.route(url => url.hostname !== "127.0.0.1", route => route.abort());
});

test("renders real SDK previews, edits a saved theme and preserves a published snapshot", async ({ context, page, request }) => {
  const email = `theme-studio-${Date.now()}@example.test`;
  const password = "correct-horse-battery-staple";
  const account = await (await request.post(`${api}/auth/signup`, { data: { email, password } })).json();
  const headers = { authorization: `Bearer ${account.accessToken}` };
  const setup = await (await request.post(`${api}/auth/onboarding`, { headers, data: { workspaceName: "Theme studio QA", siteName: "Theme site", domain: host } })).json();
  const base = `${api}/orgs/${setup.organization.id}/sites/${setup.site.id}`;
  await request.post(`${api}/auth/onboarding/skip`, { headers });

  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/analytics$/);
  await page.goto("/settings/themes");
  await expect(page).toHaveURL(/\/experiences\/themes$/);
  await expect(page.getByRole("heading", { name: "Theme Studio", exact: true })).toBeVisible();
  const modal = page.frameLocator('iframe[title="Modal runtime preview"]');
  const modalButton = modal.getByRole("button", { name: "Show me around" });
  const otherFormats = ["Anchored card", "Guide tooltip", "Survey", "Checklist", "Banner", "Slideout", "Toast", "Hotspot", "Cursor follower"];
  await expect(modalButton).toBeVisible();
  for (const format of otherFormats) {
    await expect(page.frameLocator(`iframe[title="${format} runtime preview"]`).locator(".movcues-widget").first()).toBeVisible();
  }
  const scopes: unknown[] = [];
  await page.route("**/theme-proposals", async route => {
    const draft = route.request().postDataJSON();
    if (route.request().method() === "OPTIONS") { await route.continue(); return; }
    scopes.push(draft.scope);
    const html = '<section class="movcues-widget editorial" data-movcues-widget-type="modal" data-movcues-document-version="1"><div class="copy">'
      + ["heading", "body", "primary", "secondary", "image"].map(slot => `<div data-movcues-content="${slot}"></div>`).join("") + "</div></section>";
    const css = ".movcues-widget .movcues-button--primary{background:#007788}.movcues-widget.editorial{background:linear-gradient(45deg,#dff1ea,#f7f2df);display:grid;gap:16px}";
    const tokens = draft.scope === "modal" ? { ...draft.tokens, presentations: { modal: { version: 1, html, css } } }
      : { ...draft.tokens, colors: { ...draft.tokens.colors, primary: "#007788" } };
    await route.fulfill({ json: { scope: draft.scope, revision: draft.revision, tokens, explanation: "Updated the design." } });
  });
  await page.getByRole("button", { name: "Modal", exact: true }).click();
  await expect(page.getByText("Editing · Modal", { exact: true })).toBeVisible();
  const surveyTile = page.getByRole("button", { name: "Survey", exact: true });
  await surveyTile.click({ modifiers: ["Shift"] });
  await expect(page.getByText("Editing · Modal, Survey", { exact: true })).toBeVisible();
  await surveyTile.click({ modifiers: ["Shift"] });
  await modal.getByRole("heading").click({ modifiers: ["Shift"] });
  await expect(page.getByText("Editing · Modal · Heading", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Clear selection" }).click();
  await page.getByRole("button", { name: "Modal", exact: true }).click();
  await page.getByLabel("Design request").fill("Make this modal editorial");
  await page.getByRole("button", { name: "Ask Geo", exact: true }).click();
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(modal.locator(".editorial .copy")).toBeVisible();
  await expect(modalButton).toHaveCSS("background-color", "rgb(0, 119, 136)");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(modal.locator(".editorial")).toHaveCount(0);
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(modal.locator(".editorial")).toBeVisible();
  await page.getByRole("button", { name: "Clear selection" }).click();
  await page.getByLabel("Design request").fill("Use teal across the theme");
  await page.getByRole("button", { name: "Ask Geo", exact: true }).click();
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  expect(scopes).toEqual(["modal", "theme"]);
  await page.getByLabel("Theme name").fill("Ocean");
  await page.getByRole("button", { name: "Save theme", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Theme saved" })).toBeVisible();
  await page.getByLabel("Theme actions").click();
  await page.getByRole("button", { name: "Set as default", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Site default set" })).toBeVisible();

  const created = await request.post(`${base}/experiences`, { headers, data: { kind: "widget", widgetType: "modal", builderMode: "onsite", name: "Published snapshot", buildUrl: `${host}/tests/integration/host.html?site=${setup.site.siteId}` } });
  expect(created.status(), await created.text()).toBe(201);
  const draft = await created.json();
  expect(draft.draftVersion.definition.design.theme.primary).toBe("#007788");
  expect(draft.draftVersion.definition.design.theme.siteTheme.presentations.modal.html).toContain("editorial");
  expect(draft.draftVersion.definition.builder.html).not.toContain("editorial");
  const published = await request.post(`${base}/experiences/${draft.id}/publish`, { headers, data: { draftVersionId: draft.draftVersion.id, revision: draft.draftVersion.revision } });
  expect(published.status(), await published.text()).toBe(200);
  const visitor = await context.newPage();
  await visitor.goto(`${host}/tests/integration/host.html?site=${setup.site.siteId}`);
  const live = visitor.locator("[data-movcues-experience-root] .editorial");
  await expect(live.getByRole("heading", { name: "A helpful message" })).toBeVisible();
  await live.getByRole("button", { name: "Got it" }).click();
  await expect(live).toHaveCount(0);
  await visitor.close();
  await page.goto(`/experiences/${draft.id}/edit`);
  await page.getByRole("button", { name: "Editor options" }).click();
  await page.getByRole("menuitem", { name: "Save as template" }).click();
  await page.getByLabel("Template name").fill("Ocean layout");
  await page.getByRole("button", { name: "Save template", exact: true }).click();
  await expect(page.getByText("Template saved to this site's library.")).toBeVisible();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  const ocean = draft.draftVersion.definition.design.theme.siteTheme;
  const otherTheme = await request.post(`${base}/style-presets`, { headers, data: {
    name: "Coral", tokens: { ...ocean, presentations: { modal: {
      ...ocean.presentations.modal,
      html: ocean.presentations.modal.html.replace("editorial", "coral"),
      css: ocean.presentations.modal.css.replaceAll("editorial", "coral").replace("#007788", "#aa3300"),
    } } },
  } });
  expect(otherTheme.status(), await otherTheme.text()).toBe(201);
  const session = await request.post(`${base}/experiences/${draft.id}/editor-sessions`, { headers });
  expect(session.status(), await session.text()).toBe(201);
  const editor = await context.newPage();
  await editor.goto((await session.json()).launchUrl);
  await openDockPopup(editor, "settings");
  const appearance = editor.getByRole("region", { name: "Appearance" });
  await expect(appearance.getByLabel("Theme", { exact: true })).toHaveValue("site");
  await expect(appearance.getByRole("link", { name: "Manage themes" })).toHaveAttribute("href", /\/experiences\/themes$/);
  const design = editor.locator("[data-movcues-experience] .editorial");
  await expect(design.getByRole("heading", { name: "A helpful message" })).toBeVisible();
  await expect(design.getByRole("button", { name: "Got it" })).toHaveCSS("background-color", "rgb(0, 119, 136)");
  await closeDockPopup(editor);
  await expect(editor.locator("[data-content-error]")).toHaveText("");
  await expect(editor.locator("[data-movcues-composition-toolbar]")).toHaveCount(1);
  const heading = design.getByRole("heading");
  await heading.dblclick();
  await expect(heading).toHaveAttribute("contenteditable", "true");
  await heading.press("ControlOrMeta+a");
  await heading.pressSequentially("Experience-specific heading");
  await expect(heading).toHaveText("Experience-specific heading");
  await heading.press("Escape");
  await expect(editor.locator("[data-content-error]")).toHaveText("");
  await expect.poll(async () => {
    const record = await (await request.get(`${base}/experiences/${draft.id}`, { headers })).json();
    return record.draftVersion.definition.content.heading;
  }).toBe("Experience-specific heading");
  const edited = await (await request.get(`${base}/experiences/${draft.id}`, { headers })).json();
  expect(edited.draftVersion.definition.builder.html).toContain("editorial");
  const binding = draft.draftVersion.definition.builder.projectData.movcues.actionBindings;
  const actionId = Object.keys(binding)[0];
  expect(edited.draftVersion.definition.builder.projectData.movcues.actionBindings).toEqual({ [actionId]: { type: binding[actionId].type } });
  expect(edited.publishedVersion.definition.content.heading).toBe("A helpful message");

  await editor.reload();
  await expect(design.getByRole("heading", { name: "Experience-specific heading" })).toBeVisible();
  await openDockPopup(editor, "settings");
  await appearance.getByLabel("Theme", { exact: true }).selectOption({ label: "Coral" });
  const coral = editor.locator("[data-movcues-experience] .coral");
  await expect(coral.getByRole("heading", { name: "Experience-specific heading" })).toBeVisible();
  await expect(coral.getByRole("button")).toHaveCSS("background-color", "rgb(170, 51, 0)");
  await expect(design).toHaveCount(0);
  await appearance.getByLabel("Theme", { exact: true }).selectOption({ label: "Midnight" });
  await expect(design).toHaveCount(0);
  await expect(editor.locator("[data-movcues-experience]").getByRole("heading", { name: "Experience-specific heading" })).toBeVisible();
  await expect(editor.locator("[data-movcues-experience]").getByRole("button", { name: "Got it" })).toHaveCSS("background-color", "rgb(245, 189, 104)");
  await appearance.getByLabel("Theme", { exact: true }).selectOption({ label: "Ocean" });
  await expect(design.getByRole("heading", { name: "Experience-specific heading" })).toBeVisible();
  await appearance.getByLabel("Theme", { exact: true }).selectOption("site");
  await closeDockPopup(editor);
  await heading.click();
  await openDockPopup(editor, "settings");
  await editor.getByText("Advanced text styles", { exact: true }).click();
  await editor.locator("[data-block-color]").fill("#3256aa");
  await editor.locator("[data-block-color]").dispatchEvent("change");
  await expect(heading).toHaveCSS("color", "rgb(50, 86, 170)");
  await expect.poll(async () => {
    const record = await (await request.get(`${base}/experiences/${draft.id}`, { headers })).json();
    return record.draftVersion.definition.builder.css;
  }).toContain("#3256aa");
  await editor.reload();
  await expect(heading).toHaveCSS("color", "rgb(50, 86, 170)");
  await expect(design.getByRole("button", { name: "Got it" })).toHaveCSS("background-color", "rgb(0, 119, 136)");
  await editor.close();

  const fresh = await request.post(`${base}/experiences`, { headers, data: { kind: "widget", widgetType: "modal", builderMode: "onsite", name: "Apply a native layout", buildUrl: `${host}/tests/integration/host.html?site=${setup.site.siteId}` } });
  expect(fresh.status(), await fresh.text()).toBe(201);
  const freshDraft = await fresh.json();
  const templateSession = await request.post(`${base}/experiences/${freshDraft.id}/editor-sessions`, { headers });
  expect(templateSession.status(), await templateSession.text()).toBe(201);
  const templateEditor = await context.newPage();
  await templateEditor.goto((await templateSession.json()).launchUrl);
  await openDockPopup(templateEditor, "settings");
  const templateAppearance = templateEditor.getByRole("region", { name: "Appearance" });
  await templateAppearance.getByLabel("Template").selectOption({ label: "Ocean layout" });
  await templateAppearance.getByRole("button", { name: "Apply layout" }).click();
  await expect(templateAppearance.getByRole("status").filter({ hasText: "Layout applied" })).toBeVisible();
  await expect(templateEditor.locator("[data-movcues-experience]").getByRole("heading", { name: "A helpful message" })).toBeVisible();
  await templateAppearance.getByLabel("Theme", { exact: true }).selectOption({ label: "Midnight" });
  await expect(templateEditor.locator("[data-movcues-experience]").getByRole("button", { name: "Got it" })).toHaveCSS("background-color", "rgb(245, 189, 104)");
  await openDockPopup(templateEditor, "session");
  await templateEditor.locator("[data-global-undo]").click();
  await openDockPopup(templateEditor, "settings");
  await expect(templateAppearance.getByLabel("Theme", { exact: true })).toHaveValue("site");
  await templateEditor.close();
  await page.goto("/experiences/themes");
  await page.getByLabel("Theme", { exact: true }).selectOption({ label: "Ocean" });
  await page.getByLabel("Theme actions").click();
  await page.getByRole("button", { name: "Delete theme", exact: true }).click();
  await page.getByRole("button", { name: "Delete theme", exact: true }).click();
  await page.getByLabel("Theme actions").click();
  await page.getByRole("button", { name: "Clear default", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Site default cleared" })).toBeVisible();
  const persisted = await (await request.get(`${base}/experiences/${draft.id}`, { headers })).json();
  expect(persisted.publishedVersion.definition.design.theme.primary).toBe("#007788");
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(modalButton).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("uses real SDK preview feedback to repair a modal before offering Apply", async ({ page, request }) => {
  test.skip(process.env.THEME_STUDIO_INTEGRATION !== "true", "Run with the isolated theme provider fixture.");
  const email = `theme-repair-${Date.now()}@example.test`;
  const password = "correct-horse-battery-staple";
  const account = await (await request.post(`${api}/auth/signup`, { data: { email, password } })).json();
  const headers = { authorization: `Bearer ${account.accessToken}` };
  const setup = await request.post(`${api}/auth/onboarding`, { headers, data: { workspaceName: "Theme repair QA", siteName: "Theme repair", domain: host } });
  expect(setup.status()).toBe(201);
  await request.post(`${api}/auth/onboarding/skip`, { headers });
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/analytics$/);
  await page.goto("/experiences/themes");
  await page.getByRole("button", { name: "Modal", exact: true }).click();
  await page.getByLabel("Design request").fill("Use #432189 for this modal");
  const previews: Array<{ reports: Array<{ horizontalOverflow: boolean }> }> = [];
  page.on("request", request => {
    if (request.method() === "POST" && request.url().includes("theme-proposal-inspections/")) previews.push(request.postDataJSON());
  });
  await page.getByRole("button", { name: "Ask Geo", exact: true }).click();
  await expect(page.getByText("Desktop and mobile layout checks passed.")).toBeVisible({ timeout: 20_000 });
  expect(previews).toHaveLength(2);
  expect(previews[0].reports[0].horizontalOverflow).toBe(true);
  expect(previews[1].reports[0].horizontalOverflow).toBe(false);
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  const modal = page.frameLocator('iframe[title="Modal runtime preview"]');
  await expect(modal.locator(".movcues-widget").first()).toHaveCSS("background-color", "rgb(67, 33, 137)");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(modal.locator(".movcues-widget").first()).not.toHaveCSS("background-color", "rgb(67, 33, 137)");

  await page.getByLabel("Design request").fill("Slow revision test");
  await page.getByRole("button", { name: "Ask Geo", exact: true }).click();
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(page.getByText("The draft or selection changed while Geo was working.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply", exact: true })).toHaveCount(0);
});
