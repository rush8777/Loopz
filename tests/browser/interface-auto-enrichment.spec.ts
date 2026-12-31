import { test, expect } from "@playwright/test";
import { resolve } from "node:path";

test("scanner generates descriptions only on request and publishes signed staged controls", async ({ page }) => {
  const calls: { endpoint: string; body: any }[] = [];
  let version = 1, pending: string | undefined, enriched = false;
  const control = { id: "control", label: "Search reports", role: "textbox", selectors: ['[data-movcues-target="search-reports"]'], description: "Textbox labeled Search reports.", needsDescription: true, manuallyEdited: false, readable: false };
  await page.route("https://scan.example/**", async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/reports") return route.fulfill({ contentType: "text/html", body: '<main><input aria-label="Search reports" data-movcues-target="search-reports"></main>' });
    const endpoint = url.pathname.split("/").at(-1)!;
    const body = route.request().postDataJSON();
    calls.push({ endpoint, body });
    if (endpoint === "exchange") return route.fulfill({ json: { token: "session", version, route: "/reports", expiresAt: new Date(Date.now() + 60000).toISOString(), autoApprove: true, elements: [] } });
    expect(body.version).toBe(version);
    if (endpoint === "enrich") {
      expect(body.ids).toEqual(["control"]);
      return route.fulfill({ json: { suggestions: [{ id: control.id, description: "Find matching reports.", semantic: { goals: ["Find reports"], evidence: { kind: "inferred", id: control.id } }, proof: "proof" }], uncertain: [], tokens: 100 } });
    }
    if (endpoint === "preview") return route.fulfill({ json: {} });
    expect(body.pending).toBe(pending);
    pending = "revision-" + ++version;
    if (endpoint === "descriptions") {
      expect(body.changes[0].ai.proof).toBe("proof");
      enriched = true;
      return route.fulfill({ json: { version, pending, elements: [{ ...control, description: "Find matching reports.", provenance: "inferred", suggestedRisk: "low", needsDescription: false }] } });
    }
    expect(endpoint).toBe("draft");
    if (body.publish) expect(enriched).toBe(true);
    return route.fulfill({ json: { version, pending, automatic: !!body.publish, differences: { overflow: 0, ambiguous: 0 },
      matches: [{ index: 0, element: { ...control, ...(enriched && { description: "Find matching reports.", provenance: "inferred", needsDescription: false }), readable: !!body.publish } }] } });
  });
  await page.goto("https://scan.example/reports");
  await page.addScriptTag({ path: resolve("dist/sdk-interface-scan.js") });
  await page.evaluate(async () => { await (window as any).__movcuesInterfaceScanner__.start(location.origin, "launch"); });
  await page.getByRole("button", { name: "Scan", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "Include reviewed Search reports" })).toBeChecked();
  expect(calls.some(call => call.endpoint === "enrich")).toBe(false);
  await page.getByRole("button", { name: "Generate AI descriptions" }).click();
  await expect(page.getByText(/1 descriptions saved to draft/)).toBeVisible();
  await expect(page.locator('[data-risk-legend]')).toBeVisible();
  await expect(page.locator('path[data-risk="low"]')).toHaveAttribute("d", /^M/);
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByRole("button", { name: "Finish" })).toBeHidden();
  const actions = calls.filter(call => call.endpoint !== "preview");
  expect(actions.map(call => call.endpoint)).toEqual(["exchange", "draft", "enrich", "descriptions", "draft"]);
  expect(actions.at(-1)?.body).toMatchObject({ publish: true, complete: true });
});
