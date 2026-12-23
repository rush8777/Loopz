import { expect, test } from "@playwright/test";

test("Geo Agent fits a mobile viewport and keeps its chat controls accessible during transitions", async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 550 });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });

  const token = `unused.${Buffer.from(JSON.stringify({ exp: Date.now() / 1000 + 3600 })).toString("base64url")}.unused`;
  const answer = { schemaVersion: 1, messageId: "reply", message: "Head to Billing to see your invoices.", citations: [] };
  await page.route("**/public/sites/site/geo-agent/geo/**", async route => {
    const { pathname } = new URL(route.request().url());
    if (pathname.endsWith("/session")) return route.fulfill({ json: { token, verified: false } });
    if (pathname.endsWith("/conversations")) return route.fulfill({ json: { conversationId: "conversation" } });
    if (pathname.endsWith("/messages")) {
      return route.fulfill({
        contentType: "application/x-ndjson",
        body: [
          JSON.stringify({ type: "delta", text: answer.message }),
          JSON.stringify({ type: "complete", result: answer }),
        ].join("\n"),
      });
    }
    return route.fulfill({ status: 204 });
  });

  await page.goto("/tests/browser/fixture.html");
  await page.evaluate(async () => {
    const moduleUrl = "/src/experiences/geoAgent/widget.ts";
    const { mountGeoAgent } = await import(moduleUrl);
    mountGeoAgent({
      id: "geo", versionId: "version",
      configuration: {
        schemaVersion: 1, persistence: "page",
        appearance: {
          name: "Geo Agent", brandColor: "#18181b", theme: "system", launcher: "label",
          launcherLabel: "Ask Geo", position: "bottom-right", welcome: "How can I help today?",
          placeholder: "Write a message", suggestions: ["Billing help", "Contact support"],
        },
      },
    }, { apiBase: location.origin, siteId: "site", ownerKey: "visitor", onUnavailable() {} });
  });

  const launcher = page.locator("[data-movcues-geo-agent] .launcher");
  const panel = page.getByRole("dialog", { name: "Geo Agent" });
  const section = page.locator("[data-movcues-geo-agent] section");
  const input = panel.getByRole("textbox", { name: "Your message" });
  const attribution = panel.getByRole("link", { name: "Movcues", exact: true });
  await expect(panel).toHaveCount(0);
  await expect(launcher).toHaveText("Ask Geo");
  await expect(launcher).toHaveAccessibleName("Ask Geo · Explore with Geo Agent");
  await expect(launcher.locator(".geo-mark img")).toBeVisible();
  await launcher.click();
  await expect(input).toBeFocused();
  await expect(panel.getByRole("button", { name: "Explore this page" })).toBeVisible();
  await panel.getByRole("button", { name: "Do it for me" }).click();
  await expect(input).toHaveValue("Do this for me: ");
  await input.clear();
  await expect(launcher).toHaveAttribute("aria-expanded", "true");
  await expect(launcher).toHaveAttribute("inert", "");
  await expect(launcher).toBeHidden();
  await expect(section).toHaveCSS("opacity", "1");
  await expect(section.locator(".guidance").first()).toBeHidden();
  await expect(section.locator(".guidance").last()).toBeHidden();
  const box = (await panel.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  expect(box.y + box.height).toBeLessThanOrEqual(550);
  await expect(attribution).toHaveAttribute("href", "https://movcues.com/");
  await expect(attribution).toHaveAttribute("target", "_blank");
  await expect(attribution).toHaveAttribute("rel", "noopener noreferrer");
  await context.route("https://movcues.com/", route => route.fulfill({ body: "Movcues" }));
  const [website] = await Promise.all([page.waitForEvent("popup"), attribution.click()]);
  await expect(website).toHaveURL("https://movcues.com/");
  await website.close();

  await expect(panel.getByRole("button", { name: "Send", exact: true })).toBeEnabled();
  await panel.getByRole("button", { name: "Billing help" }).click();
  await expect(panel.getByText(answer.message, { exact: true }).first()).toBeVisible();
  await expect(panel.getByRole("button", { name: "Helpful", exact: true }).locator("svg")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Unhelpful", exact: true }).locator("svg")).toBeVisible();
  await expect(section.locator(".messages")).toHaveCSS("scrollbar-width", "none");
  await panel.getByRole("button", { name: "New chat" }).click();
  await expect(panel.getByRole("button", { name: "Contact support" })).toBeVisible();
  const collapseAnimation = await input.evaluate(element => {
    element.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    const root = element.getRootNode() as ShadowRoot;
    const launcher = root.querySelector<HTMLElement>(".launcher")!;
    const animation = launcher.getAnimations().find(item => item.effect?.getTiming().duration === 500);
    return {
      panelDisplay: getComputedStyle(root.querySelector("section")!).display,
      keyframes: (animation?.effect as KeyframeEffect | undefined)?.getKeyframes(),
      labelAnimations: launcher.querySelector(".launcher-label")?.getAnimations().length,
    };
  });
  expect(collapseAnimation.panelDisplay).toBe("none");
  expect(collapseAnimation.keyframes?.map(frame => frame.offset)).toEqual([0, 0.3, 0.8, 1]);
  expect(collapseAnimation.labelAnimations).toBe(1);
  await expect(launcher).toBeFocused();
  await expect(launcher).toBeVisible();
  await expect(launcher).toHaveAttribute("aria-expanded", "false");
  await expect(section).toHaveAttribute("inert", "");
  await expect(section).toHaveCSS("display", "none");

  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await launcher.press("Enter");
  await expect(input).toBeFocused();
  await expect(section).toHaveCSS("transition-duration", "0s");
  await expect(section).toHaveCSS("background-color", "rgb(23, 28, 40)");
  await panel.getByRole("button", { name: "Close", exact: true }).click();
  await expect(section).toHaveCSS("display", "none");
});
