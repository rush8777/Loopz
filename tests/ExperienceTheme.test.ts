import { describe, expect, it, vi } from "vitest";
import { EXPERIENCE_PRESETS, resolvedTheme, snapshotTheme } from "../src/themes/ExperienceTheme";
import { mountBuilderContent } from "../src/experiences/runtime/BuilderContent";
import { defaultThemeLayoutKey } from "../src/experiences/runtime/BuilderContentContract";
import { applyThemeStyles } from "../src/experiences/runtime/ThemeStyles";
import type { VisualThemeState } from "../src/themes/types";

describe("experience visual themes", () => {
  it("applies the frosted finish only for Glacier and clears it when switching to another preset", () => {
    const card = document.createElement("div");
    const applyPreset = (id: keyof typeof EXPERIENCE_PRESETS) => {
      const tokens = snapshotTheme(EXPERIENCE_PRESETS[id], "modal");
      applyThemeStyles(card, { width: "md", theme: {
        background: tokens.colors.background, foreground: tokens.colors.text,
        primary: tokens.colors.primary, borderRadius: "md", siteTheme: tokens,
      } });
    };

    applyPreset("modern");
    expect(card.dataset.movcuesSurfaceFinish).toBe("glass");
    expect(card.style.getPropertyValue("--movcues-surface-finish")).toContain("linear-gradient");

    for (const id of ["minimal", "soft", "dark"] as const) {
      applyPreset(id);
      expect(card.dataset.movcuesSurfaceFinish).toBeUndefined();
      expect(card.style.getPropertyValue("--movcues-surface-finish")).toBe("");
    }
  });

  it("resolves experience overrides without mutating the selected base", () => {
    const base = structuredClone(EXPERIENCE_PRESETS.modern);
    const state: VisualThemeState = {
      source: "preset",
      preset: "modern",
      templateTokens: structuredClone(EXPERIENCE_PRESETS.minimal),
      baseTokens: base,
      overrides: { primary: "#dc2626", secondary: "#fef2f2", headingFontSize: 32, radius: 10 },
    };

    const result = resolvedTheme(state);

    expect(result.colors.primary).toBe("#dc2626");
    expect(result.colors.surface).toBe("#fef2f2");
    expect(result.typography.headingFontSize).toBe(32);
    expect(result.radii).toEqual({ sm: 5, md: 10, lg: 15 });
    expect(base).toEqual(EXPERIENCE_PRESETS.modern);
  });

  it("mounts reusable source with original content, action identities and local overrides", () => {
    const html = '<section class="movcues-widget movcues-widget--modal" data-movcues-widget-type="modal"><h2 data-movcues-content="heading">This workspace</h2>'
      + '<div data-movcues-content="body">Customer copy <strong>stays rich</strong></div><button data-movcues-action-id="primary">Start</button></section>';
    const css = ".movcues-widget{color:blue}";
    const builder = { version: 1 as const, html, css, projectData: { defaultThemeLayout: defaultThemeLayoutKey(html, css) } };
    const layout = '<section class="movcues-widget editorial" data-movcues-widget-type="modal" data-movcues-document-version="1"><div class="copy">'
      + ["heading", "body", "primary", "secondary", "image"].map(slot => `<div data-movcues-content="${slot}"></div>`).join("")
      + '</div><span class="ornament" aria-hidden="true"></span></section>';
    const presentation = { version: 1 as const, html: layout, css: ".movcues-widget{display:grid;gap:12px}.movcues-widget .ornament{background:linear-gradient(45deg,red,blue)}" };
    const root = document.createElement("div").attachShadow({ mode: "open" });
    const card = document.createElement("article");
    root.append(card);
    const onPrimary = vi.fn();
    const callbacks = { onPrimary, onSecondary: vi.fn(), onDismiss: vi.fn() };
    expect(mountBuilderContent(root, card, builder, callbacks, false, "widget", presentation)).toBe(true);
    expect(card.querySelector(".copy h2")?.textContent).toBe("This workspace");
    expect(card.querySelector(".copy strong")?.textContent).toBe("stays rich");
    expect(card.querySelector('.copy [data-movcues-content="secondary"]')).toBeNull();
    card.querySelector("button")?.click();
    expect(onPrimary).toHaveBeenCalledOnce();

    const localCard = document.createElement("article");
    expect(mountBuilderContent(root, localCard, { ...builder, css: ".movcues-widget{color:red}" },
      callbacks, false, "widget", presentation)).toBe(true);
    expect(localCard.querySelector(".ornament")).toBeNull();
    expect(root.querySelector("style")?.textContent).toContain("color:red");

    const invalidCard = document.createElement("article");
    expect(mountBuilderContent(root, invalidCard, builder, callbacks, false, "widget",
      { ...presentation, html: layout.replace('<div class="copy">', '<div class="copy" onclick="return false">') })).toBe(true);
    expect(invalidCard.querySelector(".ornament")).toBeNull();
  });

  it("maps actions by role, accepts changed image content and keeps extra blocks intact", () => {
    const html = '<section class="movcues-widget" data-movcues-widget-type="modal"><div class="movcues-cell">'
      + '<button data-movcues-action-id="secondary">Later</button><img src="https://example.com/real.jpg" alt="Actual artwork">'
      + '<button data-movcues-action-id="primary">Continue</button></div></section>';
    const css = ".movcues-widget{color:blue}";
    const theme = { version: 1 as const, css: ".movcues-widget{display:grid}", html:
      '<section class="movcues-widget" data-movcues-widget-type="modal" data-movcues-document-version="1">'
      + ["heading", "body", "image", "primary", "secondary"].map(slot => `<div data-movcues-content="${slot}"></div>`).join("")
      + "</section>" };
    const builder = { version: 1 as const, html, css, projectData: { defaultThemeStyle: defaultThemeLayoutKey("", css) } };
    const root = document.createElement("div").attachShadow({ mode: "open" });
    const callbacks = { onPrimary: vi.fn(), onSecondary: vi.fn(), onDismiss: vi.fn() };
    const card = document.createElement("div");
    mountBuilderContent(root, card, builder, callbacks, false, "widget", theme);
    expect(card.querySelector('[data-movcues-theme-slot="image"] img')?.getAttribute("alt")).toBe("Actual artwork");
    card.querySelector<HTMLButtonElement>('[data-movcues-theme-slot="primary"] button')?.click();
    card.querySelector<HTMLButtonElement>('[data-movcues-theme-slot="secondary"] button')?.click();
    expect(callbacks.onPrimary).toHaveBeenCalledOnce();
    expect(callbacks.onSecondary).toHaveBeenCalledOnce();

    const customized = document.createElement("div");
    const extraCopy = html.replace("</section>", '<p class="local-copy">Local copy</p></section>');
    mountBuilderContent(root, customized, { ...builder, html: extraCopy }, callbacks, false, "widget", theme);
    expect(customized.querySelector("[data-movcues-themed-presentation]")).toBeNull();
    expect(customized.querySelector(".local-copy")?.textContent).toBe("Local copy");

    const cssOnly = document.createElement("div");
    mountBuilderContent(root, cssOnly, { ...builder, html: extraCopy }, callbacks, false, "widget", { version: 1, css: theme.css });
    expect(cssOnly.querySelector(".local-copy")).not.toBeNull();
    expect(root.querySelector("style")?.textContent).toContain(theme.css);
  });

  it("restores template defaults by clearing only experience overrides", () => {
    const templateTokens = structuredClone(EXPERIENCE_PRESETS.soft);
    const state: VisualThemeState = {
      source: "template",
      templateId: "widget-welcome-modal",
      templateTokens,
      baseTokens: structuredClone(templateTokens),
      overrides: { background: "#111111", spacing: 24 },
    };

    state.overrides = {};

    expect(resolvedTheme(state)).toEqual(templateTokens);
    expect(state.templateId).toBe("widget-welcome-modal");
  });
});
