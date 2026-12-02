export type ScreenPolicy = {
    revision: string;
    page: string;
    mode: "live" | "curated";
    elements: {
        id: string;
        label: string;
        role: string;
        selectors: string[];
        container?: string;
    }[];
};
import type { coarsePosition } from "./geometry";
export type ScreenObservation = {
    schemaVersion: 1;
    page: string;
    revision: string;
    capturedAt: number;
    complete?: false;
    structure?: ("navigation" | "dialog" | "menu" | "form" | "table")[];
    elements: {
        id: string;
        position?: ReturnType<typeof coarsePosition>;
        enabled?: boolean;
        expanded?: boolean;
        required?: boolean;
    }[];
};
export type HighlightTarget = Pick<ScreenPolicy["elements"][number], "label" | "role" | "selectors" | "container"> & {
    parentLabel?: string;
    destination?: string;
};
export type HighlightGrant = {
    page: string;
    revision: string;
    target: HighlightTarget;
    expiresAt: number;
};
export type InterfaceReader = {
    capture(policy: ScreenPolicy, signal: AbortSignal): ScreenObservation | null;
    highlight?(target: HighlightTarget, color: string, signal: AbortSignal, onEnd: (reason: "dismissed" | "missing") => void): boolean;
};
export type ScanRuntime = {
    start(apiBase: string, token: string): Promise<{
        destroy(): void;
    } | null>;
};
