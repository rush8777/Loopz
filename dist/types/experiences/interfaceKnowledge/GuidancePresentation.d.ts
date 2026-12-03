import type { GuidancePresentationOptions } from "./types";
type End = "dismissed" | "missing";
export declare function presentGuidance(element: Element, options: GuidancePresentationOptions, signal: AbortSignal, validate: () => boolean, onEnd: (reason: End) => void): boolean;
export {};
