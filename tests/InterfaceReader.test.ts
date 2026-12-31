import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { navigationTarget, safeTargets } from "../src/experiences/interfaceKnowledge/discovery";
import { matchesScreenPage, reader } from "../src/experiences/interfaceKnowledge/reader";
import type { ScreenPolicy } from "../src/experiences/interfaceKnowledge/types";

const options = (element: Partial<ScreenPolicy["elements"][number]>) =>
  ({ id: crypto.randomUUID(), label: "Create project", role: "button", selectors: [], ...element });
const policy = (...elements: ScreenPolicy["elements"]): ScreenPolicy => ({
  revision: crypto.randomUUID(), page: "/projects/:projectId", mode: "live", elements,
});

it("distinguishes shared destinations only when a semantic region uniquely identifies a link", () => {
  document.body.innerHTML = '<nav><a href="./inventory">Inventory</a></nav><main><a href="./inventory">Browse</a></main>';
  const [sidebar, card] = document.querySelectorAll("a");
  const route = navigationTarget(sidebar, new Set(["/inventory"]));
  expect(safeTargets(sidebar, route)).toEqual(['nav a[href="./inventory"]']);
  expect(safeTargets(card, route)).toEqual(['main a[href="./inventory"]']);
  expect(safeTargets(card)).toEqual([]);
  sidebar.parentElement!.append(sidebar.cloneNode(true));
  expect(safeTargets(sidebar, route)).toEqual([]);
  document.body.replaceChildren();
});

it("resolves unique native targets without proprietary attributes", () => {
  document.body.innerHTML = '<a href="./inventory">Inventory</a><button id="new-project">Create project</button>';
  const link = document.querySelector("a")!;
  const destination = navigationTarget(link, new Set(["/inventory"]));
  expect(safeTargets(link, destination)).toEqual(['a[href="./inventory"]']);
  expect(safeTargets(link)).toEqual([]);
  expect(safeTargets(document.querySelector("button")!)).toEqual(['[id="new-project"]']);
  document.body.append(link.cloneNode(true));
  expect(safeTargets(link, destination)).toEqual([]);
  link.href = "/inventory?private=1";
  expect(safeTargets(link, navigationTarget(link, new Set(["/inventory"])))).toEqual([]);
  document.body.replaceChildren();
});

it("discovers only matching static same-origin links during a scan", () => {
  const link = document.createElement("a");
  const routes = new Set(["/inventory"]);
  link.href = "/inventory/";
  expect(navigationTarget(link, routes)).toBe("/inventory");
  for (const href of ["/unknown", "/inventory?item=1", "/inventory#tab", "https://other.test/inventory"]) {
    link.href = href;
    expect(navigationTarget(link, routes)).toBeUndefined();
  }
  link.href = "/inventory";
  link.dataset.movcuesInterfaceRoute = "/another";
  expect(navigationTarget(link, routes)).toBeUndefined();
  link.dataset.movcuesInterfaceRoute = "/inventory";
  expect(navigationTarget(link)).toBe("/inventory");
});

