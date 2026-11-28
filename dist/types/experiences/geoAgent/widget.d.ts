export { createGeoGuidance } from "../runtime/GeoGuidance";
import type { DeliveredGeoAgent, GeoAgentMountOptions, GeoAgentRuntime } from "./types";
export declare function mountGeoAgent(delivery: DeliveredGeoAgent, options: GeoAgentMountOptions): GeoAgentRuntime;
