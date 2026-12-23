import { expect, test } from "@playwright/test";

test("Geo keeps clarification, consent and long instructions separate from its compact task dock", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 550 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/tests/browser/fixture.html");
  await page.evaluate(async () => {
    const dockModule = "/src/experiences/geoAgent/taskDock.ts", companionModule = "/src/experiences/geoAgent/companion.ts";
    const { GeoTaskDock, taskDockCss } = await import(dockModule);
    const { companionCss } = await import(companionModule);
    const host = document.createElement("div");
    host.id = "dock-test";
    const root = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `:host{--brand:#2563eb;--on-brand:white;--bg:white;--ink:#17233b;--surface:#f3f5fa;--border:#dbe4ef;--muted:#69788f} *{box-sizing:border-box} [hidden]{display:none!important} ${companionCss} ${taskDockCss}`;
    const calls: string[] = [];
    const controller = {
      active: true, working: false, preparing: false, awaitingExecutionConsent: false, dockIssue: "",
      task: { status: "guiding", instruction: "Create a workflow by opening the workflow editor and choosing the relevant template.", execution: true },
      updateTask: (event: string) => calls.push(event),
      authorizeOffer: () => calls.push("authorize"), cancelOffer: () => calls.push("cancel"),
      answerClarification: (id: string, choice: string) => calls.push(`${id}:${choice}`),
    };
    const dock = new GeoTaskDock((button: HTMLButtonElement, label: string) => { button.setAttribute("aria-label", label); button.title = label; }, (label: string) => { const button = document.createElement("button"); button.textContent = label; return button; });
    const render = () => dock.render({ controller, screen: { state: "enabled" }, prompting: false, highlighting: false, cancelWalkthrough() {}, requestScreen() {}, revokeScreen() { calls.push("revoke"); } } as any);
    root.append(style, dock.element); document.body.append(host); render();
    Object.assign(window, { dockTest: { controller, render, calls } });
  });
  const dock = page.locator("#dock-test .geo-dock");
  const row = dock.locator(".geo-dock-row");
  const prompt = dock.locator(".geo-dock-expanded");
  const initial = (await row.boundingBox())!;
  expect(initial.height).toBeLessThanOrEqual(46);
  expect(initial.x).toBeGreaterThanOrEqual(0);
  expect(initial.x + initial.width).toBeLessThanOrEqual(320);
  await expect(prompt).toBeHidden();
  await dock.getByRole("button", { name: "Task details" }).click();
  await expect(prompt.getByText("Create a workflow by opening", { exact: false })).toBeVisible();
  await page.evaluate(() => { const { controller, render } = (window as any).dockTest; controller.task.clarification = { id: "workspace", prompt: "Which workspace should I use?", choices: [{ id: "sales", label: "Sales team" }, { id: "ops", label: "Operations" }] }; render(); });
  await expect(prompt.getByText("Which workspace should I use?")).toBeVisible();
  expect((await row.boundingBox())!.height).toBe(initial.height);
  expect((await prompt.boundingBox())!.y + (await prompt.boundingBox())!.height).toBeLessThan(initial.y);
  await prompt.getByRole("button", { name: "Sales team" }).click();
  expect(await page.evaluate(() => (window as any).dockTest.calls)).toContain("workspace:sales");
  await page.evaluate(() => { const { controller, render } = (window as any).dockTest; delete controller.task.clarification; controller.awaitingExecutionConsent = true; render(); });
  await expect(prompt.getByRole("button", { name: "Allow Geo to act" })).toBeVisible();
  await prompt.getByRole("button", { name: "Allow Geo to act" }).click();
  expect(await page.evaluate(() => (window as any).dockTest.calls)).toContain("authorize");
  await page.evaluate(() => { const { controller, render } = (window as any).dockTest; controller.awaitingExecutionConsent = false; controller.working = true; render(); });
  await expect(dock.locator(".geo-mark")).toHaveAttribute("data-working", "true");
  await dock.getByRole("button", { name: "More task controls" }).click();
  await dock.getByRole("button", { name: "Turn off screen access" }).click();
  expect(await page.evaluate(() => (window as any).dockTest.calls)).toContain("revoke");
});
