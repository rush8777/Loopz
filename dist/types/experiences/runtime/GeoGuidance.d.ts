import type { DeliveredExperience } from "../types";
import type { DeliveredGeoAgent, GuidanceStart, GuidanceStartResult, GuidanceStatus } from "../geoAgent/types";
type EventType = "visible" | "waiting" | "advanced" | "completed" | "cancelled" | "failed";
type Failure = NonNullable<GuidanceStatus["failure"]>;
export interface GeoGuidanceRuntime {
    owner(): string;
    blocker(): "guide" | "experience" | null;
    mount(experience: DeliveredExperience, id: string, stepId: string | undefined, replace: boolean): Promise<boolean>;
    stop(id: string): void;
    notify(status: GuidanceStatus): void;
    navigate?: (url: string) => boolean | Promise<boolean>;
    identity?: () => string | null | Promise<string | null>;
}
export declare function localEntry(path: unknown, origin: string): URL | null;
export declare class GeoGuidance {
    private apiBase;
    private siteId;
    private runtime;
    private current;
    private snapshot;
    private mounting;
    private pending;
    private sequenceQueue;
    private expiry?;
    private releaseLock?;
    private restoreFingerprint;
    private owner;
    private replacePending;
    private acceptedAction;
    constructor(apiBase: string, siteId: string, runtime: GeoGuidanceRuntime);
    private storageKey;
    private store;
    status(): GuidanceStatus;
    hasSession(): boolean;
    visitor(widgetId: string): {
        token: string;
        verified: boolean;
    } | undefined;
    private setStatus;
    private retain;
    private request;
    private path;
    start(delivery: DeliveredGeoAgent, input: GuidanceStart): Promise<GuidanceStartResult>;
    navigate(): Promise<void>;
    private acquire;
    private mountSession;
    restore(): Promise<void>;
    check(): Promise<void>;
    report(type: EventType, stepId?: string, step?: number, total?: number, failure?: Exclude<Failure, "unavailable">): void;
    cancel(): void;
    private end;
    reset(): void;
    destroy(): void;
}
export declare function createGeoGuidance(apiBase: string, siteId: string, runtime: GeoGuidanceRuntime): GeoGuidance;
export {};
