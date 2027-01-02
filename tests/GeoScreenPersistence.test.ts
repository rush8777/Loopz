import { afterEach, expect, it, vi } from "vitest";
import { mountGeoAgent } from "../src/experiences/geoAgent/widget";
import type { DeliveredGeoAgent, GeoAgentRuntime } from "../src/experiences/geoAgent/types";

const token = `fixture.${btoa(JSON.stringify({ exp: Date.now() / 1000 + 3600 }))}.fixture`;
const session = { token, verified: false, conversationId: "conversation" };
const scope = JSON.stringify(["site", "fixture", "v1", "visitor"]);
const delivery = { id:"fixture", versionId:"v1", configuration: { schemaVersion:1, persistence:"page", appearance: {
  name:"Geo", brandColor:"#2563eb", theme:"light", launcher:"icon", launcherLabel:"Geo", position:"bottom-right", welcome:"Hello", placeholder:"Ask", suggestions:[], presentation:"dock"
} } } as DeliveredGeoAgent;
let runtime: GeoAgentRuntime | undefined;
afterEach(() => { runtime?.destroy(); sessionStorage.clear(); history.replaceState({}, "", "/"); vi.unstubAllGlobals(); });

it("restores a persisted grant while collapsed and refreshes page authorization without another prompt", async () => {
  if (!AbortSignal.any) Object.defineProperty(AbortSignal, "any", { configurable:true, value:(signals:AbortSignal[]) => {
    const controller = new AbortController(); for (const s of signals) { if (s.aborted) controller.abort(); else s.addEventListener("abort", () => controller.abort(), { once:true }); } return controller.signal;
  } });
  sessionStorage.setItem("movcues:geo-screen:" + scope, JSON.stringify({ session, expiresAt:Date.now()+60000 }));
  let grant = { consent:"grant", expiresAt:Date.now()+60000 };
  vi.stubGlobal("fetch", vi.fn(async (url:string, init?:RequestInit) => {
    const u = new URL(url); const current = new URL(u.searchParams.get("url") || location.href);
    if (init?.method === "DELETE") { grant = null as never; return new Response(null,{status:204}); }
    if (u.pathname.endsWith("/conversations/conversation")) return Response.json({ messages:[], screen: current.pathname === "/restricted" ? undefined : { page:current.pathname, revision:current.pathname }, screenConsent:grant });
    return new Response(null,{status:204});
  }));
  runtime = mountGeoAgent(delivery, { apiBase:location.origin,siteId:"site",ownerKey:"visitor",onUnavailable:vi.fn() });
  const root = document.querySelector<HTMLElement>("[data-movcues-geo-agent]")!.shadowRoot!;
  const button = root.querySelector<HTMLButtonElement>(".screen-access")!;
  const panel = root.querySelector<HTMLElement>(".geo-dock-conversation")!;
  await vi.waitFor(() => expect(button.getAttribute("aria-pressed")).toBe("true"));
  expect(panel.hidden).toBe(true);
  history.pushState({}, "", "/second"); runtime.screenRouteChanged!(); runtime.screenRouteVerified!();
  await vi.waitFor(() => expect(button.getAttribute("aria-pressed")).toBe("true"));
  expect(panel.hidden).toBe(true);
  history.pushState({}, "", "/restricted"); runtime.screenRouteChanged!(); runtime.screenRouteVerified!();
  await vi.waitFor(() => expect(button.getAttribute("aria-label")).toBe("Screen access unavailable"));
  expect(button.disabled).toBe(true);
  history.pushState({}, "", "/second"); runtime.screenRouteChanged!(); runtime.screenRouteVerified!();
  await vi.waitFor(() => expect(button.getAttribute("aria-pressed")).toBe("true"));
  button.click();
  await vi.waitFor(() => expect(button.getAttribute("aria-pressed")).toBe("false"));
  expect(JSON.parse(sessionStorage.getItem("movcues:geo-screen:" + scope)!).withdrawn).toBe("grant");
});

it("does not restore a revoked grant from a stale server response", async () => {
  const { ScreenAccess } = await import("../src/experiences/geoAgent/screenAccess");
  const requests = vi.fn(async () => new Response(null, { status:204 }));
  vi.stubGlobal("fetch", requests);
  const screen = new ScreenAccess("/geo", () => {});
  const credential = { token, conversationId:"conversation" };
  const consent = { consent:"old-grant", expiresAt:Date.now()+60000 };
  const page = { page:"/", revision:"one" };
  screen.update(page, location.href, consent, credential);
  expect(screen.state).toBe("enabled");
  screen.clear();
  expect(screen.withdrawnConsent).toBe("old-grant");
  screen.update(page, location.href, consent, credential);
  expect(screen.state).toBe("off");
  expect(screen.siteConsent).toBeUndefined();
  expect(requests).toHaveBeenCalledTimes(2);
  screen.dispose(false);
});

it("uses a prefetched live observation ticket only with a current consent grant",async()=>{
  const {ScreenAccess}=await import("../src/experiences/geoAgent/screenAccess");
  const reader={capture:vi.fn(()=>({schemaVersion:1 as const,page:"/",revision:"revision",capturedAt:Date.now(),elements:[]}))};
  const request=vi.fn(async()=>new Response(null,{status:204}));
  vi.stubGlobal("fetch",request);
  const screen=new ScreenAccess("/geo",()=>{},async()=>reader);
  const credential={token,conversationId:"conversation"},availability={page:"/",revision:"revision"};
  screen.update(availability,location.href,{consent:"grant",expiresAt:Date.now()+60000},credential);
  const issued={requestId:"request",ticket:"ticket",expiresAt:Date.now()+10000,policy:{...availability,mode:"live" as const,live:true as const,elements:[]}};
  expect((await screen.capture("request",credential,new AbortController().signal,undefined,issued))?.snapshot.ticket).toBe("ticket");
  expect(request).not.toHaveBeenCalled();
  screen.clear();
  expect(await screen.capture("request",credential,new AbortController().signal,undefined,issued)).toBeUndefined();
  expect(reader.capture).toHaveBeenCalledTimes(1);
  screen.dispose(false);
});
