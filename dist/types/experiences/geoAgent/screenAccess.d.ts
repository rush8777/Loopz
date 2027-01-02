import type { HighlightGrant, InterfaceReader, ScreenObservation, ScreenPolicy } from "../interfaceKnowledge/types";
export type ScreenAvailability = {
    page: string;
    revision: string;
};
export type ScreenCredential = {
    token: string;
    conversationId: string;
};
export type ObservationTicket = {
    ticket: string;
    requestId: string;
    expiresAt: number;
    policy: ScreenPolicy;
};
export type SiteScreenConsent = {
    consent: string;
    expiresAt: number;
};
export declare class ScreenAccess {
    private base;
    private onChange;
    private loadReader?;
    private available?;
    private grant?;
    private siteGrant?;
    private withdrawn?;
    private expiration?;
    private pending;
    constructor(base: string, onChange: () => void, loadReader?: (() => Promise<InterfaceReader>) | undefined);
    get state(): "off" | "unavailable" | "enabled";
    get siteConsent(): {
        consent: string;
        expiresAt: number;
    } | undefined;
    get withdrawnConsent(): string | undefined;
    rememberWithdrawal(consent: string): void;
    private invalidatePage;
    private armExpiry;
    update(availability: ScreenAvailability | undefined, url: string, consent?: SiteScreenConsent | null, credential?: ScreenCredential): void;
    private request;
    enable(credential: ScreenCredential, url: string): Promise<void>;
    clear(forget?: boolean, preserveSiteConsent?: boolean): void;
    authorizeHighlight(actionId: string, identityToken: string | null | undefined, signal: AbortSignal): Promise<HighlightGrant | undefined>;
    confirmLocation(task: NonNullable<HighlightGrant["locationTask"]>, actionId: string, identityToken: string | null | undefined, signal: AbortSignal): Promise<void>;
    reader(): Promise<InterfaceReader | null>;
    dispose(revoke: boolean): void;
    capture(requestId: string, credential: ScreenCredential, sendSignal: AbortSignal, question?: string, issued?: ObservationTicket): Promise<{
        snapshot: ScreenObservation & {
            ticket: string;
        };
        anchor: string;
    } | undefined>;
}
