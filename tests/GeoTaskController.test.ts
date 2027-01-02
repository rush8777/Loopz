import { afterEach, describe, expect, it, vi } from "vitest";
import { GeoTaskController } from "../src/experiences/geoAgent/taskController";
import { ScreenAccess } from "../src/experiences/geoAgent/screenAccess";
import type { AdaptiveTaskAction } from "../src/experiences/geoAgent/types";

const until = Date.now() + 90_000;
const offer: AdaptiveTaskAction = { type: "start_task", actionId: "task", label: "Allow Geo to act", expiresAt: until };
const started = { id: "task", revision: 1, status: "guiding", expiresAt: until, execution: true, automatic: true, instruction: "Open filter" };
const controllerList: GeoTaskController[] = [];
afterEach(() => controllerList.splice(0).forEach(controller => controller.destroy(true)));

function setup() {
  const screen = new ScreenAccess("", vi.fn());
  vi.spyOn(screen, "state", "get").mockReturnValue("enabled");
  vi.spyOn(screen, "reader").mockResolvedValue({ capture: vi.fn() });
  const adapter = vi.fn().mockResolvedValue("local");
  const request = vi.fn((_path: string, _method: string, body?: object, _signal?: AbortSignal) =>
    Promise.resolve(Response.json((body as { event?: string }).event === "accept" ? started : {
      ...started, status: "paused", automatic: false, revision: 2,
    })));
  const runtime = {
    host: document.createElement("div"), screen, authenticate: async () => ({ token: "token", verified: false, conversationId: "conv" }),
    request, syncScreen: vi.fn(), changed: vi.fn(), walkthroughActive: () => false, highlightBusy: () => false,
    highlight: vi.fn(), endHighlight: vi.fn(), report: vi.fn(), dismissScreenPrompt: vi.fn(), promptScreenAccess: vi.fn(),
    loadExecutionAdapter: vi.fn().mockResolvedValue(adapter),
  };
  const controller = new GeoTaskController(null, runtime);
  controllerList.push(controller);
  return { controller, runtime, request, adapter, screen };
}

describe("headless Geo task controller", () => {
  it("binds an exploratory claim to the live link and refuses a different section", async () => {
    const { controller, request, screen } = setup();
    const link = document.createElement("a");
    link.href = "/reports/history";
    const resolveExecutionTarget = vi.fn(() => link);
    vi.spyOn(screen, "reader").mockResolvedValue({ capture: vi.fn(), resolveExecutionTarget });
    const explore = { scope: "/reports/", target: { label: "History", role: "link", selectors: ['[id="history"]'] } };
    request.mockResolvedValueOnce(Response.json({ ...started, explore }));
    controller.startTask(offer, true);
    controller.authorizeOffer();
    await vi.waitFor(() => expect(request.mock.calls.some(call => (call[2] as { explorePath?: string })?.explorePath === "/reports/history")).toBe(true));
    const second = setup();
    link.href = "/other/history";
    vi.spyOn(second.screen, "reader").mockResolvedValue({ capture: vi.fn(), resolveExecutionTarget });
    second.request.mockResolvedValueOnce(Response.json({ ...started, explore }));
    second.controller.startTask(offer, true);
    second.controller.authorizeOffer();
    await vi.waitFor(() => expect(second.request.mock.calls.some(call => (call[2] as { event?: string })?.event === "pause")).toBe(true));
    expect(second.request.mock.calls.some(call => (call[2] as { event?: string })?.event === "claim_operation")).toBe(false);
  });
  it("keeps execution pending until dock consent and waits for screen access", async () => {
    const { controller, request, screen, runtime } = setup();
    vi.spyOn(screen, "state", "get").mockReturnValue("off");
    controller.startTask(offer, true);
    expect(controller.awaitingExecutionConsent).toBe(true);
    expect(request).not.toHaveBeenCalled();
    controller.authorizeOffer();
    expect(runtime.promptScreenAccess).toHaveBeenCalledTimes(1);
    expect(request).not.toHaveBeenCalled();
    controller.cancelOffer();
    expect(controller.active).toBe(false);
  });

  it("aborts a pending claim on pause and requests fresh authorization after resume", async () => {
    const { controller, request, adapter } = setup();
    let finishClaim: (response: Response) => void = () => {};
    let signal: AbortSignal | undefined;
    request.mockImplementation((_path, _method, body, requestSignal) => {
      const { event } = body as { event: string };
      if (event === "claim_operation") {
        signal = requestSignal;
        return new Promise(resolve => { finishClaim = resolve; });
      }
      const paused = event === "pause";
      return Promise.resolve(Response.json({
        ...started, revision: paused ? 2 : event === "resume" ? 3 : 1,
        status: paused ? "paused" : "guiding", automatic: !paused,
      }));
    });
    controller.startTask(offer, false);
    controller.authorizeOffer();
    await vi.waitFor(() => expect(signal).toBeDefined());
    const firstSignal = signal;
    await controller.updateTask("pause");
    expect(firstSignal?.aborted).toBe(true);
    finishClaim(Response.json({ id: "late" }));
    await vi.waitFor(() => expect(controller.task?.status).toBe("paused"));
    expect(adapter).not.toHaveBeenCalled();
    await controller.updateTask("resume");
    await vi.waitFor(() => expect(signal).not.toBe(firstSignal));
    expect(request.mock.calls.filter(call => (call[2] as { event: string }).event === "claim_operation").map(call => call[2]))
      .toMatchObject([{ revision: 1 }, { revision: 3 }]);
  });
  it("stops an automatic step even when its claim response has not returned", async () => {
    const { controller, request, adapter } = setup();
    let finishClaim: (response: Response) => void = () => {};
    let claimSignal: AbortSignal | undefined;
    request.mockImplementation((_path, _method, body, signal) => {
      const { event } = body as { event: string };
      if (event === "claim_operation") {
        claimSignal = signal;
        return new Promise(resolve => { finishClaim = resolve; });
      }
      return Promise.resolve(Response.json(event === "accept" ? started : { ...started, status: "cancelled" }));
    });
    controller.startTask(offer, false);
    controller.authorizeOffer();
    await vi.waitFor(() => expect(claimSignal).toBeDefined());
    await controller.updateTask("cancel");
    expect(claimSignal?.aborted).toBe(true);
    finishClaim(Response.json({ id: "late" }));
    expect(controller.task).toBeUndefined();
    expect(adapter).not.toHaveBeenCalled();
    controller.dismissTerminal();
    expect(controller.active).toBe(false);
  });

});