beforeEach(() => {
  vi.spyOn(performance, "now").mockReturnValue(0);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(10, 10, 80, 30));
});
afterEach(() => { vi.restoreAllMocks(); document.body.replaceChildren(); history.replaceState(null, "", "/"); });
describe("bounded interface observations", () => {
  it("requires a live execution grant and one enabled native checkbox", () => {
    document.body.innerHTML = '<label><input type="checkbox">Phone number</label>';
    const input = document.querySelector("input")!;
    const target = { label: "Phone number", role: "checkbox" as const, selectors: [], liveMatch: true as const };
    const signal = new AbortController().signal;
    expect(reader.resolveExecutionTarget!({ ...target, liveMatch: undefined }, signal)).toBeNull();
    expect(reader.resolveExecutionTarget!(target, signal)).toBe(input);
    expect(reader.resolveExecutionTarget!({ ...target, discovered: true }, signal)).toBeNull();
    document.body.append(input.parentElement!.cloneNode(true));
    expect(reader.resolveExecutionTarget!(target, signal)).toBeNull();
    document.body.lastElementChild!.remove();
    input.disabled = true;
    expect(reader.resolveExecutionTarget!(target, signal)).toBeNull();
  });
  it("reports only a boolean for an authorized reviewed value and leaves other field values unread", () => {
    history.replaceState(null, "", "/projects/example");
    document.body.innerHTML = `<main><select aria-label="Product" data-testid="product"><option value="">Choose</option><option value="Boxes">Boxes</option><option value="private-option">Other</option></select><input type="number" aria-label="Quantity" value="200" data-testid="quantity"></main>`;
    const product = options({ label: "Product", role: "combobox", selectors: ['[data-testid="product"]'], expectedValue: "Boxes" });
    const quantity = options({ label: "Quantity", role: "textbox", selectors: ['[data-testid="quantity"]'] });
    const signal = new AbortController().signal;
    const input = policy(product, quantity);
    const select = document.querySelector("select")!;
    select.value = "private-option";
    const wrong = reader.capture(input, signal);
    expect(wrong?.elements).toContainEqual(expect.objectContaining({ id: product.id, valueMatched: false }));
    expect(reader.matchesTransition?.({ target: product, expectedValue: "Boxes" }, signal)).toBe(false);
    select.value = "Boxes";
    const matched = reader.capture(input, signal);
    expect(matched?.elements).toContainEqual(expect.objectContaining({ id: product.id, valueMatched: true }));
    expect(matched?.elements.find(element => element.id === quantity.id)).not.toHaveProperty("valueMatched");
    expect(reader.matchesTransition?.({ target: product, expectedValue: "Boxes" }, signal)).toBe(true);
    expect(JSON.stringify([wrong, matched])).not.toMatch(/private-option|Boxes|"200"/);
  });
  it("serializes approved states without dynamic URLs, labels, selectors or values", () => {
    history.replaceState(null, "", "/projects/client-80417?email=jane@example.test#secret");
    document.body.innerHTML = `<main><button data-testid="create-project">Create project</button>
      <label for="search">Project filter</label><input id="search" aria-expanded="true" required value="private-value">
      <div role="option">Archived</div><div hidden role="option">Hidden option</div></main>`;
    const create = options({ selectors: ['[data-testid="create-project"]'] });
    const filter = options({ label: "Project filter", role: "textbox" });
    const archived = options({ label: "Archived", role: "option" });
    const hidden = options({ label: "Hidden option", role: "option" });
    const outcome = reader.capture(policy(create, filter, archived, hidden), new AbortController().signal);
    expect(outcome).toMatchObject({ page: "/projects/:projectId", elements: [
      { id: create.id, enabled: true }, { id: filter.id, enabled: true, expanded: true, required: true }, { id: archived.id },
    ] });
    expect(outcome?.elements).toHaveLength(3);
    for (const value of ["client-80417", "jane@", "secret", "private-value", "Create project", "data-testid"]) expect(JSON.stringify(outcome)).not.toContain(value);
  });

  it("omits hidden, editable, table, private accessible references and ambiguous controls", () => {
    history.replaceState(null, "", "/projects/example");
    document.body.innerHTML = `
      <div data-movcues-no-capture><span id="private">Create project</span></div>
      <button aria-labelledby="private">Create project</button>
      <table><tbody><tr><td><button>Create project</button></td></tr></tbody></table>
      <input type="password" value="passphrase" aria-label="Create project">
      <input autocomplete="section-login one-time-code" aria-label="Create project">
      <div contenteditable role="button">Create project</div>
      <dialog><button>Create project</button></dialog>
      <button>Save changes</button><button>Save changes</button>
      <div data-private id="shadow"></div>
    `;
    const shadow = document.getElementById("shadow")!.attachShadow({ mode: "open" });
    shadow.innerHTML = "<button>Create project</button>";
    const outcome = reader.capture(policy(options({}), options({ label: "Save changes" }), options({ label: "Create project", role: "textbox" })), new AbortController().signal);
    expect(outcome?.elements).toEqual([]);
    expect(matchesScreenPage("/projects/:projectId", "/projects/%2Fsecret")).toBe(false);
  });

  it("fails closed on mismatched routes and aborts", () => {
    history.replaceState(null, "", "/billing");
    document.body.innerHTML = "<button>Create project</button>";
    expect(reader.capture(policy(options({})), new AbortController().signal)).toBeNull();
    history.replaceState(null, "", "/projects/example");
    expect(reader.capture(policy(options({})), AbortSignal.abort())).toBeNull();
  });
});

it("reads only explicitly registered generic structures in live mode", () => {
  history.replaceState(null, "", "/projects/example");
  document.body.innerHTML = `
    <dialog open data-movcues-readable="true"><h2>Unreviewed internal heading</h2></dialog>
    <div role="menu">Unreviewed menu</div>
    <div data-private><form data-movcues-readable="true"><input value="never transfer"></form></div>
  `;
  const input = policy();
  expect(reader.capture(input, new AbortController().signal)).toMatchObject({ elements: [], structure: ["dialog"] });
  expect(reader.capture({ ...input, mode: "curated" }, new AbortController().signal)?.structure).toBeUndefined();
});

