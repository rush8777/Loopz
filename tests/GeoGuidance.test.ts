import { describe, expect, it } from "vitest";
import { completedActions } from "../src/experiences/geoAgent/actions";
import { localEntry } from "../src/experiences/runtime/GeoGuidance";

const action = { type: "start_guide", label: "Guide me", actionId: "71d44ac9-764b-4552-a73f-4ef8dfb3c229", expiresAt: Date.now() + 60000 };

describe("Geo Agent wire guidance", () => {
  it("accepts a bounded action from a complete frame and rejects fabricated, unknown and executable fields", () => {
    expect(completedActions([action, action])).toEqual([action]);
    expect(completedActions([null, { ...action, type: "run_script" }, { ...action, label: "Execute" },
      { ...action, selectors: ["#hidden"] }])).toEqual([]);
    expect(completedActions([{ ...action, actionId: "invalid" }, { ...action, expiresAt: Infinity }])).toEqual([]);
    expect(completedActions({ action })).toEqual([]);
  });
  it("keeps approved navigation on the exact origin and rejects URL parameters", () => {
    const origin = "https://example.test";
    expect(localEntry("/app#/billing", origin)?.href).toBe(origin + "/app#/billing");
    for (const value of ["javascript:alert(1)", "https://outside.test", "//outside.test", "/\\outside.test", "/billing?token=value", "/#/?token=value"]) {
      expect(localEntry(value, origin)).toBeNull();
    }
  });
});
