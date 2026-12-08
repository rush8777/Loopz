import { expect, test, type Page } from "@playwright/test";

const api = "http://127.0.0.1:4310";
const host = "http://127.0.0.1:4179";
const flow = (page: Page) => page.getByRole("region", { name: "Experience flow canvas" });
const active = (page: Page) => flow(page).frameLocator('.flow-manual-canvas iframe');

async function editHeading(frame: ReturnType<typeof active>, text: string) {
  const heading = frame.locator('[data-movcues-content="heading"]').first();
  await heading.dblclick();
  await expect(heading).toHaveAttribute("contenteditable", "true");
  await heading.press("ControlOrMeta+a");
  await heading.pressSequentially(text);
  await heading.press("Escape");
}

test("manual modal composition persists through the dashboard, Live Editor and published SDK", async ({ page, request, context }) => {
  test.setTimeout(120_000);
  await context.route(url => url.hostname !== "127.0.0.1", route => route.abort());
  const email = `manual-flow-${Date.now()}@example.test`;
  const password = "correct-horse-battery-staple";
  const { accessToken } = await (await request.post(api + "/auth/signup", { data: { email, password } })).json();
  const headers = { authorization: `Bearer ${accessToken}` };
  const { organization, site } = await (await request.post(api + "/auth/onboarding", {
    headers, data: { workspaceName: "Canvas studio", siteName: "Canvas", domain: host },
  })).json();
  await request.post(api + "/auth/onboarding/skip", { headers });
  const experiences = `${api}/orgs/${organization.id}/sites/${site.id}/experiences`;
  const buildUrl = `${host}/tests/integration/host.html?site=${site.siteId}`;
  const response = await request.post(experiences, { headers, data: {
    kind: "widget", widgetType: "modal", builderMode: "onsite", buildUrl, template: "widget-welcome-modal",
    name: "Manual flow modal", useBuildPageAsTarget: false,
  } });
  expect(response.status(), await response.text()).toBe(201);
  const created = await response.json();
  const endpoint = `${experiences}/${created.id}`;
  const read = async () => (await (await request.get(endpoint, { headers })).json());
  const composition = created.draftVersion.definition;
  composition.design.size = { width: { mode: "fixed", value: 760 }, height: { mode: "auto" } };
  const sized = await request.patch(endpoint, { headers, data: { revision: created.draftVersion.revision, composition } });
  expect(sized.status(), await sized.text()).toBe(200);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/analytics$/);
  await page.goto(`/experiences/${created.id}/edit`);
  await expect(flow(page).locator(".flow-manual-canvas")).toHaveCount(0);
  await flow(page).getByRole("button", { name: "Edit design", exact: true }).click();
  await expect(flow(page).locator('[data-editor-ready="true"]')).toHaveCount(1);
  const frame = active(page);
  const geo = page.getByRole("complementary", { name: "Geo", exact: true });
  const right = page.getByRole("complementary", { name: "Step settings" });
  const stage = flow(page).locator(".flow-manual-canvas");
  const wideCard = frame.locator(".card");
  await expect(geo).toBeVisible();
  await expect(right).toBeVisible();
  await expect(flow(page).locator(".flow-overview")).toBeHidden();
  const [chatBox, stageBox, inspectorBox] = await Promise.all([geo.boundingBox(), stage.boundingBox(), right.boundingBox()]);
  expect(chatBox!.x + chatBox!.width).toBeLessThanOrEqual(stageBox!.x + 1);
  expect(stageBox!.x + stageBox!.width).toBeLessThanOrEqual(inspectorBox!.x + 1);
  for (const width of [1440, 1024, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(wideCard).toHaveCSS("width", "760px");
    await expect.poll(async () => {
      const [canvas, card] = await Promise.all([stage.boundingBox(), wideCard.boundingBox()]);
      return !!canvas && !!card && card.x >= canvas.x && card.x + card.width <= canvas.x + canvas.width &&
        card.y >= canvas.y && card.y + card.height <= canvas.y + canvas.height;
    }).toBe(true);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await editHeading(frame, "Create a better workspace");
  await expect.poll(async () => (await read()).draftVersion.definition.content.heading).toBe("Create a better workspace");
  await frame.getByRole("button", { name: "Split into columns" }).click();
  await frame.getByRole("button", { name: "Add block", exact: true }).click();
  await frame.getByRole("button", { name: "Text", exact: true }).click();
  await expect.poll(async () => (await read()).draftVersion.definition.builder.html).toContain("movcues-text");
  await right.getByRole("button", { name: "Widget", exact: true }).click();
  await expect(right.locator('[data-design-selection="step"]')).toBeVisible();
  await right.getByLabel("Gap", { exact: true }).fill("27");
  await right.getByLabel("Gap", { exact: true }).press("Tab");
  await expect(frame.locator(".movcues-widget > .movcues-cell")).toHaveCSS("gap", "27px");
  await right.getByRole("button", { name: "Undo design" }).click();
  await expect(frame.locator(".movcues-widget > .movcues-cell")).not.toHaveCSS("gap", "27px");
  await right.getByRole("button", { name: "Redo design" }).click();
  await expect(frame.locator(".movcues-widget > .movcues-cell")).toHaveCSS("gap", "27px");

  await frame.locator("[data-movcues-action-id]").first().click();
  const label = right.getByLabel("Button label", { exact: true });
  await label.fill("Start now");
  await label.press("Tab");
  const radius = right.getByLabel("Button radius", { exact: true });
  await radius.fill("17");
  await radius.press("Tab");
  await expect(frame.getByRole("button", { name: "Start now" })).toHaveCSS("border-top-left-radius", "17px");
  const popup = page.waitForEvent("popup");
  await flow(page).getByRole("region", { name: "Focused design" }).getByRole("button", { name: "Live Editor", exact: true }).click();
  const live = await popup;
  await expect(live.locator("[data-editor-dock]")).toBeVisible();
  await expect(live.locator("[data-movcues-experience] .movcues-widget > .movcues-cell")).toHaveCSS("gap", "27px");
  await expect(live.locator("[data-movcues-experience]").getByRole("button", { name: "Start now" })).toHaveCSS("border-top-left-radius", "17px");
  const liveHeading = live.locator('[data-movcues-experience] [data-movcues-content="heading"]').first();
  await expect(liveHeading).toHaveText("Create a better workspace");
  await liveHeading.dblclick();
  await liveHeading.press("ControlOrMeta+a");
  await liveHeading.pressSequentially("Create your workspace");
  await liveHeading.press("Escape");
  await expect.poll(async () => (await read()).draftVersion.definition.content.heading).toBe("Create your workspace");
  await live.close();
  await expect(active(page).getByRole("heading", { name: "Create your workspace" })).toBeVisible();
  await flow(page).getByRole("button", { name: "Back to flow" }).click();
  await expect(flow(page).locator(".flow-manual-canvas")).toHaveCount(0);
  await expect(flow(page).locator(".flow-card")).toBeVisible();
  await page.reload();
  await expect(flow(page).frameLocator("iframe").getByRole("heading", { name: "Create your workspace" })).toBeVisible();
  const draft = (await read()).draftVersion;
  expect(draft.definition.builder.projectData.movcues.actionBindings).toEqual(created.draftVersion.definition.builder.projectData.movcues.actionBindings);
  const published = await request.post(endpoint + "/publish", { headers, data: { draftVersionId: draft.id, revision: draft.revision } });
  expect(published.status(), await published.text()).toBe(200);
  const visitor = await context.newPage();
  const calls: string[] = [];
  visitor.on("request", request => calls.push(request.url()));
  await visitor.goto(buildUrl);
  const widget = visitor.locator("[data-movcues-experience]");
  await expect(widget.getByRole("heading", { name: "Create your workspace" })).toBeVisible();
  await expect(widget.locator(".movcues-widget > .movcues-cell")).toHaveCSS("gap", "27px");
  await expect(widget.getByRole("button", { name: "Start now" })).toHaveCSS("border-top-left-radius", "17px");
  await widget.getByRole("button", { name: "Start now" }).click();
  await expect(widget).toHaveCount(0);
  expect(calls.some(call => /canvas-editor|flow-authoring|sdk-editor/.test(call))).toBe(false);
});
