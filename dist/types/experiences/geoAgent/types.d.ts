import type { CursorFollowerDesign, MountGuidanceFollower } from "../runtime/CursorFollowRenderer";
import type { GuidancePreferences } from "../interfaceKnowledge/types";
import type { SiteThemeTokens } from "../../themes/types";
import type { createGeoGuidance } from "../runtime/GeoGuidance";
export interface DeliveredGeoAgent {
    id: string;
    versionId: string;
    configuration: {
        schemaVersion: 1;
        appearance: {
            name: string;
            avatarUrl?: string;
            brandColor: string;
            theme: "light" | "dark" | "system";
            launcher: "icon" | "label";
            launcherLabel: string;
            position: "bottom-left" | "bottom-right";
            welcome: string;
            placeholder: string;
            suggestions: string[];
            presentation?: "dock" | "side" | "both";
            dock?: {
                preset: "dark" | "glass" | "light" | "gradient";
                width: number;
                radius: number;
                offset: number;
                showResources: boolean;
            };
        };
        persistence: "page" | "tab";
        theme?: SiteThemeTokens;
        guidancePresentation?: GuidancePreferences;
        guidanceCursor?: CursorFollowerDesign;
        guidance?: {
            enabled: boolean;
            collapseOnStart: boolean;
            reopenOnEnd: boolean;
        };
    };
}
export interface GeoAgentOptions {
    bundleUrl?: string;
    identityToken?: () => string | null | Promise<string | null>;
    navigateToGuidanceEntry?: (url: string) => boolean | Promise<boolean>;
}
export interface GeoAgentMountOptions extends GeoAgentOptions {
    siteId: string;
    apiBase: string;
    ownerKey: string;
    onUnavailable: () => void;
    guidance?: GeoGuidanceBridge;
    preview?: boolean;
    mountGuidanceFollower?: MountGuidanceFollower;
    loadInterfaceReader?: () => Promise<import("../interfaceKnowledge/types").InterfaceReader>;
    loadExecutionAdapter?(): Promise<import("./executionAdapter").ExecutionAdapter | null>;
    guidanceVisitor?: {
        token: string;
        verified: boolean;
    };
}
export interface GeoAgentRuntime {
    destroy(clearPersistence?: boolean): void;
    screenRouteChanged?(): void;
    screenRouteVerified?(): void;
    hasAdaptiveTask?(): boolean;
    revokeGuidance?(): void;
    guidanceChanged?(status: GuidanceStatus): void;
}
export interface GeoAgentBundle {
    createGuidance?: typeof createGeoGuidance;
    mount(delivery: DeliveredGeoAgent, options: GeoAgentMountOptions): GeoAgentRuntime;
}
export type LoadGeoAgent = (bundleUrl?: string) => Promise<GeoAgentBundle | null>;
export interface GuideRecommendationAction {
    type: "start_guide";
    actionId: string;
    label: "Guide me";
    expiresAt: number;
}
export interface HighlightRecommendationAction {
    type: "highlight_element";
    actionId: string;
    label: "Show me where";
    expiresAt: number;
}
export type AdaptiveTaskAction = {
    type: "start_task";
    actionId: string;
    label: "Guide me through this" | "Allow Geo to act";
    expiresAt: number;
};
export type AdaptiveTaskView = {
    id: string;
    revision: number;
    expiresAt: number;
    status: "guiding" | "paused" | "blocked" | "completed" | "cancelled" | "expired";
    instruction: string;
    reason?: string;
    step?: number;
    canConfirm?: boolean;
    highlight?: HighlightRecommendationAction;
    screen?: {
        page: string;
        revision: string;
    };
    screenConsent?: {
        consent: string;
        expiresAt: number;
    } | null;
    clarification?: {
        id: string;
        prompt: string;
        choices: {
            id: string;
            label: string;
            value?: string;
        }[];
        input?: {
            type: "text" | "number";
            maxLength: number;
        };
    };
    execution?: boolean;
    automatic?: boolean;
    uncertain?: boolean;
    explore?: {
        target: import("../interfaceKnowledge/types").HighlightTarget;
        scope: string;
    };
    refreshRequired?: boolean;
    needsObservation?: boolean;
};
export type GuidanceStart = {
    actionId: string;
    conversationId: string;
    token: string;
    verified: boolean;
    replace: boolean;
};
export type GuidanceStartResult = "starting" | "navigate" | "conflict" | "busy" | "expired" | "unavailable" | "no_entry" | "retry";
export type GuidanceStatus = {
    state: "idle" | "starting" | "navigate" | "started" | "waiting" | "completed" | "cancelled" | "failed" | "expired";
    path?: string;
    messageId?: string;
    step?: number;
    total?: number;
    failure?: "missing_target" | "unavailable" | "runtime";
};
export interface GeoGuidanceBridge {
    start(input: GuidanceStart): Promise<GuidanceStartResult>;
    navigate(): void;
    cancel(): void;
    status(): GuidanceStatus;
}
