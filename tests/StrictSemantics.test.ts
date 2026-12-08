// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { approvedSemanticText, isApprovedSemanticAttribute, readStrictSemantics, strictSemanticRoute, suggestInterfaceLabel } from "../src/dom/StrictSemantics";

const approved = new Set(["Save preferences", "Download report", "Your statement", "Customer history", "Acme Ltd", "jane@example.test"]);
const add = (html: string) => {
  document.body.insertAdjacentHTML("beforeend", html);
  return document.body.lastElementChild!;
};
const read = (element: Element) => readStrictSemantics(element, approved);

afterEach(() => { document.body.replaceChildren(); });

describe("strict semantic capture", () => {
  it("returns reviewed static labels and bounded UI state for a visible control", () => {
    const button = add('<form><button type="button" aria-required="true" aria-expanded="false" disabled>Save preferences</button></form>').firstElementChild!;
    expect(read(button)).toEqual({ role: "button", label: "Save preferences", container: "form", required: true, disabled: true, expanded: false });
  });

  it.each(["data-private", "data-ignore", "data-analytics-ignore", "data-movcues-private", "data-movcues-no-capture",
    "data-movcues-geo-agent", "data-movcues-editor", "data-movcues-experience", "data-movcues-picker-overlay",
    "hidden", "inert", 'aria-hidden="true"', "contenteditable", 'style="display:none"', 'style="visibility:hidden"'
  ])("excludes a control inside %s before reading any label", marker => {
    const button = add(`<div ${marker}><button aria-label="Save preferences"></button></div>`).firstElementChild!;
    expect(read(button)).toBeNull();
  });

  it.each([
    '<input type="password" value="pw-example" aria-label="Save preferences">',
    '<input type="hidden" value="token-example">',
    '<input autocomplete="section-form one-time-code" type="button" value="123456">',
    '<input autocomplete="section-payment cc-number" type="button" value="4111111111111111">',
    '<input type="email" value="jane@example.test">',
    '<input type="tel" value="+44 123456789">',
    '<input type="text" value="account-ref-LKU">',
    '<textarea>private instructions</textarea>',
    '<select><option>private record</option></select>',
    '<div contenteditable role="button">Save preferences</div>',
  ])("omits sensitive fields and values in %s", fixture => {
    expect(read(add(fixture))).toBeNull();
  });

  it("checks private reference targets, rejects nested text and skips inaccessible names", () => {
    add('<span id="approved">Download report</span>');
    add('<div data-private><span id="private">Customer history</span></div>');
    const safe = add('<button aria-labelledby="approved"></button>');
    const mixed = add('<button aria-labelledby="approved private" aria-label="Download report"></button>');
    const nested = add('<button>Save preferences<span data-movcues-private>Customer history</span></button>');
    const hidden = add('<span hidden id="hidden-name">Save preferences</span>');
    expect(read(safe)?.label).toBe("Download report");
    expect(read(mixed)?.label).toBeUndefined();
    expect(read(nested)?.label).toBeUndefined();
    expect(read(add(`<button aria-labelledby="${hidden.id}"></button>`))?.label).toBeUndefined();
  });

  it("never uses raw data attributes, developer names, placeholders, tooltips, alt text or descriptive references", () => {
    add('<span id="customer">Acme Ltd</span>');
    const icon = add('<button id="client-392041" class="customer-secret" title="Acme Ltd" data-movcues-name="Save preferences" aria-describedby="customer" placeholder="Save preferences"><img alt="Download report"></button>');
    expect(read(icon)).toEqual({ role: "button", required: false, disabled: false });
    expect(read(add('<button aria-label="jane@example.test"></button>'))?.label).toBeUndefined();
    expect(read(add('<button aria-label="+44 123 456 789"></button>'))?.label).toBeUndefined();
    expect(read(add('<button aria-label="customer-n2x8"></button>'))?.label).toBeUndefined();
    expect(read(add('<input type="submit" value="Save preferences">'))?.label).toBeUndefined();
    expect(approvedSemanticText("Bearer secret", new Set(["Bearer secret"]))).toBeUndefined();
  });

  it("reads labels with decorative icons and preserves visible emoji", () => {
    const label = "🧑🏽‍💻 Save preferences";
    const button = add(`<button><i aria-hidden="true">settings</i><svg aria-hidden="true"></svg><img alt="" src="/settings.svg"><span>${label}</span></button>`);
    expect(suggestInterfaceLabel(button)).toBe(label);
    expect(readStrictSemantics(button, new Set([label]), true)?.label).toBe(label);
    expect(suggestInterfaceLabel(add('<button aria-label="📌 Pin project"><i aria-hidden="true">push_pin</i></button>'))).toBe("📌 Pin project");
    expect(suggestInterfaceLabel(add('<button><span aria-hidden="true" data-movcues-private>Private</span>Save preferences</button>'))).toBeUndefined();
    add('<span aria-hidden="true" id="decorative-name">Hidden name</span>');
    expect(suggestInterfaceLabel(add('<button aria-labelledby="decorative-name"></button>'))).toBeUndefined();
  });

  it("excludes customer records and follows Shadow DOM and slots across privacy boundaries", () => {
    const table = add('<table><tbody><tr><td><button aria-label="Acme Ltd"></button></td></tr></tbody></table>');
    expect(read(table.querySelector("button")!)).toBeNull();
    const privateHost = add('<div data-private></div>');
    const privateTree = privateHost.attachShadow({ mode: "open" });
    privateTree.innerHTML = '<button aria-label="Save preferences"></button>';
    expect(read(privateTree.querySelector("button")!)).toBeNull();

    const host = add('<div><button aria-label="Save preferences" slot="named"></button></div>');
    const tree = host.attachShadow({ mode: "open" });
    tree.innerHTML = '<div data-movcues-no-capture><slot name="named"></slot></div><span id="x" data-private>Acme Ltd</span><button aria-labelledby="x"></button>';
    expect(read(host.querySelector("button")!)).toBeNull();
    expect(read(tree.querySelector("button")!)?.label).toBeUndefined();
  });

  it("uses static routes and excludes sensitive URL parts and selector attributes", () => {
    const paths = new Set(["/", "/billing/invoices", "/billing/customers/39282", "/billing/auth/token"]);
    const route = (value: string) => strictSemanticRoute(new URL(value, "https://example.test"), paths);
    expect(route("/billing/invoices/?token=value&email=me@example.test#/c/992924")).toBe("/billing/invoices");
    expect(route("/?#token=secret")).toBe("/");
    for (const path of ["/billing/customers/39282", "/billing/auth/token", "/billing/invoices/Acme", "/billing/invoices/%2F123",
      "/billing/invoices/jane@example.test", "/billing/invoices/tt-a35ee812"
    ]) expect(route(path)).toBeNull();
    const attrs = new Set(["save-action", "customer-id", "secret", "acct-192"]);
    expect(isApprovedSemanticAttribute("data-testid", "save-action", attrs)).toBe(true);
    for (const name of ["id", "aria-label", "class", "href", "data-customer"]) {
      expect(isApprovedSemanticAttribute(name, "customer-id", attrs)).toBe(false);
    }
    expect(isApprovedSemanticAttribute("data-qa", "secret", attrs)).toBe(false);
    expect(isApprovedSemanticAttribute("data-qa", "acct-192", attrs)).toBe(false);
  });
});
