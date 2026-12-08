import { expect, test } from "@playwright/test";

const api = "http://127.0.0.1:4310";
const host = "http://127.0.0.1:4179";

test("guide steps share one authoring session at 1, 5, 10 and 20 nodes", async ({ page, request, context, browserName }) => {
  test.setTimeout(120_000);
  await context.route(url => url.hostname !== "127.0.0.1", route => route.abort());
  const email = `manual-scale-${Date.now()}@example.test`;
  const password = "correct-horse-battery-staple";
  const { accessToken } = await (await request.post(api + "/auth/signup", { data: { email, password } })).json();
  const headers = { authorization: `Bearer ${accessToken}` };
  const { organization, site } = await (await request.post(api + "/auth/onboarding", {
    headers, data: { workspaceName: "Canvas measurements", siteName: "Canvas", domain: host },
  })).json();
  await request.post(api + "/auth/onboarding/skip", { headers });
  const experiences = `${api}/orgs/${organization.id}/sites/${site.id}/experiences`;
  const buildUrl = `${host}/tests/integration/host.html?site=${site.siteId}`;
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/analytics$/);

  const protocol = browserName === "chromium" ? await context.newCDPSession(page) : undefined;
  await protocol?.send("Performance.enable");
  const sample = async () => {
    if (!protocol) return {};
    const { metrics } = await protocol.send("Performance.getMetrics");
    const heap = metrics.find(metric => metric.name === "JSHeapUsedSize")?.value;
    const { jsEventListeners } = await protocol.send("Memory.getDOMCounters");
    return { heapMiB: heap ? Math.round(heap / 1048576 * 10) / 10 : undefined, listeners: jsEventListeners };
  };

  for (const count of [1, 5, 10, 20]) {
    const response = await request.post(experiences, { headers, data: {
      kind: "guide", guidePattern: "modal", builderMode: "onsite", buildUrl, template: "blank",
      name: `Manual guide ${count}`, useBuildPageAsTarget: false,
    } });
    expect(response.status(), await response.text()).toBe(201);
    const created = await response.json();
    const endpoint = `${experiences}/${created.id}`;
    const read = async () => (await (await request.get(endpoint, { headers })).json()).draftVersion.definition;
    const definition = created.draftVersion.definition;
    const step = definition.steps[0];
    definition.steps = Array.from({ length: count }, (_, index) => ({ ...step, id: `measure_step_${index}`, label: `Step ${index + 1}` }));
    const saved = await request.patch(endpoint, { headers, data: { revision: created.draftVersion.revision, composition: definition } });
    expect(saved.status(), await saved.text()).toBe(200);
    const start = Date.now();
    await page.goto(`/experiences/${created.id}/edit`);
    const flow = page.getByRole("region", { name: "Experience flow canvas" });
    await expect(flow.locator('[data-rendered="true"]').first()).toBeVisible();
    const initiallyReadyMs = Date.now() - start;
    await expect(flow.locator(".flow-manual-canvas")).toHaveCount(0);
    const passive = await sample();
    const first = flow.getByRole("group", { name: "Step 1: Step 1", exact: true });
    const open = Date.now();
    await first.getByRole("button", { name: "Edit design", exact: true }).click();
    await expect(flow.locator('[data-editor-ready="true"]')).toHaveCount(1);
    const activateMs = Date.now() - open;
    const editor = flow.frameLocator(".flow-manual-canvas iframe");
    const heading = editor.locator('[data-movcues-content="heading"]').first();
    const selectedAt = Date.now();
    await heading.click();
    await expect(heading).toHaveAttribute("data-movcues-editor-selected", "block");
    const selectMs = Date.now() - selectedAt;
    const typeAt = Date.now();
    await heading.dblclick();
    await heading.press("ControlOrMeta+a");
    await heading.pressSequentially(`Measured step ${count}`);
    await expect(heading).toHaveText(`Measured step ${count}`);
    const typingMs = Date.now() - typeAt;
    await heading.press("Escape");
    await editor.getByRole("button", { name: "Split into columns" }).click();
    const resize = editor.getByRole("button", { name: "Resize columns", exact: true }).first();
    await expect(resize).toBeVisible();
    const resizeAt = Date.now();
    await resize.press("ArrowRight");
    const resizeMs = Date.now() - resizeAt;
    const editing = await sample();
    const navigationAt = Date.now();
    await flow.getByRole("button", { name: "Back to flow", exact: true }).click();
    await expect(flow.locator(".flow-manual-canvas")).toHaveCount(0);
    const navigateMs = Date.now() - navigationAt;
    await expect.poll(async () => (await read()).steps[0].content.heading).toBe(`Measured step ${count}`);
    expect((await read()).steps).toHaveLength(count);
    if (count === 5) {
      const second = flow.getByRole("group", { name: "Step 2: Step 2", exact: true });
      await second.getByRole("button", { name: "Edit design", exact: true }).click();
      await expect(flow.locator('[data-editor-ready="true"]')).toHaveCount(1);
      await heading.dblclick();
      await heading.press("ControlOrMeta+a");
      await heading.pressSequentially("Second independently edited step");
      await heading.press("Escape");
      const popup = page.waitForEvent("popup");
      await flow.getByRole("region", { name: "Focused design" }).getByRole("button", { name: "Live Editor", exact: true }).click();
      const live = await popup;
      await expect(live.locator("[data-movcues-experience]").getByText("Second independently edited step")).toBeVisible();
      await live.close();
      await flow.getByRole("button", { name: "Back to flow", exact: true }).click();
      const draft = await read();
      expect(draft.steps[0].content.heading).toBe("Measured step 5");
      expect(draft.steps[1].content.heading).toBe("Second independently edited step");
      expect(draft.steps[2].content.heading).toBe(step.content.heading);
      expect(draft.steps.map((value: { advance: unknown }) => value.advance)).toEqual(definition.steps.map((value: { advance: unknown }) => value.advance));
    }
    console.log("CANVAS_MEASUREMENT", JSON.stringify({ count, initiallyReadyMs, activateMs, selectMs, typingMs, resizeMs, navigateMs, passive, editing, activeEditors: 1 }));
  }
});
