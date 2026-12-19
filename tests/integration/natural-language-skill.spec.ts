import { expect, test } from "@playwright/test";

const api = "http://127.0.0.1:4310";
const host = "http://127.0.0.1:4179";

test.skip(process.env.GEO_AGENT_INTEGRATION !== "true", "Requires the isolated Skill index worker");

test("creates, reviews and publishes a standalone Guide skill from the dashboard", async ({ page, request }) => {
  const email = `workflow-skill-${Date.now()}@example.test`;
  const password = "correct-horse-battery-staple";
  const account = await request.post(`${api}/auth/signup`, { data: { email, password } });
  expect(account.status(), await account.text()).toBe(201);
  const headers = { authorization: `Bearer ${(await account.json()).accessToken}` };
  const setup = await request.post(`${api}/auth/onboarding`, { headers, data: {
    workspaceName: "Skill QA", siteName: "Test host", domain: host,
  } });
  expect(setup.status(), await setup.text()).toBe(201);
  const { organization, site } = await setup.json();
  await request.post(`${api}/auth/onboarding/skip`, { headers });
  const root = `${api}/orgs/${organization.id}/sites/${site.id}`;
  const agent = await request.post(`${root}/experiences`, { headers, data: {
    name: "Billing assistant", kind: "widget", widgetType: "geo_agent", builderMode: "geo_agent",
  } });
  expect(agent.status(), await agent.text()).toBe(201);

  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/analytics$/);
  await page.goto("/experiences/geo-agents/skills");
  await page.getByRole("button", { name: "New natural-language skill" }).click();
  await page.getByRole("button", { name: "Enter details manually" }).click();
  await page.getByText("Advanced settings", { exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Find outstanding invoices");
  await page.getByLabel("Description", { exact: true }).fill("Find invoices with an unpaid balance.");
  await page.getByLabel("Instructions", { exact: true }).fill("Open Billing and select the Outstanding filter.");
  await page.getByLabel("Expected outcome").fill("Outstanding invoices appear.");
  await page.getByLabel("Example requests (one per line)").fill("Show my unpaid invoices");
  await page.getByLabel("Applicable page paths (one per line)").fill("/billing");
  await page.getByRole("button", { name: "Save skill draft" }).click();
  await expect(page.getByRole("checkbox", { name: /Find outstanding invoices Draft/ })).toBeDisabled();

  await expect(page.getByText("Draft saved.")).toBeVisible();
  await page.getByRole("button", { name: "Publish saved draft" }).click();
  await expect.poll(async () => {
    const response = await request.get(`${root}/agent-skills`, { headers });
    return (await response.json()).skills[0]?.status;
  }, { timeout: 15_000 }).toBe("ready");
  await page.getByRole("button", { name: "Refresh" }).click();
  const selection = page.getByRole("checkbox", { name: /Find outstanding invoices Ready/ });
  await expect(selection).toBeEnabled();
  await selection.check();
  await expect(selection).toBeChecked();

  await page.getByRole("combobox", { name: "Mode", exact: true }).selectOption("execute");
  await page.getByRole("button", { name: "Save skill draft" }).click();
  await expect(page.getByText("Draft saved.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Publish saved draft" })).toBeDisabled();
  const { skills } = await (await request.get(`${root}/agent-skills`, { headers })).json();
  expect(skills[0]).toMatchObject({ enabled: true, workflow: { mode: "guide" }, draft: { mode: "execute" } });
});
