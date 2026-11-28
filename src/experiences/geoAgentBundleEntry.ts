import { createGeoGuidance, mountGeoAgent } from "./geoAgent/widget";
import type { GeoAgentBundle } from "./geoAgent/types";

const runtime: GeoAgentBundle = { mount: mountGeoAgent, createGuidance: createGeoGuidance };
window.__movcuesGeoAgentRuntime__ = runtime;
