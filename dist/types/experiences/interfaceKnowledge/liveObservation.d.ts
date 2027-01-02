import type { LiveControl, ScreenPolicy, ScreenObservation } from "./types";
type Walk = (visit: (node: Element) => void, signal: AbortSignal) => boolean;
export declare function captureLive(policy: ScreenPolicy, signal: AbortSignal, walk: Walk): ScreenObservation | null;
export declare function resolveLive(target: LiveControl, signal: AbortSignal, walk: Walk, requireState?: boolean): Element | null;
export {};
