import { afterEach, expect, it } from "vitest";
import { scanReview, scanDescriptionStyles } from "../src/experiences/interfaceKnowledge/scanDock";

afterEach(() => document.body.replaceChildren());

it("keeps scanner controls accessible in the compact review panel", () => {
  document.body.innerHTML = scanReview;
  const panel = document.querySelector(".scan-review")!;
  expect(panel.querySelector('input[aria-label="Search elements"]')).not.toBeNull();
  expect(panel.querySelector("[data-review-all]")?.getAttribute("aria-label")).toBe("Include all named controls");
  expect(panel.querySelector("[data-empty]")?.textContent).toContain("No elements scanned");
  expect(panel.querySelector(".scan-generate [data-generate]")?.textContent).toContain("Generate AI descriptions");
  expect(panel.querySelector(".scan-footer [data-save]")?.textContent).toBe("Save draft");
  expect(panel.querySelector("[data-move-panel]")?.getAttribute("aria-label")).toBe("Move review panel");
  expect(scanDescriptionStyles).toContain("height:auto;max-height:min(530px");
});
