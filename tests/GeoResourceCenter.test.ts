import { describe, expect, it, vi } from "vitest";
import { GeoResourceCenter } from "../src/experiences/geoAgent/resourceCenter";
import { GeoTaskDock } from "../src/experiences/geoAgent/taskDock";

const button = (label: string) => { const el = document.createElement("button"); el.type = "button"; el.textContent = label; return el; };
describe("Geo command and resources", () => {
  it("keeps the command composer separate from the original task controls", () => {
    const dock = new GeoTaskDock((el, label) => el.setAttribute("aria-label", label), button);
    const submit = vi.fn(async () => {});
    dock.configureIdle({ name: "Geo", brandColor: "#2563eb", theme: "light", launcher: "icon", launcherLabel: "Geo", position: "bottom-right", welcome: "", placeholder: "Ask", suggestions: [], presentation: "dock" },
      { submit, resources: vi.fn(), open: vi.fn(), screen: button("Turn on screen access"), cancel: vi.fn() });
    const controller = { active: false, working: false, task: undefined } as any;
    const refresh = () => dock.render({ controller, screen: { state: "enabled" }, prompting: false, highlighting: false, cancelWalkthrough() {}, requestScreen() {}, revokeScreen() {} } as any);
    refresh();
    expect(dock.element.hidden).toBe(false);
    expect(dock.element.dataset.state).toBe("idle");
    const conversation = document.createElement("section");
    conversation.textContent = "Conversation history";
    dock.attachConversation(conversation);
    dock.setConversationOpen(true);
    expect(dock.element.querySelector(".geo-dock-shell")?.contains(conversation)).toBe(true);
    expect(dock.element.querySelectorAll("input")).toHaveLength(1);
    expect(dock.element.querySelectorAll(".geo-mark")).toHaveLength(1);
    expect(dock.element.dataset.conversationOpen).toBe("true");
    const input = dock.element.querySelector("input")!;
    input.value = "Create an invoice";
    dock.element.querySelector("form")!.dispatchEvent(new Event("submit", { cancelable: true }));
    expect(submit).toHaveBeenCalledWith("Create an invoice");
    controller.active = true;
    controller.awaitingExecutionConsent = true;
    refresh();
    expect(dock.element.querySelector("form")!.hidden).toBe(true);
    expect(dock.element.dataset.conversationOpen).toBe("false");
    expect(dock.expanded.textContent).toContain("Allow Geo to act");
    controller.active = false;
    refresh();
    expect(dock.element.querySelector("form")!.hidden).toBe(false);
    expect(dock.expanded.hidden).toBe(true);
  });
  it("filters resources, reads plain text and routes Guide me to the existing command pipeline", async () => {
    const submit = vi.fn(async () => {});
    const request = vi.fn(async (path: string) => ({ json: async () => path === "/resources"
      ? { skills: [{ id: "s", name: "Create invoice", description: "Billing", mode: "guide" }], documents: [{ id: "d", title: "Billing", url: null }] }
      : { title: "Billing", sections: [{ heading: "Start", content: "<img src=x onerror=alert(1)>Open billing" }] } }) as Response);
    const center = new GeoResourceCenter(request, submit, vi.fn());
    await center.open();
    expect(center.element.textContent).toContain("Create invoice");
    const docs = [...center.element.querySelectorAll("button")].find(el => el.textContent === "Docs")!;
    docs.click();
    expect(center.element.textContent).not.toContain("Create invoice");
    const doc = center.element.querySelector<HTMLButtonElement>(".geo-resource-grid button")!;
    doc.click();
    await vi.waitFor(() => expect(center.element.textContent).toContain("Open billing"));
    expect(center.element.querySelector(".geo-resource-article img")).toBeNull();
    [...center.element.querySelectorAll("button")].find(el => el.textContent === "Guide me")!.click();
    expect(submit).toHaveBeenCalledWith("Guide me using the documentation: Billing");
    expect(center.element.hidden).toBe(true);
  });
});
