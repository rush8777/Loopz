import { test, expect } from "@playwright/test";
import { erpModules, erpOrigin, erpPage } from "../fixtures/inherited-erp";

test("ERP fixture exposes one thousand controls across real navigation routes", async ({ page }) => {
  await page.route(erpOrigin + "/erp/**", async route => {
    const name = new URL(route.request().url()).pathname.split("/").pop();
    const module = erpModules.find(item => item === name);
    await route.fulfill(module ? { contentType: "text/html", body: erpPage(module) } : { status: 404 });
  });
  for (const module of erpModules) {
    await page.goto(erpOrigin + "/erp/" + module);
    await expect(page.locator("a,input,button,select")).toHaveCount(50);
  }
  await page.getByRole("link", { name: "suppliers", exact: true }).click();
  await expect(page).toHaveURL(erpOrigin + "/erp/suppliers");
  await page.getByRole("searchbox").first().fill("Acme");
  await expect(page.locator("#results tr")).toHaveCount(1);
  await page.reload();
  await expect(page.locator("#results tr")).toHaveCount(1);
});
