export interface StoredSession {
    token: string;
    verified: boolean;
    conversationId?: string;
}
export declare function tokenPayload(token: string): {
    sub?: string;
    exp?: number;
};
export declare function usable(session: StoredSession): boolean;
export declare class GeoRequestError extends Error {
    readonly code: string;
    readonly status: number;
    constructor(code: string, status: number);
}
