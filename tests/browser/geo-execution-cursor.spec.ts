import { expect, test } from "@playwright/test";

const cursor = "[data-movcues-geo-cursor]";
const fixture = "/tests/browser/geo-execution-cursor.html";

test("renders the real execution cursor for text, number and native selection", async ({ page }, testInfo) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const { executeOperation } = await import("/src/experiences/geoAgent/executionAdapter.ts" as string);
    const { reader } = await import("/src/experiences/interfaceKnowledge/reader.ts" as string);
    const items = [
      ["search", "Search", "textbox", "type", "Acme"],
      ["quantity", "Quantity", "textbox", "type", "25"],
      ["status", "Status", "combobox", "select", "open"],
    ];
    const results = [];
    for (const [id, label, role, action, value] of items) {
      const target = { label, role, selectors: ['[data-testid="' + id + '"]'] };
      const element = document.querySelector<HTMLInputElement | HTMLSelectElement>(target.selectors[0])!;
      const events: object[] = [];
      let dispatchMs = 0;
      const start = performance.now();
      element.addEventListener("input", () => {
        dispatchMs = Math.round(performance.now() - start);
        const pointer = document.querySelector<HTMLElement>("[data-movcues-geo-cursor]")!;
        const rect = element.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
        events.push({ value: element.value, state: pointer?.dataset.state, focused: document.activeElement === element,
          nonIntercepting: hit === element || element.contains(hit), count: document.querySelectorAll("[data-movcues-geo-cursor]").length });
      });
      const outcome = await executeOperation({ id, target, expected: target, action, value, completion: "local_value",
        expiresAt: Date.now() + 5000, highlightActionId: id }, reader, new AbortController().signal, () => true);
      results.push({ outcome, events, dispatchMs, elapsed: Math.round(performance.now() - start), remaining: document.querySelectorAll("[data-movcues-geo-cursor]").length });
    }
    return results;
  });
  for (const [i, value] of ["Acme", "25", "open"].entries()) {
    expect(result[i].outcome).toBe("local");
    expect(result[i].events).toEqual([{ value, state: "dispatch", focused: i < 2, nonIntercepting: true, count: 1 }]);
    expect(result[i].remaining).toBe(0);
  }
  console.info("Cursor operation timings", result.map(r => ({ dispatchMs: r.dispatchMs, totalMs: r.elapsed })));

  await page.evaluate(async () => {
    const { executeOperation } = await import("/src/experiences/geoAgent/executionAdapter.ts" as string);
    const { reader } = await import("/src/experiences/interfaceKnowledge/reader.ts" as string);
    const target = { label: "Search", role: "textbox", selectors: ['[data-testid="search"]'] };
    void executeOperation({ id: "demo", target, expected: target, action: "type", value: "Geo",
      completion: "local_value", expiresAt: Date.now() + 5000, highlightActionId: "demo" }, reader, new AbortController().signal, () => true);
  });
  await expect(page.locator(cursor)).toHaveCSS("visibility", "visible");
  await page.screenshot({ path: testInfo.outputPath("geo-visible-cursor.png") });
  await expect(page.locator(cursor)).toHaveCount(0);
});

for (const interruption of ["remove", "replace", "abort", "authorization", "focus-replace"]) {
  test("does not dispatch after " + interruption, async ({ page }) => {
    await page.goto(fixture);
    const result = await page.evaluate(async interruption => {
      const { executeOperation } = await import("/src/experiences/geoAgent/executionAdapter.ts" as string);
      const { reader } = await import("/src/experiences/interfaceKnowledge/reader.ts" as string);
      const target = { label: "Search", role: "textbox", selectors: ['[data-testid="search"]'] };
      const field = document.querySelector<HTMLInputElement>(target.selectors[0])!;
      let dispatches = 0, allowed = true;
      document.addEventListener("input", () => dispatches++);
      const controller = new AbortController();
      if (interruption === "focus-replace") field.addEventListener("focus", () => field.replaceWith(field.cloneNode()));
      const promise = executeOperation({ id: "interrupted", target, expected: target, action: "type", value: "Acme",
        completion: "local_value", expiresAt: Date.now() + 5000, highlightActionId: "interrupted" }, reader, controller.signal, () => allowed);
      if (interruption !== "focus-replace") setTimeout(() => {
        if (interruption === "remove") field.remove();
        if (interruption === "replace") field.replaceWith(field.cloneNode());
        if (interruption === "abort") controller.abort();
        if (interruption === "authorization") allowed = false;
      }, 45);
      return { outcome: await promise, dispatches, fieldValue: field.value, cursors: document.querySelectorAll("[data-movcues-geo-cursor]").length };
    }, interruption);
    expect(result).toEqual({ outcome: "unknown", dispatches: 0, fieldValue: "", cursors: 0 });
  });
}

test("reduced motion skips cursor travel and still performs the authorized interaction", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const { executeOperation } = await import("/src/experiences/geoAgent/executionAdapter.ts" as string);
    const { reader } = await import("/src/experiences/interfaceKnowledge/reader.ts" as string);
    const target = { label: "Search", role: "textbox", selectors: ['[data-testid="search"]'] };
    const start = performance.now();
    const outcome = await executeOperation({ id: "reduced", target, expected: target, action: "type", value: "Acme",
      completion: "local_value", expiresAt: Date.now() + 5000, highlightActionId: "reduced" }, reader, new AbortController().signal, () => true);
    return { outcome, elapsed: performance.now() - start };
  });
  expect(result.outcome).toBe("local");
  expect(result.elapsed).toBeLessThan(180);
  await expect(page.locator(cursor)).toHaveCount(0);
});

test("follows a moving target and does not report a reverted value as verified", async ({ page }) => {
  await page.goto(fixture);
  const result = await page.evaluate(async () => {
    const { executeOperation } = await import("/src/experiences/geoAgent/executionAdapter.ts" as string);
    const { reader } = await import("/src/experiences/interfaceKnowledge/reader.ts" as string);
    const target = { label: "Search", role: "textbox", selectors: ['[data-testid="search"]'] };
    const input = document.querySelector<HTMLInputElement>(target.selectors[0])!;
    let aligned = false, dispatches = 0, verified = false;
    const observer = new MutationObserver(() => {
      if (document.querySelector('[data-movcues-geo-cursor][data-state="verified"]')) verified = true;
    });
    observer.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["data-state"] });
    input.addEventListener("input", () => {
      dispatches++;
      const rect = input.getBoundingClientRect();
      const cursor = document.querySelector<HTMLElement>("[data-movcues-geo-cursor]")!;
      const position = new DOMMatrixReadOnly(getComputedStyle(cursor).transform);
      aligned = Math.abs(position.m41 - (rect.left + rect.width / 2)) < 1 &&
        Math.abs(position.m42 - (rect.top + rect.height / 2)) < 1;
      input.value = ""; // The application rejects the input.
    });
    const promise = executeOperation({ id: "moving", target, expected: target, action: "type", value: "Acme",
      completion: "local_value", expiresAt: Date.now() + 5000, highlightActionId: "moving" }, reader, new AbortController().signal, () => true);
    setTimeout(() => { input.style.transform = "translate(35px, 15px)"; }, 45);
    const outcome = await promise;
    observer.disconnect();
    return { outcome, dispatches, aligned, verified };
  });
  expect(result).toEqual({ outcome: "unknown", dispatches: 1, aligned: true, verified: false });
  await expect(page.locator(cursor)).toHaveCount(0);
});
