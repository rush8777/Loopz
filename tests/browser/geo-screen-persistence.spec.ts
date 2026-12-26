import { expect, test } from "@playwright/test";

test("restores consent for collapsed and expanded docks across routes and reloads", async ({ page }) => {
  const token = `fixture.${Buffer.from(JSON.stringify({ exp: Date.now()/1000+3600 })).toString("base64url")}.fixture`;
  const session = { token, verified:false, conversationId:"conversation" };
  const scope = JSON.stringify(["site", "fixture", "v1", "visitor"]);
  await page.addInitScript(({ scope, session }) => sessionStorage.getItem("movcues:geo-screen:"+scope) || sessionStorage.setItem("movcues:geo-screen:"+scope, JSON.stringify({session,expiresAt:Date.now()+60000})), {scope,session});
  await page.route("**/public/sites/site/geo-agent/fixture/**", route => {
    const url = new URL(route.request().url());
    const current = new URL(url.searchParams.get("url") || "http://127.0.0.1/");
    if (url.pathname.endsWith("/conversations/conversation")) return route.fulfill({json:{messages:[],screen:current.pathname.includes("blocked") ? undefined : {page:current.pathname,revision:current.pathname},screenConsent:{consent:"grant",expiresAt:Date.now()+60000}}});
    return route.fulfill({status:204});
  });
  const mount = async () => page.evaluate(async () => {
    const { mountGeoAgent } = await import("/src/experiences/geoAgent/widget.ts" as string);
    (window as any).geoTest = mountGeoAgent({id:"fixture",versionId:"v1",configuration:{schemaVersion:1,persistence:"page",appearance:{name:"Geo",brandColor:"#2563eb",theme:"light",launcher:"icon",launcherLabel:"Geo",position:"bottom-right",welcome:"Hello",placeholder:"Ask",suggestions:[],presentation:"dock"}}},{apiBase:location.origin,siteId:"site",ownerKey:"visitor",onUnavailable(){}});
  });
  await page.goto("/tests/browser/fixture.html"); await mount();
  const control = page.locator(".screen-access");
  await expect(control).toHaveAttribute("aria-pressed","true");
  await expect(page.locator(".geo-dock-conversation")).toBeHidden();
  await page.evaluate(() => { history.pushState({},"","/tests/browser/blocked"); (window as any).geoTest.screenRouteChanged(); (window as any).geoTest.screenRouteVerified(); });
  await expect(control).toHaveAttribute("aria-label","Screen access unavailable");
  await page.evaluate(() => { history.pushState({},"","/tests/browser/allowed"); (window as any).geoTest.screenRouteChanged(); (window as any).geoTest.screenRouteVerified(); });
  await expect(control).toHaveAttribute("aria-pressed","true");
  await page.getByRole("textbox",{name:"Geo command"}).click();
  await expect(page.locator(".geo-dock-conversation")).toBeVisible();
  await page.evaluate(() => { history.pushState({},"","/tests/browser/another"); (window as any).geoTest.screenRouteChanged(); (window as any).geoTest.screenRouteVerified(); });
  await expect(control).toHaveAttribute("aria-pressed","true");
  await page.evaluate(() => addEventListener("popstate", () => { (window as any).geoTest.screenRouteChanged(); (window as any).geoTest.screenRouteVerified(); }));
  await page.goBack();
  await expect(control).toHaveAttribute("aria-pressed","true");
  await page.goForward();
  await expect(control).toHaveAttribute("aria-pressed","true");
  await page.goto("/tests/browser/fixture.html"); await mount();
  await expect(control).toHaveAttribute("aria-pressed","true");
});
