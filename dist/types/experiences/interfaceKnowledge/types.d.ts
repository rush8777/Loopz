import type { CursorFollowerDesign, MountGuidanceFollower } from "../runtime/CursorFollowRenderer";
import type { SiteThemeTokens } from "../../themes/types";
export type ScreenPolicy = {
    revision: string;
    page: string;
    mode: "live" | "curated";
    live?: true;
    liveBase?: string;
    liveObservationId?: string;
    focusTerms?: string[];
    discovery?: boolean;
    ordinaryLabels?: string[];
    excluded?: {
        label: string;
        role: string;
        selectors: string[];
    }[];
    elements: {
        id: string;
        label: string;
        role: string;
        selectors: string[];
        container?: string;
        expectedValue?: string;
    }[];
};
import type { coarsePosition } from "./geometry";
export type ScreenObservation = {
    schemaVersion: 1;
    page: string;
    revision: string;
    capturedAt: number;
    complete?: boolean;
    live?: true;
    controls?: LiveControl[];
    base?: string;
    removed?: string[];
    discovered?: {
        label: string;
        role: string;
        selector?: string;
        ordinary?: true;
        container?: "nav" | "main" | "aside" | "header" | "footer" | "form" | "fieldset" | "section";
        selected?: boolean;
        expanded?: boolean;
    }[];
    structure?: ("navigation" | "dialog" | "menu" | "form" | "table")[];
    elements: {
        id: string;
        position?: ReturnType<typeof coarsePosition>;
        enabled?: boolean;
        expanded?: boolean;
        selected?: boolean;
        required?: boolean;
        valueMatched?: boolean;
    }[];
};
export type HighlightTarget = Pick<ScreenPolicy["elements"][number], "label" | "role" | "selectors" | "container"> & {
    parentLabel?: string;
    destination?: string;
    discovered?: boolean;
    ordinary?: boolean;
};
export type InterfaceTransition = {
    target: HighlightTarget;
    selected?: boolean;
    expanded?: boolean;
    expectedValue?: string;
};
export type HighlightGrant = {
    page: string;
    revision: string;
    target: HighlightTarget;
    expiresAt: number;
    instruction?: string;
    canFollowClick?: boolean;
    observeAfterClick?: boolean;
    transition?: InterfaceTransition;
    transitionCandidates?: HighlightTarget[];
    locationTask?: {
        id: string;
        revision: number;
    };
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
    onTargetChange?: (element: Element) => void;
};
export type InterfaceReader = {
    resolveLiveTarget?(target: LiveControl, signal: AbortSignal, requireState?: boolean): Element | null;
    resolveExecutionTarget?(target: HighlightTarget, signal: AbortSignal): Element | null;
    matchesTransition?(transition: InterfaceTransition, signal: AbortSignal): boolean;
    capture(policy: ScreenPolicy, signal: AbortSignal): ScreenObservation | null;
    highlight?(target: HighlightTarget, color: string, signal: AbortSignal, onEnd: (reason: "dismissed" | "missing") => void, presentation?: GuidancePresentationOptions): boolean;
};
export type ScanRuntime = {
    start(apiBase: string, token: string, siteId?: string): Promise<{
        destroy(): void;
    } | null>;
};
/** Bounded, privacy-filtered semantic evidence, never a DOM dump or arbitrary selector. */
export type LiveControl = {
    id: string;
    label: string;
    role: string;
    selectors: string[];
    container?: string;
    parentLabel?: string;
    tag: string;
    inputType?: string;
    enabled: boolean;
    form: "none" | "draft" | "unknown";
    submit: boolean;
    autosave: boolean;
    destination?: string;
    expanded?: boolean;
    selected?: boolean;
    options?: string[];
};
