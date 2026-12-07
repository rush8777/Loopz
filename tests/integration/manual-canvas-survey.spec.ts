import { expect, test } from "@playwright/test";

const api = "http://127.0.0.1:4310";
const host = "http://127.0.0.1:4179";

test("structured survey fields and branching retain IDs and submit through the real SDK", async ({ page, context, request }) => {
  await context.route(url => url.hostname !== "127.0.0.1", route => route.abort());
  const email = `manual-survey-${Date.now()}@example.test`;
  const password = "correct-horse-battery-staple";
  const { accessToken } = await (await request.post(api + "/auth/signup", { data: { email, password } })).json();
  const headers = { authorization: `Bearer ${accessToken}` };
  const { organization, site } = await (await request.post(api + "/auth/onboarding", {
    headers, data: { workspaceName: "Survey editor", siteName: "Survey", domain: host },
  })).json();
  await request.post(api + "/auth/onboarding/skip", { headers });
  const base = `${api}/orgs/${organization.id}/sites/${site.id}/experiences`;
  const buildUrl = `${host}/tests/integration/host.html?site=${site.siteId}`;
  const response = await request.post(base, { headers, data: {
    kind: "widget", widgetType: "survey", builderMode: "onsite", buildUrl, template: "blank",
    name: "Canvas feedback", useBuildPageAsTarget: false,
  } });
  expect(response.status(), await response.text()).toBe(201);
  const created = await response.json();
  const initial = created.draftVersion.definition.survey;
  const questionId = initial.steps[0].questions[0].id;
  const endpoint = `${base}/${created.id}`;
  const read = async () => (await (await request.get(endpoint, { headers })).json()).draftVersion;
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/analytics$/);
  await page.goto(`/experiences/${created.id}/edit`);
  const canvas = page.getByRole("region", { name: "Experience flow canvas" });
  await canvas.locator(".flow-card-name").first().click();
  await expect(canvas.getByRole("button", { name: "Live Editor", exact: true })).toHaveCount(2);
  await expect(canvas.locator(".flow-manual-canvas")).toHaveCount(0);
  const fields = page.getByRole("region", { name: "Survey content" });
  const label = fields.getByLabel("Question label", { exact: true }).first();
  await label.fill("How easy was the new setup?");
  await label.press("Tab");
  await expect.poll(async () => (await read()).definition.survey.steps[0].questions[0].label).toBe("How easy was the new setup?");
  await canvas.getByLabel("Default destination").selectOption("submit");
  await canvas.getByRole("button", { name: "Apply branching", exact: true }).click();
  await expect.poll(async () => (await read()).definition.survey.steps[0].branching?.defaultNextStepId).toBe("submit");
  const draft = await read();
  expect(draft.definition.survey.steps.map((step: { id: string }) => step.id)).toEqual(initial.steps.map((step: { id: string }) => step.id));
  expect(draft.definition.survey.steps[0].questions[0]).toMatchObject({ id: questionId, required: true });
  const published = await request.post(endpoint + "/publish", { headers, data: { draftVersionId: draft.id, revision: draft.revision } });
  expect(published.status(), await published.text()).toBe(200);

  const visitor = await context.newPage();
  await visitor.goto(buildUrl);
  const survey = visitor.locator("[data-movcues-experience]");
  await expect(survey.getByText("How easy was the new setup?", { exact: false })).toBeVisible();
  await survey.getByRole("button", { name: "5", exact: true }).click();
  await survey.getByRole("button", { name: "Submit feedback" }).click();
  await expect(survey).toHaveCount(0);
  await expect.poll(async () => {
    const report = await (await request.get(`${api}/__test__/analytics/${created.id}`)).json();
    return report.responses[0]?.answers[questionId];
  }).toBe(5);
});
