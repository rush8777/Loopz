import type { HighlightGrant, InterfaceReader, ScreenObservation } from "../interfaceKnowledge/types";
export type ScreenAvailability = {
    page: string;
    revision: string;
};
export type ScreenCredential = {
    token: string;
    conversationId: string;
};
export declare class ScreenAccess {
    private base;
    private onChange;
    private loadReader?;
    private available?;
    private grant?;
    private expiration?;
    private pending;
    constructor(base: string, onChange: () => void, loadReader?: (() => Promise<InterfaceReader>) | undefined);
    get state(): "off" | "unavailable" | "enabled";
    update(availability: ScreenAvailability | undefined, url: string): void;
    private request;
    enable(credential: ScreenCredential, url: string): Promise<void>;
    clear(forget?: boolean): void;
    authorizeHighlight(actionId: string, identityToken: string | null | undefined, signal: AbortSignal): Promise<HighlightGrant | undefined>;
    reader(): Promise<InterfaceReader | null>;
    capture(requestId: string, credential: ScreenCredential, sendSignal: AbortSignal): Promise<{
        snapshot: ScreenObservation & {
            ticket: string;
        };
        anchor: string;
    } | undefined>;
}
