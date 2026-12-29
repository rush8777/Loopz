import { defineConfig } from "@playwright/test";

// The execution fixture uses the isolated database and scripted provider.
// It does not require a dashboard process or a model API key.
export default defineConfig({
  testDir: "../integration",
  workers: 1,
  timeout: 90000,
  use: { launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } },
  webServer: [
    {
      command: "node --import tsx tests/fixtures/builder-integration-server.ts",
      cwd: "../../../Loopz-Backend",
      env: { NODE_ENV: "test", GUIDE_CAPTURE_ENABLED: "false", GEO_AGENT_INTEGRATION: "true", GEO_EXECUTION_ENABLED: "true", GEO_EXECUTION_V2_ENABLED: "true" },
      url: "http://127.0.0.1:4310/__test__/ready",
    },
    {
      command: "node node_modules/vite/bin/vite.js --config tests/browser/vite.config.ts --host 127.0.0.1 --port 4179 --strictPort",
      cwd: "../..",
      url: "http://127.0.0.1:4179/tests/integration/host.html",
    },
  ],
});
