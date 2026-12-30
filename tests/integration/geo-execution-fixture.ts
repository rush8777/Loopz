import { expect, test } from "@playwright/test";

const api = "http://127.0.0.1:4310";
const origin = "https://interface-fixture.example";
const end = "/interface-fixture/result";

export function registerGeoExecutionScenario(scenario: "standard" | "lost-observation" | "cross-page" | "policy" | "learned") {
  const loseObservation = scenario === "lost-observation";
  const learned = scenario === "learned";
  const start = learned ? "/interface-fixture/invoices" : "/interface-fixture/execute";
  const policy = scenario === "policy" || learned;
  const crossPage = scenario === "cross-page" || policy;
  test(learned ? "executes a workflow from a continuous scan without custom attributes or Skills" : policy ? "executes a cross-page workflow without a published Skill" : loseObservation ? "pauses an uncertain interaction without retrying it" : crossPage
    ? "restores the execution cursor for the next authorized control after full navigation"
    : "executes an approved browser workflow once and hands off the consequential step", async ({ page, context, request }) => {
    test.skip(process.env.GEO_EXECUTION_ENABLED !== "true", "Requires the isolated Geo execution rollout");
    test.skip(policy && process.env.GEO_EXECUTION_V2_ENABLED !== "true", "Requires V2 rollout");
    let blockedAnalytics = 0;
    const adapterRequests: string[] = [];
    page.on("request", request => {
      if (/\/(?:sdk-geo-execution|executionAdapter-)/.test(new URL(request.url()).pathname)) adapterRequests.push(request.url());
    });
    await context.route("https://interface-api.example/**", async route => {
      const url = route.request().url().replace("https://interface-api.example", api);
      if (route.request().method() === "POST" && new URL(url).pathname.endsWith("/events")) { blockedAnalytics++; return route.abort(); }
      await route.fulfill({ response: await route.fetch({ url }) });
    });
    await context.route(`${origin}/**`, async route => {
      const url = new URL(route.request().url());
      if (![start, end].includes(url.pathname)) {
        await route.fulfill({ response: await route.fetch({ url: url.href.replace(origin, "http://127.0.0.1:4179") }) });
        return;
      }
      await route.fulfill({ contentType: "text/html", body: `<!doctype html><meta charset="utf-8"><title>Invoice fixture</title><main>${
        url.pathname === start ? `<button type="button" data-testid="invoice-filter" aria-expanded="false">Invoice filter</button>
        <div role="listbox" hidden><button type="button" data-testid="outstanding" role="option" aria-selected="false">Outstanding</button></div>
        <input type="search" id="invoice-search" aria-label="Invoice search"><a id="billing-results" href="${end}">Billing results</a>`
        : `${crossPage ? '<input type="search" id="result-search" aria-label="Result search">' : ''}<button type="button" data-testid="save-invoice">Save invoice</button>`}</main>
        <script>
        const rememberCursor = (e) => {
          const cursor = document.querySelector('[data-movcues-geo-cursor]');
          const record = JSON.parse(sessionStorage.getItem('cursor-dispatches') || '[]');
          record.push({ target: e.target.dataset.testid || e.target.id, state: cursor?.dataset.state, count: document.querySelectorAll('[data-movcues-geo-cursor]').length });
          sessionStorage.setItem('cursor-dispatches', JSON.stringify(record));
        };
        document.querySelectorAll('[data-testid=invoice-filter],[data-testid=outstanding],#billing-results').forEach(el => el.addEventListener('click', rememberCursor));
        document.querySelector('#invoice-search')?.addEventListener('input', rememberCursor);
        document.querySelector('#result-search')?.addEventListener('input', e => { rememberCursor(e); sessionStorage.setItem('result-search', e.target.value); });
        const filter = document.querySelector('[data-testid=invoice-filter]');
        filter?.addEventListener('click', () => {
          sessionStorage.setItem('first-interaction-at', String(Date.now()));
          sessionStorage.setItem('filter-dispatches', String(Number(sessionStorage.getItem('filter-dispatches')) + 1));
          filter.setAttribute('aria-expanded', 'true');
          setTimeout(() => document.querySelector('[role=listbox]').hidden = false, 120);
        });
        document.querySelector('[role=option]')?.addEventListener('click', e => {
          e.currentTarget.setAttribute('aria-selected', 'true'); sessionStorage.setItem('status', 'Outstanding');
        });
        document.querySelector('#invoice-search')?.addEventListener('input', e => sessionStorage.setItem('search', e.target.value));
        document.querySelector('[data-testid=save-invoice]')?.addEventListener('click', () => sessionStorage.setItem('saved', 'true'));
        </script>
        ${loseObservation ? '<script src="/dist/sdk.min.js"></script>' : ""}
        <script type="module">
        const initialize = ${loseObservation ? 'config => window.analytics.init(config)' : '(await import("/dist/sdk.esm.js")).createAnalytics'};
        const id = new URL(location.href).searchParams.get("site") || sessionStorage.getItem("execution-site");
        sessionStorage.setItem("execution-site", id);
        initialize({siteId:id, endpoint:"https://interface-api.example", autocapture:{click:false,scroll:false,rageClick:false},queue:{maxWaitMs:100}});
        </script>` });
    });
    const account = await request.post(api + "/auth/signup", { data: { email: `execute-${Date.now()}@example.test`, password: "correct-horse-battery-staple" } });
    const headers = { authorization: `Bearer ${(await account.json()).accessToken}` };
    const setup = await request.post(api + "/auth/onboarding", { headers, data: { workspaceName: "Geo execution", siteName: "Invoice fixture", domain: origin } });
    expect(setup.status(), await setup.text()).toBe(201);
    const { organization, site } = await setup.json();
    const root = `${api}/orgs/${organization.id}/sites/${site.id}`;
    await request.post(api + "/__test__/execution-site/" + site.id);
    const control = (label: string, role: string, selector: string, description: string, destination?: string) => ({
      id: crypto.randomUUID(), label, role, description, category: "Controls", readable: true, selectors: [`[${["invoice-search", "result-search", "billing-results"].includes(selector) ? "id" : "data-testid"}="${selector}"]`], ...(destination && { destination }),
    });
    const filter = control("Invoice filter", "button", "invoice-filter", "Reveals the Outstanding option.");
    const status = control("Outstanding", "option", "outstanding", "Filters the results shown on this page.");
    const search = control("Invoice search", "textbox", "invoice-search", "Filters the displayed invoices.");
    const billing = control("Billing results", "link", "billing-results", "Opens the results page.", end);
    const save = control("Save invoice", "button", "save-invoice", "Persists an invoice.");
    const resultSearch = control("Result search", "textbox", "result-search", "Filters the displayed results.");
    const approvedPages = new Map<string, { id: string; revision: string }>();
    if (learned) {
      const interfaceRoot = root + "/knowledge/interface";
      const startScan = await request.post(interfaceRoot + "/learn", { headers, data: { url: origin + end } });
      expect(startScan.status(), await startScan.text()).toBe(201);
      const launch = new URL((await startScan.json()).launchUrl);
      launch.searchParams.set("site", site.siteId);
      const opened = page.waitForEvent("popup");
      await page.evaluate(() => { window.open("about:blank", "_blank")!.opener = null; });
      const scanPage = await opened;
      await scanPage.goto(launch.href);
      const scanner = scanPage.locator("[data-movcues-editor]");
      await expect(scanner.locator("[data-status]")).toHaveText("Draft saved", { timeout: 20000 });
      await scanPage.goto(origin + start);
      await scanPage.getByRole("button", { name: "Save page" }).click();
      await expect(scanner.locator("[data-scan]")).toBeVisible();
      await expect(scanner.locator("[data-status]")).toHaveText("Draft saved", { timeout: 20000 });
      const closed = scanPage.waitForEvent("close");
      const stopped = scanPage.waitForResponse(response => response.url().endsWith("/stop"));
      await scanner.locator("[data-finish]").click();
      await stopped;
      await closed;
      const { pages } = await (await request.get(interfaceRoot + "/pages", { headers })).json();
      const controls = [];
      for (const entry of pages) {
        const endpoint = interfaceRoot + "/pages/" + entry.id;
        const { page: { draft, version } } = await (await request.get(endpoint, { headers })).json();
        const selected = draft.elements.filter((element: { label: string }) =>
          [billing.label, search.label, resultSearch.label].includes(element.label));
        for (const element of selected) {
          expect(element.selectors.length).toBeGreaterThan(0);
          if (element.label === billing.label) expect(element.destination).toBe(end);
        }
        const updated = await request.patch(endpoint, { headers, data: { version, draft: {
          ...draft, liveEnabled: true, elements: draft.elements.map((element: { id: string }) => ({ ...element, readable: selected.includes(element) })),
        } } });
        expect(updated.status(), await updated.text()).toBe(200);
        const approved = await request.post(endpoint + "/approve", { headers, data: { version: version + 1 } });
        expect(approved.status(), await approved.text()).toBe(200);
        const { page: active } = await (await request.get(endpoint, { headers })).json();
        for (const element of selected) {
          const input = element.role === "textbox";
          controls.push({ siteId: site.id, pageId: entry.id, risk: "low", rule: {
            page: entry.route, targetId: element.id, interfaceRevision: active.revision, allowedValues: [],
            operation: input ? "type" : "navigate", ...(input && { inputName: element.label, valuePolicy: "visitor_text" }),
          } });
        }
      }
      const data = { revision: null, policy: { enabled: true, controls, denied: [],
        websites: [{ siteId: site.id, navigation: true, inputs: true, autoApprove: false }] } };
      const saved = await request.put(interfaceRoot + "/execution-policy", { headers, data });
      expect(saved.status(), await saved.text()).toBe(200);
    }
    if (!learned) for (const [route, elements] of [[end, crossPage ? [resultSearch, save] : [save]], [start, [filter, status, search, billing]]] as const) {
      const registered = await request.post(root + "/knowledge/interface/pages", { headers, data: { name: route === start ? "Invoice controls" : "Invoice results", route, url: origin + route } });
      expect(registered.status(), await registered.text()).toBe(201);
      const { page: entry } = await registered.json();
      const endpoint = root + "/knowledge/interface/pages/" + entry.id;
      const { page: { draft } } = await (await request.get(endpoint, { headers })).json();
      const updated = await request.patch(endpoint, { headers, data: { version: 1, draft: { ...draft, liveEnabled: true, elements } } });
      expect(updated.status(), await updated.text()).toBe(200);
      const approved = await request.post(endpoint + "/approve", { headers, data: { version: 2 } });
      expect(approved.status(), await approved.text()).toBe(200);
      const { page: active } = await (await request.get(endpoint, { headers })).json();
      approvedPages.set(route, active);
    }
    let id: string | undefined;
    if (policy && !learned) {
      const rule = (route: string, target: typeof filter, operation: string, inputName?: string) => ({ siteId: site.id, pageId: approvedPages.get(route)!.id,
        risk: "low", rule: { page: route, targetId: target.id, interfaceRevision: approvedPages.get(route)!.revision, operation, allowedValues: [], ...(inputName && { valuePolicy: "visitor_text", inputName }) } });
      const data = { revision: null, policy: { enabled: true, controls: [rule(start, search, "type", search.label), rule(start, billing, "navigate"), rule(end, resultSearch, "type", resultSearch.label)], denied: [] } };
      const saved = await request.put(root + "/knowledge/interface/execution-policy", { headers, data });
      expect(saved.status(), await saved.text()).toBe(200);
      const stale = await request.put(root + "/knowledge/interface/execution-policy", { headers, data });
      expect(stale.status()).toBe(409);
      const invalid = await request.put(root + "/knowledge/interface/execution-policy", { headers, data: { ...data, revision: (await saved.json()).revision,
        policy: { ...data.policy, controls: [{ ...data.policy.controls[0], rule: { ...data.policy.controls[0].rule, targetId: crypto.randomUUID() } }] } } });
      expect(invalid.status()).toBe(422);
    } else if (!learned) {
    const workflowRoot = root + "/agent-skills/workflows";
    const created = await request.post(workflowRoot, { headers, data: {
      metadata: { name: "Invoice browser fixture", description: "Find invoice results", intentExamples: ["Run the authorized invoice fixture"] },
      instructions: "Open the invoice filter, select Outstanding, filter with the approved search, open Billing results and ask the visitor to save.",
      expectedOutcome: "The invoice results appear.", mode: "execute", pages: crossPage ? [start, end] : [start],
      scope: [
        [filter, "click", []], [status, "select", ["Outstanding"]], [search, "type", ["Acme"]], [billing, "navigate", []],
        ...(crossPage ? [[resultSearch, "type", ["Summary"]]] : []),
      ].map(([target, operation, allowedValues]) => ({ page: target === resultSearch ? end : start, targetId: (target as typeof filter).id, operation, allowedValues, reviewed: true })),
    } });
    expect(created.status(), await created.text()).toBe(201);
    id = (await created.json()).id;
    const loadSkill = async () => (await (await request.get(root + "/agent-skills", { headers })).json()).skills.find((item: { id: string }) => item.id === id);
    const approved = await request.put(`${workflowRoot}/${id}`, { headers, data: { action: "publish", draftRevision: (await loadSkill()).draftRevision } });
    expect(approved.status(), await approved.text()).toBe(200);
    await expect.poll(async () => (await loadSkill()).status, { timeout: 15_000 }).toBe("ready");
    }
    const agent = await request.post(root + "/experiences", { headers, data: { kind: "widget", widgetType: "geo_agent", name: "Geo", builderMode: "geo_agent" } });
    expect(agent.status(), await agent.text()).toBe(201);
    const widget = await agent.json();
    widget.draftVersion.definition.geoAgent.skillIds = id ? [id] : [];
    widget.draftVersion.definition.geoAgent.guidance = { enabled: true, collapseOnStart: true, reopenOnEnd: true };
    const edited = await request.patch(`${root}/experiences/${widget.id}`, { headers, data: { definition: widget.draftVersion.definition, revision: widget.draftVersion.revision } });
    expect(edited.status(), await edited.text()).toBe(200);
    const { draftVersion } = await edited.json();
    const published = await request.post(`${root}/experiences/${widget.id}/publish`, { headers, data: { draftVersionId: draftVersion.id, revision: draftVersion.revision } });
    expect(published.status(), await published.text()).toBe(200);

    const calls = async () => (await (await request.get(api + "/__test__/geo-model-calls")).json()).calls as number;
    const operations: string[] = [];
    let retryStatus = 0;
    let staleStatus = 0;
    let missingConsentStatus = 0;
    let invalidClarificationStatus = 0;

    let started = 0;
    const requestCounts: Record<string, number> = {};
    const claimLatencies: number[] = [];
    await page.route("https://interface-api.example/**/task?*", async route => {
      const body = route.request().postDataJSON();
      const url = route.request().url().replace("https://interface-api.example", api);
      requestCounts[body.event] = (requestCounts[body.event] ?? 0) + 1;
      const sent = Date.now();
      if (loseObservation && body.event === "observe") return route.abort();
      if (body.event === "accept") {
        const denied = await route.fetch({ url, postData: { ...body, executionConsent: undefined } });
        missingConsentStatus = denied.status();
      }
      if (body.event === "clarify") {
        const rejected = await route.fetch({ url, postData: { ...body, clarificationId: "another-task" } });
        invalidClarificationStatus = rejected.status();
      }
      const response = await route.fetch({ url });
      if (body.event === "claim_operation" && response.ok()) {
        operations.push((await response.json()).action);
        claimLatencies.push(Date.now() - sent);
        if (operations.length === 1) {

          staleStatus = (await route.fetch({ url, postData: { ...body, revision: body.revision + 1 } })).status();
        }
        if (operations.length === 1) retryStatus = (await route.fetch({ url: route.request().url().replace("https://interface-api.example", api) })).status();
      }
      await route.fulfill({ response });
    });
    await page.goto(`${origin}${start}?site=${site.siteId}`);
    const command = page.getByRole("textbox", { name: "Geo command" });
    await expect(command.or(page.getByRole("button", { name: "Explore with Geo Agent" }))).toBeVisible();
    const dockFirst = await command.isVisible();
    if (dockFirst) {
      await page.getByRole("button", { name: "Turn on screen access" }).click();
      await page.getByRole("button", { name: "Allow for this website" }).click();
      await expect(page.getByRole("button", { name: "Turn off screen access" })).toBeVisible();
    } else await page.getByRole("button", { name: "Explore with Geo Agent" }).click();
    const composer = dockFirst ? command : page.getByRole("textbox", { name: "Your message" });
    const before = await calls();
    await composer.fill(policy ? "Set Invoice search to Acme, open Billing results, set Result search to Summary." : loseObservation ? "Run the authorized invoice fixture" : crossPage ? "Run and confirm the cross-page authorized invoice fixture" : "Run and confirm the authorized invoice fixture");
    await composer.press("Enter");
    const dock = page.getByRole("region", { name: "Geo guidance dock" });
    const chat = page.getByRole("dialog", { name: "Geo Agent" });
    await expect(page.getByRole("button", { name: "Review execution" })).toBeVisible();
    const planned = await calls();
    expect(adapterRequests).toEqual([]);
    const cursor = page.locator("[data-movcues-geo-cursor]");
    await expect(cursor).toHaveCount(0);
    expect(await page.evaluate(() => sessionStorage.getItem("filter-dispatches"))).toBeNull();
    await page.getByRole("button", { name: "Review execution" }).click();
    await expect(chat).toBeHidden();
    await expect(page.getByRole("button", { name: "Explore with Geo Agent" })).toBeHidden();
    await expect(page.getByRole("button", { name: "Allow for this website" })).toBeHidden();
    await dock.getByRole("button", { name: "Allow Geo to act" }).click();
    const consent = dock.getByRole("button", { name: "Allow for this website" });
    await expect(cursor).toHaveCount(0);
    started = Date.now();
    if (!dockFirst) await consent.click();
    if (policy) {
      await expect(page).toHaveURL(new RegExp(end + "$"));
      await expect(dock).toContainText("Execution completed.");
      const elapsedMs = Date.now() - started;
      expect(await page.evaluate(() => ({ search: sessionStorage.getItem("search"), result: sessionStorage.getItem("result-search"), saved: sessionStorage.getItem("saved") }))).toEqual({ search: "Acme", result: "Summary", saved: null });
      expect(operations).toEqual(["type", "navigate", "type"]);
      expect(await calls()).toBe(planned);
      expect(retryStatus).toBe(409);
      expect(staleStatus).toBe(409);
      expect(missingConsentStatus).toBe(403);
      await expect(cursor).toHaveCount(0);
      console.info("V2 policy fixture", { elapsedMs, claimLatencies, requestCounts, modelCalls: planned - before, operations });
      await context.unrouteAll({ behavior: "wait" });
      return;
    }
    if (loseObservation) {
      await expect(dock).toContainText("Couldn’t verify the next step.");
      await expect(cursor).toHaveCount(0);
      await dock.getByRole("button", { name: "Pause guidance" }).click();
      await expect(dock).toContainText("Interaction unverified");
      await expect(dock.getByRole("button", { name: "Resume execution" })).toHaveCount(0);
      expect(await page.evaluate(() => sessionStorage.getItem("filter-dispatches"))).toBe("1");
      expect(operations).toEqual(["click"]);
      expect(adapterRequests).toHaveLength(1);
      await dock.getByRole("button", { name: "Take control" }).click();
      await expect(dock.getByRole("button", { name: "Take control" })).toHaveCount(0);
      expect(await page.evaluate(() => sessionStorage.getItem("filter-dispatches"))).toBe("1");
      await dock.getByRole("button", { name: "Cancel task" }).click();
      await expect(dock).toContainText("Guidance cancelled.");
      expect(operations).toEqual(["click"]);
      await context.unrouteAll({ behavior: "wait" });
      return;
    }
    await expect(dock).toHaveAttribute("data-state", "clarification");
    await expect(cursor).toHaveCount(0);
    await expect(chat).toBeHidden();
    expect(operations).toEqual(["click", "select"]);
    expect(await page.evaluate(() => sessionStorage.getItem("search"))).toBeNull();
    await dock.getByRole("button", { name: "Pause guidance" }).click();
    await expect(dock).toHaveAttribute("data-state", "paused");
    await expect(cursor).toHaveCount(0);
    expect(operations).toEqual(["click", "select"]);
    await dock.getByRole("button", { name: "Resume execution" }).click();
    await expect(dock).toHaveAttribute("data-state", "clarification");
    await expect(cursor).toHaveCount(0);
    await dock.getByRole("button", { name: "Use “Acme”" }).click();
    await expect(dock.getByRole("button", { name: "Use “Acme”" })).toBeHidden();
    await expect(page).toHaveURL(new RegExp(end + "$"));
    await expect(page.locator("[data-movcues-guidance-instruction]")).toContainText("Save invoice");
    await expect(dock).toHaveAttribute("data-state", "intervention");
    await expect(cursor).toHaveCount(0);
    expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem("cursor-dispatches") || "[]"))).toEqual(
      ["invoice-filter", "outstanding", "invoice-search", "billing-results", ...(crossPage ? ["result-search"] : [])].map(target => ({ target, state: "dispatch", count: 1 })));
    const handoffMs = Date.now() - started;
    await expect(chat).toBeHidden();
    expect(await page.evaluate(() => ({ count: sessionStorage.getItem("filter-dispatches"), status: sessionStorage.getItem("status"),
      search: sessionStorage.getItem("search"), saved: sessionStorage.getItem("saved") }))).toEqual({ count: "1", status: "Outstanding", search: "Acme", saved: null });
    expect(operations).toEqual(["click", "select", "type", "navigate", ...(crossPage ? ["type"] : [])]);
    expect(adapterRequests).toHaveLength(crossPage ? 2 : 1);
    expect(await page.evaluate(() => sessionStorage.getItem("result-search"))).toBe(crossPage ? "Summary" : null);
    expect(retryStatus).toBe(409);
    expect(staleStatus).toBe(409);
    expect(missingConsentStatus).toBe(403);
    expect(invalidClarificationStatus).toBe(409);
    expect(await calls()).toBe(planned);
    await page.getByRole("button", { name: "Save invoice" }).click();
    await dock.getByRole("button", { name: "Continue" }).click();
    await expect(dock).toContainText("Execution completed.");
    await expect(cursor).toHaveCount(0);
    await dock.getByRole("button", { name: "Dismiss", exact: true }).click();
    await expect(page.getByRole("button", { name: "Explore with Geo Agent" })).toBeVisible();
    expect(blockedAnalytics).toBeGreaterThan(0);
    const firstInteractionMs = (await page.evaluate(() => Number(sessionStorage.getItem("first-interaction-at")))) - started;
    console.info("Execute fixture", { elapsedMs: Date.now() - started, handoffMs, firstInteractionMs, claimLatencies, requestCounts,
      operations, blockedAnalytics, modelCalls: planned - before });
    await context.unrouteAll({ behavior: "wait" });
  });
}
