import { closeDockPopup, openDockPopup } from "../fixtures/openDockPopup";
import { expect, test, type Page } from "@playwright/test";
import { selectStepProperties } from "../fixtures/selectStepProperties";

const api = "http://127.0.0.1:4310";
const host = "http://127.0.0.1:4179";
const widget = (page: Page) => page.locator("[data-movcues-experience]");
const capture = (page: Page) => page.locator("[data-movcues-guide-capture]");
const currentHeading = (page: Page) => widget(page).locator("h2");

async function rename(page: Page, name: string) {
  const heading = currentHeading(page);
  await heading.dblclick();
  await expect(heading).toHaveAttribute("contenteditable", "true");
  await heading.press("ControlOrMeta+a");
  await heading.pressSequentially(name);
  await expect(heading).toHaveText(name);
  await selectStepProperties(page);
  await closeDockPopup(page);
}

test.skip(process.env.GUIDE_CAPTURE_ENABLED !== "true", "Enable the isolated Guided Capture provider for this workflow");

test("composes a Guide Skill from an on-site recording and publishes the reviewed draft", async ({ page, context, request }) => {
  const origin = "https://interface-fixture.example";
  const apiOrigin = "https://interface-api.example";
  await context.route(apiOrigin + "/**", async route =>
    route.fulfill({ response: await route.fetch({ url: route.request().url().replace(apiOrigin, api) }) }));
  await context.route(origin + "/**", async route => {
    const url = route.request().url().replace(origin, host);
    const response = await route.fetch({ url });
    if (route.request().isNavigationRequest() || new URL(url).searchParams.has("html-proxy")) {
      await route.fulfill({ response, body: (await response.text()).replace(api, apiOrigin) });
    } else await route.fulfill({ response });
  });
  const email = `compose-capture-${Date.now()}@example.test`;
  const password = "correct-horse-battery-staple";
  const account = await (await request.post(`${api}/auth/signup`, { data: { email, password } })).json();
  const headers = { authorization: `Bearer ${account.accessToken}` };
  const setup = await request.post(`${api}/auth/onboarding`, { headers, data: { workspaceName: "Skill Composer QA", siteName: "Project workspace", domain: origin } });
  expect(setup.status(), await setup.text()).toBe(201);
  const { organization, site } = await setup.json();
  const root = `${api}/orgs/${organization.id}/sites/${site.id}`;
  await request.post(`${api}/auth/onboarding/skip`, { headers });
  await context.addInitScript(({ origin, siteId }) => {
    if (location.origin === origin) sessionStorage.setItem("integration-site", siteId);
  }, { origin, siteId: site.siteId });
  for (const [slug, label, role] of [["feature", "Projects", "heading"], ["start", "Features", "button"]]) {
    const route = `/integration/${slug}`;
    const registration = await request.post(root + "/knowledge/interface/pages", { headers, data: { route, url: origin + route, name: slug } });
    expect(registration.status(), await registration.text()).toBe(201);
    const endpoint = root + "/knowledge/interface/pages/" + (await registration.json()).page.id;
    const { page: { draft } } = await (await request.get(endpoint, { headers })).json();
    const edit = await request.patch(endpoint, { headers, data: { version: 1, draft: { ...draft, liveEnabled: true,
      elements: [{ id: crypto.randomUUID(), label, role, category: "Controls", readable: true, description: "",
        selectors: [`[data-testid="${role === "button" ? "features" : "project-details"}"]`], }],
    } } });
    expect(edit.status(), await edit.text()).toBe(200);
    const approve = await request.post(endpoint + "/approve", { headers, data: { version: 2 } });
    expect(approve.status(), await approve.text()).toBe(200);
  }
  const agent = await request.post(root + "/experiences", { headers, data: {
    name: "Project assistant", kind: "widget", widgetType: "geo_agent", builderMode: "geo_agent",
  } });
  expect(agent.status(), await agent.text()).toBe(201);

  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/analytics$/);
  await page.goto("/experiences/geo-agents/skills");
  await page.getByRole("button", { name: "New skill", exact: true }).click();
  await page.getByLabel("What should Geo help users accomplish?").fill("Show visitors how to find project features.");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("radio", { name: /Guide the visitor/ })).toBeChecked();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("radio", { name: /Demonstrate the workflow/ }).check();
  await page.getByRole("button", { name: "Start recording" }).click();
  await page.getByLabel("Recording start page").selectOption({ label: "start" });
  const opened = context.waitForEvent("page");
  await page.getByRole("button", { name: "Open Guided Capture" }).click();
  const editor = await opened;
  const panel = capture(editor);
  await expect(panel.getByRole("button", { name: "Navigate", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(panel.locator("[data-capture-geo],[data-generate],[data-capture-review],[data-prompt-form],[data-compile],[data-apply]")).toHaveCount(0);
  await panel.getByRole("button", { name: "Select", exact: true }).click();
  await editor.locator("#nav-feature").click();
  await panel.getByRole("button", { name: "Pause", exact: true }).click();
  await editor.reload();
  await expect(panel.getByRole("button", { name: "Resume", exact: true })).toBeVisible();
  await panel.getByRole("button", { name: "Resume", exact: true }).click();
  await panel.getByRole("button", { name: "Navigate", exact: true }).click();
  await editor.locator("#nav-feature").click();
  await expect(editor).toHaveURL(/\/integration\/feature$/);
  await panel.getByRole("button", { name: "Select", exact: true }).click();
  await editor.locator("#feature-card h2").click();
  await expect(panel.locator("[data-capture-count]")).toHaveText("2 elements");
  await editor.locator("#feature-card").evaluate(element => {
    element.insertAdjacentHTML("beforeend", '<label>Quantity<input id="quantity-demo" type="number"></label><label>Password<input id="secret-demo" type="password"></label>');
  });
  await editor.locator("#quantity-demo").click();
  await editor.locator("#secret-demo").click();
  await expect(panel.locator("[data-capture-count]")).toHaveText("3 elements");
  const observations = editor.waitForRequest(request => {
    if (!request.url().endsWith("/guide-capture") || request.method() !== "PUT") return false;
    return Boolean(request.postDataJSON().observations?.some((item: { type: string }) => item.type === "field_edit"));
  });
  await panel.getByRole("button", { name: "Navigate", exact: true }).click();
  await editor.locator("#quantity-demo").fill("8427");
  await editor.locator("#quantity-demo").press("Tab");
  await editor.locator("#secret-demo").fill("example-private-value");
  await editor.locator("#secret-demo").press("Tab");
  const checkpoint = (await observations).postData() ?? "";
  expect(checkpoint).not.toContain("8427");
  expect(checkpoint).not.toContain("secret-demo");
  expect(checkpoint).not.toContain("example-private-value");
  const closed = editor.waitForEvent("close");
  await panel.getByRole("button", { name: "Finish recording" }).click();
  await closed;

  const pages = await (await request.get(root + "/knowledge/interface/pages", { headers })).json();
  const feature = pages.pages.find((item: { route: string }) => item.route === "/integration/feature");
  const review = await (await request.get(root + "/knowledge/interface/pages/" + feature.id, { headers })).json();
  expect(review.page.draft.elements).toContainEqual(expect.objectContaining({ label: "Quantity", role: "textbox", readable: false }));
  expect(review.page.active.elements).not.toContainEqual(expect.objectContaining({ label: "Quantity" }));
  const generation = page.waitForResponse(response => response.url().endsWith("/workflows/generate"));
  await page.getByRole("button", { name: "Generate from recording" }).click();
  const generated = await generation;
  expect(generated.status(), await generated.text()).toBe(200);
  expect(await generated.json()).toMatchObject({
    draft: { mode: "guide", pages: ["/integration/start", "/integration/feature"], scope: [] },
    metrics: { modelCalls: 1, inputTokens: 310, outputTokens: 92 },
  });
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Find project features");
  if (process.env.MOVCUES_SKILL_EVIDENCE) await page.getByRole("group", { name: "Review Skill" }).screenshot({ path: process.env.MOVCUES_SKILL_EVIDENCE, animations: "disabled" });
  await page.getByRole("button", { name: "Save skill draft" }).click();
  await expect(page.getByText("Draft saved.")).toBeVisible();
  await page.getByRole("button", { name: "Publish saved draft" }).click();
  await expect(page.getByText("Skill published.")).toBeVisible();
});

test("captures across pages, edits generated widgets and verifies reviewed visitor playback", async ({ page, context, request }) => {
  // This full editor, publication and visitor playback journey spans multiple reloads.
  test.setTimeout(240_000);
  const email = `capture-${Date.now()}@example.test`;
  const password = "correct-horse-battery-staple";
  const account = await (await request.post(`${api}/auth/signup`, { data: { email, password } })).json();
  const headers = { authorization: `Bearer ${account.accessToken}` };
  const setup = await request.post(`${api}/auth/onboarding`, { headers, data: { workspaceName: "Guide Capture QA", siteName: "React test host", domain: host } });
  expect(setup.status()).toBe(201);
  const { organization, site } = await setup.json();
  const siteApi = `${api}/orgs/${organization.id}/sites/${site.id}`;
  const endpoint = `${siteApi}/experiences`;
  const { builtIn } = await (await request.get(`${siteApi}/theme`, { headers })).json();
  const tokens = { ...builtIn.modern, colors: { ...builtIn.modern.colors, primary: "#007788" } };
  const theme = await request.post(`${siteApi}/style-presets`, { headers, data: { name: "Ocean guide", tokens } });
  expect(theme.status(), await theme.text()).toBe(201);
  const { preset } = await theme.json();
  const launch = `${host}/integration/start?site=${site.siteId}`;
  await request.post(`${api}/auth/onboarding/skip`, { headers });

  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/analytics$/);
  await page.goto("/experiences/guides");
  await page.getByRole("button", { name: "Create guide", exact: true }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: /^Guided Capture/ })).toHaveAttribute("aria-pressed", "true");
  await dialog.getByLabel("Name", { exact: true }).fill("Guided Capture project tour");
  await dialog.getByRole("combobox", { name: "Saved theme" }).selectOption({ label: "Ocean guide" });
  await dialog.getByRole("combobox", { name: "Template" }).selectOption({ label: "Feature discovery" });
  await dialog.getByLabel("Page URL").fill(launch);
  const opened = context.waitForEvent("page");
  await dialog.getByRole("button", { name: "Begin Guided Capture" }).click();
  const editor = await opened;
  const flow = page.getByRole("region", { name: "Experience flow canvas" });
  await expect(flow.getByRole("heading", { name: "Finish capturing your guide" })).toBeVisible();
  if (process.env.MOVCUES_FLOW_EVIDENCE) await page.screenshot({ path: process.env.MOVCUES_FLOW_EVIDENCE + "/08-pending-capture.png", animations: "disabled" });
  const panel = capture(editor);
  const timeline = panel.getByRole("list", { name: "Captured elements" });
  const rows = timeline.locator("[data-remove]");
  await expect(panel.getByRole("button", { name: "Navigate", exact: true })).toHaveAttribute("aria-pressed", "true");
  await editor.keyboard.press("Shift+F8");
  await expect(panel.getByRole("button", { name: "Select", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(widget(editor)).toHaveCount(0);
  const started = await editor.evaluate(() => performance.now());
  await editor.locator("#nav-feature").click();
  await openDockPopup(editor, "targets");
  await expect(rows).toHaveCount(1);
  await expect(editor.locator("[data-movcues-capture-marker]:visible")).toHaveText("1");
  await expect(editor).toHaveURL(/\/integration\/start/);
  await openDockPopup(editor, "targets");
  await panel.getByRole("button", { name: "Replace element 1" }).click();
  await editor.locator("#nav-start").click();
  await openDockPopup(editor, "targets");
  await expect(timeline.getByRole("listitem").first()).toContainText("Home");
  await openDockPopup(editor, "targets");
  await panel.getByRole("button", { name: "Replace element 1" }).click();
  await editor.locator("#nav-feature").click();
  await openDockPopup(editor, "targets");
  await expect(timeline.getByRole("listitem").first()).toContainText("Features");
  await panel.getByRole("button", { name: "Navigate", exact: true }).click();
  await editor.locator("#nav-feature").click();
  await expect(editor).toHaveURL(/\/integration\/feature$/);
  await panel.getByRole("button", { name: "Select", exact: true }).click();
  await editor.locator("#feature-card h2").click();
  await editor.locator("#use-feature").click();
  await openDockPopup(editor, "targets");
  await expect(rows).toHaveCount(3);
  await expect(editor.locator("#site-clicks")).toHaveText("0");
  await expect(editor).toHaveURL(/\/integration\/feature$/);
  await panel.getByRole("button", { name: "Move element 3 earlier" }).click();
  await expect(timeline.getByRole("listitem").nth(1)).toContainText("Create project");
  await panel.getByRole("button", { name: "Move element 2 later" }).click();
  await panel.getByRole("button", { name: "Navigate", exact: true }).click();
  await editor.locator("#use-feature").click();
  await expect(editor).toHaveURL(/\/integration\/done$/);
  await panel.getByRole("button", { name: "Select", exact: true }).click();
  await editor.locator("#finish-action").click();
  await openDockPopup(editor, "targets");
  await expect(rows).toHaveCount(4);
  await expect(panel.locator("[data-checkpoint]")).toHaveText("Capture saved");
  const timing = await editor.evaluate(() => ({
    now: performance.now(),
    startup: performance.getEntriesByName("movcues:editor:startup")[0]?.duration,
  }));
  console.log(`Guided Capture startup: ${Math.round(timing.startup ?? 0)} ms, scenario interactions: ${Math.round(timing.now - started)} ms`);
  await editor.reload();
  await openDockPopup(editor, "targets");
  await expect(rows).toHaveCount(4);
  await expect(panel.getByRole("button", { name: "Select", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(editor.locator("[data-movcues-capture-marker]:visible")).toHaveText("4");

  await openDockPopup(editor, "generate");
  await panel.getByLabel("What should this guide help users do?").fill("Help a new user create a project");
  await panel.getByRole("button", { name: "Plan with Geo" }).click();
  await expect(panel.getByRole("heading", { name: "Review the plan" })).toBeVisible();
  await panel.getByRole("button", { name: "Generate preview" }).click();
  await expect(panel.getByRole("region", { name: "Generate a guide" }).locator("[data-workflow-message]"))
    .toContainText("Choose how to advance each step marked");
  if (process.env.MOVCUES_DOCK_EVIDENCE) {
    await editor.screenshot({ path: process.env.MOVCUES_DOCK_EVIDENCE + "/after-capture-plan.png", animations: "disabled" });
  }
  const completion = panel.locator('[data-plan-step="4"]');
  await completion.getByLabel("Advance when").selectOption("custom_event");
  await completion.getByLabel("Verified event name").fill("project_created");
  await panel.locator('[data-plan-step="0"] [data-heading]').fill("Welcome to your project tour, edited");
  await editor.reload();
  await expect(panel.getByRole("heading", { name: "Review the plan" })).toBeVisible();
  await expect(panel.locator('[data-plan-step="0"] [data-heading]')).toHaveValue("Welcome to your project tour, edited");
  await expect(completion.getByLabel("Verified event name")).toHaveValue("project_created");
  await panel.getByRole("button", { name: "Generate preview" }).click();
  await expect(currentHeading(editor)).toHaveText("Welcome to your project tour, edited");
  await expect(widget(editor).locator(".movcues-button").first()).toHaveCSS("background-color", "rgb(0, 119, 136)");
  await panel.getByRole("button", { name: "Next step", exact: true }).click();
  await expect(panel.locator("[data-preview-position]")).toContainText("2 of 6");
  await editor.reload();
  await expect(panel.locator("[data-preview-position]")).toContainText("2 of 6");
  await panel.getByRole("button", { name: "Previous step", exact: true }).click();
  await expect(currentHeading(editor)).toHaveText("Welcome to your project tour, edited");
  const id = page.url().match(/experiences\/([^/]+)\/edit/)![1];
  const saved = async () => (await request.get(`${endpoint}/${id}`, { headers })).json();
  let draft = (await saved()).draftVersion;
  expect(draft.revision).toBe(1);
  expect(draft.definition.visualTheme.savedStyleId).toBe(preset.id);
  expect(draft.definition.template).toEqual({ id: "guide-feature-discovery", version: 1 });
  await openDockPopup(editor, "generate");
  const originalDock = await editor.locator("[data-editor-dock]").elementHandle();
  if (process.env.MOVCUES_DOCK_EVIDENCE) {
    await editor.screenshot({ path: process.env.MOVCUES_DOCK_EVIDENCE + "/after-capture-preview.png", animations: "disabled" });
  }
  await panel.getByRole("button", { name: "Apply to draft" }).click();
  await expect(editor.locator("[data-editor-dock]")).toHaveCount(1);
  expect(await editor.locator("[data-editor-dock]").evaluate((node, original) => node === original, originalDock)).toBe(true);
  await expect(panel).toHaveCount(0);
  await expect(editor.locator("[data-step]")).toHaveCount(6);
  await rename(editor, "Create your first project");

  await editor.locator("[data-mode=navigate]").click();
  await editor.locator("#nav-feature").click();
  await openDockPopup(editor, "steps");
  await editor.locator("[data-step]").nth(2).click();
  await editor.locator("[data-mode=design]").click();
  await expect(currentHeading(editor)).toHaveText("Project details");
  await rename(editor, "Review project details");
  await currentHeading(editor).click();
  await openDockPopup(editor, "settings");
  await editor.getByText("Advanced text styles", { exact: true }).click();
  await editor.locator("[data-block-font-size]").fill("22");
  await editor.locator("[data-block-font-size]").press("Tab");
  await editor.locator("[data-block-weight]").selectOption("700");
  await editor.locator("[data-block-color]").fill("#3256aa");
  await editor.locator("[data-block-color]").dispatchEvent("change");
  await closeDockPopup(editor);
  await currentHeading(editor).click();
  await editor.getByRole("button", { name: "Add to the left", exact: true }).click();
  await editor.locator("[data-insert-block=icon]").click();
  const resize = editor.locator("[data-movcues-resize-handle=row]").first();
  await resize.focus();
  await resize.press("ArrowRight");
  await currentHeading(editor).click();
  await currentHeading(editor).locator("..").press("Alt+ArrowUp");
  const row = currentHeading(editor).locator("../..");
  await expect(row.locator(":scope > .movcues-cell").first()).toContainText("Review project details");
  await widget(editor).locator(".movcues-button").click();
  await openDockPopup(editor, "settings");
  await editor.locator("[data-button-label]").fill("Continue to creation");
  await editor.locator("[data-button-label]").press("Tab");
  await editor.locator("[data-button-action]").selectOption("previous_step");
  await expect(editor.locator("[data-button-action]")).toHaveValue("previous_step");
  await openDockPopup(editor, "session");
  await editor.locator("[data-global-undo]").click();
  await widget(editor).locator(".movcues-button").click();
  await openDockPopup(editor, "settings");
  await expect(editor.locator("[data-button-action]")).toHaveValue("next_step");
  await openDockPopup(editor, "session");
  await editor.locator("[data-global-redo]").click();
  await widget(editor).locator(".movcues-button").click();
  await openDockPopup(editor, "settings");
  await expect(editor.locator("[data-button-action]")).toHaveValue("previous_step");
  await closeDockPopup(editor);
  await editor.locator("[data-command=add]").click();
  await editor.locator("[data-insert-block=button]").click();
  await expect(widget(editor).locator(".movcues-button")).toHaveCount(2);
  await openDockPopup(editor, "steps");
  await editor.locator("[data-step]").first().click();
  await expect(currentHeading(editor)).toHaveText("Create your first project");
  await openDockPopup(editor, "steps");
  await editor.locator("[data-step]").nth(2).click();
  await expect(currentHeading(editor)).toHaveText("Review project details");
  await expect(editor.locator("[data-save-state]")).toHaveText("Draft saved");
  draft = (await saved()).draftVersion;
  expect(draft.revision).toBeGreaterThan(2);
  const styled = draft.definition.steps[2].builder.projectData.movcues;
  expect(styled.onsiteDocument.schemaVersion).toBe(2);
  expect(JSON.stringify(styled.onsiteDocument)).toContain('"fontSize":22');
  expect(JSON.stringify(styled.onsiteDocument)).toContain('"weight":700');
  expect(JSON.stringify(styled.onsiteDocument)).toContain("#3256aa");
  const editedRow = styled.onsiteDocument.root.children.find((cell: { direction: string }) => cell.direction === "row");
  expect(editedRow.children[0].block.type).toBe("heading");
  expect(editedRow.children[0].sizing.weight).not.toBe(editedRow.children[1].sizing.weight);
  expect(Object.values(styled.actionBindings)).toEqual(expect.arrayContaining([expect.objectContaining({ type: "previous_step" }), expect.objectContaining({ type: "next_step" })]));
  await editor.setViewportSize({ width: 1600, height: 1000 });
  await editor.reload();
  await expect(currentHeading(editor)).toHaveText("Review project details");
  await expect(currentHeading(editor)).toHaveCSS("font-size", "22px");
  await expect(widget(editor).locator(".movcues-button")).toHaveCount(2);

  await editor.locator("[data-mode=navigate]").click();
  await editor.locator("#nav-start").click();
  await editor.locator("[data-mode=preview]").click();
  const start = editor.getByRole("button", { name: "Go to start & preview" });
  await expect(currentHeading(editor).filter({ hasText: "Create your first project" }).or(start).first()).toBeVisible();
  if (await start.isVisible()) await start.click();
  await expect(currentHeading(editor)).toHaveText("Create your first project");
  await widget(editor).getByRole("button", { name: "Next", exact: true }).click();
  await expect(currentHeading(editor)).toHaveText("Open Features");
  await editor.locator("#nav-feature").click();
  await expect(currentHeading(editor)).toHaveText("Review project details");
  await widget(editor).getByRole("button", { name: "Next", exact: true }).click();
  await expect(currentHeading(editor)).toHaveText("Create a project");
  await editor.locator("#use-feature").click();
  await expect(currentHeading(editor)).toHaveText("Finish the website task");
  await editor.locator("[data-preview-test]").click();
  await expect(currentHeading(editor)).toHaveText("Your project is ready");
  await widget(editor).getByRole("button", { name: "Done", exact: true }).click();
  await expect(editor.locator("[data-preview-step]")).toContainText("Complete");
  await editor.close();

  await page.bringToFront();
  await expect(flow.locator(".flow-card")).toHaveCount(6);
  await expect(flow.locator('.flow-preview[data-rendered="true"]')).toHaveCount(6);
  await expect(flow.frameLocator("iframe").first().locator("h2")).toHaveText("Create your first project");
  if (process.env.MOVCUES_FLOW_EVIDENCE) await page.screenshot({ path: process.env.MOVCUES_FLOW_EVIDENCE + "/09-returned-from-guided-capture.png", animations: "disabled" });
  await flow.locator(`.react-flow__node[data-id="step:${draft.definition.steps[2].id}"] .flow-card`).click();
  const nextEditor = page.waitForEvent("popup");
  await flow.getByRole("button", { name: "Edit on site" }).click();
  const reopened = await nextEditor;
  await expect(reopened).toHaveURL(/\/integration\/feature/);
  await expect(currentHeading(reopened)).toHaveText("Review project details");
  await reopened.close();
  await page.bringToFront();
  await page.getByRole("button", { name: "Review & publish", exact: true }).click();
  for (let index = 0; index < 5; index++) await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByText("Selected page rules", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Publish now", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Published", exact: true })).toBeVisible();

  const visitor = await context.newPage();
  await visitor.goto(launch);
  await expect(visitor.locator("#feature-card")).toBeVisible();
  await expect(currentHeading(visitor)).toHaveText("Create your first project");
  await expect(visitor.locator("[data-movcues-guide-capture]")).toHaveCount(0);
  await widget(visitor).getByRole("button", { name: "Next", exact: true }).click();
  await expect(currentHeading(visitor)).toHaveText("Open Features");
  await visitor.locator("#nav-feature").click();
  await expect(visitor.locator("[data-app-path]")).toHaveText("/integration/feature");
  await expect(currentHeading(visitor)).toHaveText("Review project details");
  await widget(visitor).getByRole("button", { name: "Next", exact: true }).click();
  await visitor.locator("#use-feature").click();
  await expect(currentHeading(visitor)).toHaveText("Finish the website task");
  await visitor.reload();
  await expect(currentHeading(visitor)).toHaveText("Finish the website task");
  await visitor.locator("#finish-action").click();
  await expect(currentHeading(visitor)).toHaveText("Your project is ready");
  await widget(visitor).getByRole("button", { name: "Done", exact: true }).click();
  await expect.poll(async () => {
    const analytics = await (await request.get(`${api}/__test__/analytics/${id}`)).json();
    return analytics.impressions.filter((item: { completedAt?: string }) => item.completedAt).length;
  }).toBe(1);
});
