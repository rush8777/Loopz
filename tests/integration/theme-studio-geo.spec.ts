import { expect, test } from "@playwright/test";

test("renders an inert Geo Agent preview from the Theme Studio registry", async ({ page, request }) => {
  const api = "http://127.0.0.1:4310";
  const email = `geo-theme-${Date.now()}@example.test`;
  const password = "correct-horse-battery-staple";
  const account = await (await request.post(api + "/auth/signup", { data: { email, password } })).json();
  const headers = { authorization: `Bearer ${account.accessToken}` };
  const onboarding = await request.post(api + "/auth/onboarding", { headers, data: {
    workspaceName: "Geo Theme QA", siteName: "Theme fixture", domain: "http://127.0.0.1:4179",
  } });
  expect(onboarding.status()).toBe(201);
  await request.post(api + "/auth/onboarding/skip", { headers });
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/analytics$/);
  const visitorRequests: string[] = [];
  page.on("request", value => { if (value.url().includes("/public/sites/") && value.url().includes("/geo-agent/")) visitorRequests.push(value.url()); });
  await page.goto("/experiences/themes");
  await expect(page.getByRole("heading", { name: "Theme Studio", exact: true })).toBeVisible();
  const frame = page.frameLocator('iframe[title="Geo Agent runtime preview"]');
  await expect(frame.getByRole("heading", { name: "Geo Agent", exact: true })).toBeVisible();
  await expect(frame.getByRole("textbox", { name: "Your message" })).toBeDisabled();
  await expect(frame.getByText("Open Billing and create a new invoice.")).toBeVisible();
  expect(visitorRequests).toEqual([]);
});
