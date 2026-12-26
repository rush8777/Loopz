import { TextDecoderStream } from "node:stream/web";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountGeoAgent } from "../src/experiences/geoAgent/widget";
import type { DeliveredGeoAgent, GeoAgentRuntime } from "../src/experiences/geoAgent/types";

const appearance = { name: "Geo Agent", brandColor: "#2563eb", theme: "light", launcher: "icon", launcherLabel: "Ask Geo", position: "bottom-right", welcome: "Explore", placeholder: "Ask a question…", suggestions: [] } as const;
let runtime: GeoAgentRuntime | undefined;
function mount(presentation: "dock" | "both" | "side") {
  runtime = mountGeoAgent({ id: "fixture", versionId: "v1", configuration: { schemaVersion: 1, persistence: "page", appearance: { ...appearance, suggestions: [], presentation } } } as DeliveredGeoAgent,
    { apiBase: location.origin, siteId: "site", ownerKey: "visitor", onUnavailable: vi.fn() });
  return document.querySelector<HTMLElement>("[data-movcues-geo-agent]")!.shadowRoot!;
}

afterEach(() => { runtime?.destroy(); vi.unstubAllGlobals(); });

describe("native dock conversation", () => {
  it("opens in the original shell, uses its existing single composer and requests screen consent", async () => {
    vi.stubGlobal("TextDecoderStream", TextDecoderStream);
    // jsdom's AbortSignal predates the combined-signal API used by the SDK.
    if (!AbortSignal.any) Object.defineProperty(AbortSignal, "any", { configurable: true, value: (signals: AbortSignal[]) => {
      const controller = new AbortController();
      for (const signal of signals) {
        if (signal.aborted) controller.abort(signal.reason);
        else signal.addEventListener("abort", () => controller.abort(signal.reason), { once: true });
      }
      return controller.signal;
    } });
    const token = `fixture.${btoa(JSON.stringify({ exp: Date.now() / 1000 + 3600 }))}.fixture`;
    const screen = { page: "/", revision: "ready" };
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const path = new URL(url).pathname;
      if (path.endsWith("/session")) return Response.json({ token, verified: false, screen });
      if (path.endsWith("/conversations")) return Response.json({ conversationId: "conversation", screen });
      if (path.endsWith("/messages")) return new Response(JSON.stringify({ type: "complete", result: { schemaVersion: 1, messageId: "reply", message: "**Open billing**\n- Create invoice", citations: [] } }), { headers: { "Content-Type": "application/x-ndjson" } });
      return new Response(null, { status: 204 });
    }));
    const root = mount("both"); // Legacy 'both' is dock-only, never dual UI.
    const dock = root.querySelector<HTMLElement>(".geo-dock")!;
    const panel = dock.querySelector<HTMLElement>(".geo-dock-conversation")!;
    const composer = dock.querySelector<HTMLInputElement>(".geo-dock-command input")!;
    const screenControl = dock.querySelector<HTMLButtonElement>(".screen-access")!;
    expect(root.querySelector(".launcher")).toBeNull();
    expect(dock.querySelectorAll(".geo-dock-command input")).toHaveLength(1);
    expect(dock.querySelectorAll(".geo-mark")).toHaveLength(1);
    expect(panel.hidden).toBe(true);
    expect(screenControl.disabled).toBe(false);
    screenControl.click();
    await vi.waitFor(() => expect(root.querySelector<HTMLElement>("#geo-screen-consent")?.hidden).toBe(false));
    expect(panel.hidden).toBe(true);
    expect(dock.dataset.promptOpen).toBe("true");
    expect(composer.readOnly).toBe(true);
    expect(dock.querySelector(".geo-dock-shell")?.contains(root.querySelector("#geo-screen-consent"))).toBe(true);
    expect(screenControl.getAttribute("aria-pressed")).toBe("false");
    const deny = [...dock.querySelectorAll("button")].find(button => button.textContent === "Keep off")!;
    deny.click();
    expect(root.querySelector<HTMLElement>("#geo-screen-consent")?.hidden).toBe(true);
    expect(dock.dataset.promptOpen).toBe("false");
    expect(composer.readOnly).toBe(false);
    composer.value = "Create invoice";
    dock.querySelector("form")!.dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(panel.querySelector(".response strong")?.textContent).toBe("Open billing"));
    expect(panel.querySelector(".response li")?.textContent).toBe("Create invoice");
    const close = panel.querySelector<HTMLButtonElement>('[aria-label="Close"]')!;
    close.click();
    expect(panel.hidden).toBe(true);
    expect(dock.dataset.conversationOpen).toBe("false");
    expect(dock.querySelector(".geo-dock-command input")).toBe(composer);
    composer.click();
    expect(panel.hidden).toBe(false);
    expect(panel.textContent).toContain("Open billing");
  });
  it("keeps only the side launcher and side composer in side mode", () => {
    const root = mount("side");
    expect(root.querySelector(".launcher")).not.toBeNull();
    expect(root.querySelector<HTMLElement>(".geo-dock")?.hidden).toBe(true);
    expect(root.querySelector(".geo-dock input")).toBeNull();
    expect(root.querySelectorAll("#geo-agent-panel input")).toHaveLength(1);
  });
});
