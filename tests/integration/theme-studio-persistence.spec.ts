import { expect, test } from "@playwright/test";

const api = "http://127.0.0.1:4310";
const host = "http://127.0.0.1:4179";

test.beforeEach(async ({ context }) => {
  // Keep dashboard telemetry and any other external assets out of the fixture.
  await context.route(url => url.hostname !== "127.0.0.1", route => route.abort());
});

test("keeps legacy presentations through brand edits, save, and refresh", async ({ page, request }) => {
  const email = `theme-persistence-${Date.now()}@example.test`;
  const password = "correct-horse-battery-staple";
  const account = await (await request.post(`${api}/auth/signup`, { data: { email, password } })).json();
  const headers = { authorization: `Bearer ${account.accessToken}` };
  const setup = await (await request.post(`${api}/auth/onboarding`, { headers, data: {
    workspaceName: "Theme persistence QA", siteName: "Persistence site", domain: host,
  } })).json();
  const base = `${api}/orgs/${setup.organization.id}/sites/${setup.site.id}`;
  await request.post(`${api}/auth/onboarding/skip`, { headers });
  const modalHtml = '<section class="movcues-widget editorial" data-movcues-widget-type="modal" data-movcues-document-version="1">'
    + ["heading", "body", "primary", "secondary", "image"].map(slot => `<div data-movcues-content="${slot}"></div>`).join("") + "</section>";
  const modalDesign = { version: 1, html: modalHtml, css: ".movcues-widget.editorial{background:#402670;display:grid;gap:12px}" };
  const checklistDesign = { version: 1, css: ".movcues-widget .movcues-checklist__item{border-radius:19px}" };
  const { builtIn } = await (await request.get(`${base}/theme`, { headers })).json();
  const seeded = await request.post(`${base}/style-presets`, { headers, data: {
    name: "Legacy designs", tokens: { ...builtIn.dark, presentations: { modal: modalDesign, checklist: checklistDesign } },
  } });
  expect(seeded.status(), await seeded.text()).toBe(201);
  const legacy = (await seeded.json()).preset;

  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/analytics$/);
  await page.goto("/experiences/themes");
  const selection = page.getByLabel("Theme", { exact: true });
  await selection.selectOption("preset:dark");
  await page.reload();
  await expect(selection).toHaveValue("preset:dark");

  const modal = page.frameLocator('iframe[title="Modal runtime preview"]');
  const checklist = page.frameLocator('iframe[title="Checklist runtime preview"]');
  await selection.selectOption({ label: "Legacy designs" });
  await expect(modal.locator(".editorial")).toHaveCSS("background-color", "rgb(64, 38, 112)");
  await expect(checklist.locator(".movcues-checklist__item").first()).toHaveCSS("border-radius", "19px");
  await page.getByRole("button", { name: "Edit brand" }).click();
  const primary = page.getByRole("textbox", { name: "Primary", exact: true });
  await primary.fill("#126178");
  await page.getByLabel("Theme name").fill("Persistent design");

  await page.reload();
  await expect(selection).toHaveValue(`saved:${legacy.id}`);
  await expect(page.getByLabel("Theme name")).toHaveValue("Persistent design");
  await expect(modal.locator(".editorial")).toBeVisible();
  await expect(checklist.locator(".movcues-checklist__item").first()).toHaveCSS("border-radius", "19px");

  const save = () => page.getByRole("button", { name: "Save theme", exact: true }).click();
  let failSave = true;
  await page.route("**/style-presets/**", async route => {
    if (route.request().method() !== "PATCH" || !failSave) return route.continue();
    failSave = false;
    await route.fulfill({ status: 503, json: { error: "save_unavailable" } });
  });
  await save();
  await expect(page.getByText("The change couldn’t be saved. Try again.")).toBeVisible();
  await expect(page.getByText("Unsaved changes", { exact: true })).toBeVisible();
  await expect(modal.locator(".editorial")).toBeVisible();
  await save();
  await expect(page.getByRole("status").filter({ hasText: "Theme saved" })).toBeVisible();
  const { presets } = await (await request.get(`${base}/style-presets`, { headers })).json();
  const saved = presets.find((preset: { name: string }) => preset.name === "Persistent design");
  expect(saved.tokens).toMatchObject({ presentations: { modal: modalDesign, checklist: checklistDesign }, colors: { primary: "#126178" } });
  await page.reload();
  await expect(selection).toHaveValue(`saved:${saved.id}`);
  await expect(modal.locator(".editorial")).toBeVisible();
  await expect(checklist.locator(".movcues-checklist__item").first()).toHaveCSS("border-radius", "19px");
  await page.getByRole("button", { name: "Edit brand" }).click();
  await primary.fill("#2d675c");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(primary).toHaveValue("#126178");
  await page.reload();
  await expect(page.getByRole("button", { name: "Redo", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(primary).toHaveValue("#2d675c");
  await save();
  await expect(page.getByRole("status").filter({ hasText: "Theme saved" })).toBeVisible();
  await page.reload();
  await expect(selection).toHaveValue(`saved:${saved.id}`);
  await expect(modal.locator(".editorial")).toHaveCSS("background-color", "rgb(64, 38, 112)");

  await page.getByLabel("Theme actions").click();
  await page.getByRole("button", { name: "Rename theme", exact: true }).click();
  await page.getByLabel("Theme name").fill("Recovery keeps this name");
  const changed = await request.patch(`${base}/style-presets/${saved.id}`, { headers, data: { name: "Changed elsewhere" } });
  expect(changed.status()).toBe(200);
  await page.reload();
  await expect(page.getByLabel("Theme name")).toHaveValue("Recovery keeps this name");
  await expect(page.getByText("The saved version changed or was deleted.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save theme", exact: true })).toBeDisabled();
  await expect(modal.locator(".editorial")).toHaveCSS("background-color", "rgb(64, 38, 112)");
  await page.getByLabel("Theme actions").click();
  await page.getByRole("button", { name: "Discard draft", exact: true }).click();
  await expect(page.getByLabel("Theme name")).toHaveCount(0);

  await page.getByLabel("Select site", { exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settings.getByRole("button", { name: "+ Add site", exact: true }).click();
  await settings.getByLabel("Site name", { exact: true }).fill("Second persistence site");
  await settings.getByRole("button", { name: "Create site", exact: true }).click();
  await expect(settings.getByRole("button", { name: /Second persistence site/ })).toHaveAttribute("aria-pressed", "true");
  await settings.getByRole("button", { name: "Close settings" }).click();
  await expect(selection).toHaveValue("active");

  let releaseOld: () => void = () => {};
  const oldPreview = new Promise<void>(resolve => { releaseOld = resolve; });
  let signalOld: () => void = () => {};
  const oldPreviewRequested = new Promise<void>(resolve => { signalOld = resolve; });
  const checkBuiltIn = async (route: import("@playwright/test").Route) => {
    if (route.request().method() !== "POST" || route.request().postDataJSON().colors.primary !== builtIn.soft.colors.primary) return route.continue();
    const response = await route.fetch();
    signalOld();
    await oldPreview;
    await route.fulfill({ response }).catch(() => {});
  };
  await page.route("**/theme-previews", checkBuiltIn);
  await selection.selectOption("preset:soft");
  await oldPreviewRequested;
  await selection.selectOption("preset:minimal");
  await expect(modal.getByRole("button", { name: "Show me around" })).toHaveCSS("background-color", await page.evaluate(color => {
    const chip = document.createElement("span");
    chip.style.color = color;
    document.body.append(chip);
    const result = getComputedStyle(chip).color;
    chip.remove();
    return result;
  }, builtIn.minimal.colors.primary));
  releaseOld();
  await page.unroute("**/theme-previews", checkBuiltIn);
  await expect(selection).toHaveValue("preset:minimal");

  const switchSite = async (name: string) => {
    await page.getByLabel("Select site", { exact: true }).click();
    await settings.getByRole("button", { name: new RegExp(name) }).click();
    await settings.getByRole("button", { name: "Close settings" }).click();
  };
  await switchSite("^Persistence site");
  await expect(selection).toHaveValue(`saved:${saved.id}`);
  await expect(modal.locator(".editorial")).toHaveCSS("background-color", "rgb(64, 38, 112)");
  await switchSite("^Second persistence site");
  await expect(selection).toHaveValue("preset:minimal");
  await switchSite("^Persistence site");

  expect((await request.delete(`${base}/style-presets/${saved.id}`, { headers })).status()).toBe(204);
  await page.reload();
  await switchSite("^Persistence site");
  await expect(selection).toHaveValue("active");
  await expect(modal.locator(".editorial")).toHaveCount(0);
  expect((await (await request.get(`${base}/theme`, { headers })).json()).active).toBeNull();
});
