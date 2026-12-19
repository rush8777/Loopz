// Each workflow gets fresh loopback services, a temporary database and normal
// production rate limits. Browser projects cannot exhaust another test's quota.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const cli = fileURLToPath(new URL('../node_modules/playwright/cli.js', import.meta.url));
const config = process.env.MOVCUES_INTEGRATION_CONFIG ?? 'playwright.integration.config.ts';
const specs = readdirSync(new URL('../tests/integration/', import.meta.url)).filter(file => file.endsWith('.spec.ts')).sort();
for (const browser of ['chromium', 'firefox', 'webkit']) for (const spec of specs) {
  const env = spec === 'guide-capture-workflow.spec.ts'
    ? { ...process.env, GUIDE_CAPTURE_ENABLED: 'true' }
    : ["geo-agent.spec.ts", "geo-guidance.spec.ts", "adaptive-geo.spec.ts", "interface-intelligence.spec.ts", "natural-language-skill.spec.ts", "unified-geo.spec.ts", "unified-cross-page.spec.ts"].includes(spec)
      ? { ...process.env, GEO_AGENT_INTEGRATION: "true", KNOWLEDGE_WORKER_ENABLED: "true" }
      : spec === "flow-ai-workflow.spec.ts" ? { ...process.env, FLOW_AI_INTEGRATION: "true" } : process.env;
  const result = spawnSync(process.execPath, [cli, 'test', '--config', config, `--project=${browser}`, `tests/integration/${spec}`, ...process.argv.slice(2)], { cwd: root, env, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
