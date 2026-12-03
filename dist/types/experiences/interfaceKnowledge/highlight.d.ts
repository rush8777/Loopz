import type { GuidancePresentationOptions, HighlightTarget } from "./types";
type Walk = (visit: (node: Element) => void, signal: AbortSignal) => boolean;
export declare function resolveHighlightTarget(target: HighlightTarget, signal: AbortSignal, walkInterface: Walk): Element | null;
export declare function showInterfaceHighlight(target: HighlightTarget, color: string, signal: AbortSignal, onEnd: (reason: "dismissed" | "missing") => void, walkInterface: Walk, presentation?: GuidancePresentationOptions): boolean;
export {};
