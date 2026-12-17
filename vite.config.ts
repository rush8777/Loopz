import { defineConfig } from "vite";
import { resolve } from "path";

const legacyEditorExternals = {
  postcss: "postcss",
  OnsiteDocument: "documents",
  AiEditing: "ai",
  SourceAuthoring: "source",
  SourceStyles: "styles",
  SurveyMarkup: "markup",
  SurveyLogic: "logic",
} as const;

const legacyEditorGlobal = (id: string) => {
  const name = id.split(/[\\/]/).pop()!.replace(/\.tsx?$/, "");
  return legacyEditorExternals[name as keyof typeof legacyEditorExternals];
};

type BundleKind = "core" | "experiences" | "editor" | "module" | "v1" | "geo-agent" | "geo-execution" | "surveys" | "survey-editor" | "theme-preview" | "flow-authoring" | "canvas-editor" | "interface" | "interface-scan";

/**
 * Every CDN target is built as its own single-entry IIFE. The first
 * (production/core) invocation cleans dist; subsequent modes preserve only
 * artifacts produced during that same npm run build sequence.
 */
export default defineConfig(({ mode }) => {
  const kind: BundleKind =
    mode === "module" ? "module" :
    mode === "v1" ? "v1" :
    mode === "theme-preview-minify" ? "theme-preview" :
    mode === "flow-authoring-minify" ? "flow-authoring" :
    mode === "canvas-editor-minify" ? "canvas-editor" :
    mode.startsWith("interface-scan") ? "interface-scan" :
    mode.startsWith("interface") ? "interface" :
    mode.startsWith("survey-editor") ? "survey-editor" :
    mode.startsWith("surveys") ? "surveys" :
    mode.startsWith("geo-execution") ? "geo-execution" :
    mode.startsWith("geo-agent") ? "geo-agent" :
    mode.startsWith("experiences") ? "experiences" :
    mode.startsWith("editor") ? "editor" :
    "core";

  const minify = mode.endsWith("minify") || kind === "v1";
  const entry: Record<BundleKind, string> = {
    interface: "src/experiences/interfaceKnowledge/readerBundle.ts",
    "interface-scan": "src/experiences/interfaceKnowledge/scannerBundle.ts",
    core: "src/index.ts",
    v1: "src/index.ts",
    experiences: "src/experiences/runtimeBundleEntry.ts",
    editor: "src/experiences/editorBundleEntry.ts",
    "geo-agent": "src/experiences/geoAgentBundleEntry.ts",
    "geo-execution": "src/experiences/geoExecutionBundleEntry.ts",
    surveys: "src/experiences/surveyBundleEntry.ts",
    "survey-editor": "src/experiences/surveyEditorBundleEntry.ts",
    "theme-preview": "src/experiences/themePreviewEntry.ts",
    "flow-authoring": "src/experiences/flowAuthoringEntry.ts",
    "canvas-editor": "src/experiences/manualCanvasEntry.ts",
    module: "src/module.ts",
  };
  const globalName: Record<Exclude<BundleKind, "module">, string> = {
    interface: "MovcuesInterfaceReaderBundle",
    "interface-scan": "MovcuesInterfaceScannerBundle",
    core: "AutocaptureAnalyticsSDK",
    v1: "AutocaptureAnalyticsSDK",
    experiences: "MovcuesExperienceRuntimeBundle",
    editor: "MovcuesEditorRuntimeBundle",
    "geo-agent": "MovcuesGeoAgentRuntimeBundle",
    "geo-execution": "MovcuesGeoExecutionAdapter",
    surveys: "MovcuesSurveyRuntimeBundle",
    "survey-editor": "MovcuesSurveyEditorBundle",
    "theme-preview": "MovcuesThemePreview",
    "flow-authoring": "MovcuesFlowAuthoring",
    "canvas-editor": "MovcuesCanvasEditor",
  };
  const baseName: Record<Exclude<BundleKind, "module" | "v1">, string> = {
    interface: "sdk-interface",
    "interface-scan": "sdk-interface-scan",
    core: "sdk",
    experiences: "sdk-experiences",
    editor: "sdk-editor",
    "geo-agent": "sdk-geo-agent",
    "geo-execution": "sdk-geo-execution",
    surveys: "sdk-surveys",
    "survey-editor": "sdk-survey-editor",
    "theme-preview": "sdk-theme-preview",
    "flow-authoring": "sdk-flow-authoring",
    "canvas-editor": "sdk-canvas-editor",
  };

  const fileName = kind === "module"
    ? "sdk.esm.js"
    : kind === "v1"
      ? "v1.js"
      : `${baseName[kind]}${minify ? ".min" : ""}.js`;

  return {
    build: {
      // `vite build` uses mode=production and is deliberately first in the
      // package script. This removes stale hashed chunks exactly once.
      emptyOutDir: mode === "production",
      minify: minify ? "terser" : false,
      sourcemap: !minify,
      lib: {
        entry: resolve(__dirname, entry[kind]),
        name: kind === "module" ? undefined : globalName[kind],
        formats: kind === "module" ? ["es"] : ["iife"],
        fileName: () => fileName,
      },
      rollupOptions: {
        external: kind === "survey-editor" ? id => Boolean(legacyEditorGlobal(id)) : undefined,
        output: {
          globals: kind === "survey-editor" ? id => {
            const service = legacyEditorGlobal(id);
            if (!service) throw new Error(`Missing legacy survey editor service for ${id}`);
            return `MovcuesLegacySurveyServices.${service}`;
          } : undefined,
          extend: kind !== "module",
        },
      },
    },
    test: {
      include: ["tests/**/*.test.ts"],
      setupFiles: ["tests/setup.ts"],
      environment: "jsdom",
      globals: true,
    },
  };
});
