import { afterEach, expect, it } from "vitest";
import { waitForTransition } from "../src/experiences/geoAgent/transition";

afterEach(() => document.body.replaceChildren());

it.each([0, 300, 850, 1000, 1600])("detects a revealed target after %d ms without polling", async delay => {
  const button = document.createElement("button");
  button.hidden = true;
  document.body.append(button);
  const controller = new AbortController();
  const pending = waitForTransition(controller.signal, () => !button.hidden, 2200);
  setTimeout(() => { button.hidden = false; }, delay);
  expect(await pending).toBe(true);
});

it("does not treat a pre-existing state as an interaction result", async () => {
  const target = document.createElement("button"); document.body.append(target);
  const pending = waitForTransition(new AbortController().signal, () => !target.hidden, 80);
  target.className = "changed";
  expect(await pending).toBe(false);
});

it("stops observing immediately on cancellation", async () => {
  const controller = new AbortController();
  const pending = waitForTransition(controller.signal, () => false);
  controller.abort();
  expect(await pending).toBe(false);
});

it("coalesces unknown interface changes and allows one observation", async () => {
  const controller = new AbortController();
  const pending = waitForTransition(controller.signal, undefined, 1000);
  document.body.append(document.createElement("button"));
  expect(await pending).toBe(true);
});
