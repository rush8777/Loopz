import { afterEach, describe, expect, it, vi } from "vitest";
import { GeoTaskDock } from "../src/experiences/geoAgent/taskDock";
import { createGeoMark, setGeoMarkWorking } from "../src/experiences/geoAgent/companion";
import type { GeoTaskController } from "../src/experiences/geoAgent/taskController";
import type { ScreenAccess } from "../src/experiences/geoAgent/screenAccess";
import type { AdaptiveTaskView } from "../src/experiences/geoAgent/types";

function fixture() {
  const task: AdaptiveTaskView = { id: "task", revision: 1, expiresAt: Date.now() + 1000, status: "guiding", instruction: "Create a workflow by choosing a template.", execution: true };
  const state = { active: true, working: false, preparing: false, awaitingExecutionConsent: false, dockIssue: "", task, updateTask: vi.fn(), answerClarification: vi.fn(), authorizeOffer: vi.fn(), cancelOffer: vi.fn() };
  const screen = { state: "enabled" };
  const revokeScreen = vi.fn();
  const dock = new GeoTaskDock((control, label) => { control.setAttribute("aria-label", label); }, text => { const button = document.createElement("button"); button.textContent = text; return button; });
  document.body.append(dock.element);
  const render = (prompting = false) => dock.render({ controller: state as unknown as GeoTaskController, screen: screen as ScreenAccess, prompting, highlighting: false, cancelWalkthrough: vi.fn(), requestScreen: vi.fn(), revokeScreen });
  const control = (label: string) => [...dock.element.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === label || b.textContent === label)!;
  render();
  return { dock, state, render, control, revokeScreen };
}
afterEach(() => document.body.replaceChildren());
describe("Geo companion presentation", () => {
  it("uses original blob assets with a motion-aware static fallback", () => {
    const mark = createGeoMark();
    expect(mark.querySelector("img")?.src).toContain("static.webp");
    expect(mark.querySelector("source")?.srcset).toContain("thinking.webp");
    setGeoMarkWorking(mark, false);
    expect(mark.querySelector("source")?.media).toBe("not all");
    setGeoMarkWorking(mark, true);
    expect(mark.querySelector("source")?.media).toBe(document.hidden ? "not all" : "(prefers-reduced-motion: no-preference)");
  });
  it("keeps clarification choices outside the row and dispatches the selected authorized option", () => {
    const { dock, state, render, control } = fixture();
    expect(dock.expanded.hidden).toBe(true);
    state.task.clarification = { id: "question", prompt: "Choose workspace", choices: [{ id: "a", label: "Sales" }, { id: "b", label: "Marketing" }] };
    render();
    expect(dock.expanded.hidden).toBe(false);
    expect(dock.expanded.contains(control("Sales"))).toBe(true);
    expect(dock.element.querySelector(".geo-dock-row")?.contains(control("Sales"))).toBe(false);
    control("Sales").click();
    expect(state.answerClarification).toHaveBeenCalledOnce();
    expect(state.answerClarification).toHaveBeenCalledWith("question", "a");
    state.working = true; render();
    expect(control("Marketing").disabled).toBe(true);
    delete state.task.clarification; render();
    expect(dock.expanded.hidden).toBe(true);
  });
  it("preserves explicit approval and privacy controls, without direct execution", () => {
    const { state, dock, render, control, revokeScreen } = fixture();
    state.awaitingExecutionConsent = true; render();
    expect(dock.expanded.hidden).toBe(false);
    expect(dock.element.querySelector(".geo-dock-shell")?.contains(dock.expanded)).toBe(true);
    expect(state.authorizeOffer).not.toHaveBeenCalled();
    control("Allow Geo to act").click();
    expect(state.authorizeOffer).toHaveBeenCalledOnce();
    state.awaitingExecutionConsent = false; render();
    control("More task controls").click();
    expect(control("Turn off screen access").closest<HTMLElement>(".geo-dock-menu")?.hidden).toBe(false);
    control("Turn off screen access").click();
    expect(revokeScreen).toHaveBeenCalledOnce();
    control("Pause guidance").click();
    expect(state.updateTask).toHaveBeenCalledWith("pause");
    control("Take control").click();
    expect(state.updateTask).toHaveBeenCalledWith("take_control");
    control("Cancel task").click();
    expect(state.updateTask).toHaveBeenCalledWith("cancel");
  });
});