it("sends only independently resolved controls when traversal is incomplete", () => {
  history.replaceState(null, "", "/projects/example");
  const found = options({ selectors: ['[data-testid="create-project"]'] });
  const unverified = options({ label: "Edit project" });
  document.body.innerHTML = '<button>Edit project</button>' + '<span></span>'.repeat(1800)
    + '<button data-testid="create-project">Create project</button>';
  const outcome = reader.capture(policy(found, unverified), new AbortController().signal);
  expect(outcome).toMatchObject({ complete: false, elements: [{ id: found.id, position: "top-left" }] });
});


it("discovers only explicitly marked, unique static controls on authorized live pages", () => {
  history.replaceState(null, "", "/projects/example");
  document.body.innerHTML = `
    <button data-movcues-readable="true" data-movcues-name="Export report" data-movcues-target="export-report">Export</button>
    <button data-movcues-target="unmarked">Unmarked</button>
    <div data-private><button data-movcues-readable="true" data-movcues-name="Private report" data-movcues-target="private-report">Private</button></div>
    <button data-movcues-readable="true" data-movcues-name="Duplicate" data-movcues-target="duplicate">Duplicate</button>
    <button data-movcues-readable="true" data-movcues-name="Duplicate" data-movcues-target="duplicate">Duplicate</button>
    <input type="password" data-movcues-readable="true" data-movcues-name="Sign in" data-movcues-target="sign-in" value="private-value">
  `;
  const signal = new AbortController().signal;
  expect(reader.capture(policy(), signal)?.discovered).toBeUndefined();
  expect(reader.capture({ ...policy(), discovery: true, mode: "curated" }, signal)?.discovered).toBeUndefined();
  expect(reader.capture({ ...policy(), discovery: true }, signal)?.discovered).toEqual([
    { label: "Export report", role: "button", selector: '[data-movcues-target="export-report"]' },
  ]);
});

it("checks only approved, visible option selection and never exports form values", () => {
  history.replaceState(null, "", "/projects/example");
  document.body.innerHTML = `<div role="option" aria-selected="false">Task completed</div>
    <div role="option" aria-selected="true">Task created</div><input aria-label="Private value" value="never transfer">`;
  const done = options({ label: "Task completed", role: "option" });
  const created = options({ label: "Task created", role: "option" });
  const target = { target: done, selected: true };
  const signal = new AbortController().signal;
  expect(reader.matchesTransition?.(target, signal)).toBe(false);
  expect(reader.capture(policy(done, created), signal)?.elements).toMatchObject([{ id: done.id, selected: false }, { id: created.id, selected: true }]);
  document.body.firstElementChild!.setAttribute("aria-selected", "true");
  expect(reader.matchesTransition?.(target, signal)).toBe(true);
  document.body.firstElementChild!.setAttribute("hidden", "");
  expect(reader.matchesTransition?.(target, signal)).toBe(false);
});

it("discovers only named, unique and enabled native search fields in live mode", () => {
  history.replaceState(null, "", "/projects/example");
  document.body.innerHTML = '<input type="search" aria-label="Search reports"><input type="password" aria-label="Search secrets">';
  const input = { ...policy(), discovery: true, ordinaryLabels: ["Search reports", "Search secrets"] };
  const signal = new AbortController().signal;
  expect(reader.capture(input, signal)?.discovered).toMatchObject([{ label: "Search reports", role: "textbox", ordinary: true }]);
  document.body.append(document.querySelector("input")!.cloneNode(true));
  expect(reader.capture(input, signal)?.discovered).toBeUndefined();
});

it("matches documented names without annotations and rejects ambiguous, private and excluded controls", () => {
  history.replaceState(null, "", "/projects/example");
  document.body.innerHTML = '<button>Export report</button><button>Duplicate</button><button>Duplicate</button><button disabled>Disabled</button><div data-private><button>Private</button></div><button>Jane Doe</button><button>Excluded</button><button hidden>Hidden</button><form><button>Submit</button></form>';
  const input = { ...policy(), discovery: true, ordinaryLabels: ["Export report", "Duplicate", "Disabled", "Private", "Excluded", "Hidden", "Submit"],
    excluded: [{ label: "Excluded", role: "button", selectors: [] }] };
  const signal = new AbortController().signal;
  expect(reader.capture(input, signal)?.discovered).toMatchObject([{ label: "Export report", role: "button", ordinary: true }]);
  expect(reader.capture({ ...input, mode: "curated", ordinaryLabels: undefined }, signal)?.discovered).toBeUndefined();
  const target = { label: "Export report", role: "button", selectors: [], discovered: true, ordinary: true };
  expect(reader.matchesTransition?.({ target }, signal)).toBe(true);
  document.body.insertAdjacentHTML("beforeend", "<button>Export report</button>");
  expect(reader.matchesTransition?.({ target }, signal)).toBe(false);
});
