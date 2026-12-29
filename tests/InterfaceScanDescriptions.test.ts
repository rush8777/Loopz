// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { scanDescriptionClient } from "../src/experiences/interfaceKnowledge/scanDescriptions";

afterEach(() => vi.unstubAllGlobals());

it("carries the same server-signed staging state through enrichment and final publication", async () => {
  const responses = [
    { version: 2, pending: "stage-proof", matches: [] },
    { suggestions: [], uncertain: [], tokens: 0 },
    { version: 3, pending: "enriched-proof", elements: [] },
    { version: 4, pending: "published-proof", automatic: true, matches: [] },
  ];
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(responses.shift()), { status: 200 }));
  vi.stubGlobal("fetch", fetch);
  const access = { token: "scanner", version: 1, route: "/reports", expiresAt: new Date(Date.now() + 10000).toISOString() };
  const signal = new AbortController().signal;
  const client = scanDescriptionClient("/editor", access, signal);
  await client.stage([{ label: "Reports" }]);
  await client.enrich(["control"], signal, () => {});
  await client.save([{ id: "control", description: "Find reports" }]);
  await client.stage([{ label: "Reports" }], true, true);
  const bodies = fetch.mock.calls.map(([, init]) => JSON.parse(String(init.body)));
  expect(bodies[0]).toMatchObject({ version: 1 });
  expect(bodies[1]).toMatchObject({ version: 2, ids: ["control"] });
  expect(bodies[2]).toMatchObject({ version: 2, pending: "stage-proof" });
  expect(bodies[3]).toMatchObject({ version: 3, pending: "enriched-proof", publish: true, complete: true });
  expect(access.version).toBe(4);
});
