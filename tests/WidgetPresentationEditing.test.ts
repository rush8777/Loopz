import { expect, it } from "vitest";
import { copyPresentationIds, presentationProperties, reconcileWidgetSelectors, releaseWidgetProperty } from "../src/experiences/editor/WidgetPresentationEditing";
import { createBlock, emptyCell } from "../src/experiences/onsite/OnsiteDocument";

it("copies exact cell and block selectors without changing shared styles", () => {
  const source = { ...emptyCell(createBlock("button")), id: "source_cell" };
  const copy = { ...emptyCell(createBlock("button")), id: "copied_cell" };
  const root = { ...emptyCell(), children: [source, copy] };
  const css = '.movcues-widget{background:linear-gradient(red,blue)}@media (max-width: 480px){.movcues-widget [data-movcues-node-id = "source_cell"]{gap:10px}}'
    + `.movcues-widget [data-movcues-block-id="${source.block!.id}"]{border-radius:9px}`;
  const duplicated = reconcileWidgetSelectors(css, root, copyPresentationIds(source, copy));
  expect(duplicated).toContain("copied_cell");
  expect(duplicated).toContain(copy.block!.id);
  expect(duplicated).toContain("@media (max-width: 480px)");
  const removed = reconcileWidgetSelectors(duplicated, { ...root, children: [copy] }, new Map());
  expect(removed).not.toContain("source_cell");
  expect(removed).not.toContain(source.block!.id);
  expect(removed).toContain("linear-gradient(red,blue)");
  expect(removed).toContain(copy.block!.id);
});

it("releases only the selected longhand and leaves the shared selector intact", () => {
  const css = '.movcues-widget [data-movcues-block-id="cta_button"],.movcues-widget .secondary{color:#fff;background:#123456}'
    + '.movcues-widget{background:linear-gradient(red,blue)}';
  const next = releaseWidgetProperty(css, "cta_button", "color");
  expect(next).toContain(".secondary{color:#fff;background:#123456}");
  expect(next).toContain('[data-movcues-block-id="cta_button"]{background:#123456}');
  expect(next).toContain("linear-gradient(red,blue)");
  expect(releaseWidgetProperty(css, "other_button", "color")).toBeUndefined();
});

it("identifies declarations affecting a selected element, including alternate viewport rules", () => {
  const frame = document.createElement("div");
  frame.innerHTML = '<div class="movcues-widget"><div data-movcues-node-id="selected_cell"></div></div>';
  expect(presentationProperties('@media (max-width: 480px){.movcues-widget [data-movcues-node-id="selected_cell"]{gap:18px}}', frame.querySelector<HTMLElement>("[data-movcues-node-id]"))).toEqual(["gap"]);
});
