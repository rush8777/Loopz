import { loadSdkBundle } from "../core/sdkBundleLoader";
import { currentScriptUrl } from "../core/scriptOrigin";
import { createGeoGuidance, mountGeoAgent } from "./geoAgent/widget";
import type { GeoAgentBundle } from "./geoAgent/types";

const loadExecutionAdapter = () => {
  const url = currentScriptUrl && new URL(currentScriptUrl);
  if (!url || !/\/sdk-geo-agent(?:\.min)?\.js$/.test(url.pathname)) return Promise.resolve(null);
  url.pathname = url.pathname.replace(/sdk-geo-agent/, "sdk-geo-execution");
  return loadSdkBundle(url.href, () => window.__movcuesExecuteOperation__, "Geo execution", { timeoutMs: 5000 });
};
const runtime: GeoAgentBundle = { mount: (delivery, options) => mountGeoAgent(delivery, { ...options, loadExecutionAdapter }), createGuidance: createGeoGuidance };
window.__movcuesGeoAgentRuntime__ = runtime;
