import type { CursorFollowerDesign, MountGuidanceFollower } from "../runtime/CursorFollowRenderer";
import type { SiteThemeTokens } from "../../themes/types";
export type ScreenPolicy = {
    revision: string;
    page: string;
    mode: "live" | "curated";
    discovery?: boolean;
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
    discovered?: {
        label: string;
        role: string;
        selector: string;
    }[];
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
    discovered?: boolean;
};
export type HighlightGrant = {
    page: string;
    revision: string;
    target: HighlightTarget;
    expiresAt: number;
    instruction?: string;
    canFollowClick?: boolean;
    observeAfterClick?: boolean;
};
export type GuidancePreferences = {
    mode: "highlight" | "cursor_follow" | "anchored";
    autoScroll: boolean;
    outline: boolean;
    backdrop: {
        enabled: boolean;
        opacity: number;
    };
};
export type GuidancePresentationOptions = {
    preferences?: GuidancePreferences;
    appearance: {
        name: string;
        brandColor: string;
        theme: "light" | "dark" | "system";
    };
    theme?: SiteThemeTokens;
    label: string;
    cursorDesign?: CursorFollowerDesign;
    mountFollower?: MountGuidanceFollower;
    instruction?: string;
    dismissOnTargetClick?: boolean;
    onTargetClick?: (element: Element, event: MouseEvent) => void;
};
export type InterfaceReader = {
    capture(policy: ScreenPolicy, signal: AbortSignal): ScreenObservation | null;
    highlight?(target: HighlightTarget, color: string, signal: AbortSignal, onEnd: (reason: "dismissed" | "missing") => void, presentation?: GuidancePresentationOptions): boolean;
};
export type ScanRuntime = {
    start(apiBase: string, token: string): Promise<{
        destroy(): void;
    } | null>;
};
